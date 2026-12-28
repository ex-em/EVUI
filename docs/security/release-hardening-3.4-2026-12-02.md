# 3.4 릴리스 파이프라인 보안 강화

점검일: 2026-12-02, 갱신: 2026-12-03. 기준: 1871a494 (3.26.0). 대상은 `.github/workflows/` 와 `.releaserc.json`, package.json 의 `repository` 필드이며 컴포넌트 구현·공개 API 는 변경하지 않았다. 3.26.2 가 새 흐름으로 npm 에 공개됐다.

## 발견한 위험

| #   | 위험                                                                             | 근거                                                                                                                                                   |
| --- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | 릴리스 시크릿(`NPM_TOKEN`, `RELEASE_TOKEN`)이 저장소 레벨이고 환경 게이트가 없다 | 쓰기 권한자 32명 중 누구나 임의 브랜치에 워크플로우를 올려 `workflow_dispatch` 로 두 시크릿을 꺼낼 수 있다. 저장소 환경은 `github-pages` 하나뿐이었다. |
| 2   | npm 배포가 장기 `NPM_TOKEN` 기반이며 provenance 가 없다                          | 레지스트리의 3.24.1·3.25.0·3.26.0 모두 `dist.attestations` 없음, 게시자는 공용 계정. `id-token: write` 는 부여돼 있으나 사용되지 않았다.               |
| 3   | `RELEASE_TOKEN` 은 브랜치 보호를 우회하는 개인 PAT                               | c25f0787 에서 도입. 2026-12-03 에 fine-grained 토큰으로 재발급해 `release` 환경 시크릿으로 옮겼다. PAT 의존 자체는 남는다.                             |
| 4   | 공개 저장소에서 `issue_comment` 로 self-hosted 러너 실행                         | `mm-message.yml`. 2026-12-03 에 워크플로우를 삭제했다.                                                                                                 |
| 5   | 배포 번들의 `EVUI.version` 이 한 버전 뒤처진다                                   | `src/main.js` 가 package.json 의 version 을 번들에 넣는데, 빌드가 버전 갱신 전에 실행됐다. npm 의 3.26.0 번들에는 `"3.25.0"` 이 들어 있다.             |

## 변경 내용

### 배포 흐름

1. Release 워크플로우를 실행한다. 잡은 `release` 환경에서 돌고, 이 환경은 `3.4` 브랜치에서만 쓸 수 있다.
2. npm CLI 가 11.15.0 이상인지 확인한다. 미달이면 태그를 만들기 전에 멈춘다.
3. semantic-release 가 버전을 정하고 package.json·CHANGELOG·태그·GitHub Release 를 만든다. npm 업로드는 하지 않는다(`npmPublish: false`).
4. 올라간 버전으로 라이브러리를 빌드한다.
5. `npm stage publish --provenance` 로 npm 대기실에 올린다. 인증은 Trusted Publishing(OIDC) 단기 토큰이다.
6. npm maintainer 가 npmjs.com 의 Staged Packages 탭에서 2FA 로 승인하면 공개된다.

### 세부

- `release` 잡에 `environment: release` 를 지정했다. 시크릿은 이 환경에만 두고 배포 브랜치 정책을 `3.4` 로 제한한다. 사람 승인은 npm 에서 하므로 GitHub 필수 승인자는 두지 않았다.
- `NPM_TOKEN`·`NODE_AUTH_TOKEN` 과 setup-node 의 `registry-url` 을 제거했다. 장기 npm 토큰을 쓰지 않는다.
- npm 공식 권고에 따라 Trusted Publisher 에는 `npm stage publish` 만 허용하고 `npm publish` 는 허용하지 않는다. 워크플로우가 탈취돼도 사람 승인 없이는 공개되지 않는다.
- 빌드를 semantic-release 뒤로 옮겨 5번 위험을 해소했다.
- stage 단계는 HEAD 에 현재 버전 태그가 있을 때만 실행한다. stage 가 실패하면 워크플로우를 다시 실행하면 된다. 새 커밋이 없으면 semantic-release 는 아무것도 만들지 않고, HEAD 의 릴리스 커밋에 태그가 있으므로 stage 만 다시 시도한다. 이미 공개된 버전이면 건너뛴다.

### 운영상 유의점

- provenance 검증을 위해 package.json 의 `repository.url` 이 실제 저장소와 일치해야 한다. 이 필드가 없어 3.26.1 의 `npm stage publish` 가 E422 로 거절됐다. 3.26.1 은 GitHub Release 로만 존재하고 npm 에는 없다. 필드를 추가한 3.26.2 부터 npm 에 올라간다.
- GitHub Release 와 태그는 npm 승인 전에 생성된다. "GitHub Release 생성 = npm 대기실 등록" 이고 공개는 승인 후다.
- npm 에서 거절하면 GitHub 에는 해당 버전 태그가 남는다. 다음 fix/feat 커밋으로 새 버전을 내면 된다.

## 코드 밖 설정 (2026-12-03 완료)

- GitHub 환경 `release`: 배포 브랜치 `3.4` 만 허용. 환경 시크릿은 `RELEASE_TOKEN` 하나다.
- `RELEASE_TOKEN`: 저장소 소유 계정의 fine-grained 토큰으로 재발급했다. 대상은 EVUI 저장소 하나, 권한은 Contents·Issues·Pull requests 쓰기다. 만료일이 있으므로 만료 전에 재발급해 환경 시크릿을 갱신한다. 이전 토큰은 도입자가 퇴사해 폐기했다.
- 저장소 시크릿 `RELEASE_TOKEN`·`NPM_TOKEN`·`GH_ACTIONS_TOKEN` 삭제. npm 공용 계정의 evui 배포 토큰 폐기.
- npm Trusted Publisher: GitHub Actions, `ex-em` / `EVUI`, Workflow `release.yml`, Environment `release`. 허용 동작은 `npm stage publish` 뿐이다. 상태 Valid.
- npm Publishing access: "Require two-factor authentication and disallow bypass 2fa tokens".
- npm 승인은 2FA 를 켠 maintainer 가 한다.

## 검증

- 3.26.2 릴리스가 새 흐름으로 끝까지 통과했다. 게시자는 GitHub Actions(Trusted Publisher), 승인자는 maintainer 계정으로 기록됐고 provenance 증명이 붙었다. 번들의 `EVUI.version` 은 `"3.26.2"` 다.
- 시크릿 이동 후 dry-run 이 통과했다. 새 토큰의 보호 브랜치 push 는 다음 실제 릴리스에서 최종 확인된다.
- 과정에서 드러난 결함 두 건을 고쳤다. dry-run 이 이미 공개된 버전으로 `npm stage publish --dry-run` 을 호출해 실패했고(#2368), package.json 에 `repository` 가 없어 provenance 검증이 거절됐다(#2369).
- staged publishing 판의 `release.yml` 은 작성 환경 제약으로 actionlint 를 돌리지 못했다. 실제 실행으로 대신 확인했다.

## 남은 위험

- `RELEASE_TOKEN` 은 여전히 보호 브랜치에 직접 push 하는 PAT 다. GitHub App 토큰(실행마다 발급)으로 교체하거나 `@semantic-release/git` 을 제거해 보호 브랜치 push 를 없애는 방안을 권장한다.
- `mm-message.yml` 삭제 후에도 저장소에 self-hosted 러너가 등록돼 있으면 공개 저장소의 다른 워크플로우가 그 러너를 지정할 수 있다. 러너 등록 해제와 시크릿 `INTERNAL_MESSAGE_SERVER_GITHUB_WEBHOOK_URL` 삭제는 관리자가 해야 한다. 알림이 다시 필요하면 GitHub 웹훅을 메시지 서버로 직접 보내고 HMAC 서명을 검증하는 방식을 권장한다.
- Actions 기본 권한과 룰셋 bypass 목록은 권한 부족으로 확인하지 못했다.
