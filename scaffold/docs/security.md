# 보안

<!-- last-security-review: <main의 sha> YYYY-MM-DD checklist:YYYY-MM-DD -->
<!-- arch-review 스킬이 정기 보안 점검 뒤 갱신한다. checklist는 점검에 쓴 solo-dev-process security-checklist의 checklist-reviewed 날짜. -->
<!-- 이 파일은 보호 경로다: 바꾸는 PR은 자동 머지되지 않고 소유자가 머지한다. -->

공통 기준은 solo-dev-process의 `security-checklist` 스킬에 있다. 여기에는 이 프로젝트에 해당하는 범위와 고유 사항만 둔다.

## 해당 영역

체크리스트 영역 중 이 프로젝트에 해당하는 것: <예: SEC, CRY, AUTH, AZ, API, INJ, DATA, ERR, LOG, SUP, MOB / 해당 없음: LLM>

## 신뢰 경계와 비밀값

| 무엇 | 어디에 | 누가 볼 수 있나 |
|---|---|---|
| <예: 결제 비밀 키> | <예: 서버 환경 변수 STRIPE_SECRET_KEY> | 서버만 |
| <예: 공개 API 키> | <예: EXPO_PUBLIC_API_KEY> | 누구나(번들에 포함) |

- 인증 방식: <예: Supabase Auth 이메일+비밀번호, 세션은 secure-store>
- 권한 모델: <예: RLS로 user_id 일치만 허용>
- 다루는 민감 데이터: <예: 이메일, 결제 내역. 카드 번호는 저장하지 않음>
- 앱 밖에 나오는 것(모바일, MOB-6): <예: 잠금 화면 위젯에 제목만, 알림 미리보기에 본문 없음, 사진은 iCloud 백업에서 제외>

## 민감 영역

정기 점검에서 바뀌지 않았어도 매번 전체를 보는 곳.

- <예: `src/auth/`, `src/payments/`, `supabase/migrations/`, 서버 API 라우트>

## 프로젝트 고유 항목

공통 체크리스트에 없는, 이 프로젝트에서 지킬 것. ID는 `P-n`.

- **P-1** <예: 관리자 기능은 서버의 ADMIN_EMAILS 목록으로만 판단한다>

## 받아들인 위험

소유자가 고치지 않기로 한 지적. 기한이 지나면 다음 점검에서 다시 판정한다.

| 항목 | 내용 | 이유 | 결정 | 기한 |
|---|---|---|---|---|

## 의존성 예외

공개 `dep_min_age_days` 미만인데 승인받아 `package.json`에 고정한 버전(lockfile만 바뀌는 예외는 적지 않는다. PR에 기록된다). `dep-update` 스킬이 이 표를 보고 버전을 지킨다. 예외를 넣는 FIX PR에서 줄을 더하고, 30일을 채우면 버전 고정을 풀면서 지운다.

| 패키지@버전 | 공개일 | 30일이 되는 날 | 이유와 승인 |
|---|---|---|---|

## 공개 범위

<!-- 저장소가 공개라면: 고치기 전의 취약점 세부(위치, 재현 방법)는 backlog·PR·milestones·이슈에 쓰지 않는다. 세부는 소유자에게 세션에서 보고하거나 GitHub private security advisory에 둔다. 고친 뒤에는 PR에 요약을 남겨도 된다. -->
저장소 공개 여부: <공개 / 비공개>
