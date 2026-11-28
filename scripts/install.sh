#!/usr/bin/env bash
# Build the plugin, copy it into Ulanzi Studio's Plugins folder, then lay out the Herdr Deck.
#   ./scripts/install.sh                      asks which first-page key opens the deck
#   ./scripts/install.sh --key 2_2 [--profile NAME] [--yes]
#   ./scripts/install.sh --no-layout          install the plugin only
# The layout step is skipped when a Herdr Deck folder already exists (it is checked instead).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PLUGIN_NAME="app.tkbetter.herdrdeck.ulanzi.ulanziPlugin"
STUDIO_DIR="${ULANZI_DECK_DIR:-$HOME/Library/Application Support/Ulanzi/UlanziDeck}"
TARGET="$STUDIO_DIR/Plugins/$PLUGIN_NAME"
# shellcheck source-path=SCRIPTDIR source=msg.sh
source "$ROOT/scripts/msg.sh"

layout=1
layout_args=()
while (($#)); do
  case "$1" in
    --no-layout) layout=0 ;;
    --key | --profile)
      [[ $# -ge 2 ]] || { bad "$1 needs a value"; exit 1; }
      layout_args+=("$1" "$2")
      shift
      ;;
    --yes | -y) layout_args+=("--yes") ;;
    -h | --help)
      sed -n '2,6p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      bad "Unknown option: $1 (see --help)"
      exit 1
      ;;
  esac
  shift
done

if [[ ! -d "$STUDIO_DIR" ]]; then
  bad "Ulanzi Studio data folder not found: $STUDIO_DIR"
  bad "Install Ulanzi Studio and run it once, or set ULANZI_DECK_DIR."
  exit 1
fi

cd "$ROOT"
info "Building the plugin"
pnpm build

mkdir -p "$TARGET"
# --delete only touches our own plugin folder, so files removed from the repo disappear there too.
rsync -a --delete --exclude ".DS_Store" "$ROOT/$PLUGIN_NAME/" "$TARGET/"
ok "Installed to $TARGET"

if ((layout)); then
  # Setup quits and reopens Studio only when it writes the layout. When it only checks an existing
  # deck or prints the guide, a Studio that was running still has the old plugin loaded.
  studio_process="${HERDRDECK_STUDIO_PROCESS:-UlanziDeck}"
  studio_before="$(pgrep -x "$studio_process" || true)"
  # Asks before changing anything, backs the profile up, and writes only while Studio is closed.
  node "$ROOT/scripts/layout.mjs" setup --studio-dir "$STUDIO_DIR" ${layout_args[@]+"${layout_args[@]}"}
  if [[ -n "$studio_before" && "$studio_before" == "$(pgrep -x "$studio_process" || true)" ]]; then
    info "Fully quit Ulanzi Studio (closing the window keeps it running) and open it again to load the updated plugin."
  fi
else
  info "Fully quit Ulanzi Studio (closing the window keeps it running) and open it again to load the plugin."
  info "Lay out the keys later with: node scripts/layout.mjs setup"
fi
