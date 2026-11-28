# tkhwang-ulanzi-herdr-deck 설계

herdr 가 실행 중인 coding agent 의 상태를 Ulanzi D200 키에 표시하고, 응답이 필요하면 키로 응답한다.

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

- 표시: 상태색, 번호, agent 종류, 폴더 이름. blocked 는 깜빡인다.
  - idle 회색, working 파랑, blocked 주황 깜빡임, done 초록, unknown 어둡게.
  - focused agent(승인/거부 대상)는 다른 키와 한눈에 구분되게 그린다.
    - 키 가장자리에 굵은 흰색 테두리를 두르고, 번호 배지를 반전색으로 그린다.
    - 상태색은 그대로 유지한다. 테두리는 "대상", 바탕색은 "상태" 로 의미를 나눈다.
    - blocked 이면서 focused 면 깜빡이는 동안에도 테두리는 계속 보인다.
- 누르면 `agent.focus` 로 그 agent 로 이동한다. agent 에 키 입력은 보내지 않는다.
- 할당: herdr 순서대로 1번부터 채운다. agent 가 닫히면 뒤쪽이 한 칸씩 당겨진다.
- agent 가 9개를 넘으면 9번 키가 "+N 다음 페이지" 가 된다.

### 공용 키 (2행)

- 대상 agent: herdr 에서 지금 focus 된 agent (`AgentInfo.focused`). 플러그인이 따로 선택을 기억하지 않는다.
  - 터미널에서 focus 를 옮겨도 그 agent 가 대상이 된다.
  - 대상 agent 의 키는 굵은 흰색 테두리로 표시한다 (agent 키 항목 참고).
  - 대상이 blocked 가 아니면 보내지 않고 LCD 에 "응답 대기 아님" 을 잠깐 표시한다.
- 승인: 대상 agent 가 blocked 일 때 agent 종류별 승인 키 조합을 보낸다.
- 거부: 대상 agent 가 blocked 일 때 거부 키 조합을 보낸다.
- 다음대기: blocked agent 로 차례로 focus 를 옮긴다.
- 넓은 LCD: 대상 agent 의 이름과 질문 내용(`agent.read`)을 몇 줄 표시한다.

### 응답 키 조합

- Claude Code 를 먼저 지원한다: 승인 `1` + Enter, 거부 Esc.
- 다른 agent 종류는 설정에서 추가한다. 설정에 없는 종류는 Enter / Esc.
- 사용자 설정: `~/.config/herdrdeck/config.json`.
  - 파일이 없어도 위 기본값으로 동작한다.
  - 플러그인 폴더 밖에 두므로 재설치해도 남는다.

### 응답 직전 재확인

- 응답 직전에 `agent.get` 으로 다시 조회한다.
- `pane_id`, `terminal_id`, `state_change_seq` 가 표시 당시와 같고 아직 blocked 일 때만 보낸다.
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
- herdr: `~/.config/herdr/herdr.sock`. 요청마다 연결 하나 (herdr 가 응답 후 닫는다).
  - 상태 변화는 `events.subscribe` 로 받고, 3초 주기 `agent.list` 로 보완한다.

## 배포

- 첫 버전: Studio 플러그인 + 설치 스크립트 + D200 프리셋 프로필.
  - 설치 스크립트는 플러그인을 `~/Library/Application Support/Ulanzi/UlanziDeck/Plugins/` 에 복사한다.
  - 프리셋 프로필을 가져오면 키 13개가 한 번에 배치된다.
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
│  ├─ sources/herdr/    (herdr 소켓 어댑터)
│  └─ vendor/ulanzi/    (Ulanzi SDK + LICENSE, NOTICE)
├─ app.tkbetter.herdrdeck.ulanzi.ulanziPlugin/   ← Studio Plugins/ 에 복사되는 폴더
│  ├─ manifest.json
│  ├─ resources/        (아이콘)
│  └─ plugin/app.js     ← 빌드 결과물 (gitignore)
├─ profiles/Herdr-D200.ulanziDeckProfile
├─ scripts/install.sh   (빌드 → Plugins/ 에 복사)
├─ package.json, tsconfig.json
└─ docs/design.md
```

- 플러그인 폴더의 모양은 Studio 에 설치되는 모양과 같다.
- 빌드 결과물 `plugin/app.js` 는 git 에 넣지 않는다.
- Ulanzi SDK 의 Apache 2.0 고지(LICENSE, NOTICE)는 빌드할 때 플러그인 폴더에 함께 넣는다.

## 확인된 환경 (2026-11-28)

- Ulanzi Studio 3.4.16. 내장 Node v20.18.0 → esbuild target `node20.18`.
- D200 레이아웃은 Studio 의 `Config/device_type_source.json` 과 같다: 5열 × 3행, `3_2` 가 2×1 큰 칸.
- 활성 프로필은 `Config/setting_source.json` 의 `CurrentProfile` (이름) 이다.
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
- herdr 0.8.2 이상은 blocked agent 에 `agent.prompt` 를 거부한다. 응답은 `send_keys` 로 보낸다.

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
## 후속 확인

- herdr 서버를 켠 상태에서 `agent.list` 의 실제 나열 순서를 확인한다. "herdr 순서" 의 정확한 정의(workspace → tab → pane)를 여기서 확정한다.
- 실제 D200 에서 Claude Code 승인 화면에 `1` + Enter / Esc 가 의도대로 동작하는지 확인한다.
