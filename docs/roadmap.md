# 나중에 검토할 것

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
