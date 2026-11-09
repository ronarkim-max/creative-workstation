# PK-10-plan-form-reach — 소리로만 결과에 닿는 3D 형태의 입력 위쪽이 "결과에 아직 반영 안 됨"으로 **거짓 표시**됨 (`app/src/loop/plan.ts` — 작업자 소유 밖)

작성: 작업자 D3(PK-10) · 2026-11-09 · 발견: e2e `port.spec.ts` 구조 화면 스크린샷(test-results/pk10-port-structure.png)

## 결함(정직성)
뜯은 3D 표면을 다른 작품에 붙여 **소리에만** 이으면(표면 Energy → Audio FM Mod — PD-05와 같은 쓰임) 표면은 실제로 돈다(`SimLive.step`은 `liveFormIds` = 결과에 **닿는** 형태를 돌림, 시험 `pd05-assemble.test.ts`·`port.test.ts`).
그런데 구조 화면의 실행자 표시(`plan.ts` 86행)는 형태의 push·pulse·twist 입력 위쪽을 `resultFormIds`(= 결과 **그림 입력에 바로** 이어진 형태)로만 찾는다 → 붙인 표면의 Push 앞에 끼운 "범위 바꾸기" 식 노드(또는 바람·Mapper가 그 표면만 움직일 때)에
**"결과에 아직 반영 안 됨"** 배지가 붙는다. 실제로는 그 값이 표면 상태 → 소리로 결과에 닿는다. 같은 작품 안 PD-05에서는 Mapper가 입자에도 이어져 있어 드러나지 않았다.

## 정확한 diff
```diff
--- a/app/src/loop/plan.ts
+++ b/app/src/loop/plan.ts
@@ 20
-import { fieldSource, resultFormIds } from './form3d.ts'
+import { fieldSource, resultFormIds } from './form3d.ts'
+import { liveFormIds } from './sim-live.ts'
@@ 85-90
-  for (const id of resultFormIds(project)) {
-    set(id, 'form', '결과의 그림 입력에 이어짐 → 실제 3D 형태(표면 상태를 CPU로 계산, WebGL로 그림)')
+  const drawn = new Set(resultFormIds(project))
+  for (const id of liveFormIds(project)) {
+    set(id, 'form', drawn.has(id) ? '결과의 그림 입력에 이어짐 → 실제 3D 형태(표면 상태를 CPU로 계산, WebGL로 그림)' : '결과에 (소리 등으로) 닿음 → 실제 3D 형태가 표면 상태를 계산(그림에는 안 그림)')
```
(`sim-live.ts`가 `plan.ts`를 import하지 않는지 확인 필요 — 지금은 안 함. 고리가 생기면 `reachesResult`를 control-graph 쪽으로 옮기거나 같은 판정을 plan.ts에 둠.)

## 시험(제안)
`plan.test.ts`에: 작품 1 + 표면만 뜯어 B에 붙이고 Energy → FM mod만 이은 작품(port.test.ts와 같은 준비) → `plan(after)`에서 붙인 표면 Push 위쪽 노드의 executors에 'form'이 있고 why에 "결과에 아직 반영 안 됨"이 없음.
e2e `port.spec.ts`: `await expect(page.locator('.react-flow__node', { hasText: '범위 바꾸기 · Mapper → Push' }).locator('.coverage-badge')).toHaveCount(0)`.

반영(I2, 2026-11-09): `plan.ts` 형태 실행자 판정을 `resultFormIds` → `liveFormIds`(sim-live.ts, 순환 import 없음 확인)로, 그림에 안 그리는 형태는 "(그림에는 안 그림)"이라고 말함 — 요청 diff 그대로 · 시험: `plan.test.ts` "PK-10 소리로만 결과에 닿는 3D 형태 — 그 입력 위쪽도 실행자 form"(고치기 전 실패 확인) · e2e `app/e2e/port-mount.spec.ts`(붙인 표면과 그 Push 앞 범위 바꾸기 노드에 `.coverage-badge` 0 — plan.ts를 되돌리면 실패 확인).
