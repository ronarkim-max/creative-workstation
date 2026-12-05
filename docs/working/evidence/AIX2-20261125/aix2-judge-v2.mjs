// AIX-2 재판정(11-26 · 독립 검토 항목 4): 같은 PC 실 Max 9 녹음 wav를 **고친 판정기**(app/tools/envelope-judge.ts — 합성 정답·오차 파형으로 먼저 시험)로,
// 같은 fixture를 Pd로 옮긴 진짜 Pd PCM(pd-serve, 같은 44.1 kHz · 16 bit로 반올림한 판도)과 같은 정의로 잰다. 옛 판정기(aix2-judge.mjs)와 결과(aix2-judge-result.json)는 그대로 둔다.
// 쓰기: node docs/working/evidence/AIX2-20261125/aix2-judge-v2.mjs <wav 폴더> > aix2-judge-v2-result.json
import { readFileSync, mkdtempSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const { runPatch } = await import(`${ROOT}/app/tools/pd-dsptest/engine.ts`)
const { judgeEnvelope } = await import(`${ROOT}/app/tools/envelope-judge.ts`)
const DIR = process.argv[2] ?? '/home/claude/aix2'
function wav(p) {
  const b = readFileSync(p); let o = 12, fmt, data
  while (o < b.length) { const id = b.toString('ascii', o, o + 4), sz = b.readUInt32LE(o + 4); if (id === 'fmt ') fmt = { tag: b.readUInt16LE(o + 8), ch: b.readUInt16LE(o + 10), sr: b.readUInt32LE(o + 12), bits: b.readUInt16LE(o + 22) }; if (id === 'data') data = b.subarray(o + 8, o + 8 + sz); o += 8 + sz + (sz & 1) }
  if (fmt.tag !== 1 || fmt.bits !== 16) throw new Error('이 재판정은 PCM16만(녹음이 PCM16)')
  const n = data.length / (fmt.ch * 2), out = Array.from({ length: fmt.ch }, () => new Float32Array(n))
  for (let i = 0; i < n; i++) for (let c = 0; c < fmt.ch; c++) out[c][i] = data.readInt16LE((i * fmt.ch + c) * 2) / 32768
  return { ...fmt, n, out, sha256: createHash('sha256').update(b).digest('hex') }
}
const tmp = mkdtempSync(join(tmpdir(), 'aix2v2-'))
const conv = (name) => { const out = join(tmp, `${name}.pd`); execFileSync('python3', ['-I', `${ROOT}/integrations/pd-port/maxpat2pd.py`, `${ROOT}/integrations/pd-port/fixtures/${name}.maxpat`, '-o', out, '--force'], { stdio: 'pipe' }); return readFileSync(out, 'utf8') }
const w = wav(join(DIR, 'envelope-max.wav')), SR = w.sr, q = 1 / 32768, spec = { sr: SR, attackMs: 2, decayMs: 405 }
const pd = runPatch(conv('envelope'), { seconds: 0.6, engine: 'native', sampleRate: SR, before: '__send go bang; __send go2 0.8;' }).out[0]
const pd16 = pd.map((v) => Math.max(-32768, Math.min(32767, Math.round(v * 32768))) / 32768)
const strip = ({ legacyZeroAt, legacyZeroWantSameRule, ...r }) => ({ ...r, legacy: { zeroAt: legacyZeroAt, wantSameRule: legacyZeroWantSameRule } })
const res = {
  judge: 'app/tools/envelope-judge.ts (정의는 파일 머리 · 시험 app/tools/envelope-judge.test.ts) · 허용 ±1표본·모양 1/A+1LSB(옛 판정기와 같음)',
  recording: { file: 'envelope-max.wav', sha256: w.sha256, sr: SR, bits: w.bits, ch: w.ch, frames: w.n,
    how: 'PC 실 Max 9 · envelope-rec.maxpat(시험 사본: dac~와 같은 신호 → sfrecord~ 2) · maxmsp-mcp로 dsp start → rec open/start → `go bang` → `go2 0.8` → stop · 2026-11-25 12:53Z · 표본 1회',
    notRecorded: 'Max 정확한 판 번호 · 신호 벡터 크기 · 오디오 장치/드라이버 · 오버드라이브 설정' },
  max: strip(judgeEnvelope(w.out[0], { ...spec, lsb: q })),
  pd: strip(judgeEnvelope(pd, spec)),
  pd16: strip(judgeEnvelope(pd16, { ...spec, lsb: q })),
}
console.log(JSON.stringify(res, null, 1))
