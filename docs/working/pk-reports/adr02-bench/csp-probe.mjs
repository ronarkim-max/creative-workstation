import { createRequire } from 'node:module'
const require = createRequire('/home/claude/r0/app/')
const { _electron } = require('@playwright/test')
const app = await _electron.launch({ executablePath: '/home/claude/elinux/run/electron', args: [process.argv[2], '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], env: { ...process.env, HOME: '/tmp/claudehome-csp' } })
const page = await app.firstWindow()
await page.waitForLoadState('domcontentloaded')
const out = await page.evaluate(() => new Promise((done) => setTimeout(() => {
  // CDP가 부른 호출 안에서는 eval 검사가 풀린다 — 화면 자신의 타이머 안에서 다시 잰다
  const r = {}
  try { new Function('return 1')(); r.newFunction = 'allowed' } catch (e) { r.newFunction = `blocked: ${e.name}` }
  try { (0, eval)('1'); r.eval = 'allowed' } catch (e) { r.eval = `blocked: ${e.name}` }
  const bytes = new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0])
  try { new WebAssembly.Module(bytes); r.wasm = 'allowed' } catch (e) { r.wasm = `blocked: ${e.name}: ${String(e.message).slice(0, 90)}` }
  try { const f = ((a) => (x) => Math.sin(a * x))(2); r.closure = `allowed (${f(1).toFixed(3)})` } catch (e) { r.closure = `blocked: ${e.name}` }
  try { new Worker(URL.createObjectURL(new Blob(['postMessage(1)'], { type: 'text/javascript' }))); r.blobWorker = 'constructed' } catch (e) { r.blobWorker = `blocked: ${e.name}` }
  r.csp = document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content') ?? '(meta 없음)'
  done(r)
}, 50)))
console.log(JSON.stringify(out, null, 1))
await app.close()
