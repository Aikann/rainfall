#!/usr/bin/env bash
# Serves a production build and exposes it over HTTPS with a Cloudflare quick
# tunnel, so the app can be installed and tested on a real iPhone.
set -euo pipefail

if ! command -v cloudflared >/dev/null 2>&1; then
  cat >&2 <<'MSG'
cloudflared is not installed. On Debian/Ubuntu (WSL):
  curl -fsSL -o /tmp/cloudflared.deb \
    https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64.deb
  sudo dpkg -i /tmp/cloudflared.deb
MSG
  exit 1
fi

PORT="${PORT:-4173}"
npm run build
npx vite preview --port "$PORT" --strictPort &
PREVIEW_PID=$!
trap 'kill "$PREVIEW_PID" 2>/dev/null || true' EXIT

echo
echo "Open the https://…trycloudflare.com URL printed below on the iPhone (Safari),"
echo "then Share → Add to Home Screen. Press Ctrl+C to stop."
echo
cloudflared tunnel --no-autoupdate --url "http://localhost:$PORT"
