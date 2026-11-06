/**
 * CW-007 기준 작품 A의 기준선(`fixtures/benchmarks/A.baseline.json`)을 다시 만든다.
 * 소리 계산을 **일부러** 바꿨을 때만 쓴다 — 바꾼 이유를 커밋에 적는다. 시험(`src/loop/benchmarks.test.ts`)과 같은 시각·같은 반올림.
 *   node tools/bench-baseline.ts
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fmVoices } from '../src/loop/fm.ts'
import { parseProject } from '../src/model/session.ts'

const dir = new URL('../fixtures/benchmarks/', import.meta.url)
const r = parseProject(readFileSync(new URL('A-wind-mapper-fm.v3.json', dir), 'utf8'))
if (!r.ok) { console.error(r.error); process.exit(1) }
const times = Array.from({ length: 16 }, (_, i) => 0.5 + i * 0.5)
const index = times.map((t) => { const v = fmVoices(r.document, t, () => 1).voices.get('node-audio-fm')?.index; return v === undefined ? null : Math.round(v * 1e6) / 1e6 })
const note = 'CW-007 기준 작품 A의 기준선: 시각(초)별 FM 변조 지수(fmVoices = 실제 소리 엔진이 쓰는 계산). 바뀌면 의도한 변경인지 확인 후 node tools/bench-baseline.ts로 다시 만든다.'
writeFileSync(new URL('A.baseline.json', dir), JSON.stringify({ note, source: 'claude/loop-d 9ed4b230', times, index }, null, 1) + '\n')
console.log(index.join(' '))
