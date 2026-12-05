# rainfall

Small Progressive Web App for iPhone to record daily rain gauge readings and
explore their history. Installed from Safari with "Add to Home Screen"; no app
store, no backend of its own (readings are backed up to a Google Sheet).

- Product brief: [docs/PROJECT.md](docs/PROJECT.md)
- Implementation plan: [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md)

## Development

Requires Node.js 22+.

```sh
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests
npm run test:e2e   # end-to-end tests (WebKit)
npm run tunnel     # HTTPS URL to test on a real iPhone (needs cloudflared)
```

The first `npm run test:e2e` needs the WebKit browser:
`npx playwright install webkit` (plus `sudo npx playwright install-deps webkit`
on Linux/WSL).

Every push to `main` is checked and deployed to GitHub Pages by
[.github/workflows/ci.yml](.github/workflows/ci.yml).
