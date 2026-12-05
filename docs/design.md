# tkhwang-ulanzi-herdr-deck 설계

herdr 데스크톱 앱(herdr-app + herdr-core `hc`)이 실행 중인 coding agent 의 상태를 Ulanzi D200 키에 표시하고, 응답이 필요하면 키로 응답한다.

## 목표

- herdr agent 를 순서대로 D200 키에 할당한다.
- 각 키에 agent 상태를 표시한다.
- agent 가 승인·질문을 기다리면(blocked) 키로 승인/거부한다.

## 하지 않는 것 (첫 버전)

- 원격(SSH) herdr 연결, 여러 herdr 세션 동시 연결. 로컬 herdr 하나만 다룬다.
- pane, tab, worktree 조작 키.
- agent 시작, 프롬프트 입력.
- workbranch 데이터 소스. 어댑터 자리만 남겨 둔다.
- agent 용 스킬(`SKILL.md`). 배포 항목 참고.

## 장치: Ulanzi D200

- 5열 × 3행, 누를 수 있는 키 13개. 키 좌표는 `col_row` (예: `0_0`, `4_1`).
- `3_2`–`4_2` 는 넓은 LCD 한 장 (458×196).
- 키 이미지는 144×144 PNG. 다이얼 없음.

## 키 배치

첫 화면은 사용자의 기존 배치를 그대로 두고, Studio 내장 폴더 키(`page.folder`) 하나로 Herdr Deck 폴더에 들어간다.
폴더 안 `0_0` 은 Studio 의 뒤로 가기 키(`page.back`)다.

```
첫 화면 (기존 배치)               Herdr Deck 폴더 안
[...][...][...][...][...]        [ 뒤로 ][agent1][agent2][agent3][agent4]
[...][...][...][...][...]        [agent5][agent6][agent7][agent8][agent9 / +N 다음 페이지]
[...][...][Herdr][  LCD  ]       [ 승인 ][ 거부 ][다음대기][  넓은 LCD: 대상 agent 질문  ]
```

- 폴더 밖에서는 Studio 가 우리 키를 비활성으로 알리므로 플러그인 동작은 같다.
- 첫 화면의 폴더 키는 내장 키라 아이콘이 고정이다. 폴더 밖에서 대기 상태를 보는 "요약" 키는 첫 버전에 넣지 않는다.
- 실장치 확인 필요: 폴더 안에서 `3_2` LCD 칸을 쓸 수 있는지, 뒤로 가기 키를 옮길 수 있는지.

### agent 키 (폴더 안 0–1행, 9개)

- 표시: 상태색, 번호, agent 종류 배지, 상태 글자, 이름. blocked 는 깜빡인다.
  - 번호는 space 번호다. agent 가 있는 space 만 herdr 순서대로 1번부터 센다. 같은 space 의 agent 키는 같은 번호를 쓴다.
    - herdr 전체 space 위치는 쓰지 않는다. agent 없는 space 가 많아 숫자가 키 수를 넘기 때문이다.
  - 이름 첫 줄은 space 이름이다. space 에 agent 가 둘 이상이면 둘째 줄에 그 agent 를 구분하는 이름을 쓴다.
    - terminal 이름, 없으면 탭 이름(`feat/x` 처럼 `/` 가 있으면 마지막 마디), 탭 이름이 기본 번호(`1`, `2` …)면 space 안 순번 `#1`, `#2`.
    - 같은 space 안에서 이름이 겹치면 뒤에 순번(`#2`)을 붙인다.
    - agent 가 하나인 space 는 space 이름만 두 줄까지 쓴다.
  - 종류 배지: 오른쪽 위 원에 종류색과 이니셜, 흰 테두리. Claude `C` 주황갈색, Codex `X` 검정, Grok `G` 보라, 그 밖은 회색에 첫 글자.
    - herdr 가 알려 주는 종류 이름(`claude-code` 등)에 claude / codex / grok 이 들어 있는지로 판단한다.
  - 상태 글자: 여유(idle) · 진행 중(working) · 응답 필요(blocked) · 완료(done) · 오류(error). 영어는 Idle · Working · Needs input · Done · Error.
    - "대기" 는 쓰지 않는다. 응답을 기다리는 blocked 와 헷갈리기 때문이다. 공용 키 이름도 "다음 응답" 으로 쓴다.
  - 바탕색: idle 회색, working 파랑, blocked 주황 깜빡임, done 초록, error 빨강, unknown 어둡게.
  - focused agent(승인/거부 대상)는 다른 키와 한눈에 구분되게 그린다.
    - 키 가장자리에 굵은 흰색 테두리를 두르고, 번호 배지를 반전색으로 그린다.
    - 상태색은 그대로 유지한다. 테두리는 "대상", 바탕색은 "상태" 로 의미를 나눈다.
    - blocked 이면서 focused 면 깜빡이는 동안에도 테두리는 계속 보인다.
- 누르면 `agent.focus` 로 그 agent 로 이동한다. agent 에 키 입력은 보내지 않는다.
- 할당: herdr 순서대로 왼쪽부터 채우고, 같은 space 의 agent 는 붙여 둔다. agent 가 닫히면 뒤쪽이 한 칸씩 당겨진다.
- 빈 키는 번호 없이 어둡게 둔다. 키 위치 번호는 space 번호와 헷갈린다.
- agent 가 9개를 넘으면 9번 키가 "+N 다음 페이지" 가 된다.
  - 한 space 가 두 페이지로 갈리지 않게 페이지를 나눈다. space 하나의 agent 가 한 페이지(8개)보다 많을 때만 나눈다.

### 공용 키 (2행)

- 대상 agent: herdr 창이 지금 보여 주는 agent (`herdr-app status` 의 `agent`). 플러그인이 따로 선택을 기억하지 않는다.
  - 터미널에서 focus 를 옮겨도 그 agent 가 대상이 된다.
  - 대상 agent 의 키는 굵은 흰색 테두리로 표시한다 (agent 키 항목 참고).
  - 대상이 blocked 가 아니면 보내지 않고 LCD 에 "응답 대기 아님" 을 잠깐 표시한다.
- 승인: 대상 agent 가 blocked 일 때 agent 종류별 승인 키를 보낸다.
  - Claude Code: 화면(`hc read`)에서 번호 메뉴를 읽어, 그냥 "Yes" 인 항목 번호(보통 `1`)를 누른다. "Yes, and don't ask again" 은 고르지 않는다.
    - 번호만으로 제출되지 않는 메뉴를 위해, 0.4초 뒤 **같은 질문이 같은 상태(`status_ms`)로 그대로 떠 있고 그 항목에 커서가 있을 때만** Enter 를 더 보낸다. 그 사이 새 질문이 떴으면 Enter 를 보내지 않는다.
    - 메뉴를 읽지 못하거나 "Yes" 가 없는 질문(자유 선택지)이면 보내지 않고 "터미널에서 답하세요" 를 알린다.
  - 그 밖의 종류: Enter. 설정 `responses` 로 종류별 키를 바꿀 수 있다.
- 거부: 대상 agent 가 blocked 일 때 Esc (설정으로 변경 가능).
- 다음 응답: 지금 focus 된 agent 다음의 blocked agent 로 focus 를 옮긴다 (끝에서 처음으로 돈다).
- 공용 키는 한 번에 하나만 처리한다. 결과(보냄, 응답 대기 아님, 화면이 바뀜 등)는 LCD 아래쪽에 2.5초간 띠로 표시한다.
- 넓은 LCD (Prompt Display, 458×196): focus 된 agent(승인/거부 대상)의 세부 정보를 표시한다.
  - 왼쪽: 상태색 칸을 일반 키와 같은 배치로 그리고, LCD 높이 전체(196×196)로 키운다. LCD 높이가 실물 키 한 칸 높이와 비슷해서, 144 로 그리면 장치에서 키보다 작아 보였다. 왼쪽 위 space 번호 배지(focus 된 키처럼 흰색 반전), 오른쪽 위 종류 배지, 아래 상태 글자. blocked 이면 키와 함께 깜빡인다.
  - 오른쪽: 세션 제목(`hc get` 의 `title`, 없으면 space 이름), 지금 하는 일(`status.msg`), 종류 · space 이름 · 구분 이름(agent 가 둘 이상인 space) · 상태 유지 시간(`status_ms` 기준).
  - 오른쪽 아래: 전체 요약 (응답 필요 · 진행 중 · 전체 수). 알림 띠도 같은 자리에 뜬다.
  - focus 된 agent 가 없으면 "선택된 agent 없음" 과 요약만 표시한다.
  - blocked 일 때는 지금 하는 일 대신 질문과 선택지(`hc read` 로 읽은 번호 메뉴)를 보여 준다.
  - 프로필의 `3_2` 액션에 `"ActionParam": {"SmallViewMode": 2}` 가 있어야 플러그인 그림만 보인다.
    - 값이 없거나 `1` 이면 Studio 시계 위젯이 그림 위에 겹친다 (실장치 확인). 프리셋 프로필에도 반드시 넣는다.
  - LCD 터치는 플러그인에 오지 않는다 (`run`·`keydown`·`keyup` 모두 없음, Studio 가 가져감). LCD 에는 누름 동작을 두지 않는다.

### 응답 키 조합

- Claude Code 를 먼저 지원한다: 승인 `1` + Enter, 거부 Esc.
- 다른 agent 종류는 설정에서 추가한다. 설정에 없는 종류는 Enter / Esc.
- 사용자 설정: `~/.config/herdrdeck/config.json`.
  - `responses`: 종류 이름 일부를 키로, 승인·거부 키를 바꾼다. 예: `{"codex": {"approve": ["y", "enter"], "deny": ["n", "enter"]}}`. 키 이름은 `hc keys` 와 같다 (`enter`, `esc`, `1`, `ctrl+c` …).
  - `language`: 키 글자 언어 `"ko"` / `"en"`. 없으면 Ulanzi Studio 언어(플러그인 실행 인자, 예: `en-US`)를 따르고, 한국어가 아니면 영어로 쓴다.
  - `hcPath`, `herdrAppPath`, `fontPath`: 실행 파일·글꼴 경로를 바꿀 때만 쓴다.
  - 파일이 없어도 위 기본값으로 동작한다.
  - 플러그인 폴더 밖에 두므로 재설치해도 남는다.

### 응답 직전 재확인

- 응답 직전에 `hc get` 으로 다시 조회한다.
- terminal 주소와 `status_ms` 가 표시 당시와 같고 아직 blocked 일 때만 보낸다.
- 다르면 보내지 않고 키를 다시 그린다.

## 구조

```
Ulanzi Studio ⇄ (WebSocket) ⇄ 플러그인(Node)
                                ├─ deck 계층: 키 배치 읽기, 슬롯 할당, PNG 그리기
                                ├─ 핵심 로직: 슬롯 ↔ agent 대응, 응답, 재확인
                                └─ 데이터 소스 어댑터: herdr 소켓 (나중에 workbranch)
```

- Ulanzi Studio 플러그인으로 동작한다. 장치를 직접 잡지 않으므로 Studio 의 다른 기능과 함께 쓸 수 있다.
  - Studio 가 내장 Node(`/Applications/Ulanzi Studio.app/Contents/MacOS/NodeJS/node`)로 실행·종료한다. 따로 띄우는 프로세스나 launchd 는 쓰지 않는다.
- 언어·빌드: TypeScript, pnpm, esbuild 로 `plugin/app.js` 하나로 묶는다.
  - 네이티브 모듈은 쓰지 않는다 (Studio 내장 Node 버전과 ABI 가 맞지 않을 수 있다). 순수 JS 또는 wasm 의존성만 쓴다.
- Ulanzi 공식 SDK `UlanziTechnology/plugin-common-node` (Apache 2.0) 를 라이선스와 함께 포함한다.
- herdr 연동 대상: herdr 데스크톱 앱 (herdr-app 0.1.18, herdr-core `hc` 0.1.22). 터미널 herdr(0.9.5, `herdr.sock`)는 첫 버전에서 다루지 않는다.
  - 문서화된 CLI 를 `execFile` 로 호출한다 (호출당 약 7ms). Studio 는 셸 PATH 없이 플러그인을 띄우므로 `~/.local/bin`, `/opt/homebrew/bin`, `/usr/local/bin` 에서 찾고, 설정 `hcPath`·`herdrAppPath` 로 바꿀 수 있다.
  - 순서·focus: `herdr-app ls` (space → tab → terminal, 창의 agent 목록 순서) 와 `herdr-app status` 의 `agent`.
    - status 가 있는 terminal 만 agent 다. 종류(`app`)가 codex 등이어도 status 가 없으면 넣지 않는다. 상태 값은 `idle`·`working`·`done`·`blocked`·`error`.
    - 창이 닫혀 있으면 `hc ls --json` 으로 대신하고, focus 는 없다.
  - 응답 직전 재확인: `hc get <t> --json` 의 `state`·`status.state`·`status_ms`.
  - 동작: focus 는 `herdr-app do agent.focus --terminal <t>`, 키 입력은 `hc keys <t> <keys...>`, 질문 화면은 `hc read <t>`.
  - 변경 알림: `hc events --json` (처음에 전체 목록, 이후 `{type, terminal, data, seq}`) 을 신호로만 쓰고 목록은 다시 읽는다.
    - 창의 focus·순서 변화는 hc 이벤트에 없으므로 1초마다 다시 읽는다.
- 키 그림: SVG 를 만들어 resvg(wasm, MPL-2.0)로 144×144 PNG 로 바꾼다.
  - 한글 글꼴은 macOS 시스템 글꼴(`AppleGothic.ttf`, 설정 `fontPath`)을 실행 시 읽고, 배포에 넣지 않는다.
  - 한 장에 약 1.5ms, 플러그인 메모리 약 250MB (AppleSDGothicNeo 는 약 360MB).
  - 같은 그림은 다시 보내지 않고, 렌더 결과는 LRU 128장 캐시한다.

## 배포

- 첫 버전: Studio 플러그인 + 설치·제거 스크립트. 프리셋 프로필 대신 설치 스크립트가 사용자 프로필에 폴더를 만든다.
  - 설치 스크립트는 플러그인을 `~/Library/Application Support/Ulanzi/UlanziDeck/Plugins/` 에 복사한 뒤 `layout.mjs setup` 을 부른다.
  - setup: 첫 페이지에서 덱을 열 키를 물어, 그 키를 Herdr 그림의 하위 페이지(`page.folder`) 키로 바꾸고, 폴더 페이지에 키 13개와 `SmallViewMode: 2` 를 한 번에 쓴다.
  - Studio 가 실행 중이면 메모리의 프로필로 파일을 다시 쓰므로, 쓰기는 Studio 를 종료한 뒤에만 한다 (`pgrep -x UlanziDeck`, 종료·재시작은 사용자 확인 후).
  - 쓰기 전에 프로필을 `Ulanzi/herdrdeck-backups/<시각>/` 에 통째로 백업하고, 바꾼 키의 원래 액션을 `herdrdeck-backups/restore.json` 에, 그 키의 그림과 (폴더라면) 그 아래 모든 페이지의 사본을 `herdrdeck-backups/restore/<덱 페이지 id>/` 에 저장한다. 키가 바뀐 뒤 Studio 가 아무도 가리키지 않는 페이지·그림을 정리할 수 있어서다.
  - 제거 스크립트는 플러그인을 지운 뒤 `layout.mjs remove` 로 폴더 페이지를 지우고, 첫 화면 키를 기록대로 되돌리며, 없어진 페이지·그림은 사본에서 되살린다. 기록이 없는 덱(손으로 만든 것)은 지우기 전에 키가 빈 채로 남는다고 알린다.
  - 손으로 만든 덱도 `recordOriginal` 로 예전 백업의 키를 원본으로 등록할 수 있다. 덱이 원래 폴더의 페이지 id 를 다시 쓴 경우에도, 덱 페이지를 지운 뒤 사본을 되살리므로 원래 폴더로 돌아간다.
  - 이미 Herdr Deck 폴더가 있으면 setup 은 쓰지 않고 점검(`layout.mjs check`)만 한다.
- agent 용 스킬(`SKILL.md`: 설치·프로필 적용·진단)은 실장치 동작을 확인한 뒤 다음 단계에서 만든다.

## 식별자와 저장소 구조

- 플러그인 UUID: `app.tkbetter.herdrdeck.ulanzi` (tk-better-app 의 `app.tkbetter.intentmemo` 와 같은 표기).
  - Ulanzi SDK 는 메인 서비스 UUID 가 점으로 나눈 4마디여야 한다 (`plugin-common-node` `libs/ulanziApi.js:37`).
  - 제품 이름은 `herdrdeck`, 마지막 마디는 장치다. 다른 장치를 붙이면 `app.tkbetter.herdrdeck.streamdeck` 처럼 나란히 둔다.
- 액션 UUID: `app.tkbetter.herdrdeck.ulanzi.slot`, `.approve`, `.deny`, `.nextblocked`, `.lcd`.

```
tkhwang-ulanzi-herdr-deck/
├─ src/                                   ← TypeScript 소스
│  ├─ app.ts            (진입점)
│  ├─ deck/             (키 배치, 슬롯, PNG 그리기)
│  ├─ core/             (슬롯↔agent, 응답, 재확인)
│  ├─ sources/hc/       (herdr 앱 어댑터: herdr-app, hc)
│  └─ vendor/ulanzi/    (Ulanzi SDK + LICENSE, NOTICE)
├─ app.tkbetter.herdrdeck.ulanzi.ulanziPlugin/   ← Studio Plugins/ 에 복사되는 폴더
│  ├─ manifest.json
│  ├─ resources/        (아이콘)
│  └─ plugin/app.js     ← 빌드 결과물 (gitignore)
├─ scripts/install.sh   (빌드 → Plugins/ 에 복사 → layout.mjs setup)
├─ scripts/uninstall.sh (Plugins/ 에서 제거 → layout.mjs remove, --purge 는 로그·설정도)
├─ scripts/layout.mjs, layout-lib.mjs (Herdr Deck 폴더 check · setup · remove)
├─ assets/layout/Herdr.png (첫 화면 폴더 키 그림)
├─ package.json, tsconfig.json
└─ docs/design.md
```

- 플러그인 폴더의 모양은 Studio 에 설치되는 모양과 같다.
- 빌드 결과물 `plugin/app.js` 는 git 에 넣지 않는다.
- Ulanzi SDK 의 Apache 2.0 고지(LICENSE, NOTICE)는 빌드할 때 플러그인 폴더에 함께 넣는다.

## 확인된 환경 (2026-11-28)

- Ulanzi Studio 3.4.16. 내장 Node v20.18.0 → esbuild target `node20.18`.
- D200 레이아웃은 Studio 의 `Config/device_type_source.json` 과 같다: 5열 × 3행, `3_2` 가 2×1 큰 칸.
- 장치가 보여 주는 프로필은 `Config/setting_source.json` 의 `Devices[].CurrentProfile` (이름) 이다. 같은 항목의 `CurrentDevice` 가 프로필 `manifest.json` 의 `Device.UUID` 와 같다. 최상위 `CurrentProfile` 은 비어 있을 수 있다.
  - setup 은 프로필을 먼저 묻고 (기본값: 이 프로필, 없으면 "Default Profile", Enter 로 선택), 그 프로필의 첫 페이지에서 키를 묻는다. D200 프로필이 하나면 묻지 않는다. 터미널이 없으면 이 프로필만 쓴다.
- 프로필: `ProfilesV2/<uuid>.ulanziProfile/manifest.json`, 페이지는 `Profiles/<pageUuid>/manifest.json` 의 `Controllers[].Actions["col_row"]`.
  - 기본 프로필의 `3_2` 는 내장 `com.ulanzi.ulanzideck.smallwindow.window` 다.
- Studio 는 플러그인을 `node plugin/app.js 127.0.0.1 3906 <언어> <Studio 버전>` 으로 띄운다.
- Studio 는 플러그인 표준 출력을 남기지 않고, 자체 로그(`logs/*.xlog`)는 바이너리다. 플러그인은 `~/Library/Logs/herdrdeck/plugin.log` 에 직접 로그를 쓴다 (`HERDRDECK_LOG` 로 변경).
- 플러그인 프로세스가 죽으면 Studio 는 다시 띄우지 않는다. 재설치 후에는 Studio 를 다시 시작해야 한다.
- Studio 는 시작 후 약 14초 뒤에 플러그인을 띄운다.

### 키 이벤트 (실장치 확인)

- `add`: 폴더 페이지를 처음 열 때 키마다 온다 (끌어다 놓을 때만 오는 것이 아니다). 폴더 안 `3_2` LCD 칸도 받는다.
- `setactive active=true`: 폴더에 들어갈 때마다 키마다 두 번씩 온다. 폴더를 나갈 때 `active=false` 는 오지 않는다.
  - 화면에 보이는지 알 수 없으므로 키 이미지는 항상 최신으로 보내 둔다.
- 키 누름: `keydown` 과 `run` 이 같은 시각에 오고, 100–150ms 뒤 `keyup` 이 온다.
- 첫 화면 `2_2` 폴더 키를 누르면, 손을 뗄 때의 `keyup` 이 폴더 안 같은 자리(`2_2`)의 우리 키로 전달된다 (`keydown`·`run` 없이).
- 결정: 누름은 `run` 하나로만 처리하고 `keydown`·`keyup` 은 무시한다. 같은 키의 200ms 안 중복은 버린다.
  - `keyup` 으로 처리하면 폴더에 들어가는 순간 그 자리의 키(예: 승인)가 동작할 수 있다.

## 실장치 주의점 (참고 저장소에서 확인)

- D200 계열 펌웨어는 SVG data URL 을 표시하지 못한다. PNG 를 보낸다.
- 키 제목 글자가 플러그인 아이콘 위에 표시되지 않는다. 번호는 이미지에 그린다.
- `add` 이벤트는 수동으로 끌어다 놓을 때만 온다. 키 배치는 `~/Library/Application Support/Ulanzi/UlanziDeck/ProfilesV2` 에서 읽는다.
- 한 번 누를 때 이벤트가 두 번 올 수 있다. 200ms 안의 중복은 무시한다.

## 참고 저장소

| 저장소 | 라이선스 | 쓰임 |
|---|---|---|
| dylan-jung/herdr-deck | MIT | Studio 플러그인 구조, herdr 소켓 사용 |
| vaclavik-xyz/herdeck | MIT | 응답 키 조합, 응답 직전 재확인 |
| proyecto26/ulanzi-deck-skills | MIT | 프로필 생성·적용 |
| kaura24/ulanzi-orca-skill | 없음 | 프로토콜만 참고 |
| zhongpei/herdr-ulanzi-deck | 없음 | 실장치 주의점만 참고 |
| YoonSuhyeok/herdr-ulanzi-plugin | 없음 | 슬롯 방식만 참고 |

라이선스가 없는 저장소의 코드는 옮기지 않는다.

## Decision Log

- 2026-11-28 · 기종 → D200 · 사용자 보유 장치
- 2026-11-28 · 키 수 → agent 당 키 1개 + 공용 키 · 응답을 분리해 오조작을 줄인다
- 2026-11-28 · 번호 정책 → 당겨 채우기 · 사용자 선택
- 2026-11-28 · 공용 키 → 승인·거부·다음대기 + LCD 질문 표시 · 터미널을 보지 않고 확인
- 2026-11-28 · 응답 범위 → Claude Code 먼저, 다른 종류는 설정 확장
- 2026-11-28 · Q1 승인/거부 대상 → herdr focus 된 agent · 덱과 터미널이 같은 agent 를 가리킨다
- 2026-11-28 · Q2 배포 형태 → 플러그인 + 설치 스크립트 + 프리셋 프로필 먼저, 스킬은 나중 · 스킬 절차는 실장치 동작 후에 정할 수 있다
- 2026-11-28 · Q3 식별자·구조 → `app.tkbetter.herdrdeck`, 플러그인 하위 폴더 분리 · 기존 tkbetter 표기와 일관, ulanzi 는 접미사로 충분
- 2026-11-28 · Q3 보완 UUID → `app.tkbetter.herdrdeck.ulanzi` · SDK 가 메인 UUID 4마디를 요구, 장치를 마지막 마디로 구분
- 2026-11-28 · Q4 실행·언어 → Studio 가 실행하는 JS 플러그인, TypeScript + esbuild(pnpm) · 응답 재확인 로직에 타입 검사, 의존성을 파일 하나에 묶어 설치 단순화
- 2026-11-28 · Q5 소스·결과물 위치 → 소스 `src/`, 플러그인 폴더는 설치 모양 그대로, 결과물 gitignore · 설치 내용이 한눈에 보이고 소스와 결과물이 어긋나지 않는다
- 2026-11-28 · Q6 설정 파일 → `~/.config/herdrdeck/config.json`, 없으면 기본값 · 재설치에도 남고 herdr 의 `~/.config` 관례와 같다
- 2026-11-28 · Q7 첫 버전 범위 → 로컬 herdr 하나, 상태 표시·focus·승인/거부만 · 핵심 기능으로 완결되고 실장치 검증 전 원인 분리가 쉽다

- 2026-11-28 · Q8 화면 구성 → 첫 화면은 기존 배치, Herdr Deck 은 폴더 안 (agent 9개) · 첫 화면을 다른 용도로 유지

- 2026-11-28 · focused 키 표시 → 굵은 흰색 테두리 + 번호 배지 반전, 상태색은 유지 · 사용자 요청: 대상 agent 를 테두리·색으로 구분
- 2026-11-28 · Q9 연동 대상 → herdr 데스크톱 앱(herdr-app + hc), 터미널 herdr 0.9.5 어댑터는 삭제 · 사용자가 주로 쓰는 쪽, 필요한 기능이 모두 있다
- 2026-11-28 · 키 그림 → resvg-wasm + macOS AppleGothic · 한글 표시, 네이티브 모듈·글꼴 배포 없음
- 2026-11-28 · 키 글자 언어 → 한국어/영어, 설정 `language` 가 우선이고 없으면 Studio 언어를 따름 · 사용자 요청
- 2026-11-28 · LCD 용도 → focus 된 agent 세부 정보 · 사용자 요청
- 2026-11-28 · 언어 전환 → 설정 파일 `language` (또는 Studio 언어)로만, 키 동작 없음 · LCD 터치가 플러그인에 오지 않음, 키를 쓰지 않기로 함
- 2026-11-28 · LCD 시계 겹침 → `3_2` 액션 `SmallViewMode: 2` · ulanzi-orca-skill 프로필과 같은 값, 실장치에서 해결 확인
- 2026-11-28 · 종류 표시 → 오른쪽 위 종류 배지(색 + 이니셜), 바탕색은 상태 유지 · 상태가 더 중요, 종류는 작게 구분
- 2026-11-28 · 상태 글자 → 여유 · 진행 중 · 응답 필요 · 완료 · 오류, 공용 키 "다음 응답" · "대기" 가 blocked 와 헷갈림
- 2026-12-05 · 한 space 의 여러 agent → 키는 agent 마다 하나, 번호는 space 번호(agent 있는 space 만 셈), 둘째 줄에 구분 이름 · 한 번 눌러 바로 그 agent 로 가면서 같은 번호로 같은 space 임을 보임. 승인·거부는 herdr focus 기준이라 키 묶음과 무관
- 2026-12-05 · status 없는 terminal → 종류가 codex 여도 제외 · 사용자 결정
- 2026-11-28 · 승인 방식 → 화면의 번호 메뉴에서 그냥 "Yes" 번호를 누르고, 같은 질문이 남아 있을 때만 Enter · blocked 만으로는 어떤 선택지가 강조됐는지 알 수 없음, 새 질문에 잘못 답하지 않기
- 2026-11-28 · 키 배치 방식 → 프리셋 프로필 대신 install 이 키를 물어 사용자 프로필에 폴더와 Herdr 그림 키를 만들고, uninstall 이 그 키를 원래대로 되돌림 · 사용자 요청, 기존 첫 화면을 유지하면서 수동 배치·`SmallViewMode` 수정을 없앰
- 2026-11-28 · 프로필 쓰기 안전장치 → Studio 종료 상태에서만 쓰기, 쓰기 전 프로필 통째 백업, 원래 키 기록 · 프로필 형식은 비공개(3.4.16 기준), 실행 중 Studio 가 덮어씀
## 후속 확인

- install 이 새로 만든 폴더 페이지와 Herdr 그림 키를 실제 Studio 가 그대로 읽고 보여 주는지, 폴더에 들어갈 때 문제가 없는지 실장치에서 확인한다.
- `herdr-app ls` 의 space → tab → terminal 순서가 창의 agent 목록(`agent.next`) 순서와 같은지 실제 창에서 확인한다.
- 실제 D200 에서 Claude Code 승인 화면에 승인(번호 [+ Enter]) / 거부(Esc) 가 의도대로 동작하는지 확인한다. 번호만으로 제출되는지도 로그로 확인한다.
