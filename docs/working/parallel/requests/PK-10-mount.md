# PK-10-mount — 조각 작업대 이식 미리 보기에 **작품 B의 결과 화면 기록**을 넘기기 (`app/src/app/App.tsx`·`app/src/app/loop-ui.tsx` — 총괄 소유)

작성: 작업자 D3(PK-10) · 2026-11-09 · 이 변경 없이도 이식 전체(계획·Mapping·미리 보기·붙이기·실행 취소)는 **이미 동작**한다(e2e `port.spec.ts` 통과). 이 요청은 미리 보기의 정확도만 올린다.

## 무엇을(정확한 diff — 두 줄 + 한 줄)
```diff
--- a/app/src/app/loop-ui.tsx
+++ b/app/src/app/loop-ui.tsx
@@ export function LibraryDrawer({ …, project, onInvent, targets = [] }: { …
-export function LibraryDrawer({ library, onClose, onNotice, onPlug, onPreview, onRestart, onPlugExternal, onPasteRule, onPasteScene, onPasteFragment, onAssembleFragment, project, onInvent, targets = [] }: { library: ReturnType<typeof useLibrary>; …
+export function LibraryDrawer({ library, onClose, onNotice, onPlug, onPreview, onRestart, onPlugExternal, onPasteRule, onPasteScene, onPasteFragment, onAssembleFragment, project, onInvent, targets = [], recorder }: { library: ReturnType<typeof useLibrary>; /** PK-10: 지금 작품 결과 화면의 궤적 기록기(이식 미리 보기가 B의 실제 바퀴·바깥 입력으로) */ recorder?: TrajectoryRecorder | null; …
@@ 261 (FragmentBench)
-    {bench && bench.object && <FragmentBench key={bench.id} item={bench} onClose={() => setBench(null)} … {...(project ? { project } : {})} … />}
+    {bench && bench.object && <FragmentBench key={bench.id} item={bench} onClose={() => setBench(null)} … {...(project ? { project } : {})} recorder={recorder ?? null} … />}
@@ import
+import type { TrajectoryRecorder } from '../loop/trajectory.ts'

--- a/app/src/app/App.tsx
+++ b/app/src/app/App.tsx
@@ 785 <LibraryDrawer …
-        {libraryOpen && <LibraryDrawer library={library} … project={snapshot.document} targets={plugTargets(snapshot.document)} …
+        {libraryOpen && <LibraryDrawer library={library} … project={snapshot.document} recorder={simLive.recorder instanceof TrajectoryRecorder ? simLive.recorder : null} targets={plugTargets(snapshot.document)} …
```
(`TrajectoryRecorder`는 App.tsx에 이미 import돼 있음 — PK-09-mount.)

## 왜
스펙 §20 PK-10 "재생 시간과 데이터가 연결된 결과 차이" · §12.3 MAP-02 "관찰 범위". 지금은 B의 출력 범위를 **앱 안에서 B를 A 기록과 같은 시각·간격으로 돌려** 잰다 — B의 바깥 입력(Live·MIDI·센서)은 그때 0으로 치고 그렇다고 경고한다.
기록기를 넘기면 `environmentOf(recorder, B)`(port-run.ts)가 B 결과 화면의 **실제 바퀴 시각·간격·바깥 입력 받은 그대로**(최근 10초, 끊김 없는 구간)를 써서 관찰 범위·미리 보기를 만든다(새로 계산하지 않음 — DEDUP).
작업대 화면에 "범위는 작품 B의 결과 화면 기록 …초로 잼"이 뜨면 붙은 것.

## 시험
- unit: `port.test.ts` "B 결과 화면 기록이 있으면 그 바퀴(실제 간격)로 B를 돌림"(이미 PASS — environmentOf·planPort·comparePort가 env를 씀).
- 붙인 뒤(총괄): e2e `port.spec.ts`의 `toContainText('기준선: A 기록')` 다음 줄에 `await expect(asm).toContainText('작품 B의 결과 화면 기록')` 한 줄을 더하면 확인됨.

## 위험
없음(읽기만 — 기록기는 결과 바퀴가 이미 쓰는 것, 작업대는 그 배열을 읽기만 함). 작업대를 여는 순간 10초 분량(약 600바퀴) 배열을 복사 → 이 기계 1ms 안팎.

반영(I2, 2026-11-09): `App.tsx` → `LibraryDrawer`(`recorder` prop, `loop-ui.tsx`) → `FragmentBench`로 `simLive.recorder`(TrajectoryRecorder일 때만, 아니면 null) 전달 — 요청 diff 그대로 · 시험: 새 e2e `app/e2e/port-mount.spec.ts`(작업대가 "작품 B의 결과 화면 기록"으로 잼·"B를 앱 안에서 미리 돌림" 아님 — App.tsx 고침을 되돌리면 실패 확인). `port.spec.ts`(D3)는 고치지 않음.
