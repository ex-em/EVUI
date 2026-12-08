# 3.4 의존성 audit 실패 조치 (2026-12-08)

점검일: 2026-12-08. 기준: 00968145 (3.26.2). 컴포넌트 구현·공개 API·운영 의존성은 변경하지 않았다.

## 증상

`Test and dependency security` 의 `npm run audit` 단계가 실패했다. 2026-12-03 PR 실행은 통과했고, 잠금 파일이 같은 상태에서 2026-12-07 주간 실행과 이후 PR 실행이 실패했다. 2026-12-04~07 에 새 권고 5건이 공개됐다.

| 권고                                                                     | 패키지    | 등급 | 영향 범위         | 걸린 경로                                 |
| ------------------------------------------------------------------------ | --------- | ---- | ----------------- | ----------------------------------------- |
| [GHSA-3924-r96c-gp9w](https://github.com/advisories/GHSA-3924-r96c-gp9w) | minimatch | 낮음 | >=11.0.6 <=11.0.9 | editorconfig·glob 아래 일반 경로 (11.0.9) |
| [GHSA-c6wh-w8c3-cv3g](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g) | glob      | 보통 | <=14.0.5          | npm 번들 (13.0.6)                         |
| [GHSA-9239-v992-p74f](https://github.com/advisories/GHSA-9239-v992-p74f) | tar       | 높음 | <8.0.0            | npm 번들 (7.5.22)                         |
| [GHSA-5qxq-cgm8-6j7r](https://github.com/advisories/GHSA-5qxq-cgm8-6j7r) | tar       | 높음 | <8.0.0            | npm 번들 (7.5.22)                         |
| [GHSA-343g-5v7x-x325](https://github.com/advisories/GHSA-343g-5v7x-x325) | tar       | 높음 | <8.0.0            | npm 번들 (7.5.22)                         |

npm audit 은 결과를 패키지 단위로 묶는다. minimatch 11.0.9 가 새로 걸리면서 minimatch 항목에 일반 경로가 섞였고, 기존에 번들 경로로만 허용하던 minimatch 권고 2건(GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4)도 함께 실패했다. 실패 건수는 모두 7건이다.

운영 의존성(`npm audit --omit=dev`)은 조치 전후 모두 **0건**이다.

## 조치 1. minimatch override 범위 확장

- 기존 override `"minimatch@>=7 <11.0.1": "^11.0.9"` 는 11.0.1 미만만 교체했다. editorconfig 와 glob 이 직접 받은 11.0.9 는 범위 밖이었다.
- `"minimatch@>=7 <11.0.10": "^11.0.10"` 로 바꿨다. 잠금 파일에서 두 경로 모두 11.0.11 로 올라갔다.
- 11.0.11 은 2026-12-07 에 기존 유지보수자 승인과 GitHub Actions trusted publisher 로 배포됐다. 11.0.9 와 소스를 직접 비교했다. 변경은 옵션 캐시 키 수정(권고 대상), globstar 탐색 기록 방식 변경, unescape 정규식 수정, 테스트 도구 교체뿐이며, 새 런타임 의존성·설치 스크립트·네트워크 호출은 없다.

## 조치 2. npm 번들 예외 추가

2026-12-08 기준 npm 최신 12.2.3 도 tar 7.5.22, glob 13.0.6 을 번들한다. 번들 내부 패키지는 overrides 로 교체할 수 없어, 기존 원칙대로 `.github/scripts/audit-dependencies.cjs` 예외에 추가했다.

- glob 보통: GHSA-c6wh-w8c3-cv3g
- tar 높음: GHSA-9239-v992-p74f, GHSA-5qxq-cgm8-6j7r, GHSA-343g-5v7x-x325

권고 ID, 패키지 이름, 번들 경로, 등급이 모두 일치할 때만 통과하는 조건은 그대로다.

## 노출 평가

- tar 3건은 모두 **악성 tar 아카이브를 풀 때** 메모리를 고갈시키는 서비스 거부다. 번들 npm 은 릴리스 때 `npm version` 으로 버전만 바꾸며 아카이브를 풀지 않는다. 경로별 평가는 [2026-12-03 문서](audit-bundled-npm-3.4-2026-12-03.md#노출-평가)와 같다.
- glob 건은 `root`/`cwd` 경로에 중괄호가 있을 때 절대 경로 `ignore` 패턴이 무시되는 문제다. 번들 npm 은 릴리스 때 `npm version` 에만 쓰이고, 이 저장소가 번들 glob 에 `ignore` 패턴을 넘기는 경로는 없다.

배포 라이브러리의 runtime dependency 에는 npm CLI 가 포함되지 않는다.

## 해제 조건

npm 이 tar >=8.0.2, glob >=14.0.6 을 번들하는 버전을 내면 잠금 파일을 올리고 해당 예외를 삭제한다.

## 검증

- 보안 gate 테스트 16개 통과(신규 1개: 번들 경로와 일반 경로가 같은 패키지 항목에 섞이면 실패).
- `npm run audit` 통과, `npm audit --omit=dev --audit-level=low` 0건.
- 단위 테스트 1,782개 통과, API 문서 스키마 검증 통과, `build:lib` 통과.
