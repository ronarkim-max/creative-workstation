# 그물 사건 줄 — 첫 단계·마지막 사건만 보임(새 기능 · GPT 상의 대기)

- 사용자 답(2026-11-26, 총괄 전달): **"새 기능으로 (권장)"** — 사용자가 GPT와 상의해 설계를 정한다. 그 결정 전에는 코드를 만들지 않는다(FIX-OR-FEATURE-01). 이 메모는 재현·원인·제약만.
- 출처: W1-flaky 2차(FX-15) i119-chain 흔들림 조사 — `app/e2e/i119-chain.spec.ts`(claude/w1-flaky) 실측.

## 재현
1. `e2e/i119-chain.spec.ts` 길(가짜 반응 TD·Max·Blender)에서 합치기를 '우선순위'로 바꿔 고리(TD spin → Max → Blender → TD motion → …)가 돌게 한다.
2. TD 값을 0.71로 바꾼다. 장부(`__cwChain.chain.events()`)에는 0.71로 Max에 보낸 단계와 그 뒤 Blender 관찰(seen)이 있다.
3. 줄 화면(`mesh-chain` 칸, data-testid `chain-row`)은 그 순간을 **한 번도 안 보일 수 있다**(관찰자로 실측: 줄엔 waiting/applied만).
4. 실측 장부 한 예: 사건 하나(`ef`)에 단계 12개(max:seen → blender:seen → td:seen → max:seen → … 되풀이). 줄은 프로그램마다 **그 사건의 첫 단계만** 보여 준다 → 0.71 뒤 둘째 바퀴의 관찰·막힘은 줄에 없음.
5. 고리가 도는 중 Max를 끊으면(0.47) 그 값이 도는 사건 **중간**에 붙기도 함(실측 1/3) → 그 사건을 골라도 줄은 첫 Max 단계(seen)를 보여 막힘이 안 보임.

## 원인(코드)
- `app/src/loop/mesh-chain.ts` `chainRows(t, ev, hops)`: 사건 단계를 돌며 `done` 집합으로 보내기(hop)마다 **처음 단계만** 줄로 씀(뒤 단계는 건너뜀).
- `app/src/app/mesh-chain-panel.tsx`: 보여 줄 사건 = 고른 것(`pick`) 또는 `evs.at(-1)`(마지막 사건) · '사건 고르기' 단추는 **최근 6개** · 고른 것은 패널이 다시 붙을 때까지 남음(풀기 단추 없음).
- `ChainTracker.send`: 원인 받기의 사건을 이어받아 단계를 덧붙임 → 고리가 도는 동안 사건 하나가 길게 자람(새 사건이 거의 안 생김). `observe`가 짝을 못 찾을 때만 새 사건.
- 그리기: 그물 바퀴 100 ms · 바퀴 시각은 바퀴 시작 때(단계 sentAt이 실제보다 최대 100 ms 앞섬).

## 제약(설계할 때 지킬 것)
- 장부 자체(사건·단계·증거·구간)는 정확하다 — 문제는 **보여 주는 방식**. 장부 형식(`ChainStep`·`ChainEvent`)을 바꾸면 i119·mesh-chain 단위 시험·e2e가 기대는 것.
- 사건 보관 200개(`ChainTracker.open`) · 단계는 사건 안에 끝없이 쌓임(고리 사건 하나가 커짐).
- 바깥 앱이 사건 ID를 돌려주지 않아 짝짓기는 시각 순서 추정(화면 머리글에 이미 적힘) — 새 표시도 '추정'을 정직하게.
- 단순한 조작 원칙(OPEN_CREATIVE_SIMPLE_INTERACTION): 기본 화면은 짧게, 깊이 볼 때만 바퀴·단계 전체.
- 시험은 지금 장부 + '사건 고르기'로 판정(w1-flaky) — 새 표시가 오면 줄 판정을 그 표시로 옮김.

## 설계 후보(권장 아님 — GPT 상의 재료)
- 사건 안 **바퀴**(같은 보내기의 n번째 단계)마다 줄 묶음 · 마지막 바퀴를 기본으로.
- 프로그램마다 '이 사건에서 가장 최근 단계'를 기본으로, 첫 단계는 펼침에.
- 고른 사건 풀기('마지막 따라가기') 단추 · 6개 넘는 사건은 찾기 칸.
- 막힘·못 봄이 생긴 단계는 바로 줄 위에 고정 알림(사라지지 않게).

## D4 구현(2026-12-02 · 사용자 승인 D1~D9 · 명세 `spec/D1-D9_APPROVED_20261202.html` D4 · 가지 `claude/d4-events`)
읽은 원문: 명세 D4 전문(권장안·화면 흐름·데이터 모델·T01~T09·범위 밖) · 이 메모 전문 · `loop/mesh-chain.ts`·`app/mesh-chain-panel.tsx`·`worklets/pd-ev.ts`·`loop/pd-out.ts` 원문. 새 패널·새 엔진 없음.

### 사건 추적 표시(FC-7) — 기존 ChainTracker·chainRows·'다단 사건' 칸을 고침
| 명세 | 구현 | 시험 |
|---|---|---|
| T01 반복 방문 전부 | `chainVisits`(사건 안 모든 단계를 보낸 차례대로 · 보내기마다 n번째 — '바퀴' 번호는 매기지 않음) · 칸의 '전체 단계 보기(n)'(`chain-visit`) | `tools/mesh-chain-d4` T01 · jsdom `mesh-chain-panel` |
| 기본 화면 = 프로그램별 최신 단계 + 단계 수 | `chainRows`가 보내기마다 **최신 단계**(전에는 첫 단계) + `visits`(이 사건에서 지난 횟수) · 요약 줄(`chain-summary`) | 같음 |
| T02 뒤 방문의 오류도 요약 | `chainSummary`: 프로그램마다 모든 방문의 막힘·못 봄 수 | T02 |
| T03 최근 6개 밖 선택·해제 | 단추 6개 그대로 + '모든 사건 찾기'(select) + '최신 따라가기'(고른 것 풀기) | jsdom T03 |
| T06 초과·누락 수 | 보관 200(`EVENT_KEEP`) 넘어 지운 사건 `dropped` · 사건 하나 단계 상한 1000(`STEP_MAX`) — 끝난 단계부터 지우고 `cut`으로 셈(기다리는 단계는 남김) · 칸의 보관 줄 | T06 |
| T08 추정 ≠ 확정 | `correlationOf`: 다음 입력 변화로 짝지음 = inferred(추정) · 다리 적용 답 = confirmed(그 앱에 적용됨 — 다음 단계 인과 아님) · 그 밖 unknown. 칸 글 "짝짓기 추정(시각 순서 …)" | T08 · jsdom T08 |
| T09 UI/로그가 오디오를 막지 않음 | 장부·줄 계산은 화면 스레드 — 처리기(worklets)는 그 파일을 불러오지 않음(시험이 원천을 훑음) · 200사건×50단계 전부 다시 계산 약 12 ms [VM] | T09 |

### typed event(FC-12) — 기존 그물 Pd 받기 노드에 사건 연산 한 줄
- 형식: Pd 받기 바인딩의 선택 칸 `events`(글) — 예 `route go | counter`. 없으면 예전 동작(마지막 수 값). 작품 검사가 글을 읽어 봄(못 읽으면 저장 거절).
- 연산(`model/event-ops.ts` — 순수·결정적): 앞 `filter <선택자|낱말>` · `route <낱말>`(Pd [route]처럼 첫 낱말을 떼고 나머지 차례 그대로) · `delay <ms>` / 끝 `counter` · `sh` · `pulse <ms>` · `trigger` · `state`.
  명세 목록 중 Pulse·Counter·S&H·Trigger·Filter·Route·Delay·State 모두 — 앱 그래프에 사건 연산 노드가 없어서(사건 도메인·event-merge만 있었음) **최소로 새로 만듦**(노드 종류를 늘리지 않고 받기 노드의 연산 글로).
- 실시간(`loop/event-ops-live.ts`): 사건 원천 = Pd → 앱 사건 큐(pdOut.events — P1-msg 승인 조건 그대로, 읽기만) · 커서 뒤만 · 노드가 생기기 전 사건은 세지 않음 · '지금' = 처리기 보고 프레임(`pdOut.clock` — 사건과 같은 시계) · 보관이 밀린 사건은 `missed`로 셈.
- 화면: Inspector 안 한 줄(`app/event-ops-field.tsx` — Pd 받기 노드일 때만) · 적용 = 실행 취소 한 칸 · 못 읽는 글은 이유를 보이고 넣지 않음.

| 명세 | 시험 |
|---|---|
| T04 bang 10개 → Counter +10 | `model/event-ops.test` T04(한 블록에 몰려도 · 같은 seq 다시 받아도 그대로) · **e2e `d4-events`**(진짜 Pd [t b] bang 10개 → 결과 바퀴가 받은 값 정확히 10 · 1.5 s 더 기다려도 10 · 실행 취소 한 칸 → 예전 동작 0) |
| T05 symbol/list 내용·순서 | `event-ops.test` T05(route가 첫 낱말만 뗌 · filter · state 글 차례 번호 · sh 첫 수) |
| T07 기록 재생 결정적 | `event-ops.test` T07(나눠 넣기 = 한꺼번에 · delay·pulse·trigger 포함 · 되풀이 같음) |

### ASSUMPTION
- **D4-LATEST**: 기본 줄 = 보내기마다 그 사건의 최신 단계(메모 설계 후보 '가장 최근 단계를 기본, 첫 단계는 펼침' — 명세 '프로그램별 최신 단계'와 같음).
- **D4-STEP-MAX**: 사건 하나 단계 상한 1000 · 지울 때 끝난 단계부터(기다리는 단계 보존).
- **D4-CORR**: confirmed는 '그 앱에 적용됨'(다리 답)만 뜻하고 다음 단계의 인과를 확정하지 않음 · 관찰 짝짓기는 언제나 inferred.
- **D4-EVOPS-TEXT**: 사건 연산은 받기 노드의 글 한 줄(노드 종류·새 패널 없이 직접 정밀 편집 · AI·Code Mode도 같은 글을 씀). 원천은 지금 Pd 사건만(다른 매체 사건 원천은 같은 형식으로 더할 자리).
- **D4-EVOPS-START**: 연산을 처음 걸거나 글을 바꾼 때부터 셈(지난 사건 제외) · 실시간 값은 처리기 보고(약 85 ms) 단위.

### 남은 것
- 사건 연산의 출력은 지금 연속 값(결과 바퀴 입력) — 사건을 사건으로 다른 매체(빛·3D)에 바로 넘기는 event 포트 잇기는 그래프 사건 도메인 실행(차세대)과 함께.
- 외부 앱(TD·Max·Blender) 사건 원천은 그물 장부(관찰)만 — 연산 원천은 Pd뿐.
- '재현 불가 입력' 표시와 사건 기록 자산(요청 시 기록)은 D3·D7과 함께.
