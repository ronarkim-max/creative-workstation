import { masterDsp } from '../../app/src/worklets/master-dsp.ts'
const m = masterDsp(48000); m.set({ clipOn: true, clipAt: 0.8, clipW: 0.2, limOn: true, ceiling: -1, release: 0.1 })
const blocks = 11250, ts = []; let sink = 0, i = 0
for (let b = 0; b < blocks; b++) { const t = process.hrtime.bigint()
  for (let k = 0; k < 128; k++) { const x = 1.3 * Math.sin(i * 0.05) + 0.2 * Math.sin(i * 1.7); m.step(x, -x * 0.5); sink += m.io.l; i++ }
  ts.push(Number(process.hrtime.bigint() - t)) }
ts.sort((a, b) => a - b); const mean = ts.reduce((a, b) => a + b, 0) / blocks
console.log(`JS block128 mean ${mean.toFixed(0)}ns p50 ${ts[blocks >> 1]} p99 ${ts[Math.floor(blocks * 0.99)]} sink ${sink}`)
