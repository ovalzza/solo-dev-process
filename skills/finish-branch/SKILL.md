---
name: finish-branch
description: PR이 머지된 뒤 로컬 브랜치·worktree를 정리하고 backlog·milestones·intent 상태를 닫는다. 또는 아키텍처 점검 REF의 문서 전용 PR을 자동 머지할 수 있는지 확인할 때 쓴다.
---

# 브랜치 마무리

## A. 머지된 PR 정리

1. **머지 확인.** `gh pr view <n> --json state,mergeCommit`이 `MERGED`인지 본다. squash 머지라 커밋 수로는 판단하지 않는다. 필요하면 `git fetch && git diff origin/main <branch> -- .`로 트리 차이가 없는지 확인한다.
2. **로컬 정리.**
   ```sh
   git switch main && git pull --prune
   git branch -D <branch>          # squash된 브랜치는 -d가 거부한다
   git worktree remove <path>      # worktree를 썼다면
   ```
3. **상태 닫기.** `docs/backlog.md` 상태를 `완료 (PR #n)`로, intent를 `Status: done`으로, milestones에 결정·배운 점·남은 일과 `에스컬레이션 n · 재작업 n · 리뷰 라운드 n`을 남긴다. 리뷰에서 나온 냄새를 `docs/smells.md`에 옮긴다(이미 있으면 재발견 칸에 추가). handoff 스킬로 "현재 상태" 절을 갱신한다.
4. 3의 문서 갱신은 다음 작업 브랜치에 넣거나, 따로 `docs/<slug>` PR로 올린다.

## B. 아키텍처 점검 REF의 자동 머지 판단

arch-review에서 나온 REF PR만 대상이다. 다른 PR은 소유자가 머지한다. **안 쓴다고 보고 파일을 지우는 PR**도 대상이 아니다: 아래 스크립트가 통과해도 리뷰를 거쳐 소유자가 머지한다.

```sh
node "${CLAUDE_PLUGIN_ROOT}/scripts/docs-only.mjs" origin/main
```

- 종료 코드 0(문서만 바뀜) → `check_cmd`가 통과하면 `gh pr merge <n> --squash`. 머지 뒤 A를 실행.
- 종료 코드 1 → 자동 머지하지 않는다. 스크립트 출력대로 PR에 "코드 변경 포함, 소유자 머지 대기" 또는 "보호 경로(지침·리뷰·보안 기준·설정) 변경, 소유자 머지 대기"를 남기고 멈춘다.
- 판단을 스크립트에 맡긴다. 에이전트가 "사실상 문서"라고 판단해 머지하지 않는다.
