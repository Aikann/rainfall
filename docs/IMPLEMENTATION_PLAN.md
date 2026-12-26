# Rainfall — implementation plan

> Companion to [PROJECT.md](PROJECT.md), which holds the product decisions.
> This plan says **how** and **in which order** we build it. Each step is a
> self-contained unit of work: it can be handed to one agent, ends with green
> tests, and ends with something the maintainer can try.

## Conventions for every step

- Everything in the repository is in English; the UI copy is in French.
- No secrets, personal data or private URLs in the repository, ever.
- Each step is developed on a `step-N-…` branch (CI tests every branch) and
  reviewed by an **independent reviewer agent** before it is merged into
  `main`; a final review of the whole project closes the plan.
- `main` is protected (GitHub ruleset): no direct push; it changes only
  through a pull request merged by **rebase**, once the branch's `test`
  check is green and the branch is up to date with `main`. `main` is then
  deployed without running the tests again; to deploy again without a
  change, run the CI workflow on `main` by hand (`gh workflow run CI --ref main`).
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
| Charts           | Hand-made HTML/CSS bar charts (no chart library), table for readers |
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
   A reading's end is strictly after its start; a `declared-dry` reading is 0 mm.
2. **Default interval**: `start` = `end` of the latest reading, `end` = now.
   With no previous reading, the start must be given by the user.
3. **Gauge not emptied**: the new reading replaces the previous one; its
   interval runs from the previous `start` to now (previous is soft-deleted).
   The replacement is a `measured` reading with the new entry's values (amount,
   snow, comment); if it is longer than 36 h it goes through rule 4.
4. **Multi-day readings**: an interval longer than 36 h (strictly) is _multi-day_.
   - If the user answers "rain fell only in the last 24 hours" (UI: "depuis
     hier à la même heure"): split at `end` − 24 h into a `declared-dry`
     reading of 0 mm before, and a `measured` 24 h reading after, holding the
     amount. The measured part is never multi-day; it is attributed by rule 5.
   - A 0 mm multi-day reading needs no question: all its days are dry.
5. **Day attribution** (Météo-France convention): a non-multi-day reading
   belongs to the calendar day holding most of its interval (ties → the
   earlier day), measured in real time (23 h / 25 h days on DST changes).
   Several readings on one day add up.
6. **Day status**: `rainy` (total ≥ threshold), `dry` (known, below threshold),
   or `unknown` (no reading, or covered by a multi-day reading with rain).
   A multi-day reading _covers_ the days daily readings at the same hour would
   have been attributed to: every full day, the first day if it holds at least
   half of it, the last day if it holds more than half of it (8 am Saturday →
   8 am Tuesday covers Saturday–Monday). A day covered by a multi-day reading
   with rain is `unknown` unless its own readings already reach the threshold
   (then `rainy`). Days covered by a 0 mm multi-day reading are `dry`.
7. **Totals**: month/year totals include multi-day readings, assigned to the
   month holding most of their interval (ties → earlier month); the year
   follows the month, so a year total is the sum of its month totals. Daily
   charts show multi-day readings separately. A period with no reading and no
   known day has an unknown total (never 0).
8. **Comparisons**: year view compares with the previous year _at the same
   date_ (1 January → that date; 29 February → 28 February); month view
   compares with the same month of the previous year — for the month in
   progress, with the same days only (1st → that date). "That date" is the
   last day with data: today once it has a known status, otherwise
   yesterday (today's rain is usually read tomorrow morning). Year to date, a
   multi-day reading of the date's month counts if at least half of its
   interval lies before the end of the date, or if the date ends the month.

## Backup protocol (step 6)

- The **setup code** is `RAIN1-` + base64url(JSON `{ "url", "secret" }`).
- The app sends `POST <url>` with `Content-Type: text/plain` (avoids a CORS
  preflight, which Apps Script cannot answer) and a JSON body
  `{ "secret", "action", ... }`:
  - `upsert` `{ readings: Reading[] }` → upsert rows by `id`;
  - `putSettings` `{ settings }` (without `backup`);
  - `summary` → `{ ids }`, every row's id, deleted readings included;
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

- `src/lib/domain/operations.ts`: user operations planned as pure functions
  (`planNewReading`, `planEditReading`, `planDeleteReading`,
  `asksRainSinceYesterday`) returning the readings to write or the errors.
- `src/lib/storage/`: IndexedDB schema (readings, settings, outbox), a
  `Repository` that writes plans atomically (refusing any overlap) and queues
  every change in the outbox; `navigator.storage.persist()` request.
- `src/lib/app-store.svelte.ts`: reactive app state loaded at start-up; the
  only way screens change data.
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

- Month and year views with bar charts, totals, comparisons, stat tiles,
  previous/next navigation (`#/history/month/YYYY-MM`, `#/history/year/YYYY`),
  legends; every chart has a visually hidden table of its values.
- Month: one bar per day (dotted = no reading, nothing for future days);
  multi-day readings listed apart; rainy days and wettest day.
- Year: this year vs last year per month; total compared with last year at
  the same date (a past year: as a whole); rainy days and wettest month.
- Settings: rainy-day threshold (0,2 / 0,5 / 1 / 2 mm) in the advanced section.
- **Demo mode**: opening the app with `?demo` in the address uses a separate
  local database filled with two years of fake readings, with a banner; it is
  never backed up. This is how the history is tried without real data.
- **Maintainer check**: https://aikann.github.io/rainfall/?demo

### Step 6 — Online backup

- `apps-script/Code.gs` (+ `appsscript.json`) implements the protocol and
  `setup()` (creates the sheets and a random secret in the script
  properties). Unit-tested in Node against fakes of the Google services
  (`apps-script/fake-google.ts`); the end-to-end tests serve the same script
  in place of script.google.com.
- Procedure: `docs/BACKUP_SETUP.md`.
- Setup code: `src/lib/backup/setup-code.ts`; the maintainer builds it on the
  unlinked page `#/setup-code`.
- Sync (`src/lib/backup/`): the outbox is sent on launch, after every change,
  when the device comes back online or visible, and every 5 minutes while
  changes wait. The demo database never queues anything.
- Loss detection: after a successful send, the ids on both sides are
  compared. Readings the backup lacks are queued and sent again; if the
  backup has readings the phone lacks, the home screen offers to bring them
  back. A restore merges (most recent version of each reading wins;
  overlapping readings: the backup's beats a phone-only one, else the first
  created stays, the other is marked deleted) inside one IndexedDB
  transaction that reads the local data itself. Entering a code merges the
  backup in before the first send; a code for another sheet queues
  everything. Backup tasks run one at a time; outbox entries carry a unique
  token so a change made during an upload is never acknowledged by it.
- Screens: setup code on the welcome screen (optional, with **Coller**),
  _Réglages → Sauvegarde en ligne_ (status, send now, restore, change code),
  status line on the home screen.
- **Maintainer check**: create the _test_ Google Sheet with the procedure,
  configure the app, record, wipe local data, restore.

### Step 7 — Hardening and release

- Accessibility pass (VoiceOver labels, contrast, text sizes), offline
  behaviour, update flow of the service worker, error messages in French.
- Maintainer guide: install on the iPhone, create the real Sheet, send the code.
- **Maintainer check**: install for the real user with the real Sheet.

### Phase 2

- **Step 8 — Open-Meteo** (mockups O1–O4 « Open-Meteo et Ailleurs »):
  - `src/lib/domain/weather.ts`: estimates by day (`DailyRain`), totals,
    monthly totals, gauge-vs-estimate comparison on days known on both
    sides, ratio between two places.
  - `src/lib/weather/`: Open-Meteo client (geocoding, historical-forecast and
    forecast APIs), fetch planning and cache (`cache.ts`: past days fetched
    once, recent days and forecast refreshed after an hour), localStorage
    persistence and reactive loading (`rain.svelte.ts`).
  - Settings `location` (home town, chosen by name) and `favoritePlaces`,
    backed up (`SETTINGS_KEYS` in `Code.gs`).
  - Routes `#/elsewhere`, `#/elsewhere/<lat>,<lon>/<name>/<region>`,
    `#/elsewhere/add`, `#/settings/home`; 4th tab « Ailleurs ».
  - History: paired grey bars (month), grey marks (year), comparison card.
  - e2e tests mock every `*.open-meteo.com` request.
- **Step 9 — Polish and animations** (done before step 7, branch
  `step-polish`, following the "Finitions" mockups): soft two-layer shadows,
  gradient primary buttons, press feedback (`.pressable`, scale on `:active`,
  hover only for real pointers), frosted tab bar with a pill on the active
  tab, toast sliding from the top with a check mark on success, home cards as
  links, backup status pill, comparison pill (orange drier, blue wetter),
  charts with 2–3 labelled guide lines (`niceScale`) and bars growing from
  the bottom, totals counting up, screens fading in, hold-to-repeat − / +.
  Everything respects `prefers-reduced-motion`; contrast and text sizes are
  unchanged.
  A rain-drop mascot (mockup "D · Goutte brillante") stands next to the
  greeting: it drops in, bounces with a small splash and settles each time
  the home screen opens (`src/lib/ui/Mascot.svelte`, decorative).
  The settings offer a choice of mascot (`mascot`, absent = the drop, kept on
  the device only): **Perle**, the drop, or **Rainette**, a frog in the same
  style that jumps instead. The anecdotes are the same for both.
- **Anecdotes of the mascot** (mockups A1–A2): one short anecdote a day in
  a bubble under « Bonjour », in the drop's friendly but sober voice, without
  category labels; tapping the drop shows another one. Kinds: favourite
  towns (wettest this week, ratios, rain yesterday), home against a
  favourite (days read only), France — a fixed list of 40 reference towns
  fetched once a day in one multi-location request (wettest, driest, home's
  rank; always said « parmi 40 grandes villes de France »), the gauge alone
  (dry streaks, wettest day, a year ago, litres per m², rainy days), the
  forecast, gauge against estimate. Only complete data; never the same kind
  two days in a row nor one seen in the last 7 days (with nothing new, a
  sentence seen more than 3 days ago may come back); no bubble when nothing
  certain; a few quantity sentences also come as concrete comparisons
  (glasses, watering cans, bathtubs on a 100 m² roof, water up to the knees),
  never forced, from the gauge only; switch « Anecdotes de la mascotte » in the settings (`showAnecdotes`,
  absent = on). When the weather is slow, the drop speaks after 5 s with
  what has answered (not kept as the anecdote of the day); the real choice
  takes its place once every source has answered. Code: `src/lib/anecdotes/` (one pure function per kind, a
  choice seeded by the day, history in localStorage).
- **Records since 1940** on a town's page: the wettest and the driest
  complete year, from the Open-Meteo archive (ERA5 reanalysis, said in a
  note), fetched only when the page opens and cached as yearly totals.
- **History of a town**: a « Historique » button on a town's page opens
  `#/elsewhere/history/<month|year>[/<period>]/<lat>,<lon>/<name>/<region>`,
  on the current year by default: the town's estimated rain month by month
  (year view) or day by day (month view), total, rainy days and wettest
  month or day, any period from 1940 (‹ › arrows and native month / year
  lists). From 2022 the usual estimates (`placeRain`); before, the daily
  archive (ERA5), a whole year per request, kept in memory only
  (`archive.svelte.ts`), with a note saying it is less precise. Nothing is
  fetched before the history opens; no comparison on the charts.
- **Later**: daily reminder notifications.
