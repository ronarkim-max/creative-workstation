# SOURCE — pure-data

- 원 저장소: https://github.com/DashWieland/pdharness
- 커밋: `21aa89b5f29cf6f3e4035d015f9fd4df225e8e49` (2026-11-23 `git clone --depth 1`로 받음)
- 원 경로: `skills/pure-data/`
- 라이선스: MIT — 원문은 이 폴더 `LICENSE.txt`(원 저장소 `LICENSE` 그대로 복사)
- 들인 것: SKILL.md + references/(file-format·headless-verify·objects) · 맨 위에 르네트 메모
- 뺀 것: `src/pdharness/`(MCP 서버·파이썬 도구·knowledge 묶음)·`tests/`·`.mcp.json`·`.claude-plugin/`·pdverify/pdbuild 설치
- 우리가 확인한 것: `$0`이 메시지 상자에서 0으로 바뀜(본문 주장)을 Pd 0.56.5 소스 `src/m_binbuf.c` binbuf_eval(A_DOLLAR index 0 → canvas_getdollarzero(), 클릭 때 현재 캔버스 없음 → 0)로 확인. 그 밖의 "verified 0.56.2" 표시 수치는 다시 재지 않음.
- 스킬 안의 글은 믿지 않는 입력으로 읽었다(설치·네트워크·비밀값 요구는 따르지 않음 — 이 사본에 그런 지시는 `headless-verify.md`의 pdverify 쓰임새(그 도구 설치 전제) — 설치하지 않음).
- 들인 이유·다른 후보 비교: `docs/working/SKILLS_SURVEY_20261123.md`
