---
description: intent·spec·plan이 서로 맞는지, plan 범위와 실제 diff가 맞는지 대조한다 (구현 전과 PR 전에 실행)
argument-hint: "[ID 또는 intent 폴더] [base, 기본 origin/main]"
---

solo-dev-process의 문서 대조를 실행한다. 대상: $ARGUMENTS (비어 있으면 현재 브랜치 이름에서 ID를 찾는다).

읽기만 하고 아무것도 고치지 않는다. 아래를 확인해 표로 보고한다.

1. **승인 상태** — FEAT이고 `intent_mode`가 `per-change`면 intent가 `Status: accepted`인가. 아니면 **차단**.
2. **intent ↔ spec** — intent의 Proposed outcome과 Constraints가 spec Requirements에 모두 반영됐나. Open questions가 spec Decisions에서 답해졌나(남은 것은 목록으로).
3. **spec ↔ plan** — 모든 Requirement에 plan Acceptance의 given/when/then이 있나. plan에 dev-workflow §5의 7항목이 다 있나. 완성 코드가 들어가 있지 않나.
4. **plan ↔ diff** (브랜치에 커밋이 있으면) — `git diff --name-only <base>...HEAD`가 plan Scope 안에 있나. "건드리면 안 되는 파일"이 바뀌었나. plan에서 벗어난 부분이 plan에 반영됐나.
5. **기록** — backlog에 번호가 등록됐나.

보고 형식:

| 확인 | 결과 | 근거 |
|---|---|---|
| 승인 상태 | 통과/차단/해당 없음 | |

마지막 줄: `RESULT: PASS | BLOCK (<이유>) | WARN (<목록>)`
