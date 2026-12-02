/**
 * RUE-13 P1-msg Pd → 앱 사건 보고 꼴(검토 1차 2·4·5 · 2차 1~5). 소리 스레드는 사건을 JS 객체·글로 만들지 않는다:
 *  - 트랙(엔진)마다 읽기 자리 하나(미리). 보고 때 C 사건 칸을 거기 옮기고(pd-msg evTake) **쓴 만큼만** 새 칸 하나에 담아 보고 메시지에 옮겨(transfer) 보낸다.
 *    돌려받지 않는다(4차 — 예전 돌려받기 메시지의 역직렬화 비용을 없앰). 보고마다 칸 하나는 사용자 승인 예외(11-27: 숫자 사건 보고 ≤ 2.3 KB/보고) 안.
 *    읽지 않는 동안 C가 버린 수는 커널 health가 바로 읽어 보인다(pd-kernel evDrop — 2차 5).
 *  - 읽기 자리 = [사건 자리 cap][이름 자리 PD_EV_NAMES] · 보고 칸 = [사건 n][이름 nn]. 사건 꼴(칸 차례): [순번, 프레임, 이름 기호, 선택자 기호, n, more, (종류, 값)×n] — 종류 0 수 · 1 기호(값 = 기호 주소) · 2 그 밖.
 *    이름 자리: 그 엔진에서 **처음 본 기호**만 [주소, 길이, 글자 코드…](글자를 수로 — 소리 스레드에서 글을 만들지 않음, 2차 1). 글은 메인이 만든다.
 *    처음 본 기호 표는 미리 만든 Int32Array(열린 주소 해시, 상한 PD_EV_SYMS). 상한을 넘거나 이번 칸 이름 자리가 모자라면 그 기호는 이름 없이 감 —
 *    메인은 그 사건을 버리지 않고 이름 '?'로 두고 셈(unnamed — 2차 3), 커널은 symOver를 셈(화면 줄).
 *  - 묶음(PdEvPack)은 엔진마다 한 번 만들어 고쳐 씀(보고마다 새 객체 없음). 보고에는 trackEv[트랙]으로(연속 값 trackOut과 따로 — rack-extras).
 *  - boot = 처리기 시작 id(cw-music epoch → pdKernel 인자 — 커널(처리기)마다, 3차 7) · gen = 엔진 세대(+1). 메인 세대 판정은 (boot, gen)이 바뀌면 +1(2차 2).
 *  - 1000자 넘는 기호: 앞 1000자 + 길이 칸을 음수로(잘림) — 받는 쪽 symCut·커널 health evSymCut(3차 3). 수 사건은 선택자 주소(fsel)로 가름(이름을 몰라도).
 */
import { PD_EV_ARGS } from './pd-msg.ts'
import type { EngineMsg, PdAtom } from './pd-msg.ts'

/** 엔진 하나에서 이름을 실어 보낼 기호 수 상한(그 뒤 새 기호는 주소만 — 메인에 '?'로, 셈) */
export const PD_EV_SYMS = 4096
/** 칸 하나의 이름 자리(수 칸 수 — 글자 하나 = 칸 하나) */
export const PD_EV_NAMES = 16384
/** 사용자 승인 11-27: 숫자 사건 보고 칸은 보고당 이 바이트까지(진짜 사건은 안 셈) */
export const PD_EV_REPORT_BYTES = 2300
const NAME_MAX = 1000
export interface PdEvPack { boot: number; gen: number; b: Float64Array | null; n: number; no: number; nn: number; drop: number; fdrop: number; symOver: number
  /** 수 사건 선택자(&s_float) 주소 — 이름을 몰라도 수 사건을 가름(3차 덧) · 이번 묶음에서 1000자 넘어 잘린 기호 수 */ fsel?: number; symCut?: number }
export interface PdEvent { gen: number; seq: number; frame: number; name: string; sel: string; atoms: PdAtom[]; more?: number }

let GEN = 0

/** 커널 트랙(엔진 하나)에 붙는 사건 보고 상태 — 엔진을 만들 때(메시지 처리 중) 한 번 만든다. boot = 그 커널(처리기)의 시작 id(3차 7 — 모듈 전역 아님) */
export function evState(e: EngineMsg, boot: number) {
  const cap = e.evCap(), scratch = cap > 0 ? new Float64Array(cap + PD_EV_NAMES) : null // 읽기 자리(엔진마다 하나 — 보고에는 쓴 만큼만 새 칸으로)
  const H = PD_EV_SYMS * 2, keys = new Int32Array(H) // 0 = 빔 · 기호 주소(wasm32 → int32에 맞음)
  let nKeys = 0
  const dropped = new Int32Array(2)
  const pack: PdEvPack = { boot, gen: ++GEN, b: null, n: 0, no: cap, nn: 0, drop: 0, fdrop: 0, symOver: 0, fsel: e.sfloat(), symCut: 0 }
  let symOver = 0, symCut = 0
  /** p를 이 칸 이름 자리에 실을지: 처음 보면 싣고 표에 넣음 · 이미 봤으면 아무것도 · 상한·자리 없음이면 셈 */
  const see = (b: Float64Array, p: number) => {
    if (p <= 0) return
    let h = (Math.imul(p | 0, 0x9e3779b1) >>> 0) % H
    for (;;) { const k = keys[h]!; if (k === (p | 0)) return; if (k === 0) break; h = (h + 1) % H }
    if (nKeys >= PD_EV_SYMS) { symOver++; return }
    const at = cap + pack.nn, k = e.symBytes(p, b, at + 2, cap + PD_EV_NAMES - at - 2) // 글자 코드를 수로 b에 바로
    if (k < 0) { symOver++; return } // 이번 칸에 자리 없음 → 이름 없이(다음 보고에 다시 시도)
    const cut = e.symCut() // 1000자 넘음: 앞 1000자 + 길이를 음수로 표시(받는 쪽이 셈 — 3차 3)
    if (cut) { symCut++; pack.symCut!++ }
    b[at] = p; b[at + 1] = cut ? -k : k; pack.nn += k + 2
    keys[h] = p | 0; nKeys++
  }
  return {
    pack, cap,
    get symOver() { return symOver },
    get symCut() { return symCut },
    /** 보고 때: 쌓인 사건(또는 버린 수)이 있으면 읽기 자리에 옮긴 뒤 **쓴 만큼만** 새 칸(사건 + 이름)에 담아 묶음을 돌려줌 · 없으면 null.
     *  새 칸은 보고에 옮겨(transfer) 보내고 돌려받지 않는다(4차 — 돌려받는 메시지가 없어 보고당 비용이 줄어듦: 사용자 승인 11-27 ≤ 2.3 KB/보고, tools/pd-msg-gc.test.ts ②) */
    take(): PdEvPack | null {
      if (!scratch || !e.evCount()) return null
      const b = scratch, k = e.evTake(b, dropped)
      pack.nn = 0; pack.drop = dropped[0]!; pack.fdrop = dropped[1]!; pack.symCut = 0
      const s0 = symOver
      for (let i = 0; i < k;) { see(b, b[i + 2]!); see(b, b[i + 3]!); const n = b[i + 4]!; i += 6; for (let a = 0; a < n; a++, i += 2) if (b[i] === 1) see(b, b[i + 1]!) }
      pack.symOver = symOver - s0
      // 5차 D2: 수 사건은 보고 칸 전체가 승인값(2.3 KB/보고) 안에 들 만큼만 — 넘는 수는 이름별 마지막 값(trackOut)으로 남고 fdrop으로 셈. 진짜 사건은 줄이지 않음
      let keep = 0, floats = 0
      for (let i = 0; i < k;) { const n = b[i + 4]!; if (b[i + 3] === pack.fsel) floats++; else keep += 6 + 2 * n; i += 6 + 2 * n }
      const keepF = Math.min(floats, Math.max(0, Math.floor((PD_EV_REPORT_BYTES / 8 - keep - pack.nn) / 8)))
      pack.fdrop += floats - keepF
      const n0 = keep + keepF * 8, out = new Float64Array(n0 + pack.nn) // 보고 하나에 칸 하나(쓴 만큼)
      for (let i = 0, o = 0, f = 0; i < k;) { const sz = 6 + 2 * b[i + 4]!, fl = b[i + 3] === pack.fsel; if (!fl || f++ < keepF) for (let j = 0; j < sz; j++) out[o++] = b[i + j]!; i += sz }
      for (let i = 0; i < pack.nn; i++) out[n0 + i] = b[cap + i]!
      pack.b = out; pack.n = n0; pack.no = n0
      return pack
    },
  }
}

/** 메인(또는 시험·WAV): 묶음 → 사건들. names = 그 (boot, gen)의 기호 글(묶음 이름 자리로 채움). 이름을 모르는 기호는 '?' */
export function decodePdEv(pk: PdEvPack, names: Map<number, string>, gen = pk.gen): PdEvent[] {
  const out: PdEvent[] = [], b = pk.b
  if (!b) return out
  for (let i = pk.no, end = pk.no + pk.nn; i < end;) { const p = b[i]!, k = Math.min(Math.abs(b[i + 1]!), NAME_MAX); let s = ''; for (let j = 0; j < k; j++) s += String.fromCharCode(b[i + 2 + j]!); names.set(p, s); i += k + 2 }
  const nm = (p: number) => names.get(p) ?? '?'
  for (let i = 0; i < pk.n;) {
    const seq = b[i]!, frame = b[i + 1]!, name = nm(b[i + 2]!), selP = b[i + 3]!, sel = pk.fsel !== undefined && selP === pk.fsel ? 'float' : nm(selP), n = b[i + 4]!, more = b[i + 5]!
    i += 6
    const atoms: PdAtom[] = []
    for (let a = 0; a < n; a++, i += 2) if (a < PD_EV_ARGS) atoms.push(b[i] === 0 ? b[i + 1]! : b[i] === 1 ? nm(b[i + 1]!) : 0)
    const ev: PdEvent = { gen, seq, frame, name, sel, atoms }
    if (more > n) ev.more = more
    out.push(ev)
  }
  return out
}

/** 메인 쪽 읽기 하나(트랙 하나): (boot, gen)이 바뀌면 메인 세대 +1 · 기호 표 새로 · 사건과 수를 따로 최근 keep개씩(2차 4) · 손실 셈 */
export function pdEvReader(keep: number) {
  const st = { gen: 0, boot: -1, raw: -1, names: new Map<number, string>(), ev: [] as PdEvent[], fl: [] as PdEvent[], drop: 0, fdrop: 0, evicted: 0, fevicted: 0, unnamed: 0, symOver: 0, symCut: 0 }
  return {
    st,
    /** 묶음 하나를 읽음 → 새 사건(차례대로). accept(e) = 장부에 둘지(이름이 '?'면 늘 둠 — 조용히 빠지지 않게) */
    read(v: PdEvPack, accept: (e: PdEvent) => boolean = () => true): PdEvent[] {
      if (v.boot !== st.boot || v.gen !== st.raw) { st.gen++; st.boot = v.boot; st.raw = v.gen; st.names = new Map() }
      const evs = decodePdEv(v, st.names, st.gen), got: PdEvent[] = []
      let ne = 0, nf = 0
      for (const e of evs) {
        const unnamed = e.name === '?'
        if (unnamed) st.unnamed++
        if (!unnamed && !accept(e)) continue
        if (e.sel === 'float') { st.fl.push(e); nf++ } else { st.ev.push(e); ne++ }
        got.push(e)
      }
      st.drop += v.drop; st.fdrop += v.fdrop; st.symOver += v.symOver; st.symCut += v.symCut ?? 0
      // 상한은 **지난** 묶음에만: 방금 받은 묶음은 통째로 남겨 알림을 받은 소비자가 다 읽을 수 있게(2차 4)
      const ke = Math.max(keep, ne), kf = Math.max(keep, nf)
      if (st.ev.length > ke) { const k = st.ev.length - ke; st.ev.splice(0, k); st.evicted += k }
      if (st.fl.length > kf) { const k = st.fl.length - kf; st.fl.splice(0, k); st.fevicted += k }
      return got
    },
    /** 커서 (gen, seq) 뒤의 사건 — 사건·수 두 목록을 (gen, seq) 차례로 합침 */
    since(c?: { gen: number; seq: number } | null): PdEvent[] {
      const after = (e: PdEvent) => !c || e.gen > c.gen || (e.gen === c.gen && e.seq > c.seq)
      const a = st.ev.filter(after), b = st.fl.filter(after), out: PdEvent[] = []
      let i = 0, j = 0
      while (i < a.length || j < b.length) { const x = a[i], y = b[j]; if (!y || (x && (x.gen < y.gen || (x.gen === y.gen && x.seq < y.seq)))) { out.push(x!); i++ } else { out.push(y); j++ } }
      return out
    },
  }
}
