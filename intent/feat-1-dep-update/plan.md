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
- `--allow`에 정확히 일치하면 나이 미달만 `예외(승인됨)`으로 통과시킨다. `확인 불가`와 `레지스트리 아님`은 풀지 못한다. 형식이 잘못되면 exit 1.
- stdout: `| 패키지 | 이전 | 새 버전 | 공개일 | 경과일 | 판정 |` 표, 이름순. 이전은 옛 lockfile의 같은 이름 버전들(쉼표), 없으면 `신규`. 판정은 `통과`, `30일 미만`(숫자는 min-days, 뒤에 ` (<YYYY-MM-DD>부터)`), `예외(승인됨)`, `확인 불가`, `레지스트리 아님`. 공개일은 UTC `YYYY-MM-DD`, 모르면 `-`. 셀의 `|`와 제어 문자는 안전하게 바꾼다.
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
