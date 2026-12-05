# Codex 독립 검토 8차 — W1 시각(7차 FAIL 고침)

- **consultation_id: 829776d3-494c-49a1-b107-ec1762d96c63(새 대화)** · conversation_label "Renat W1-visual 독립 검토 (8차 · 새 대화)" · 2026-11-27
- **새 대화로 이어 감(정직하게):** 1~7차를 검토한 앞 대화 dedd36ec-de27-4655-b9c6-62f36a580d28이 턴 상한(8/8, `spend_limit_reached`)에 걸렸다. 총괄 지시에 따라 상한은 올리지 않고 새 consultation을 열었다. 이 사실을 prompt에 밝혔고, 앞 대화의 기억이 없으므로 1~7차 판정 요지를 자료①로 넣었다.
- 중계: Claude 서브에이전트(REVIEW_RELAY.md — 코드 안 고침, 판정 바꾸지 않음) · orchestrator_consult capability=review · target=codex(model gpt-6-astra, model_verified true) · source_mode=document
- 대상(고유 변경만): claude/w1-visual2 40091a10(3ca602f8 뒤 — 그 사이 ui-r5 병합 몫은 뺌).
- 자료: ① 1~7차 판정 요지(REVIEW_CODEX_W1_VISUAL.md ~ _7.md를 중계자가 요약 — 7차 지적은 요지를 자세히) ② RT_VIEW_CONTRACT_20261122.md(40091a10) 'Codex 7차 고침' 절 전문 ③ `git show -U2 40091a10 -- app/`(aria-label 등 바뀌지 않은 줄 일부를 '...'로 줄임) ④ gn-measured.ts의 boxShape·measuredFor·recordMeasured 전문(바뀌지 않음 — 새 훅이 씀). 보내지 않음: blend-node-graph.tsx 전체 본문(lay 계산) · 실행 로그.
- 꼭 물은 것: 7차 P2 해소 · 훅 안전성(렌더 중 조건부 setSt · record가 클로저의 graph·boxes를 쓰는 것 · lay.boxes 참조 · StrictMode) · 새 renderHook 시험이 옛 길에서 실패하는 구조인지 · e2e 주석 정정의 정직성 · 새 결함 · 종합 PASS/FAIL.
- 사용량: prompt 14,759 · completion 2,065 토큰 · 약 71초

## answer (원문)

综合判定：FAIL

1. 7차 P2 수정 — PASS
`app/src/app/gn-measured.ts`, `useMeasuredDims`의 조건부 `setSt(cur)` 부분: graph·boxes·측정값을 하나의 상태로 바꾸며, 이름이 다르면 반드시 `{}`에서 정리한다. 이전처럼 두 setDims가 서로 덮는 경로가 없다. G1의 A·B에서 G2의 A·C로 동시에 바꾸더라도 옛 A 측정값은 넘어가지 않는다. 보고 내용과 코드가 일치한다.[자료②③④]

2. 훅 안전성 — FAIL(P2: 과거 record 호출이 현재 측정 기억을 지움)
위 파일의 `record` 함수형 갱신은 최신 상태 o를 받지만, 갱신 결과의 graph·boxes는 호출된 함수의 클로저에서 가져온다. 따라서 오래된 record를 호출하면 상태를 과거 그래프 것으로 되돌릴 수 있다.

재현 시나리오:
- G1을 렌더하고 `oldRecord = result.current.record`를 보관한다.
- G2로 rerender한 뒤 현재 record로 G2의 B를 측정한다. dims에 B가 존재한다.
- `act(() => oldRecord([{ id: 'A', width: 140, height: 80 }]))`를 호출한다.
- updater는 o.graph가 G2이고 클로저 graph가 G1이므로 빈 기억에서 G1 측정을 기록한다.
- 현재 props인 G2로 다시 렌더하면서 이름 불일치로 기억을 비운다. 이미 확보한 G2의 B 측정값까지 사라진다.

이는 과거 측정값이 G2에 그대로 남는 문제와는 다르지만, 늦은 호출이 현재 그래프의 정상 기억을 지우는 결함이다. 실제 React Flow에서 과거 콜백이 호출되는지는 제공 자료만으로 확정할 수 없다. 위 재현은 훅 자체에서 가능하며, 화면 발생 가능성과는 구분한다.[자료③]

같은 그래프에서도 과거 boxes를 쓰는 콜백은 최신 목록에만 있는 노드의 기억을 정리 과정에서 삭제할 수 있다. 현재 목록으로 재정리해도 삭제된 측정값은 복구되지 않는다.[자료③④]

수정 방향은 과거 그래프·목록에 속한 콜백을 식별해 무시하는 것이다. 단순히 최신 boxes로 기록하면 과거 측정치를 새 모양에 붙일 수 있으므로 측정의 소속도 확인해야 한다.

조건부 렌더 갱신 자체는 graph·boxes가 안정되면 다음 렌더에서 조건이 해제되는 구조다. 반대로 lay.boxes가 재렌더마다 새 배열이면 계속 setSt를 요청한다. 내용이 같을 때 recordMeasured는 기존 측정 객체를 보존하므로, 배열 참조 변경만으로 측정값이 사라지는 구조는 아니다. 실제 반복 가능성과 StrictMode 동작은 아래 불확실성으로 남긴다.[자료③④]

3. 새 renderHook 시험 — PASS(검증 범위 한정)
`app/src/app/gn-measured-hook.test.tsx`의 첫 시험은 먼저 측정값 존재를 확인하고, 같은 id·같은 모양을 포함한 다른 그래프로 전환한 뒤 빈 기억을 단언한다. 처음부터 비어 있어서 통과하는 시험이 아니다. 옛 두 setDims 경로를 그대로 적용하면 뒤의 정리가 'Group Input'을 남기므로 실패한다는 설명도 구조상 맞다.[자료①③]

두 번째 시험은 측정 알림 없이 노드를 삭제하고 기억 제거를 확인한다. 새 배열이지만 내용이 같을 때 측정 객체의 동일성도 확인한다. 다만 두 시험 모두 과거 record 호출, StrictMode, GnGraph의 lay 계산을 검증하지 않는다. 옛 구현에서 실제로 시험을 실행해 실패했다는 사실은 로그가 없어 독립 확인할 수 없다.[자료②③]

4. e2e 주석·제목 정정 — PASS
`app/e2e/blend-gn-graph.spec.ts:90` 및 `:109` 부근: 전역 생성자 교체가 이후 생성되는 관찰자에만 적용된다고 범위를 좁히고, 기존 관찰자의 알림은 막지 않는다고 명시했다. 실제 조작과 설명이 일치한다. 6개에서 5개로 줄어드는 단언은 삭제 후 기억 정리를 확인하지만, 모든 측정 알림이 차단됐다는 증거는 아니다. 수정된 설명은 이 한계를 인정한다.[자료③]

5. 회귀·철학 — PASS(제공 변경 범위)
`app/src/app/blend-node-graph.tsx:97`·`:109` 부근의 변경은 화면 측정 기억을 훅으로 옮기는 것이다. 제공 diff에는 원본 저장·사람 편집·Undo를 축소하는 변경이 없다. e2e 설명도 실제 검증 범위에 맞게 정정했다. 다만 2번의 기억 소실은 측정 기억으로 해결하려던 숨김 현상에 대한 방어를 약화시킬 수 있으며, 실제 화면 재발은 확인되지 않았다.[자료①③]

새 결함은 2번의 과거 record 호출에 따른 현재 기억 손실이다. 이를 막고 위 재현을 시험에 추가하기 전에는 훅 안전성까지 포함한 승인을 줄 수 없다. 신규 파일은 제공 diff에 정확한 줄 번호가 없어 함수·시험 이름으로 위치를 표시했다.

FAIL

## assumptions (원문)
- 검토 범위는 제공된 40091a10 변경과 자료①~④이며, 이전 차수 전체를 다시 승인하는 검토가 아니다.
- 과거 record 호출 재현은 반환된 함수를 보관했다가 호출하는 훅 수준의 시나리오다. 실제 React Flow에서 그런 호출이 발생한다고 가정하지 않는다.

## uncertainties (원문)
- blend-node-graph.tsx의 lay 계산 본문이 없어 내부 상태 갱신 시 lay.boxes 참조가 안정적으로 유지되는지 확인할 수 없다. 매 렌더 새 참조라면 조건부 상태 갱신이 반복될 위험이 있다.
- React Flow의 콜백·관찰자 정리 구현이 제공되지 않아 그래프나 목록 전환 후 과거 record가 실제 화면에서 호출될 수 있는지 확인할 수 없다.
- StrictMode 및 중단·폐기 렌더 시험이 제공되지 않았다. 새 측정 훅에서 ref 기반 동기화는 제거됐지만 해당 환경의 안전성을 실행 결과로 확인하지 못했다.
- tsc, 단위 21개, e2e 6개, check:changed 통과 및 기존 구현의 회귀 시험 실패는 자료②의 보고이며 실행 로그로 확인하지 못했다.
- 전체 컴포넌트와 저장·Undo 경로가 제공되지 않아 해당 기능 전체의 회귀 부재는 확인할 수 없다.
- 늦은 record로 측정 기억이 사라진 뒤 실제 visibility:hidden 현상이 재발하는지는 제공 자료만으로 확정할 수 없다.

## follow_up_questions
(없음)

## 중계자 메모(판정 바꾸지 않음)
- 답 첫머리 "综合判定"은 Codex 원문에 섞인 한자 그대로 옮김(뜻: 종합 판정).
- 새 대화라 앞 7차까지의 원문 기억이 없음 — Codex 판단은 중계자가 넣은 1~7차 요지에 기댐(입력 토큰 14,759로 앞 대화보다 훨씬 작음).
- 실제 줄(40091a10, 중계자 `grep -n`): gn-measured.ts useMeasuredDims :40 · 렌더 중 조건부 setSt(cur) :43 · record가 클로저의 graph·boxes로 상태를 씀 :44.
- 남은 P2 하나: 옛 렌더의 record(옛 graph·boxes를 쥔 함수)가 늦게 불리면 상태를 옛 그래프로 되돌리고, 다음 렌더가 이름 불일치로 비워 지금 그래프의 측정까지 잃음(같은 그래프에서도 옛 boxes로 정리하면 새 노드 기억이 지워짐). 실제 React Flow가 옛 콜백을 부르는지는 미확인 — 훅 수준 재현. 7차 P2 해소 · renderHook 시험 · e2e 주석 정정은 PASS.
