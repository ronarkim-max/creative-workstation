# TXN-GROUP-01 — 여러 프로그램에 걸친 변경을 묶음 하나로 · 실패하면 앞서 된 것까지 자동 복구 · 다시 켠 뒤 찾아 복구 (2026-11-18)

측정: `cd app && node tools/txn-measure-entry.ts --out ../docs/working/evidence/TXN-20261118/measurements.json` → **124/124**
(끝난 뒤 각 프로그램에서 다시 읽은 값 124/124 일치 · 묶음 단계 124/124 기대대로). 1분 42초.

## 무엇을 묶나
값 바꾸기 여섯 걸음 하나의 묶음: TD `look.resolutionw` 1280→800 · Blender 다리 `Subdivision.levels` 2→3 · Live `Filter Freq` 0.6→0.9 ·
Max `freq` 220→330 · 내장 Blender `Spread` 0.5→0.9 · 우리 작품 `Rate` 0.5→0.8. 차례 두 가지(정방향·역방향) × 실패를 넣을 걸음 자리 6.

## 무엇이 진짜이고 무엇이 아닌가
| 쪽 | 등급 |
|---|---|
| 내장 Blender | **진짜 bpy(Blender 5.3.0)** 사이드카 프로세스 · 관리 사본에 edit(새 `expect` CAS)·read |
| 우리 작품 | 진짜 DocumentStore(param.set) |
| TD · Blender 다리 | 진짜 `desktop/connections.cjs` + 진짜 `touchdesigner_setup.py`·`blender_bridge.py` + 진짜 TCP 7421/7422 — **프로그램은 가짜**(loopback_peer.py의 가짜 TD·가짜 bpy) |
| Live · Max | 진짜 `connections.cjs` + 진짜 `cw_live.js`·`cw_max_patch.js`·`cw_max_net.js` + 진짜 TCP 7423/7424 — **프로그램은 가짜**(가짜 LiveAPI·가짜 Max 패치, desktop/bridges.test.cjs의 가짜) |
| 실제 TouchDesigner·Blender 앱·Ableton·Max 실행 | **안 함 — 남음** |

## 실패 종류(각 12판 = 차례 2 × 자리 6)
| 종류 | 무엇 | 결과 |
|---|---|---|
| refuse | 그 걸음을 앱 쪽에서 거절로 주입 | 12/12 rolled-back, 모든 값 원래대로 |
| real-refuse | Max에 범위 밖 5000 — **진짜 다리가 거절** | 2/2 rolled-back |
| human-before | 그 걸음 보내기 직전 사람이 그 값을 CAS 없이 바꿈 → 진짜 CAS가 거절 | 12/12 rolled-back, 사람 값은 그대로 |
| lose-applied | 실제로 보냈는데 답을 잃음 | 12/12 관찰로 "됨"을 알고 끝까지 committed |
| lose-unsent | 보내지 않고 답을 잃음 | 12/12 rolled-back(볼 수 없으면 CAS 되돌리기 거절이 알려 준 지금 값으로 "안 됨") |
| crash-sending | "보내는 중"을 적은 직후 앱 꺼짐(안 보냄) → 새 앱이 같은 기록으로 recover | 12/12 |
| crash-in-flight | 보낸 뒤 답 전에 앱 꺼짐(실제로는 적용됨) → recover | 12/12 rolled-back |
| crash-rollback | 마지막 걸음 거절 → 되돌리는 중 앱 꺼짐 → recover가 이어서 | 12/12 |
| human-during-rollback | 앞 걸음을 쓴 뒤 사람이 그 값을 바꿈 → 마지막 걸음 실패 | 12/12: 그 값은 덮지 않고 needs-person, 나머지는 원래대로 |
| undo-human | 다 된 묶음을 실행 취소하기 전에 사람이 한 값을 바꿈 | 12/12 needs-person, 사람 값 그대로 |
| undo-lose | 묶음 실행 취소의 첫 답을 잃음(실제로는 보냄) | 12/12 undone |
| commit-undo | 실패 없음 → 묶음 실행 취소 | 2/2 |
앱 꺼짐 36판 모두 다시 켠 앱이 저장된 기록만으로 찾아 복구(recovered 36/36).

## 측정 중 찾아 고친 것(코드로 — 같은 설계 안)
1. 답이 없고 관찰도 못 한 걸음의 되돌리기가 CAS로 거절되면 needs-person으로 남던 것 → 네 다리·사이드카가 거절할 때 적는 "지금 값"(`since the app saw it (now …)`)과
   앱이 받은 구조(PK-18 앱 쪽 CAS가 멈춘 경우)로 뜻을 정함.
2. 되돌리기 답을 잃고 관찰도 못 하면 같은 되돌리기를 CAS로 한 번 더(아직 우리 값일 때만 씀).
3. 다시 켠 앱의 관찰은 그 길이 생긴 뒤 받은 구조만 믿음(꺼지기 전 낡은 구조로 "안 됨"을 잘못 판단하지 않게).

## 기록해 둘 한계
- **모든 답을 잃는 통로**(되돌리기 두 번 다 답 없음) + 2초 안에 새 구조가 안 오면: 값은 맞아도 확인을 못 해 needs-person으로 남긴다(덮어쓰지 않는 쪽).
  첫 측정에서 Live·Max 3판이 이랬다(값 124/124는 그때도 일치). 지금 측정은 "첫 답만 잃음".
- 앱 쪽 CAS는 앱이 받은 구조가 사람의 최근 변경보다 낡으면 보수적으로 멈춘다(덮지 않음). 측정은 사람 변경이 구조로 올 때까지 기다린 뒤 진행.
- 꽂기·복사본·짓기 같은 구조 쓰기는 묶음 걸음에 아직 없음(값 바꾸기만). 앱 화면에서 묶음을 만드는 경로·작품 실행 취소(Ctrl+Z) 하나로 묶음을 되돌리는
  연결은 아직 없음(`externalGroups`·`appPorts`만 준비) — 화면·조작이 생기는 일이라 FIX-OR-FEATURE-01 대상.
- 측정 중 일부(17:50~18:02)는 다른 작업의 전체 검사(앱 밖 시험, 같은 고정 포트 7421~7424)와 시간이 겹쳤을 수 있다 — 마지막 측정은 그 검사가 끝난 뒤.
