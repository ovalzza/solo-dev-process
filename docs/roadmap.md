# 남은 작업과 나중에 검토할 것

이 저장소에는 backlog·milestones가 없다. 새로 시작할 때는 이 문서와 `docs/decisions.md`만 보면 된다. 여기서 끝난 항목은 지운다.

## 현재 상태 (2026-12-28)

- 0.4.3(FEAT-1 `dep-update` 스킬, 보안 체크리스트 2026-12-28판, 구조 점검 기준 D-15)까지 반영. 설계는 `intent/feat-1-dep-update/`와 `docs/decisions.md` D-14. 다음 FEAT 번호는 FEAT-2.
- 그 앞 작업은 FIX-1(PR #1): `scripts/docs-only.mjs`가 보호 경로 변경을 놓치던 문제를 고치고 테스트를 추가했다. 설계 결정은 PR 본문에 있다. 다음 FIX 번호는 FIX-2.
- 검증 명령: `node --test && claude plugin validate .`
- 이 저장소의 버그는 보안 관련이라도 보안 권고·비공개 포크 없이 일반 FIX PR로 처리한다(소유자 결정, 혼자 쓰는 플러그인이라서). 다른 프로젝트에는 `security-checklist`의 공개 범위 규칙을 그대로 쓴다.
- `gh`와 푸시는 `ovalzza` 계정으로 한다.

## FIX-1 마무리

- [ ] 이 플러그인을 쓰는 프로젝트(확인 당시 3곳, 모두 0.3.0)를 최신 버전으로 업데이트. 각 프로젝트 폴더에서 `claude plugin marketplace update ovalzza` 뒤 `claude plugin update solo-dev-process@ovalzza --scope project`
- [ ] 이 플러그인을 쓰는 프로젝트의 `docs/smells.md`에 open으로 남은 S-6(`docs-only.mjs` 항목)을 resolved로 변경. PR #1에서 고쳤다
- [ ] 이 저장소의 보안 권고 초안 GHSA-cg9r-5963-ccqr을 공개하지 않고 닫기
- [ ] 원격 브랜치 `fix-1/docs-only-paths` 삭제

## FEAT-1 마무리 (열린 PR을 모두 머지한 뒤)

- [ ] `v0.4.3` 태그를 만든다(README의 예약 프롬프트가 태그를 가리킨다)
- [ ] 플러그인을 쓰는 프로젝트마다: Dependabot security updates 끄기(알림은 유지), `AGENTS.md`에 `dep_update` 추가, `docs/security.md`에 "의존성 예외" 표 추가, `REVIEW.md`의 새 패스 3과 "건너뛰기"(의존성 PR 리뷰 범위, 파일 삭제 PR) 옮기기, `docs/smells.md`에 재발견을 세는 규칙 옮기기
- [x] 예약 작업을 클라우드에서 시험. 갱신, Dependabot 알림 읽기, PR, 리뷰까지 동작 확인(2026-12-29)
- [ ] 남은 프로젝트에 예약 작업 등록
- [ ] `dep-update` §4-3 다듬기: 새 취약점이 하나라도 생기면 그 패키지를 빼는데, 빼지 않을 때 전체 취약점이 더 적은 경우가 실제로 있었다(상위 패키지의 갱신까지 함께 막힘). 심각도별로 비교해 더 나은 쪽을 고르는 규칙을 검토
- [ ] EAS Build의 npm 버전과 `npm ci` 동작 확인

## 후속 FIX 후보

FIX-1 리뷰에서 나왔고 범위 밖으로 남긴 것. 급하지 않다. 위에서부터 권하는 순서다.

| 위치 | 문제 | 고칠 방향 |
|---|---|---|
| `scripts/lib.mjs` `loadConfig` | 설정을 PR 브랜치의 작업 트리에서만 읽는다. 오래된 브랜치는 base에 나중에 추가된 `protectedPaths`를 모른 채 통과한다(재현함) | base 쪽 설정의 `protectedPaths`도 합쳐서 판정 |
| `scripts/lib.mjs` `globToRegExp` | `public`, `public/`, `/public/**`, `./public/**`는 아무것도 보호하지 않는데 경고가 없다(재현함) | 정규화하거나 설정 오류로 거부 |
| `skills/finish-branch/SKILL.md` B | `docs-only.mjs`는 로컬 HEAD를 판정하는데 머지는 PR head로 한다. 둘이 같은지 확인하지 않는다(문서만 읽고 확인) | 머지 전에 `gh pr view <n> --json headRefOid`와 로컬 HEAD를 대조 |
| `scripts/docs-only.mjs` | 보호 파일이 심볼릭 링크(`AGENTS.md → docs/x.md`)면 대상 파일만 바꾼 PR이 통과한다(재현함) | 링크 대상도 보호 경로로 취급. 그 전에는 대상 경로를 `protectedPaths`에 추가 |
| `scripts/docs-only.mjs` | 이름 앞뒤에 공백이 붙은 파일(`docs/security.md `)이 0.3.0과 달리 통과한다. macOS·Linux에서는 다른 파일이라 위험이 낮다(재현함) | 앞뒤 공백을 뗀 경로도 보호 경로와 비교 |
| `scripts/docs-only.mjs` | 경로를 그대로 출력해서 이름에 든 줄바꿈이 가짜 출력 줄을 만들 수 있다. 종료 코드는 맞다 | 출력할 때만 제어 문자를 이스케이프 |
- `docs-only.mjs`가 파일 삭제가 들어 있는 diff를 거부하게 한다. 지금은 안 쓰는 파일을 지우는 PR의 자동 머지 예외가 에이전트 판단에 달려 있다(PR #5 리뷰).

## 검토 후보

채택하지 않았지만 후보로 남긴 것. 채택하면 `docs/decisions.md`에 결정으로 옮긴다.

- Stop 훅으로 `check_cmd` 통과 전 턴 종료 막기(무거운 E2E 제외)
- PreToolUse 훅으로 보호 경로 차단(생성 파일·네이티브 폴더 직접 편집, `main`·릴리스 브랜치 푸시), FIX 브랜치에서 기존 테스트 수정 차단
- GitHub Actions CI로 PR마다 `check_cmd`
- 프로세스 eval: 지난 FEAT·FIX 5~10개로 과제 세트를 만들어 스킬·지침을 바꿀 때마다 다시 돌리기
- pre-commit·PreToolUse 훅으로 커밋 전 비밀값 스캔(gitleaks 등)
- CI에서 PR마다 `sec_scan_cmd`
- worktree 시작 시 테스트 기준선 확인
- 스킬 자동 트리거 테스트(대화만으로 dev-workflow 등이 불리는지)
- 서브에이전트가 지정 모델(sonnet/opus)로 실제 실행되는지 확인
- 체크리스트 다음 갱신 때: OWASP LLM Top 10 2026·Agentic Top 10 2026·ASVS 5.0·MASVS 2.1의 항목을 하나씩 대조. RAG를 쓰는 프로젝트가 생기면 데이터 오염·벡터 항목을, 사용자에게 사실을 답하는 LLM 기능이 생기면 오정보 항목을 추가
