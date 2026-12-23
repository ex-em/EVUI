# 3.4 의존성 audit 실패 조치 (2026-12-23)

점검일: 2026-12-23. 기준: 3b44213e (3.28.0). 컴포넌트 구현·공개 API·운영 의존성은 변경하지 않았다.

## 증상

`Test and dependency security` 의 `npm run audit` 단계가 실패했다. 2026-12-22 에 공개된 권고 7건이 새로 잡혔고, 잠금 파일은 바뀌지 않았다.

| 권고                                                                     | 패키지                  | 등급 | 영향 범위       | 걸린 경로           |
| ------------------------------------------------------------------------ | ----------------------- | ---- | --------------- | ------------------- |
| [GHSA-42h4-gpjh-8xhf](https://github.com/advisories/GHSA-42h4-gpjh-8xhf) | domutils                | 높음 | >=1.3.0 <=4.0.2 | 개발 의존성 (3.2.2) |
| [GHSA-67qx-9g9r-35qr](https://github.com/advisories/GHSA-67qx-9g9r-35qr) | domutils                | 높음 | >=2.8.0 <=4.0.2 | 개발 의존성 (3.2.2) |
| [GHSA-qx47-vpjg-465w](https://github.com/advisories/GHSA-qx47-vpjg-465w) | domutils                | 보통 | >=3.1.0 <=4.0.2 | 개발 의존성 (3.2.2) |
| [GHSA-f3vc-4w2g-4762](https://github.com/advisories/GHSA-f3vc-4w2g-4762) | domutils                | 보통 | >=1.1.0 <=4.0.2 | 개발 의존성 (3.2.2) |
| [GHSA-5pwf-qwq7-cwxj](https://github.com/advisories/GHSA-5pwf-qwq7-cwxj) | domutils                | 보통 | >=1.0.0 <=4.0.2 | 개발 의존성 (3.2.2) |
| [GHSA-pvqx-4ghw-x6gp](https://github.com/advisories/GHSA-pvqx-4ghw-x6gp) | domutils                | 보통 | >=1.5.0 <=4.0.2 | 개발 의존성 (3.2.2) |
| [GHSA-67xj-gfww-g738](https://github.com/advisories/GHSA-67xj-gfww-g738) | postcss-selector-parser | 보통 | 7.x 는 <7.1.8   | npm 번들 (7.1.6)    |

모두 깊게 중첩되거나 큰 입력에서 CPU·스택을 소모시키는 서비스 거부(DoS) 계열이다. 운영 의존성(`npm audit --omit=dev --audit-level=low`)은 조치 전후 모두 **0건**이다.

## 조치

### domutils (개발 의존성)

경로는 `stylelint` 설정이 쓰는 `postcss-html` 2.0.1 → `htmlparser2` 9.1.0 → `domutils` 3.2.2 다. 수정 버전은 domutils 4.1.0 이상이다. htmlparser2 11.0.0 이상은 domutils ^4 를 받으므로 htmlparser2 12 로 올리면 수정판을 쓸 수 있지만, postcss-html 최신 2.0.1 이 htmlparser2 ^9.1.0 을 요구해 올릴 수 없다(`npm audit` 도 fixAvailable 없음). 메이저가 다른 htmlparser2·domutils 를 overrides 로 강제하면 postcss-html 과의 호환이 보장되지 않아, `.github/scripts/audit-dependencies.cjs` 에 개발 의존성 예외 목록(`knownDevOnlyAdvisories`)을 새로 두고 6건을 추가했다.

- 기존 번들 예외와 같은 조건이다. 권고 ID, 패키지 이름, 경로(`node_modules/domutils`), 등급이 모두 일치할 때만 통과한다.
- 중첩 사본(`node_modules/*/node_modules/domutils`), npm 번들 경로, 등급 상향은 실패한다.
- `package-lock.json` 의 의존 경로가 `루트(devDependencies) → postcss-html → htmlparser2 → domutils` 하나일 때만 통과한다. 다른 패키지가 domutils·htmlparser2·postcss-html 를 새로 의존하면(취약 함수를 부를 수 있는 새 사용처) 설치 경로가 같아도 실패한다. lock 을 읽지 못해도 실패한다.
- 이 목록에는 domutils 만 들어갈 수 있도록 테스트로 고정했다. 다른 패키지를 넣으려면 테스트와 이 문서 형식의 검토를 함께 거친다.

### postcss-selector-parser (npm 번들)

번들 npm 은 `@semantic-release/npm` 이 개발 의존성으로 가져오는 npm 11.21.2 다. npm 최신 11.21.3·12.2.3 도 postcss-selector-parser 7.1.6 을 번들한다. 번들 내부 패키지는 overrides 로 교체할 수 없어, 기존 원칙대로 번들 예외에 추가했다. 최상위 `node_modules/postcss-selector-parser` 는 7.2.1 로 영향 범위 밖이다.

## 노출 평가

- **domutils**: postcss-html 은 htmlparser2 의 스트리밍 `Parser`/`Tokenizer` 만 쓴다(`lib/html/extract-styles.js`, `lib/html/jsx-like-tokenizer.js`). 권고가 지적한 `removeSubsets()`, `find()`/`findAll()`, 텍스트 추출, `findOne()`/`existsOne()`/`getElementById()`, 위치 비교, `getFeed()` 는 호출하지 않는다. domutils 는 htmlparser2 의 re-export 로 로드만 된다. 입력도 저장소의 `.vue` 파일을 개발자가 lint 할 때뿐이다.
- **postcss-selector-parser**: 번들 npm 안에서는 `@npmcli/query` 가 쓰고, 이는 `npm query`·`npm sbom` 명령에서만 쓰인다. 이 저장소의 CI·릴리스는 두 명령을 실행하지 않는다. 릴리스에서 번들 npm 은 `npm version` 에만 쓰인다(`.releaserc.json` 의 `npmPublish: false`). 배포는 `release.yml` 의 `npm stage publish` 가 번들이 아닌 러너의 npm 으로 실행한다.

배포 라이브러리의 runtime dependency 와 빌드 결과물에는 두 패키지 모두 포함되지 않는다.

### 배포물 포함 여부 확인

말로만 판단하지 않고 아래와 같이 직접 확인했다(3b44213e 기준).

- **빌드 결과물**: `vite build --config vite.config.lib.js` 로 만든 `index.js`·`index.umd.cjs`·`style.css` 에 `domutils`·`htmlparser2`·`postcss-selector-parser` 는 이름·코드 모두 0건이다. (`vue` 만 external 이고 나머지 런타임 의존성은 번들되므로, 런타임 의존성 권고는 배포 번들에 영향이 있다고 보고 따로 판단한다.)
- **소비자 설치**: 소비자가 `npm install evui` 로 받을 때 함께 설치되는 것은 `dependencies`(`bignumber.js`, `dayjs`, `korean-regexp`, `lodash-es`, `vue`, `vue3-observe-visibility`)뿐이다. `npm ls domutils postcss-selector-parser --omit=dev --all` 결과는 비어 있다.
- **배포 파일**: `package.json` 의 `files` 는 `dist` 하나다.

따라서 두 패키지는 EVUI 를 쓰는 제품의 빌드·설치 결과에 포함되지 않는다. 쓰이는 곳은 EVUI 저장소의 개발 도구(stylelint)와 릴리스 도구(번들 npm) 안뿐이다.

## 해제 조건

- domutils: postcss-html 이 htmlparser2 >=11(domutils >=4.1.0)을 받는 버전을 내면 잠금 파일을 올리고 `knownDevOnlyAdvisories` 항목을 삭제한다.
- postcss-selector-parser: npm 이 7.1.8 이상을 번들하면 잠금 파일을 올리고 해당 번들 예외를 삭제한다.

## 검증

- 보안 gate 테스트 17개 통과(신규 5개: postcss-selector-parser 는 번들 경로에서만 허용, domutils 는 최상위 개발 경로·지정 등급에서만 허용, lock 의 domutils 의존 경로가 바뀌거나 lock 이 없으면 실패, 커밋된 lock 의 의존 경로 고정, 개발 의존성 예외는 domutils 로 한정).
- `npm run audit` 통과, `npm audit --omit=dev --audit-level=low` 0건.
- 라이브러리 빌드 결과물에 두 패키지 0건, 운영 의존성 트리(`npm ls --omit=dev`)에 두 패키지 없음.
