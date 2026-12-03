# 3.4 릴리스 파이프라인 보안 강화

점검일: 2026-12-02, 갱신: 2026-12-03. 기준: 1871a494 (3.26.0). 대상은 `.github/workflows/release.yml` 과 `.releaserc.json` 이며 컴포넌트 구현·공개 API 는 변경하지 않았다.

## 발견한 위험

| #   | 위험                                                                             | 근거                                                                                                                                                   |
| --- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | 릴리스 시크릿(`NPM_TOKEN`, `RELEASE_TOKEN`)이 저장소 레벨이고 환경 게이트가 없다 | 쓰기 권한자 32명 중 누구나 임의 브랜치에 워크플로우를 올려 `workflow_dispatch` 로 두 시크릿을 꺼낼 수 있다. 저장소 환경은 `github-pages` 하나뿐이었다. |
| 2   | npm 배포가 장기 `NPM_TOKEN` 기반이며 provenance 가 없다                          | 레지스트리의 3.24.1·3.25.0·3.26.0 모두 `dist.attestations` 없음, 게시자는 공용 계정. `id-token: write` 는 부여돼 있으나 사용되지 않았다.               |
| 3   | `RELEASE_TOKEN` 은 브랜치 보호를 우회하는 개인 PAT                               | c25f0787 에서 도입. 이번 변경 범위 밖(미조치).                                                                                                         |
| 4   | 공개 저장소에서 `issue_comment` 로 self-hosted 러너 실행                         | `mm-message.yml`. 이번 변경 범위 밖(미조치).                                                                                                           |
| 5   | 배포 번들의 `EVUI.version` 이 한 버전 뒤처진다                                   | `src/main.js` 가 package.json 의 version 을 번들에 넣는데, 빌드가 버전 갱신 전에 실행됐다. npm 의 3.26.0 번들에는 `"3.25.0"` 이 들어 있다.             |

## 변경 내용

### 배포 흐름

1. GitHub `release` 환경 승인자가 실행을 승인한다.
2. npm CLI 가 11.15.0 이상인지 확인한다. 미달이면 태그를 만들기 전에 멈춘다.
3. semantic-release 가 버전을 정하고 package.json·CHANGELOG·태그·GitHub Release 를 만든다. npm 업로드는 하지 않는다(`npmPublish: false`).
4. 올라간 버전으로 라이브러리를 빌드한다.
5. `npm stage publish --provenance` 로 npm 대기실에 올린다. 인증은 Trusted Publishing(OIDC) 단기 토큰이다.
6. npm maintainer 가 npmjs.com 의 Staged Packages 탭에서 2FA 로 승인하면 공개된다.

### 세부

- `release` 잡에 `environment: release` 를 지정했다. 시크릿은 이 환경에만 두고, 배포 브랜치 정책(`3.4` 만)과 필수 승인자를 설정한다.
- `NPM_TOKEN`·`NODE_AUTH_TOKEN` 과 setup-node 의 `registry-url` 을 제거했다. 장기 npm 토큰을 쓰지 않는다.
- npm 공식 권고에 따라 Trusted Publisher 에는 `npm stage publish` 만 허용하고 `npm publish` 는 허용하지 않는다. 워크플로우가 탈취돼도 사람 승인 없이는 공개되지 않는다.
- 빌드를 semantic-release 뒤로 옮겨 5번 위험을 해소했다.
- stage 단계는 HEAD 에 현재 버전 태그가 있을 때만 실행한다. stage 가 실패하면 워크플로우를 다시 실행하면 된다. 새 커밋이 없으면 semantic-release 는 아무것도 만들지 않고, HEAD 의 릴리스 커밋에 태그가 있으므로 stage 만 다시 시도한다. 이미 공개된 버전이면 건너뛴다.

### 운영상 유의점

- provenance 검증을 위해 package.json 의 `repository.url` 이 실제 저장소와 일치해야 한다. 이 필드가 없어 3.26.1 의 `npm stage publish` 가 E422 로 거절됐다. 3.26.1 은 GitHub Release 로만 존재하고 npm 에는 없다. 필드를 추가한 3.26.2 부터 npm 에 올라간다.
- GitHub Release 와 태그는 npm 승인 전에 생성된다. "GitHub Release 생성 = npm 대기실 등록" 이고 공개는 승인 후다.
- npm 에서 거절하면 GitHub 에는 해당 버전 태그가 남는다. 다음 fix/feat 커밋으로 새 버전을 내면 된다.

## 관리자가 해야 할 설정 (코드 밖)

순서대로 한다. 3.4 에 이 변경이 머지되기 전에 저장소 시크릿을 지우면 기존 워크플로우가 깨진다.

1. GitHub 환경 `release` 생성, 배포 브랜치 `3.4` 제한. (2026-12-03 완료, 승인자 jhee564·sonky740)
2. npmjs.com > `evui` > Settings > Trusted Publisher: GitHub Actions, `ex-em` / `EVUI`, Workflow `release.yml`, Environment `release`. Allowed actions 의 `npm publish`·`npm dist-tag` 는 체크하지 않는다.
3. 승인할 사람을 npm maintainer 로 추가한다. 각자 npm 계정에 2FA 를 켠다.
4. 이 변경을 3.4 에 머지한다.
5. `release` 환경 시크릿에 `RELEASE_TOKEN` 을 등록하고 저장소 시크릿 `RELEASE_TOKEN`·`NPM_TOKEN` 을 삭제한다. 시크릿 값은 다시 읽을 수 없으므로 원 발급자가 다시 넣거나 새로 발급한다. 사용처가 없는 `GH_ACTIONS_TOKEN` 도 정리한다.
6. `dry-run: true` 로 Release 를 실행해 stage 단계까지 통과하는지 확인한다.
7. npm 패키지 Publishing access 를 "Require two-factor authentication and disallow tokens" 로 바꾸고 기존 npm 토큰을 폐기한다.

GitHub 승인과 npm 승인이 모두 필요해 번거로우면 `release` 환경의 Required reviewers 만 제거해도 된다. 배포 브랜치 제한이 남아 있어 시크릿은 3.4 의 리뷰된 코드에서만 쓰인다.

## 검증

- 2026-12-02 판(환경 게이트·OIDC)은 actionlint 와 prettier 를 통과했다.
- 2026-12-03 판(staged publishing)은 Claude Code 자동 모드 안전 검사가 lint 실행을 막아 로컬 lint 를 하지 못했다. 머지 전 actionlint 확인이 필요하다.
- `npm stage` 명령과 옵션은 npm 11.21.3 도움말로 확인했다. GitHub 러너의 Node 24 최신판은 npm 11.21.3 을 포함한다.
- 실제 릴리스는 실행하지 않았다.

## 남은 위험

- 3번(`RELEASE_TOKEN` PAT): GitHub App 토큰(실행마다 발급)으로 교체하거나 `@semantic-release/git` 을 제거해 보호 브랜치 push 를 없애는 방안을 권장한다.
- 4번(self-hosted relay): GitHub 웹훅을 메시지 서버로 직접 보내고 HMAC 서명을 검증하는 방식으로 교체를 권장한다.
- npm 계정 2FA 강제 여부, Actions 기본 권한, 룰셋 bypass 목록은 권한 부족으로 확인하지 못했다.
