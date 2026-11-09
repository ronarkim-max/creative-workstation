# PK-09-mount — 결과 화면 장부에 궤적 기록기를 붙이고, 뜯을 때 궤적을 함께 담기 (`app/src/app/App.tsx` — 총괄 소유)

작성: 작업자 D2(PK-09) · 2026-11-09

## 무엇을(정확한 diff)
```diff
--- a/app/src/app/App.tsx
+++ b/app/src/app/App.tsx
@@ import
+import { TrajectoryRecorder, tearTrajectory } from '../loop/trajectory.ts'
+import { tapStoreOf } from '../loop/audio-selection.ts'   // 이미 import돼 있으면 생략
@@ 181
-  const [simLive] = useState(() => new SimLive()) // P5: …
+  const [simLive] = useState(() => { const s = new SimLive(); s.recorder = new TrajectoryRecorder(); return s }) // P5 + PK-09: 결과 바퀴가 한 계산을 바퀴마다 기록(고리 30초·체크포인트 1초)
@@ tear(): cutFragment 바로 뒤
     const frag = cutFragment(doc, rules.producers, rules.ruleNodes, included, choice, committed.revision, simLive)
+    // PK-09: 경계 궤적(소켓 원래 입력·상태 슬롯 기록·원래 출력·시계·effect) — Closure 밖 독립 기록, Closure 소켓에는 참조(해시)만
+    const traj = tearTrajectory(simLive, doc, frag, { seconds: 10, revision: committed.revision, store: tapStoreOf(voice) })
@@ object: { … }
-        closure: frag.closure, ...(choice.cutOut.length ? …
+        closure: traj?.closure ?? frag.closure, ...(traj ? { trajectory: traj.trajectory } : {}), ...(choice.cutOut.length ? …
```
(`tapStoreOf`는 붙이지 않고 같은 저장을 돌려줌 — 소리 탭이 없으면 store가 비어 소리 궤적만 빠짐.)

## 왜
스펙 §20 PK-09 종료 조건 "조각을 단독 실행할 때 원래 출력의 정확 재현 가능/불가능 구간을 수치·증거 등급으로" — 기록기가 결과 바퀴에 붙어 있지 않으면 실제 화면에서 뜯은 조각에는 궤적이 없고,
조각 작업대는 "기록이 없어 미검증"만 말한다(지금 상태). 기록은 SimLive.step이 **이미 계산한 값**을 받아 적기만 함(DEDUP — 다시 계산하지 않음).

## 비용(이 기계 Node 측정 — 보고서 PK-09.md "성능")
작품 1(입자 300 + 3D 표면 + 발진기 48) 결과 바퀴 한 번에 기록 추가 비용은 보고서 표 참조. 메모리: 고리 30초 × 60fps 바퀴 + 체크포인트 31개(입자 300×3 + 표면 2×꼭짓점).

## 바꾸지 않으면
궤적·재현 검사·"원래 입력으로 구동"은 시험(E1)과 소리 구간 뜯기(audio-select — 이미 붙음)에서만 동작. 결과 화면 물체 뜯기는 예전처럼(궤적 없음 = 작업대가 미검증이라고 말함).

## 시험
`app/src/loop/trajectory.test.ts`(tearTrajectory 경로 그대로) · 붙인 뒤 e2e(총괄): 결과에서 표면 고르기 → 뜯기 → 라이브러리에서 펼치기 → 돌려 보기 → `[data-testid=bench-fidelity] li[data-worst]`가 보임.

승인(총괄 2026-11-09): mount 반영(App.tsx: SimLive.recorder · tear에서 tearTrajectory · 라이브러리 trajectory 칸) + e2e `trajectory-mount.spec.ts`(결과에서 뜯은 3D 표면이 작업대에서 전 구간 EXACT).
