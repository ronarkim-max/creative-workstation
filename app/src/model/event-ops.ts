/**
 * D4(FC-12 · 명세 spec/D1-D9_APPROVED_20261202.html D4) typed event 연산 — 사건(bang·symbol·list·수)을 **잃지 않고** 셈·잡기·고르기·늦추기.
 * 새 엔진·새 패널 없음: 기존 그물 Pd 받기 노드(external { program 'pd', path, chan })에 선택 칸 `events`(연산 글 한 줄)를 더한다.
 *   그 칸이 있으면 받기 노드의 값 = 이 연산의 값(Counter 수 · S&H 값 · Pulse 0/1 …), 없으면 예전 그대로(마지막 수 값).
 * 사건 원천: Pd → 앱 사건 큐(pd-ev.ts · pd-out.ts — RUE P1-msg에서 승인된 공평 분배·'사건 수만큼 허용' 조건 그대로, 여기서는 읽기만).
 * 결정적: 같은 사건 차례 + 같은 읽는 시각이면 같은 값(실시간 = 기록 재생 — D4-T07). 실시간 쪽(eventOpsLive)과 재생(runEventOps)이 같은 step 함수를 쓴다.
 * 시각 = 사건의 엔진 프레임(처리기 표본 시계) · 읽는 때도 그 시계(마지막 처리기 보고 프레임) — 앱 시계와 섞지 않음. 보고는 약 85 ms마다라 실시간 값은 그 단위로 늦음(정직).
 *
 * 연산 글: 단계를 '|'로 잇고 마지막은 값 연산 하나.
 *   고르기·바꾸기(앞쪽, 0개 이상): `filter <bang|float|symbol|list|낱말>` · `route <낱말>`(Pd [route] — 첫 낱말이 같으면 그것을 떼고 나머지) · `delay <ms>`(그만큼 늦게 닿음)
 *   값(끝, 하나): `counter`(사건마다 +1) · `sh`(수가 든 사건의 첫 수를 잡아 둠) · `pulse <ms>`(사건 뒤 그 시간 동안 1) · `trigger`(사건 뒤 처음 읽을 때 한 번 1) ·
 *               `state`(마지막 값 — 수는 그 수, 글은 처음 본 차례 번호 1·2·3…, bang은 그대로)
 * 범위 밖: 별도 스크립팅 엔진(D4 범위 밖) · 무제한 기록.
 */
export type EvAtom = number | string
/** 사건 하나(엔진 프레임 · 차례 · 낱말) — Pd anything은 [선택자, …원자] 낱말로 */
/** gen = 처리기 세대(메인이 매김 — 처리기·엔진을 다시 띄우면 +1 · seq와 frame은 세대마다 새로 셈). 없으면 세대 하나(기록 재생) */
export interface TypedEvent { gen?: number; seq: number; frame: number; sel: string; words: EvAtom[] }
export type EvStep = { k: 'filter'; what: string } | { k: 'route'; word: string } | { k: 'delay'; ms: number }
export type EvOut = { k: 'counter' } | { k: 'sh' } | { k: 'pulse'; ms: number } | { k: 'trigger' } | { k: 'state' }
export interface EvPlan { steps: EvStep[]; out: EvOut }
export const EV_TEXT_MAX = 200
const STD = new Set(['bang', 'float', 'symbol', 'list'])

/** Pd 사건 → 사건(낱말 규칙: bang [] · float [n] · symbol [글] · list [원자…] · anything [선택자, 원자…]) */
export function fromPd(e: { gen?: number; seq: number; frame: number; sel: string; atoms: EvAtom[] }): TypedEvent {
  return { ...(e.gen !== undefined ? { gen: e.gen } : {}), seq: e.seq, frame: e.frame, sel: e.sel, words: STD.has(e.sel) ? [...e.atoms] : [e.sel, ...e.atoms] }
}

/** 연산 글 → 계획(못 읽으면 이유) */
/** 작품 파일에 담을 수 있는 사건 연산 글 길이(검토 E4 — 못 읽는 글도 이 안이면 보존) */
export const EVENT_OPS_MAX = 1000
export function parseEventOps(text: string): EvPlan | { error: string } {
  if (typeof text !== 'string' || !text.trim()) return { error: '빈 글' }
  if (text.length > EV_TEXT_MAX) return { error: `${EV_TEXT_MAX}자까지` }
  const parts = text.split('|').map((x) => x.trim().split(/\s+/))
  const steps: EvStep[] = []
  for (let i = 0; i < parts.length; i++) {
    const [w, a, ...rest] = parts[i]!, last = i === parts.length - 1
    if (rest.length) return { error: `${i + 1}번째 단계: 낱말이 너무 많음` }
    const ms = Number(a)
    if (last) {
      if (w === 'counter' || w === 'sh' || w === 'trigger' || w === 'state') { if (a !== undefined) return { error: `${w}은 값을 받지 않음` }; return { steps, out: { k: w } } }
      if (w === 'pulse') { if (!(ms > 0 && ms <= 60000)) return { error: 'pulse <ms>(0 초과 60000까지)' }; return { steps, out: { k: 'pulse', ms } } }
      return { error: '끝은 counter · sh · pulse <ms> · trigger · state 중 하나' }
    }
    if (w === 'filter' && a) steps.push({ k: 'filter', what: a })
    else if (w === 'route' && a) steps.push({ k: 'route', word: a })
    else if (w === 'delay' && ms >= 0 && ms <= 60000) steps.push({ k: 'delay', ms })
    else return { error: `${i + 1}번째 단계: filter <선택자|낱말> · route <낱말> · delay <ms>` }
  }
  return { error: '끝 단계가 없음' }
}

const asWord = (x: EvAtom) => (typeof x === 'number' ? String(x) : x)
const selOf = (w: EvAtom[]) => (w.length === 0 ? 'bang' : w.length === 1 ? (typeof w[0] === 'number' ? 'float' : 'symbol') : 'list')
/** 앞 단계들(고르기·바꾸기)을 사건 하나에 — 지나면 바뀐 사건(늦춘 프레임 포함), 걸리면 null. 낱말 차례·내용은 그대로(D4-T05) */
export function passSteps(steps: readonly EvStep[], e: TypedEvent, sr: number): TypedEvent | null {
  let x: TypedEvent = e
  for (const s of steps) {
    if (s.k === 'filter') { const first = x.words[0]; if (!(x.sel === s.what || (first !== undefined && asWord(first) === s.what))) return null }
    else if (s.k === 'route') { const first = x.words[0]; if (first === undefined || asWord(first) !== s.word) return null; const w = x.words.slice(1); x = { ...x, sel: selOf(w), words: w } }
    else x = { ...x, frame: x.frame + (s.ms * sr) / 1000 }
  }
  return x
}

/** 값 연산 상태(한 받기 노드) */
/** gen·seq = 마지막으로 본 사건(세대 안 차례) · missed = 같은 세대 안에서 건너뛴 사건 수 · gens = 세대가 바뀐 횟수(새 세대 첫 사건 앞은 시작 번호를 몰라 셈하지 않음 — 지어내지 않음) */
export interface EvState { count: number; held: number; lastAt: number; fired: boolean; last: number; syms: Map<string, number>; pending: TypedEvent[]; gen: number | null; seq: number; missed: number; gens: number }
export const evStateNew = (): EvState => ({ count: 0, held: 0, lastAt: -Infinity, fired: false, last: 0, syms: new Map(), pending: [], gen: null, seq: -1, missed: 0, gens: 0 })

function apply(out: EvOut, st: EvState, e: TypedEvent) {
  if (out.k === 'counter') st.count++
  else if (out.k === 'sh') { const n = e.words.find((w) => typeof w === 'number'); if (typeof n === 'number') st.held = n }
  else if (out.k === 'pulse') st.lastAt = e.frame
  else if (out.k === 'trigger') st.fired = true
  else { const w = e.words[0]; if (typeof w === 'number') st.last = w; else if (typeof w === 'string') { if (!st.syms.has(w)) st.syms.set(w, st.syms.size + 1); st.last = st.syms.get(w)! } }
}
/** 사건 넣기(도착 차례 = seq 차례 — 이미 본 seq는 버림 · 건너뛴 seq는 missed로 셈) */
export function feed(plan: EvPlan, st: EvState, events: readonly TypedEvent[], sr: number) {
  for (const e of events) {
    const g = e.gen ?? 0
    if (st.gen !== null && g < st.gen) continue // 지난 세대(이미 넘어감)
    if (st.gen === null || g > st.gen) { // 새 세대(검토 E3: 예전엔 gen×1e9+seq 차이를 누락으로 셈 → 999,999,997)
      if (st.gen !== null) {
        st.gens++
        // 지난 세대에서 늦춰 둔 사건은 그 세대 시계로는 더 닿지 않음 → 세대가 바뀐 지금 차례대로 적용(잃지 않음)
        for (const p of st.pending.splice(0)) apply(plan.out, st, p)
      }
      st.gen = g; st.seq = e.seq - 1 // 새 세대 첫 사건 앞은 시작 번호를 모름 → 누락으로 세지 않음
    }
    if (e.seq <= st.seq) continue
    if (st.seq >= 0 && e.seq > st.seq + 1) st.missed += e.seq - st.seq - 1 // 같은 세대 안에서 보관이 밀려 못 받은 사건(정직하게 셈 — 지어내지 않음)
    st.seq = e.seq
    const x = passSteps(plan.steps, e, sr)
    if (x) st.pending.push(x)
  }
  st.pending.sort((a, b) => a.frame - b.frame || a.seq - b.seq) // 늦춘 사건: 닿는 프레임 차례(같으면 원래 차례)
}
/** now(엔진 프레임)에 읽음: 닿은 사건을 차례로 적용한 뒤 값 */
export function read(plan: EvPlan, st: EvState, now: number, sr: number): number {
  let i = 0
  while (i < st.pending.length && st.pending[i]!.frame <= now) apply(plan.out, st, st.pending[i++]!)
  if (i) st.pending.splice(0, i)
  const o = plan.out
  if (o.k === 'counter') return st.count
  if (o.k === 'sh') return st.held
  if (o.k === 'pulse') return now - st.lastAt < (o.ms * sr) / 1000 ? 1 : 0
  if (o.k === 'trigger') { const v = st.fired ? 1 : 0; st.fired = false; return v }
  return st.last
}
/** 기록 재생(D4-T07): 사건 기록 전체 + 읽는 프레임들 → 값들(실시간 길과 같은 feed·read) */
export function runEventOps(plan: EvPlan, events: readonly TypedEvent[], reads: readonly number[], sr: number): number[] {
  const st = evStateNew(), out: number[] = []
  let j = 0
  for (const now of reads) { const upto: TypedEvent[] = []; while (j < events.length && events[j]!.frame <= now) upto.push(events[j++]!); feed(plan, st, upto, sr); out.push(read(plan, st, now, sr)) }
  return out
}
