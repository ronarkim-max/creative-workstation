/**
 * EXPR-GLSL-01 손으로 돌리는 GPU 확인(전체 검사에 들어가지 않음): 앱이 식에서 만든 GLSL을 진짜 Chrome의 WebGL2에서 컴파일·그려 256픽셀 띠를 32비트 실수로 읽고,
 * 해석기(expr.ts)와 픽셀마다 견준다. 쓰기: `CW_PW_CHROMIUM=<chrome> xvfb-run -a node tools/expr-glsl-gpu-check.ts`(app 폴더에서). 끝에 한 줄 요약 · 어긋나면 exit 1.
 * 왜 화면 시험 묶음이 아닌가: 같은 내용을 Playwright 시험(앱 화면을 연 채)으로 돌리면 이 클라우드에서 멈추고 기계가 다시 켜졌다(두 번 · 원인 미확인) — 빈 쪽에서 따로 도는 이 도구는 안정적.
 * 허용 오차: 절대 2e-3 + 상대 2e-3(GPU는 32비트). 계단(floor·비교·%) 바로 위 픽셀은 견주지 않고 수만 센다. 정의 밖 계산(음수의 log·sqrt · 0으로 나누기)은 "숫자가 나온다"만 본다.
 */
import { chromium } from '@playwright/test'
import { STATE_LIMIT, evalExpr, parseExpr } from '../src/model/expr.ts'
import { emitExprGlsl } from '../src/model/expr-glsl.ts'

const N = 256, TS = [0, 0.37, 2.5, 11.25]
const FIXED = [
  'x', 'x * 2 - 1', 'sin(2 * pi * x * 3 + t)', 'cos(x * 10) * sin(t * 3 + x)', 'tan(x) * 0.1', 'abs(x - 0.5) * 2', 'sqrt(x) + exp(-x * 4) + log(x + 1)', 'tanh((x - 0.5) * 6)',
  'x > 0.5 ? 1 : 0', 'x < 0.25 || x > 0.75 ? sin(t) : cos(t)', '(x >= 0.3 && x <= 0.6) * 0.8', '!(x > 0.5) + (x != 0.5) + (x == 2)', 'floor(x * 8) / 8', 'ceil(x * 5) + round(x * 7)', 'sign(x - 0.5) * step(0.2, x)',
  '(x * 13) % 1', '(x * 7 + t) % 0.5', '(x - 0.5) % 0.2', 'x ^ 2 + 2 ^ (x * 3)', 'pow(x - 0.5, 3) + pow(x - 0.5, 2) + pow(0 - 2, 3)', 'min(x, 1 - x) + max(x, 0.3)', 'clamp(x * 3 - 1, 0, 1)', 'mix(0 - 1, 1, x)', 'atan2(x - 0.5, 0.25 + t * 0.01)',
  '1 / (x - 2)', 'x / 0', 'log(x - 1)', 'sqrt(x - 0.5) + 1', '1e9 * (x + 1)', 'dt * 100 + x', 'sin(x * 40 + t) * sin(x * 3) * 0.5 + 0.5',
  Array.from({ length: 16 }, (_, k) => `sin(2 * pi * ${k + 1} * x + t * ${k % 3}) / ${k + 1}`).join(' + '),
]
// 정의 밖(음수의 log·sqrt · 0으로 나누기)은 GPU마다 다를 수 있어 값은 견주지 않고 "숫자가 나온다"만 본다
const LOOSE = new Set(['x / 0', 'log(x - 1)', 'sqrt(x - 0.5) + 1'])
const guard = (v: number) => (!Number.isFinite(v) ? 0 : Math.max(-STATE_LIMIT, Math.min(STATE_LIMIT, v)))
function rnd(seed: number) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 } }
function randomExpr(r: () => number, depth = 0): string {
  const leaf = () => ['x', 't', 'pi', (r() * 4 - 2).toFixed(3), String(Math.floor(r() * 5))][Math.floor(r() * 5)]!
  if (depth > 3 || r() < 0.25) return leaf()
  const a = () => randomExpr(r, depth + 1), k = Math.floor(r() * 12)
  return k === 0 ? `sin(${a()})` : k === 1 ? `cos(${a()})` : k === 2 ? `abs(${a()})` : k === 3 ? `(${a()} + ${a()})` : k === 4 ? `(${a()} - ${a()})` : k === 5 ? `(${a()} * ${a()})` : k === 6 ? `min(${a()}, ${a()})` : k === 7 ? `max(${a()}, ${a()})`
    : k === 8 ? `(${a()} > ${a()} ? ${a()} : ${a()})` : k === 9 ? `tanh(${a()})` : k === 10 ? `clamp(${a()}, 0 - 1, 1)` : `mix(${a()}, ${a()}, ${a()})`
}


const PAGE = String.raw`(body, N, TS) => {
  const c = document.createElement('canvas'); c.width = N; c.height = 1
  const gl = c.getContext('webgl2'); if (!gl) return { error: 'webgl2 없음' }
  if (!gl.getExtension('EXT_color_buffer_float')) return { error: 'EXT_color_buffer_float 없음' }
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, N, 1, 0, gl.RGBA, gl.FLOAT, null)
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : { log: gl.getShaderInfoLog(s) } }
  const vs = sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){ vec2 p = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0); gl_Position = vec4(p, 0.0, 1.0); }')
  const t0 = performance.now()
  const fs = sh(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float;\nuniform float uT; uniform float uDt; out vec4 o;\n' + body + '\nvoid main(){ float x = gl_FragCoord.x / ' + N + '.0; o = vec4(cwExpr(x, uT, uDt, 0.0, 0.0), 0.0, 0.0, 1.0); }')
  if (fs.log !== undefined) return { error: fs.log }
  const pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr)
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return { error: gl.getProgramInfoLog(pr) }
  gl.useProgram(pr); gl.viewport(0, 0, N, 1); const rows = []
  for (const t of TS) { gl.uniform1f(gl.getUniformLocation(pr, 'uT'), t); gl.uniform1f(gl.getUniformLocation(pr, 'uDt'), 1 / 60); gl.drawArrays(gl.TRIANGLES, 0, 3); const px = new Float32Array(N * 4); gl.readPixels(0, 0, N, 1, gl.RGBA, gl.FLOAT, px); rows.push(Array.from({ length: N }, (_, i) => px[i * 4])) }
  const e = gl.getExtension('WEBGL_debug_renderer_info')
  return { rows, ms: performance.now() - t0, renderer: e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : String(gl.getParameter(gl.RENDERER)) }
}`
const r = rnd(20261113), sources = [...FIXED, ...Array.from({ length: 60 }, () => randomExpr(r))]
const browser = await chromium.launch({ executablePath: process.env.CW_PW_CHROMIUM || undefined })
let compared = 0, skipped = 0, worst = 0, worstAt = '', slowest = 0, renderer = '', failed = 0
try {
  for (const src of sources) {
    const p = parseExpr(src); if (!p.ok) throw new Error(`${src}: ${p.error}`)
    const g = emitExprGlsl(p); if (!g.ok) throw new Error(`${src}: ${g.why}`)
    const page = await browser.newPage(); await page.goto('about:blank')
    const res = await Promise.race([page.evaluate(`(${PAGE})(${JSON.stringify(g.body)}, ${N}, ${JSON.stringify(TS)})`), new Promise((done) => setTimeout(() => done({ error: '10초 안에 안 끝남' }), 10_000))]) as { error?: string; rows?: number[][]; ms?: number; renderer?: string }
    await page.close().catch(() => {})
    if (res.error || !res.rows) { failed++; console.log(`실패: ${src} — ${res.error}`); continue }
    renderer = res.renderer ?? renderer; slowest = Math.max(slowest, res.ms ?? 0)
    TS.forEach((t, ti) => {
      for (let i = 0; i < N; i++) {
        const x = (i + 0.5) / N, gpu = res.rows![ti]![i]!
        if (!Number.isFinite(gpu) || Math.abs(gpu) > STATE_LIMIT * 1.0001) { failed++; console.log(`숫자가 아님/상한 밖: ${src} @x=${x} t=${t}: ${gpu}`); return }
        if (LOOSE.has(src)) continue
        const at = (xx: number, tt: number) => guard(evalExpr(p.ast, xx, tt, 0, 0, 1 / 60)), want = at(x, t), tol = 2e-3 + 2e-3 * Math.abs(want)
        const fx = Math.fround(x), ft = Math.fround(t), near = [at(fx, ft), at(fx * (1 + 3e-7), ft), at(fx * (1 - 3e-7), ft), at(fx, ft * (1 + 3e-7)), at(fx, ft * (1 - 3e-7))]
        if (near.some((v) => Math.abs(v - want) > tol)) { skipped++; continue }
        compared++
        const err = Math.abs(gpu - want) / (1 + Math.abs(want)); if (err > worst) { worst = err; worstAt = `${src} @x=${x} t=${t}: gpu ${gpu} · 해석기 ${want}` }
        if (Math.abs(gpu - want) > tol) { failed++; if (failed < 12) console.log(`어긋남: ${src} @x=${x} t=${t}: gpu ${gpu} · 해석기 ${want}`) }
      }
    })
  }
} finally { await browser.close().catch(() => {}) }
console.log(`EXPR-GLSL ${renderer} · 식 ${sources.length}개 · 견준 픽셀 ${compared} · 경계라 건너뜀 ${skipped} · 어긋남·실패 ${failed} · 가장 큰 차이 ${worst.toExponential(2)} (${worstAt}) · 한 식 컴파일+그리기 최대 ${slowest.toFixed(0)}ms`)
process.exit(failed ? 1 : 0)
