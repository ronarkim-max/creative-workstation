# PK-11-state — 버전을 오갈 때 **보기마다 상태**(상태 단위 부분 채택) (`app/src/app/App.tsx` — 총괄 소유)

작성: 작업자 D4(PK-11) · 2026-11-09 · **총괄 판단 필요(화면 동작이 바뀜)** — 사용자 확인이 필요한지 아래 "질문"에.

**상태(2026-11-09 18시):** 사용자 14:3x "떠날 때 상태"(STATE-SWITCH-01) → 총괄이 App.tsx 이 diff 범위를 위임 → 브랜치 `claude/state-switch-timeline`에서 구현(보고 `pk-reports/PK-11.md` "STATE-SWITCH-01 · TIMELINE-EDIT-01" 절). 구현에서 바뀐 점: 돌아올 때 기록으로 다시 뽑지 않고 **보기마다 장부 객체를 맡아 다시 꽂음**(난수 되감기 예산 때문에 오래 돌면 "일부만"이 되던 것을 시험이 찾음).

## 찾은 것(결함 후보 — 원본 보호)
결과 화면의 상태 장부(`SimLive`)는 앱에 **하나**다(App.tsx:184). 버전을 보면 같은 장부가 버전 작품을 돌리고, 원래로 돌아오면 같은 열쇠(입자 수·seed 등)의 노드는 **버전에서 돈 상태(입자 자리·방향·표면·위상)에서 말없이 이어진다**.
즉 사람이 상태를 고르지 않았는데 원래 작품의 실행 상태가 버전 것으로 바뀐다. 작품 문서는 안 바뀌므로 실행 취소로도 되돌릴 수 없다.
(같은 이유로 버전에 들어갈 때도 버전은 원래의 지금 상태에서 시작 — 이것은 "같은 순간에서 다른 법칙"이라 창작에 쓸모 있음 — 이 요청은 들어갈 때 동작을 바꾸지 않는다: 버전에 처음 들어가면 적어 둔 것이 없어 지금 상태 그대로.)

## 무엇을(diff — chooseVersion 한 곳 + 상태 하나)
```diff
--- a/app/src/app/App.tsx
+++ b/app/src/app/App.tsx
@@ import
+import { StateShelf } from '../loop/adopt-state.ts'
@@ 184 근처
+  const [stateShelf] = useState(() => new StateShelf()) // PK-11: 보기(원래/버전)마다 결과 화면 상태를 적어 둠
@@ 550 const chooseVersion = (v: Version | null) => {
     if (store.getSnapshot().gesture) { setError('조절을 끝낸 뒤 버전을 바꿔 주세요.'); return }
+    const fromId = mode === 'b' && activeVersion ? activeVersion.id : 'original', toId = v ? v.id : 'original'
+    if (fromId !== toId) {
+      stateShelf.leave(fromId, simLive, store.getSnapshot().document)
+      const toDoc = v ? v.experiment.store.getSnapshot().document : original.getSnapshot().document
+      const r = stateShelf.arrive(toId, simLive, toDoc, carryState.current)   // carryState: 아래 "상태 가져가기" 고른 노드
+      carryState.current = new Set()
+      const off = r.filter((x) => x.result === 'partial' || (x.from === 'fresh' && x.why !== '식 상태는 다시 넣지 않음(첫 바퀴에 생김)'))
+      if (off.length) notify(`돌아온 보기의 상태 일부를 그대로 되살리지 못했어요: ${off.map((x) => x.why).join(' · ')}`.slice(0, 200))
+    }
     if (!v) { setMode('a'); setSideBySide(false); return }
```
그리고 BringSection(adopt-ui.tsx, 내 파일)에 "이 버전의 지금 상태도 원래로 가져가기"(노드마다 체크)를 붙여 `carryState`(App ref)에 넣는 prop `onCarryState?: (ids: NodeId[]) => void` — 이 요청이 승인되면 내가 adopt-ui 쪽을 붙인다(App에는 `const carryState = useRef<Set<string>>(new Set())`와 `onCarryState={(ids) => { carryState.current = new Set(ids) }}` 두 줄).
되돌리기: 상태는 문서가 아니라 실행 취소 대상이 아님(CW-501 "지금 한 번만"과 같은 종류) → `stateShelf.undoCarry('original', simLive)`를 "상태 가져가기 되돌리기" 단추로(같은 PR에서 adopt-ui).

## 시험
- unit: `adopt.test.ts` "원래 → 버전 → 원래: 고르지 않으면 원래의 떠날 때 상태로 돌아옴 · 고른 노드만 버전 상태를 가져감 · 되돌리기"(PASS — 반올림 없이 비트까지 같음).
- 붙인 뒤: e2e — 원래 10초 → 버전 3초(값 바꿈) → 원래로: 결과 캔버스 입자 자리(data 속성 또는 `stateResults`)가 떠날 때와 같음 · 상태 가져가기 고르면 버전 것.

## 질문(총괄 → 필요하면 사용자)
- **STATE-SWITCH-Q(권장: 위 diff):** 원래로 돌아올 때 원래는 "떠날 때 상태에서 이어감"(권장 — 원본 보호, 버전에서 돈 상태는 사람이 고를 때만 들어옴) vs "지금처럼 버전에서 돈 상태에서 이어감"(한 장부, 바뀌지 않음). 떠나 있는 동안 원래는 멈춰 있던 셈 — 시간은 흐르지 않음(그렇다고 적음).
  권장 이유: AGENTS "원본 보호·부분 채택" · 이 PK 종료 조건 "원하는 것만 변화". 창작 가능성은 줄지 않음(가져가기로 지금 동작도 고를 수 있음).

## 위험
보기 바꿀 때 상태 복사(입자 300 × 3 배열 + 표면) — 이 기계 1ms 안팎. 난수 위치 되살리기는 `LIVE_RNG_BUDGET` 안에서만(넘으면 "일부만" 알림 — 숨기지 않음).
