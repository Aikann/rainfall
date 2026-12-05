# Rainfall — implementation plan

> Companion to [PROJECT.md](PROJECT.md), which holds the product decisions.
> This plan says **how** and **in which order** we build it. Each step is a
> self-contained unit of work: it can be handed to one agent, ends with green
> tests, and ends with something the maintainer can try.

## Conventions for every step

- Everything in the repository is in English; the UI copy is in French.
- No secrets, personal data or private URLs in the repository, ever.
- A step is **done** when: `npm run check` (types + lint), `npm test` (unit)
  and `npm run test:e2e` (when the step has UI) pass, CI is green, and the
  "Maintainer check" of the step has been done.
- Domain logic stays pure TypeScript in `src/lib/domain/`, with no dependency
  on Svelte, the browser or storage, so it can be unit-tested exhaustively.
- Dates: stored as ISO 8601 strings with UTC offset; all day computations use
  the device's local time zone (Europe/Paris in practice).
- Amounts: millimetres, one decimal, stored as numbers.

## How the maintainer tests

The maintainer has no iPhone. Maintainer checks are done on Windows in Chrome
or Edge: device toolbar (F12 → iPhone viewport) for the look, and "Install
app" from the address bar for the installed/offline behaviour. Safari-specific
behaviour is covered by the Playwright WebKit tests in CI; the first test on a
real iPhone happens with the end user (step 7, or earlier if convenient).

## Tech stack

| Concern          | Choice                                                              |
| ---------------- | ------------------------------------------------------------------- |
| Language / UI    | TypeScript, Svelte 5, Vite                                          |
| Routing          | Hash-based (`#/history`), safe on GitHub Pages                      |
| Charts           | Hand-made SVG components (no chart library)                         |
| Local storage    | IndexedDB through the `idb` wrapper                                 |
| PWA              | `vite-plugin-pwa` (manifest, service worker, offline cache)         |
| Font             | Atkinson Hyperlegible, self-hosted (`@fontsource`), works offline   |
| Online backup    | Google Apps Script web app bound to a Google Sheet (`apps-script/`) |
| Unit tests       | Vitest (+ `fake-indexeddb` for storage)                             |
| End-to-end tests | Playwright, WebKit engine, iPhone viewport, mocked backup           |
| CI / hosting     | GitHub Actions → GitHub Pages on every push to `main`               |
| Phone testing    | `npm run tunnel` (Cloudflare quick tunnel, HTTPS) or the Pages URL  |

## Data model

```ts
type Reading = {
  id: string // UUID, generated on the device
  start: string // ISO datetime: start of the collection interval
  end: string // ISO datetime: when the gauge was read
  amountMm: number // water equivalent, 0.1 mm precision, >= 0
  kind: 'measured' | 'declared-dry'
  snow: boolean // precipitation was (partly) snow
  snowDepthCm?: number // optional
  comment?: string // free text, stored even if unused by the UI
  createdAt: string
  updatedAt: string
  deleted: boolean // soft delete
}

type Settings = {
  firstName: string
  rainyDayThresholdMm: number // default 1
  textSize: 'normal' | 'large' | 'x-large' // default 'large'
  backup?: { url: string; secret: string } // from the setup code
  location?: { latitude: number; longitude: number } // phase 2
}
```

### Domain rules (step 1 implements and tests all of them)

1. **No overlap**: two non-deleted readings never overlap (touching ends are fine).
2. **Default interval**: `start` = `end` of the latest reading, `end` = now.
   With no previous reading, the start must be given by the user.
3. **Gauge not emptied**: the new reading replaces the previous one; its
   interval runs from the previous `start` to now (previous is soft-deleted).
4. **Multi-day readings**: an interval longer than 36 h is _multi-day_.
   - If the user answers "rain fell only since yesterday": split into a
     `declared-dry` reading of 0 mm from `start` to yesterday 00:00, and a
     `measured` reading from yesterday 00:00 to `end` holding the amount.
   - A 0 mm multi-day reading needs no question: all its days are dry.
5. **Day attribution** (Météo-France convention): a non-multi-day reading
   belongs to the calendar day holding most of its interval (ties → the
   earlier day). Several readings on one day add up.
6. **Day status**: `rainy` (total ≥ threshold), `dry` (known, below threshold),
   or `unknown` (no reading, or only covered by a multi-day reading with rain).
7. **Totals**: month/year totals include multi-day readings, assigned to the
   period holding most of their interval; daily charts show them separately.
8. **Comparisons**: year view compares with the previous year _at the same
   date_; month view compares with the same month of the previous year.

## Backup protocol (step 6)

- The **setup code** is `RAIN1-` + base64url(JSON `{ "url", "secret" }`).
- The app sends `POST <url>` with `Content-Type: text/plain` (avoids a CORS
  preflight, which Apps Script cannot answer) and a JSON body
  `{ "secret", "action", ... }`:
  - `upsert` `{ readings: Reading[] }` → upsert rows by `id`;
  - `putSettings` `{ settings }` (without `backup`);
  - `summary` → `{ count, lastUpdatedAt }`;
  - `export` → `{ readings, settings }` for a restore.
- The secret lives in the script's _Script Properties_, never in the repo.
- Sheet `readings`, one row per reading, columns: `id`, `start`, `end`,
  `amount_mm`, `kind`, `snow`, `snow_depth_cm`, `comment`, `created_at`,
  `updated_at`, `deleted`. Sheet `settings`: `key`, `value`. A `setup()`
  function in the script creates both sheets and their headers.
- The app keeps an **outbox** in IndexedDB; it is flushed on launch, on every
  change and when the device comes back online.

## Steps

Dependencies: 0 → (1 ∥ 3) → 2 → 4 → 5 → 6 → 7. Steps 1 and 3 can run in
parallel (pure logic vs. visual shell). Phase 2 steps (8–9) may be done before step 7; to be decided.

### Step 0 — Project skeleton, PWA and deployment

- Scaffold Vite + Svelte 5 + TypeScript; Prettier, ESLint, `svelte-check`.
- Scripts: `dev`, `build`, `preview`, `check`, `test`, `test:e2e`, `tunnel`.
- `vite-plugin-pwa`: manifest (French name, icons, standalone, portrait),
  service worker with offline caching of the app shell.
- Placeholder home page that says it is installed and works offline.
- GitHub Actions: check + tests on PRs and pushes; deploy to Pages on `main`.
- `CLAUDE.md` with the conventions above.
- **Maintainer check**: open the Pages URL on the iPhone, add to home screen,
  open it in airplane mode. Try `npm run dev` and `npm run tunnel`.

### Step 1 — Domain core (pure logic)

- `src/lib/domain/`: types, interval rules 1–4, day attribution 5–6,
  statistics 7–8 (month/year totals, rainy days, wettest day/month, comparisons).
- Exhaustive Vitest suite, including DST changes, midnight edges, empty data,
  multi-day splits and the "not emptied" replacement.
- **Maintainer check**: read the test names; they read as the rule book.

### Step 2 — Local storage

- `src/lib/storage/`: IndexedDB schema (readings, settings, outbox), a
  repository API used by the UI (`listReadings`, `saveReading`, …) that
  enforces the domain rules, `navigator.storage.persist()` request.
- Schema versioning/migrations from day one.
- Tests with `fake-indexeddb`.

### Step 3 — Design system and app shell

- Design tokens from the mockups (colours, Atkinson Hyperlegible, sizes),
  three text sizes, high contrast, 44–80 px touch targets, safe areas.
- Components: big button, card, stepper (− / + with tap-to-type), segmented
  control, bottom tab bar, page header, list row, tag.
- Routing and empty screens for: first launch, home, new reading, history,
  readings, settings.
- **Maintainer check**: navigate the empty app on the phone; judge legibility.

### Step 4 — Recording readings

- First launch: first name (setup code can be skipped until step 6).
- Home: greeting, last reading, month summary, "Nouveau relevé", "Pas de pluie".
- New reading: prefilled interval with "Modifier", stepper, "emptied?"
  question, snow and comment, multi-day question screen.
- Readings tab: list grouped by month with tags; tap to edit or delete.
- Playwright scenarios for each flow.
- **Maintainer check**: record a week of fake readings on the phone.

### Step 5 — History

- Month and year views with SVG charts, totals, comparisons, stat tiles,
  previous/next navigation, legends; accessible labels on every chart.
- Settings: text size, rainy-day threshold (advanced section).
- **Maintainer check**: browse seeded demo data (a dev-only seeding command).

### Step 6 — Online backup

- `apps-script/Code.gs` (+ `appsscript.json`) implementing the protocol and
  `setup()`; documented deployment procedure in `docs/BACKUP_SETUP.md`.
- Setup-code generator page for the maintainer (dev-only route or script).
- Outbox sync, status indicator, loss detection (summary vs. local) and restore.
- Tests: protocol client against a fake server; script logic unit-tested.
- **Maintainer check**: create the _test_ Google Sheet with the procedure,
  configure the phone, record, wipe local data, restore.

### Step 7 — Hardening and release

- Accessibility pass (VoiceOver labels, contrast, text sizes), offline
  behaviour, update flow of the service worker, error messages in French.
- Maintainer guide: install on the iPhone, create the real Sheet, send the code.
- **Maintainer check**: install for the real user with the real Sheet.

### Phase 2

- **Step 8 — Open-Meteo**: home location (set once, GPS or manual), daily
  reference precipitation, "mon relevé vs la météo" comparison, favourite
  places elsewhere.
- **Step 9 — Animations**: chart entry/transition animations, home screen and
  page transitions; respect `prefers-reduced-motion`.
- **Later**: daily reminder notifications.
