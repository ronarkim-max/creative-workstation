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
  /** 수 사건 선택자(&s_float) 주소 — 이름을 몰라도 수 사건을 가름(3차 덧) · 이번 묶음에서 1000자 넘어 잘린 기호 수 */ fsel?: number; symCut?: number
  /** 6차(사용자 11-27 "이름별 공평 분배"): 보고 상한으로 줄인 수 사건 수 · 칸 뒤 [이름 기호, 줄인 수] 자리 길이 */ fcut?: number; nc?: number }
export interface PdEvent { gen: number; seq: number; frame: number; name: string; sel: string; atoms: PdAtom[]; more?: number }

let GEN = 0

/** 커널 트랙(엔진 하나)에 붙는 사건 보고 상태 — 엔진을 만들 때(메시지 처리 중) 한 번 만든다. boot = 그 커널(처리기)의 시작 id(3차 7 — 모듈 전역 아님) */
export function evState(e: EngineMsg, boot: number) {
  const cap = e.evCap(), scratch = cap > 0 ? new Float64Array(cap + PD_EV_NAMES) : null, I = new Int32Array(Math.max(cap, 0)) // 읽기 자리(엔진마다 하나 — 보고에는 쓴 만큼만 새 칸으로)
  const H = PD_EV_SYMS * 2, keys = new Int32Array(H) // 0 = 빔 · 기호 주소(wasm32 → int32에 맞음)
  let nKeys = 0
  const dropped = new Int32Array(2)
  const pack: PdEvPack = { boot, gen: ++GEN, b: null, n: 0, no: cap, nn: 0, drop: 0, fdrop: 0, symOver: 0, fsel: e.sfloat(), symCut: 0 }
  let symOver = 0, symCut = 0
  // 6차 이름별 분배용 표(미리): 이름 기호 → 이번 보고 수 사건 수(RC)·줄인 수(RK) · 쓴 자리(RU) · 사건마다 그 이름의 차례(occ, 진짜 사건 −1)·크기(ESZ)·이름 자리(ESL)
  // (칸을 한 번만 읽음 — 최적화 전에는 Float64Array 읽기마다 수 상자가 생겨 데우기 3B가 +0.5 MB였음)
  const NH = 1024, RP = new Int32Array(NH), RC = new Int32Array(NH), RK = new Int32Array(NH), RU = new Int32Array(NH), occ = new Int32Array(2048), ESZ = new Int32Array(2048), ESL = new Int32Array(2048), PK = new Int32Array(NH)
  let used = 0, cur = 0 // PK: 남는 몫(R번째 차례)을 받는 이름 · cur: 같은 몫 이름 사이 돌림 시작 자리(7차 D4 — 트랙마다 수 하나)
  /** shortcut: 이름이 1024를 넘으면 마지막 자리를 함께 씀(그 이름들은 한 무리로 나눔) — 한 엔진에 수 이름 1024개를 넘기면 늘림 */
  // 작은 정수(Smi)만 쓰는 해시 — 최적화 전(해석기)에도 수 상자를 만들지 않음(Claude 6차 데우기 3B)
const slot = (p: number) => { let h = ((p >> 4) ^ (p >> 14)) & (NH - 1); for (let n = 0; n < NH; n++, h = (h + 1) & (NH - 1)) { if (RP[h] === (p | 0)) return h; if (RP[h] === 0) { RP[h] = p | 0; RU[used++] = h; return h } } return h }
  /** p를 이 칸 이름 자리에 실을지: 처음 보면 싣고 표에 넣음 · 이미 봤으면 아무것도 · 상한·자리 없음이면 셈 */
  const see = (b: Float64Array, p: number) => {
    if (p <= 0) return
    let h = ((p >> 4) ^ (p >> 15)) & (H - 1) // 작은 정수(Smi)만 — 최적화 전에도 수 상자 없음(7차 D5)
    for (;;) { const k = keys[h]!; if (k === (p | 0)) return; if (k === 0) break; h = (h + 1) & (H - 1) }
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
      const b = scratch, k = e.evTake(b, dropped, I)
      pack.nn = 0; pack.drop = dropped[0]!; pack.fdrop = dropped[1]!; pack.symCut = 0
      const s0 = symOver
      const fs = pack.fsel, B = Math.floor(PD_EV_REPORT_BYTES / 64) // 수 사건 하나 = 8칸 = 64 B
      let floats = 0, ne = 0
      // 이름·선택자·원자 수·종류는 정수 칸 I에서 읽음(7차 D5 — take()는 보고마다 한 번이라 최적화되지 않아, Float64 칸을 읽을 때마다 수 상자가 생겼음)
      for (let i = 0; i < k; ne++) { const nm = I[i + 2]!, sl = I[i + 3]!, n = I[i + 4]!; see(b, nm); see(b, sl); ESZ[ne] = 6 + 2 * n; if (sl === fs) { const h = slot(nm); ESL[ne] = h; occ[ne] = RC[h]!++; floats++ } else occ[ne] = -1; i += 6; for (let a = 0; a < n; a++, i += 2) if (I[i] === 1) see(b, I[i + 1]!) }
      pack.symOver = symOver - s0
      // 6차(사용자 11-27 "이름별 공평 분배"·"사건 수만큼 허용"): 수 사건은 보고당 PD_EV_REPORT_BYTES 안에서 **이름마다 고르게**(라운드로빈 — 이름마다 변경 차례 유지 · 남는 몫은 사건 적은 이름 먼저, 같은 수끼리는 돌아가며 — 7차 D4).
      // 드물게 바뀌는 이름(음 번호 등)은 다 가고 매 블록 바뀌는 줄기만 줄어듦(마지막 값은 trackOut에 그대로). 진짜 사건은 줄이지 않음(크기 = 사건 수 — 상한은 C 칸).
      let R = 0, part = 0
      if (floats > B) { // 다 채우는 라운드 수 R + 그다음 라운드에서 part개(아래 PK)
        for (;;) { let t = 0; for (let u = 0; u < used; u++) t += Math.min(RC[RU[u]!]!, R + 1); if (t > B) break; R++ }
        let t = 0; for (let u = 0; u < used; u++) t += Math.min(RC[RU[u]!]!, R); part = B - t
        // 7차 D4: 남는 part 자리는 사건이 적은 이름부터(드문 값은 다 감) · 같은 수끼리는 cur부터 돌아가며(매번 같은 이름이 빠지지 않음)
        for (let lo = R; part > 0;) {
          let V = 1 << 30, cnt = 0
          for (let u = 0; u < used; u++) { const c = RC[RU[u]!]!; if (c > lo && c < V) { V = c; cnt = 0 } if (c === V) cnt++ }
          if (cnt === 0) break
          if (cnt <= part) { for (let u = 0; u < used; u++) if (RC[RU[u]!] === V) PK[RU[u]!] = 1; part -= cnt; lo = V; continue }
          for (let n = 0, h = cur; n < NH && part > 0; n++, h = (h + 1) & (NH - 1)) if (RP[h] !== 0 && RC[h] === V) { PK[h] = 1; part--; cur = (h + 1) & (NH - 1) }
          break
        }
      } else R = 1 << 30
      let o = 0
      for (let i = 0, j = 0; j < ne; j++) { // 남길 사건을 읽기 자리 앞으로 당김(그 자리에서 — 칸을 다시 읽지 않음)
        const sz = ESZ[j]!, c = occ[j]!
        const keepIt = c < 0 || c < R || (c === R && PK[ESL[j]!] === 1)
        if (keepIt) { if (o !== i) b.copyWithin(o, i, i + sz); o += sz } else RK[ESL[j]!]!++
        i += sz
      }
      // 끝을 넘지 않음: 줄인 수 사건 하나가 8칸을 비우고 그 이름 자리(줄인 수)는 2칸 → o + nn + 2·(줄인 이름) ≤ k + nn ≤ cap + PD_EV_NAMES
      b.copyWithin(o, cap, cap + pack.nn)
      let x = o + pack.nn
      pack.fcut = 0
      for (let u = 0; u < used; u++) { const s = RU[u]!; if (RK[s]) { b[x++] = RP[s]!; b[x++] = RK[s]!; pack.fcut += RK[s]! } RP[s] = 0; RC[s] = 0; RK[s] = 0; PK[s] = 0 }
      used = 0
      pack.nc = x - o - pack.nn
      pack.b = b.slice(0, x); pack.n = o; pack.no = o // 보고 하나에 칸 하나(쓴 만큼)
      return pack
    },
  }
}

/** 메인(또는 시험·WAV): 묶음 → 사건들. names = 그 (boot, gen)의 기호 글(묶음 이름 자리로 채움). 이름을 모르는 기호는 '?' */
export function decodePdEv(pk: PdEvPack, names: Map<number, string>, gen = pk.gen, cuts?: Map<string, number>): PdEvent[] {
  const out: PdEvent[] = [], b = pk.b
  if (!b) return out
  for (let i = pk.no, end = pk.no + pk.nn; i < end;) { const p = b[i]!, k = Math.min(Math.abs(b[i + 1]!), NAME_MAX); let s = ''; for (let j = 0; j < k; j++) s += String.fromCharCode(b[i + 2 + j]!); names.set(p, s); i += k + 2 }
  const nm = (p: number) => names.get(p) ?? '?'
  if (cuts) for (let i = pk.no + pk.nn, end = i + (pk.nc ?? 0); i < end; i += 2) { const n = nm(b[i]!); cuts.set(n, (cuts.get(n) ?? 0) + b[i + 1]!) }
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
  const st = { gen: 0, boot: -1, raw: -1, names: new Map<number, string>(), ev: [] as PdEvent[], fl: [] as PdEvent[], drop: 0, fdrop: 0, evicted: 0, fevicted: 0, unnamed: 0, symOver: 0, symCut: 0,
    /** 6차: 보고 상한으로 줄인 수 사건 — 합 · 이름별 */ fcut: 0, cut: new Map<string, number>() }
  return {
    st,
    /** 묶음 하나를 읽음 → 새 사건(차례대로). accept(e) = 장부에 둘지(이름이 '?'면 늘 둠 — 조용히 빠지지 않게) */
    read(v: PdEvPack, accept: (e: PdEvent) => boolean = () => true): PdEvent[] {
      if (v.boot !== st.boot || v.gen !== st.raw) { st.gen++; st.boot = v.boot; st.raw = v.gen; st.names = new Map() }
      const evs = decodePdEv(v, st.names, st.gen, st.cut), got: PdEvent[] = []
      let ne = 0, nf = 0
      for (const e of evs) {
        const unnamed = e.name === '?'
        if (unnamed) st.unnamed++
        if (!unnamed && !accept(e)) continue
        if (e.sel === 'float') { st.fl.push(e); nf++ } else { st.ev.push(e); ne++ }
        got.push(e)
      }
      st.drop += v.drop; st.fdrop += v.fdrop; st.symOver += v.symOver; st.symCut += v.symCut ?? 0; st.fcut += v.fcut ?? 0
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
