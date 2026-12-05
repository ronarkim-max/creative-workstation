# SOURCE — blender-geometry-nodes

- 원 저장소: https://github.com/EL4CTEO/blender-skills
- 커밋: `1a1cc6c49312f9f370aae86f52b7b907f29c94f6` (2026-11-23 `git clone --depth 1`로 받음)
- 원 경로: `skills/blender-geometry-nodes/`
- 라이선스: MIT — 원문은 이 폴더 `LICENSE.txt`(원 저장소 `LICENSE` 그대로 복사)
- 들인 것: SKILL.md + references/*.md(SKILL.md 맨 위에 르네트 메모 한 단락을 더함 — 원문은 그 아래 그대로)
- 뺀 것: `scripts/`(파이썬 실행 스크립트 전부)·`_bpyx.py`·`assets/`(애드온 틀 .py)·`install/`(설치 스크립트)·`tests/`·`docs/`(영상·그림)·`.claude-plugin/` — 실행 파일·설치 스크립트·바이너리는 넣지 않음. 같은 저장소의 다른 스킬 13개(리깅·얼굴·의상·머리카락·게임 최적화·내보내기·영상 편집·리토폴로지·베이크·하드서피스·스컬프트·NPR·작업 레시피)는 우리 작업과 멀어 안 들임.
- 우리가 확인한 것: blender-core의 5.x API 표에서 표본 38개(속성·연산자·노드 종류)를 이 VM의 진짜 bpy 5.3.0으로 돌려 봄 — 모두 맞음(`compositor_effects`, Boolean 해법 FLOAT/EXACT/MANIFOLD, `mod.properties.inputs.<id>.value`·dict 접근 TypeError, 내장 `mesh.relax_edge_loops`, `action.fcurves` 없음·`action_ensure_channelbag_for_slot`, 새 재질에 노드 있음, `media_type`, `all_ids`, `primitive_quad_sphere_add`, `gpu.init`, Principled `Thin Wall`·`Transmission Dispersion Abbe Number`, GN 노드 `GridSolvePoisson`·`XPBDSolver`·`ForeachGeometryElementInput`·`FieldToList`·`ImportSPZ`·클로저/번들 등). 스크립트가 낸다는 결과 수치(조도 표 등)는 확인 안 함.
- 스킬 안의 글은 믿지 않는 입력으로 읽었다(설치·네트워크·비밀값 요구는 따르지 않음 — 이 사본에 그런 지시는 `blender-pipeline-automation`의 `pip install bpy`·Blender 내려받기 안내(CI용 설명) — 따르지 않음, 설치는 별도 승인).
- 들인 이유·다른 후보 비교: `docs/working/SKILLS_SURVEY_20261123.md`
