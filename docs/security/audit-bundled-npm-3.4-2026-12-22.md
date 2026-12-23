# 3.4 의존성 audit 실패 조치 (2026-12-22)

점검일: 2026-12-22. 기준: a52bb245 (3.27.1). 컴포넌트 구현·공개 API·운영 의존성은 변경하지 않았다.

## 증상

`Test and dependency security` 의 `npm run audit` 단계가 실패했다. 2026-12-21 주간 실행은 통과했고, 잠금 파일이 같은 상태에서 2026-12-22 PR 실행(#2378)이 실패했다. 새로 잡힌 권고는 1건이다.

| 권고                                                                     | 패키지   | 등급 | 영향 범위 | 걸린 경로        |
| ------------------------------------------------------------------------ | -------- | ---- | --------- | ---------------- |
| [GHSA-fc4x-77cm-c82f](https://github.com/advisories/GHSA-fc4x-77cm-c82f) | promzard | 높음 | <=4.0.0   | npm 번들 (3.0.1) |

번들 npm 은 `@semantic-release/npm` 이 개발 의존성으로 가져오는 npm 11.21.2 다. 운영 의존성(`npm audit --omit=dev --audit-level=low`)은 조치 전후 모두 **0건**이다.

## 조치

2026-12-22 기준 promzard 최신 4.0.0 도 영향 범위 안이라 수정 버전이 없다(`first_patched_version` 없음). npm 최신 12.2.3 도 이를 번들한다. 번들 내부 패키지는 overrides 로 교체할 수 없어, 기존 원칙대로 `.github/scripts/audit-dependencies.cjs` 예외에 추가했다.

- promzard 높음: GHSA-fc4x-77cm-c82f

권고 ID, 패키지 이름, 번들 경로(`node_modules/npm/node_modules/promzard`), 등급이 모두 일치할 때만 통과하는 조건은 그대로다. 같은 권고라도 번들 밖 경로면 실패한다.

## 노출 평가

- 권고 내용: promzard 가 템플릿을 불러올 때 context 객체의 **속성 이름**을 검증 없이 함수 인자 목록에 넣고 `vm.runInThisContext()` 로 실행한다. 속성 이름을 조작할 수 있는 공격자가 코드를 주입할 수 있다.
- 번들 npm 안에서 promzard 를 부르는 곳은 `init-package-json` 하나이고, 이는 `npm init` 명령(`lib/commands/init.js`)에서만 쓰인다.
- 이 저장소의 CI·릴리스는 `npm init` 을 실행하지 않는다. 릴리스에서 번들 npm 은 `npm version` 에만 쓰인다(`npmPublish: false`, 배포는 러너 npm 의 `npm stage publish`). 경로별 평가는 [2026-12-03 문서](audit-bundled-npm-3.4-2026-12-03.md#노출-평가)와 같다.

배포 라이브러리의 runtime dependency 에는 npm CLI 가 포함되지 않는다.

## 해제 조건

promzard 수정 버전이 나오고 npm 이 그 버전을 번들하면 잠금 파일을 올리고 해당 예외를 삭제한다.

## 검증

- 보안 gate 테스트 12개 통과(신규 1개: promzard 권고는 번들 경로에서만 허용, 일반 경로면 실패).
- `npm run audit` 통과, `npm audit --omit=dev --audit-level=low` 0건.
