---
name: write-intent
description: 새 기능·화면·동작·데이터 모델 변경을 시작할 때 intent.md, spec.md, plan.md를 쓰거나 고친다. solo-dev-process 저장소에서 FEAT을 시작하거나 intent를 승인·거절·완료 처리할 때 쓴다.
---

# intent → spec → plan 쓰기

변경 하나마다 **무엇을, 왜, 어떤 제약 아래** 원하는지 먼저 적고, 설계(spec)와 코드 수준 설계(plan)를 붙인다. 상시 규칙이 아니라 변경 하나에만 해당하는 내용을 둔다.

## 언제 쓰나

| 쓴다 | 건너뛴다 |
|---|---|
| 새 기능, 화면·동작 변경, 데이터 모델·불변식 변경, 미결 제품 질문을 결정하는 변경 | 오타, REF, 의존성 업데이트, 테스트·빌드 수정 |

애매하면 쓴다. 짧아도 된다. `intent_mode`가 `project`면 개별 폴더 대신 프로젝트 `intent/intent.md`(문제·범위)와 `intent/spec.md`(R·AC)를 고치고, plan은 PR 본문 또는 `intent/plans/<id>.md`에 둔다. `off`면 이 스킬을 쓰지 않는다.

## 폴더 (`per-change`)

```
intent/<id>-<slug>/   예: feat-4-csv-import (브랜치 이름의 / 를 - 로)
  intent.md   원하는 것 (요청자 말로)
  spec.md     요구사항과 제품 수준 설계 (Claude가 intent에서)
  plan.md     코드 수준 설계 (plan mode에서, 구현자에게 넘김)
```

파일 제목에는 번호를 대문자로 적는다(`# Intent: FEAT-4 CSV 가져오기`).

## 흐름

1. **intent 초안** — 요청자 말로 문제를 적고, Claude가 정리한다. 요청자가 말하지 않았는데 추측해 넣은 것은 표시하고 요청자가 고친다. 구현 방법(컴포넌트·함수·저장 방식 이름)은 쓰지 않는다.
2. **승인** — 소유자가 `Status: accepted`로 바꾼다. 거절이면 `rejected` + 이유 한 줄. accepted 전에는 FEAT 코드를 쓰지 않는다.
3. **spec** — 승인된 intent와 제품 문서를 읽고 Claude가 쓴다. 소유자는 검토만. intent와 spec을 같이 커밋한다.
4. **plan** — spec 승인 뒤 plan mode에서. 같은 plan으로 구현을 두 번 돌려도 밖에서 보이는 결과가 같아야 한다(dev-workflow §5). 구현 중 벗어나면 같은 커밋에서 고친다.
5. **완료** — `Status: done`, milestones에 기록. 끝난 plan은 새 템플릿에 맞춰 다시 쓰지 않는다(기록이다).

intent가 기존 제품 문서와 충돌하면 어느 쪽도 조용히 고치지 않고 Open questions에 남긴다.

템플릿: `${CLAUDE_PLUGIN_ROOT}/skills/write-intent/templates/` 의 `intent.md`, `spec.md`, `plan.md`.
