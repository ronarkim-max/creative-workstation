# PK-14 요청 — 기여·인과 검증을 사람이 쓰게 하는 길 (작업자 A4, 2026-11-09)

PK-14 계산(`app/src/loop/causal-intervention.ts`)과 외부 개입 설계·판정(`causal-external.ts`, 꺼 둠)은 작업자 소유 파일 안에 있고 시험이 있다.
아래는 **다른 소유자의 파일**이 바뀌어야 사람이 쓰거나 더 정확해지는 것들이다. 각 항목은 따로 승인·보류할 수 있다.

## §1 (A2 PK-07 파일 — `integrations/td_pick.py` · `app/src/loop/td-pick.ts`) TD 사본 실험에 "개입 없이 다시 재기"(A2) + 후보 올리는 조건

**왜:** 살아 있는 TD는 시간이 흘러 같은 단계도 값이 바뀐다. 지금 `experiment()`는 A1(before) → 우회 → B(after)만 재서, `delta`에 **시간 흐름 몫이 섞인다**.
`contribCandidate`는 그 delta로 바로 `EXPERIMENT_SUPPORTED`를 주고, **delta가 0이어도**(빼도 안 바뀜) weight 0의 EXPERIMENT_SUPPORTED 후보로 "누가 만들었나"에 올린다
(시험 `causal-external.test.ts` "지금 PK-07 답…"·"빼도 안 바뀜…"이 그 차이를 보임). PK-14 원칙 "같은 때 움직이기만 한 것을 원인으로 올리지 않음"과 맞지 않음.

**diff(td_pick.py `experiment`, 562행 뒤):**
```python
        after = sample(out, u, v)
        # PK-14: A-B-A — 우리 사본에서만 되돌리고 다시 쿡해 개입 없이 다시 잰 값(시간 흐름 = 바닥값)
        if kind == 'bypass':
            made[target].bypass = False
        else:
            readers[target].par.top = target
        try:
            out.cook(force=True)
        except Exception:
            pass
        before2 = sample(out, u, v)
        fits = all(abs(before[i] - original[i]) <= TOL for i in range(3))
        return {'target': target, 'kind': kind, 'original': original, 'before': before, 'after': after, 'before2': before2,
                'delta': round(luma(before) - luma(after), 4), 'copyMatches': fits, 'copied': len(made), 'read': len(readers)}
```
**diff(td-pick.ts `contribCandidate`):** 판정을 PK-14 것으로 바꿈(모양 그대로 `SelectionCandidate | null`):
```ts
import { judgeTdExperiment, judgedCandidate } from './causal-external.ts'
export function contribCandidate(target: string, data: unknown): SelectionCandidate | null {
  return judgedCandidate(target, judgeTdExperiment(target, data))
}
```
(그러면 A2 없는 옛 답·바닥값 안의 차이는 후보로 올리지 않는다. 이유 문구가 필요하면 `judgeTdExperiment(...).why`를 그대로 보이면 됨.)
**시험:** `test_touchdesigner.Contrib.*`에 "정지 그림이면 before2 == before", "fake 시간이 흐르는 TOP(noise time)이면 before2 ≠ before"; `td-pick.test.ts`의 contrib 기대값을
`judgeTdExperiment`에 맞춤. causal-external.test.ts의 `contribCandidate(...)?.evidence === 'EXPERIMENT_SUPPORTED'` 두 줄은 "지금 차이"를 적은 것이라 이 요청이 들어가면 `null`로 바꿈.
**하지 않으면:** TD 사본 실험(사람이 누를 때)의 "실험 근거"가 시간 흐름과 섞인 채 남음.

## §2 (D2 PK-09 파일 — `app/src/loop/trajectory.ts`) 재생 중 장부를 보는 고리 → "그 자리" 값(한 꼭짓점·한 입자)

**왜:** 스펙 종료 예 "블렌더 나무의 **이쪽 잎**이 흔들리는 이유" — 지금 PK-14 목표는 상태 노드 출력 하나(표면 전체 energy 등)나 포트 값까지다.
고른 꼭짓점의 변위·고른 입자 위치처럼 **그 자리** 값은 재생 중 `SimLive` 장부(`forms.get(id).form.v`, `entries.get(id).sim.x`)를 봐야 하는데 `replayTrajectory`가 장부를 감춘다.
**diff(`ReplayOptions`에 한 줄, 루프에 한 줄 — 동작 불변):**
```ts
export interface ReplayOptions { …; /** PK-14: 바퀴마다 재생 장부를 읽기만(값을 바꾸면 안 됨) */ observe?: (book: SimLive, k: number) => void }
// replayTrajectory 루프 안, const live = book.step(project, t[k]!, dt[k]!) 바로 뒤:
    opts.observe?.(book, k)
```
**승인되면 PK-14 쪽:** `CausalTarget`에 `{ kind: 'local'; nodeId; read: (book) => number }`(예: `formVertexDisplacement(sel)`·`simParticle(sel)`)를 더하고 결과 화면 고르기(FormSelection·SimSelection)를 그대로 목표로.
**시험:** 기존 trajectory 시험 전부 그대로 + PK-14 "고른 꼭짓점만 바뀌는 개입(그 자리 poke 사건 빼기)" 시험.

## §3 (총괄 — `app/src/app/object-ui.tsx`(B2에게 넘김)·`App.tsx`·`inspector.tsx`) 화면: "왜 이렇게 됐나 — 빼 보고 바꿔 보기"

**왜:** 지금은 계산·시험만 있고 사람이 누를 곳이 없다(창작 행위가 아직 화면에 없음 — 구현 ≠ 사용 가능). 새 패널을 만들지 않고 **고른 물체 패널**의 기존 "누가 만들었나" 줄 아래 단추 하나.
**동작(제안):**
1. 고른 물체 패널(앱 물체 — 입자·3D 표면)에 단추 `왜 이렇게 됐나(빼 보고 바꿔 보기)`. 누를 때만 계산(자동으로 돌리지 않음 — REJ-VALIDATION-ALWAYS-ON-SCREEN와 같은 결).
2. 코드:
```ts
import { causalFragment, causalTrajectory, causalExperiment, causalReply } from '../loop/causal-intervention.ts'
const frag = causalFragment(doc, producerId, committed.revision)
const traj = causalTrajectory(simLive.recorder as TrajectoryRecorder, doc, frag, { seconds: 10, revision: committed.revision, events: simLive.events })
if (!traj) show('기록이 아직 없어요 — 결과가 몇 초 돌면 다시')
const t = traj.ticks.t, window: [number, number] = [t[Math.max(0, t.length - 120)]!, t[t.length - 1]!]   // 마지막 2초(사람이 바꿀 수 있게 — CAP-01 시간 띠가 있으면 그 구간)
const report = causalExperiment({ traj, ruleJson: frag.ruleJson, closure: frag.closure, target: { kind: 'output', key: producerId } }, { window, params: 'effective', budget: 32 })
const reply = causalReply(report, { kind: 'object', owner })   // 기존 replyLines로 "누가 만들었나"에 덧붙임
```
3. 보일 것(짧게, 펼치면 깊이): 후보마다 `라벨 · 실험 근거/추정 · why`(기여한 것만 위에, "혼자는 안 바뀜"·"같이 움직였지만 원인 아님"은 펼침 안) · 되먹임·겹친 원인·몫 없음 문장 ·
   `controls`(값·기울기·모양) 줄을 누르면 그 노드를 구조에서 고르고 기존 값 칸(실행 취소 한 칸)으로 — **사람이 그 법칙을 직접 고침**(AI가 바꾸지 않음).
4. 비용: 작품 1에서 30번 재생 ≈ 3초(이 클라우드 Node, 아래 PK-14 보고서). 메인 스레드를 막으므로 "재는 중…" 표시 + 끝나면 결과. 더 나아가면 Worker(새 파일 — 총괄 판단).
5. `inspector.tsx` Q-20 "빼면 소리가"(CW-503 `replayedSoundEffect`, 처음부터 고정 간격 = 근사)는 기록기가 있으면 `causalExperiment`(목표 = probe `{nodeId: FM, portId: 'mod', direction: 'in'}`)로
   **실제로 돈 바퀴 그대로** 다시 돌려 잴 수 있음(근사 → 기준 EXACT면 실험 근거). 기존 문구·"잠깐 꺼 보기"는 그대로.
**시험(화면 연결 뒤):** e2e `causal-recorded.spec.ts`에 단추 경로 한 줄(지금 시험은 같은 계산을 시험 쪽에서 부름).

## §4 (총괄 — `app/src/loop/executor-contract.ts` 머리말) 근거 등급 설명 갱신
머리말 "EXPERIMENT_SUPPORTED·RECONSTRUCTED는 아직 판정 근거가 없어 쓰지 않음" → "EXPERIMENT_SUPPORTED = 실제 개입 실험(PK-14 causal-intervention: 기준 재생 EXACT/BOUNDED·결정적일 때만, PK-07 사본 실험은 A-B-A일 때만) ·
RECONSTRUCTED = 식이 관찰 값을 다시 만들 때(PK-07 합성 몫·PK-14 더하기 몫)". 코드 변경 없음.

## §5 (D 소유 `app/src/loop/ai-observe.ts` 또는 총괄 `evidence-observer.ts`) AI 관찰에 실험 사실
§13.1 Control/Relations: AI가 "무엇이 이 현상을 만드나"를 물을 때 `causalFacts(report)` 줄을 관찰에 넣음(취향 판단 없이 실험 사실만, 사람이 돌린 실험만). 함수는 준비됨.

## §6 (총괄 — `app/test-inventory.json`) 새 시험
- `src/loop/causal-intervention.test.ts` 28개(describe 6) · `src/loop/causal-external.test.ts` 10개(describe 2) · e2e `e2e/causal-recorded.spec.ts` 1개.
