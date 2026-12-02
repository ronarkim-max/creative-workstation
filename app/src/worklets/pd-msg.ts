/**
 * RUE-13 P1-msg(Pd 통합 엔진 계획 §10, 사용자 승인 11-26): 앱 ↔ Pd 메시지 형식화 — pd-kernel.ts에서 쓰는 부분을 자기 파일로(크기 상한).
 *  - 앱 → Pd: symbol·list(수와 글 섞임)·bang·anything을 표본 시각(at = 엔진 프레임, 처리기 currentFrame 꼴)과 함께.
 *    뜻은 FUDI `; 이름 원자…`와 같다: 원자 [] = bang · 첫 원자가 글이면 선택자(['symbol','x'] · ['set',3] · ['foo',1]) · 수 하나 = float · 그 밖 = list.
 *    시각이 있으면 커널 큐(미리 잡은 칸 PD_MSG_Q)에 시각 차례로 두었다가 그 블록을 그리기 **전에** 블록 안 오프셋과 함께 Pd 시계로(pde_msg —
 *    pde_at과 같은 꼴: [vline~]은 그 표본에서). 지난 시각은 그 블록 처음(늦음) · 예약 칸이 모자라면 앞당김 · 받는 곳 없음·잘못은 따로 셈 · 큐가 차면 거절(버림).
 *  - Pd → 앱 사건(보고 꼴·풀기)은 pd-ev.ts.
 *  - 할당: 블록마다 도는 길(큐 넣기·꺼내기·C 쓰기)은 미리 만든 배열만 씀(tools/pd-msg-gc.ts가 GC로 잼).
 */
// oxlint-disable no-explicit-any
/** 메시지 하나의 원자 상한(C PDE_MSGARGS와 같음) */
export const PD_MSG_ARGS = 32
/** 시각 붙은 메시지 큐 칸(C PDE_MSGN과 같음 — 한 블록에 다 들어가도록 같은 수) */
export const PD_MSG_Q = 256
/** Pd → 앱 사건 칸(C PDE_EVN — bang·symbol·list·anything) · 수 사건 칸(C PDE_FEVN, 따로 — 연속 수가 사건 칸을 다투지 않게) · 사건 하나에 담는 원자(C PDE_EVARGS) */
export const PD_EV_CAP = 1024
export const PD_FEV_CAP = 1024
export const PD_EV_ARGS = 32
const NAME_MAX = 127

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

/** pdEngine에 붙는 메시지 손잡이(x = wasm exports · mem = 메모리 · inb = 입력 칸 보기(자라면 새로)).
 *  메모리 보기(원자 칸·사건 읽기 칸)는 엔진을 만들 때 한 번 만들고, wasm 메모리가 자랐을 때만 다시 만든다(그때 한 번 할당 — 검토 1차 5). */
export function engineMsg(x: any, mem: () => any, inb: () => Uint8Array) {
  let buf: unknown = null, meta: Int32Array | null = null, num: Float32Array | null = null, drain: Float64Array | null = null, m8: Uint8Array | null = null, cut = false
  const views = () => {
    const b = mem().buffer; if (b === buf) return
    buf = b
    if (x.pde_msgmeta) { meta = new Int32Array(b, x.pde_msgmeta(), PD_MSG_ARGS * 3); num = new Float32Array(b, x.pde_msgnum(), PD_MSG_ARGS) }
    if (x.pde_drainbuf) drain = new Float64Array(b, x.pde_drainbuf(), x.pde_drain_cap())
    m8 = new Uint8Array(b as ArrayBuffer)
  }
  views()
  const has = !!x.pde_msg
  return {
    /** [r name]에 atoms[from, from+n)을 frames 표본 뒤(0 = 바로). 1 보냄/예약 · 2 칸이 차서 바로 · 0 받는 곳 없음 · −1 잘못 · −2 엔진 준비 안 됨 · −3 예전 wasm(길 없음) · −4 새 기호 상한 */
    msg(name: string, atoms: ArrayLike<PdAtom>, frames: number, from = 0, n = atoms.length): number {
      if (!has) return -3
      if (!okWord(name) || n < 0 || n > PD_MSG_ARGS) return -1
      views(); const b = inb(), cap = b.length
      for (let i = 0; i < name.length; i++) b[i] = name.charCodeAt(i)
      let pos = name.length
      for (let i = 0; i < n; i++) {
        const v = atoms[from + i]!
        if (typeof v === 'number') { if (!Number.isFinite(v)) return -1; meta![i * 3] = 0; num![i] = v; continue }
        if (!okWord(v) || pos + v.length >= cap) return -1
        meta![i * 3] = 1; meta![i * 3 + 1] = pos; meta![i * 3 + 2] = v.length
        for (let j = 0; j < v.length; j++) b[pos + j] = v.charCodeAt(j)
        pos += v.length
      }
      return x.pde_msg(name.length, n, frames) as number
    },
    /** 남은 예약 칸(예전 wasm 0) */
    msgFree: (): number => (x.pde_msg_free ? (x.pde_msg_free() as number) : 0),
    /** 지금 Pd 논리 시간 = 엔진 프레임 f(블록 처음 — 그리기·바로 보내기 전에) */
    frame(f: number) { if (x.pde_frame) x.pde_frame(f) },
    /** 지금 C 칸에서 버린 수(사건 칸 + 수 칸, 아직 안 읽은 것 — 칸이 안 돌아와도 보이게) */
    pendingDrop: (): number => (x.pde_ev_dropped ? ((x.pde_ev_dropped(0) as number) + (x.pde_ev_dropped(1) as number)) : 0),
    /** C 새 기호 수(앱이 보낸 글로 만든 것) · 상한 */
    newSyms: (): number => (x.pde_newsym_count ? (x.pde_newsym_count() as number) : 0),
    /** 쌓인 사건 수(두 칸 합 — 예전 wasm 0) */
    evCount: (): number => (x.pde_ev_count ? (x.pde_ev_count() as number) : 0),
    /** 쌓인 사건을 dst에 옮김(사건 꼴은 pd-ev.ts) → 쓴 칸 수 · 그 사이 버린 수(사건 칸·수 칸)는 dropped에. C를 비운다. dst가 모자라면 아무것도 안 하고 −1 */
    evTake(dst: Float64Array, dropped: Int32Array, ints?: Int32Array): number {
      if (!x.pde_ev_take) return 0
      views()
      if (dst.length < drain!.length) return -1
      const k = x.pde_ev_take() as number
      if (ints) for (let i = 0; i < k; i++) { const v = drain![i]!; dst[i] = v; ints[i] = v | 0 } // 7차 D5: 정수 칸도 함께(이 고리는 최적화됨) — 받는 쪽이 최적화 전이어도 Float64 읽기 상자 없이 이름·꼴을 읽게
      else for (let i = 0; i < k; i++) dst[i] = drain![i]!
      dropped[0] = x.pde_ev_dropped(0); dropped[1] = x.pde_ev_dropped(1); x.pde_ev_clear()
      return k
    },
    /** 사건 읽기 칸 크기(예전 wasm 0) */
    evCap: (): number => (x.pde_drain_cap ? (x.pde_drain_cap() as number) : 0),
    /** 기호 주소 p의 글자 코드를 dst[at..]에 수로 씀(글을 만들지 않음) → 글자 수 · room보다 길면 −1 · 기호 없음 0 */
    symBytes(p: number, dst: Float64Array, at: number, room: number): number {
      cut = false
      if (!x.pde_symname) return 0
      views()
      const q = x.pde_symname(p) as number, m = m8!
      let k = 0
      while (k < 1000 && m[q + k] !== 0) { if (k >= room) return -1; dst[at + k] = m[q + k]!; k++ }
      if (k === 1000 && m[q + k] !== 0) cut = true // 1000자를 넘음 — 잘렸다고 알림(3차 3, symCut)
      return k
    },
    /** 바로 앞 symBytes가 1000자에서 잘랐나 */
    symCut: (): boolean => cut,
    /** 처음 보는 글을 기호표에 미리(메시지를 받을 때 — 그리기 밖, 3차 2) → 1 있음/만듦 · 0 상한 · −1 잘못 · 예전 wasm 1(그 판은 보낼 때 만듦) */
    presym(w: string): number {
      if (!x.pde_presym) return 1
      if (!okWord(w)) return -1
      const b = inb(); for (let i = 0; i < w.length; i++) b[i] = w.charCodeAt(i)
      return x.pde_presym(w.length) as number
    },
    /** (4차 3) 미리 보기 — 만들지 않음: 이미 있는 기호인가 · 그 이름의 [r]가 있나(예전 wasm: 둘 다 true — 그 판은 보낼 때 정함) */
    symKnown(w: string): boolean { if (!x.pde_symknown) return true; if (!okWord(w)) return false; const b = inb(); for (let i = 0; i < w.length; i++) b[i] = w.charCodeAt(i); return x.pde_symknown(w.length) === 1 },
    hasRecv(w: string): boolean { if (!x.pde_hasrecv) return true; if (!okWord(w)) return false; const b = inb(); for (let i = 0; i < w.length; i++) b[i] = w.charCodeAt(i); return x.pde_hasrecv(w.length) === 1 },
    newSymMax: (): number => (x.pde_newsym_max ? (x.pde_newsym_max() as number) : Infinity),
    /** 수 사건 선택자 주소(예전 wasm: 모름) */
    sfloat: (): number | undefined => (x.pde_sfloat ? (x.pde_sfloat() as number) : undefined),
    /** Pd getbytes·resizebytes 수(시험용 관측 — 세지 않는 판 −1) */
    allocs: (): number => (x.pde_allocs ? (x.pde_allocs() as number) : -1),
    /** 시험용: 맞추기 전 시각(0 사건 칸 · 1 수 칸, i번째) */
    raw: (which: number, i: number): number => (x.pde_ev_raw ? (x.pde_ev_raw(which, i) as number) : NaN),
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
    /** 남은 칸(넣기 전에 봄 — 4차 3) */
    get free() { return nfree },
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
    /** 블록 [b0, b0+64)을 그리기 전: 그 안(과 지난) 메시지를 차례대로 엔진에. 셈(c — 검토 1차 3): [0] 늦음(시각이 지나 블록 처음으로) ·
     *  [1] 앞당김(예약 칸이 모자라 시각 전에 블록 처음으로 — 그 블록 것을 모두 바로, 차례 지킴 · C가 칸이 차서 바로 보낸 것도) ·
     *  [2] 받는 곳 없음(그 이름의 [r]가 없음 — 보낼 때 사라짐) · [3] 잘못(꼴·길이) · [4] 새 기호 상한(C PDE_NEWSYM_MAX) · [5] 엔진 준비 안 됨·예전 wasm */
    deliver(e: EngineMsg, b0: number, block: number, c: Float64Array) {
      let k = 0; while (k < count && at[order[k]!]! < b0 + block) k++
      if (!k) return
      const room = e.msgFree() >= k
      for (let j = 0; j < k; j++) {
        const s = order[j]!
        let off = at[s]! - b0, late = false, early = false
        if (off < 0) { late = true; off = 0 } else if (!room && off > 0) { early = true; off = 0 }
        const r = e.msg(name[s]!, atoms, off, s * PD_MSG_ARGS, n[s]!)
        if (r > 0) { if (late) c[0]!++; else if (early || (r === 2 && off > 0)) c[1]!++ } // 늦음·앞당김은 **보낸 것만**(2차 6)
        else if (r === 0) c[2]!++; else if (r === -1) c[3]!++; else if (r === -4) c[4]!++; else c[5]!++
        free[nfree++] = s
      }
      order.copyWithin(0, k, count); count -= k
    },
  }
}
