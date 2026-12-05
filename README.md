<p align="center">
  <img src="./assets/readme/hero.en.svg" width="100%" alt="herdr deck: every herdr coding agent on its own Ulanzi D200 key; a key that needs input is answered with one press of Approve">
</p>

<p align="center"><b>English</b> · <a href="./README.ko.md">한국어</a></p>

**herdr deck** is an Ulanzi Studio plugin that puts every coding agent running in the herdr desktop app on its own Ulanzi D200 key. You see at a glance which agent is working, which one is done, and which one is waiting for you, and you can answer a permission prompt without switching windows.

## TL;DR

```sh
pnpm install
./scripts/install.sh     # build, install, and lay out the deck in a folder (subpage)
```

`install.sh` asks two things to place the Herdr folder:

- **Profile**: which set of D200 pages gets it. Enter keeps the one your D200 shows now.
- **Key**: which key on that profile's first page opens it. Type the number shown on the key (1–13). A key in use is replaced only after you confirm, and remembered.

```sh
./scripts/uninstall.sh   # remove it and put that key back as it was
```

Both quit and reopen Ulanzi Studio when needed and back your profile up first. Details: [Install](#install), [Uninstall](#uninstall).

<p align="center">
  <img src="./assets/readme/deck.en.png" width="760" alt="A D200 Herdr Deck page: a back key, seven agent keys colored by status with number and kind badges, Approve, Deny and Next waiting keys, and the wide LCD showing the focused agent's pending question">
</p>
<p align="center"><sub>Rendered by the plugin's own key renderer (<code>pnpm readme:deck</code>) with sample agents.</sub></p>

## What you get

- **One key per agent.** Agents fill the keys space by space: spaces in the order the herdr window lists them, each space's agents together. The background is the status (blue working, amber needs input and blinking, gray idle, green done, red error), the top-left badge is the space number, and the top-right badge is the agent kind (Claude `C`, Codex `X`, Grok `G`). Spaces that hold agents are numbered from 1, so agents of one space share a number and sit side by side; when a space holds several, the second line under the space name tells them apart (terminal name, else tab name). Terminals that report no status are left out, whatever program runs in them.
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
./scripts/install.sh
```

`install.sh` builds the plugin, copies it into Ulanzi Studio's Plugins folder, and then lays out the Herdr Deck for you:

1. It asks which profile (set of D200 pages in Studio) gets the deck; Enter keeps the one the D200 shows now, or "Default Profile". Then it shows that profile's first page with what each key holds and asks which key opens the deck: type its number (1–13) or `col_row` such as `2_2`.
2. That key becomes a folder key ("Subpage") with the Herdr picture and title. If the key was in use, it asks before replacing it and remembers what was there.
3. Inside the folder it lays out every key, including the LCD setting:

   ```text
   [Back ][Slot ][Slot ][Slot ][Slot ]
   [Slot ][Slot ][Slot ][Slot ][Slot ]
   [Appr ][Deny ][Next ][ Prompt Display ]
   ```

   The nine **Agent Slot** keys take agents in reading order, **Next** is Next Waiting, and the wide LCD is **Prompt Display** with `"SmallViewMode": 2` so Studio's clock does not cover it.

Studio rewrites its profile from memory, so the layout is written only while Studio is closed: `install.sh` offers to quit it, backs the profile up to `~/Library/Application Support/Ulanzi/herdrdeck-backups/`, writes the folder, and opens Studio again. Your other keys are not changed.

Running `install.sh` again (to update the plugin) leaves an existing Herdr Deck folder as it is and only checks it. Other options:

```sh
./scripts/install.sh --key 2_2 --profile "Default Profile" --yes   # no questions
./scripts/install.sh --no-layout                                   # plugin only
node scripts/layout.mjs setup                                      # lay out later
node scripts/layout.mjs check                                      # read-only check of the folder
```

`check` names the folder page's `manifest.json` and the first-page key that opens it, and lists anything that is off: no key opening the folder, deck keys placed on a page instead of in a folder, a missing back key, a key missing or in the wrong spot, or an LCD without `SmallViewMode`.

To lay out the keys by hand instead, drag Studio's **Subpage** action (Pages group) onto a first-page key, open it, leave the back key at the top left, fill it as above, and add `"ActionParam": {"SmallViewMode": 2}` to the Prompt Display action in the folder page's `manifest.json` under `~/Library/Application Support/Ulanzi/UlanziDeck/ProfilesV2/` while Studio is closed.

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

```sh
./scripts/uninstall.sh            # removes the plugin and the Herdr Deck folder, and puts the key back
./scripts/uninstall.sh --purge    # also removes ~/Library/Logs/herdrdeck and ~/.config/herdrdeck
./scripts/uninstall.sh --keep-layout   # removes the plugin only and leaves the profile alone
```

The first-page key that opened the deck goes back to what it was before `install.sh` replaced it. `install.sh` saves that key, its picture and, for a folder key, every page under it to `~/Library/Application Support/Ulanzi/herdrdeck-backups/restore/`, so they come back even if Studio dropped them in the meantime. A key that was empty, or a deck you laid out by hand, leaves an empty key. Like install, it asks first, needs Studio closed (it offers to quit and reopen it), and backs the profile up first.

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
