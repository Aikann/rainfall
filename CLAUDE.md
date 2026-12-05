# Rainfall — guidance for Claude and agents

Read `docs/PROJECT.md` (product decisions) and `docs/IMPLEMENTATION_PLAN.md`
(stack, data model, domain rules, step-by-step plan) before working.

## Rules

- Everything in the repository is in **English**; UI copy is in **French**.
- The repository is **public**: never commit secrets, personal data, names,
  locations, Google Sheet/Apps Script URLs or setup codes.
- Domain logic lives in `src/lib/domain/` as pure TypeScript (no Svelte, DOM
  or storage imports) and is covered by Vitest tests.
- Work one plan step at a time; a step is done when `npm run check`,
  `npm test` and `npm run test:e2e` pass.
- Accessibility first: large text, high contrast, big touch targets.

## Commands

| Command                  | What it does                                                 |
| ------------------------ | ------------------------------------------------------------ |
| `npm run dev`            | Dev server on http://localhost:5173 (reachable from Windows) |
| `npm run check`          | svelte-check, tsc, ESLint, Prettier check                    |
| `npm run format`         | Format everything with Prettier                              |
| `npm test`               | Vitest unit tests (`src/**/*.test.ts`)                       |
| `npm run test:e2e`       | Playwright tests (`e2e/`), WebKit, iPhone 13 viewport        |
| `npm run tunnel`         | Build, preview and expose over HTTPS for a real iPhone       |
| `npm run generate-icons` | Regenerate PWA icons from `public/favicon.svg`               |

Production builds for GitHub Pages set `BASE_PATH=/rainfall/` (done in CI).
