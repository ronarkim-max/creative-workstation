---
name: renat-tools
description: 사용자 PC에 설치된 Blender 확장(bool_tool, cell_fracture, extra_mesh_objects, looptools, mio3_uv, node_arrange, mcp)과 TouchDesigner 팔레트(PoST, RayTK-0.46, MediaPipe, TDXMorph)를 작품·다리 작업에서 어떻게 부르고 확인하는지. 작품을 지을 때(ART-TOOLS-01·SKILLS-ADDONS-01) 쓸 수 있는 부가기능을 고르고 무엇을 썼는지 적을 때 쓴다.
---

# renat-tools — 설치된 부가기능 쓰는 법

**원칙:** 아래 이름·호출은 공식 소스·문서에서 확인한 것만 적었다(각 줄의 근거). 판이 달라질 수 있으니 **PC에서 부르기 전에 한 번 살아 있는 앱에서 확인**한다(아래 "먼저 확인"). 안 되면 짐작으로 고치지 말고 보고한다. 무엇을 썼는지/왜 안 썼는지는 결과 보고와 작품 문서 도구 표에 한 줄씩(예: `docs/working/ARTWORK_TIDEWELL_20261122.md`의 도구 표).

## Blender — 먼저 확인

```python
import bpy, addon_utils
print(bpy.app.version_string)
print(sorted(m.__name__ for m in addon_utils.modules() if addon_utils.check(m.__name__)[1]))   # 켜진 애드온·확장 모듈
print([o for o in dir(bpy.ops.object) if 'boolean' in o or 'fracture' in o])
print([o for o in dir(bpy.ops.mesh) if 'looptools' in o or 'primitive' in o])
print([o for o in dir(bpy.ops.uv) if o.startswith('mio3')], [o for o in dir(bpy.ops.node) if o.startswith('na_')])
```
**주의(TIDE-SKILLS-01에서 확인 · bpy 5.3):** `hasattr(bpy.ops.object, '없는_이름')`은 **늘 참**이다(연산자 이름공간이 게으르게 만듦) — 있는지는 위처럼 `'이름' in dir(bpy.ops.x)`로 본다. 짓기 글이 `read_factory_settings`·`--factory-startup`으로 시작하면 깔린 확장도 **꺼진 채**라서, 쓰려면 `addon_utils.enable(모듈, default_set=False, persistent=False)`로 그 세션에서만 켠다(환경설정에 안 남음). 예: `integrations/artworks/tidewell/blender/build_tidewell.py` `addon_tools()` · cell_fracture가 없으면 같은 보로노이 칸 자르기를 bmesh(`bisect_plane` + `holes_fill`)로 — 어느 길을 썼는지 장면 `tw_tools`에.

확장은 모듈 이름이 `bl_ext.<저장소>.<id>`(예: `bl_ext.blender_org.bool_tool`)로 보인다 — 저장소 이름은 PC마다 다를 수 있어 위 출력으로 확인. 연산자는 대부분 **화면 맥락(3D 뷰·노드 편집기·선택)** 이 필요하다 → 앱 안에서는 `bpy.context.temp_override(...)`로 맥락을 주고 반환값 `{'FINISHED'}`를 확인(`blender-core` 규칙). 헤드리스 사이드카에서 안 되면 같은 결과를 데이터 API(GN·bmesh·모디파이어)로 짓는다. 고친 결과는 노드·모디파이어로 남겨 사람이 직접 고칠 수 있게(직접 편집 자유) — "적용(apply)"은 필요할 때만.

| 확장 | 하는 일 | 부르는 이름(근거) | 르네트에서 쓰는 자리 · 주의 |
|---|---|---|---|
| **bool_tool** 2.1.0 (Blender ≥ 4.5) | 불리언 | Brush(모디파이어로 남김, 비파괴): `object.boolean_brush_union` / `_difference` / `_intersect` / `_slice` · Auto(바로 적용, 파괴): `object.boolean_auto_union` / `_difference` / `_intersect` / `_slice` · 정리: `object.boolean_apply_all`, `boolean_remove_all`, `boolean_toggle_all`, 칼 `object.carve_box` / `carve_circle` / `carve_polyline`(대화형) (근거: nickberckley/bool_tool `source/operators/boolean.py`·문서 `auto_booleans.md`) | **활성 물체 = 캔버스, 선택한 다른 물체 = 칼.** 오브젝트 모드에서만(poll). 작품에는 Brush 쪽을 먼저(모디파이어가 남아 Undo·직접 편집 가능). 내장 Boolean 모디파이어(해법 `EXACT`/`FLOAT`/`MANIFOLD`)로도 같은 일 — GN `Mesh Boolean`은 박마다 평가가 무거움(tidewell 도구 표) |
| **cell_fracture** | 메시를 보로노이 조각으로 깸 | `object.add_fracture_cell_objects` — 속성 `source`(`VERT_OWN`·`VERT_CHILD`·`PARTICLE_OWN`…), `source_limit`, `source_noise`, `recursion`, `use_smooth_faces`, `use_sharp_edges`, `margin`, `use_interior_vgroup`, `use_recenter`, `use_remove_original`, `collection_name` (근거: blender/blender-addons `object_fracture_cell/__init__.py`, 확장판 이전 마지막 소스 — 확장판 이름이 같은지 PC 확인) | 결과는 **정적 조각 물체 여러 개**(파괴적, 원본은 `use_remove_original=False`로 남김). 타임라인을 따라 깨지게 하려면 조각을 리지드 바디(`blender-simulation`)나 GN으로 몰아야 함 — 단독으로는 시간 변화가 없음 |
| **extra_mesh_objects** | 추가 원형 메시 | `mesh.primitive_gear`, `primitive_worm_gear`, `primitive_xyz_function_surface`, `primitive_z_function_surface`, `primitive_supertoroid_add`, `primitive_torusknot_add`, `primitive_twisted_torus_add`, `primitive_gem_add`, `primitive_diamond_add`, `primitive_brilliant_add`, `primitive_solid_add`, `primitive_round_cube_add`, `primitive_star_add`, `primitive_steppyramid_add`, `menger_sponge_add`, `honeycomb_add`, `wall_add`, `add_beam`, 관 이음 `primitive_elbow_joint_add`… (근거: blender-addons `add_mesh_extra_objects/*.py`) | `primitive_xyz_function_surface`는 식으로 면을 지음 — 앱의 식 기반 생성과 잘 맞음(식 글이 결과의 실제 생성 구조로 남게 기록). 원형은 만든 뒤 일반 메시(편집 가능) |
| **looptools** | 루프 정리(relax·space·circle·curve·flatten·bridge·gstretch) | 확장: `mesh.looptools_relax` / `_space` / `_circle` / `_curve` / `_flatten` / `_bridge` / `_gstretch` (근거: blender-addons `mesh_looptools.py`) · **Blender 5.3 내장**: `mesh.relax_edge_loops`, `space_edge_loops_evenly`, `curve_edge_loops_between_selected`, `fit_edge_loops_to_annotation` (근거: EL4CTEO api-changes-5x · VM bpy 5.3.0에서 존재 확인) | 편집 모드 + 선택이 필요(손 모델링 도구). 5.3에서는 내장 연산자를 먼저 |
| **mio3_uv** 2.2.0 (Blender ≥ 5.0, GPL-3.0) | UV 편집 도구 묶음 | `uv.mio3_unwrap`, `mio3_relax`, `mio3_straight`, `mio3_rectify`, `mio3_gridify`, `mio3_align`, `mio3_stitch`, `mio3_symmetrize`, `mio3_texel_density_get` / `_set`, `mio3_sort`, `mio3_stack`, `mio3_seam`… 58개 (근거: mio3io/mio3_uv 소스 `bl_idname`) | UV 편집기 맥락 필요. 사진 스캔 텍스처(PBR 맵)를 쓸 때 — 절차 텍스처만 쓰는 장면에서는 안 씀(tidewell 도구 표) |
| **node_arrange** 1.12.1 (Blender ≥ 4.2, GPL-3.0) | 노드 그래프 자동 정렬 | `node.na_arrange_selected`, `node.na_batch_arrange`, `node.na_recenter_selected`, `node.na_batch_recenter` (근거: Leonardo-Pike-Excell/node-arrange `source/`. 옛 내장 'Node Arrange' 애드온은 `node.button`·`node.na_align_nodes`로 다른 것 — 어느 것이 깔렸는지 위 확인으로) | 노드 편집기 맥락 필요. 사람이 GN·재질 그래프를 읽고 고치기 쉬워짐. 짓기 글이 노드 자리를 정하면 정렬 뒤 자리가 달라짐 → 재현이 필요하면 짓기 글 쪽 배치를 고침 |
| **mcp** | Blender Lab MCP 애드온 — Blender 안에서 127.0.0.1:9876으로 명령을 받음 | 도구 `execute_blender_code` 등(근거: `integrations/mcp_hub.py`) | 앱 허브가 이 길로 Blender에 짓는다(AI-MCP-01). 이 VM 셸에서는 PC Blender에 닿지 않음 — PC 세션에서. 위 "먼저 확인" 코드를 이 길로 보낼 수 있음 |

## TouchDesigner 팔레트 — 먼저 확인

TD 팔레트 도구는 대부분 `.tox` 컴포넌트다. 공통 절차(공식 COMP Class: `loadTox(filepath, unwired=False, pattern=None, password=None)` → OP):
```python
p = op('/project1').loadTox(path)          # path는 PC에서 찾은 실제 파일 — 짐작하지 않음
print(p.path, [pg.name for pg in p.customPages])
print([(q.name, q.label, q.style, str(q.default)) for q in p.customPars])   # 파라미터 이름을 읽어서 씀
```
파일 찾는 차례는 tidewell TD 짓기 글을 따른다(환경변수 → `app.userPaletteFolder` → `~/Documents/Derivative/Palette` → OneDrive Documents). 읽은 `customPars`를 표로 남겨 다음 판에 이름을 고정할 근거로 쓴다. TD 쪽 확인 절차 전반은 `td-fundamentals`·`td-python-api`.

| 팔레트 | 무엇(근거) | 르네트에서 쓰는 법 · 주의 |
|---|---|---|
| **PoST** | GRNCH의 끝단 후처리 COMP: 레벨·LUT·컬러 밸런스(그림자/중간/밝은)·안티에일리어싱·흑백(곡선)·프리셋. LUT 폴더는 그 GitHub에 따로 (근거: derivative.ca 커뮤니티 글 'PoST — TouchDesigner post processing component') | 사슬 맨 끝(grade → PoST → out). 블룸·글레어·필름 입자·비네트는 **없음** → 우리 GLSL이 함. 이미 쓰는 길: `integrations/artworks/tidewell/td/build_tidewell_td.py`(LUT 칸은 customPars에서 찾아 씀) |
| **RayTK-0.46** | t3kt의 레이마칭 툴킷: ROP(SDF 등) 조각을 네트워크 편집기에서 잇는다. 프로젝트에 tox를 끌어 넣고 `alt+r`로 RayTK 팔레트를 열어 ROP를 만든다. 예: `boxFrameSdf` → `raymarchRender3D` → 첫 출력에 Null TOP (근거: t3kt.github.io/raytk Getting Started·Output Operators) | 체적·SDF 장면. **파이썬으로 ROP를 짓는 공식 방법은 문서에서 확인 못 함** → AI가 글로 짓는 길은 미확인(편집기 조작이 필요할 수 있음). 장면과 맞추려면 Blender 카메라·깊이가 TD로 와야 함(tidewell 도구 표). 지금 쓰는 길(TIDE-SKILLS-01 · `build_tidewell_td.py`): 팔레트 폴더에서 `RayTK*.tox`를 찾아 `loadTox` → 툴킷 안에서 `findChildren(name='boxFrameSdf'·'raymarchRender3D')` → `COMP.copy`로 시험 망 + `raytk_pars`(읽은 파라미터) · 합성은 `TIDEWELL_RAYTK_MIX > 0`일 때만 — 툴킷 안 이름·복사로 ROP가 제대로 서는지는 **PC TD 미검증** |
| **MediaPipe** | torinmb/mediapipe-touchdesigner(MIT): 주 컴포넌트 `MediaPipe.tox`(`/toxes` 폴더) — 얼굴·손·자세·물체·분할 등 비전 작업마다 DAT 출력 + 영상 TOP 출력, 지연 CHOP(`detectTime`, `totalInToOutDelay` 등). 입력 **720p 한도**, 내장 브라우저 경유라 몇 프레임 늦음. 새 프로젝트로 끌어올 때 'Enable External .tox' 켬 (근거: 그 저장소 README) | 카메라·몸 움직임을 작품 입력으로 쓸 때(발견에서 시작하기·센서 매체). 결과 DAT 이름은 README에 없음 → 불러온 뒤 `p.findChildren(type=DAT)`로 읽어 확인 |
| **TDXMorph** | **공개 자료에서 이 이름을 확인 못 함.** 가장 가까운 공개 도구는 Darien Brito의 **TDMorph**(MIT, 3.2부터): *파라미터 상태* 사이 모프·무작위 탐색·프리셋·큐(PresetManager 무료, ParameterMorpher·SceneLauncher 유료) — 모양(메시) 모프가 아님 (근거: derivative.ca 'TDMorph' 커뮤니티 글) | PC 폴더의 tox 이름·README를 먼저 보고 무엇인지 확인한다. TDMorph라면 "파라미터 상태 모프"는 무목적 탐색(무작위 파라미터)과 장 사이 전환에 맞음. tidewell 문서의 "모양 바꾸기" 해석은 확인 안 된 것 |

## 쓰지 말 것 / 묻기

- 새 확장·팔레트·패키지 설치, 유료 도구 구매, 애드온 환경설정 저장은 사용자에게 묻는다(MCP-TEST-ADDON-01처럼 시험 창 한정 예외만).
- 사용자 원본 .blend/.toe를 직접 고치지 않는다 — 앱 관리 사본·시험 파일에서.
