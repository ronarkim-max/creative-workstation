# PK-09-rng-state — 입자·발진기의 난수 위치를 O(1)로 꺼내고 되살리기 (`app/src/loop/particles.ts`·`oscillators.ts` — PARALLEL_PLAN 4절 작업자 목록에 없음 → 총괄)

작성: 작업자 D2(PK-09) · 2026-11-09 · 급하지 않음(지금도 정확하지만 느림)

## 지금(이 PR, 공개 API만 씀)
`SimLive`(D2 소유)가 시뮬레이션마다 **난수를 뽑은 수**(생성 3n·단계마다 n / 발진기 2n·n)를 센다. 조각 단독 실행 때 같은 seed로 새로 만들고
`step(1e-9, {speed:0, coupling:0, noise:0}, 0)`을 (뽑은 수 − 3n)/n 번 돌려 난수 위치를 맞춘 뒤 위치·방향을 덮어쓴다 → 잡음 0.5 입자도 **비트까지 같음**(trajectory.test.ts).
비용: 오래 돈 작품일수록 선형(작품 1 입자 300개, 19초 기록 → 약 0.45초). 예산(1.5e6 뽑기)을 넘으면 "난수 위치를 되살리기엔 너무 김"이라 알리고 그 노드는 partial(→ 달라짐으로 잼).

## 제안(시그니처 — 동작 바꾸지 않음, 추가만)
```ts
// signal.ts
export function seededRandomAt(seed: number, draws: number): { next: () => number; draws: () => number }
//   mulberry32 상태 a는 뽑을 때마다 0x6d2b79f5씩 더해짐 → a_n = (a_0 + n·0x6d2b79f5) mod 2^32 (닫힌 식, O(1))
// particles.ts ParticleSim
get rngDraws(): number            // 지금까지 뽑은 수
restoreRng(draws: number): void   // 그 위치로(같은 seed)
lagHistory(): Float32Array[]      // CW-801 lag>0일 때 지난 방향 고리(지금은 private — 꺼낼 길이 없어 '숨은 상태'로 알림)
setLagHistory(h: readonly Float32Array[]): void
// oscillators.ts Oscillators
get rngDraws(): number; restoreRng(draws: number): void
```
seededRandom의 기존 출력은 그대로(같은 수열) — 기존 시험·작품 결과 불변.

## 왜
스펙 §12.2 2단계 "stateful node마다 serializeState/restoreState/stateVersion, seed, clockId 등록 — 구현 불가능하면 fidelity UNVERIFIED". 난수 위치·lag 기록은 지금 private이라
D2는 공개 step으로 되감는 우회를 썼다(정확하지만 느림), lag 기록은 되살리지 못한다(정직하게 partial).

## 시험
승인되면 D2가 `trajectory.ts restoreRecord`에서 기능 감지로 쓰고(없으면 지금 우회), `trajectory.test.ts` lag>0 시험을 "EXACT"로 바꾸고 예산 시험은 지움 대신 "되감기 없이 O(1)" 시험 추가.
