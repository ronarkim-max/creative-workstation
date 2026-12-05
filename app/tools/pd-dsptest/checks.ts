/**
 * PD-MCP-PORT-01 6D — 자동 DSP 검증: 의도 명세(JSON) → 진짜 Pd 엔진 실행 → 판정(통과/실패 + 측정값 + 이유).
 * "객체가 생겼다"가 아니라 실제 신호에서 의도한 현상이 나는지 본다. 검사기는 등록 구조(registerCheck)로 늘린다.
 * 신호 이름: 'out0'·'out1'(dac~ 1·2) 또는 프로브 id.
 */
import { ampNear, bursts, cutoff3db, decay, delayBetween, dominant, envelopeTimes, harmonics, peaks, responseAt, spectrum, stats, toDb, transfer, transients } from './analysis.ts'
import { runPatch, type RunOptions, type RunResult } from './engine.ts'
import type { Probe } from './patch.ts'

export interface CheckSpec { kind: string; signal?: string; /** 앞 몇 초는 버림(시작 과도) */ skip?: number; [k: string]: unknown }
export interface Verdict { kind: string; pass: boolean; measured: Record<string, number | string | number[]>; reason: string }
export interface IntentSpec { seconds: number; probes?: Probe[]; before?: string; checks: CheckSpec[] }
export interface VerifyResult { pass: boolean; verdicts: Verdict[]; run: Pick<RunResult, 'engine' | 'frames' | 'renders' | 'ms' | 'log' | 'commentsEscaped'> }

type Ctx = { sig: (name?: string, skip?: number) => Float32Array; sr: number }
type Checker = (c: CheckSpec, x: Ctx) => Omit<Verdict, 'kind'>
const registry = new Map<string, Checker>()
export function registerCheck(kind: string, fn: Checker) { registry.set(kind, fn) }
export const checkKinds = () => [...registry.keys()]

const num = (c: CheckSpec, k: string, d?: number): number => { const v = c[k]; if (typeof v === 'number') return v; if (d === undefined) throw new Error(`${c.kind}: '${k}' 필요`); return d }
const r3 = (v: number) => Math.round(v * 1000) / 1000
const within = (v: number, want: number, tol: number) => Math.abs(v - want) <= tol

/** 공통: NaN·Inf·클리핑·DC·무음 */
registerCheck('healthy', (c, x) => {
  const s = stats(x.sig(c.signal, c.skip)), maxDc = num(c, 'maxDc', 0.01)
  const bad = [s.nan && `NaN ${s.nan}`, s.inf && `Inf ${s.inf}`, s.clipped && `클리핑 ${s.clipped}샘플`, Math.abs(s.dc) > maxDc && `DC ${r3(s.dc)}`, s.silent && '무음'].filter(Boolean)
  return { pass: bad.length === 0, measured: { rms: r3(s.rms), peak: r3(s.peak), dc: r3(s.dc), clipped: s.clipped, nan: s.nan }, reason: bad.length ? bad.join(' · ') : '정상(NaN·클리핑·DC·무음 없음)' }
})
registerCheck('silent', (c, x) => { const s = stats(x.sig(c.signal, c.skip)); return { pass: s.silent, measured: { rms: s.rms }, reason: s.silent ? '무음' : `소리 있음 rms ${r3(s.rms)}` } })

/** 사인: 주 성분이 hz(±tolHz), 배음이 maxHarmDb 아래 */
registerCheck('sine', (c, x): Omit<Verdict, 'kind'> => {
  const hz = num(c, 'hz'), tol = num(c, 'tolHz', 1), maxH = num(c, 'maxHarmDb', -40)
  const sp = spectrum(x.sig(c.signal, c.skip), x.sr, 16384), d = dominant(sp)
  if (!d || d.amp < 1e-5) return { pass: false, measured: { dominantHz: 0 }, reason: '성분 없음(무음)' }
  const h = harmonics(sp, d.hz, 5).slice(1), worst = Math.max(...h)
  const ok = within(d.hz, hz, tol) && worst < maxH
  return { pass: ok, measured: { dominantHz: r3(d.hz), amp: r3(d.amp), worstHarmDb: r3(worst) }, reason: ok ? `${r3(d.hz)}Hz 사인(배음 ${r3(worst)}dB)` : !within(d.hz, hz, tol) ? `주 성분 ${r3(d.hz)}Hz ≠ ${hz}Hz` : `배음 ${r3(worst)}dB > ${maxH}dB(사인 아님)` }
})

/** 필터: input(프로브)→output 의 응답에서 −3dB 지점이 cutoffHz(±tolPct%), type lowpass|highpass */
registerCheck('filter', (c, x) => {
  const want = num(c, 'cutoffHz'), tol = num(c, 'tolPct', 25) / 100, type = (c.type as string) ?? 'lowpass'
  const r = transfer(x.sig(c.input as string, c.skip), x.sig(c.output as string ?? 'out0', c.skip), x.sr, 8192)
  const ref = type === 'lowpass' ? 50 : Math.min(x.sr / 2.5, want * 8)
  let fc = NaN
  if (type === 'lowpass') fc = cutoff3db(r, ref)
  else { const top = responseAt(r, ref); for (let k = Math.floor(ref / r.binHz); k > 1; k--) if (r.db[k]! - top <= -3) { fc = r.hz[k]!; break } }
  const far = type === 'lowpass' ? responseAt(r, want * 8) - responseAt(r, ref) : responseAt(r, want / 8) - responseAt(r, ref)
  const ok = Number.isFinite(fc) && within(fc, want, want * tol) && far < -10
  return { pass: ok, measured: { cutoffHz: r3(fc), attenuationAt8xDb: r3(far), passbandDb: r3(responseAt(r, ref)) }, reason: ok ? `${type} −3dB ${r3(fc)}Hz · 8배 지점 ${r3(far)}dB` : !Number.isFinite(fc) ? '−3dB 지점 없음(거르지 않음)' : !within(fc, want, want * tol) ? `−3dB ${r3(fc)}Hz ≠ ${want}Hz±${tol * 100}%` : `기울기 부족(8배에서 ${r3(far)}dB)` }
})

/** FM: fc±k·fm (k=1..n) 측대역이 최대 성분 대비 minDb 이상 */
registerCheck('fm', (c, x) => {
  const fc = num(c, 'fc'), fm = num(c, 'fm'), n = num(c, 'n', 2), minDb = num(c, 'minDb', -40)
  const sp = spectrum(x.sig(c.signal, c.skip), x.sr, 16384), top = Math.max(...peaks(sp, -120, 4).map((p) => p.amp), 1e-12)
  const side: number[] = []; const miss: string[] = []
  for (let k = 1; k <= n; k++) for (const f of [fc + k * fm, Math.abs(fc - k * fm)]) { const db = toDb(ampNear(sp, f) / top); side.push(r3(db)); if (db < minDb) miss.push(`${f}Hz ${r3(db)}dB`) }
  const between = toDb(ampNear(sp, fc + fm / 2, sp.binHz) / top) // 측대역 사이는 비어야(선 스펙트럼)
  const ok = miss.length === 0 && between < minDb
  return { pass: ok, measured: { sidebandsDb: side, betweenDb: r3(between) }, reason: ok ? `측대역 fc±k·fm(k≤${n}) 모두 있음` : miss.length ? `빠진 측대역: ${miss.join(', ')}` : `측대역 사이 ${r3(between)}dB(선 스펙트럼 아님)` }
})

/** AM/링: f1±f2 합·차가 있음. ring=true면 반송파 f1이 없어야(억압), false(AM)면 있어야 */
registerCheck('am', (c, x) => {
  const f1 = num(c, 'f1'), f2 = num(c, 'f2'), ring = c.ring === true, minDb = num(c, 'minDb', -30)
  const sp = spectrum(x.sig(c.signal, c.skip), x.sr, 16384), top = Math.max(...peaks(sp, -120, 4).map((p) => p.amp), 1e-12)
  const sum = toDb(ampNear(sp, f1 + f2) / top), diff = toDb(ampNear(sp, Math.abs(f1 - f2)) / top), car = toDb(ampNear(sp, f1) / top)
  const carOk = ring ? car < minDb : car > minDb
  const ok = sum > minDb && diff > minDb && carOk
  return { pass: ok, measured: { sumDb: r3(sum), diffDb: r3(diff), carrierDb: r3(car) }, reason: ok ? `${ring ? '링' : 'AM'}: 합 ${f1 + f2}Hz·차 ${Math.abs(f1 - f2)}Hz 있음, 반송파 ${ring ? '억압' : '있음'}` : sum <= minDb || diff <= minDb ? `합·차 성분 부족(${r3(sum)}/${r3(diff)}dB)` : ring ? `반송파 남음 ${r3(car)}dB(링 변조 아님)` : `반송파 없음 ${r3(car)}dB(AM 아님)` }
})

/** 지연: input→output 교차 상관 지연이 ms(±tolMs) */
registerCheck('delay', (c, x) => {
  const ms = num(c, 'ms'), tol = num(c, 'tolMs', 1)
  const d = delayBetween(x.sig(c.input as string, c.skip), x.sig((c.output as string) ?? 'out0', c.skip), Math.round(((ms * 2 + 50) / 1000) * x.sr))
  const got = (d.lag / x.sr) * 1000, ok = within(got, ms, tol) && d.corr > 0.3
  return { pass: ok, measured: { delayMs: r3(got), corr: r3(d.corr) }, reason: ok ? `지연 ${r3(got)}ms` : d.corr <= 0.3 ? `상관 약함 ${r3(d.corr)}(같은 신호가 아님)` : `지연 ${r3(got)}ms ≠ ${ms}ms` }
})

/** 피드백 감쇠: 피크 뒤 감쇠 기울기 음수 · T60이 [minT60,maxT60] · 폭주 없음 */
registerCheck('decay', (c, x) => {
  const lo = num(c, 'minT60', 0), hi = num(c, 'maxT60', 1e9), s = x.sig(c.signal, c.skip), st = stats(s), d = decay(s, x.sr, 0.02, -90)
  const ok = st.nan === 0 && st.inf === 0 && d.slopeDbPerSec < 0 && d.t60 >= lo && d.t60 <= hi
  return { pass: ok, measured: { t60: r3(d.t60), slopeDbPerSec: r3(d.slopeDbPerSec), peak: r3(st.peak) }, reason: ok ? `감쇠 T60 ${r3(d.t60)}s` : st.nan || st.inf ? '폭주(NaN/Inf)' : !(d.slopeDbPerSec < 0) ? `감쇠하지 않음(${r3(d.slopeDbPerSec)}dB/s)` : `T60 ${r3(d.t60)}s 범위 밖 [${lo},${hi}]` }
})

/** 엔벨로프: 어택(10→90%)·릴리스(90→10%) ms, ±tolPct% (+최소 2ms) */
registerCheck('envelope', (c, x) => {
  const a = num(c, 'attackMs'), r = num(c, 'releaseMs'), tol = num(c, 'tolPct', 25) / 100
  const e = envelopeTimes(x.sig(c.signal, c.skip), x.sr, num(c, 'winSec', 0.0005))
  const am = e.attack * 1000, rm = e.release * 1000
  // 직선 램프의 10→90%는 전체의 80%: 명세는 "램프 시간"으로 받고 0.8배와 비교
  const okA = within(am, a * 0.8, Math.max(2, a * 0.8 * tol)), okR = within(rm, r * 0.8, Math.max(2, r * 0.8 * tol))
  return { pass: okA && okR, measured: { attack10to90Ms: r3(am), release90to10Ms: r3(rm), peak: r3(e.peak) }, reason: okA && okR ? `어택 ${r3(am)}ms·릴리스 ${r3(rm)}ms(10–90%)` : `${okA ? '' : `어택 ${r3(am)}ms≠${a * 0.8}ms `}${okR ? '' : `릴리스 ${r3(rm)}ms≠${r * 0.8}ms`}`.trim() }
})

/** 그래뉼러 밀도: 초당 낟알(트랜지언트) 수가 grainsPerSec(±tolPct%) */
registerCheck('density', (c, x) => {
  const want = num(c, 'grainsPerSec'), tol = num(c, 'tolPct', 15) / 100, s = x.sig(c.signal, c.skip)
  // method 'bursts'(기본: 엔벨로프 히스테리시스 — 부드러운 창) | 'onsets'(급한 시작 — 트랜지언트)
  const on = c.method === 'onsets' ? transients(s, x.sr, { winSec: num(c, 'winSec', 0.002), ratioDb: num(c, 'ratioDb', 9), minGapSec: Math.min(0.5 / want, 0.05) }) : bursts(s, x.sr, num(c, 'winSec', 0.002))
  const rate = on.length / (s.length / x.sr), ok = within(rate, want, want * tol)
  return { pass: ok, measured: { grainsPerSec: r3(rate), onsets: on.length }, reason: ok ? `초당 ${r3(rate)}낟알` : `초당 ${r3(rate)}낟알 ≠ ${want}` }
})

/** 이미 가진 신호(예: 실행 중 엔진에서 그린 것)에 검사기 적용 — sigs: 이름 → 신호(out0·out1·프로브 id) */
export function judge(sigs: Record<string, Float32Array>, sr: number, checks: CheckSpec[]): { pass: boolean; verdicts: Verdict[] } {
  const ctx: Ctx = { sr, sig(name = 'out0', skip = 0) { const s = sigs[name]; if (!s) throw new Error(`신호 '${name}' 없음`); return s.subarray(Math.round(skip * sr)) } }
  const verdicts = checks.map((c): Verdict => {
    const fn = registry.get(c.kind)
    if (!fn) return { kind: c.kind, pass: false, measured: {}, reason: `모르는 검사 '${c.kind}'` }
    try { return { kind: c.kind, ...fn(c, ctx) } } catch (e) { return { kind: c.kind, pass: false, measured: {}, reason: `검사 오류: ${(e as Error).message}` } }
  })
  return { pass: verdicts.every((v) => v.pass), verdicts }
}

/** 명세 실행: 진짜 엔진에서 그리고 검사기마다 판정 */
/** (PD-EXT-GEN) 배음 생김: 입력 f0 사인 → 출력에 배음 k(present)가 기본음 대비 minDb 위, absent는 maxDb 아래(웨이브폴더·새추레이터 등) */
registerCheck('harmonics', (c, x) => {
  const f0 = num(c, 'f0'), minDb = num(c, 'minDb', -30), maxDb = num(c, 'maxDb', -40)
  const present = (c.present as number[] | undefined) ?? [3], absent = (c.absent as number[] | undefined) ?? []
  const sp = spectrum(x.sig(c.signal, c.skip), x.sr, 16384), h = harmonics(sp, f0, Math.max(...present, ...absent, 1))
  const lack = present.filter((k) => !(h[k - 1]! > minDb)), extra = absent.filter((k) => !(h[k - 1]! < maxDb))
  const ok = lack.length === 0 && extra.length === 0
  return { pass: ok, measured: { harmonicsDb: h.map(r3) }, reason: ok ? `배음 ${present.join(',')} 있음(${present.map((k) => r3(h[k - 1]!)).join(', ')}dB)` + (absent.length ? ` · ${absent.join(',')} 없음` : '')
    : [lack.length && `빠진 배음 ${lack.map((k) => `${k}(${r3(h[k - 1]!)}dB)`).join(', ')}`, extra.length && `남은 배음 ${extra.map((k) => `${k}(${r3(h[k - 1]!)}dB)`).join(', ')}`].filter(Boolean).join(' · ') }
})

/** (PD-EXT-GEN) 양자화·샘플 잡기: 서로 다른 값 수 ≤ maxLevels, 같은 값이 이어지는 평균 길이 ≥ minHold(비트크러셔 등) */
registerCheck('quantized', (c, x) => {
  const s = x.sig(c.signal, c.skip), maxL = num(c, 'maxLevels', 1e9), minHold = num(c, 'minHold', 1)
  const lv = new Set<number>(); let runs = 1
  for (let i = 0; i < s.length; i++) { lv.add(s[i]!); if (i && s[i] !== s[i - 1]) runs++ }
  const hold = s.length / runs, ok = lv.size <= maxL && hold >= minHold && lv.size > 1
  return { pass: ok, measured: { levels: lv.size, meanHold: r3(hold) }, reason: ok ? `값 ${lv.size}개 · 평균 ${r3(hold)}샘플 유지` : lv.size <= 1 ? '값이 하나(무음·직류)' : lv.size > maxL ? `값 ${lv.size}개 > ${maxL}(양자화 안 됨)` : `평균 유지 ${r3(hold)} < ${minHold}샘플(샘플 잡기 안 됨)` }
})

export function verify(patch: string, spec: IntentSpec, engine: RunOptions['engine'] = 'wasm'): VerifyResult {
  const run = runPatch(patch, { seconds: spec.seconds, probes: spec.probes, before: spec.before, engine })
  const ctx: Ctx = {
    sr: run.sampleRate,
    sig(name = 'out0', skip = 0) {
      const s = name === 'out0' ? run.out[0] : name === 'out1' ? run.out[1] : run.probes[name]
      if (!s) throw new Error(`신호 '${name}' 없음(프로브 id·out0·out1)`)
      return s.subarray(Math.round(skip * run.sampleRate))
    },
  }
  const verdicts = spec.checks.map((c): Verdict => {
    const fn = registry.get(c.kind)
    if (!fn) return { kind: c.kind, pass: false, measured: {}, reason: `모르는 검사 '${c.kind}' (있는 것: ${checkKinds().join(', ')})` }
    try { return { kind: c.kind, ...fn(c, ctx) } } catch (e) { return { kind: c.kind, pass: false, measured: {}, reason: `검사 오류: ${(e as Error).message}` } }
  })
  return { pass: verdicts.every((v) => v.pass), verdicts, run: { engine: run.engine, frames: run.frames, renders: run.renders, ms: Math.round(run.ms), log: run.log, commentsEscaped: run.commentsEscaped } }
}
