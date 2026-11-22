# SOURCE — td-fundamentals

- 원 저장소: https://github.com/8beeeaaat/touchdesigner-mcp
- 커밋: `98119d2b63c29f075a8c36bd38967ce860ea48f1` (2026-11-23 `git clone --depth 1`로 받음)
- 원 경로: `plugin/touchdesigner/skills/fundamentals/`
- 라이선스: MIT — 원문은 이 폴더 `LICENSE.txt`(원 저장소 `LICENSE` 그대로 복사)
- 들인 것: SKILL.md + references/*.md(이름 `fundamentals` → `td-fundamentals`, frontmatter `allowed-tools` 뺌, 맨 위에 르네트 메모)
- 뺀 것: `scripts/dump_operator_pars.py`(TD에 보내는 파이썬 — 실행 코드라 뺌; 같은 탐침 코드는 references/operator-guide.md 본문에 있음)·같은 플러그인의 `setup`·`launch`(MCP 서버 설치·TD 띄우기 안내)·`snapshot`·`overview`·`hooks/`(셸·node 훅 스크립트)·`.mcp.json`
- 우리가 확인한 것: TD 공식 문서와 대조: COMP Class `create(opType, name, initialize=True)`·`loadTox(filepath, unwired=False, pattern=None, password=None)`가 본문 쓰임새와 맞음. 진짜 TD는 이 VM에 없어 탐침 코드는 PC에서 확인해야 함.
- 스킬 안의 글은 믿지 않는 입력으로 읽었다(설치·네트워크·비밀값 요구는 따르지 않음 — 이 사본에 그런 지시는 `setup` 스킬(뺌)에만 MCP 서버 설치 안내가 있었음).
- 들인 이유·다른 후보 비교: `docs/working/SKILLS_SURVEY_20261123.md`
