// AIX-2 판정: PC 실 Max 9 녹음(sfrecord~) wav ↔ 원리 식(SEMPORT-02 AC-E1·AC-D1과 같은 식·허용치) ↔ 같은 fixture를 Pd로 옮긴 진짜 Pd PCM(pd-serve)
import { readFileSync, mkdtempSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
const AI = '/home/claude/wt-ai-ext'
const { runPatch } = await import(`${AI}/app/tools/pd-dsptest/engine.ts`)
function wav(p) { // PCM16/24/32 · float32 — 채널별 Float32Array
  const b = readFileSync(p); let o = 12, fmt, data
  while (o < b.length) { const id = b.toString('ascii', o, o + 4), sz = b.readUInt32LE(o + 4); if (id === 'fmt ') fmt = { tag: b.readUInt16LE(o + 8), ch: b.readUInt16LE(o + 10), sr: b.readUInt32LE(o + 12), bits: b.readUInt16LE(o + 22) }; if (id === 'data') data = b.subarray(o + 8, o + 8 + sz); o += 8 + sz + (sz & 1) }
  const n = Math.floor(data.length / (fmt.ch * fmt.bits / 8)), out = Array.from({ length: fmt.ch }, () => new Float32Array(n))
  for (let i = 0; i < n; i++) for (let c = 0; c < fmt.ch; c++) { const at = (i * fmt.ch + c) * fmt.bits / 8; out[c][i] = fmt.tag === 3 ? data.readFloatLE(at) : fmt.bits === 16 ? data.readInt16LE(at) / 32768 : fmt.bits === 24 ? data.readIntLE(at, 3) / 8388608 : data.readInt32LE(at) / 2147483648 }
  return { ...fmt, n, out }
}
const firstAt = (x, p, from = 0) => { for (let n = from; n < x.length; n++) if (p(x[n])) return n; return -1 }
const maxErr = (x, f, from, to) => { let m = 0, at = -1; for (let n = from; n < to; n++) { const e = Math.abs(x[n] - f(n - from)); if (e > m) { m = e; at = n } } return { m, at } }
const tmp = mkdtempSync(join(tmpdir(), 'aix2-'))
const conv = (name) => { const out = join(tmp, `${name}.pd`); execFileSync('python3', ['-I', `${AI}/integrations/pd-port/maxpat2pd.py`, `${AI}/integrations/pd-port/fixtures/${name}.maxpat`, '-o', out, '--force'], { stdio: 'pipe' }); return readFileSync(out, 'utf8') }
const res = {}
// envelope — Max line~의 첫 0 아닌 표본 = 경사 1칸째 → 기준점 s0 = 그 앞 표본(값 0). glide는 녹음 전 단계(event-order의 go2 1)로 지금 값이 1 → '지금 값 → 0.8, 30 ms'(같은 원리, 다른 시작 상태)
{
  const w = wav('envelope-max.wav'), SR = w.sr, A = 2 * SR / 1000, D = 405 * SR / 1000, G = 30 * SR / 1000, q = 1 / 32768
  const L = w.out[0], R = w.out[1], s0 = firstAt(L, (v) => Math.abs(v) > 1e-6) - 1
  const env = (n) => (n <= A ? n / A : Math.max(0, 1 - (n - A) / D))
  const e = maxErr(L, env, s0, s0 + Math.round(0.45 * SR))
  const peak = firstAt(L, (v) => v >= 1 - 1e-4, s0) - s0, zero = firstAt(L, (v) => Math.abs(v) <= 1e-4, s0 + Math.ceil(A) + 10) - s0
  const r0 = R[0], g0 = firstAt(R, (v) => Math.abs(v - r0) > 1e-4) - 1, gl = (n) => r0 + (0.8 - r0) * Math.min(1, n / G)
  const g = maxErr(R, gl, g0, g0 + Math.round(0.3 * SR))
  const pd = runPatch(conv('envelope'), { seconds: 0.5, engine: 'native', sampleRate: SR, before: '__send go bang; __send go2 0.8;' }), PL = pd.out[0], ps = firstAt(PL, (v) => Math.abs(v) > 1e-6) - 1
  let d = 0; for (let n = 0; n < Math.round(0.45 * SR); n++) d = Math.max(d, Math.abs((L[s0 + n] ?? 0) - (PL[ps + n] ?? 0)))
  res.envelope = { sr: SR, bits: w.bits, ch: w.ch, start: s0, errEnv: e.m, tolEnv: 1 / A + q, passEnv: e.m < 1 / A + q, peakAt: peak, peakWant: A, passPeak: Math.abs(peak - A) <= 1, zeroAt: zero, zeroWant: A + D, passZero: Math.abs(zero - (A + D)) <= 1,
    glideFrom: r0, glideStart: g0, glideAfterEnvSamples: g0 - s0, errGlide: g.m, tolGlide: Math.abs(0.8 - r0) / G + q, passGlide: g.m < Math.abs(0.8 - r0) / G + q, maxVsPd: d, tolVsPd: 1 / A + q, passVsPd: d < 1 / A + q }
}
// feedback-delay
{
  const w = wav('feedback-delay-max.wav'), SR = w.sr, DLY = 31.7 * SR / 1000, L = w.out[0], qL = 1 / 32768
  const on = []; const amp = []; let from = 0
  for (let k = 1; k <= 5; k++) { const i = firstAt(L, (v) => Math.abs(v) > 1e-3, from); on.push(i); amp.push(i >= 0 ? L[i + 10] : null); from = i + 200 }
  const gaps = on.slice(1).map((v, i) => v - on[i])
  const pd = runPatch(conv('feedback-delay'), { seconds: 0.25, engine: 'native', sampleRate: SR, before: '__send imp bang;' }), PL = pd.out[0]
  const pon = []; let pf = 0; for (let k = 1; k <= 5; k++) { const i = firstAt(PL, (v) => Math.abs(v) > 1e-3, pf); pon.push(i); pf = i + 200 }
  const pulseMax = firstAt(L, (v) => Math.abs(v) <= 1e-3, on[0]) - on[0], pulsePd = firstAt(PL, (v) => Math.abs(v) <= 1e-3, pon[0]) - pon[0]
  res.feedback = { sr: SR, bits: w.bits, onsets: on, gaps, gapWant: DLY, passGaps: gaps.every((g) => Math.abs(g - DLY) <= 1), amps: amp, ampWant: [1, 0.5, 0.25, 0.125, 0.0625], passAmps: amp.every((a, k) => a !== null && Math.abs(a - 0.5 ** k) < 1e-5 + qL),
    pdGaps: pon.slice(1).map((v, i) => v - pon[i]), pulseLenMax: pulseMax, pulseLenPd: pulsePd }
}
console.log(JSON.stringify(res, null, 1))
