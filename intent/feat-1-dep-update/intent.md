# Intent: FEAT-1 의존성 업데이트
Author: Junseok Oh. Status: accepted   <!-- draft | accepted | rejected | done -->

## Problem
Dependabot 보안 업데이트는 공개된 지 며칠 안 된 버전으로 PR을 연다. `cooldown`은 보안 업데이트에 적용되지 않아 30일 규칙(`dep_min_age_days`)을 지킬 방법이 없다. 프레임워크가 버전을 맞춰 주는 패키지를 단독으로 메이저 업그레이드하는 PR도 열린다. 소유자가 하나씩 걸러야 한다.

## Proposed outcome
Claude가 30일 규칙을 지키며 의존성을 올리고, 무엇이 왜 남았는지 적은 PR 하나를 연다. 소유자는 그 PR을 머지하기만 한다. 직접 요청할 수도 있고, 컴퓨터가 꺼져 있어도 자동으로 돌게 할 수도 있다.

## Affected users and systems
이 플러그인을 쓰는 저장소, GitHub(Dependabot 설정, PR), npm 레지스트리, Claude 클라우드 예약 작업.

## Constraints
- 30일 미만 버전은 실제로 닿는 critical·high를 고칠 때만 PR에 넣는다. 머지는 소유자가 하고, 머지가 승인이다.
- 범위 밖(메이저·SDK) 업그레이드는 하지 않는다.
- 자동 실행은 하루 한 번, 코드가 바뀌지 않았어도 점검한다.

## Open questions
- 클라우드 세션에서 Dependabot 알림을 읽을 수 있는지: 미확인. 못 읽으면 "확인 못 함"으로 적는다.
- EAS Build의 `npm ci`: 로컬 npm 12.2.2는 lockfile의 30일 미만 버전을 거부하지 않는다. EAS에서는 미확인.
