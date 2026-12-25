// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Marcel Petrick
//
// Write and check the software bill of materials (SBOM) of the project in the current directory:
// <outDir>/recognizer-<version>.spdx.json (SPDX 2.3) and .cdx.json (CycloneDX 1.5).
//
// `npm sbom` generates both from package-lock.json, so they list every locked package, including
// the optional binaries for other platforms, and do not depend on the machine. npm's own marking
// is not usable: `--omit dev` also drops react, because a development dependency has it as a peer,
// and the workbox code in the service worker counts as development. So this script decides:
//   runtime     - the build contains code of the package (read from the source maps of a build), or
//                 the lockfile does not mark it as development
//   development - everything else: used to build or test, not shipped
// The check compares both documents with package.json, the lockfile and the build. Any difference
// is an error.
// Usage: node scripts/sbom.mjs [--verify] [outDir]   (--verify only checks existing files)
import { execFileSync } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'

const REPOSITORY = 'https://github.com/marcelpetrick/recognizer'
const DEVELOPMENT = 'cdx:npm:package:development'
const RUNTIME_OF = 'RUNTIME_DEPENDENCY_OF'
const DEVELOPMENT_OF = 'DEV_DEPENDENCY_OF'

const args = process.argv.slice(2)
const verifyOnly = args.includes('--verify')
const [outDir = 'sbom'] = args.filter((arg) => arg !== '--verify')

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'))
const manifest = readJson('package.json')
const lock = readJson('package-lock.json')
const base = join(outDir, `recognizer-${manifest.version}`)
const files = { spdx: `${base}.spdx.json`, cyclonedx: `${base}.cdx.json` }
// The game is not on the npm registry, so its package URL names the GitHub tag.
const rootPurl = `pkg:github/marcelpetrick/recognizer@v${manifest.version}`

/** Lockfile paths of the packages whose code is in the production build. */
function shippedPaths() {
  const dir = mkdtempSync(join(tmpdir(), 'recognizer-sbom-'))
  try {
    const vite = ['node_modules/vite/bin/vite.js', 'build', '--sourcemap']
    execFileSync(
      process.execPath,
      [...vite, '--logLevel', 'warn', '--emptyOutDir', '--outDir', dir],
      { stdio: 'inherit' },
    )
    const scripts = readdirSync(dir, { recursive: true }).filter((file) =>
      /\.m?js$/.test(file),
    )
    const paths = new Set()
    // A script without a source map throws here: its packages would be missed.
    for (const script of scripts) {
      for (const source of readJson(join(dir, `${script}.map`)).sources) {
        const path = source
          .slice(Math.max(source.indexOf('node_modules/'), 0))
          .match(/^(?:.*\/)?node_modules\/(?:@[^/]+\/)?[^/]+/)?.[0]
        if (path) paths.add(path)
      }
    }
    if (paths.size === 0) throw new Error('No npm package found in the build')
    return paths
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** What both documents must list: name@version -> facts from the lockfile and the build. */
function expectedPackages() {
  const shipped = shippedPaths()
  const packages = new Map()
  for (const [path, entry] of Object.entries(lock.packages)) {
    if (path === '' || entry.link) continue
    const name = entry.name ?? path.split('node_modules/').pop()
    const id = `${name}@${entry.version}`
    const isShipped = shipped.delete(path)
    // The same version can be installed at several paths. One runtime copy makes it runtime.
    const other = packages.get(id) ?? { development: true, optional: true }
    packages.set(id, {
      purl: `pkg:npm/${id.replace(/^@/, '%40')}`,
      license: entry.license,
      development:
        other.development &&
        !isShipped &&
        Boolean(entry.dev || entry.devOptional),
      optional: other.optional && !isShipped && Boolean(entry.optional),
    })
  }
  if (shipped.size > 0) {
    throw new Error(`In the build, not in the lockfile: ${[...shipped]}`)
  }
  return packages
}

function npmSbom(format) {
  // Under `npm run`, use the npm that runs this script.
  const cli = process.env.npm_execpath
  const [command, prefix] = cli ? [process.execPath, [cli]] : ['npm', []]
  const options = ['--package-lock-only', '--sbom-type', 'application']
  const output = execFileSync(
    command,
    [...prefix, 'sbom', '--sbom-format', format, ...options],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  )
  return JSON.parse(output)
}

/** npm 10 repeats a package for every path it is installed at; both formats forbid that. */
const uniqueBy = (items, key) => [
  ...new Map(items.map((item) => [key(item), item])).values(),
]

function writeCyclonedx(expected) {
  const bom = npmSbom('cyclonedx')
  // npm 10 and 11 name the root after the directory.
  Object.assign(bom.metadata.component, {
    name: manifest.name,
    purl: rootPurl,
    externalReferences: [
      { type: 'vcs', url: `${REPOSITORY}.git` },
      { type: 'website', url: REPOSITORY },
    ],
  })
  bom.components = uniqueBy(bom.components, (item) => item['bom-ref'])
  bom.dependencies = uniqueBy(bom.dependencies, (item) => item.ref)
  for (const component of bom.components) {
    const facts = expected.get(component['bom-ref'])
    // CycloneDX: "excluded" is for test and other non-runtime purposes.
    component.scope = 'required'
    if (facts?.optional) component.scope = 'optional'
    if (facts?.development) component.scope = 'excluded'
    // A repeated package has several paths, and only npm 10 writes them.
    component.properties = component.properties.filter(
      ({ name }) => name !== DEVELOPMENT && name !== 'cdx:npm:package:path',
    )
    if (facts?.development) {
      component.properties.push({ name: DEVELOPMENT, value: 'true' })
    }
  }
  writeFileSync(files.cyclonedx, `${JSON.stringify(bom, null, 2)}\n`)
}

function writeSpdx(expected) {
  const doc = npmSbom('spdx')
  const [rootId] = doc.documentDescribes
  // SPDX allows whole seconds only; npm writes milliseconds.
  doc.creationInfo.created = doc.creationInfo.created.replace(/\.\d+Z$/, 'Z')
  doc.packages = uniqueBy(doc.packages, (item) => item.SPDXID)
  const root = doc.packages.find((item) => item.SPDXID === rootId)
  root.downloadLocation = `git+${REPOSITORY}.git@v${manifest.version}`
  root.homepage = REPOSITORY
  root.externalRefs[0].referenceLocator = rootPurl

  // npm marks only direct development dependencies. State the role of every package instead, as
  // one relationship to the root; the other relationships keep the dependency graph.
  const graph = doc.relationships.filter(
    (item) =>
      item.relationshipType !== DEVELOPMENT_OF ||
      item.relatedSpdxElement !== rootId,
  )
  const direct = { ...manifest.dependencies, ...manifest.devDependencies }
  const roles = doc.packages
    .filter((item) => item !== root)
    .map(({ SPDXID, name, versionInfo }) => {
      const isDirect =
        name in direct &&
        lock.packages[`node_modules/${name}`]?.version === versionInfo
      return {
        spdxElementId: SPDXID,
        relatedSpdxElement: rootId,
        relationshipType: expected.get(`${name}@${versionInfo}`)?.development
          ? DEVELOPMENT_OF
          : RUNTIME_OF,
        comment: `${isDirect ? 'direct' : 'transitive'} dependency`,
      }
    })
  doc.relationships = uniqueBy(
    [...graph, ...roles],
    (item) =>
      `${item.spdxElementId} ${item.relationshipType} ${item.relatedSpdxElement}`,
  )
  writeFileSync(files.spdx, `${JSON.stringify(doc, null, 2)}\n`)
}

/** One line for every field that the schema of the format requires and an item lacks. */
const missingFields = (items, fields) =>
  items.flatMap((item) =>
    fields
      .filter((field) => !item[field])
      .map((field) => `${JSON.stringify(item).slice(0, 80)} has no ${field}`),
  )
const nested = (items, field) => items.flatMap((item) => item[field] ?? [])

/** Bring a CycloneDX document into the common shape that `check` compares. */
function readCyclonedx() {
  const bom = readJson(files.cyclonedx)
  const root = bom.metadata?.component ?? {}
  const components = bom.components ?? []
  const dependencies = bom.dependencies ?? []
  const refs = new Set([root, ...components].map((item) => item['bom-ref']))
  const license = (item) =>
    item.licenses
      ?.map((entry) => entry.expression ?? entry.license?.id)
      .join(' AND ')
  const vcs = root.externalReferences?.find(({ type }) => type === 'vcs')
  return {
    header: {
      bomFormat: [bom.bomFormat, 'CycloneDX'],
      specVersion: [bom.specVersion, '1.5'],
      'valid serialNumber': [
        /^urn:uuid:[\da-f-]{36}$/.test(bom.serialNumber),
        true,
      ],
      'valid timestamp': [Date.parse(bom.metadata?.timestamp) > 0, true],
      repository: [vcs?.url, `${REPOSITORY}.git`],
    },
    missing: [
      ...missingFields([root, ...components], ['bom-ref', 'type', 'name']),
      ...missingFields(nested([root, ...components], 'externalReferences'), [
        'type',
        'url',
      ]),
      ...missingFields(nested(components, 'hashes'), ['alg', 'content']),
      ...missingFields(dependencies, ['ref']),
    ],
    root: { ...root, license: license(root) },
    packages: components.map((item) => {
      const marked = Boolean(
        item.properties?.some(({ name }) => name === DEVELOPMENT),
      )
      return {
        ...item,
        license: license(item),
        // Scope and property must say the same, otherwise the role is unknown.
        development:
          marked === (item.scope === 'excluded') ? marked : undefined,
      }
    }),
    graph: dependencies.flatMap((item) => [
      item.ref,
      ...(item.dependsOn ?? []),
    ]),
    refs,
  }
}

/** Bring an SPDX document into the common shape that `check` compares. */
function readSpdx() {
  const doc = readJson(files.spdx)
  const rootId = doc.documentDescribes?.[0]
  const packages = doc.packages ?? []
  const relationships = doc.relationships ?? []
  const roles = new Map()
  for (const item of relationships) {
    const { spdxElementId: id, relationshipType: type } = item
    if (item.relatedSpdxElement !== rootId) continue
    if (type !== DEVELOPMENT_OF && type !== RUNTIME_OF) continue
    // A package with two roles has an unknown one.
    roles.set(id, roles.has(id) ? undefined : type === DEVELOPMENT_OF)
  }
  const all = packages.map((item) => ({
    id: item.SPDXID,
    name: item.name,
    version: item.versionInfo,
    type: item.primaryPackagePurpose?.toLowerCase(),
    purl: item.externalRefs?.find((ref) => ref.referenceType === 'purl')
      ?.referenceLocator,
    license: item.licenseDeclared,
    homepage: item.homepage,
    development: roles.get(item.SPDXID),
  }))
  const root = all.find((item) => item.id === rootId) ?? {}
  return {
    header: {
      spdxVersion: [doc.spdxVersion, 'SPDX-2.3'],
      dataLicense: [doc.dataLicense, 'CC0-1.0'],
      SPDXID: [doc.SPDXID, 'SPDXRef-DOCUMENT'],
      'document name': [doc.name, `${manifest.name}@${manifest.version}`],
      'valid documentNamespace': [URL.canParse(doc.documentNamespace), true],
      'valid creation time': [
        /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(doc.creationInfo?.created),
        true,
      ],
      'creator present': [doc.creationInfo?.creators?.length > 0, true],
      repository: [root.homepage, REPOSITORY],
    },
    missing: [
      ...missingFields(packages, ['SPDXID', 'name', 'downloadLocation']),
      ...missingFields(nested(packages, 'externalRefs'), [
        'referenceCategory',
        'referenceType',
        'referenceLocator',
      ]),
      ...missingFields(nested(packages, 'checksums'), [
        'algorithm',
        'checksumValue',
      ]),
      ...missingFields(relationships, [
        'spdxElementId',
        'relatedSpdxElement',
        'relationshipType',
      ]),
    ],
    root,
    packages: all.filter((item) => item !== root),
    graph: relationships.flatMap((item) => [
      item.spdxElementId,
      item.relatedSpdxElement,
    ]),
    refs: new Set(['SPDXRef-DOCUMENT', ...all.map((item) => item.id)]),
  }
}

/** Every difference between a document and the expected content, as readable lines. */
function check(document, expected) {
  const { header, missing, root, packages, graph, refs } = document
  const errors = [...missing]
  const equal = (what, actual, wanted) => {
    if (actual !== wanted) errors.push(`${what} is ${actual}, not ${wanted}`)
  }
  for (const [field, pair] of Object.entries(header)) equal(field, ...pair)
  equal('root name', root.name, manifest.name)
  equal('root version', root.version, manifest.version)
  equal('root type', root.type, 'application')
  equal('root licence', root.license, manifest.license)
  equal('root purl', root.purl, rootPurl)

  const linked = new Set(graph)
  for (const ref of linked) {
    if (!refs.has(ref)) errors.push(`dependency graph has unknown ${ref}`)
  }
  for (const ref of refs) {
    if (!linked.has(ref)) errors.push(`${ref} is not in the dependency graph`)
  }

  const listed = new Set()
  for (const item of packages) {
    const id = `${item.name}@${item.version}`
    if (listed.has(id)) errors.push(`${id} is listed twice`)
    listed.add(id)
    if (!item.version) errors.push(`${item.name} has no version`)
    if (!item.purl) errors.push(`${id} has no purl`)
    if (!item.license || /^(NOASSERTION|NONE)$/.test(item.license)) {
      errors.push(`${id} has no licence`)
    }
    const facts = expected.get(id)
    if (!facts) {
      errors.push(`${id} is not in package-lock.json`)
      continue
    }
    equal(`${id} purl`, item.purl, facts.purl)
    equal(`${id} licence`, item.license, facts.license)
    equal(`${id} development mark`, item.development, facts.development)
  }
  for (const id of expected.keys()) {
    if (!listed.has(id)) errors.push(`${id} from package-lock.json is missing`)
  }
  for (const group of ['dependencies', 'devDependencies']) {
    for (const name of Object.keys(manifest[group] ?? {})) {
      const version = lock.packages[`node_modules/${name}`]?.version
      if (!listed.has(`${name}@${version}`)) {
        errors.push(`${name} from ${group} in package.json is missing`)
      }
    }
  }
  return errors
}

const expected = expectedPackages()
if (!verifyOnly) {
  mkdirSync(outDir, { recursive: true })
  writeSpdx(expected)
  writeCyclonedx(expected)
}

const errors = []
const lockVersion = lock.packages[''].version
if (lockVersion !== manifest.version) {
  errors.push(
    `package-lock.json has version ${lockVersion}, not ${manifest.version}`,
  )
}
for (const [file, read] of [
  [files.spdx, readSpdx],
  [files.cyclonedx, readCyclonedx],
]) {
  errors.push(...check(read(), expected).map((line) => `${file}: ${line}`))
}
if (errors.length > 0) {
  for (const line of errors) console.error(line)
  console.error(`SBOM check failed: ${errors.length} error(s)`)
  process.exit(1)
}

const runtime = [...expected].filter(([, facts]) => !facts.development)
console.log(`${files.spdx}\n${files.cyclonedx}`)
console.log(
  `${expected.size} packages: ${expected.size - runtime.length} development, ` +
    `${runtime.length} runtime (${runtime.map(([id]) => id).join(', ')})`,
)
