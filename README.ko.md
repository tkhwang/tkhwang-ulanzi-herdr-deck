<p align="center">
  <img src="./assets/readme/hero.ko.svg" width="100%" alt="herdr deck: herdr coding agent 마다 Ulanzi D200 키 하나, 응답이 필요한 agent 는 승인 키 한 번으로 답한다">
</p>

<p align="center"><a href="./README.md">English</a> · <b>한국어</b></p>

**herdr deck** 은 herdr 데스크톱 앱에서 돌아가는 coding agent 를 Ulanzi D200 키에 하나씩 보여 주는 Ulanzi Studio 플러그인입니다. 어떤 agent 가 진행 중인지, 끝났는지, 응답을 기다리는지 한눈에 보고, 창을 옮기지 않고 권한 확인 창에 답할 수 있습니다.

<p align="center">
  <img src="./assets/readme/deck.ko.png" width="760" alt="D200 Herdr Deck 화면: 뒤로 키, 상태색과 번호·종류 배지가 있는 agent 키 7개, 승인·거부·다음 응답 키, focus 된 agent 의 질문을 보여 주는 넓은 LCD">
</p>
<p align="center"><sub>플러그인의 키 렌더러(<code>pnpm readme:deck</code>)로 그린 화면이며, agent 는 예시 데이터입니다.</sub></p>

## 무엇을 하나요

- **agent 하나에 키 하나.** herdr 창의 목록 순서대로 키를 채웁니다. 바탕색이 상태입니다 (진행 중 파랑, 응답 필요 주황 깜빡임, 여유 회색, 완료 초록, 오류 빨강). 왼쪽 위 배지는 키 번호, 오른쪽 위 배지는 agent 종류입니다 (Claude `C`, Codex `X`, Grok `G`).
- **focus 된 agent 가 눈에 띕니다.** herdr 창이 보여 주는 agent 의 키에는 흰 테두리를 두르고, 넓은 LCD 에 세부 정보를 보여 줍니다. 세션 제목, 지금 하는 일, 그 상태로 지난 시간, 기다리는 질문이 나옵니다.
- **덱에서 답합니다.** agent 키를 누르면 herdr 창이 그 agent 로 바뀌고, 그다음 **승인** 또는 **거부** 를 누릅니다. **다음 응답** 은 응답이 필요한 다음 agent 로 이동합니다.

## 동작 방식

```text
herdr 데스크톱 앱
  ├─ herdr-app ls / status         창의 순서, focus 된 agent
  └─ hc events / get / read / keys 상태, 기다리는 질문, 키 입력
                │
                ▼
herdr deck  (Ulanzi Studio 안에서 실행되는 플러그인)
                │  WebSocket
                ▼
Ulanzi Studio ──▶ D200 키와 LCD
```

플러그인은 Ulanzi Studio 안에서 실행되므로, Studio 의 다른 설정과 함께 쓸 수 있습니다. `hc events` 를 따라가고 1초마다 창 상태를 다시 읽어서, focus 와 상태 변화가 1초 안팎으로 반영됩니다.

승인과 거부는 덱이 보여 주는 agent 에만 작동합니다. 키를 보내기 직전에 herdr 를 다시 읽고, focus 가 옮겨졌거나 상태 보고가 바뀌었거나 화면의 질문이 LCD 에 보여 준 질문과 다르면 보내지 않습니다. Claude Code 의 경우 승인 키는 번호 메뉴를 읽어 그냥 **Yes** 만 누릅니다. "Yes, and don't ask again" 은 고르지 않고, 자유 질문에는 답하지 않으니 그런 질문은 터미널에서 답해 주세요.

## 설치

필요한 것: macOS, Ulanzi D200, [Ulanzi Studio](https://www.ulanzi.com) (3.4.16 에서 확인), `herdr-app` 과 `hc` 가 있는 herdr 데스크톱 앱 (0.1.18 / 0.1.22 에서 확인), 빌드용 Node.js 와 pnpm.

```sh
pnpm install
./scripts/install.sh   # 빌드한 뒤 플러그인을 Ulanzi Studio 의 Plugins 폴더에 복사
```

그다음 Ulanzi Studio 를 완전히 종료하고 다시 여세요. 창만 닫으면 Studio 는 계속 실행됩니다. Studio 액션 목록에 **Herdr Deck** 이 나타납니다.

**키 배치.** Herdr Deck 은 폴더 안에 둡니다. 첫 화면의 키는 그대로 두고, 덱을 여는 키 하나만 더합니다.

1. **덱을 여는 키 만들기.** D200 첫 페이지의 빈 키에 Studio 의 폴더 액션(액션 목록의 "Pages" 묶음)을 끌어다 놓습니다. 쓰지 않는 폴더를 바꿔 써도 됩니다. "Herdr" 같은 제목을 붙이면 찾기 쉽습니다.
2. **폴더 열기.** Studio 에서 그 키를 두 번 누릅니다. 왼쪽 위에 Studio 의 뒤로 가기 키가 생기는데, 첫 페이지로 돌아가는 키이니 그대로 둡니다.
3. **폴더 채우기.** 아래처럼 채웁니다.

| 키 | 액션 |
| --- | --- |
| 뒤로 가기 키 다음의 윗줄, 그리고 가운데 줄 전체 | **Agent Slot** (9개, 읽는 순서대로 번호가 매겨짐) |
| 아랫줄 왼쪽부터 | **Approve**, **Deny**, **Next Waiting** |
| 넓은 LCD (오른쪽 아래) | **Prompt Display** |

폴더를 여는 키의 위치는 자유입니다. `install.sh` 는 플러그인만 설치하고, 프로필이나 키 배치는 바꾸지 않습니다. 빈 키에 새 폴더를 만들어도 되고, 쓰지 않는 폴더를 바꿔 써도 됩니다. 예를 들어 Studio 기본 D200 프로필의 `2_2` 키는 웹사이트 바로가기를 모아 둔 "AI Solutions" 폴더입니다. 이 폴더를 비우고 Herdr Deck 으로 채우면, 첫 화면의 다른 키는 그대로 둔 채 쓸 수 있습니다.

LCD 에 그림이 제대로 나오려면 `~/Library/Application Support/Ulanzi/UlanziDeck/ProfilesV2/` 아래 그 폴더 페이지의 `manifest.json` 에서 Prompt Display 액션에 `"ActionParam": {"SmallViewMode": 2}` 가 있어야 합니다. 없으면 Studio 시계가 그 위에 겹칩니다. 프로필 파일을 직접 고칠 때는 Studio 를 종료하고 `UlanziDeck` 폴더를 먼저 백업하세요.

**배치 점검.** `install.sh` 는 마지막에 프로필을 읽기만 하는 점검을 합니다. Herdr Deck 키가 아직 없으면 위의 배치 순서를 안내하고, 폴더가 있으면 그 폴더 페이지의 `manifest.json` 경로와 그 폴더를 여는 첫 화면 키를 보여 주고, 남은 문제를 알려 줍니다. 폴더를 여는 키가 없는 경우, 덱 키를 폴더가 아닌 페이지에 바로 놓은 경우, 뒤로 가기 키가 없는 경우, 빠지거나 자리가 틀린 키, LCD 에 `SmallViewMode` 가 없는 경우입니다. 키를 배치한 뒤 따로 돌릴 수도 있습니다 (프로필이 저장되도록 Studio 를 먼저 종료하세요).

```sh
node scripts/check-layout.mjs
```

## 설정

모두 선택 사항입니다. 바꾸고 싶은 것만 `~/.config/herdrdeck/config.json` 에 적으세요.

```json
{
  "language": "ko",
  "responses": { "codex": { "approve": ["y", "enter"], "deny": ["n", "enter"] } },
  "hcPath": "/custom/bin/hc",
  "herdrAppPath": "/custom/bin/herdr-app",
  "fontPath": "/System/Library/Fonts/AppleSDGothicNeo.ttc"
}
```

| 키 | 기본값 |
| --- | --- |
| `language` | Ulanzi Studio 언어. 한국어가 아니면 영어 |
| `responses` | Claude Code 는 위처럼 메뉴를 읽고, 그 밖의 agent 는 Enter / Esc. 키 이름은 `hc keys` 와 같음 |
| `hcPath`, `herdrAppPath` | `~/.local/bin`, `/opt/homebrew/bin`, `/usr/local/bin` 에서 찾음 |
| `fontPath` | `/System/Library/Fonts/Supplemental/AppleGothic.ttf` (키 글자는 macOS 글꼴로 그리며, 글꼴은 배포에 넣지 않음) |

플러그인 로그는 `~/Library/Logs/herdrdeck/plugin.log` 에 남습니다.

## 제거

Ulanzi Studio 를 종료한 뒤 실행합니다.

```sh
./scripts/uninstall.sh           # Studio 의 Plugins 폴더에서 플러그인을 지움
./scripts/uninstall.sh --purge   # ~/Library/Logs/herdrdeck 과 ~/.config/herdrdeck 도 지움
```

프로필은 바뀌지 않습니다. Herdr Deck 액션이 있던 키는 그 자리에 남으니, Studio 에서 지우거나 다른 용도로 쓰세요.

## 제한

- 덱은 Ulanzi Studio 가 실행 중일 때만 동작합니다. Studio 가 없으면 D200 은 장치 자체의 기본 화면을 보여 줍니다.
- LCD 를 터치하면 Studio 의 프로필 메뉴가 열립니다. 플러그인은 LCD 누름을 받지 못합니다.
- agent 가 9개를 넘으면 9번 키가 **+N** 키가 되어 나머지를 페이지로 넘깁니다.
- 승인 키의 메뉴 읽기는 Claude Code 권한 확인 창을 대상으로 합니다. 그 밖의 agent 에는 설정한 키를 그대로 보냅니다.

## 개발

```sh
pnpm check        # typecheck, 테스트, 빌드
pnpm readme:deck  # README 의 덱 이미지 다시 그리기
```

설계와 결정 기록은 [docs/design.md](docs/design.md) 에 있습니다.

## 서드파티 고지

`src/vendor/ulanzi/` 는 [UlanziTechnology/plugin-common-node](https://github.com/UlanziTechnology/plugin-common-node) (Apache-2.0) 를 수정 없이 포함한 것입니다. 빌드 결과물의 `licenses/` 에 이 SDK, `ws` (MIT), `@resvg/resvg-wasm` (MPL-2.0) 의 고지가 함께 들어갑니다.
