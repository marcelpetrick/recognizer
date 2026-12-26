# C4 Architecture — Recognizer

Architecture documentation following the [C4 model](https://c4model.com): system context, containers, components, and code, plus a runtime and a deployment view. Kept in sync with the source; when structure changes, update this document in the same change set.

## Level 1 — System context

Recognizer is a fully client-side progressive web app. There is no backend: all game logic, persistence, and rankings live in the player's browser.

```mermaid
C4Context
  title System context — Recognizer
  Person(player, "Player", "Wants a fast visual-recognition challenge in the browser")
  System(recognizer, "Recognizer PWA", "Single-player concentration game; runs entirely in the browser, installable, offline-capable")
  System_Ext(pages, "GitHub Pages", "Serves the built static assets over HTTPS")
  Rel(player, recognizer, "Plays, configures, views rankings", "Browser")
  Rel(recognizer, pages, "Is delivered by", "HTTPS, first load and asset updates")
  UpdateRelStyle(player, recognizer, $offsetX="-90", $offsetY="-110")
  UpdateRelStyle(recognizer, pages, $offsetX="10", $offsetY="0")
```

## Level 2 — Containers

```mermaid
C4Container
  title Containers — Recognizer
  Person(player, "Player")
  System_Boundary(recognizer, "Recognizer PWA") {
    Container(spa, "Single-Page Application", "React 19, TypeScript, Vite", "All screens, game rules, timing, rankings, and i18n")
    Container(sw, "Service Worker", "Workbox via vite-plugin-pwa", "Precaches the app shell and assets for offline play and installs updates")
    ContainerDb(storage, "Browser Local Storage", "Versioned JSON (schema v2)", "Preferences (name, language, sound, motion, tier) and tiered rankings; validated, repaired and migrated on load; unreadable payloads kept under backup keys")
  }
  System_Ext(pages, "GitHub Pages")
  Rel(player, spa, "Uses")
  Rel(spa, storage, "Loads, validates, migrates, saves", "JSON")
  Rel(sw, pages, "Fetches and caches assets", "HTTPS")
  Rel(spa, sw, "Registers", "virtual:pwa-register")
  UpdateRelStyle(player, spa, $offsetX="10", $offsetY="-30")
  UpdateRelStyle(spa, sw, $offsetX="-40", $offsetY="80")
```

## Level 3 — Components (inside the SPA)

The core rule: everything in `src/domain/` is framework-free TypeScript with injected randomness and time, so the game rules are fully unit-testable without React.

```mermaid
flowchart TB
  subgraph spa [Single-Page Application]
    main["main.tsx<br/>mounts App inside ErrorBoundary,<br/>registers the service worker"]
    app["App (src/App.tsx)<br/>state, effects, view selection,<br/>run lifecycle"]
    views["Views (src/views/)<br/>Menu, Help, Game, Results,<br/>Rankings, Settings, About"]
    cards["Components (src/components/)<br/>SymbolCard, SymbolMark,<br/>symbolIcons, ErrorBoundary"]
    i18n["Translations (src/i18n/)<br/>typed en, hr, de tables"]
    audio["Feedback audio (src/feedback.ts)<br/>optional Web Audio tones"]
    domain["Game domain (src/domain/)<br/>deck, challenge, game, layout, timer,<br/>rankings, storage, symbols, types"]
  end
  storage[("Browser Local Storage")]
  main --> app
  main --> cards
  app --> views
  app --> i18n
  app --> audio
  app -->|run, timing, rankings, persistence| domain
  views --> i18n
  views -->|GameView| cards
  views -->|formatting and types| domain
  cards -->|layout and symbol catalog| domain
  domain -->|storage adapter| storage
```

- `App` renders no markup of its own; it selects one view and passes it data and callbacks.
- The views are presentational and receive the active translation table. A missing key in any language is a compile-time error. The accessible names of the symbol buttons come from the symbol catalog instead and are English only.
- `SymbolCard` and `SymbolMark` render the seeded layouts with Lucide icons. `ErrorBoundary` catches render crashes.
- All tones share one `AudioContext`.

## Level 4 — Code (domain model)

```mermaid
classDiagram
  class Card {
    +id: number
    +symbolIds: SymbolId[]
  }
  class GameRun {
    +cards: Card[]
    +layoutSeeds: Record~number, number~
    +phase: active | transitioning | completed | abandoned
    +currentIndex: number
    +incorrectSelections: number
  }
  class RunTimer {
    +startedAt: number
    +finishedAt?: number
  }
  class RankingEntry {
    +id: string
    +playerName: string
    +challengeSize: 10 | 20 | 50
    +elapsedMs: number
    +completedAt: number
    +insertionOrder: number
  }
  class Preferences {
    +playerName: string
    +challengeSize: 10 | 20 | 50
    +soundEnabled: boolean
    +reducedMotion: boolean
    +language: en | hr | de
  }
  class StoredGameData {
    +version: 2
    +preferences: Preferences
    +rankings: TieredRankings
    +nextInsertionOrder: number
  }
  GameRun "1" o-- "10, 20 or 50" Card : plays
  StoredGameData "1" *-- "1" Preferences
  StoredGameData "1" *-- "0..30" RankingEntry : rankings, up to 10 per tier
```

Notes:

- The deck is generated from the finite projective plane of order 7 (`src/domain/deck.ts`): 57 cards, 8 symbols each, every pair of cards shares exactly one symbol. Tests assert every invariant over all card pairs.
- `RunTimer` values come from the monotonic `performance.now()`; only `RankingEntry.completedAt` is a wall-clock date.
- `storage.ts` validates untrusted JSON under the key `recognizer-game:v1` (the key stays fixed; the schema version is inside the payload). It migrates v1 data (v2 added `language`), resets each invalid setting, drops each invalid ranking entry, files the remaining entries under their own tier, and re-sorts and trims each tier. A payload it cannot interpret is copied to `recognizer-game:v1:backup-<n>` before the first save, unless an identical backup exists; if that fails, nothing is written. When the browser blocks site data, the app runs on defaults and saves nothing.

## Runtime view — one correct selection

```mermaid
sequenceDiagram
  participant P as Player
  participant GV as GameView
  participant A as App
  participant D as domain/game
  participant R as domain/rankings
  participant S as domain/storage
  P->>GV: taps the shared symbol
  GV->>A: onSelect(symbolId)
  A->>D: selectSymbol(run, symbolId)
  D-->>A: run in phase "transitioning"
  opt final pair
    A->>A: freeze timer
  end
  A->>A: 240 ms guarded transition (session token)
  A->>D: finishTransition(run)
  alt more pairs remain
    D-->>A: next pair, phase "active"
  else final pair solved
    D-->>A: phase "completed"
    A->>A: build result from the frozen time
    A->>R: isPersonalBest, insertResult
    R-->>A: personal best, rank, updated rankings
    A->>S: saveGameData (rankings + preferences)
    A->>A: show ResultsView
  end
```

The complete game workflow, from the menu through a run to the results or a confirmed leave, is diagrammed in [REVIEW_AND_WORKFLOW.md](./REVIEW_AND_WORKFLOW.md).

## Deployment view

```mermaid
flowchart LR
  Dev[Developer push / PR] -->|push to master or pull request| CI[GitHub Actions: ci.yml<br>format, links, lint, types, unit, build, SBOM, e2e,<br>mutation tests in shards, merged score gate]
  Dev -->|push to master, pull request, weekly| Scan[GitHub Actions: codeql.yml<br>CodeQL security-extended]
  Dev -->|pull request| Review[GitHub Actions: dependency-review.yml<br>advisory and licence gate]
  CI -->|passed for a push to master,<br>coverage and mutation results| Deploy[GitHub Actions: deploy-pages.yml<br>build with PUBLIC_BASE_PATH=/recognizer/,<br>coverage and mutation badges]
  Deploy --> Pages[GitHub Pages<br>marcelpetrick.github.io/recognizer]
  Pages --> Browser[Player's browser<br>SPA + service worker + localStorage]
  Owner[Repository owner] -->|publishes a release| Sbom[GitHub Actions: release-sbom.yml<br>npm run sbom from the release tag,<br>SPDX and CycloneDX, signed attestation]
  Sbom -->|attaches both files| Release[GitHub release]
  Scan --> Alerts[GitHub code scanning alerts]
  Dependabot[Dependabot weekly] -->|opens pull requests| Dev
```
