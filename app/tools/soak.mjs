/**
 * SOAK(장시간 사용, 2026-11-07): 가짜 TD·Blender가 실제와 비슷한 속도로 그림(TD JPEG 30장/초, Blender RGBA 960×540 10장/초,
 * 단계 그림 8장/초)과 구조(10번/초, 식 값·고정 값이 계속 바뀜)를 보내는 동안 앱 화면(JS heap·DOM 수)이 계속 늘지 않는지 본다.
 * 검사 묶음(npm run check)에는 넣지 않는다(오래 걸림). 쓰는 법: npx vite build && npx vite preview --port 4173 & 뒤
 *   SOAK=400 node tools/soak.mjs   → {"before":{mb,dom},"after":{mb,dom}}
 * 2026-11-07 결과: 150초 4.0→5.4MB, 400초 4.0→5.1MB(늘지 않음, DOM 431→415). 확인 못 함: GPU·blob 메모리, Electron 본체(real-app).
 */
import { chromium } from '@playwright/test'
const SECS = Number(process.env.SOAK || 120)
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1456, height: 819 } }); const p = await ctx.newPage()
await p.addInitScript(() => {
  const w = globalThis
  const no = () => Promise.reject(new Error('no'))
  w.creativeConnections = Object.freeze({
    askLocalAI: no, sendOsc: no, blenderRequest: no,
    startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
    onTdFrame: (cb) => { w.__td = cb; return () => {} }, onTdStructure: (cb) => { w.__s = cb; return () => {} },
    onTdThumb: (cb) => { w.__thumb = cb; return () => {} }, onTdPictureState: (cb) => { cb('connected'); return () => {} },
    tdView: () => Promise.resolve({ status: 'sent' }),
    startBlenderPicture: () => Promise.resolve({ status: 'listening', port: 7422 }), stopBlenderPicture: () => Promise.resolve({ status: 'stopped' }),
    onBlenderFrame: (cb) => { w.__bl = cb; return () => {} }, onBlenderStructure: (cb) => { w.__bs = cb; return () => {} },
    blenderToTd: (x) => Promise.resolve({ on: x.on, sent: 0, dropped: 0 }),
  })
})
const cdp = await ctx.newCDPSession(p)
await p.goto('http://localhost:4173/?start=example'); await p.waitForTimeout(1500)
const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); const m = await cdp.send('Runtime.getHeapUsage'); const d = await p.evaluate(() => document.getElementsByTagName('*').length); return { mb: +(m.usedSize / 1e6).toFixed(1), dom: d } }
const pump = async (secs) => {
  const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d')
  const jpeg = async (hue) => { g.fillStyle = `hsl(${hue},80%,50%)`; g.fillRect(0, 0, 640, 360); return new Uint8Array(await (await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.75))).arrayBuffer()) }
  const frames = []; for (let i = 0; i < 6; i++) frames.push(await jpeg(i * 60))
  const rgba = new Uint8Array(960 * 540 * 4).fill(128)
  const op = (name, type, family, x, y, inputs, refs, pars) => ({ path: '/cw_probe/' + name, name, type, family, x, y, inputs: inputs.map((n) => '/cw_probe/' + n), refs: refs.map((n) => '/cw_probe/' + n), pars })
  let k = 0
  window.__soakStop = false
  const start = performance.now()
  ;(async () => { while (performance.now() - start < secs * 1000) { window.__td?.(frames[k++ % 6]); await new Promise((r) => setTimeout(r, 33)) } })()
  ;(async () => { while (performance.now() - start < secs * 1000) { window.__bl?.({ width: 960, height: 540, rgba }); await new Promise((r) => setTimeout(r, 100)) } })()
  ;(async () => { let n = 0; while (performance.now() - start < secs * 1000) { for (const name of ['look', 'turn', 'out_picture']) window.__thumb?.({ path: '/cw_probe/' + name, jpeg: frames[n % 6] }); n++; await new Promise((r) => setTimeout(r, 125)) } })()
  let t = 0
  while (performance.now() - start < secs * 1000) {
    t++
    window.__s?.({ v: 1, root: '/cw_probe/out_picture', ops: [
      op('out_picture', 'nullTOP', 'TOP', 440, 0, ['turn'], [], []),
      op('turn', 'transformTOP', 'TOP', 220, 0, ['look'], ['spin'], [{ name: 'rotate', label: 'Rotate', value: t * 1.7, mode: 'expression', expr: "op('spin')[0]" }]),
      op('look', 'noiseTOP', 'TOP', 0, 0, [], [], [{ name: 'period', label: 'Period', value: (t % 50) / 10, mode: 'constant' }]),
      op('spin', 'speedCHOP', 'CHOP', 0, 200, [], [], []),
    ] })
    await new Promise((r) => setTimeout(r, 100))
  }
}
await p.evaluate(pump, 3)
const h0 = await heap()
await p.evaluate(pump, SECS)
await p.waitForTimeout(1500)
const h1 = await heap()
console.log(JSON.stringify({ secs: SECS, before: h0, after: h1 }))
await b.close()
