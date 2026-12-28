# Spec: FEAT-1 의존성 업데이트
Intent: ./intent.md. Status: accepted   <!-- draft | accepted -->

## Requirements
- **R-1** Dependabot은 알림만 켜고 security updates는 끈다. version updates는 쓰지 않는다(쓰면 `cooldown`을 맞춘다).
- **R-2** `dep-update` 스킬은 지금 버전 범위 안에서 lockfile만 갱신한다. `package.json`은 바뀌지 않는다.
- **R-3** 바뀐 버전 중 공개 `dep_min_age_days` 미만이 있으면(R-5의 예외 제외) PR을 올리지 않는다. 판정은 `scripts/lock-age.mjs`가 한다. 공개일을 확인할 수 없거나 레지스트리 밖에서 온 것도 거부한다.
- **R-4** 갱신 전후 취약점을 비교하고, 남은 critical·high를 "닿음 / 닿지 않음"과 이유, 30일을 채우는 날짜로 나눈다. 판단할 수 없으면 "닿음".
- **R-5** 닿는 critical·high를 고치는 버전이 30일 미만이면, lockfile만 바뀌는 경우 그 패키지만 예외로 PR에 넣고 차이를 확인해 적는다. 승인은 소유자의 머지다. `package.json`까지 바꿔야 하면 먼저 묻는다. 소유자가 닫은 PR의 예외는 다시 넣지 않는다. 설치된 버전 자체가 악성이면 설치하지 않고 바로 알린다.
- **R-6** `check_cmd`를 돌리고 PR을 하나만 유지한다. 결과 lockfile이 열린 PR을 교체하지 않아도 남은 critical·high가 달라졌으면 그 PR의 본문을 고친다. 못 돌린 것은 PR에 적는다. 대체된 Dependabot PR은 닫는다. 머지는 소유자.
- **R-7** `dep_update`가 `auto`면 예약이 하루 한 번 전체를 점검한다. 취약점을 고치는 갱신은 그날, 단순 갱신은 주간 요일에 올린다. 예약은 프로젝트마다 선택한다. 직접 요청하면 요일을 따지지 않는다.
- **R-8** 공개 저장소에는 남은 critical·high를 심각도별 개수로만 쓴다.
- **R-9** dev-workflow §15의 예외 (a)는 "실제로 닿는 critical·high"로 좁힌다.

## Out of scope
보안 체크리스트 항목 추가(별도 PR, 0.4.1), npm 외 패키지 매니저의 자동 공개일 검사, 프로젝트별 예약 등록과 Dependabot 설정 변경.

## Decisions
docs/decisions.md D-14.
