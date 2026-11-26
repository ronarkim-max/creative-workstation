/**
 * RUE-13 P1-msg Pd → 앱 사건 보고 꼴(검토 1차 2·4·5). 소리 스레드는 사건을 JS 객체·글로 만들지 않는다:
 *  - 트랙마다 미리 만든 Float64Array 둘(PD_EV_POOL)을 돌려 쓴다. 보고 때 C 사건 칸을 그 하나에 옮기고(pd-msg evTake), 보고 메시지에 **옮겨(transfer)** 보낸다.
 *    메인이 다 읽고 돌려주면('pd-ev-back' → 커널 message { evBack }) 다시 쓴다. 돌아온 것이 없으면 사건은 C 칸에 남아 기다린다(넘치면 C가 버린 수를 셈).
 *  - 묶음(PdEvPack)은 트랙마다 한 개를 고쳐 쓴다(보고마다 새 객체 없음). 사건 꼴(칸 차례): [순번, 프레임, 이름 기호, 선택자 기호, n, more, (종류, 값)×n]
 *    종류 0 수 · 1 기호(값 = 기호 주소) · 2 그 밖. 기호 주소의 글은 **그 엔진에서 처음 볼 때만** syms에 실음(글 하나 할당 — 상한 PD_EV_SYMS, 넘으면 symOver로 셈).
 *  - gen = 엔진 세대(커널이 엔진을 새로 만들 때마다 +1). 순번(seq)은 엔진 안에서만 오르므로 메인 커서는 (세대, 순번)이다(pd-out.ts).
 */
import { PD_EV_ARGS } from './pd-msg.ts'
import type { EngineMsg, PdAtom } from './pd-msg.ts'

export const PD_EV_POOL = 2
/** 엔진 하나에서 이름을 실어 보낼 기호 수 상한(그 뒤 새 기호는 주소만 — 메인에 '?'로) */
export const PD_EV_SYMS = 4096
export interface PdEvPack { gen: number; b: Float64Array | null; n: number; drop: number; fdrop: number; syms: (number | string)[]; symOver: number }
export interface PdEvent { gen: number; seq: number; frame: number; name: string; sel: string; atoms: PdAtom[]; more?: number }

let GEN = 0
/** 커널 트랙(엔진 하나)에 붙는 사건 보고 상태 */
export function evState(e: EngineMsg) {
  const cap = e.evCap(), pool: Float64Array[] = []
  for (let i = 0; i < PD_EV_POOL && cap > 0; i++) pool.push(new Float64Array(cap))
  const known = new Set<number>(), dropped = new Int32Array(2)
  const pack: PdEvPack = { gen: ++GEN, b: null, n: 0, drop: 0, fdrop: 0, syms: [], symOver: 0 }
  const see = (p: number) => { if (p <= 0 || known.has(p)) return; if (known.size >= PD_EV_SYMS) { pack.symOver++; return } known.add(p); pack.syms.push(p, e.symName(p)) }
  return {
    pack, cap,
    get waiting() { return pool.length === 0 },
    /** 보고 때: 쌓인 사건(또는 버린 수)이 있고 빈 칸이 있으면 옮겨 묶음을 돌려줌 · 아니면 null(사건은 C에서 기다림) */
    take(): PdEvPack | null {
      if (!cap || !e.evCount()) { return null }
      const b = pool.pop(); if (!b) return null
      const k = e.evTake(b, dropped)
      pack.b = b; pack.n = k; pack.drop = dropped[0]!; pack.fdrop = dropped[1]!; pack.syms.length = 0; pack.symOver = 0
      for (let i = 0; i < k;) { see(b[i + 2]!); see(b[i + 3]!); const n = b[i + 4]!; i += 6; for (let a = 0; a < n; a++, i += 2) if (b[i] === 1) see(b[i + 1]!) }
      return pack
    },
    /** 메인이 돌려준 칸 */
    back(b: unknown): boolean { if (!(b instanceof Float64Array) || b.length !== cap || pool.length >= PD_EV_POOL) return false; pool.push(b); return true },
  }
}

/** 메인(또는 시험): 묶음 → 사건들. names = 그 세대의 기호 글(묶음의 syms로 채움) */
export function decodePdEv(pk: PdEvPack, names: Map<number, string>, gen = pk.gen): PdEvent[] {
  for (let i = 0; i + 1 < pk.syms.length; i += 2) names.set(pk.syms[i] as number, pk.syms[i + 1] as string)
  const out: PdEvent[] = [], b = pk.b
  if (!b) return out
  const nm = (p: number) => names.get(p) ?? '?'
  for (let i = 0; i < pk.n;) {
    const seq = b[i]!, frame = b[i + 1]!, name = nm(b[i + 2]!), sel = nm(b[i + 3]!), n = Math.min(b[i + 4]!, PD_EV_ARGS), more = b[i + 5]!
    i += 6
    const atoms: PdAtom[] = []
    for (let a = 0; a < n; a++, i += 2) atoms.push(b[i] === 0 ? b[i + 1]! : b[i] === 1 ? nm(b[i + 1]!) : 0)
    const ev: PdEvent = { gen, seq, frame, name, sel, atoms }
    if (more > n) ev.more = more
    out.push(ev)
  }
  return out
}
