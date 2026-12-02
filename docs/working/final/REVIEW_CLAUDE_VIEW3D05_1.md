# Codex 한도로 대신한 Claude 독립 검토 — VIEW3D-05 1차 (ui-r5 c9cf7c3c..7c82e3b6, claude/w2-3d 고유 변경)

- 날짜: 2026-12-02 · 검토자: Claude(서브에이전트, 구현·수정 안 함 — 판정만) · Codex가 12-04까지 사용 한도라 대신함 · 범위: Undo에 닿는 부분만(총괄 지시)
- 대상: `git diff 55f8e745 7c82e3b6` 가운데 `app/src/app/blend-keyframe.ts` · `blend-viewport.tsx`(I·숫자 입력·눈금·B) · `blend-gn-editor.tsx`(안쪽 그룹 고치기) · `integrations/blender_sidecar.py`(존 짝 읽기) · 기존 `integrations/blender_struct_edit.py` fcurve-set inverse/apply · `blender_sidecar.py` invert
- 읽은 원문: DECISIONS_CURRENT 2026-12-02 VIEW3D-05 절 전문 · 위 파일 diff · `test_blender_keyframe_insert.py`·`test_blender_gn_zones.py` 전문 · `fake-blend-sidecar.ts` invert
- 돌린 것:
  - 진짜 bpy(`CW_BPY_PYTHON=/home/claude/bpyenv/bin/python`) `test_blender_keyframe_insert` · `test_blender_gn_zones`: **7 통과**
  - 단위 `blend-viewport-keys`·`blend-keyframe`·`blend-box`·`blend-graph-zone`: **24 통과**
  - 내 재현 둘: `/tmp/rv-py/kf_check.py`(+ 물체별 `kf_Box.py`·`kf_Cone.py`) · `/tmp/rv-py/grp_check.py` — 진짜 bpy 사이드카, 저장소에 넣지 않음. `withKey`는 `blend-keyframe.ts`를 그대로 옮김

## 판정: **FAIL**

물체를 둘 이상 고르고 I를 누르면 진짜 Blender에서 늘 거절된다(D1). 결정문 "고른 물체 모두의 9곡선이 작품 명령 하나"가 진짜 사이드카에서 안 된다. 시험은 가짜 사이드카와 물체 하나로만 봐서 놓쳤다.

## D1 (재현 · 사용자 동작이 틀림) 여러 물체 키프레임 — 진짜 사이드카가 되돌리기 묻기를 16개로 막음
- 근거:
  - `app/src/app/blend-keyframe.ts` insertKeys가 `o.invert(o.nodeId, probes, false)`로 물체마다 9개, 둘이면 18개를 **partial 아님**으로 한 번에 묻는다.
  - `integrations/blender_sidecar.py` invert는 `cap = 256 if partial else 16`이라 17개부터 `bad-request 'edits(1~16) 없음'`이다.
  - 가짜 사이드카(`app/src/test/fake-blend-sidecar.ts` invert)에는 이 상한이 없다. 단위·e2e 키프레임 시험은 물체 하나뿐이다.
- 재현(`/tmp/rv-py/kf_check.py`, Box + Cone 두 물체 · 앱과 같은 probe 18개): 답 `{"ok": false, "error": "edits(1~16) 없음", "code": "bad-request"}`.
- 앱 화면에서는 "키프레임을 못 넣었어요: edits(1~16) 없음". 아무것도 바뀌지 않으므로 데이터 손실은 없다.

## 확인 1 — 키프레임 되돌리기 짝(물체 하나)
- **점 없을 때**(Cone · 회전 ZXY 오일러): I → 실행 취소 한 칸 뒤 장면 지문이 I 전과 **같음**. 진짜 bpy 시험의 '없음 → 점 → 둘째 점 → 거꾸로 되돌림'도 같음.
- **같은 프레임에 점이 있을 때**(Box z: 49·97 LINEAR·VECTOR·extrap LINEAR → G로 z 0.5 → I):
  - 곡선은 정확히 되돌아옴(점·보간·손잡이·extrap 모두 I 전과 같음).
  - 그러나 **장면 지문은 다름**: 물체 위치 z가 I 전 0.5 → 되돌린 뒤 0.0. 되돌린 곡선이 그 프레임에서 다시 평가되어, 키를 넣지 않았던 G 값을 덮는다.
  - Blender의 Ctrl+Z는 0.5로 돌아간다. 작품 기록에는 G 명령이 남아 있는데 장면은 0.0이다.
  - 키 있는 물체를 고치면 덮일 수 있다는 기존 알림(VIEW3D-KEYS)과 같은 성질이라 이번 변경이 만든 결함은 아니다. 다만 '실행 취소 한 칸 뒤 처음과 같은가'에는 **아니오**다. 아래 '기록할 것'.
- **회전 방식이 다른 물체**: 오일러 여섯 차례는 받음(ZXY 확인). 쿼터니언·축각이 하나라도 섞이면 아무것도 안 보내고 이유를 말함(`keyProbes` — 단위 시험 있음). 일부만 바뀌는 길은 없음.
- **여러 물체**: D1로 진짜에서는 넣기 전에 막힘. 그래서 되돌리기 비교까지 가지 못했다.

## 확인 2 — 안쪽 그룹 고치기, 쓰는 곳이 여럿일 때 — 모두 되돌림
- 재현(`/tmp/rv-py/grp_check.py`): `Inner` 그룹을 Box의 Main 안 그룹 노드 둘과 Box2의 Main 안 그룹 노드 하나, 세 곳에서 씀. 앱이 보내는 ref `{object: Box, modifier, group: 'Inner'}`로 고침:
  - set-input(Lift z 1 → 3): Box 높이 2.5 → 6.5, Box2 1.5 → 3.5로 둘 다 바뀜. 앱이 주는 되돌리기 값(지금 값)을 보내면 지문이 처음과 **같음**.
  - node-mute(invert로 받은 되돌리기): 둘 다 0.5 → 되돌린 뒤 2.5 · 1.5, 지문 **같음**.
- 그룹은 Blender 데이터 하나라 되돌리기 하나가 모든 쓰는 곳에 닿는다. '쓰는 곳 N곳' 문구의 셈(그룹 노드 + 수정자)도 코드상 맞다.

## 확인 3 — 숫자 입력·눈금 확정이 한 칸인가 — 예
`blend-viewport.tsx`는 숫자 입력·Ctrl 눈금을 미리보기 값(`precise`)에만 끼운다. 확정은 기존 `confirm` → `dispatchBlendEdits` 하나(edit + inverse = 지금 값)라 한 칸이다. 여러 물체도 명령 하나다. `blend-viewport-keys.test.tsx`가 확정 = 한 칸 · Esc = 아무것도 안 보냄을 본다(통과).

## 기록할 것
- 위 확인 1 '같은 프레임' 경우(키 없는 G 값이 되돌린 곡선에 덮임) — 사용자에게 알릴지·되돌리기에 그 속성 값도 담을지는 FIX-OR-FEATURE 거리.
- `blender_struct_edit.py` fcurve-set apply는 `keys: null`이면 곡선만 지운다. 처음 키를 넣으며 만든 액션·animation_data는 남는다. 지문(`_state_hash` — 곡선 목록만 봄)은 같다고 나오지만 .blend에는 빈 액션이 남을 수 있다. 코드 근거이고 bpy로 직접 확인하지 않음. 이번 변경 전부터 있던 길이다.
- 진짜 bpy 키프레임 시험의 `with_key`는 같은 프레임 점을 빼고 새 Bezier 점을 넣는다. 앱의 `withKey`(보간·손잡이 종류 유지, 손잡이 높이만 옮김)와 달라서, 앱의 '같은 프레임' 길은 진짜 Blender 시험이 덮지 않는다. 위 내 재현에서는 Blender가 받았다.

## Philosophy fit
안쪽 그룹을 읽기만에서 고치기로 넓혔고, 되돌리기는 모든 쓰는 곳에 정확하다. 여러 물체 키프레임은 약속한 창작 동작이 진짜 Blender에서 안 되는 상태(D1)다.
