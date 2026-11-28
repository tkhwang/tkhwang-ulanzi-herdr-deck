# tkhwang-ulanzi-herdr-deck

Ulanzi D200 키에 herdr 데스크톱 앱(herdr-app, `hc`)의 agent 상태를 표시하고, 승인·질문을 기다리는 agent 에 키로 응답하는 Ulanzi Studio 플러그인입니다.

설계와 결정 기록은 [docs/design.md](docs/design.md) 에 있습니다.

## 개발

```sh
pnpm install
pnpm check        # typecheck + test + build
```

- `pnpm build` 는 `src/app.ts` 를 `app.tkbetter.herdrdeck.ulanzi.ulanziPlugin/plugin/app.js` 하나로 묶습니다.
- `scripts/install.sh` 는 빌드한 뒤 플러그인 폴더를 `~/Library/Application Support/Ulanzi/UlanziDeck/Plugins/` 에 복사합니다. 복사한 뒤 Ulanzi Studio 를 재시작하세요.
- `hc`, `herdr-app` 은 `~/.local/bin`, `/opt/homebrew/bin`, `/usr/local/bin` 에서 찾습니다. 다른 위치면 `~/.config/herdrdeck/config.json` 에 `hcPath`, `herdrAppPath` 를 적으세요.
- 키 글자는 Ulanzi Studio 언어를 따릅니다. 바꾸려면 같은 설정 파일에 `"language": "ko"` 또는 `"en"` 을 적으세요.
- 플러그인 로그는 `~/Library/Logs/herdrdeck/plugin.log` 에 남습니다.

## 라이선스 고지

`src/vendor/ulanzi/` 는 [UlanziTechnology/plugin-common-node](https://github.com/UlanziTechnology/plugin-common-node) (Apache 2.0) 를 그대로 포함한 것입니다. 빌드 결과물에는 이 SDK, `ws` (MIT), `@resvg/resvg-wasm` (MPL-2.0) 의 고지가 `licenses/` 에 함께 들어갑니다. 키 글자는 macOS 시스템 글꼴을 실행 시 읽어 그리며, 글꼴은 배포에 포함하지 않습니다.
