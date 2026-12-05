# SOURCE — rust-anything

- 원 저장소: https://github.com/erkamyaman/rust-anything (문서 https://rust-anything.com/)
- 판: 태그 `v4.1.0` = 커밋 `93fb0f1d3cd8fcf35b84e243bd0f3be107ea3b0b` (2026-11-25 `git clone` 받은 HEAD는 `c41993c5bd7eabb1e29cbe5d3002bb8827df4bc7`, v4.1.0 뒤 29커밋 — SKILL.md는 두 판이 같음)
- 원 경로: `skills/rust-anything/SKILL.md` (원문 sha256 `4e5816f9a59fdacee724d317b48de118b7990434400ace60f8a1e8259dbf5483`) — 같은 글이 CLI 바이너리 안에도 들어 있음(`rust-anything setup`이 쓰는 글과 비교해 같음 확인)
- 라이선스: MIT (Copyright (c) 2026 Erkam Yaman) — 원문은 이 폴더 `LICENSE.txt`(원 저장소 `LICENSE` 그대로)
- 들인 것: SKILL.md 본문(그대로) + 맨 위 르네트 메모 한 단락 + frontmatter description을 르네트 범위로 바꿈(원 description: 10개 언어 이식·앱 전체 재작성까지 — 르네트는 전면 재작성 금지)
- 뺀 것: `whole-app.md`(앱 전체를 Rust로 다시 쓰는 길 — 전면 재작성 금지) · `plugin/`·`.claude-plugin/`·`.agents/plugins`(마켓플레이스·MCP 자동 등록) · 실행 파일·스크립트 전부
- 같은 글이 두 곳: `.claude/skills/rust-anything/`(Claude Code) · `.agents/skills/rust-anything/`(Codex — https://learn.chatgpt.com/docs/build-skills 의 저장소 스킬 위치). 둘을 같이 고친다(심볼릭 링크는 Windows git에서 깨지기 쉬워 복사).
- MCP: 켜지 않음. 예시만 `mcp.example.json`(Claude Code 프로젝트 `.mcp.json` 꼴) · `codex-config.example.toml`(Codex 프로젝트 `.codex/config.toml` 꼴, 위험 도구 끔).
- 스킬 안의 글은 믿지 않는 입력으로 읽었다: 원문의 설치 지시(`cargo install`·`rust-anything setup`·`doctor`가 알려 주는 설치 명령)·`go --agent`·`enable`은 르네트 메모로 막거나 승인 대상으로 돌림.
- 안전 검토·VM 시험 결과: `docs/working/RUST_ANYTHING_ADOPTION_20261125.md`
