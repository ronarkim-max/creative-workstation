# EXT-EDIT-IN-01 — Blender에서 직접 고친 .blend 받아들이기(넓힌 종류) · TD·Max에서 고친 선이 구조에 그대로 (11-25)

사용자 가이드 `CORE_REMAINING_DEV_GUIDE_20261125.md` P0-01 "외부 프로그램에서 직접 수정한 내용의 반영 · 외부 프로그램의 고유 기능과 복잡한 구조를 손실 없이" ·
상태표 P0-01 줄(MOMENT-01 '19종류 중 9종류' · 거절 10종류 넓히기).

## 재현
```sh
cd docs/working/evidence/EXT-EDIT-20261125
node measure.mjs /tmp/extedit.json          # 환경 CW_BPY_PYTHON = bpy 깔린 python(기본 python3)
```
바탕 장면 = `../LINK-PERFORMANCE-20261118/scene.blend.gz` + `human_edit.py prepare`(재질 Bark·Moss · Fast에 Subdivision · 앱이 더한 빈 물체 AppMarker — 조수정 아님, 시험 장면).
`human_edit.py <kind>`가 "사람이 Blender 창에서 고친 것" 대신 **bpy로**(되도록 GUI와 같은 길: `nodes.new` · `primitive_cube_add` · `empty_add` · `keyframe_insert` · `driver_add`) 고치고 새 파일로 저장한다 — **GUI 사람 조작이 아님**(한계).
앱과 같은 길: 사이드카 `state` 둘 → `stateDiff` → `adoptResolve`(구조 편집의 되돌리기는 사이드카 `invert` partial이 지금 장면에서) → 작품 명령 한 칸 → 사이드카 `edit`.

## 결과(`measurements.json`, Blender 5.3.0 bpy, Linux)
- **옮김 22종류 22/22**: 장면 상태 지문이 고친 파일과 **같음**(물체·변환·부모 역행렬·숨김·재질 칸·모디파이어 차례·켜기·설정 전부·GN 노드·자리·설정·연결·재질 노드 트리·키프레임까지) · 다른 Blender 프로세스로 연 고친 파일과 3D 값(면적·높이·정점 수) 차 **0** · 실행 취소 뒤 장면 지문·작품 파일이 처음과 **22/22 같음**.
  종류: GN 노드 더하기+잇기 · GN 노드 빼기(연결 함께) · 노드 끄기 · 연산 종류 · 노드 자리 · 모디파이어 더하기(그 자리·설정) · 설정 바꾸기(levels) · 빼기 · 차례 · 켜기·끄기 ·
  재질 칸 바꾸기 · 재질 노드 값(Base Color·Roughness) · 재질 노드 더하기(Noise)+잇기 · 재질 노드 고르는 설정(distribution) · Add → Mesh 정육면체(+Bevel) · 빈 물체 · 앱이 더한 물체 지우기 · 숨김 · 부모(Ctrl+P) · 위치 키프레임 · 재질 값 키프레임 · 넷 섞음.
- **거절 7종류 7/7 줄마다 이유**(장면 그대로 · 드라이버 판은 함께 바뀐 회전 값만 옮기고 실행 취소로 처음과 같음): Edit Mode 메시 점 고침 · 점을 고친 정육면체 더하기(기본 도형과 점이 달라 — 메시 자료를 지어내지 않음) · 원래 있던 물체 지우기(정확히 되살릴 수 없음) · 새 재질 데이터 · Repeat 영역 노드 · 드라이버 식 · 빛 물체 더하기.
- 3D 값 대조는 GN 물체의 면적·높이·정점 수만(재질·키프레임은 3D 값에 안 나옴) — 그쪽은 장면 상태 지문(사이드카 `state` 전체) 같음으로 봄.

## 함께 고친 것(이 측정이 찾음)
- 셰이더 무늬 노드(Noise 등)는 앱이 더한 뒤 **빼기(=실행 취소)가 거절**되던 결함: 안쪽 Texture Mapping 블록을 "값으로 못 되살림"으로 봄 → 새 노드와 같으면 받음(`_shader_exact`가 새 노드를 잠깐 만들어 비교).
- 앱이 더하는 기본 도형에 UV가 없던 것 → Blender Add → Mesh와 **점·면·UV가 같게**(여섯 도형 모두 — `test_blender_edit_in.py`).
- -0이 든 되돌리기(부모 역행렬)는 작품 형식이 거절 → 사이드카 반올림과 앱 쪽에서 0으로.

## TD·Max(가짜 TD · 가짜 Max 패치 위의 진짜 다리 스크립트)
- TD: 빈 입력 단자 0을 건너 1에만 이은 선이 구조에서 0으로 당겨지던 것 → 스냅숏에 `at`([출구, 입구]) · 하나로 그래프가 '입력 2'로 그림. 사람이 이은 새 OP는 구조에 들어오고, 끊으면(그림에 안 이어지면) 빠짐 — `test_touchdesigner.Picture.test_person_wires_and_unwires_in_td_show_in_the_next_snapshot`.
- Max: 패치 선의 출구·입구 번호와 같은 상자에서 두 입구로 가는 선이 사라지던 것(원천만 한 번) → 선마다 `at` · 사람이 더한 상자·선·끊은 선이 다음 구조에 — `desktop/bridges.test.cjs` 'EXT-EDIT-IN-01 Max'.
- 데스크톱 검사(`validateTdStructure`)가 `at`을 받음(선마다 한 쌍 · 0~1023 정수 — 아니면 구조 전체 거절).

## 범위·한계(정직하게)
- 진짜 사람이 Blender·TD·Max GUI로 고친 것이 아님 · Windows 배포본의 묶인 Blender로 안 잼 · 진짜 TD·Max 9로 안 잼(요청표 100).
- 못 옮기는 것: 메시 자료·모양 열쇠 · 새 재질 데이터·재질 칸 수 · 그룹 더하기·빼기·입출력 모양 · 영역·그룹 노드 · 셰이더 이미지·램프·곡선 노드 더하기 · GN 노드의 연산·자료형·영역 밖 설정 · 연결 끄기 · 곡선 수정자 있는 키프레임 · 드라이버 · 장면 프레임 · 빛·카메라 물체 더하기 · 그 재질을 쓰는 물체가 없는 재질의 노드(작품 편집 참조가 물체 이름을 요구).
- 컬렉션(어느 컬렉션에 든 물체인지)은 상태에 없음 — 더한 물체는 장면 맨 위 컬렉션에 들어감.
- Max 상자 경로는 패치 안 차례라 사람이 앞 상자를 지우면 뒤 경로가 당겨짐(요청표 101 — 결정 대기).
