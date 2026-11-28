#!/usr/bin/env bash
# Remove the Herdr Deck from Ulanzi Studio: the folder install laid out, the first-page key that
# opens it (put back as it was before install), and the plugin.
#   --keep-layout  leave the profile alone and remove the plugin only
#   --purge        also remove the log folder and ~/.config/herdrdeck (your config.json)
#   --yes          do not ask (also lets it quit Ulanzi Studio to change the profile)
# Changing the profile asks first, backs it up, and needs Studio closed; it offers to quit it.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PLUGIN_NAME="app.tkbetter.herdrdeck.ulanzi.ulanziPlugin"
STUDIO_DIR="${ULANZI_DECK_DIR:-$HOME/Library/Application Support/Ulanzi/UlanziDeck}"
TARGET="$STUDIO_DIR/Plugins/$PLUGIN_NAME"
# Only the default locations; folders set through HERDRDECK_LOG / HERDRDECK_CONFIG are left alone.
LOG_DIR="$HOME/Library/Logs/herdrdeck"
CONFIG_DIR="$HOME/.config/herdrdeck"
# shellcheck source-path=SCRIPTDIR source=msg.sh
source "$ROOT/scripts/msg.sh"

purge=0
remove_layout=1
layout_args=()
while (($#)); do
  case "$1" in
    --purge) purge=1 ;;
    --keep-layout) remove_layout=0 ;;
    --yes | -y) layout_args+=("--yes") ;;
    -h | --help)
      echo "Usage: $0 [--keep-layout] [--purge] [--yes]"
      echo "  --keep-layout  leave the Herdr Deck folder and its first-page key in the profile"
      echo "  --purge        also remove $LOG_DIR and $CONFIG_DIR"
      echo "  --yes          do not ask"
      exit 0
      ;;
    *)
      bad "Unknown option: $1 (see --help)"
      exit 1
      ;;
  esac
  shift
done

if [[ -d "$TARGET" ]]; then
  rm -rf "$TARGET"
  ok "Removed $TARGET"
else
  info "Plugin not installed: $TARGET"
fi

if ((purge)); then
  for dir in "$LOG_DIR" "$CONFIG_DIR"; do
    if [[ -d "$dir" ]]; then
      rm -rf "$dir"
      ok "Removed $dir"
    fi
  done
fi

# Last, so that when it quits and reopens Studio to change the profile, Studio starts without the plugin.
if ((remove_layout)); then
  node "$ROOT/scripts/layout.mjs" remove --studio-dir "$STUDIO_DIR" ${layout_args[@]+"${layout_args[@]}"}
fi

info "If Ulanzi Studio is still running from before, fully quit it and open it again so it drops the plugin."
if ((!remove_layout)); then
  info "Your profiles were not changed; the Herdr Deck keys stay in place until you clear them in Studio."
fi
if ((!purge)); then
  info "Logs ($LOG_DIR) and config ($CONFIG_DIR) were kept. Run with --purge to remove them too."
fi
