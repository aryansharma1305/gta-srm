#!/bin/zsh
# Double-click in Finder. Stop the local server with Control-C in this window.
set -e
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v npm >/dev/null; then
  echo 'Install Node.js 22.12 or newer, then open Play SRM again.'
  exit 1
fi
if [[ ! -x node_modules/.bin/vite ]]; then
  npm ci --no-audit --no-fund
fi
exec npm run dev -- --open
