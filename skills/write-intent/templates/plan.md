# Plan: <ID> <제목>
Spec: ./spec.md

## Scope
만들거나 고칠 파일 경로. **건드리면 안 되는 파일·모듈.**
이 영역의 열린 냄새(docs/smells.md)와, 선행 REF로 분리할지 여부.

## Contracts
공개 함수·클래스 시그니처, 타입, DB 스키마, 에러 타입을 정확한 형태로.

## Behavior
입력 → 출력 규칙, 엣지 케이스, 에러 처리 방침, 상태 전이.
FIX: 확정한 원인과 수정 위치. REF: 동작 유지 범위와 기준 테스트 세트.

## Constraints
쓸 라이브러리, 의존성 추가 허용 여부, 따라 할 기존 파일.

## Decisions
고른 방식과 버린 대안을 한 줄씩. 구현자가 임의로 "개선"하지 않게.

## Escalation
구현자가 멈추고 보고할 경우. 기본: 설계와 코드가 맞지 않을 때, 범위 밖 파일을 고쳐야 할 때, 계약을 바꿔야 할 때.

## Order of work
## Risks
## Acceptance
given/when/then과 기대값, 실행할 명령(check_cmd, e2e_cmd), 실기기 확인, 완료 조건. FIX는 재현 테스트 포함.
