# Plan: FEAT-1 의존성 업데이트
Spec: ./spec.md

## Scope
- **A (구현자):** 생성 `scripts/lock-age.mjs`, `test/lock-age.test.mjs`. 이 둘만.
- **B (메인, 문서):** `skills/dep-update/SKILL.md`(신규), `skills/{dev-workflow,arch-review}/SKILL.md`, `scaffold/{AGENTS.md.tmpl,REVIEW.md,docs/security.md}`, `README.md`, `docs/{decisions,roadmap}.md`, `.claude-plugin/plugin.json`(0.4.0).
- 건드리지 않음: `scripts/{lib,docs-only,session-context}.mjs`, `test/docs-only.test.mjs`, `hooks/`, `agents/`, `skills/security-checklist/`.

## Contracts (A)
`node scripts/lock-age.mjs <old-lock> <new-lock> [--min-days <n>] [--allow <name>@<version>]...`
- npm lockfile v2·v3(`packages`)만 받는다. `--min-days` 기본 30, 0 이상의 유한한 수.
- exit 0: 바뀐 버전이 없거나 전부 통과. exit 1: 그 밖의 모든 경우(미달, 확인 불가, 레지스트리 밖, 잘못된 인자·파일).
- 외부 접속은 `npm view <name> time --json` 자식 프로세스로만. cwd를 물려받아 프로젝트 `.npmrc`의 레지스트리를 따른다.

## Behavior (A)
- 비교 단위는 `이름@버전`. 새 lockfile에 있고 옛 lockfile에 없는 것이 "바뀐 버전"이다. 같은 것이 여러 경로에 있으면 한 번만.
- 이름은 항목의 `name`(별칭 설치)이 있으면 그것, 없으면 경로의 마지막 `node_modules/` 뒤. 루트(`""`), `link: true`, `node_modules/`가 없는 경로(워크스페이스)는 뺀다.
- 같은 `이름@버전`이라도 `resolved` 또는 `integrity`가 옛 것과 달라졌으면 바뀐 것으로 본다(한쪽에만 있는 경우 포함).
- `resolved`가 `https:`가 아니거나(git, file, http) URL 경로에 `/-/`가 없는 tarball이면 `레지스트리 아님`으로 거부. `resolved`가 없으면 `inBundle: true`일 때만 공개일을 조회하고, 아니면 `확인 불가`.
- 이름이 npm 이름 규칙(`^(@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$`, 대소문자 무시)에 맞지 않거나 `-`로 시작하면 조회하지 않고 `확인 불가`.
- `npm view` 출력은 객체 또는 객체 하나를 담은 배열(npm 12)이다. 실패, 해당 버전 없음, 날짜 파싱 실패, 미래 날짜는 `확인 불가`.
- 경과일은 밀리초 기준. `min-days` 이상이면 통과(경계 포함). 표시는 내림한 일수. 같은 이름은 한 번만 조회한다.
- `--allow`에 정확히 일치하면 나이 미달만 `예외`으로 통과시킨다. `확인 불가`와 `레지스트리 아님`은 풀지 못한다. 형식이 잘못되면 exit 1.
- stdout: `| 패키지 | 이전 | 새 버전 | 공개일 | 경과일 | 판정 |` 표, 이름순. 이전은 옛 lockfile의 같은 이름 버전들(쉼표), 없으면 `신규`. 판정은 `통과`, `30일 미만`(숫자는 min-days, 뒤에 ` (<YYYY-MM-DD>부터)`), `예외`, `확인 불가`, `레지스트리 아님`. 공개일은 UTC `YYYY-MM-DD`, 모르면 `-`. 셀의 `|`와 제어 문자는 안전하게 바꾼다.
- 마지막 줄: `바뀐 버전 n개, 거부 m개`. 바뀐 것이 없으면 표 없이 `바뀐 버전 없음`. 사용법·파일 오류는 stderr.

## Constraints
Node 표준 라이브러리만. 셸을 거치지 않는다(`execFile`). 코드·주석 영어, 출력 한국어. `scripts/docs-only.mjs`와 `test/docs-only.test.mjs`의 스타일을 따른다. 테스트는 네트워크를 쓰지 않는다(PATH 앞에 가짜 `npm` 실행 파일).

## Decisions
- `npm config get`이나 npm 버전만 믿지 않고 결과 lockfile을 검사한다. 구버전 npm은 `min-release-age`를 무시하면서도 설정값은 그대로 보여 준다(10.9.2에서 확인).
- 스크립트는 읽고 판정만 한다. 갱신·분류는 스킬이 한다.
- 문서(B)는 메인이 쓴다. 문장 자체가 설계라 넘기면 두 번 쓰게 된다. 리뷰는 A와 함께 독립 리뷰어가 한다.

## Escalation
설계와 실제 npm 동작이 맞지 않을 때, 범위 밖 파일이 필요할 때, 계약을 바꿔야 할 때.

## Acceptance (A, 테스트 이름에 ID)
- AC-1 31일 된 새 버전 → exit 0, `통과`. AC-2 5일 → exit 1, `30일 미만`과 30일이 되는 날짜. AC-3 정확히 30일을 조금 넘김 → 통과, 조금 모자람 → 거부
- AC-4 같은 lockfile → exit 0, `바뀐 버전 없음`, npm을 부르지 않음
- AC-5 `--allow a@1.0.1`은 그 버전만 통과. 다른 버전은 거부
- AC-6 npm 실패 / 버전 없음 / 깨진 JSON / 미래 날짜 → exit 1, `확인 불가`. `--allow`로도 거부
- AC-7 git·file·http·`/-/` 없는 tarball `resolved` → exit 1, `레지스트리 아님`
- AC-8 버전은 같고 `integrity`만 바뀜 → 바뀐 것으로 조회
- AC-9 스코프 패키지, 중첩 경로, 별칭(`name`), 링크·워크스페이스 제외, 중복 제거
- AC-10 배열과 객체 출력 모두 처리. AC-11 `--foo` 같은 이름은 npm을 부르지 않고 `확인 불가`
- AC-12 인자 부족, `--min-days abc`/`-1`, 모르는 옵션, 없는 파일, 깨진 JSON, v1 lockfile → exit 1
- AC-13 `--min-days 7`이면 10일 된 버전 통과
완료 조건: `node --test && claude plugin validate .` 통과. 문서(B)는 R-1~R-9가 모두 반영됐는지 대조.

---
# 리뷰 1 반영 (위와 충돌하면 이 절이 우선)

## 문서 (B, 메인)
- 열린 PR을 이어받지 않는다. 매번 기본 브랜치에서 새로 만들고, 결과가 다르면 이전 PR을 대체한다(지적 1·3·5). 이어받으면 남이 fork에서 연 `deps/` PR을 푸시 권한이 있는 세션에서 실행할 수 있다.
- 이 스킬의 PR은 lockfile만 바꾼다. 예외 적용과 예외 표 수정은 별도 FIX(지적 4·11).
- npm 11.17 이상을 요구한다. `--min-release-age-exclude`가 그 전에는 없다(지적 6·8).
- 설치된 버전이 악성이면 설치 전에 멈춘다(지적 7).

## lock-age.mjs (A, 구현자)
Scope: `scripts/lock-age.mjs`, `test/lock-age.test.mjs`만.

**원인(지적 2):** `/-/`가 있는 https URL이면 레지스트리로 보고 공개일은 같은 이름의 npm 패키지로 조회해서, 다른 곳의 tarball이 통과한다.

**동작**
- 공개일과 배포 정보를 `이름@버전`마다 한 번의 `npm view <name>@<version> time dist --json`으로 조회한다(실제 출력 형태를 먼저 확인한다. 한 번에 안 되면 두 번 조회해도 된다).
- `/-/` 규칙은 없앤다. `resolved`가 `https:`가 아니면 지금처럼 `레지스트리 아님`(조회하지 않음).
- `integrity`가 있으면 공백으로 나눈 **모든** 해시가 레지스트리 값과 같아야 한다: `dist.integrity`의 해시 중 하나와 같거나, `sha1-<base64>`면 `dist.shasum`(hex)과 같음. 레지스트리에 비교할 값이 없는 해시가 있으면 불일치로 본다.
- `integrity`가 없으면 `resolved`가 `dist.tarball`과 정확히 같아야 한다.
- 불일치 → 판정 `내용 불일치`, 거부. `--allow`로 풀지 못한다. `dist`를 얻지 못하면 `확인 불가`.
- `inBundle: true`이고 `resolved`·`integrity`가 모두 없으면 공개일만 본다(내용은 상위 패키지의 해시가 덮는다).
- 여러 항목이 같은 `이름@버전`이면 가장 나쁜 것: `레지스트리 아님` > `확인 불가` > `내용 불일치` > `30일 미만`.

**Acceptance (추가)**
- AC-14 다른 호스트의 `/-/` tarball + 다른 integrity, 이름·버전은 30일 지난 실제 패키지 → exit 1, `내용 불일치`
- AC-15 다른 호스트(미러)라도 integrity가 같으면 → `통과`
- AC-16 integrity 없음: `resolved`가 `dist.tarball`과 같으면 통과, 다르면 `내용 불일치`
- AC-17 sha1 integrity가 `dist.shasum`과 같으면 통과. `sha512-<틀림> sha1-<맞음>`은 거부
- AC-18 `--allow`가 있어도 `내용 불일치`는 거부
- AC-19 `dist`가 없는 응답 → `확인 불가`
- AC-7의 "`/-/` 없는 tarball"은 이제 integrity로 판정한다. 나머지 AC는 유지

---
# 소유자 결정 반영 (2026-12-28, 위와 충돌하면 이 절이 우선)
- 매일 전체 점검. 커밋·알림 조건은 없앤다. PR은 취약점을 고치면 그날, 단순 갱신은 주 1회. 매일 30일을 채우는 버전이 나와 PR이 날마다 교체되는 것을 막는다.
- 닿는 critical·high의 수정 버전은 묻지 않고 예외로 PR에 넣는다. 판정 문구 `예외(승인됨)`은 머지 전에는 맞지 않아 `예외`로 바꾼다.
- 예외로 들어온 버전은 다음 `npm update`가 되돌린다(npm 12.2.2 실험). 버전이 내려간 패키지를 갱신에서 빼면 유지되므로 별도 기록을 두지 않는다.
