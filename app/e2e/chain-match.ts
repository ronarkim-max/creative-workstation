/**
 * FX-15 3차(Codex 2차 FAIL) — i119-chain 시험이 장부(__cwChain)에서 '그 입력의 단계'를 고르는 규칙. 순수 함수(단위 시험: tools/chain-match.test.ts).
 *
 * (a) 보낸 뒤의 단계만: 그물 바퀴(mesh-runner tick)는 setInterval 한 번 안에서 **동기로** 시각(nowMs)을 잡고 받은 값을 읽고 단계를 만든다.
 *     값은 바퀴 밖(다른 일감)에서만 들어오므로, 보내기 직전에 잰 앱 시각 t0보다 앞선 sentAt으로 그 값의 단계가 생길 수 없다 → 창(TICK) 없이 sentAt ≥ t0.
 *     (2차의 'TICK=200 · 한 바퀴 100 ms까지 앞섬'은 이 구조와 맞지 않는 서술이었다 — 뺌.) 더해 보내기와 **같은 일감에서** 찍은 장부 단계 열쇠(key)는 받지 않는다
 *     (보내기 전에 이미 있던 같은 값 단계는 sentAt과 상관없이 제외).
 * (b) 다시 보냄은 실제로 덮인 기록이 있을 때만: 보낸 뒤 앱이 그 TD 받기에서 **처음 읽은 값**(장부 observe 인자 — 바퀴 시각 nowMs와 읽은 값)이 보낸 값이 아니고,
 *     그 값이 보낸 뒤 · 읽기 전 마지막으로 들어온 가짜 TD 답(그 호출 값의 계산과 맞음)일 때. (3차 첫 판은 expire 인자를 '읽은 바퀴'로 썼음 — 읽은 값 자체를 보도록 바꿈: Codex 3차)
 * (d) 막힘 뒤 이어짐: continuedAfterBlocked(관찰을 전제로 하지 않음).
 * (c) 직접 결과: 같은 사건 안 뒤 단계 가운데, 원인 시각(sentAt − appMs)이 그 단계가 관찰된 시각(seenBy.at)과 같은 단계 — 앱이 그 관찰을 원인으로 보낸 것.
 */
export type Step = { key: string; program: string; state: string; value: number; sentAt: number; appMs?: number; seenAt?: number; sched?: boolean }
export type Ev = { id: string; steps: Step[] }
export type Mark = { t0: number; keys: string[] }
/** 앱에 들어온 TD 값 — 시험이 보낸 것(test) · 가짜 TD가 motion 호출에 답한 것(td: 그 호출 값·시각) */
export type Delivery = { src: 'test' | 'td'; value: number; at: number; call?: { value: number; at: number }; seq?: number }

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
/**
 * 막힌 단계 뒤로 이어진 단계(있으면 안 됨) — directNext와 **따로**(directNext는 관찰을 전제로 해 막힌 단계에선 늘 null: Codex 3차).
 * 같은 사건 안 그 단계 뒤의 downstream 프로그램 단계 가운데 원인 시각(sentAt − appMs)이 막힌 단계를 보낸 때 이후이면서 **같은 사건의 다른 단계 관찰 시각으로 설명되지 않는** 것
 * (원인 시각이 없으면 보낸 때로 봄). 막힌 단계 자체가 관찰됐으면(막혔는데 다음 입력이 그 값으로 바뀜) 그것도 이어짐.
 */
export function continuedAfterBlocked(ev: Ev, i: number, downstream: readonly string[]): Step[] {
  const s = ev.steps[i]
  if (!s) return []
  const out: Step[] = s.seenAt !== undefined ? [s] : []
  const seen = ev.steps.filter((x, k) => k !== i && x.seenAt !== undefined).map((x) => x.seenAt!)
  for (const x of ev.steps.slice(i + 1)) {
    if (!downstream.includes(x.program)) continue
    const cause = x.appMs !== undefined ? x.sentAt - x.appMs : x.sentAt
    if (cause < s.sentAt) continue
    // 다른(가는 중이던) 단계의 관찰이 원인. 한계(Codex 4차): 이것은 **시각 일치**로 원인을 짐작하는 것 — 장부는 원인 단계의 열쇠를 적지 않아 명시적 연결이 아님.
    // 같은 사건의 다른 단계가 같은 바퀴(같은 nowMs)에 관찰되면 그 관찰이 진짜 원인이 아니어도 제외될 수 있음(그 관찰 단계가 이 단계보다 앞인지도 안 봄).
    // 그래서 '항상 자동 통과'는 막지만 '모든 잘못된 후속 송신을 잡음'은 보장하지 않음 · 늦은 송신은 시험이 1.5초 더 본 범위까지만.
    if (x.appMs !== undefined && seen.some((t) => Math.abs(t - cause) < 1e-6)) continue
    out.push(x)
  }
  return out
}

/** 앱이 그 받기에서 실제로 읽은 값(장부 observe(read, value, at) 그대로 — at = 그 그물 바퀴 시각 nowMs) */
export type Read = { at: number; value: number; seq?: number }
/** observe 기록 하나(받기 식별자 read · 사람 이름 label — mesh-runner가 받기 노드 이름에서 '…받기: ' 뒤를 넘김) */
export type ReadRec = { read: string; label: string; value: number; at: number; seq?: number }
/**
 * 이름(label)이 name에 맞는 받기 **하나**의 읽기만 — 맞는 받기가 0개·2개 넘으면 던짐(값이 같다는 것으로 받기를 고르지 않음: Codex 4차).
 */
export function readsOf(recs: readonly ReadRec[], name: RegExp): Read[] {
  const ids = [...new Set(recs.filter((r) => name.test(r.label)).map((r) => r.read))]
  if (ids.length !== 1) throw new Error(`이름 ${name}에 맞는 받기가 ${ids.length}개(${ids.join(', ')}) — 하나여야 함`)
  return recs.filter((r) => r.read === ids[0]).map((r) => ({ at: r.at, value: r.value, ...(r.seq !== undefined ? { seq: r.seq } : {}) }))
}
/**
 * 시험이 보낸 값(sentValue, 보낸 시각 ≥ t0)이 앱이 읽기 전에 가짜 TD 답으로 덮였나 — 덮은 답과 그 값을 읽은 때, 아니면 null.
 * reads = 그 TD 받기에서 앱이 읽은 값들(장부 observe를 감싸 적음). 보낸 뒤 **처음 읽은 값**이 보낸 값이면 덮이지 않음. 다른 값이면 그 값이
 * 보낸 뒤 · 읽기 전에 들어온 가짜 TD 답(그 호출 값으로 낼 값 = spin = motion · 0.37 소수)이고 그 구간의 **마지막** 도착이어야 덮음.
 */
/** 순서 열쇠: 페이지 안 한 줄 번호(seq — 도착·읽기마다 늘림)가 있으면 그것, 없으면 시각(같은 ms로 깎인 시각에선 순서가 모호 — 6차 실측) */
const ord = (x: { at: number; seq?: number }) => x.seq ?? x.at
export function overwrittenBy(ds: readonly Delivery[], reads: readonly Read[], sentValue: number, t0: number, reply: (call: number) => number): { by: Delivery; readAt: number } | null {
  const s = ds.find((d) => d.src === 'test' && same(d.value, sentValue) && d.at >= t0)
  if (!s) return null
  const r = reads.filter((x) => ord(x) > ord(s)).sort((a, b) => ord(a) - ord(b))[0]
  if (!r || same(r.value, sentValue)) return null // 아직 안 읽음 · 그 값을 읽었음
  const between = ds.filter((d) => ord(d) > ord(s) && ord(d) < ord(r)).sort((a, b) => ord(a) - ord(b))
  const by = between.at(-1)
  return by && by.src === 'td' && by.call && same(by.value, r.value) && same(by.value, reply(by.call.value)) ? { by, readAt: r.at } : null
}

/**
 * 보낸 값이 앱에서 ms 동안 **이어졌나** — 8차부터 판정에 쓰지 않고 실패 메시지의 진단에만(지연은 바뀐 값을 사건으로 기록해 짧은 입력도 내보냄 —
 * 유지 입력·짧은 펄스는 i119-delay.spec.ts가 따로 판정. 6차의 'cutShort면 다시 보냄'은 조건 변경이라 뺌: Codex 6차 6).
 * 셋으로 나눔(6차는 null 하나를 '600 ms 넘게 이어짐'으로 적어 과장 — Codex 6차 7):
 *  - cut: 보낸 뒤 처음 그 값을 읽은 때부터 ms 안에 다른 값을 읽음(그 값이 보낸 뒤 · 그 읽기 전 마지막으로 들어온 가짜 TD 답이면 by)
 *  - held: 그 창 안의 읽기가 모두 그 값이고, 창 끝(first + ms) 이후의 읽기도 있어 **창 전체를 봤음**
 *  - unobserved: 보낸 값이 없음 · 그 값을 읽은 기록이 없음 · 읽기가 창 끝까지 가지 않음(바뀌었는지 모름 — 이어졌다고 하지 않음)
 */
export type HeldResult = { kind: 'cut'; readAt: number; value: number; by: Delivery | null } | { kind: 'held'; firstAt: number; lastAt: number } | { kind: 'unobserved'; why: string }
export function cutShort(ds: readonly Delivery[], reads: readonly Read[], sentValue: number, t0: number, ms: number, reply: (call: number) => number): HeldResult {
  const s = ds.find((d) => d.src === 'test' && same(d.value, sentValue) && d.at >= t0)
  if (!s) return { kind: 'unobserved', why: '보낸 기록 없음' }
  const after = reads.filter((x) => ord(x) > ord(s)).sort((a, b) => ord(a) - ord(b))
  const first = after.find((x) => same(x.value, sentValue))
  if (!first) return { kind: 'unobserved', why: '보낸 뒤 그 값을 읽은 기록 없음' }
  const cut = after.find((x) => ord(x) > ord(first) && x.at < first.at + ms && !same(x.value, sentValue))
  if (!cut) {
    const end = after.find((x) => x.at >= first.at + ms)
    if (!end) return { kind: 'unobserved', why: `읽기가 ${ms} ms 창 끝까지 가지 않음(마지막 읽기 ${((after.at(-1)?.at ?? first.at) - first.at).toFixed(0)} ms)` }
    return { kind: 'held', firstAt: first.at, lastAt: end.at }
  }
  const by = ds.filter((d) => ord(d) > ord(s) && ord(d) < ord(cut)).sort((a, b) => ord(a) - ord(b)).at(-1) ?? null
  return { kind: 'cut', readAt: cut.at, value: cut.value, by: by && by.src === 'td' && by.call && same(by.value, cut.value) && same(by.value, reply(by.call.value)) ? by : null }
}
/** 진단 한 줄(실패 메시지용) */
export function heldWords(h: HeldResult, t0: number, ms: number): string {
  if (h.kind === 'cut') return `입력이 ${(h.readAt - t0).toFixed(0)} ms에 ${h.value.toFixed(4)}로 바뀜(${h.by ? '가짜 TD 답' : '가짜 TD 답 아님'})`
  if (h.kind === 'held') return `입력은 읽은 때부터 ${ms} ms 창 끝까지 이어짐(창 뒤 읽기 ${(h.lastAt - h.firstAt).toFixed(0)} ms)`
  return `입력이 이어졌는지 모름 — ${h.why}`
}
