# 3.4 의존성 audit 실패 조치

점검일: 2026-12-03. 기준: 1871a494 (3.26.0). 컴포넌트 구현·공개 API·운영 의존성은 변경하지 않았다.

## 증상

`Test and dependency security` 의 `npm run audit` 단계가 실패했다. 2026-11-30 주간 실행은 통과했고, 잠금 파일이 같은 상태에서 2026-12-03 PR 실행이 실패했다. 그 사이 새 권고가 공개됐다.

| npm audit 집계 | 조치 전 | 조치 후 |
| -------------- | ------: | ------: |
| 치명적         |       1 |       0 |
| 높음           |       2 |       2 |
| 보통           |      21 |      21 |

운영 의존성(`npm audit --omit=dev`)은 조치 전후 모두 **0건**이다. 남은 집계는 모두 semantic-release 가 쓰는 npm CLI 번들 내부 경로에서 전파된 것이다.

## 조치 1. cross-spawn 업데이트

- [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m)(치명적, Windows 에서 배치 파일 실행 시 명령 주입)이 `node_modules/cross-spawn` 7.0.6 에 해당했다. ESLint 와 execa 가 사용한다.
- 잠금 파일에서 7.1.2 로 올렸다. 의존 범위(`^7`) 안이라 package.json 은 바꾸지 않았다.
- 7.1.2 는 기존 단독 유지보수자가 2026-11-29 에 배포했다. 7.0.6 과 소스를 직접 비교했다. 변경은 Windows cmd.exe 이스케이프와 파일 디스크립터 정리뿐이며, 새 의존성·설치 스크립트·네트워크 호출은 없다.
- 8.0.0 은 메이저 변경이라 선택하지 않았다.

## 조치 2. npm 번들 예외 확장

npm CLI 번들 내부 패키지는 overrides 로 교체할 수 없다. 2026-12-03 기준 npm 최신 12.2.3 과 11.21.3 모두 tar 7.5.22, glob 13.0.6, minimatch 10.2.5 를 번들한다. tar 권고의 수정판은 8.0.2 이상이다.

`.github/scripts/audit-dependencies.cjs` 의 예외를 기존 원칙 그대로 확장했다.

- 권고 ID, 패키지 이름, 번들 경로(`node_modules/npm/node_modules/<이름>`), 등급이 **모두 일치할 때만** 통과한다.
- 기존에는 등급을 `moderate` 로 고정했다. 이제 권고별로 등급을 기록하고 정확히 일치해야 한다. 등급이 바뀌면 실패한다.
- 추가한 권고: glob [GHSA-qxr8-q827-836c](https://github.com/advisories/GHSA-qxr8-q827-836c), minimatch [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4), tar 보통 1건·높음 19건(스크립트에 ID 전체 기록).
- 같은 권고가 번들 밖 경로에 나타나거나, 목록에 없는 새 권고가 나오면 실패한다. 테스트 15개로 확인했다.

## 노출 평가

tar 권고는 모두 **악성 tar 아카이브를 풀 때** 발생한다(심볼릭 링크 탈출, PAX 헤더 위조, 메모리 고갈 등). 저장소가 번들 npm 을 쓰는 경로는 다음과 같다.

- `@semantic-release/npm` 이 릴리스 때 `npm version` 으로 package.json 버전만 바꾼다. 아카이브를 풀지 않는다.
- 릴리스 워크플로의 `npm stage publish` 는 러너의 npm 으로 tarball 을 **만든다**. 러너 npm 도 같은 tar 를 번들하지만 압축 해제 경로가 아니다.
- `npm ci` 가 레지스트리 패키지를 푸는 경로는 러너 npm 자체의 위험이며 잠금 파일 무결성 해시로 검증된다. 이 저장소의 의존성으로 해결할 수 있는 문제가 아니다.

배포 라이브러리의 runtime dependency 에는 npm CLI 가 포함되지 않는다.

## 해제 조건

npm 이 tar >=8.0.2, glob >=14.0.6, minimatch >=11.0.8 을 번들하는 버전을 내면 잠금 파일을 올리고 해당 예외를 삭제한다. 예외 목록이 오래 남지 않도록 주간 audit 결과에서 "Unresolved upstream npm bundled advisory" 경고를 확인한다.

## 검증

- 보안 gate 테스트 15개 통과(신규 4개: tar 높음 등급 허용, 등급 상승 시 실패, 다른 패키지 이름 실패, 모든 예외가 번들 경로인지).
- `npm run audit` 통과, `npm audit --omit=dev --audit-level=low` 0건.
- 단위 테스트 1,782개 통과, API 문서 스키마 검증 통과, `build:lib` 통과.
