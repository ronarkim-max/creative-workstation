/**
 * RUE-13 P1-msg(Pd 통합 엔진 계획 §10, 사용자 승인 11-26): 앱 ↔ Pd 메시지 형식화 — pd-kernel.ts에서 쓰는 부분을 자기 파일로(크기 상한).
 *  - 앱 → Pd: symbol·list(수와 글 섞임)·bang·anything을 표본 시각(at = 엔진 프레임, 처리기 currentFrame 꼴)과 함께.
 *    뜻은 FUDI `; 이름 원자…`와 같다: 원자 [] = bang · 첫 원자가 글이면 선택자(['symbol','x'] · ['set',3] · ['foo',1]) · 수 하나 = float · 그 밖 = list.
 *    시각이 있으면 커널 큐(미리 잡은 칸 PD_MSG_Q)에 시각 차례로 두었다가 그 블록을 그리기 **전에** 블록 안 오프셋과 함께 Pd 시계로(pde_msg —
 *    pde_at과 같은 꼴: [vline~]은 그 표본에서). 지난 시각은 그 블록 처음(늦음으로 셈) · 큐가 차면 거절(버림으로 셈).
 *  - Pd → 앱: 듣는 [s cw_out_…]의 메시지 하나하나를 C 사건 큐(PD_EV_CAP)에 시각·순번과 함께 → 보고 때 events()로 비움. 넘치면 앞 것을 지키고 버린 수.
 *    수는 예전처럼 이름별 마지막 값(take — 연속 값)에도 남는다. 사건 큐가 그 밖의 길이다(둘을 나눔).
 *  - 할당: 블록마다 도는 길(큐 넣기·꺼내기·C 쓰기)은 미리 만든 배열만 씀. 사건을 JS 객체로 만드는 것은 보고 때만(보고 자체가 객체를 만듦).
 */
// oxlint-disable no-explicit-any
/** 메시지 하나의 원자 상한(C PDE_MSGARGS와 같음) */
export const PD_MSG_ARGS = 32
/** 시각 붙은 메시지 큐 칸(C PDE_MSGN과 같음 — 한 블록에 다 들어가도록 같은 수) */
export const PD_MSG_Q = 256
/** Pd → 앱 사건 큐 칸(C PDE_EVN) · 사건 하나에 담는 원자(C PDE_EVARGS) */
export const PD_EV_CAP = 1024
export const PD_EV_ARGS = 32
const NAME_MAX = 127

export interface PdEvent { seq: number; frame: number; name: string; sel: string; atoms: (number | string)[]; more?: number }
export type PdAtom = number | string

/** 이름·글 원자로 쓸 수 있나(ASCII 보이는 글자 · 빈칸·제어 글자 없음 · 1..127바이트) */
export function okWord(s: unknown): s is string {
  if (typeof s !== 'string' || s.length < 1 || s.length > NAME_MAX) return false
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); if (c < 0x21 || c > 0x7e) return false }
  return true
}
/** 원자 목록 검사(수는 유한 · 글은 okWord · PD_MSG_ARGS까지) */
export function okAtoms(a: unknown): a is PdAtom[] {
  if (!Array.isArray(a) || a.length > PD_MSG_ARGS) return false
  for (let i = 0; i < a.length; i++) { const v = a[i]; if (typeof v === 'number') { if (!Number.isFinite(v)) return false } else if (!okWord(v)) return false }
  return true
}
const cz = (mem: any, p: number) => { const m = new Uint8Array(mem.buffer); let s = ''; for (let i = p; m[i] !== 0 && i < m.length; i++) s += String.fromCharCode(m[i]!); return s }

/** pdEngine에 붙는 메시지 손잡이(x = wasm exports · mem = 메모리 · inb = 입력 칸 보기(자라면 새로)) */
export function engineMsg(x: any, mem: () => any, inb: () => Uint8Array) {
  let buf: unknown = null, meta: Int32Array | null = null, num: Float32Array | null = null
  const views = () => { const b = mem().buffer; if (b !== buf) { buf = b; meta = new Int32Array(b, x.pde_msgmeta(), PD_MSG_ARGS * 3); num = new Float32Array(b, x.pde_msgnum(), PD_MSG_ARGS) } }
  const has = !!x.pde_msg
  return {
    /** [r name]에 atoms[from, from+n)을 frames 표본 뒤(0 = 바로). 1 보냄/예약 · 2 칸이 차서 바로 · 0 받는 곳 없음·잘못(예전 wasm 포함) */
    msg(name: string, atoms: ArrayLike<PdAtom>, frames: number, from = 0, n = atoms.length): number {
      if (!has || !okWord(name) || n < 0 || n > PD_MSG_ARGS) return 0
      views(); const b = inb(), cap = b.length
      for (let i = 0; i < name.length; i++) b[i] = name.charCodeAt(i)
      let pos = name.length
      for (let i = 0; i < n; i++) {
        const v = atoms[from + i]!
        if (typeof v === 'number') { if (!Number.isFinite(v)) return 0; meta![i * 3] = 0; num![i] = v; continue }
        if (!okWord(v) || pos + v.length >= cap) return 0
        meta![i * 3] = 1; meta![i * 3 + 1] = pos; meta![i * 3 + 2] = v.length
        for (let j = 0; j < v.length; j++) b[pos + j] = v.charCodeAt(j)
        pos += v.length
      }
      return x.pde_msg(name.length, n, frames) as number
    },
    /** 남은 예약 칸(예전 wasm 0) */
    msgFree: (): number => (x.pde_msg_free ? (x.pde_msg_free() as number) : 0),
    /** 다음 그리기 첫 프레임(엔진 프레임) — 사건 시각의 기준 */
    frame(f: number) { if (x.pde_frame) x.pde_frame(f) },
    /** 쌓인 사건(차례대로)과 그 사이 버린 수, 비움(예전 wasm: 빈 것) */
    events(): { ev: PdEvent[]; drop: number } {
      if (!x.pde_ev_count) return { ev: [], drop: 0 }
      const c = x.pde_ev_count() as number
      if (!c) { const d = x.pde_ev_clear() as number; return { ev: [], drop: d } }
      const m = mem(), ev: PdEvent[] = new Array(c)
      for (let i = 0; i < c; i++) {
        const n = x.pde_ev_n(i) as number, more = x.pde_ev_more(i) as number, atoms: PdAtom[] = new Array(n)
        for (let k = 0; k < n; k++) { const t = x.pde_ev_atype(i, k) as number; atoms[k] = t === 1 ? cz(m, x.pde_ev_sym(i, k)) : t === 0 ? (x.pde_ev_float(i, k) as number) : 0 }
        const e: PdEvent = { seq: x.pde_ev_seq(i), frame: x.pde_ev_frame(i), name: cz(m, x.pde_ev_name(i)), sel: cz(m, x.pde_ev_sel(i)), atoms }
        if (more > n) e.more = more
        ev[i] = e
      }
      return { ev, drop: x.pde_ev_clear() as number }
    },
    /** Pd getbytes·resizebytes 수(시험용 관측 — 세지 않는 판 −1) */
    allocs: (): number => (x.pde_allocs ? (x.pde_allocs() as number) : -1),
  }
}
export type EngineMsg = ReturnType<typeof engineMsg>

/** 시각 붙은 메시지 큐(커널 트랙마다 하나 · 칸 미리) — 시각 차례, 같은 시각은 넣은 차례 */
export function msgQueue() {
  const at = new Float64Array(PD_MSG_Q), n = new Int32Array(PD_MSG_Q), name: string[] = new Array(PD_MSG_Q).fill('')
  const atoms: PdAtom[] = new Array(PD_MSG_Q * PD_MSG_ARGS).fill(0)
  const order = new Int32Array(PD_MSG_Q), free = new Int32Array(PD_MSG_Q)
  for (let i = 0; i < PD_MSG_Q; i++) free[i] = PD_MSG_Q - 1 - i
  let count = 0, nfree = PD_MSG_Q
  return {
    get count() { return count },
    /** 넣기 → false면 칸이 참(원자는 미리 검사한 것) */
    push(nm: string, a: ArrayLike<PdAtom>, t: number): boolean {
      if (!nfree) return false
      const s = free[--nfree]!
      at[s] = t; n[s] = a.length; name[s] = nm
      for (let i = 0; i < a.length; i++) atoms[s * PD_MSG_ARGS + i] = a[i]!
      let j = count; while (j > 0 && at[order[j - 1]!]! > t) { order[j] = order[j - 1]!; j-- }
      order[j] = s; count++
      return true
    },
    /** 블록 [b0, b0+64)을 그리기 전: 그 안(과 지난) 메시지를 차례대로 엔진에 → 늦게 보낸 수. 예약 칸이 모자라면 그 블록 것을 모두 바로(차례 지킴 · 늦음) */
    deliver(e: EngineMsg, b0: number, block: number): number {
      let k = 0; while (k < count && at[order[k]!]! < b0 + block) k++
      if (!k) return 0
      const room = e.msgFree() >= k
      let late = 0
      for (let j = 0; j < k; j++) {
        const s = order[j]!
        let off = at[s]! - b0
        if (off < 0 || !room) { late++; off = 0 }
        e.msg(name[s]!, atoms, off, s * PD_MSG_ARGS, n[s]!)
        free[nfree++] = s
      }
      order.copyWithin(0, k, count); count -= k
      return late
    },
  }
}
