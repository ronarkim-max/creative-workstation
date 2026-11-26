# Codex 독립 검토 7차 — W1 시각(6차 FAIL 고침)

- consultation_id: dedd36ec-de27-4655-b9c6-62f36a580d28(1~6차 이어감) · conversation_label "Renat W1-visual 독립 검토" · 2026-11-27
- 중계: Claude 서브에이전트(REVIEW_RELAY.md — 코드 안 고침, 판정 바꾸지 않음) · orchestrator_consult capability=review · target=codex(model gpt-6-astra, model_verified true) · source_mode=document
- 대상(고유 변경만): claude/w1-visual2 3ca602f8(6d857445 뒤 — 그 사이 ui-r5 병합 몫은 뺌).
- 자료: ① REVIEW_CODEX_W1_VISUAL_6.md 지적 요지(같은 대화에 원문이 있어 요지로 줄였다고 적음) ② RT_VIEW_CONTRACT_20261122.md(3ca602f8) 'Codex 6차 고침' 절 전문 ③ `git show -U2 3ca602f8 -- app/`(aria-label·ReactFlow 속성 일부는 '...'로 줄임). 보내지 않음: blend-node-graph.tsx 전체 본문 · e2e 도우미 · 실행 로그.
- 꼭 물은 것: 측정 없는 삭제 경로 해소와 렌더 중 setDims 안전성 · 새 e2e(ResizeObserver 바꿔 끼우기)가 컴포넌트 길을 실제로 시험하는지 · 그래프 전환·editable·한계 기록의 정직성 · 새 결함 · 종합 PASS/FAIL.
- 사용량: prompt 664,160 · completion 18,114 토큰 · 약 56초

## answer (원문)

FAIL

측정 이벤트 없는 삭제 경로는 고쳐졌지만, 새 정리 코드가 그래프 이름 변경 시의 전체 초기화를 덮어쓸 수 있습니다. 잔여 P2입니다.

1. 측정 이벤트 없는 삭제 — PASS(일반적인 커밋 경로)

`blend-node-graph.tsx` 약 102~105행은 lay 참조가 바뀌면 dimensions 이벤트와 무관하게 recordMeasured를 실행합니다. A·B에서 B를 삭제하면 현재 boxes에 없는 B가 제거됩니다. kept가 dims와 다를 때만 갱신하므로 같은 입력에 대한 무조건적인 렌더 반복은 보이지 않습니다.

다만 lay가 관련 변경마다 새 참조를 제공한다는 전제는 전체 계산 코드가 없어 독립 확인하지 못했습니다.

2. 새 결함 — FAIL, P2: 그래프 전환 초기화를 뒤의 setDims가 덮음

근거: 같은 렌더 안의 약 101행 `setDims({})`와 약 105행 `setDims(kept)`입니다. 두 번째 계산은 초기화 이전 렌더의 dims를 사용합니다.

재현:
- 그래프 G1에 측정된 A·B가 있습니다.
- 같은 GnGraph 인스턴스에서 이름이 다른 G2로 바꿉니다. G2에는 같은 id·같은 boxShape의 A와 새 C가 있습니다.
- 이름 변경 분기가 빈 Map을 예약합니다.
- lay 변경 분기는 이전 A·B를 정리해 A만 남긴 Map을 만들고, 이것도 예약합니다.
- 뒤의 교체 갱신으로 A의 이전 측정값이 남습니다. 다음 렌더에서는 seen과 seenLay가 이미 갱신돼 다시 초기화하지 않습니다.

따라서 자료②의 '이름이 바뀌면 통째로 비움'과 실제 코드가 일치하지 않습니다. 이름 변경과 같은 그래프 내 정리를 상호 배타적으로 처리하거나, 그래프 식별자와 측정값을 하나의 상태 전환으로 갱신해야 합니다. 새 e2e는 이 전환을 검사하지 않습니다.

3. 렌더 중 state·ref 갱신 — 부분 확인, 안전성 전체는 미확인

현재 컴포넌트의 조건부 state 갱신이라는 사실만으로 오류라고 판단하지는 않습니다. 그러나 이번 코드에는 위의 두 갱신 충돌이 실제로 있습니다. 또한 렌더 도중 seenLay.current를 먼저 변경하므로, 렌더가 중단·폐기될 때 ref와 커밋된 dims의 관계가 어떻게 유지되는지는 별도 검증이 필요합니다. 제공된 자료에는 StrictMode나 중단 가능한 렌더 시험이 없습니다. 이를 확정된 추가 사용자 결함으로 세지는 않지만, 모든 동시 렌더에서 안전하다고 보장할 수 없습니다.

4. 새 e2e — PASS(컴포넌트 삭제 검증), 측정 차단 보장은 제한적

`blend-gn-graph.spec.ts` 약 91~116행은 실제 UI로 노드를 추가·삭제하고 컴포넌트 상태에서 나온 data-gn-measured를 검사합니다. 순수 함수를 직접 호출하던 이전 시험보다 적절합니다. 6개를 측정한 상태에서 실제 노드 수와 캐시 수가 모두 5로 줄어드는 관측은 의미가 있습니다.

ResizeObserver 생성자 교체는 이미 생성된 observer를 중지하지 않습니다. 다만 ReactFlow key에 노드 수가 들어 있어 삭제 시 재마운트되고, 새 인스턴스가 교체된 생성자를 사용할 가능성을 뒷받침합니다. 기존 callback이나 ResizeObserver 외의 dimensions 발생까지 차단했다는 증거는 없습니다. 따라서 주석의 '측정 알림이 앱에 안 닿게'는 검사보다 강합니다.

옛 코드에서 새 dimensions 이벤트가 없다면 dims=6이 남아 실패하므로 보고된 실패는 구조상 타당합니다. 실제로 측정 이벤트가 없었는지까지 검증하려면 삭제 구간의 dimensions 이벤트 수를 함께 관측해야 합니다. 캐시 수만으로 제거된 id가 정확히 무엇인지도 직접 확인하지는 않습니다.

5. editable·한계 기록 — PASS, 그래프 초기화 설명은 수정 필요

`gn-measured.ts` 약 13행은 editable을 형태 키에 추가하고, 단위시험은 해당 값 변경 시 이전 measured를 반환하지 않는지 검사합니다. 설정 값·목록·범위는 비교하지 않는다는 가정을 밝힌 점도 정직합니다. 이름이 같은 별도 그래프를 구분하지 않는다는 제한 역시 명시했습니다.

하지만 이름이 다른 경우에도 전체 초기화가 보장된다는 설명은 2번 결함 때문에 아직 사실이 아닙니다. 모든 형태 변화를 잡거나 ResizeObserver가 모든 경우를 복구한다고 보장할 자료도 없습니다.

이번 diff에서 원본 쓰기·Undo·사람의 편집 기능을 축소하는 변경은 발견하지 못했습니다. 새 P1은 확인하지 못했으나, 그래프 전환의 P2와 보고 불일치가 남아 전체 FAIL입니다.

## assumptions (원문)
- 검토는 3ca602f8의 제공된 변경과 같은 대화의 이전 코드 문맥에 한정했다.
- 그래프 전환 재현은 동일 GnGraph 인스턴스가 유지되고 이름과 lay가 함께 바뀌는 경우를 대상으로 한다.
- 줄 번호는 제공된 diff 기준 근사 위치이며 시험을 독립 실행하지 않았다.

## uncertainties (원문)
- GnGraph 상위 key 정책과 전체 lay 계산이 없어 실제 그래프 전환 시 동일 인스턴스 유지 여부 및 lay 참조 변경을 확인할 수 없다.
- StrictMode·중단 가능한 렌더에서 seenLay ref와 상태가 어긋나는 실제 재현은 제공되지 않았다.
- ResizeObserver 교체 이후 기존 callback 또는 다른 React Flow 경로가 dimensions 이벤트를 발생시키는지는 확인할 수 없다.
- 고치기 전 e2e 실패와 최신 시험 통과는 실행 로그 없이 구현 보고로만 제시됐다.
- boxShape에서 제외한 값이 실제 크기·손잡이 배치에 영향을 주는지와 전체 원본 보호·Undo 안전성은 이번 자료로 보장할 수 없다.

## follow_up_questions
(없음)

## 중계자 메모(판정 바꾸지 않음)
- 실제 줄(3ca602f8, 중계자 확인): blend-node-graph.tsx 그래프 이름 바뀜 → `setDims({})` :101 · 같은 렌더의 lay 정리 → `setDims(kept)`(옛 dims로 계산) :104 · `data-gn-measured` :125.
- 남은 P2 하나: 그래프 이름과 노드 목록이 함께 바뀌는 렌더에서 뒤의 `setDims(kept)`가 앞의 비움을 덮어, 같은 id·같은 모양의 옛 크기가 새 그래프로 넘어감. 기록의 '이름이 바뀌면 통째로 비움'과 코드가 안 맞음. 측정 없는 삭제 경로 · e2e 컴포넌트 길 · editable · 한계 기록은 PASS(e2e 주석 '알림이 안 닿게'는 검사보다 강함).
