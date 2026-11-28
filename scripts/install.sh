#!/usr/bin/env bash
# Build the plugin and copy it into Ulanzi Studio's Plugins folder.
# Restart Ulanzi Studio afterwards so it picks up the new copy.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PLUGIN_NAME="app.tkbetter.herdrdeck.ulanzi.ulanziPlugin"
STUDIO_DIR="${ULANZI_DECK_DIR:-$HOME/Library/Application Support/Ulanzi/UlanziDeck}"
TARGET="$STUDIO_DIR/Plugins/$PLUGIN_NAME"

if [[ ! -d "$STUDIO_DIR" ]]; then
  echo "Ulanzi Studio data folder not found: $STUDIO_DIR" >&2
  echo "Install Ulanzi Studio and run it once, or set ULANZI_DECK_DIR." >&2
  exit 1
fi

cd "$ROOT"
pnpm build

mkdir -p "$TARGET"
# --delete only touches our own plugin folder, so files removed from the repo disappear there too.
rsync -a --delete --exclude ".DS_Store" "$ROOT/$PLUGIN_NAME/" "$TARGET/"

echo "Installed to $TARGET"
echo "Fully quit Ulanzi Studio (closing the window keeps it running) and open it again to load it."
echo "Your profiles and keys were not changed."
# Read-only: prints the first-time layout guide, or what the existing Herdr Deck folder still needs.
node "$ROOT/scripts/check-layout.mjs" "$STUDIO_DIR"
