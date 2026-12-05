<p align="center">
  <img src="./assets/readme/hero.ko.svg" width="100%" alt="herdr deck: herdr coding agent 마다 Ulanzi D200 키 하나, 응답이 필요한 agent 는 승인 키 한 번으로 답한다">
</p>

<p align="center"><a href="./README.md">English</a> · <b>한국어</b></p>

**herdr deck** 은 herdr 데스크톱 앱에서 돌아가는 coding agent 를 Ulanzi D200 키에 하나씩 보여 주는 Ulanzi Studio 플러그인입니다. 어떤 agent 가 진행 중인지, 끝났는지, 응답을 기다리는지 한눈에 보고, 창을 옮기지 않고 권한 확인 창에 답할 수 있습니다.

## TL;DR

```sh
pnpm install
./scripts/install.sh     # 빌드, 설치, 그리고 폴더(하위 페이지)에 덱 배치
```

`install.sh` 는 Herdr 폴더를 둘 자리를 두 가지만 묻습니다.

- **프로필**: 어느 D200 페이지 묶음에 둘지. Enter 를 누르면 지금 D200 이 보여 주는 프로필을 씁니다.
- **버튼**: 그 프로필 첫 화면의 어느 키로 폴더를 열지. 키에 표시된 번호(1–13)를 입력합니다. 이미 쓰는 키는 확인한 뒤에만 바꾸고, 원래 설정을 기억해 둡니다.

```sh
./scripts/uninstall.sh   # 지우고, 그 키를 원래대로 되돌림
```

둘 다 필요하면 Ulanzi Studio 를 종료했다가 다시 열고, 바꾸기 전에 프로필을 백업합니다. 자세한 내용: [설치](#설치), [제거](#제거).

<p align="center">
  <img src="./assets/readme/deck.ko.png" width="760" alt="D200 Herdr Deck 화면: 뒤로 키, 상태색과 번호·종류 배지가 있는 agent 키 7개, 승인·거부·다음 응답 키, focus 된 agent 의 질문을 보여 주는 넓은 LCD">
</p>
<p align="center"><sub>플러그인의 키 렌더러(<code>pnpm readme:deck</code>)로 그린 화면이며, agent 는 예시 데이터입니다.</sub></p>

## 무엇을 하나요

- **agent 하나에 키 하나.** space 단위로 키를 채웁니다. space 는 herdr 창의 목록 순서를 따르고, 같은 space 의 agent 는 붙여 둡니다. 바탕색이 상태입니다 (진행 중 파랑, 응답 필요 주황 깜빡임, 여유 회색, 완료 초록, 오류 빨강). 왼쪽 위 배지는 space 번호, 오른쪽 위 배지는 agent 종류입니다 (Claude `C`, Codex `X`, Grok `G`). agent 가 있는 space 만 1번부터 세므로, 같은 space 의 agent 는 같은 번호로 나란히 놓입니다. 한 space 에 agent 가 여럿이면 space 이름 아래 둘째 줄(terminal 이름, 없으면 탭 이름)로 구분합니다. 상태를 보고하지 않는 terminal 은 어떤 프로그램이 돌든 넣지 않습니다.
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
./scripts/install.sh
```

`install.sh` 는 플러그인을 빌드해 Ulanzi Studio 의 Plugins 폴더에 복사한 뒤, Herdr Deck 키 배치까지 해 줍니다.

1. 덱을 넣을 프로필(Studio 의 D200 페이지 묶음)을 묻습니다. Enter 를 누르면 지금 D200 이 보여 주는 프로필, 알 수 없으면 "Default Profile" 을 씁니다. 그다음 그 프로필의 첫 페이지를 키마다 무엇이 있는지와 함께 보여 주고, 덱을 열 키를 묻습니다. 키 번호(1–13)나 `2_2` 같은 `col_row` 를 입력합니다.
2. 그 키가 Herdr 그림과 제목이 붙은 폴더 키("하위 페이지")가 됩니다. 이미 쓰는 키라면 바꾸기 전에 묻고, 원래 있던 것을 기억해 둡니다.
3. 폴더 안에 LCD 설정까지 모든 키를 배치합니다.

   ```text
   [뒤로 ][슬롯 ][슬롯 ][슬롯 ][슬롯 ]
   [슬롯 ][슬롯 ][슬롯 ][슬롯 ][슬롯 ]
   [승인 ][거부 ][다음 ][ Prompt Display ]
   ```

   **Agent Slot** 9개에는 읽는 순서대로 agent 가 들어가고, **다음** 은 Next Waiting 입니다. 넓은 LCD 는 **Prompt Display** 이며, Studio 시계가 겹치지 않도록 `"SmallViewMode": 2` 가 들어갑니다.

Studio 는 메모리의 프로필로 파일을 다시 쓰므로, 배치는 Studio 가 꺼져 있을 때만 씁니다. `install.sh` 가 Studio 종료를 제안하고, 프로필을 `~/Library/Application Support/Ulanzi/herdrdeck-backups/` 에 백업한 뒤 폴더를 쓰고, Studio 를 다시 엽니다. 다른 키는 바뀌지 않습니다.

플러그인을 업데이트하려고 `install.sh` 를 다시 실행하면, 이미 있는 Herdr Deck 폴더는 그대로 두고 점검만 합니다. 그 밖의 옵션:

```sh
./scripts/install.sh --key 2_2 --profile "Default Profile" --yes   # 묻지 않고 진행
./scripts/install.sh --no-layout                                   # 플러그인만 설치
node scripts/layout.mjs setup                                      # 나중에 배치
node scripts/layout.mjs check                                      # 폴더를 읽기만 하는 점검
```

`check` 는 폴더 페이지의 `manifest.json` 경로와 그 폴더를 여는 첫 화면 키를 보여 주고, 문제가 있으면 알려 줍니다. 폴더를 여는 키가 없는 경우, 덱 키를 폴더가 아닌 페이지에 바로 놓은 경우, 뒤로 가기 키가 없는 경우, 빠지거나 자리가 틀린 키, LCD 에 `SmallViewMode` 가 없는 경우입니다.

손으로 배치하려면 첫 화면 키에 Studio 의 **하위 페이지** 액션("페이지" 묶음)을 놓고 열어서, 왼쪽 위 뒤로 가기 키는 그대로 둔 채 위처럼 채웁니다. 그다음 Studio 를 종료한 상태에서 `~/Library/Application Support/Ulanzi/UlanziDeck/ProfilesV2/` 아래 그 폴더 페이지의 `manifest.json` 에서 Prompt Display 액션에 `"ActionParam": {"SmallViewMode": 2}` 를 넣습니다.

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

```sh
./scripts/uninstall.sh                 # 플러그인과 Herdr Deck 폴더를 지우고, 키를 원래대로 되돌림
./scripts/uninstall.sh --purge         # ~/Library/Logs/herdrdeck 과 ~/.config/herdrdeck 도 지움
./scripts/uninstall.sh --keep-layout   # 플러그인만 지우고 프로필은 그대로 둠
```

덱을 열던 첫 화면 키는 `install.sh` 가 바꾸기 전의 상태로 돌아갑니다. `install.sh` 는 그 키와 그림, 폴더 키라면 그 아래 페이지까지 `~/Library/Application Support/Ulanzi/herdrdeck-backups/restore/` 에 저장해 두므로, 그사이 Studio 가 정리해 버렸더라도 되살아납니다. 원래 비어 있던 키나 손으로 배치한 덱은 빈 키로 남습니다. 설치 때와 같이 먼저 묻고, Studio 가 꺼져 있어야 하며 (종료와 재시작을 제안합니다), 바꾸기 전에 프로필을 백업합니다.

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
