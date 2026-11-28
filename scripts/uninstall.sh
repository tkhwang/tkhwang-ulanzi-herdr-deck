#!/usr/bin/env bash
# Remove the plugin from Ulanzi Studio's Plugins folder.
# --purge also removes the log folder and ~/.config/herdrdeck (your config.json).
# Quit Ulanzi Studio first so it is not running the plugin while its folder is removed.
set -euo pipefail

PLUGIN_NAME="app.tkbetter.herdrdeck.ulanzi.ulanziPlugin"
STUDIO_DIR="${ULANZI_DECK_DIR:-$HOME/Library/Application Support/Ulanzi/UlanziDeck}"
TARGET="$STUDIO_DIR/Plugins/$PLUGIN_NAME"
# Only the default locations; folders set through HERDRDECK_LOG / HERDRDECK_CONFIG are left alone.
LOG_DIR="$HOME/Library/Logs/herdrdeck"
CONFIG_DIR="$HOME/.config/herdrdeck"

purge=0
case "${1:-}" in
  "") ;;
  --purge) purge=1 ;;
  -h | --help)
    echo "Usage: $0 [--purge]"
    echo "  --purge  also remove $LOG_DIR and $CONFIG_DIR"
    exit 0
    ;;
  *)
    echo "Unknown option: $1 (see --help)" >&2
    exit 1
    ;;
esac

if [[ -d "$TARGET" ]]; then
  rm -rf "$TARGET"
  echo "Removed $TARGET"
else
  echo "Plugin not installed: $TARGET"
fi

if ((purge)); then
  for dir in "$LOG_DIR" "$CONFIG_DIR"; do
    if [[ -d "$dir" ]]; then
      rm -rf "$dir"
      echo "Removed $dir"
    fi
  done
fi

echo "Fully quit Ulanzi Studio and open it again so it drops the plugin."
echo "Your profiles were not changed. Keys that held Herdr Deck actions stay in place; clear or reuse them in Studio."
if ((!purge)); then
  echo "Logs ($LOG_DIR) and config ($CONFIG_DIR) were kept. Run with --purge to remove them too."
fi
