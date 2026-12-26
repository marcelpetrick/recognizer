# Recognizer Game

[![CI](https://github.com/marcelpetrick/recognizer/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/marcelpetrick/recognizer/actions/workflows/ci.yml)
[![CodeQL](https://github.com/marcelpetrick/recognizer/actions/workflows/codeql.yml/badge.svg?branch=master)](https://github.com/marcelpetrick/recognizer/actions/workflows/codeql.yml)
[![Deploy to GitHub Pages](https://github.com/marcelpetrick/recognizer/actions/workflows/deploy-pages.yml/badge.svg?branch=master)](https://marcelpetrick.github.io/recognizer/)
[![Line coverage](https://img.shields.io/endpoint?url=https%3A%2F%2Fmarcelpetrick.github.io%2Frecognizer%2Fbadges%2Fcoverage-lines.json)](https://github.com/marcelpetrick/recognizer/actions/workflows/deploy-pages.yml)
[![Branch coverage](https://img.shields.io/endpoint?url=https%3A%2F%2Fmarcelpetrick.github.io%2Frecognizer%2Fbadges%2Fcoverage-branches.json)](https://github.com/marcelpetrick/recognizer/actions/workflows/deploy-pages.yml)
[![Mutation score](https://img.shields.io/endpoint?url=https%3A%2F%2Fmarcelpetrick.github.io%2Frecognizer%2Fbadges%2Fmutation-score.json)](https://github.com/marcelpetrick/recognizer/actions/workflows/deploy-pages.yml)
[![Latest release](https://img.shields.io/github/v/release/marcelpetrick/recognizer?sort=semver)](https://github.com/marcelpetrick/recognizer/releases/latest)
[![License: GPL v3 or later](https://img.shields.io/badge/license-GPLv3%20or%20later-blue.svg)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178c6.svg)](https://www.typescriptlang.org/)

Recognizer Game is a browser-based, single-player concentration game. Two cards are shown at a time, and every pair of cards has exactly one symbol in common. The player finds that symbol as quickly as possible while a continuously running timer counts the elapsed time. The interface is available in English, Croatian, and German.

**Play it live: [https://marcelpetrick.github.io/recognizer/](https://marcelpetrick.github.io/recognizer/)** (deployed to GitHub Pages by the [deploy workflow](https://github.com/marcelpetrick/recognizer/actions/workflows/deploy-pages.yml))

This document is the product specification for the MVP. It consolidates the original game discussion, the written requirements, and the stakeholder clarifications. Where earlier notes conflict with the decisions below, this document is authoritative.

**Author: Marcel Petrick <mail@marcelpetrick.it>**

**License: GPLv3 or later. See [LICENSE](./LICENSE).**

**Note: project is generated with AI.**

## Product goals

- Create a quick-to-learn test of visual recognition, concentration, and adaptability.
- Support short, medium, and long sessions in a modern browser.
- Work well with mouse, touchpad, and touchscreen input.
- Preserve player preferences and local rankings between browser sessions.
- Use a playful, highly recognizable visual language.
- Offer the full interface in English, Croatian, and German with immediate switching.
- Keep the first release focused on a polished single-player experience.
- Avoid all user-facing references to existing commercial games, brands, or sources of inspiration.

## Core game loop

1. The player enters an optional display name and selects a 10-, 20-, or 50-card challenge.
2. The game selects that many distinct cards from the canonical 57-card deck and shuffles their order.
3. The first two cards appear and the timer starts immediately.
4. The player clicks or taps the one symbol shared by both cards. The matching symbol may be selected on either visible card.
5. A correct selection receives immediate feedback. The revealed stack card becomes the player's current card, and the next card is shown.
6. An incorrect selection shows a non-blocking warning and may play an error sound. It does not add a time penalty, lock input, reveal the answer, or change the cards.
7. The loop continues until the final adjacent pair is solved.
8. The timer stops, the result is saved locally if it is among the best 10, and the results screen compares it with the ranking for that challenge size.

## Game workflow

During a challenge, choose the shared symbol on either visible card. A correct selection advances the stack; an incorrect selection only gives a warning while the timer continues.

![Active matching game: the player finds the one shared symbol between the current and next cards.](./media/game.png)

After the final match, the game freezes the elapsed time, stores a result among the best 10 of the selected challenge tier, and reports personal-best and ranking feedback.

![Completed challenge result with time, personal-best status, and tier ranking.](./media/record.png)

Challenge size means the total number of cards used in one game, including the initial current card. Consequently:

| Challenge | Total cards | Matching decisions |
| --- | ---: | ---: |
| Short | 10 | 9 |
| Medium | 20 | 19 |
| Long | 50 | 49 |

## Card mathematics

The canonical deck contains exactly 57 cards, with 8 distinct symbols on every card, drawn from a library of 57 distinct symbols. It is based on the finite projective plane of order 7:

- there are 57 symbols (points) and 57 cards (lines);
- every card contains 8 symbols;
- every symbol occurs on 8 cards;
- every pair of different cards shares exactly one symbol.

The card definitions are fixed: a deterministic function in `src/domain/deck.ts` builds the same deck every time the app loads. Runtime randomization may change a symbol's placement, size, and rotation, but must never change card membership. Any subset of distinct cards retains the exactly-one-match property, so 10-, 20-, and 50-card games can be sampled safely from the full deck.

The generated deck must be verified automatically. Tests must assert stable card membership, the deck size, symbols per card, lack of duplicates within a card, symbol occurrence count, and exactly one intersection for every pair of cards.

## Symbol library and art direction

The library contains 57 immediately recognizable objects. The initial subjects are:

1. bird
2. tree
3. anchor
4. target
5. cheese
6. stone
7. ice cube
8. igloo
9. carrot
10. treble clef
11. star
12. moon
13. sun
14. crown
15. key
16. apple
17. mushroom
18. flower
19. fish
20. boat
21. bell
22. candle
23. heart
24. lightning bolt
25. umbrella
26. house
27. mountain
28. leaf
29. cup
30. clock
31. ladder
32. shell
33. balloon
34. cat
35. dog
36. turtle
37. butterfly
38. guitar
39. drum
40. hammer
41. magnet
42. rocket
43. airplane
44. train
45. bicycle
46. camera
47. book
48. pencil
49. snowflake
50. castle
51. boot
52. glasses
53. diamond
54. cloud
55. acorn
56. ladybird
57. compass

The list may change during the first visual iteration if testing reveals ambiguity, but IDs used by the card definitions must remain stable once results or released decks depend on them.

Each icon should be created specifically for the project, reviewed for visual quality, and stored in the repository as a reusable asset. This artwork is [not built yet](#specified-but-not-built-yet): today the game draws every symbol with an icon from the Lucide library. A symbol has one canonical appearance everywhere in the game. Source artwork and production notes should also be versioned where available so replacements are intentional and reproducible.

The intended visual style is playful 1990s clip art:

- a thick, clean black outer outline;
- a bold silhouette and one dominant fill color;
- minimal internal detail;
- no photographic texture;
- no complex shadows;
- no gradient unless a subtle gradient is required for legibility;
- recognizable when small or rotated;
- distinguishable by shape, never by color alone.

Colors should be balanced across the library and fit the depicted object. For example, the tree is green, the treble clef brown, the anchor steel blue, the carrot orange, the cheese yellow, and the ice cube light blue. Similar-colored icons must have clearly different silhouettes, and every symbol has exactly one icon and one color — two symbols must never share the same glyph.

## Card presentation

Cards are circular or strongly rounded, with a clear edge, clean high-contrast background, and generous internal spacing. Their eight symbols form a loose, playful composition rather than a grid.

For each card rendering, the layout system may vary position, rotation, and size within controlled bounds. It must guarantee that:

- all eight symbols are fully inside the usable card area;
- symbols and their tap targets do not overlap;
- every symbol remains recognizable at its minimum size;
- no symbol dominates at its maximum size;
- touch targets remain comfortably selectable;
- rotation does not make the subject ambiguous;
- symbols are not mirrored;
- the layout remains usable on supported screen sizes.

Controls share one vocabulary across every screen: a filled yellow button for the single forward action of a screen, an outlined button for navigation, and red for the one destructive action. Help, rankings, settings, and about end with the same full-width back button, so leaving them looks identical. The results screen ends with its three actions instead.

The layout limits are conservative and human-readable. Exact size, rotation, and spacing values are tuning parameters to be refined after playtesting. The current values are in `src/domain/layout.ts`, in percent of the card width: eight fixed positions in a ring, each shifted by up to 1.25 per axis, symbols of 16 to 19, and touch targets of 20. The rotation is up to 55 degrees in either direction.

A deterministic layout seed should be available in development and tests so a problematic arrangement can be reproduced. Tests pass a seed to the layout function; seeing or setting it in the running game is [not built yet](#specified-but-not-built-yet).

## Screens and states

### Main menu

![Main menu with the language switcher, the name field, the three challenge sizes, the start button, and the buttons to the other screens.](./media/menu.png)

The menu contains:

- game title and short timed-challenge description;
- a language switcher (EN / HR / DE) that changes the whole interface immediately;
- optional player name of up to 24 characters;
- clearly selected 10-, 20-, or 50-card challenge;
- start button;
- access to help, rankings, settings, and about;
- the current application version;
- remembered name, language, and preferences from the previous session.

If the name is empty, the result is stored with an empty name and every view falls back to the localized default (`Player` / `Igrač` / `Spieler`) at display time, so switching languages never leaves stale names in the rankings.

### Help

Help uses short, nontechnical instructions. It explains the one-shared-symbol rule, selecting on either card, card progression, the never-pausing timer, and that wrong picks only show a warning.

It should also have a visual example and explain challenge sizes, rankings, randomized layouts, and how to leave or restart. These parts are [not built yet](#specified-but-not-built-yet).

### Preparing

The game selects and shuffles distinct cards and gives each one a layout seed, then starts the timer and shows the first playable pair. This takes one step without a screen of its own, because the icons are part of the app and need no loading. Preparation time is not included in the result.

### Active game

The screen shows:

- the player's current card;
- the next card from the stack;
- running timer;
- completed decisions and total, as text ("3 of 9 matches");
- a leave control;
- a one-line help reminder ("Find the symbol that appears on both cards.").

The number of remaining decisions, a graphical progress indicator, and a restart control are also specified but [not built yet](#specified-but-not-built-yet).

The two card roles must be visually clear. Input is briefly guarded during a successful transition to prevent double-processing.

### Completed and results

After the final correct match, input is disabled and the recorded time is frozen. The results screen shows the player name, challenge size, final time, number of incorrect selections, ranking position and personal best when they apply, and actions to replay, view the ranking, or return to the menu.

Elapsed time is the only ranking criterion. Incorrect selections are a secondary statistic, shown on the results screen but not stored. Average time per match and fastest match may be added; they are [not built yet](#specified-but-not-built-yet).

### Settings

Settings offers persisted toggles for feedback sounds and reduced animations, plus a confirmed action that clears all local game data (rankings, name, and preferences).

### About

About names the author with a contact address, states the licence as GPL-3.0-or-later and links to the [LICENSE](./LICENSE) file, shows the running application version, and links to the source repository. An installed PWA never shows the repository, so this is where a player learns who wrote the game and what the licence grants.

### Abandoned or restarted

Leaving requires confirmation because it discards the run. An abandoned run is never ranked.

Restarting during a run is [not built yet](#specified-but-not-built-yet). It must require the same confirmation, keep the selected challenge size, reset progress and the timer, and select and shuffle a new set of cards. Today a player leaves and starts again from the menu.

## Timer behavior

The timer must measure continuously elapsed real time from the moment the first playable pair appears until the final correct selection. One detail is [not built yet](#specified-but-not-built-yet): outside Windows the browser clock [may stand still while the device sleeps](https://developer.mozilla.org/en-US/docs/Web/API/Performance/now#ticking_during_sleep).

The game never pauses the timer, not for tab changes, window minimization, orientation changes, or loss of focus. The implementation derives the display from a monotonic clock (`performance.now()`) rather than counting render intervals or reading the wall clock, so background throttling cannot make a run appear faster and a system clock adjustment mid-run cannot corrupt or shorten the recorded time. Only the completion date stored with a ranking entry uses the wall clock.

The active display shows minutes and seconds; the result and ranking views also show hundredths of a second. Results are measured and stored in whole milliseconds.

There is no pause function in the MVP because the stakeholder decision is that the timer never stops during an active run.

## Feedback and sound

A correct selection briefly highlights the shared icon on both cards and shows the next pair after 240 ms, also with reduced motion. Input is guarded during this time. Animation should feel responsive and must not add meaningful forced delay.

An incorrect selection triggers a small warning above the cards. An optional error sound may play. The warning is non-modal, does not block further input, and stays until the next correct selection. A warning that disappears by itself and a brief visual response on the selected icon are [not built yet](#specified-but-not-built-yet). Repeated incorrect selections are allowed and have no effect other than the time they cost.

The game is fully playable without audio. Sound has an on/off preference, is off by default, and respects browser autoplay restrictions.

## Rankings and persistence

Rankings are local to the current browser and device. There are independent leaderboards for 10-, 20-, and 50-card games. Lower elapsed time ranks higher.

Each ranking:

- stores and displays the best 10 results;
- shows position, player name, and time; the result date is stored, but showing it is [not built yet](#specified-but-not-built-yet);
- permits duplicate player names and multiple entries by the same name;
- resolves equal times by first completed result first;
- shows placeholders when fewer than 10 results exist;
- reports the rank of a new result that is among the best 10, and whether it is a personal best for the exact player name and challenge size.

A result is a personal best when no stored result of the same name and size is faster. A first result and an equal time therefore count too, and results that dropped out of the best 10 are not compared. The rankings screen shows the challenge size selected in the menu.

The same time-based rule is the benchmark: a result is compared only with results in its own challenge tier. No predefined percentile or global benchmark is part of the MVP. Because data is browser-local and editable by the device owner, rankings are casual feedback rather than cheat-resistant competition.

Local persistent data includes rankings, previously used player name, personal bests derived from results, language, sound/motion preferences, and selected challenge size. Stored data has an explicit schema version and is validated when loaded: invalid settings are reset and invalid ranking entries dropped one by one, and everything valid is kept. Data that cannot be interpreted (invalid JSON or a newer version) is copied to a `recognizer-game:v1:backup-<n>` key before new data is saved, unless an identical backup exists. The settings screen provides a confirmed action to clear all game data, including these backups.

## Responsive design and accessibility

The MVP supports current desktop and mobile browsers, portrait and landscape layouts, mouse, touchpad, and touchscreen. Up to a width of 650 px the cards stack vertically; on wider screens they sit side by side. Symbols and controls must remain legible and tappable in both arrangements.

Additional requirements:

- text and controls have sufficient contrast;
- visible focus states and semantic controls support keyboard navigation outside the visual matching task;
- accessible labels identify controls and status messages;
- color is never the only feedback or symbol distinction;
- nonessential motion can be reduced or disabled, including via `prefers-reduced-motion`;
- warnings are announced without stealing focus;
- the interface remains usable with sound disabled.

The symbol-matching interaction is primarily visual. Full nonvisual gameplay is not an MVP promise, but menus, settings, rankings, and game controls should use accessible web semantics.

## Languages

All visible interface text is translated into English, Croatian, and German. The main menu offers an EN / HR / DE switcher; changing the language re-renders the whole interface immediately, updates the document `lang` attribute (so screen readers and hyphenation follow), and persists the choice with the other preferences. User-facing strings live in a typed translation table, so a missing translation in any language is a compile-time error, and plural forms follow each language's real grammar rules. Long translated words hyphenate instead of overflowing the layout; automated tests check this per language for the menu and help.

Some texts are not in the table. The app description for browsers and installation (`index.html`, `vite.config.ts`) is English only. The accessible names of the symbol buttons are English in every language; translating them is [not built yet](#specified-but-not-built-yet). The screen shown after a crash deliberately has one fixed text in all three languages, so that it cannot fail with the rest of the app.

## Recommended technical approach

Build the MVP as a TypeScript single-page web application using React and Vite. Use CSS for responsive layout and lightweight transitions, static generated image assets for symbols ([not built yet](#specified-but-not-built-yet); today Lucide vector icons), and browser storage for rankings and preferences. A progressive web app manifest and service worker can make the built game installable and usable after its assets have been cached, without requiring a native application or backend.

Recommended supporting tools:

- Vitest for deck mathematics, state, ranking, persistence, and layout unit tests;
- Testing Library for component interaction tests;
- Playwright for critical desktop and mobile game flows;
- ESLint and Prettier for consistent source quality.

The domain logic should remain independent from React: deck construction, run state, time calculation, ranking insertion, persistence migration, and seeded card layout should be testable as pure TypeScript modules. This separation also leaves room for future multiplayer clients without putting networking concerns into the MVP.

## Architecture

```mermaid
flowchart TD
  Menu[Menu and preferences] --> Challenge[Shuffled challenge]
  Deck[Verified 57-card deck] --> Challenge
  Challenge --> Run[Game run with stable card-layout seeds]
  Run --> Cards[Two responsive symbol cards]
  Cards --> State[Pure game state transitions]
  State --> Timer[Monotonic run timer]
  State --> Results[Completed result]
  Timer --> Results
  Results --> Rankings[Tier-specific rankings and personal best]
  Rankings --> Storage[Versioned browser storage]
  Storage --> Menu
```

The deck and game rules are pure TypeScript modules. React renders the menu, cards, timer, and result views around that state. Rankings and preferences are validated before being read from browser storage, so malformed local data is repaired field by field; only data that cannot be interpreted falls back to defaults, after a backup.

See [C4_architecture.md](./documents/C4_architecture.md) for the full C4 documentation: system context, containers, components, the domain code model, a runtime sequence, and the deployment view.

## Running and verifying the game

You need Node.js 22.22.2 or later in the 22 line, 24.15.0 or later in the 24 line, or 26 and newer (`engines` in `package.json`). Install the locked dependencies and run the browser development server:

```bash
npm ci
npm run dev
```

The full local verification sequence is:

```bash
npm run format:check
npm run docs:check-links
npm run lint
npm run typecheck
npm test              # unit tests with the 99 % coverage gate
npm run test:mutation # mutation tests with the 80 % score gate
npm run build
npm run sbom          # software bill of materials in sbom/, generated and verified
npm run test:e2e
```

Before the first end-to-end run, install the browser it uses with `npx playwright install chromium` (both the desktop and the mobile project run on Chromium). The Playwright suite builds the production bundle and tests it through `vite preview`, so the end-to-end runs exercise the real deployable artifact, including the service worker. With `E2E_REUSE_BUILD=1` it serves the existing `dist/` instead of building again; use that only directly after a successful build of the same files.

Run all of these checks except the mutation tests through the local pipeline:

```bash
./localPipeline.sh
```

Use `./localPipeline.sh --install` after a fresh checkout, `--skip-e2e` when browser tests cannot run locally, and `--report-dir reports/local-pipeline` to retain per-stage logs and the final summary.

Independent stages run at the same time, in up to four lanes. The output of these stages appears stage by stage when all of them are done. The type check runs once, so the build stage only bundles, and the browser tests use the bundle of that stage. A failed stage does not stop the others: the summary lists the result and the duration of every stage, and the exit status is 1 if any of them failed.

```mermaid
flowchart LR
  Install[npm ci or existing node_modules] --> Docs[Markdown link check]
  Docs --> Format[Prettier check]
  Docs --> Types[TypeScript check]
  Docs --> Unit[Vitest unit and component tests]
  Docs --> Build[Production PWA bundle]
  Format --> Lint[ESLint]
  Build --> Sbom[SBOM generation and check]
  Lint --> Browser[Playwright desktop and mobile tests]
  Types --> Browser
  Unit --> Browser
  Sbom --> Browser
  Browser --> Summary[Stage summary and exit status]
```

### Continuous integration and deployment

The same stages run automatically on GitHub Actions (`.github/workflows/ci.yml`) for every push to `master` and every pull request; every run keeps the SBOM as an artifact, and a failing run uploads the Playwright traces. The mutation tests run in parallel, one job per shard; `stryker.config.mjs` defines the shards. The job `mutation` then merges their reports with `scripts/mergeMutationReports.mjs`. It fails when a shard or a production file is missing, when a file is in two shards, or when the score of the whole repository is below 80 %. The artifact `mutation-report` is the merged result; the artifacts `mutation-shard-*` have the HTML reports.

A second workflow (`.github/workflows/deploy-pages.yml`) starts when CI has passed for a push to `master`; a commit that fails CI is not deployed. It builds that commit with the GitHub Pages base path and publishes the site to the live URL above. It does not repeat any tests: the README badges for line coverage, branch coverage and mutation score come from the artifacts of the same CI run and are part of the published site. It always deploys the newest commit that passed, so repeating an old CI run cannot bring back an old version. Started by hand, it deploys that commit again; this works for 90 days, as long as GitHub keeps the artifacts.

Dependabot and two more workflows guard dependencies and code. Dependabot checks npm packages and workflow actions weekly. `.github/workflows/dependency-review.yml` blocks a pull request that adds a dependency with an advisory of high or critical severity or an AGPL licence. `.github/workflows/codeql.yml` runs CodeQL static analysis on every push to `master`, every pull request, and weekly, so new queries still reach `master` during quiet periods.

The production build includes a web app manifest and service worker. Once the app has loaded successfully, the browser can offer installation and serves the cached application shell and game assets while offline. Local rankings are browser storage, not part of the service-worker cache.

The rendered symbol system uses a fixed, catalog-complete mapping to vector icons from the Lucide library (`src/components/symbolIcons.ts`): every symbol has a stable silhouette, one defined primary color, and a dark outline. The catalog and its rendering coverage are automatically tested. See [REVIEW_AND_WORKFLOW.md](./documents/REVIEW_AND_WORKFLOW.md) for the architecture review, corrective priorities, and Mermaid workflows.

### Software bill of materials

The workflow `.github/workflows/release-sbom.yml` attaches two files to every published [release](https://github.com/marcelpetrick/recognizer/releases): `recognizer-<version>.spdx.json` (SPDX 2.3) and `recognizer-<version>.cdx.json` (CycloneDX 1.5). Releases published before the workflow existed have them only if the owner started it by hand for their tag.

Download the files of a release and check that this repository's workflow made them (needs the [GitHub CLI](https://cli.github.com/)):

```bash
gh release download vX.Y.Z -R marcelpetrick/recognizer --pattern 'recognizer-*.json' --dir sbom
gh attestation verify sbom/recognizer-X.Y.Z.spdx.json -R marcelpetrick/recognizer
gh attestation verify sbom/recognizer-X.Y.Z.cdx.json -R marcelpetrick/recognizer
```

To check the content too, check out the tag, run `npm ci`, and compare the downloaded files in `sbom/` with the lockfile and a fresh build: `npm run sbom -- --verify`. Without `--verify` the command writes new files for the current checkout.

Both files list the same packages: everything in `package-lock.json`, including optional binaries for other platforms that a given machine never installs. Each package has one role:

| Role | Meaning | CycloneDX | SPDX relationship to the game |
| --- | --- | --- | --- |
| Runtime | Its code is in the production build, or the lockfile does not mark it as development | `scope: required` (`optional` for an optional package that is not in the build) | `RUNTIME_DEPENDENCY_OF` |
| Development | Used only to build or test, not shipped | `scope: excluded` and the property `cdx:npm:package:development` | `DEV_DEPENDENCY_OF` |

The source maps of a production build decide what is shipped. That is why the Workbox packages in the service worker count as runtime although npm installs them through a development dependency. Small helpers that the build tools generate into the output (Vite, `vite-plugin-pwa`, `workbox-build`) are not traced: those tools are listed as development. The licences are the ones the packages declare.

## MVP scope

The MVP includes:

- browser-based single-player play;
- the verified canonical 57-card deck and 57-symbol library;
- 8 symbols per card and exactly one common symbol per card pair;
- 10-, 20-, and 50-card challenges;
- shuffled subsets and collision-free visual layouts;
- continuously running monotonic timer, progress as text, correct/incorrect feedback, and results;
- local rankings, personal bests, preferences, and data clearing;
- English, Croatian, and German interface with immediate switching;
- main menu, help, rankings, settings, about, responsive game screen, and results views;
- mouse, touchpad, and touchscreen support;
- one fixed icon and color per symbol, drawn with the Lucide library (repository-owned artwork is [not built yet](#specified-but-not-built-yet));
- optional installable/offline browser mode after initial load.

The MVP does not include online accounts, global rankings, live multiplayer, tournaments, social integration, paid features, or cheat-resistant scoring. Multiplayer and tournaments are future concepts only.

## Specified but not built yet

These requirements still stand, but the game does not meet them today:

- **Active game:** a graphical progress indicator, the number of remaining decisions, and a restart control with confirmation.
- **Device sleep:** a timer that keeps counting in every browser.
- **Incorrect selection:** a warning that disappears by itself, and a visual response on the selected icon.
- **Rankings:** the date of each result. It is stored but not shown.
- **Help:** a visual example, and explanations of challenge sizes, rankings, randomized layouts, and leaving or restarting.
- **Symbol artwork:** repository-owned generated icons made for this project. Today the symbols are Lucide icons, and some are stand-ins for the listed subject: a cooking pot for the cheese, a tent for the igloo, a bug for the butterfly.
- **Accessible symbol names:** Croatian and German versions.
- **Layout seed:** a way to see or set it in the running development version.
- **Secondary statistics (optional):** average time per match and fastest match.

## Acceptance criteria

The MVP is complete when the following is true. Notes in parentheses mark what is [not built yet](#specified-but-not-built-yet).

- the application runs in supported modern browsers at desktop and mobile sizes;
- the player can enter a name and complete each challenge size;
- a challenge contains exactly the selected total number of distinct cards;
- every displayed card has eight symbols and each visible pair has exactly one shared symbol;
- automated tests verify the entire 57-card construction;
- randomized layouts keep every symbol visible, separate, recognizable, and selectable (some icons are stand-ins for their subject);
- selecting the shared symbol on either card advances exactly once;
- an incorrect selection gives non-blocking feedback and does not advance or penalize the score;
- the timer measures continuous real time, stays visible, continues across focus loss, and freezes on the last match (it may stop during device sleep);
- leaving/restarting confirms and never saves an incomplete run (there is no restart control);
- results are ranked by time in the correct tier, with equal times ordered first-come-first-served;
- rankings and preferences survive a page reload and browser restart;
- local data can be cleared only after confirmation;
- help accurately explains the implemented rules (what it says is correct, but some topics are missing);
- the game remains usable without sound and with reduced motion;
- no user-facing text refers to an external commercial game or brand.

## Future direction

The domain model should allow later multiplayer and tournament work, but no networking or tournament UI is required now. A future multiplayer mode could present the same card pair to multiple players and award the round to the first correct response. Tournament formats could later build on those matches. Their identities, results, fairness model, synchronization, and rankings must remain separate from the local single-player timer.

See [IMPLEMENTATION_PLAN.md](./documents/IMPLEMENTATION_PLAN.md) for the original delivery plan.
