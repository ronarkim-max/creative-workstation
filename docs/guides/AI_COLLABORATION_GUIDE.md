# GPT·Claude Code·Codex·Orchestrator 최적 사용 가이드

기준: 2026-10-30, 공식 자료 확인. 실제 연결/개발 실행은 사용자 PC에서 해야 한다.

## 단일한 사실 원본
- **Git 저장소**가 코드와 최신 사양의 유일한 정본. ChatGPT 웹 대화나 Claude/ Codex의 내부 세션 기억을 정본으로 삼지 않는다.
- ChatGPT의 GitHub 연결은 공식적으로 **저장소 읽기 전용**. 최신 코드/명세 리뷰에는 좋지만 직접 push를 하지 않는다.
- Claude Code와 Codex CLI는 같은 WSL2 저장소에서 작업하되 같은 파일에 동시에 쓰기 금지. 구현 주인은 기본 Claude, 독립 리뷰는 Codex.

## 역할
- ChatGPT: 예술적 방향/UX/아키텍처의 요구와 반례를 연구, 새 설계 승인 여부 기록.
- Claude Code: 실제 파일 수정·실행·테스트·Git 정리, CURRENT_STATE 유지.
- Codex CLI: 복잡한 변경의 독립 리뷰, 버그 조사. 필요할 때 구현 가능하지만 별도 브랜치/작업 트리만.
- Orchestrator MCP: Claude 안에서 Codex 자문/리뷰를 호출. **ChatGPT 웹 대화와 자동 동기화하지 않음**.
- 사용자: 최종 창작/UX 승인, 실제 프로토타입 조작과 피드백.

## 하루 작업 루프
1. `git status` 확인, 최신 `CURRENT_STATE.md`/`TASKS.md` 검토.
2. ChatGPT에서 해결해야 하는 UX 문제는 실제 스크린샷/코드/업데이트된 GitHub repo를 바탕으로 결정.
3. 새 승인 사항은 `DECISION_REQUESTS.md`의 USER_APPROVED 항목 또는 Claude에 보낼 구체적 실행 요청으로 기록. ChatGPT 대화만으로 자동 반영됐다고 간주하지 않음.
4. Claude에 작은 수용 기준을 주고 구현+빌드+테스트+UI 스크린샷 생성. 변경 후 `CURRENT_STATE.md`와 Git commit.
5. 중요 변경만 Codex `/review` 또는 Orchestrator로 독립 코드 리뷰. 심각한 오류만 근거에 따라 수정 후 재테스트.
6. 사용자가 조작하여 불편함/모순을 직접 피드백. 필요하면 GPT에서 새로운 UX 결정 후 3부터 반복.

## 비용·지연 절감 원칙
- 80%의 평범한 UI 변경은 Claude 단독. Codex 리뷰는 구조 변경, 데이터 모델, 보안, 대규모 diff, 복잡한 버그에 선택 사용.
- Orchestrator는 항상-켜기 자동 호출 금지; 사용량과 분석 지연이 늘어남.
- Claude Code에서 긴 문서 29개를 상시 읽히지 않고 핵심 지침+현재 상태+관련 연구만 읽기.
- Claude와 Codex가 같은 작업을 두 번 재구현하는 이중 투입 금지.
- 동시 작업 필요 시 Git branch/worktree, 한 파일의 동시 편집 금지.
- 설치한 Orchestrator MCP는 직접 존재 여부 확인, 이미 plugin/ MCP 등록이 있으면 중복 설치 금지.

## 인증/보안
- Claude Code는 유료 Claude 계정 로그인 사용. 실수로 별도 API 과금이 되지 않도록 `/status` 등으로 인증 확인.
- Codex CLI는 ChatGPT 계정 로그인 가능. API 키 인증은 별도 사용량/요금 가능.
- .env, API 키, 토큰, 사용자 원본 작품의 비공개 자료는 Git에 넣지 않는다. GitHub private repository를 기본.
- Orchestrator 상담으로 전송한 코드/프롬프트는 실제 호출 대상 AI 공급자에게 전달될 수 있으므로 범위 검토.
- 임의의 MCP/플러그인은 프로젝트 읽기·쓰기·명령 실행 권한을 가질 수 있으므로 출처와 권한 확인.

## 실제로 자동 동기화되는 것 / 안 되는 것
- **됨**: 같은 Git repo를 열어 Claude Code와 Codex CLI가 파일·이력 공유. GitHub에 push하고 ChatGPT에서 허용된 repo를 다시 읽으면 최신 파일에 근거한 대화 가능.
- **안 됨**: ChatGPT 웹 대화 원문이 자동 Git commit/Claude Code 대화로 전송되는 기능. Orchestrator MCP가 ChatGPT 웹 응답을 계속 읽거나 자동 전파하지 않는다.
- **대안**: 이 패키지의 `DECISION_REQUESTS.md`, 새 결정만 담긴 프롬프트, 이후 적격한 Work/Codex Git 작업으로 업데이트. 사용자 확인 없이 묵시적 승인 처리 금지.

## 외부 공식 문서
- Claude Code: https://code.claude.com/docs/en/setup
- Claude memory: https://code.claude.com/docs/en/memory
- Codex: https://github.com/openai/codex
- ChatGPT GitHub 연결(읽기 전용): https://help.openai.com/en/articles/11145903-connecting-github-to-chatgpt
- Orchestrator MCP: https://github.com/crAK1644/orchestrator-mcp
