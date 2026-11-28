# tkhwang-ulanzi-herdr-deck

Ulanzi D200 키에 herdr agent 상태를 표시하고, 승인·질문을 기다리는 agent 에 키로 응답하는 Ulanzi Studio 플러그인입니다.

설계와 결정 기록은 [docs/design.md](docs/design.md) 에 있습니다.

## 개발

```sh
pnpm install
pnpm check        # typecheck + test + build
```

- `pnpm build` 는 `src/app.ts` 를 `app.tkbetter.herdrdeck.ulanzi.ulanziPlugin/plugin/app.js` 하나로 묶습니다.
- `scripts/install.sh` 는 빌드한 뒤 플러그인 폴더를 `~/Library/Application Support/Ulanzi/UlanziDeck/Plugins/` 에 복사합니다. 복사한 뒤 Ulanzi Studio 를 재시작하세요.
- herdr 소켓 경로는 기본값이 `~/.config/herdr/herdr.sock` 이고, `HERDR_SOCKET_PATH` 로 바꿀 수 있습니다.

## 라이선스 고지

`src/vendor/ulanzi/` 는 [UlanziTechnology/plugin-common-node](https://github.com/UlanziTechnology/plugin-common-node) (Apache 2.0) 를 그대로 포함한 것입니다. 빌드 결과물에는 이 SDK 와 `ws` (MIT) 의 고지가 `licenses/` 에 함께 들어갑니다.
