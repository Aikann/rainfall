# Rainfall — project brief

> Living document. Status: **scoping done**; implementation follows
> [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md), which also holds the
> technical choices, data model and backup protocol.

## Goal

A small Progressive Web App (PWA) to record **daily rainfall readings** from a
rain gauge and explore the history of those readings through clear, pleasant
charts.

## Users

- One primary user, recording readings daily from an **iPhone**.
- Single user, single iPhone, single location, single rain gauge (may evolve).
- The app must be obvious to use, with daily entry taking a few seconds.
- **Accessibility first**: large text, high contrast, large tap targets; key
  figures readable at a glance without zooming.
- UI language: **French** (repository stays in English).

## Constraints

- **Nothing to install**: distributed as a PWA ("Add to Home Screen" from
  Safari on iOS).
- **Static hosting**: GitHub Pages, no backend server of our own.
- **Public repository**: no secrets, personal data or private URLs may be
  committed. Anything private is configured on the device at setup time.
- Everything in the repository (code, docs, commits) is written in **English**.

## Development and testing

- The maintainer develops on Windows; Claude runs in WSL. Tooling must let the
  maintainer test the app easily and regularly: in a desktop browser on
  Windows, and on a real iPhone (PWA install requires HTTPS).
- Automated tests are expected (the reading/interval logic above all).
- Tooling: see [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).

## Data

- Readings are stored **locally on the device** (works offline).
- Readings are also **backed up online** so that they are never lost, even if
  the local data disappears (phone change, iOS storage eviction, app removed).
- Candidate for online storage: a **Google Sheet** owned by the family, which
  also gives a human-readable copy of the data.

## Features (high level)

1. Enter today's reading (and correct past ones).
2. Browse the history: charts and summaries (design to be defined).
3. Sync with the online store; restore everything from it on a fresh device.
4. Reference rainfall data from an external source, to compare the user's
   readings with it and to look at rainfall elsewhere (second phase, after
   entry, history and backup).

## External rainfall data (step 8)

[Open-Meteo](https://open-meteo.com/) — free, no API key, CORS enabled
(called directly from the PWA): daily `precipitation_sum` for any
coordinates, in the Europe/Paris time zone. Past days come from the
historical-forecast API (archived high-resolution model runs, from 2022),
recent days and the forecast from the forecast API. Values are model
estimates, not measurements: the app always labels them « Open-Meteo
(estimation) ». The towns are chosen on the device by name (geocoding
search, no GPS), kept in the settings and backed up to the Sheet, never
committed.

- **History**: when the home town is set, the month chart pairs each day's
  reading with a grey estimate bar (also on days without a reading), and a
  card compares gauge and estimate over the days known on both sides. The
  year chart shows the monthly estimate as a grey mark (no third bar).
- **« Ailleurs »** (4th tab): the home town first, then favourite towns,
  each with the last 7 days, yesterday and tomorrow; a town's page adds the
  forecast, month and year totals and a comparison with the home gauge.
  Towns are found by name and starred to become favourites.
- **The mascot's anecdote**: on the home screen, the mascot (a rain drop or a frog, chosen in the settings) says
  one short fact a day (favourite towns, 40 reference towns across France,
  the gauge's own records, the forecast); tapping it gives another one.
  France rankings are among a fixed list of 40 towns, said as such: Open-Meteo
  cannot rank every place in France.

## Open questions

Tracked in the scoping discussion; decisions are recorded below as they are made.

## Decisions

- **One location, one gauge.** No multi-site support for now.
- **No reading ≠ 0 mm.** Periods without a reading are unknown, never zero.
- **Readings cover a time interval**, not a calendar day. Intervals may never
  overlap. A reading measures the rain collected since the gauge was last
  emptied:
  - Default interval: from the end of the previous reading to now (no gaps, no
    overlaps, no input needed). Bounds can be edited manually; with no previous
    reading the start date is asked.
  - On entry the app asks whether the gauge was emptied since the last reading.
    _No_ → the new reading replaces the previous one (interval extended).
    _Yes_ → a new interval follows the previous one.
- **Day attribution (Météo-France convention)**: a reading is attributed to the
  calendar day holding most of its interval (a reading at 8 am counts for the
  day before). Intervals spanning several days count in monthly/yearly totals
  but not in daily values; days only covered by them are neither rainy nor dry.
- **Multi-day readings**: when a reading covers more than 36 hours, the app
  asks once: "La pluie est-elle tombée depuis hier à la même heure ?"
  _Oui_ ("les jours d'avant étaient secs") → the days before are stored as dry
  (0 mm, flagged as _declared dry_) and the amount covers the last 24 hours,
  attributed by the day rule. _Non, ou je ne sais pas_ → kept as one
  multi-day reading: counted in monthly/yearly totals, shown apart in daily
  charts, and its days are neither rainy nor dry. A 0 mm multi-day reading
  makes all its days dry without asking.
- **"No rain" shortcut**: a one-tap button on the home screen records 0 mm.
- **Snow**: stored as water equivalent (mm) plus a "snow" flag; snow depth (cm)
  is optional. Entry must stay simple: the extra fields stay out of the way.
- **Rainy day threshold**: ≥ 1 mm by default, configurable in a secondary
  settings screen.
- **Precision**: amounts entered with one decimal (gauge graduation unknown).
- **Screens** (mockups validated in principle): first launch (first name +
  setup code), home ("Bonjour <first name>", last reading, month summary,
  "Nouveau relevé" and "Pas de pluie" buttons), new reading, multi-day
  question, history (month / year tabs), readings list (own tab, tap to edit),
  settings (text size, backup status, advanced: rainy-day threshold, setup
  code, restore).
- **Amount entry**: − / + buttons (0.5 mm steps) by default; the numeric
  keyboard only appears when the user taps the value to type it.
- **First name**: asked at first launch, stored on the device and in the
  backup, never in the repository.
- **Later**: daily reminder notifications; animations (charts, home screen,
  transitions) for a smooth, pleasant experience.
- **The Google Sheet is the reference copy; the phone is the working copy.**
  Readings are created and edited only in the app, which pushes every change
  to the Sheet. Manual edits in the Sheet are not supported.
  - Protection against local data loss: the app requests persistent storage;
    on each launch with network it compares a cheap summary of the Sheet
    (row count, last change) with local data and offers a restore when the
    Sheet holds more. A fresh or wiped install restores from the Sheet.
  - Transport: a Google Apps Script web app bound to the Sheet, called with a
    shared secret. Its URL and secret are entered on the device, never committed.
  - One row per reading, upserted by reading id; deletions are soft (a
    `deleted` flag), so nothing is ever erased.
  - Offline-first: every change is saved locally at once and queued; the queue
    is flushed whenever the app is open and online (iOS has no background
    sync). A discreet indicator shows "saved online" or "pending".
- **Extra data per reading**: snow (flag/amount, details TBD) and a free-text
  comment. Comments are stored even if the app does not exploit them yet.
- **Statistics**: cumulative totals, comparisons between periods/years and
  number of rainy days are all in scope; the challenge is keeping the UI tidy.
- **No historical import**: history starts with the first reading in the app.
- **Google Sheet owner**: the maintainer's account; the maintainer does the setup.
