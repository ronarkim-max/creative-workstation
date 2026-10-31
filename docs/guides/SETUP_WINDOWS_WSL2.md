# Windows + WSL2 첫 설치·연결 가이드

## 선택한 기준 환경
Windows 11 + WSL2(Ubuntu) + VS Code Remote WSL + Git + Claude Code + Codex CLI. 이미 설치된 것은 **재설치하지 않는다**. Orchestrator MCP는 마지막에 진단만.

### 1. 사전 확인 (PowerShell)
```
wsl --status
wsl --list --verbose
```
없으면 관리자 PowerShell에서 `wsl --install` 후 재부팅. 이미 WSL2가 있으면 설치 단계 건너뛰기.

### 2. WSL2(Ubuntu) 터미널 안에서
```
sudo apt update
sudo apt install -y git curl unzip
mkdir -p ~/projects/creative-workstation
cd ~/projects/creative-workstation
explorer.exe .
```
마지막 명령으로 해당 WSL 폴더가 Windows 탐색기에서 열리면 다운로드한 ZIP을 먼저 Windows에서 풀고 **내용 전체**를 여기로 복사한다. `AGENTS.md`, `CLAUDE.md`, `docs/` 등이 프로젝트 루트에 있어야 한다. **리포지토리 소스는 /mnt/c 보다 ~/projects 아래에 두는 것을 권장**.

### 3. Claude Code (WSL Ubuntu 터미널)
공식 WSL/Linux 네이티브 설치 명령 (공식 설치 페이지 재확인):
```
curl -fsSL https://claude.ai/install.sh | bash
claude --version
claude doctor
claude
```
`claude`에서 결제한 Claude 계정으로 로그인. 세션 `/status`로 인증/사용량 확인. 이미 `claude`가 동작하면 다시 설치하지 않는다.

### 4. Codex CLI (동일 WSL 환경)
공식 설치 스크립트:
```
curl -fsSL https://chatgpt.com/codex/install.sh | sh
codex --version
codex login
```
CLI가 로그인된 뒤에는 같은 프로젝트 폴더에서 `codex`를 실행해 `/status`, `/review` 사용. 이미 있다면 재설치 금지.

### 5. GitHub private 저장소
처음에는 로컬에서 `git init` 후 `.gitignore` 확인. GitHub 웹에서 private repository를 하나 만들고 해당 repo가 알려주는 remote 명령을 사용한다. 또는 GitHub CLI `gh`를 이미 설치했다면 로그인 후 `gh repo create ... --private --source . --remote origin --push`를 사용할 수 있다.

**보안:** `.env`, 인증정보, 크고 민감한 샘플·사용자 작품은 커밋 금지. 원본 영상·오디오·대용량 데이터는 나중에 별도 저장하거나 Git LFS 사용 검토.

### 6. ChatGPT GitHub 연결
ChatGPT Settings > Plugins > GitHub에서 설치/승인하고 해당 private repo만 접근 허용. GitHub 앱은 읽기 전용, ChatGPT 대화→GitHub write 동기화가 아님. 브라우저에서 최신 코드를 읽는 데 사용. 계정/제품 화면에 따라 GitHub가 일반 채팅에서 나타나지 않을 수 있다.

### 7. Orchestrator MCP (선택)
이전에 설치한 경우 **먼저** Claude Code에서 `/mcp` 및 `/plugin`으로 등록 상태 확인. 공식 저장소는 Windows 네이티브 미테스트, WSL2 리눅스 환경을 추천.

새로 설치할 필요가 있고 `uv`와 Codex 로그인이 준비된 경우에만 Claude Code 안에서 다음 순서로 설치:
```
/plugin marketplace add crAK1644/orchestrator-mcp
/plugin install orchestrator-mcp@orchestrator-mcp
/orchestrator-mcp:setup
```
설정 후 Claude Code 재시작 또는 `/mcp`에서 서버 재연결. 이미 직접 MCP 등록을 했다면 중복 서버를 만들지 않음. README의 최신 진단(`doctor`)을 실행해 정상 인증/환경 확인.

### 8. 첫 실행
같은 폴더에서 `claude` → `prompts/CLAUDE_FIRST_SESSION.md` 지시 전달.
모델이 Vite/React를 채택하면 테스트 서버 URL에서 직접 실제 조작. 터미널/VS Code의 UI와 별도로 Chrome/Edge에서 이용 가능.

## 흔한 오류
- Windows PowerShell에 Linux용 `curl ... | bash` 실행하지 않기.
- `claude` 또는 `codex`가 WSL과 Windows 양쪽에 서로 다른 계정/설정으로 설치돼 혼동: **하나의 WSL2 환경**을 기준으로 통일.
- ChatGPT가 repo를 읽었다고 새로운 설계 결정을 자동 commit했다고 가정하지 않기.
- API 환경변수가 남아있어 구독 인증 대신 과금되는지 확인.
