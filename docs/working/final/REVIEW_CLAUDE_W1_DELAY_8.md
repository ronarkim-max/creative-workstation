# Codex 한도로 대신한 Claude 독립 검토 — W1-delay 8차 (claude/ui-r5 5b5e8095 · a90ad5aa)

- 날짜: 2026-12-02 · 검토자: Claude(서브에이전트, 구현·수정 안 함 — 판정만) · Codex가 12-04까지 사용 한도라 대신함
- 대상: 5b5e8095(제품·시험 — `loop/mesh-delay.ts` 새 파일 · `app/mesh-runner.ts` · `mesh-chain.ts` · `mesh-eval.ts` · `mesh.ts` · e2e `i119-delay.spec.ts`·`i119-chain.spec.ts`·`chain-match.ts`) · a90ad5aa(잠금 — `e2e/real-lock-setup.ts` · `tools/real-lock.ts` · `tools/check-real.ts`)
- 읽은 원문: DECISION_REQUESTS 11-27 답 2번("코드로: 짧은 입력도 보장 (권장)" — 바뀐 값을 바뀐 시각과 함께 기록해 지연 뒤에도 빠짐없이 · 유지 입력 시험과 짧은 펄스 시험을 나눔) · REVIEW_CODEX_W1_FLAKY_6.md answer 전문 · DEV_CHECKS §19 8차 절 · I119_LATENCY_PORTS 8차 절 · 두 커밋 diff 전체 · `mesh-runner.ts` tick·emitSend·delayedChange·flushDelayed · `i119-chain-kit.ts` sendUntilTaken
- 돌린 것(origin/claude/ui-r5 임시 worktree, 끝나고 지움):
  - e2e `i119-delay.spec.ts` 새 코드: **3 통과**
  - 같은 e2e로, 제품 네 파일(`mesh-runner.ts`·`mesh-chain.ts`·`mesh-eval.ts`·`mesh.ts`)만 5b5e8095^로 되돌림(e2e는 새 것): **(나) 둘 다 실패 · (가) 통과**
  - 단위 `tools/check-real.test.ts`·`src/loop/mesh-delay.test.ts`·`tools/chain-match.test.ts`: **34 통과**
  - /tmp 잠금 재현(`/tmp/rv-scripts/lock.mts`, 저장소에 넣지 않음)

## 판정: **PASS**

## 1. 짧은 펄스가 지연 뒤 나가는가 — 예. (나)가 고치기 전 코드에서 실패하는 것을 직접 확인함
- 고치기 전, 바쁠 때: `지연 뒤 펄스 값이 Blender로 감` 실패. Blender 호출은 `0.6120@822 0.6120@1900`뿐이라 펄스 값 1.1705가 아예 안 감(막음 423~820 ms).
- 고치기 전, 안 바쁠 때: 펄스는 503 ms에 갔다. 그러나 `그 단계의 원인 시각 = 펄스를 읽은 때`가 100 ms 어긋나 실패(앱 안 403 ms — 되돌림 사건에 붙음).
- 새 코드: 셋 다 통과.
- 이 실패 모양은 DEV_CHECKS 8차의 서술(바쁨은 펄스가 아예 안 감 · 안 바쁨은 원인이 되돌림 사건)과 같다.

## 2. 사건 줄 비우는 순서 · '계산 시각은 앞으로만' — 지켜짐
근거: `mesh-runner.ts:288·353·361` · `mesh-delay.ts` `DelayQueue`.
- 사건은 받기 값이 바뀐 그 바퀴(tm)에서 `tm + lag`로 넣는다. 이 값은 늘 지금보다 뒤다. `add`는 이미 계산한 시각(`done`) 이하를 받지 않고, 정렬해 끼운다.
- 바퀴는 자기 보내기 전에 `flushDelayed(doc, tm)`로 `tm` 이하 사건을 오름차순으로 먼저 계산·송신한다. 타이머는 `now` 이하를 같은 순서로 비운다. 둘 다 `take`에서 `done`을 올린다.
- 남은 사건은 늘 앞 바퀴 tm보다 뒤이므로, 바퀴·타이머가 어떤 차례로 깨어나도 계산 시각이 뒤로 가지 않는다.
- 바퀴가 같은 지연 보내기를 늦춰 읽기로 다시 계산해도, 그 값은 이미 비운 사건 중 마지막 것과 같다. `prev` 같은 값 거름(1초 안)에 걸려 겹쳐 나가지 않는다.
- 사건 계산은 `meshPlan`(상태 없는 식만 — `isStatefulExpr` 제외)을 과거 시각에 다시 부르는 것이라 상태를 두 번 밟지 않는다.
- e2e (나) 바쁨이 '막은 동안 바퀴 0'을 단언한 뒤 펄스 → 되돌림 차례를 확인한다.

## 3. 장부 causeAt — 정확함(아래 드문 경우 하나는 기록)
- `msOf`: `t0 + srcAt×1000`과 cause 기록 시각 `nowMs`는 같은 한 시각에서 나온다(`tm = (nowMs − t0)/1000` — 8차에서 한 번에 잼). 부동소수 차이는 `causeAt`의 1e-3 ms, `ReadHistory.at`의 1e-9 s 여유 안이다.
- `causeHist`는 받기마다 256개(10 Hz 25초)로, 지연 기록 10초보다 길다. 작품 그물이 바뀌면(`setHops` gen) 지운다.
- e2e (나) 안 바쁨이 원인 시각 = 펄스 읽은 때(1 ms 안)를 단언하고, 고치기 전 코드에서는 실패한다(위 1).
- 기록할 것: `mesh-eval.ts:37` `mergeAt`은 같은 받기를 두 시각에 읽으면 늦은 시각 하나만 남긴다. 그래서 한 받기가 지연 길과 지연 없는 길로 같은 보내기에 함께 들어가면, 지연 사건의 원인이 그 사이 바뀐 더 새 사건으로 적히고 앞 원인은 joins에도 안 남는다. 장부(진단) 표시만의 문제이고 보낸 값은 맞다. 재현은 돌리지 않음(코드 근거).

## 4. 잠금 — CW_REAL_LOCKED 우회 막힘 · 물려받은 fd 판정 맞음
- `real-lock-setup.ts`는 환경 변수를 보지 않는다(저장소에서 CW_REAL_LOCKED를 읽는 코드는 시험·주석뿐).
- 재현: A 프로세스가 globalSetup으로 잡고 있는 동안 `CW_REAL_LOCKED=1`인 B는 **BUSY 오류**. A가 끝난 뒤의 C2는 잡음.
- `inheritedLock` 판정(`real-lock.ts`): `/proc/self/fd`에서 같은 dev·ino인 fd를 찾아 그 fd로 `flock -n`을 건다. 판정은 맞다:
  - 같은 열린 파일 설명(check:real이 물려준 fd)이면 이미 쥔 잠금이라 성공한다.
  - 남의 설명이 쥐고 있으면 75(BUSY)다.
  - 잠기지 않은 채 물려받은 fd면 그 자리에서 이 프로세스(와 그 설명을 가진 부모)가 쥐게 되어, 여전히 안전한 쪽이다.
  - 다른 실패는 다음 fd → 없으면 holdLock. 자기 설명이 쥐고 있으면 새 open은 busy로 오류가 난다. 겹쳐 돌지 않는 쪽으로 실패한다.
- teardown은 풀지 않고, 보유자 `tail --pid=<러너>`가 프로세스 종료 0.1 s 안에 푼다. 보고서 마지막 쓰기까지 잠금 안이다.
- lost·release 종료 기다림은 Codex 6차 3에 답한다.
- npx → `node …/@playwright/test/cli.js`는 fd 상속을 위한 것이고, 시험(check-real 22)이 바로·xvfb-run 둘 다와 SIGKILL 뒤 보유를 본다. 34 통과에 포함.

## 5. 6차의 cutShort 조건 변경 — 없어짐
- `i119-chain.spec.ts` ⑤는 되풀이 고리가 없다: 한 번 보내고 > 450 ms로 판정한다. 실패하면 마지막 잰 값 그대로 던진다. cutShort(`heldWords`)는 오류 문구·annotation에만 쓴다.
- `i119-delay.spec.ts` (가)의 `held.kind === 'held'`는 시험 조건을 단언하는 것이다. 덮였으면 실패하고, 다시 보내지 않는다.
- 남은 다시 보내기는 `i119-chain-kit.ts` `sendUntilTaken`의 '읽기 전 덮임(overwrittenBy)' 한 가지뿐이다(6차 전부터 있던 것 — 이번 변경 밖).
- null 하나로 '600 ms 넘게 이어짐'이라 적던 과장은 cut·held·unobserved로 나뉘었다(Codex 6차 7).

## 기록할 것(결함 아님)
- Live로 가는 지연 보내기는 기존 LIVE-HANG 제한(`mesh-runner.ts:316` 250 ms·1%)이 짧은 펄스를 합칠 수 있다. 사용자 결정 "빠짐없이"의 예외인데, 문서(DEV_CHECKS 8차 · I119 8차 '한계')가 스스로 밝혔다. 이 제한을 지연 사건에도 그대로 둘지는 사용자에게 알릴 거리다.
- 위 3의 `mergeAt` 같은 받기 두 시각.
- e2e는 가짜 다리(e2e-fake) 등급이다. 실제 TD·Max·Blender의 펄스 전달은 PC 확인 몫이다.

## Philosophy fit
사용자 결정(짧은 입력도 보장)을 새 패널·저장 칸 없이 기존 지연 노드 안에서 넓혔다. 다른 매체에서 온 짧은 변화가 지연 뒤에도 남는다. 원본·Undo는 건드리지 않음. 줄인 것: Live 제한 예외(문서에 밝힘).
