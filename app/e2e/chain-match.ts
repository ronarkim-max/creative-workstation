/**
 * FX-15 3차(Codex 2차 FAIL) — i119-chain 시험이 장부(__cwChain)에서 '그 입력의 단계'를 고르는 규칙. 순수 함수(단위 시험: tools/chain-match.test.ts).
 *
 * (a) 보낸 뒤의 단계만: 그물 바퀴(mesh-runner tick)는 setInterval 한 번 안에서 **동기로** 시각(nowMs)을 잡고 받은 값을 읽고 단계를 만든다.
 *     값은 바퀴 밖(다른 일감)에서만 들어오므로, 보내기 직전에 잰 앱 시각 t0보다 앞선 sentAt으로 그 값의 단계가 생길 수 없다 → 창(TICK) 없이 sentAt ≥ t0.
 *     (2차의 'TICK=200 · 한 바퀴 100 ms까지 앞섬'은 이 구조와 맞지 않는 서술이었다 — 뺌.) 더해 보내기와 **같은 일감에서** 찍은 장부 단계 열쇠(key)는 받지 않는다
 *     (보내기 전에 이미 있던 같은 값 단계는 sentAt과 상관없이 제외).
 * (b) 다시 보냄은 실제로 덮인 기록이 있을 때만: 시험이 보낸 값 뒤, **그 값을 읽은 첫 그물 바퀴의 시작 전**에 가짜 TD가 낸 답(그 답을 만든 호출 값과 맞는 값)이 들어왔을 때.
 * (c) 직접 결과: 같은 사건 안 뒤 단계 가운데, 원인 시각(sentAt − appMs)이 그 단계가 관찰된 시각(seenBy.at)과 같은 단계 — 앱이 그 관찰을 원인으로 보낸 것.
 */
export type Step = { key: string; program: string; state: string; value: number; sentAt: number; appMs?: number; seenAt?: number; sched?: boolean }
export type Ev = { id: string; steps: Step[] }
export type Mark = { t0: number; keys: string[] }
/** 앱에 들어온 TD 값 — 시험이 보낸 것(test) · 가짜 TD가 motion 호출에 답한 것(td: 그 호출 값·시각) */
export type Delivery = { src: 'test' | 'td'; value: number; at: number; call?: { value: number; at: number } }

const same = (a: number, b: number) => Math.abs(a - b) < 1e-9

/** 입력값 v로 prog에 보낸 단계 가운데 **보낸 뒤** 생긴 것(sentAt ≥ t0 · 보내기 때 없던 열쇠) — 가장 새 사건부터. 없으면 null */
export function boundTo(evs: readonly Ev[], prog: string, v: number, m: Mark): { ev: Ev; i: number } | null {
  const before = new Set(m.keys)
  for (const e of [...evs].reverse()) {
    const i = e.steps.findIndex((x) => x.program === prog && same(x.value, v) && x.sentAt >= m.t0 && !before.has(x.key))
    if (i >= 0) return { ev: e, i }
  }
  return null
}

/** 그 단계의 직접 결과(그 단계의 관찰을 원인으로 앱이 보낸 다음 단계) — 관찰 안 됐으면 null */
export function directNext(ev: Ev, i: number): Step | null {
  const s = ev.steps[i]
  if (!s || s.seenAt === undefined) return null
  return ev.steps.slice(i + 1).find((x) => x.appMs !== undefined && Math.abs(x.sentAt - x.appMs - s.seenAt!) < 1e-6) ?? null
}
/** 그 단계를 원인으로 한 단계가 하나라도 있나(막힌 단계 뒤에 이어진 것이 없어야 함) */
export const hasDirectNext = (ev: Ev, i: number) => directNext(ev, i) !== null

/**
 * 시험이 보낸 값(sentValue, 보낸 시각 ≥ t0)이 앱이 읽기 전에 가짜 TD 답으로 덮였나 — 덮은 답(값·호출 값·시각)과 그 값을 읽은 바퀴 시작, 아니면 null.
 * ticks = 그물 바퀴 시작 시각(nowMs) 목록. 답 값이 그 호출 값으로 가짜 TD가 낼 값(spin = motion · 0.37 소수 부분)이어야 그 호출의 답으로 본다.
 */
export function overwrittenBy(ds: readonly Delivery[], ticks: readonly number[], sentValue: number, t0: number, reply: (call: number) => number): { by: Delivery; readAt: number } | null {
  const s = ds.find((d) => d.src === 'test' && same(d.value, sentValue) && d.at >= t0)
  if (!s) return null
  const readAt = ticks.filter((t) => t > s.at).sort((a, b) => a - b)[0]
  if (readAt === undefined) return null // 아직 그 값을 읽은 바퀴가 없음 — 덮였다고 말할 수 없음
  const by = ds.find((d) => d.src === 'td' && d.call && d.at > s.at && d.at < readAt && !same(d.value, sentValue) && same(d.value, reply(d.call.value)))
  return by ? { by, readAt } : null
}
