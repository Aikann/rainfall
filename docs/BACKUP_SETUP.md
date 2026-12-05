# Setting up the online backup

The app backs up every reading to a Google Sheet through a small Apps Script
web app (`apps-script/Code.gs`). This page explains how to set one up. It
takes about 15 minutes and is done once per Sheet.

Use **two separate Sheets**: a _test_ one for trying the app, and the _real_
one for the end user's phone. Each has its own script, address and setup code,
so tests never mix with real data.

> The script address, the secret and the setup code are private. Never put
> them in the repository, an issue or a commit message.

## 1. Create the Sheet and the script

1. Open <https://sheets.new> (signed in with the Google account that will own
   the data) and name the spreadsheet, e.g. `Pluviomètre (test)`.
2. Menu **Extensions → Apps Script**. A new project opens with a `Code.gs`
   file.
3. Replace all the content of `Code.gs` with the content of
   [`apps-script/Code.gs`](../apps-script/Code.gs) from this repository, then
   save (💾 or Ctrl+S). Optionally name the project, e.g. `Pluviomètre`.
   (`apps-script/appsscript.json` is for reference only: the deployment
   settings below are what count.)

## 2. Run `setup` once

1. In the toolbar, choose the function **`setup`** in the drop-down list, then
   click **Run**.
2. Google asks for authorization: **Review permissions**, choose your account.
   A warning says the app is not verified (it is your own script): click
   **Advanced**, then **Go to Pluviomètre (unsafe)**, then **Allow**.
3. The execution log shows a line `Secret (to paste in the setup-code page): …`.
   Copy the secret (the long string of letters and digits).

The script has created two tabs in the Sheet: `readings` and `settings`, with
their column headers. Running `setup` again is harmless: it keeps the data and
the secret.

## 3. Deploy as a web app

1. **Deploy → New deployment**. Click the gear next to _Select type_ and
   choose **Web app**.
2. Settings:
   - _Description_: anything, e.g. `v1`;
   - _Execute as_: **Me**;
   - _Who has access_: **Anyone**. The phone calls the script without a
     Google sign-in; the secret is what protects it.
3. **Deploy**, then copy the **Web app URL** (it ends with `/exec`).

## 4. Build the setup code

1. Open <https://aikann.github.io/rainfall/#/setup-code> (this page is not
   linked from the app). Nothing typed there is stored or sent.
2. Paste the web app URL and the secret. The page shows the setup code
   (`RAIN1-…`). Click **Copier**.
3. Send the code to the phone, e.g. by text message.

## 5. Configure the app

- **First launch**: on the welcome screen, enter the first name, then paste
  the code in _Code de configuration_ (the **Coller** button does it), and
  tap **Commencer**. If the Sheet already holds readings (a new phone), they
  are brought back at once.
- **Later**: _Réglages → Sauvegarde en ligne → Configurer_, paste the code,
  **Enregistrer le code**. If the Sheet already holds readings, they are
  merged in first; then every reading of the phone is sent. Entering the code
  of another Sheet (e.g. moving from the test Sheet to the real one) sends
  everything to the new Sheet.
- **Without network**: the code is kept, and the backup starts as soon as the
  phone is connected.

Check: record a reading; a row appears in the `readings` tab within seconds,
and the home screen shows _Sauvegardé en ligne_.

## Checking a restore (maintainer test)

In Chrome or Edge on the test Sheet's configuration:

1. Record a few readings and wait for _Sauvegardé en ligne_.
2. Wipe the local data: F12 → **Application** → **Storage** → **Clear site
   data**, then reload.
3. On the welcome screen, enter a first name and the same setup code: the
   readings come back.

When the phone has fewer readings than the Sheet (for example after iOS wiped
the app's data), the home screen shows _Des relevés manquent sur ce
téléphone_, with a button to bring them back.

## Later changes

- **New version of `Code.gs`**: paste the new content, save, then
  **Deploy → Manage deployments → ✏️ (edit) → Version: New version → Deploy**.
  The URL stays the same, so the phone needs nothing. An older script keeps
  working: it only ignores the settings it does not know (e.g. the
  favourite towns, added in step 8).
- **Change the secret** (e.g. a code was leaked): in the Apps Script project,
  **Project Settings → Script properties**, delete `SECRET`, run `setup`
  again, build a new code and enter it on the phone. The old code stops
  working.

## What the Sheet contains

- `readings`: one row per reading, never removed — a deleted reading has
  `deleted` = `true`. Columns: `id`, `start`, `end` (ISO 8601 date-times),
  `amount_mm`, `kind` (`measured` or `declared-dry`), `snow`,
  `snow_depth_cm`, `comment`, `created_at`, `updated_at`, `deleted`.
- `settings`: `key` / `value` (JSON) for the first name, the rainy-day
  threshold, the text size, the home town (`location`) and the favourite
  towns (`favoritePlaces`). The backup address and secret are never
  written there.

The Sheet is the reference copy, but the app never reads manual edits back
except during a restore: do not edit rows by hand. If rows are lost or
damaged, _File → Version history_ in Google Sheets brings back an earlier
state; rows removed by hand are also sent again by the phone at its next
synchronization.
