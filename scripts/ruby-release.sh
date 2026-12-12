#!/usr/bin/env bash
# Builds the web app and publishes it to the folder the desktop app loads.
# The desktop app reloads when index.html changes, so it is copied last:
# the window never sees a half-copied build. A failed build leaves the
# published one untouched.
set -euo pipefail

repo="$(cd "$(dirname "$0")/.." && pwd)"
target="${T3_RUBY_FRONTEND_DIR:-$HOME/.t3/ruby-frontend}"
export PATH="$repo/node_modules/.bin:$PATH"

(cd "$repo/apps/web" && vp build)

mkdir -p "$target"
rsync -a --delete --exclude index.html "$repo/apps/web/dist/" "$target/"
cp "$repo/apps/web/dist/index.html" "$target/index.html"

echo "Published $(git -C "$repo" rev-parse --short HEAD)$(git -C "$repo" diff --quiet || echo '+dirty') to $target"
