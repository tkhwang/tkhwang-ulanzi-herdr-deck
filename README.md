<p align="center">
  <img src="./assets/readme/hero.en.svg" width="100%" alt="herdr deck: every herdr coding agent on its own Ulanzi D200 key; a key that needs input is answered with one press of Approve">
</p>

<p align="center"><b>English</b> · <a href="./README.ko.md">한국어</a></p>

**herdr deck** is an Ulanzi Studio plugin that puts every coding agent running in the herdr desktop app on its own Ulanzi D200 key. You see at a glance which agent is working, which one is done, and which one is waiting for you, and you can answer a permission prompt without switching windows.

<p align="center">
  <img src="./assets/readme/deck.en.png" width="760" alt="A D200 Herdr Deck page: a back key, seven agent keys colored by status with number and kind badges, Approve, Deny and Next waiting keys, and the wide LCD showing the focused agent's pending question">
</p>
<p align="center"><sub>Rendered by the plugin's own key renderer (<code>pnpm readme:deck</code>) with sample agents.</sub></p>

## What you get

- **One key per agent.** Agents fill the keys in the order the herdr window lists them. The background is the status (blue working, amber needs input and blinking, gray idle, green done, red error), the top-left badge is the key number, and the top-right badge is the agent kind (Claude `C`, Codex `X`, Grok `G`).
- **The focused agent stands out.** The agent shown in the herdr window gets a white border, and the wide LCD shows its details: session title, what it is doing, how long it has been in that status, or the question it is waiting on.
- **Answer from the deck.** Press an agent key to bring it up in herdr, then **Approve** or **Deny**. **Next waiting** jumps to the next agent that needs input.

## How it works

```text
herdr desktop app
  ├─ herdr-app ls / status         window order, focused agent
  └─ hc events / get / read / keys status, pending dialog, keystrokes
                │
                ▼
herdr deck  (plugin inside Ulanzi Studio)
                │  WebSocket
                ▼
Ulanzi Studio ──▶ D200 keys and LCD
```

The plugin runs inside Ulanzi Studio, so the deck keeps working with the rest of your Studio setup. It follows `hc events` and re-reads the window every second, so focus and status changes show within about a second.

Approve and Deny act only on the agent the deck is showing. Right before sending a key, the plugin re-reads herdr and refuses if focus moved, the status report changed, or the dialog on screen is not the one the LCD showed. For Claude Code, Approve reads the numbered permission menu and presses the plain **Yes** only; it never picks "Yes, and don't ask again", and it refuses free-form questions so you answer those in the terminal.

## Install

Requirements: macOS, an Ulanzi D200, [Ulanzi Studio](https://www.ulanzi.com) (tested with 3.4.16), the herdr desktop app with `herdr-app` and `hc` (tested with 0.1.18 / 0.1.22), and Node.js with pnpm to build.

```sh
pnpm install
./scripts/install.sh   # builds and copies the plugin into Ulanzi Studio's Plugins folder
```

Then fully quit Ulanzi Studio (closing the window leaves it running) and open it again. The **Herdr Deck** actions appear in Studio's action list.

**Lay out the keys.** The Herdr Deck lives in a folder, so your first page keeps its keys and gains one key that opens the deck:

1. **Make the key that opens the deck.** On the first D200 page, drag Studio's folder action (the "Pages" group of the action list) onto a free key, or reuse a folder you do not need. A title such as "Herdr" makes it easy to spot.
2. **Open the folder** (double-click the key in Studio). Studio puts its back key at the top left; leave it there, it takes you back to the first page.
3. **Fill the folder** as below.

| Keys | Action |
| --- | --- |
| Top row after the back key, then the whole middle row | **Agent Slot** (9 keys, numbered in reading order) |
| Bottom row, left to right | **Approve**, **Deny**, **Next Waiting** |
| Wide LCD (bottom right) | **Prompt Display** |

Which key opens the folder is up to you; `install.sh` only installs the plugin and never changes your profiles or keys. You can add the folder on a free key, or reuse a folder you do not need. For example, the `2_2` key of Studio's default D200 profile is an "AI Solutions" folder of website shortcuts, which can be emptied and refilled as the Herdr Deck while the rest of the first page stays as it is.

The LCD needs `"ActionParam": {"SmallViewMode": 2}` on the Prompt Display action in the folder page's `manifest.json` under `~/Library/Application Support/Ulanzi/UlanziDeck/ProfilesV2/`; otherwise Studio draws its clock over it. Quit Studio and back up the `UlanziDeck` folder before editing profile files by hand.

**Check the layout.** `install.sh` ends with a read-only check of your profiles. With no Herdr Deck keys yet it prints the steps above; once the folder exists it names the folder page's `manifest.json` and the first-page key that opens it, and lists what is still wrong: no key opening the folder, the deck keys placed on a page instead of in a folder, a missing back key, a key that is missing or in the wrong spot, or an LCD that still lacks `SmallViewMode`. Run it on its own after laying out the keys (quit Studio first so the profile is saved):

```sh
node scripts/check-layout.mjs
```

## Configure

Everything is optional. Create `~/.config/herdrdeck/config.json` only for what you want to change:

```json
{
  "language": "ko",
  "responses": { "codex": { "approve": ["y", "enter"], "deny": ["n", "enter"] } },
  "hcPath": "/custom/bin/hc",
  "herdrAppPath": "/custom/bin/herdr-app",
  "fontPath": "/System/Library/Fonts/AppleSDGothicNeo.ttc"
}
```

| Key | Default |
| --- | --- |
| `language` | Ulanzi Studio's language; anything other than Korean shows English |
| `responses` | Claude Code reads its menu as above; other agents get Enter / Esc. Keys use `hc keys` names |
| `hcPath`, `herdrAppPath` | found in `~/.local/bin`, `/opt/homebrew/bin`, `/usr/local/bin` |
| `fontPath` | `/System/Library/Fonts/Supplemental/AppleGothic.ttf` (key text is drawn with a macOS font; no font is bundled) |

The plugin logs to `~/Library/Logs/herdrdeck/plugin.log`.

## Uninstall

Quit Ulanzi Studio, then:

```sh
./scripts/uninstall.sh           # removes the plugin from Studio's Plugins folder
./scripts/uninstall.sh --purge   # also removes ~/Library/Logs/herdrdeck and ~/.config/herdrdeck
```

Your profiles are not changed. Keys that held Herdr Deck actions stay where they were; clear or reuse them in Studio.

## Limits

- The deck works only while Ulanzi Studio runs; without Studio the D200 shows its own built-in layout.
- Touching the LCD opens Studio's profile menu; the plugin never receives LCD presses.
- More than nine agents turns the ninth key into a **+N** key that pages through the rest.
- Approve's menu reading targets Claude Code's permission dialog. Other agents send the configured keys as is.

## Development

```sh
pnpm check        # typecheck, tests, build
pnpm readme:deck  # re-render the README deck images
```

Design notes and every decision behind them are in [docs/design.md](docs/design.md) (Korean).

## Third-party notices

`src/vendor/ulanzi/` is [UlanziTechnology/plugin-common-node](https://github.com/UlanziTechnology/plugin-common-node) (Apache-2.0), included unmodified. The build output carries the notices for it, `ws` (MIT) and `@resvg/resvg-wasm` (MPL-2.0) in `licenses/`.
