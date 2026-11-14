# PK-11-mount — 이것만 가져오기(부분 채택)에 **지금 원래 작품**을 넘기기 (`app/src/app/App.tsx` — 총괄 소유, 지금 I2가 잠시 맡음)

작성: 작업자 D4(PK-11) · 2026-11-09 · 이 변경 없이도 부분 채택(값·식·이름·노드·연결·궤적 구간 고르기 · 채택 전후 비교 · 원래로 가져오기 · 실행 취소 1번)은 **이미 동작**한다(e2e `adopt.spec.ts`).
이 요청은 두 가지를 정확하게 만든다: ① 3-way(원래에서도 바뀐 것을 항목마다 충돌로 미리 보임 · 원래에 없는 노드 — 다른 부모 버전에서 생긴 것 — 를 더하기) ② 채택 전후 비교의 "채택 전" = **지금** 원래(없으면 갈라질 때 원래 — 화면에 그렇다고 씀).

## 무엇을(정확한 diff — 두 곳)
```diff
--- a/app/src/app/App.tsx
+++ b/app/src/app/App.tsx
@@ 569 const bring = (picks: PickedItem[], confirm: boolean): BringResult => {
-    const made = proposalFromPicks(activeVersion, picks, `이것만 가져오기: ${names.length > 80 ? `${names.slice(0, 80)}…` : names}`)
+    const made = proposalFromPicks(activeVersion, picks, `이것만 가져오기: ${names.length > 80 ? `${names.slice(0, 80)}…` : names}`, original.getCommittedState())
@@ 774 <ObjectPanel … version={mode === 'b' && activeVersion ? activeVersion : undefined} onBring={bring} />
-        … version={mode === 'b' && activeVersion ? activeVersion : undefined} onBring={bring} />}
+        … version={mode === 'b' && activeVersion ? activeVersion : undefined} onBring={bring} {...(mode === 'b' && activeVersion ? { original: original.getSnapshot().document } : {})} />}
```
- `proposalFromPicks`의 4번째 인자(`on?: CommandState`)는 이 PR에서 더함(branch.ts) — 주면 지금 원래 위에서 검사·제안(기존 `applyProposal` 그대로: 제안 뒤 원래가 또 바뀌면 확인).
- 덮어쓰기 확인: 3-way를 알면 `BringSection`(adopt-ui.tsx)이 가져오기 **전에** 충돌 항목을 묻는다(App의 `moved` 확인과 같은 글 "원래 작품에서도 그새 바뀐 값이 있어요: … 덮어쓸까요?") → 기존 e2e `loop.spec.ts:1868` 글·흐름 그대로.
- `original.getSnapshot().document`: ObjectPanel은 App 렌더마다 다시 그려지므로 구독 추가 없음(원래 작품은 버전 화면에서 바뀌지 않음 — 바뀌는 길은 가져오기·합치기뿐이고 그때 App이 다시 그림).

## 왜
스펙 §20 PK-11 "버전 변경 diff와 필요한 dependency closure, partial adoption" · 시험 "다른 parent·child 버전의 부분 선택" · BRANCH-01 "3-way … 충돌은 나란히".
지금(요청 전) 화면은 갈라질 때와 버전만 비교한다 → 자식 버전(버전에서 다시 갈라진 것)에서 부모가 만든 노드의 값을 고쳤으면, 원래에 그 노드가 없어 가져올 때 "지금 원래 작품에 넣어 보니 안 돼요" 오류로 끝난다(지어내지는 않지만 할 수 없음).
요청 뒤에는 그 노드가 "원래 작품에 없는 노드 — 갈라진 쪽(부모 버전)에서 생겼어요" 더하기 항목(+필수 표시)으로 나와 가져올 수 있다(unit `adopt.test.ts` "다른 parent·child 버전").

## 시험
- unit: `adopt.test.ts`(13) — 4번째 인자 길·3-way·자식 버전·실행 취소 1번 = 원래 그대로(serializeProject 같음) PASS.
- jsdom: `adopt-ui.test.tsx`(4) — `original`을 준 화면: 충돌 줄 "원래도 바뀜: 0.300" · 가져오기 전 확인 · 그래도 가져오기 = 고른 그대로 PASS.
- **이 worktree에서 임시로 붙여 돌림(되돌림):** `adopt.spec.ts` + `loop.spec.ts` "이것만 가져오기" **2 passed**(로컬 Chromium 1243, flock) — 처음엔 3-way로 가져오면 항목이 사라지며 결과 글도 사라져 실패 → adopt-ui.tsx에서 고침.
- 붙인 뒤(총괄): e2e `loop.spec.ts:1868`(이것만 가져오기 — 원래에서도 바뀐 값 확인)과 `adopt.spec.ts` 다시. `adopt.spec.ts`의 `data-against`가 `original`로 바뀜(지금 시험은 그 값을 보지 않음).

## 위험
작음. 가져오기 제안의 기준이 "갈라질 때 작품"에서 "지금 원래"로 바뀜 — 실제로 넣는 곳(원래 작품)과 같아져 오히려 정확. 옛 길(4번째 인자 없음)은 그대로 남아 다른 호출(시험 `p6.test.ts`)은 안 바뀜.

반영(총괄 2026-11-09): 두 곳 그대로.
