# solo-dev-process

**사람 한 명(소유자이자 유일한 승인자)과 여러 에이전트**로 운영하는 소~중형 프로젝트의 개발 프로세스를 담은 Claude Code 플러그인.

한 줄 요약: 변경마다 번호(FEAT/FIX/REF)를 받고 intent → spec → plan으로 결정을 끝낸 뒤, Opus가 설계하고 Sonnet이 구현하고 맥락 없는 Opus가 리뷰한다. 머지는 소유자가 하고, 인계와 아키텍처 점검은 훅과 스킬이 챙긴다.

## 이런 문제를 푼다

- **세션이 끊기면 맥락이 사라진다** → 저장소의 인계 절("현재 상태와 다음 작업")을 갱신하고, 새 세션이 시작될 때 훅이 자동으로 넣어 준다.
- **구현 에이전트가 설계 결정을 멋대로 내린다** → 설계를 "decision-complete"하게 넘기고, 설계에 없는 결정은 멈추고 보고하게 한다.
- **자기 코드를 자기가 리뷰한다** → 구현 맥락이 없는 별도 리뷰어가 3패스로 본다.
- **구조가 조금씩 무너진다** → 의존 방향을 lint로 막고, PR 수 기준으로 아키텍처를 점검해 리팩터링(REF)을 자동으로 올린다.
- **보안 구멍이 기능 사이에 쌓인다** → PR마다, 그리고 정기 점검마다 코드 로직을 날짜가 붙은 보안 체크리스트와 대조하고, 체크리스트 자체도 주기적으로 최신 기준에 맞춘다.
- **소유자가 모든 단계를 승인하느라 병목이 된다** → 사람에게 묻는 범위를 되돌리기 어려운 결정과 경계 변경으로 좁힌다.

## 프로세스 한눈에

```text
번호 받기 ─ docs/backlog.md 에 FEAT-n / FIX-n / REF-n 등록
   │
intent ──── 무엇을, 왜 (소유자가 accepted 로 승인해야 FEAT 구현 시작)
   │
spec → plan  요구사항·수용 기준 → 결정이 남지 않은 코드 수준 설계 (Opus, plan mode)
   │         필요하면 explorer 가 코드를 조사해 요약
   │
check-intent  intent·spec·plan 이 서로 맞는지 대조
   │
구현 ─────── implementer (Sonnet): 테스트 먼저, 실패 확인 → 구현
   │
검증 ─────── 메인 세션이 check_cmd 를 직접 다시 실행
   │
PR ───────── check-intent 로 plan 범위와 diff 대조
   │
리뷰 루프 ── reviewer (Opus, 맥락 없음) → 고침 → 새 reviewer, 최대 3라운드
   │
머지 ─────── 소유자 (squash) → finish-branch 로 정리 → handoff 로 인계 절 갱신
   │
PR 8개마다 ─ arch-review: 구조 점검 → "지금 REF" 자동 착수 (문서만 바뀌면 자동 머지)
             + 보안 점검: 로직·의존성 → critical·high는 즉시 보고, 보안 FIX 착수
```

### 작업 종류

| 종류 | 언제 | 설계에서 특히 |
|---|---|---|
| **FEAT** | 새 기능, 사용자가 보는 동작 변경, 데이터 모델·공개 인터페이스 변경 | intent 승인 필수, 설계 7항목 전부 |
| **FIX** | 의도는 그대로인데 구현이 틀림 | 원인과 수정 위치는 설계자가 확정, 재현 테스트가 수용 기준 |
| **REF** | 동작·공개 인터페이스를 바꾸지 않는 정리(구조·설정·문서) | 동작 유지와 기준 테스트 세트 명시 |

번호는 종류별로 1부터, 다시 쓰지 않는다. 브랜치는 `feat-4/csv-import`, PR 제목은 `FEAT-4: CSV 가져오기`.

### 역할

| 역할 | 누가 | 하는 일 |
|---|---|---|
| 소유자 | 사람 | intent 승인, 되돌리기 어려운 결정, 경계 변경, 머지 |
| 메인 세션 | Opus | 설계·분배, 에스컬레이션 판단, 검증 재실행, 기록 |
| `implementer` | Sonnet 서브에이전트 | plan대로 구현. 결정하지 않고, 막히면 멈추고 보고 |
| `reviewer` | Opus 서브에이전트(맥락 없음) | 스펙 준수 → 품질 → 구조 3패스 리뷰, 아키텍처 점검 |
| `explorer` | Sonnet 서브에이전트(읽기 전용) | 설계·원인 분석 전 코드 조사 요약 |

### 설계 위임 규칙 (decision-complete)

같은 설계로 구현을 두 번 따로 돌렸을 때 밖에서 보이는 결과(공개 인터페이스, 동작, 에러, 데이터 형태)가 달라질 수 있으면 설계가 덜 된 것이다. 설계에는 범위(건드리면 안 되는 파일 포함), 계약, 동작, 수용 기준(given/when/then), 제약, 결정 기록, 에스컬레이션 조건을 넣고, 함수 본문·테스트 코드는 넣지 않는다.

### 리뷰

- 패스 1 스펙 준수 → 패스 2 품질·보안 → 패스 3 구조. 지적마다 심각도(blocker/major/minor/nit)와 신뢰도(0~100). 보안 지적에는 체크리스트 항목 ID.
- 신뢰도 80 미만은 참고로만 두고 루프를 돌리지 않는다. nit은 PR당 5개까지.
- 제품·카피·디자인·법적 판단이 필요한 지적은 바로 소유자에게.
- 범위 밖 구조 문제는 `SMELLS:`로 보고하고 `docs/smells.md`에 재발견 횟수와 함께 쌓는다.

### 사람에게 묻는 것

되돌리기 어려운 결정(데이터 마이그레이션, 배포·릴리스, 데이터 삭제), 모듈 경계·의존 방향 변경, 새 런타임 의존성, 머지. 나머지는 프로젝트의 `autonomy` 설정(`pr`: 검증 통과 시 바로 PR / `ask`: 요청 시에만 커밋)대로 진행한다.

### 아키텍처 점검과 자동 REF

마일스톤 종료 또는 마지막 점검 뒤 머지된 PR 8개 중 먼저 오는 쪽에 점검한다(기간 기준은 쓰지 않는다). 문서와 코드의 어긋남, 경계 위반, 중복, 부족하거나 과한 추상화, 안 쓰는 코드를 본다. 판정된 "지금 REF"는 승인 없이 착수해 PR까지 가고, `scripts/docs-only.mjs`가 문서 전용으로 판정한 PR만 자동 머지한다(안 쓰는 파일을 지우는 PR은 제외). 경계·공개 인터페이스를 바꿔야 하면 멈추고 묻는다.

에이전트 지침·리뷰 기준·보안 문서·`.claude/`·`.github/`(보호 경로)는 문서라도 자동 머지하지 않고, 바뀌면 리뷰한다.

### 보안 점검

`skills/security-checklist/`의 체크리스트(비밀값, 암호, 인증·세션, 권한, API 노출, 주입, DB 트랜잭션 무결성, 예외 처리, 로그, 공급망, 모바일, LLM)를 기준으로 한다.

- **PR마다** reviewer가 diff에 해당하는 항목을 대조한다.
- **정기 점검**(아키텍처 점검과 같은 시기)에서 별도 점검자가 코드 로직과 의존성 스캔을 본다. critical·high는 바로 소유자에게 알리고 FIX로 착수한다. 비밀값 재발급, 되돌리기 어려운 수정, 인증 흐름 변경은 묻는다.
- **체크리스트 갱신**: 체크리스트에 갱신일이 있고, 180일이 지나면 세션 시작 때 알린다. 플러그인 저장소에서 출처(OWASP Top 10, API Security Top 10, LLM Top 10, ASVS, NIST SP 800-63B, MASVS)의 최신 판을 확인해 고친다. 갱신 뒤 각 프로젝트의 다음 정기 점검은 전체 점검이 된다.
- 프로젝트별 범위·신뢰 경계·민감 영역·받아들인 위험은 저장소의 `docs/security.md`.

### 의존성

새로 들이거나 올리는 라이브러리 버전은 공개된 지 30일(`dep_min_age_days`) 이상이어야 한다. 지금 버전에 실제로 닿는 critical·high 취약점이 있거나, 작업을 막는 버그가 새 버전에서만 고쳐졌거나, 플랫폼이 요구할 때만 예외로 쓰고, 정확한 버전 고정·릴리스 diff 확인·PR 기록을 남긴다. 설치 전에 패키지가 의도한 그것인지(에이전트가 지어낸 이름이 아닌지)도 확인한다. 간접 의존성은 패키지 매니저의 최소 공개 경과일 설정으로 막는다.

올리는 일은 Dependabot PR 대신 `dep-update` 스킬이 한다. 지금 버전 범위 안에서 30일이 지난 버전으로만 lockfile을 갱신하고, 남은 취약점을 "닿음 / 닿지 않음"으로 나눠 PR 하나로 올린다. 실제로 닿는 critical·high를 고치는 버전만 30일 미만이어도 PR에 넣고, 소유자의 머지로 승인한다. "의존성 업데이트 해 줘"로 직접 부르거나 [정기 실행](#의존성-업데이트-정기-실행)을 켠다.

결정 이유는 [`docs/decisions.md`](docs/decisions.md)에 있다.

## 구성

| 경로 | 종류 | 내용 |
|---|---|---|
| `skills/dev-workflow/` | 스킬 | 공통 프로세스 본문. 설정 키, 변경 흐름, 위임 규칙, 리뷰 루프, Git, 사람 확인 범위, 의존 방향 검사 |
| `skills/write-intent/` | 스킬 | intent·spec·plan 쓰기와 템플릿 |
| `skills/handoff/` | 스킬 | 인계 절("현재 상태와 다음 작업") 갱신 |
| `skills/finish-branch/` | 스킬 | 머지 후 정리, 아키텍처 점검 문서 REF 자동 머지 판단 |
| `skills/arch-review/` | 스킬 | 아키텍처·보안 정기 점검, REF·보안 FIX 판정, 자동 착수 |
| `skills/dep-update/` | 스킬 | 30일 규칙을 지키는 의존성 업데이트 절차, 정기 실행 판단 |
| `skills/security-checklist/` | 스킬 | 보안 체크리스트, 정기 보안 점검 절차, 체크리스트 갱신 절차 |
| `agents/implementer.md` | 서브에이전트 | Sonnet 구현자 |
| `agents/reviewer.md` | 서브에이전트 | Opus 독립 리뷰어(3패스, 신뢰도), 아키텍처 점검자 |
| `agents/explorer.md` | 서브에이전트 | 읽기 전용 코드 탐색 |
| `commands/check-intent.md` | 명령 | `/solo-dev-process:check-intent` — intent·spec·plan·diff 대조 |
| `hooks/hooks.json` + `scripts/session-context.mjs` | 훅 | 세션 시작·재개·압축 뒤 인계 절 주입, 아키텍처 점검 시기 알림, 보안 체크리스트 갱신 기한 알림 |
| `scripts/docs-only.mjs` | 스크립트 | diff가 문서만이고 보호 경로를 건드리지 않는지 판정(자동 머지 조건) |
| `scripts/lock-age.mjs` | 스크립트 | 두 npm lockfile을 비교해 바뀐 버전의 공개일과 해시를 레지스트리와 대조하고, 기준 미만이거나 확인되지 않으면 거부 |
| `scaffold/` | 뼈대 | 저장소마다 한 번 복사하는 파일 |

훅과 스크립트는 저장소에 `.claude/solo-dev.json`이 있을 때만 동작한다. 플러그인을 전역으로 켜 둬도 다른 저장소에는 영향이 없다. 단 `lock-age.mjs`는 `dep-update` 스킬이 직접 부르는 것이라 이 파일과 상관없이 동작하고, 공개일을 확인하려고 npm 레지스트리를 조회한다(`npm view`). 나머지는 외부 네트워크에 접속하지 않는다. 훅은 Node.js가 필요하다.

## 설치

Claude Code에서:

```text
/plugin marketplace add ovalzza/solo-dev-process
/plugin install solo-dev-process@ovalzza
```

저장소를 연 사람에게 자동으로 설치되게 하려면 그 저장소의 `.claude/settings.json`에:

```json
{
  "extraKnownMarketplaces": {
    "ovalzza": { "source": { "source": "github", "repo": "ovalzza/solo-dev-process" } }
  },
  "enabledPlugins": { "solo-dev-process@ovalzza": true }
}
```

시험만 할 때는 클론한 뒤 `claude --plugin-dir <클론 경로>`.

## 저장소에 적용

1. `scaffold/`의 파일을 저장소 루트에 복사한다(이미 있는 파일은 합친다).
   - `CLAUDE.md`(`@AGENTS.md` 한 줄), `AGENTS.md.tmpl` → `AGENTS.md`, `REVIEW.md`
   - `docs/backlog.md`, `docs/milestones.md`, `docs/smells.md`, `docs/architecture.md`, `docs/security.md`
   - `.claude/solo-dev.json`(경로가 다르면 고친다. 예: `"handoffFile": "docs/Milestones.md"`)
2. `AGENTS.md`의 프로세스 설정 표를 채우고, 기존 지침에서 공통 프로세스와 겹치는 부분을 지운다. 프로젝트 고유 규칙만 남긴다.
   - **`dep_update`는 에이전트가 정하지 않고 소유자에게 꼭 묻는다:** "의존성을 클라우드 예약으로 매일 자동 점검할까요(`auto`), 요청할 때만 할까요(`manual`)?" `auto`면 아래 "의존성 업데이트 정기 실행"대로 예약까지 만들고, `manual`이면 만들지 않는다. 설정과 예약이 어긋나지 않게 한다.
3. `dep_check`가 `eslint`면 폴더별 `no-restricted-imports` 규칙을 넣고 `docs/architecture.md`의 모듈 표와 맞춘다. 폴더 index import(`../module`)도 막히는지 확인한다.
4. `docs/architecture.md`의 `last-arch-review` 표시를 현재 `main` sha로 채운다(첫 점검을 바로 할 거면 arch-review 스킬로).
5. `docs/security.md`의 해당 영역, 신뢰 경계·비밀값 위치, 민감 영역, 공개 여부를 채운다. 첫 정기 점검이 전체 보안 점검이 된다.
6. GitHub 저장소 설정에서 Dependabot alerts와 malware alerts를 켜고 **Dependabot security updates는 끈다**(30일 규칙을 지키지 않는 PR을 연다. 업데이트는 `dep-update` 스킬이 한다). 공개 저장소면 secret scanning·push protection도 켠다(개인 계정의 비공개 저장소에서는 쓸 수 없다).
7. 패키지 매니저에 최소 공개 경과일을 설정한다: npm 11.10 이상은 `.npmrc`에 `min-release-age=30`, pnpm은 `minimumReleaseAge: 43200`(분). 11.10보다 낮은 npm은 이 설정을 무시하므로 로컬·CI의 npm 버전을 확인한다. `npx <pkg>@latest`도 이 설정을 따라 30일이 지난 가장 최근 버전을 실행한다.
8. `.gitignore`에 `.claude/worktrees/`를 넣는다.

### 프로세스 설정 (`AGENTS.md`)

| 키 | 값 | 뜻 |
|---|---|---|
| `check_cmd` | 명령 | 완료 선언 전에 반드시 돌리는 검증(lint·typecheck·test) |
| `e2e_cmd` | 명령 / `n/a` | UI·통합 동작이 바뀌면 돌리는 명령 |
| `intent_mode` | `per-change` / `project` / `off` | intent를 변경마다 둘지, 프로젝트 하나로 둘지, 생략할지 |
| `autonomy` | `pr` / `ask` | 검증 통과 시 바로 PR까지 갈지, 요청 시에만 커밋할지 |
| `review_rounds` | 숫자(기본 3) | 리뷰 루프 최대 라운드 |
| `release` | 설명 | 릴리스 방식. 항상 요청 시에만 |
| `dep_check` | `eslint` / `dependency-cruiser` / `n/a` | 의존 방향 검사 도구 |
| `dep_min_age_days` | 숫자(기본 30) | 새로 들이거나 올리는 의존성 버전의 최소 공개 경과 일수 |
| `dep_update` | `auto` / `manual` (적용할 때 소유자에게 묻는다. 없으면 `auto`) | 정기 실행도 할지, 의존성 업데이트를 요청할 때만 할지. 정기 실행은 예약을 만들어야 시작한다 |
| `sec_scan_cmd` | 명령 / `n/a` | 정기 보안 점검의 의존성·비밀값 스캔 |
| `arch_review_every` | 숫자(기본 8) | 점검 주기(머지된 PR 수) |
| `docs_lang` | 설명 | 문서·코드·커밋 언어 |

## 의존성 업데이트 정기 실행

Claude 클라우드 예약 작업으로 돌린다. 컴퓨터가 꺼져 있어도 실행된다. 하루 한 번, 코드가 바뀌지 않았어도 점검한다. 새 취약점은 코드와 상관없이 공개되기 때문이다.

- 취약점을 고치는 갱신이 있으면 그날 PR을 올리거나 열린 PR을 교체한다.
- 단순 버전 갱신은 매주 정한 요일에 모아 올린다.
- 둘 다 없으면 PR 없이 끝난다.

코드 변경은 다음 점검에 함께 들어가므로 머지 트리거는 쓰지 않는다. 머지마다 세션이 떠서 하루 한 번을 지킬 수 없다.

예약은 프로젝트마다 따로 만든다. **자동 실행이 필요 없는 프로젝트에는 만들지 않으면 되고**, 그러면 매일 점검도 없다. 이미 만든 예약을 멈추려면 예약 작업 화면에서 끄거나 지운다. `dep_update`를 `manual`로만 바꾸면 업데이트는 하지 않지만 확인용 세션은 매일 뜬다.

**준비 (프로젝트마다)**

1. 저장소 `AGENTS.md`의 `dep_update`를 `auto`로 적는다.
2. 클라우드 환경의 네트워크에서 패키지 매니저 접속을 허용한다(기본값). 기본 환경의 npm은 10.9.9였으므로(2026-12-29) 아래 프롬프트에서 11.17 이상을 정확한 버전으로 설치한다. 11.10보다 낮으면 최소 공개 경과일이, 11.17보다 낮으면 예외 패키지만 푸는 옵션이 무시되어 스킬이 실행을 멈춘다.
3. Claude Code에서 `/schedule`로 아래 작업을 만든다. cron은 `0 5 * * *`(매일 05:00 UTC). `v0.4.3`은 쓰려는 플러그인 버전 태그로 바꾼다.

```text
이 저장소의 의존성 업데이트 정기 실행이다. 단순 갱신을 올리는 주간 요일은 월요일(UTC)이다.
먼저 `npm install -g npm@12.2.2`를 실행하고 버전을 확인한다. 설치하지 못하면 아무것도 바꾸지 말고 끝낸다.
https://raw.githubusercontent.com/ovalzza/solo-dev-process/v0.4.3/ 아래의
skills/dep-update/SKILL.md, skills/dev-workflow/SKILL.md, skills/security-checklist/SKILL.md,
agents/reviewer.md, scripts/lock-age.mjs 를
저장소 밖 임시 폴더에 받고, dep-update 스킬의 절차를 0번부터 따른다.
스킬의 ${CLAUDE_PLUGIN_ROOT}/scripts/lock-age.mjs 는 받은 파일로 바꿔 실행한다.
파일을 하나라도 받지 못하면 아무것도 바꾸지 말고 끝낸다.
브랜치는 deps/YYYY-MM-DD 로 푸시한다. 머지하지 않는다. 리뷰어는 agents/reviewer.md를 역할로 쓴다.
```

파일을 따로 받는 이유: 클라우드 세션은 저장소 `.claude/settings.json`에 적은 마켓플레이스를 불러오지 않아 플러그인 스킬이 뜨지 않는다. 태그로 고정하면 플러그인이 바뀌어도 무인 실행의 동작이 갑자기 바뀌지 않는다.

4. "Run now"로 한 번 시험하고 PR이나 실행 결과를 확인한다.

**확인 필요 (아직 시험하지 못한 것)**

- EAS Build 같은 외부 CI의 `npm ci`가 lockfile에 이미 있는 30일 미만 버전을 거부하는지. npm 12.2.2로 로컬에서 확인했을 때는 거부하지 않았다. 확인 방법: 빌드 로그에서 npm 버전과 `npm ci` 단계에 `ETARGET`이 있는지 본다.

클라우드에서 확인한 것(2026-12-29): 예약 실행, 파일 받기, 갱신과 검사, Dependabot 알림 읽기, PR 올리기, 독립 리뷰가 동작했다.

시뮬레이터가 필요한 E2E는 클라우드에서 돌지 않는다. PR에 "E2E 미실행"이 있으면 머지 전에 로컬에서 돌린다.

## 이 플러그인을 쓰지 말아야 할 때

아래 중 하나라도 생기면 역할을 더 나눈 다른 프로세스로 옮긴다.

- 다른 사람이 커밋하거나 리뷰하기 시작한다 → 사람 리뷰어, CODEOWNERS, 브랜치 보호, 자동 머지 금지가 필요하다.
- 승인자가 둘 이상이 된다(디자인·법적 판단을 다른 사람이 하는 등).
- 동시에 진행하는 티켓이 늘어 머지 순서와 충돌 관리가 일이 된다.

## 개발

- 형식 확인: `claude plugin validate .`
- 테스트: `node --test`
- 동작 확인: `scaffold/`를 복사한 임시 git 저장소에서 `claude --plugin-dir <이 폴더>`로 열고, 스킬 7개·에이전트 3개·명령 1개가 뜨는지, 세션 시작 때 인계 절이 들어오는지 본다.
- 현재 상태, 남은 작업, 검토할 것: [`docs/roadmap.md`](docs/roadmap.md)

## 참고한 곳

아래 프로젝트의 아이디어를 참고해 새로 썼다. 원문을 옮기지 않았다. 무엇을 어디에 썼는지는 [`docs/decisions.md`](docs/decisions.md) D-4.

- [obra/superpowers](https://github.com/obra/superpowers) (MIT) — 리뷰를 스펙 준수와 품질로 나눈 패스, 실패하는 테스트를 먼저 보는 규칙, SessionStart 훅, 브랜치 마무리(`finishing-a-development-branch`)
- [github/spec-kit](https://github.com/github/spec-kit) (MIT) — `analyze`의 문서 대조
- [anthropics/claude-plugins-official](https://github.com/anthropics/claude-plugins-official) — `feature-dev` 플러그인의 `code-explorer`, `code-review` 플러그인의 신뢰도 기준

## 라이선스

[MIT](LICENSE) © 2026 Junseok Oh
