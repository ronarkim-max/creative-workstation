/**
 * TIDE-LIGHT-01: 빛마다 기여를 Cycles와 실시간에서 하나씩 켜서 잰다(장면 선형 휘도 — 보기 변환·노출 전).
 *   Cycles = tools/rt-cycles-lights.py(빛 하나만 남긴 메모리 안 사본 · .blend 저장 안 함) JSON
 *   실시간 = 같은 evaluate 답(rt-compare --rt-only --keep-json)에서 그 빛만 남기고 RT_LINEAR로 그림(앱과 같은 셰이더)
 *   가리개 = 실시간 법선 그림(Cavern만 · Crystal만 · Brine만): 벽 = 동굴 ∧ ¬결정 ∧ ¬물 ∧ |n.z| < 0.6 · 둔덕 = 동굴 ∧ n.z ≥ 0.6
 *
 *   node tools/rt-light-split.ts --json <evaluate 폴더> --cyc <cyc_ch{N}.json 폴더> --chapters 1,4 [--out 폴더] [--renderer 가지]
 *   … --defines RT_NO_BOUNCE: 실시간 셰이더 정의(튐 끔 — Cycles TW_NO_BOUNCE=1과 견줌)
 *   … --no-fog: 실시간도 안개 없이(Cycles TW_NO_FOG=1과 견줌) · --no-shadow 빛,…: 그 빛 그림자 끔(Cycles TW_NO_SHADOW) · --hide Brine,…: 실시간에서 그 물체 숨김(Cycles TW_HIDE와 견줌 — 가리개는 숨기기 전 장면으로)
 *   … --tone <rt-compare 폴더>: 그 폴더 chN_cycles.png·chN_rt.png(보기 변환 뒤 화면)의 벽·둔덕 평균 휘도(rt-metrics와 같은 0.299/0.587/0.114 · 가리개는 가까운 화소로 늘림)
 *   TIDE-WATER-01: 칸마다 아래 ⅓(bot) · 위 ⅓(top) · 물(water = Brine 법선 그림에 그려진 화소) · 아래 ⅓ 물 밖(botDry) 평균도 냄(regions)
 * 정직: 화면 화소 크기(160×90 등)가 작아 평균만 봄. Cycles는 간접광(튐 4)·안개 산란 포함 — 실시간은 감싼 빛 BOUNCE 근사.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { bundlePage, CHAPTERS, findChromium } from './rt-compare.ts'
import { decodePng, encodePng, type Img } from './rt-metrics.ts'

const lin = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
const LUT = Float32Array.from({ length: 256 }, (_, i) => lin(i))
const Y = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b
const enc = (x: number) => Math.round(255 * Math.max(0, Math.min(1, x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055)))

/** 가리개 안 평균 선형 휘도 */
export function maskedMean(L: Float32Array, mask: Uint8Array): number { let s = 0, n = 0; for (let i = 0; i < mask.length; i++) if (mask[i]) { s += L[i]!; n++ } return n ? s / n : 0 }
export function lumaOfPng(im: Img): Float32Array { const o = new Float32Array(im.w * im.h); for (let i = 0; i < o.length; i++) o[i] = Y(LUT[im.rgb[i * 3]!]!, LUT[im.rgb[i * 3 + 1]!]!, LUT[im.rgb[i * 3 + 2]!]!); return o }
export function lumaOfFloat(b64: string, w: number, h: number): { L: Float32Array; img: Img } {
  const f = new Float32Array(Buffer.from(b64, 'base64').buffer.slice(0)), L = new Float32Array(w * h), rgb = new Uint8Array(w * h * 3)
  for (let i = 0; i < w * h; i++) { const r = f[i * 3]!, g = f[i * 3 + 1]!, b = f[i * 3 + 2]!; L[i] = Y(r, g, b); rgb[i * 3] = enc(r); rgb[i * 3 + 1] = enc(g); rgb[i * 3 + 2] = enc(b) }
  return { L, img: { w, h, rgb } }
}

export async function run(argv: readonly string[]) {
  const opt = (n: string, d: string) => (argv.includes(n) ? argv[argv.indexOf(n) + 1]! : d)
  const jsonDir = resolve(opt('--json', '')), cycDir = resolve(opt('--cyc', '')), out = resolve(opt('--out', join(cycDir, 'split'))), chapters = opt('--chapters', '1,4').split(',').map(Number)
  const renderer = argv.includes('--renderer') ? resolve(opt('--renderer', '')) : undefined, tag = opt('--tag', ''), tone = argv.includes('--tone') ? resolve(opt('--tone', '')) : undefined, only = argv.includes('--configs') ? opt('--configs', '').split(',') : null, grow = Number(opt('--grow', '4')), noFog = argv.includes('--no-fog'), noSh = argv.includes('--no-shadow') ? opt('--no-shadow', '').split(',') : [] as string[], hideX = argv.includes('--hide') ? opt('--hide', '').split(',') : [] as string[], defines = argv.includes('--defines') ? opt('--defines', '').split(',') : [] as string[]
  const chromium = findChromium(); if (!chromium) { console.log('SKIP: Chromium 없음'); return null }
  mkdirSync(out, { recursive: true })
  const { chromium: pw } = await import('@playwright/test')
  const browser = await pw.launch({ executablePath: chromium, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
  type Row = { cycles: number; rt: number; ratio: number; cyclesMound: number; rtMound: number; regions?: Record<string, [number, number]> }
  const table: Record<string, Record<string, Row>> = {}
  try {
    const page = await browser.newPage(), code = await bundlePage(renderer)
    await page.route('http://rt.local/**', async (route) => {
      const u = new URL(route.request().url())
      if (u.pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body style="margin:0;background:#000"></body></html>' })
      const ch = Number(u.pathname.match(/ch(\d+)/)?.[1]); return route.fulfill({ contentType: 'application/json', body: readFileSync(join(jsonDir, `ch${ch}_evaluate.json`)) })
    })
    page.on('console', (m) => { if (m.type() === 'error') console.log('  [page]', m.text()) })
    await page.goto('http://rt.local/'); await page.addScriptTag({ content: code })
    const draw = async (ch: number, w: number, h: number, extra: Record<string, unknown>) => {
      const r = await page.evaluate(([u, w, h, x]) => (globalThis as unknown as { rtRender(u: string, w: number, h: number, x: unknown): Promise<Record<string, unknown>> }).rtRender(u, w, h, x), [`http://rt.local/ch${ch}`, w, h, extra] as const)
      if (r.error) throw new Error(String(r.error))
      return decodePng(Buffer.from(String(r.png).split(',')[1]!, 'base64'))
    }
    for (const ch of chapters) {
      const cf = join(cycDir, `cyc_ch${ch}.json`); if (!existsSync(cf)) { console.log(`SKIP 장 ${ch}: ${cf} 없음`); continue }
      const cyc = JSON.parse(readFileSync(cf, 'utf8')) as { w: number; h: number; frame: number; configs: Record<string, { rgb: string }> }
      const { w, h, frame } = cyc, t = frame / 24, ev = JSON.parse(readFileSync(join(jsonDir, `ch${ch}_evaluate.json`), 'utf8')) as { meshes: { object: string }[] }
      const objs = ev.meshes.map((m) => m.object), but = (o: string) => objs.filter((x) => x !== o)
      const cav = await draw(ch, w, h, { time: t, normals: true, hide: but('Cavern') }), cry = await draw(ch, w, h, { time: t, normals: true, hide: but('Crystal') }), bri = await draw(ch, w, h, { time: t, normals: true, hide: but('Brine') })
      const wall = new Uint8Array(w * h), mound = new Uint8Array(w * h), any = (im: Img, i: number) => Math.max(im.rgb[i * 3]!, im.rgb[i * 3 + 1]!, im.rgb[i * 3 + 2]!) > 6
      // 결정: 법선 그림에는 투과 물체가 안 그려짐 → rt-compare 결정만 그림(chN_crystal_only.png)을 줄여 쓰고 DOF 흐림(Cycles f/2.8)만큼 넓힘(--grow 화소)
      const crystal = new Uint8Array(w * h), cf0 = tone ? join(tone, `ch${ch}_crystal_only.png`) : ''
      if (cf0 && existsSync(cf0)) { const im = decodePng(readFileSync(cf0)); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const j = Math.floor(y * im.h / h) * im.w + Math.floor(x * im.w / w); if (Math.max(im.rgb[j * 3]!, im.rgb[j * 3 + 1]!, im.rgb[j * 3 + 2]!) > 24) crystal[y * w + x] = 1 } }
      for (let i = 0; i < w * h; i++) if (any(cry, i)) crystal[i] = 1
      const near = new Uint8Array(w * h)
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (!crystal[y * w + x]) continue; for (let dy = -grow; dy <= grow; dy++) for (let dx = -grow; dx <= grow; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h) near[Y * w + X] = 1 } }
      for (let i = 0; i < w * h; i++) {
        if (!any(cav, i) || near[i] || any(bri, i)) continue
        const nz = cav.rgb[i * 3 + 2]! / 255 * 2 - 1
        if (Math.abs(nz) < 0.6) wall[i] = 1; else if (nz >= 0.6) mound[i] = 1
      }
      const mk: Img = { w, h, rgb: new Uint8Array(w * h * 3) }; for (let i = 0; i < w * h; i++) { mk.rgb[i * 3] = wall[i]! * 255; mk.rgb[i * 3 + 1] = mound[i]! * 255; mk.rgb[i * 3 + 2] = any(bri, i) ? 255 : 0 }
      const reg: Record<string, Uint8Array> = { bot: new Uint8Array(w * h), top: new Uint8Array(w * h), water: new Uint8Array(w * h), botDry: new Uint8Array(w * h) }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, wet = any(bri, i); if (y >= Math.floor(2 * h / 3)) { reg.bot![i] = 1; if (!wet) reg.botDry![i] = 1 } if (y < Math.floor(h / 3)) reg.top![i] = 1; if (wet) reg.water![i] = 1 }
      writeFileSync(join(out, `ch${ch}_mask.png`), encodePng(mk))
      const lights = (JSON.parse(readFileSync(join(jsonDir, `ch${ch}_evaluate.json`), 'utf8')) as { lights?: { name: string }[] }).lights?.map((l) => l.name) ?? []
      table[ch] = {}
      for (const cfg of Object.keys(cyc.configs).filter((k) => !only || only.includes(k))) {
        const extra = cfg === 'all' ? {} : cfg === 'world' ? { lights: [] } : cfg === 'none' ? { lights: [], noWorld: true } : lights.includes(cfg) ? { lights: [cfg], noWorld: true } : null
        if (!extra) continue
        const rtIm = await draw(ch, w, h, { time: t, linear: true, ...(noFog ? { noFog: true } : {}), ...(hideX.length ? { hide: hideX } : {}), ...(noSh.length ? { noShadow: noSh } : {}), ...(defines.length ? { defines } : {}), ...extra }), rtL = lumaOfPng(rtIm)
        const c = lumaOfFloat(cyc.configs[cfg]!.rgb, w, h)
        writeFileSync(join(out, `ch${ch}_${cfg}${tag}_rt.png`), encodePng(rtIm)); writeFileSync(join(out, `ch${ch}_${cfg}_cycles.png`), encodePng(c.img))
        const a = maskedMean(c.L, wall), b = maskedMean(rtL, wall)
        table[ch]![cfg] = { cycles: a, rt: b, ratio: a > 0 ? b / a : 0, cyclesMound: maskedMean(c.L, mound), rtMound: maskedMean(rtL, mound), regions: Object.fromEntries(Object.entries(reg).map(([k, m]) => [k, [maskedMean(c.L, m), maskedMean(rtL, m)]])) }
      }
      if (tone) {
        const disp = (im: Img) => { const o = new Float32Array(im.w * im.h); for (let i = 0; i < o.length; i++) o[i] = (0.299 * im.rgb[i * 3]! + 0.587 * im.rgb[i * 3 + 1]! + 0.114 * im.rgb[i * 3 + 2]!) / 255; return o }
        const cy = decodePng(readFileSync(join(tone, `ch${ch}_cycles.png`))), rt = decodePng(readFileSync(join(tone, `ch${ch}_rt.png`)))
        const up = (m: Uint8Array) => { const o = new Uint8Array(cy.w * cy.h); for (let y = 0; y < cy.h; y++) for (let x = 0; x < cy.w; x++) o[y * cy.w + x] = m[Math.floor(y * h / cy.h) * w + Math.floor(x * w / cy.w)]!; return o }
        const W = up(wall), M = up(mound), a = maskedMean(disp(cy), W), b = maskedMean(disp(rt), W)
        table[ch]!['tone(화면)'] = { cycles: a, rt: b, ratio: a > 0 ? b / a : 0, cyclesMound: maskedMean(disp(cy), M), rtMound: maskedMean(disp(rt), M) }
      }
    }
  } finally { await browser.close() }
  writeFileSync(join(out, `split${tag}.json`), JSON.stringify(table, null, 1))
  const f = (v: number) => v.toFixed(5)
  for (const [ch, rows] of Object.entries(table)) {
    console.log(`\n장 ${ch} (프레임 ${CHAPTERS[Number(ch)]?.[0]}) 벽 선형 휘도 | Cycles | 실시간 | 비(실시간/Cycles) | 둔덕 Cycles | 둔덕 실시간`)
    for (const [k, r] of Object.entries(rows)) console.log(`${k.padEnd(12)} | ${f(r.cycles)} | ${f(r.rt)} | ${r.ratio.toFixed(2)} | ${f(r.cyclesMound)} | ${f(r.rtMound)}${r.regions ? ' || ' + Object.entries(r.regions).map(([n, v]) => `${n} ${f(v[0])}|${f(v[1])}`).join(' · ') : ''}`)
  }
  return table
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(process.argv.slice(2)).catch((e) => { console.error(e); process.exit(1) })
