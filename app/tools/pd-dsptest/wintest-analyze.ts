/**
 * PD-MCP-PORT-01 Windows 실기기 시험 분석 — PC의 진짜 Pd(pd.com -nogui -batch)가 writesf~로 쓴 wav를 dsptest 검사기로 판정.
 *   node tools/pd-dsptest/wintest-analyze.ts <wav 폴더>     → PC 결과 판정(JSON, 모두 통과면 종료 0)
 *   node tools/pd-dsptest/wintest-analyze.ts --vm          → 같은 .pd(integrations/pd-port/wintest)를 VM 엔진(wasm, Pd 0.56.5)에서
 *                                                            writesf~ 대신 dac~로 그려 같은 검사(PC 전에 기대값·검사 자체 확인)
 * 패치·명세는 integrations/pd-port/wintest/*.pd 와 아래 SPEC가 짝. wav: RIFF/WAVE PCM 16/24/32 또는 float32(형식 3·EXTENSIBLE).
 * 파일은 읽기만.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { stats } from './analysis.ts'
import { judge, type CheckSpec } from './checks.ts'
import { runPatch } from './engine.ts'

const HERE = dirname(fileURLToPath(import.meta.url)), WT = resolve(HERE, '../../../integrations/pd-port/wintest')
const SPEC: Record<string, { seconds: number; checks: CheckSpec[] }> = {
  sine440: { seconds: 1, checks: [{ kind: 'sine', hz: 440, tolHz: 1, signal: 'out0' }, { kind: 'healthy', signal: 'out0' }] },
  fm: { seconds: 2, checks: [{ kind: 'fm', fc: 1000, fm: 200, n: 2, minDb: -40, signal: 'out0' }, { kind: 'healthy', signal: 'out0' }] },
  lowpass: { seconds: 3, checks: [{ kind: 'filter', type: 'lowpass', cutoffHz: 1000, tolPct: 25, input: 'out1', output: 'out0', skip: 0.05 }, { kind: 'healthy', signal: 'out0' }] },
  delay: { seconds: 2, checks: [{ kind: 'delay', ms: 250, tolMs: 1, input: 'out1', output: 'out0', skip: 0.3 }, { kind: 'healthy', signal: 'out1' }] },
}

/** wav → 채널들(Float32Array) */
export function readWav(buf: Buffer): { sr: number; ch: Float32Array[]; format: string } {
  if (buf.toString('latin1', 0, 4) !== 'RIFF' || buf.toString('latin1', 8, 12) !== 'WAVE') throw new Error('RIFF/WAVE 아님')
  let p = 12, fmt = 0, nch = 0, sr = 0, bits = 0, data: Buffer | null = null
  while (p + 8 <= buf.length) {
    const id = buf.toString('latin1', p, p + 4), n = buf.readUInt32LE(p + 4), b = p + 8
    if (id === 'fmt ') { fmt = buf.readUInt16LE(b); nch = buf.readUInt16LE(b + 2); sr = buf.readUInt32LE(b + 4); bits = buf.readUInt16LE(b + 14); if (fmt === 0xfffe) fmt = buf.readUInt16LE(b + 24) }
    if (id === 'data') data = buf.subarray(b, Math.min(buf.length, b + n))
    p = b + n + (n & 1)
  }
  if (!data || !nch) throw new Error('fmt/data 조각 없음')
  const bps = bits / 8, frames = Math.floor(data.length / (bps * nch)), ch = Array.from({ length: nch }, () => new Float32Array(frames))
  for (let f = 0; f < frames; f++) for (let c = 0; c < nch; c++) {
    const o = (f * nch + c) * bps
    ch[c]![f] = fmt === 3 ? (bits === 64 ? data.readDoubleLE(o) : data.readFloatLE(o)) : bits === 16 ? data.readInt16LE(o) / 32768 : bits === 24 ? data.readIntLE(o, 3) / 8388608 : data.readInt32LE(o) / 2147483648
  }
  return { sr, ch, format: `${fmt === 3 ? 'float' : 'pcm'}${bits} ${nch}ch ${sr}Hz ${frames}표본` }
}

/** wintest .pd → VM에서 그릴 사본: 제어 부분(loadbang…quit)은 두고 writesf~ 2를 dac~로 바꿈(같은 상자 번호·연결) */
const vmCopy = (pd: string) => pd.replace(/writesf~ 2;/, 'dac~;')

const r3 = (v: number) => Math.round(v * 1000) / 1000
const vm = process.argv.includes('--vm'), dir = process.argv.slice(2).find((a) => !a.startsWith('--'))
const rows: Record<string, unknown>[] = []
for (const [name, spec] of Object.entries(SPEC)) {
  let sigs: Record<string, Float32Array>, sr: number, src: string
  if (vm) {
    const r = runPatch(vmCopy(readFileSync(join(WT, `${name}.pd`), 'utf8')), { seconds: spec.seconds, before: '__send pd-canvas loadbang;' })
    sigs = { out0: r.out[0]!, out1: r.out[1]! }; sr = r.sampleRate; src = 'VM wasm(Pd 0.56.5) — writesf~ 대신 dac~'
  } else {
    const f = join(dir!, `${name}.wav`)
    if (!existsSync(f)) { rows.push({ name, pass: false, reason: `wav 없음: ${f}` }); continue }
    const w = readWav(readFileSync(f)); sigs = { out0: w.ch[0]!, out1: w.ch[1] ?? w.ch[0]! }; sr = w.sr; src = `PC wav ${w.format}`
  }
  const v = judge(sigs, sr, spec.checks), s0 = stats(sigs.out0!)
  rows.push({ name, source: src, seconds: r3(sigs.out0!.length / sr), pass: v.pass, out0: { rms: r3(s0.rms), peak: r3(s0.peak), dc: r3(s0.dc) }, verdicts: v.verdicts.map((d) => `${d.kind}: ${d.pass ? '통과' : '실패'} — ${d.reason}`), measured: v.verdicts.map((d) => d.measured) })
}
if (!vm && !dir) { console.error('쓰기: wintest-analyze.ts <wav 폴더> | --vm'); process.exit(2) }
if (!vm && dir) rows.push({ note: `폴더의 wav: ${readdirSync(dir).filter((f) => f.endsWith('.wav')).join(', ')}` })
console.log(JSON.stringify(rows, null, 1))
process.exit(rows.every((r) => r.pass !== false) ? 0 : 1)
