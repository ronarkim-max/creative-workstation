# 요청 ROUTE-UNDO-VALUE — externalTx에 "잇기 빠른 쓰기 시각" 알리기 (작업자 → 총괄·C2)

상태: **요청(선택, 막지 않음)** — 지금 구현은 이 변경 없이 동작한다(`app/src/app/route-undo.ts`의 `ready()` 기다림으로 우회). 승인되면 우회를 줄일 수 있다.

## 왜
- ROUTE-UNDO-VALUE-01 되돌리기는 PK-18 거래(`externalTx.run(..., 'undo', ...)`)를 거친다. 거래의 앱 쪽 비교(`execute`의 `freshFor`)는 "우리 마지막 **거래** 쓰기보다 나중에 받은 구조"면 앱이 그 구조 값으로 CAS를 한다.
- 잇기의 흐르는 값은 빠른 길(`blenderSet` confirm 없음, 거래 밖)이라 `lastWrite`에 남지 않는다. 그래서 잇기가 방금 보낸 값을 아직 반영하지 않은 **늦은 구조**(1초에 한 번)를 앱이 "새 구조"로 믿고, 잇기 마지막 값과 다르다며 `conflict`로 되돌리기를 막을 수 있다(사람이 바꾼 게 아닌데 "그새 바뀜").
- 지금 우회: 되돌리기 전에 받은 구조가 잇기 마지막 값을 보일 때까지(또는 마지막 보낸 시각 + 150ms 뒤의 구조가 올 때까지) 최대 2.5초 기다림. 그래도 안 보이면 보내지 않고 "구조가 늦게 옴 — 확인할 수 없어 되돌리지 않음"을 정직하게 알림(ASSUMPTION ⑤).

## 바꿀 것 (C2 소유 `app/src/app/external-tx.ts`)
```ts
// ExternalTxStore 안
/** 거래 밖 빠른 쓰기(잇기 흐름)도 "우리가 쓴 시각"으로 — 그보다 늦지 않은 구조는 앱이 비교하지 않고 그 프로그램(expect)에 맡김 */
noteFastWrite(source: TxSource, path: string, par: string, at = Date.now()): void {
  const k = valueKey(source, path, par)
  if ((this.lastWrite.get(k) ?? -Infinity) < at) this.lastWrite.set(k, at)
}
```
- 호출: `app/src/app/route-runner.ts`의 두 `b.blenderSet!({ path, par, value })` 바로 앞에 `externalTx.noteFastWrite('blender', r.to.path, r.to.par, now)`.
- 효과: 늦은 구조로 앱이 잘못 막지 않고, 판단은 Blender 다리의 `expect` 비교(적용 순간, Q-01)로 넘어간다 — 사람 값 보호(CAS)는 그대로.
- 그다음 `route-undo.ts`의 `ready()`·`not-seen` 갈래는 "구조가 아예 없음"만 남기고 줄일 수 있다(별도 작은 커밋).

## 시험
- `external-tx.test.ts`에 1개: 빠른 쓰기 알림 뒤 그보다 이른 구조 → 앱 비교 안 함(byProgram) → 다리 expect 거절은 여전히 conflict.
- `route-undo.test.ts` '구조가 잇기 마지막 값을 보일 때까지 기다린 뒤 보냄' — 알림이 있으면 기다리지 않고 바로 보내는지로 바꿈.

## 위험
- 새 쓰기 없음. 자동 쓰기 없음. `MESH_AUTO_RESTORE`·`LIVE_WRITE_SAFE` 무관.
