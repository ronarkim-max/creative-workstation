/**
 * UX-R5-01 랙 그래프(5차 디자인 판 — 사용자 승인 11-20 09:06, "곳곳에 미터나 스코프나 그래프같이 시각적으로 보고 조정"):
 * 모두 **진짜 값**에서 그린다 — 모듈 값(필터 컷오프·공진, ADSR, 파형 폭, FM 북 시간·음높이)과 처리기 보고(트랙 피크, 마스터 LUFS·트루피크·리미터, 스코프 표본 1024개).
 * 엔진이 보내지 않는 것(RMS·스테레오 상관·고니오미터)은 그리지 않는다(가짜 값 금지 — UX_REDESIGN_R5_20261120.md 4절).
 * 필터 그래프는 끌어서 바꿈(가로 = 컷오프 · 세로 = 공진) — 끌기 하나 = 실행 취소 한 칸(랙 손잡이와 같은 길). 숫자는 아래 노브 칸에서 정확히.
 */
import { useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from 'react'
import { musicTransport } from './music-shared.ts'
import './rack-graphs.css'

const db = (lin: number) => (lin > 1e-6 ? 20 * Math.log10(lin) : -Infinity)
const LOG_LO = Math.log10(20), LOG_HI = Math.log10(20000)
const fx = (f: number, w: number) => ((Math.log10(Math.max(20, f)) - LOG_LO) / (LOG_HI - LOG_LO)) * w
const xf = (x: number, w: number) => Math.pow(10, LOG_LO + (x / w) * (LOG_HI - LOG_LO))
const pts = (a: [number, number][]) => a.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')

export function useMusicReport() { return useSyncExternalStore((f) => musicTransport.subscribe(f), () => musicTransport.report) }

/**
 * STAB-MUSIC-185: 들어온 값이 바뀔 때마다 쌓는 화면 상태(미터 홀드·LUFS 기록·스코프 잔상)를 **그리는 중에** 바로 갱신(React의 '이전 값과 비교해 상태 맞추기' 방식).
 * 예전에는 useEffect 안 setState였다 — 처리기 보고(useSyncExternalStore = 동기 다시 그리기)마다 커밋이 끝난 뒤 새 갱신을 하나 더 남겨,
 * 부하로 보고가 밀려 연달아 오면 React가 이를 '중첩 갱신 50번 넘음'(#185 Maximum update depth exceeded)으로 보고 화면을 멈췄다(음악 '정지'를 못 누름).
 * 그리는 중 갱신은 같은 그리기 안에서 끝나 커밋 뒤에 남는 일이 없다. 값이 그대로면 아무것도 안 함.
 */
export function useAccumulate<I, S>(input: I, init: () => S, step: (prev: S, input: I) => S): S {
  const [st, setSt] = useState(() => ({ input, value: step(init(), input) }))
  if (Object.is(st.input, input)) return st.value
  const next = { input, value: step(st.value, input) }
  setSt(next)
  return next.value
}

function Grid({ w, h, nx, ny }: { w: number; h: number; nx: number; ny: number }) {
  const v = Array.from({ length: nx - 1 }, (_, i) => <path key={`v${i}`} d={`M${((i + 1) * w) / nx} 0V${h}`} />)
  const hz = Array.from({ length: ny - 1 }, (_, i) => <path key={`h${i}`} d={`M0 ${((i + 1) * h) / ny}H${w}`} />)
  return <g className="rg-grid">{v}{hz}</g>
}

// ------------------------------------------------------------ 필터(SVF) 응답 — 2극 저역 근사 |H| = 1/√((1−r²)² + (r/Q)²), Q = 1/(2(1−res))
export function FilterGraph({ cut, res, set }: { cut: number; res: number; set: (p: { cut?: number; res?: number }, live: boolean) => void }) {
  const W = 220, H = 96, Q = 1 / (2 * Math.max(0.02, 1 - res))
  const y0 = H * 0.36, k = H / 48 // 0 dB 줄 · 1 dB = k px
  const curve = (kind: 'lp' | 'bp' | 'hp') => {
    const out: [number, number][] = []
    for (let x = 0; x <= W; x += 2) {
      const r = xf(x, W) / cut, den = Math.sqrt((1 - r * r) ** 2 + (r / Q) ** 2)
      const g = kind === 'lp' ? 1 / den : kind === 'hp' ? (r * r) / den : (r / Q) / den
      out.push([x, Math.min(H - 2, Math.max(2, y0 - db(g) * k))])
    }
    return out
  }
  const lp = curve('lp'), hx = fx(cut, W), hy = Math.min(H - 6, Math.max(6, y0 - db(Q) * k))
  const drag = useRef(false), box = useRef<SVGSVGElement>(null)
  const at = (e: ReactPointerEvent) => {
    const r = box.current!.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H
    const q = Math.pow(10, Math.max(-1, (y0 - y) / k) / 20), nr = Math.min(0.98, Math.max(0, 1 - 1 / (2 * Math.max(0.5, q))))
    set({ cut: Math.round(Math.min(18000, Math.max(20, xf(x, W)))), res: Math.round(nr * 1000) / 1000 }, true)
  }
  return <svg ref={box} className="rg rg-filter" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`필터 응답 · 컷오프 ${Math.round(cut)}Hz · 공진 ${res.toFixed(2)} — 끌거나 방향키로 바꿈(←→ 컷오프 · ↑↓ 공진)`}
    tabIndex={0} onKeyDown={(e) => {
      // 키보드: ←→ = 컷오프 반음(Shift = 옥타브) · ↑↓ = 공진 0.02(Shift = 0.1) — 누를 때마다 실행 취소 한 칸
      const big = e.shiftKey, k = e.key
      if (k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); const f = Math.pow(2, (big ? 12 : 1) / 12); set({ cut: Math.round(Math.min(18000, Math.max(20, k === 'ArrowRight' ? cut * f : cut / f))) }, false) }
      else if (k === 'ArrowUp' || k === 'ArrowDown') { e.preventDefault(); const st = big ? 0.1 : 0.02; set({ res: Math.round(Math.min(0.98, Math.max(0, res + (k === 'ArrowUp' ? st : -st))) * 1000) / 1000 }, false) }
    }}
    onPointerDown={(e) => { drag.current = true; (e.currentTarget as Element).setPointerCapture?.(e.pointerId); at(e) }} onPointerMove={(e) => { if (drag.current) at(e) }} onPointerUp={() => { drag.current = false }}>
    <Grid w={W} h={H} nx={6} ny={4} />
    {[100, 1000, 10000].map((f) => <path key={f} className="rg-major" d={`M${fx(f, W)} 0V${H}`} />)}
    <path className="rg-zero" d={`M0 ${y0}H${W}`} />
    <rect className="rg-band" x={hx - 10} y={0} width={20} height={H} />
    <polyline className="rg-ghost" points={pts(curve('hp'))} />
    <polyline className="rg-ghost" points={pts(curve('bp'))} />
    <polygon className="rg-fill" data-sig="cv" points={`0,${H} ${pts(lp)} ${W},${H}`} />
    <polyline className="rg-line" data-sig="cv" points={pts(lp)} />
    <path className="rg-guide" d={`M${hx} ${hy}V${H}`} />
    <circle className="rg-halo" data-sig="cv" cx={hx} cy={hy} r={9} /><circle className="rg-handle" data-sig="cv" cx={hx} cy={hy} r={4.5} />
    <text className="rg-tick" x={3} y={y0 - 3}>0 dB</text>
    {[[100, '100'], [1000, '1k'], [10000, '10k']].map(([f, l]) => <text key={l} className="rg-tick" x={fx(f as number, W) + 2} y={H - 3}>{l}</text>)}
    <text className="rg-tick rg-strong" x={W - 3} y={9} textAnchor="end">{cut >= 1000 ? `${(cut / 1000).toFixed(cut >= 10000 ? 0 : 1)} kHz` : `${Math.round(cut)} Hz`} · q {Q.toFixed(2)}</text>
  </svg>
}

// ------------------------------------------------------------ ADSR — 시간 축은 √(초)로(짧은 어택도 보이게) · 서스테인 구간은 고정 폭
export function AdsrGraph({ a, d, s, r }: { a: number; d: number; s: number; r: number }) {
  const W = 220, H = 90, top = 10, bot = H - 14, S = 0.18
  const tw = (t: number) => Math.sqrt(t) * 60
  const total = tw(a) + tw(d) + W * S + tw(r), sc = (W - 8) / total
  const x1 = 4 + tw(a) * sc, x2 = x1 + tw(d) * sc, x3 = x2 + W * S * sc, x4 = x3 + tw(r) * sc, ys = bot - (bot - top) * s
  const path = `M4 ${bot} L${x1} ${top} Q${x1 + (x2 - x1) * 0.2} ${ys} ${x2} ${ys} L${x3} ${ys} Q${x3 + (x4 - x3) * 0.25} ${bot} ${x4} ${bot}`
  const ms = (t: number) => (t >= 1 ? `${t.toFixed(2)}s` : `${Math.round(t * 1000)}ms`)
  return <svg className="rg rg-adsr" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`ADSR 모양 · a ${ms(a)} d ${ms(d)} s ${s.toFixed(2)} r ${ms(r)}`}>
    <Grid w={W} h={H} nx={8} ny={4} />
    {([[4, x1, 'a'], [x1, x2, 'd'], [x2, x3, 's'], [x3, x4, 'r']] as const).map(([p, q, l], i) => <g key={l}><rect className="rg-seg" data-i={i} x={p} y={0} width={Math.max(0, q - p)} height={H} /><text className="rg-tick" x={(p + q) / 2} y={H - 3} textAnchor="middle">{l}</text></g>)}
    <path className="rg-fill" data-sig="pitch" d={`${path} L${x4} ${bot} L4 ${bot} Z`} />
    <path className="rg-line" data-sig="pitch" d={path} />
    {[[x1, top], [x2, ys], [x3, ys], [x4, bot]].map(([x, y], i) => <circle key={i} className="rg-handle" data-sig="pitch" cx={x} cy={y} r={3.5} />)}
    <text className="rg-tick rg-strong" x={W - 3} y={9} textAnchor="end">d {ms(d)} · s {s.toFixed(2)}</text>
  </svg>
}

// ------------------------------------------------------------ 네 파형(ton) — 파형마다 한 칸, 펄스는 폭 값대로
export function TonGraph({ pw }: { pw: number }) {
  const W = 220, H = 44, cw = W / 4
  const wave = (k: number) => Array.from({ length: 41 }, (_, i): [number, number] => {
    const ph = (i / 40) * 2, f = ph % 1
    const v = k === 0 ? Math.sin(ph * Math.PI * 2) : k === 1 ? 1 - 4 * Math.abs(f - 0.5) : k === 2 ? 2 * f - 1 : f < pw ? 1 : -1
    return [k * cw + 6 + (i / 40) * (cw - 12), H / 2 - v * (H * 0.34)]
  })
  return <svg className="rg rg-ton" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`네 파형 · 펄스 폭 ${pw.toFixed(2)}`}>
    {[1, 2, 3].map((k) => <path key={k} className="rg-major" d={`M${k * cw} 0V${H}`} />)}
    {[0, 1, 2, 3].map((k) => <polyline key={k} className="rg-line" data-sig="audio" points={pts(wave(k))} />)}
    {['sin', 'tri', 'saw', 'pls'].map((l, k) => <text key={l} className="rg-tick" x={k * cw + 3} y={9}>{l}</text>)}
  </svg>
}

// ------------------------------------------------------------ 네 FM 북(fracas) — 보이스마다 감쇠 곡선(시간 값) · 음높이
export function FracasGraph({ params }: { params: Record<string, number> }) {
  const W = 260, H = 70, cw = W / 4
  return <svg className="rg rg-fracas" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="네 FM 북 · 보이스마다 감쇠">
    {[1, 2, 3].map((k) => <path key={k} className="rg-major" d={`M${k * cw} 0V${H}`} />)}
    {[1, 2, 3, 4].map((v) => {
      const tm = params[`tm${v}`] ?? 0.05, hz = params[`hz${v}`] ?? 100, x0 = (v - 1) * cw + 4, span = cw - 8
      const curve = Array.from({ length: 31 }, (_, i): [number, number] => { const t = (i / 30) * 0.6; return [x0 + (i / 30) * span, 14 + (H - 26) * (1 - Math.exp(-t / Math.max(0.001, tm * 3)))] })
      return <g key={v} data-voice={v}><polygon className="rg-fill" data-sig="audio" points={`${x0},${H - 12} ${x0},14 ${pts(curve)} ${x0 + span},${H - 12}`} /><polyline className="rg-line" data-sig="audio" points={pts(curve)} />
        <text className="rg-tick" x={x0} y={9}>{v}</text><text className="rg-tick rg-strong" x={x0 + span} y={H - 3} textAnchor="end">{hz >= 1000 ? `${(hz / 1000).toFixed(1)}k` : Math.round(hz)}Hz</text></g>
    })}
  </svg>
}

// ------------------------------------------------------------ 레벨 미터: 피크(보고마다) + 홀드 선(1.5초 머문 뒤 내려감) + dB 눈금 + 클립 불
const DBS = [0, -6, -12, -24, -48]
export function LevelMeter({ peak, h = 120, label, scale = true }: { peak: number; h?: number; label: string; scale?: boolean }) {
  const d = db(peak)
  const hold = useAccumulate(d, () => ({ v: -Infinity, at: 0 }), (o, v) => { const now = performance.now(); return v >= o.v || now - o.at > 1500 ? { v, at: now } : o })
  const W = scale ? 26 : 8, top = 8, H = h - top, y = (v: number) => top + (H * Math.min(60, Math.max(0, -v))) / 60
  const segs = Math.floor(H / 3), yp = y(Number.isFinite(d) ? d : -60), yh = y(Number.isFinite(hold.v) ? hold.v : -60)
  return <svg className="rg rg-meter" width={W} height={h} viewBox={`0 0 ${W} ${h}`} role="img" aria-label={`${label} 레벨 ${Number.isFinite(d) ? d.toFixed(1) : '−∞'} dB`}>
    <rect className="rg-clip" data-on={hold.v > -0.3 || undefined} x={0} y={0} width={8} height={5} rx={1.5} />
    {Array.from({ length: segs }, (_, i) => { const yy = top + i * 3, lv = -(i * 3 / H) * 60; return <rect key={i} className="rg-seg-m" data-zone={lv > -3 ? 'hot' : lv > -12 ? 'warm' : undefined} data-on={yy >= yp || undefined} x={0} y={yy} width={8} height={2} /> })}
    <rect className="rg-hold" x={0} y={yh} width={8} height={1.5} />
    {scale && DBS.map((v) => <g key={v}><path className="rg-major" d={`M9 ${y(v)}H12`} /><text className="rg-tick" x={13} y={y(v) + 2.5}>{Math.abs(v)}</text></g>)}
  </svg>
}

/** 트랙 하나의 미터(보고의 meters = [트랙 id, 피크]) */
export function TrackMeter({ trackId, h = 34, label, held = false }: { trackId: string; h?: number; label: string; held?: boolean }) {
  const rep = useMusicReport()
  const peak = rep?.meters.find(([id]) => id === trackId)?.[1] ?? 0
  if (!held) return <LevelMeter peak={peak} h={h} label={label} scale={false} />
  // D3: 모니터링 꺼짐 — 스피커로는 0이지만 미터는 마이크 길을 셈(엔진 micMute) · 0(소리 없음)과 글로 구별
  return <span className="meter-mic-held" data-testid="meter-mic-held" title="마이크가 닿는 트랙 — 모니터링을 허락하기 전에는 스피커로 안 나가요. 미터는 나갈 소리를 보여 줘요"><LevelMeter peak={peak} h={h} label={`${label} (모니터링 꺼짐 — 스피커로 안 나감)`} scale={false} /><small>모니터링 꺼짐</small></span>
}

/** 마스터: 단기 LUFS 기록(최근 30번 보고) + 지금 값 — 보고의 master */
export function MasterGraph() {
  const rep = useMusicReport()
  const m = rep?.master
  const h = useAccumulate(m, (): number[] => [], (o, x) => (x && Number.isFinite(x.lufsS) ? [...o.slice(-59), x.lufsS] : o)) // 보고 하나에 한 번(다시 그리기마다가 아님)
  const W = 120, H = 22, y = (v: number) => H - ((Math.max(-36, Math.min(0, v)) + 36) / 36) * H
  return <svg className="rg rg-lufs" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={m ? `단기 LUFS 기록 · 지금 ${m.lufsS.toFixed(1)}` : '단기 LUFS 기록 — 재생하면 보여요'}>
    <path className="rg-target" d={`M0 ${y(-14)}H${W}`} />
    {h.length > 1 && <><polygon className="rg-fill" data-sig="audio" points={`0,${H} ${pts(h.map((v, i) => [(i / (h.length - 1)) * W, y(v)]))} ${W},${H}`} /><polyline className="rg-line" data-sig="audio" points={pts(h.map((v, i) => [(i / (h.length - 1)) * W, y(v)]))} /></>}
  </svg>
}

// ------------------------------------------------------------ 스코프 창: 잔상 3겹 + 시간 눈금 + 스펙트럼(한 창 FFT, 한 표본 1024개)
function fftMag(x: number[]): number[] {
  const n = 1 << Math.floor(Math.log2(x.length)), re = new Float64Array(n), im = new Float64Array(n)
  for (let i = 0; i < n; i++) re[i] = (x[i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)))
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j]!, re[i]!]; [im[i], im[j]] = [im[j]!, im[i]!] } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len
    for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) {
      const wr = Math.cos(ang * k), wi = Math.sin(ang * k), a = i + k, b = a + len / 2
      const tr = re[b]! * wr - im[b]! * wi, ti = re[b]! * wi + im[b]! * wr
      re[b] = re[a]! - tr; im[b] = im[a]! - ti; re[a] = re[a]! + tr; im[a] = im[a]! + ti
    }
  }
  return Array.from({ length: n / 2 }, (_, k) => Math.hypot(re[k]!, im[k]!) / (n / 4))
}

export function ScopeView({ data, playing, label, fmt }: { data: number[]; playing: boolean; label: string | null; fmt: (v: number) => number }) {
  const trail = useAccumulate(data, (): number[][] => [], (o, x) => (x.length && o[o.length - 1] !== x ? [...o.slice(-3), x] : o))
  if (!label) return <span className="rack-scope-note">단자에 마우스를 올리거나 초점을 두면 그 신호가 보여요</span>
  if (!playing || !data.length) return <span className="rack-scope-note">{label} — 재생하면 보여요</span>
  let lo = Infinity, hi = -Infinity; for (const v of data) { if (v < lo) lo = v; if (v > hi) hi = v }
  const span = Math.max(1e-6, hi - lo), W = 300, H = 70, sr = musicTransport.sampleRate, msTotal = (data.length / sr) * 1000
  const line = (d: number[]) => d.map((v, i) => `${((i / (d.length - 1)) * W).toFixed(1)},${(H - 4 - ((v - lo) / span) * (H - 8)).toFixed(1)}`).join(' ')
  const mag = fftMag(data), SW = 300, SH = 54, bin = sr / (mag.length * 2)
  const sp: [number, number][] = []
  for (let k = 1; k < mag.length; k++) { const f = k * bin; if (f < 20 || f > 20000) continue; sp.push([fx(f, SW), Math.min(SH - 2, Math.max(2, SH - 4 - ((Math.max(-72, db(mag[k]!)) + 72) / 72) * (SH - 8)))]) }
  return <span className="rack-scope rg-scope" role="img" aria-label={`스코프 · ${label} · ${fmt(lo)}..${fmt(hi)}V`}>
    <svg className="rg" width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <Grid w={W} h={H} nx={10} ny={4} />
      <path className="rg-zero" d={`M0 ${H - 4 - ((0 - lo) / span) * (H - 8)}H${W}`} />
      {(trail.length ? trail : [data]).map((d, i, all) => <polyline key={i} className="rg-line" data-sig="audio" data-age={all.length - 1 - i} points={line(d)} />)}
      {[0, 1, 2, 3, 4].map((i) => <text key={i} className="rg-tick" x={(i * W) / 5 + 2} y={H - 2}>{((i * msTotal) / 5).toFixed(1)}ms</text>)}
    </svg>
    <svg className="rg" width={SW} height={SH} viewBox={`0 0 ${SW} ${SH}`} aria-hidden="true">
      {[100, 1000, 10000].map((f) => <path key={f} className="rg-major" d={`M${fx(f, SW)} 0V${SH}`} />)}
      {sp.length > 1 && <><polygon className="rg-fill" data-sig="audio" points={`0,${SH} ${pts(sp)} ${SW},${SH}`} /><polyline className="rg-line" data-sig="audio" points={pts(sp)} /></>}
      {[[100, '100'], [1000, '1k'], [10000, '10k']].map(([f, l]) => <text key={l} className="rg-tick" x={fx(f as number, SW) + 2} y={SH - 2}>{l}</text>)}
    </svg>
    <small>{label} · {fmt(lo)}..{fmt(hi)} V · {msTotal.toFixed(1)}ms</small>
  </span>
}
