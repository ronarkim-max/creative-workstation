# Codex 한도로 대신한 Claude 독립 검토 — W1-visual 9차 (claude/ui-r5 666c9c08)

- 날짜: 2026-12-02 · 검토자: Claude(서브에이전트, 구현·수정 안 함 — 판정만) · Codex가 12-04까지 사용 한도라 대신함
- 대상: `git show 666c9c08`(ui-r5에 이미 합쳐짐) — `app/src/app/gn-measured.ts` `useMeasuredDims`의 `record` · `gn-measured-hook.test.tsx` 시험 2개 · RT_VIEW_CONTRACT 문서 7줄
- 읽은 원문: REVIEW_CODEX_W1_VISUAL_8.md answer 전문 · `RT_VIEW_CONTRACT_20261122.md` 'Codex 8차 고침' 절 · `gn-measured.ts` 전체 · `blend-node-graph.tsx:95~115`(record를 부르는 곳 — React Flow `onNodesChange`의 dimensions)
- 돌린 것(origin/claude/ui-r5 = 666c9c08 임시 worktree): `npx vitest run src/app/gn-measured-hook.test.tsx src/app/gn-measured.test.ts` → **6개 통과**. 고치기 전 `gn-measured.ts`(666c9c08^)로 바꿔 끼우면 새 시험 **2개 실패**(고치기 전 실패 확인). 덧붙여 /tmp 시험(저장소에 넣지 않음, 돌린 뒤 지움) 1개 통과 — 아래 ABA

## 판정: **PASS**

## 8차 지적 대조
- 8차 P2(옛 렌더의 record가 늦게 불리면 지금 그래프 기억을 지움): **해소.** `record`는 이제 지금 상태 `o`를 바탕으로만 고친다 — `o.graph !== graph`(다른 그래프의 record)면 `o`를 그대로 돌려주고(무시), graph·boxes를 클로저 값으로 덮어쓰지 않는다(`{ ...o, m }`). 8차 재현 그대로(G1 record 쥠 → G2에서 B 잼 → 옛 record 부름) 시험 1이 막는다.
- 8차 "측정의 소속도 확인해야 한다"(같은 그래프의 옛 목록): **해소.** `o.boxes !== boxes`면 그 측정 때 모양(`boxShape` — 클로저의 boxes)과 지금 모양이 같은 노드의 측정만 받고, 정리는 지금 목록 `o.boxes`로 한다 → 지금 목록에만 있는 노드의 기억(C)이 지워지지 않고, 모양이 바뀐 노드(B)에 옛 크기가 붙지 않는다(시험 2).

## 늦은 record의 소속 확인이 충분한가
충분하다고 본다. 남는 경우를 돌려 봤다.
- **ABA(G1 → G2 → G1, 새 목록)**: 첫 G1 렌더의 record가 돌아온 G1에서 늦게 불리면 `o.graph === graph`라 그래프 검사는 통과하지만, 목록이 다르므로 모양 검사로 걸러짐. /tmp 시험: 지금 잰 C 그대로 · 같은 모양 A만 받음 · 지금 목록에 없는 B 버림 → 통과. 같은 모양이면 상자 크기가 같다는 것이 이 파일의 전제(5차 이후 그대로)라 받아도 틀린 크기가 아님.
- 같은 목록 참조(`o.boxes === boxes`): `lay`가 `useMemo(() => gnLayout(group), [group])`이라 같은 참조면 같은 배치 — 걸러낼 것이 없음.
- 무시된 record의 결과는 기억 하나가 빠지는 것뿐(다음에 React Flow가 다시 잼) — 화면 숨김이나 데이터 손실로 이어지지 않음.

## 기록할 것(결함 아님)
- 그래프 소속을 이름(`group.name`)으로 본다. 이름이 같은 다른 그래프(지우고 같은 이름으로 다시 만듦)는 모양 검사에만 기댄다 — 위 전제(같은 모양 = 같은 크기)에서는 맞음.
- 같은 모양이어도 값 글 길이로 크기가 달라지는 경우는 6차부터의 ASSUMPTION 그대로(React Flow ResizeObserver가 다시 잼).
- 시험은 훅 단위다. 실제 React Flow가 옛 콜백을 늦게 부르는지·StrictMode는 이번에도 확인하지 않음(8차 불확실성 그대로).

## Philosophy fit
화면 측정 기억 안쪽만 바뀜 — 원본·사람 편집·Undo 길은 건드리지 않음. 줄인 것 없음.
