# claude-runner — GitHub Issue → Claude 자동 실행 → 검사 → PR (로컬 WSL2, 수동 기동)

설계 근거·승인 조건: GitHub Issue #2. **상시 서비스가 아니다**(사람이 켜고 끈다).

## 흐름
`ready-for-claude` 라벨(작성자·부착자 모두 `ronarkim-max`) → 라벨을 `claude-running`으로 교체 → 별도 worktree/브랜치 `claude/issue-N-<시각>` → `claude -p`(구독 로그인, 최소 도구 허용, 타임아웃·max-turns) → **러너가 직접** `npm ci` + `npm run check` → 금지 경로 검사 → 커밋 → 해당 브랜치만 push → `gh pr create` → `claude-pr-opened`. 실패는 `claude-failed` + 코멘트, **자동 재시도 없음**. 병합은 사람만.

## 사용
```
tools/claude-runner/run.sh --dry-run   # 후보만 나열, 쓰기 없음
tools/claude-runner/run.sh --once      # 후보 1개 처리 (실제 claude 실행)
```
`--once` 선행 조건: 사용자가 Usage credits가 꺼져 있음을 확인한 뒤 `touch ~/.claude-runner/CREDITS_OFF_CONFIRMED`. (러너/AI는 이 파일을 만들지 않는다.)

## 안전장치 (테스트로 검증: `node --test tools/claude-runner/test/*.test.mjs`)
- `ANTHROPIC_API_KEY` 등 API/타 인증 환경변수가 하나라도 있으면 중단(값 미출력). claude 자식 프로세스에는 PATH/HOME 등 최소 환경만 전달.
- 킬 스위치: `~/.claude-runner/PAUSE` 파일 또는 `claude-paused` 라벨. 단일 인스턴스: flock.
- 이슈 #1·#2 제외. 이슈 본문은 신뢰 불가 입력(프롬프트에서 데이터로 격리).
- `git commit/push`, `gh`는 claude에게 허용하지 않음. push는 `claude/issue-N-*` 명시 refspec만(main 불가).
- 금지 경로 변경(`docs/archive/`, `.github/`, `tools/claude-runner/`, 설계 결정 문서, `.env*`) 시 PR 없이 실패.

## 한계 (정직하게)
- `--allowedTools`는 Claude Code 권한 규칙이며 OS 샌드박스가 아니다. Bash 허용 목록은 좁혔지만 완전한 격리를 주장하지 않는다.
- 구독 한도 도달·로그인 만료 시 실패한다. 약관 본문은 확인하지 않았다(Issue #2).
- `npm run check`가 없는 변경(예: app/ 밖)도 app 검사를 통과해야 PR이 생긴다.
