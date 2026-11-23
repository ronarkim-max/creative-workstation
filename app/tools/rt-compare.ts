/**
 * RT-VIEW-01 RT4 품질 대조 — 조수정(Tidewell) 장 I~IV를 **같은 프레임·같은 장면 카메라**로
 *   (가) Cycles 참조(진짜 Blender — integrations/artworks/tidewell/blender/render_tidewell.py · 장마다 대표 Growth)
 *   (나) 실시간 그림(머리 없는 Chromium · 앱과 같은 blend-gl.ts · 사이드카 evaluate 답 = 앱이 받는 그대로)
 * 로 그리고 수치(rt-metrics.ts)와 나란히 그림(참조 | 실시간 | 휘도 차이)을 저장소 **밖**에 쓴다.
 *
 *   node tools/rt-compare.ts [--chapters 1,2,3,4] [--size 640x360] [--samples 24] [--out /home/claude/rt-compare/<tag>] [--tag 이름]
 *                           [--ref repo|render|<폴더>] [--blend <tidewell.blend>] [--keep-json] [--renderer <작업 가지>] [--sidecar <작업 가지>]
 * --renderer/--sidecar: 다른 작업 가지(예 RT2 /home/claude/wt/rt-render · RT1 /home/claude/wt/rt-data)의 렌더러·사이드카를 읽기만 해서 씀(합치기 전 미리 대조)
 * --tier high|mid|low: 실시간 단계(기본 high) · --frame N: 장 대표 프레임 대신 그 프레임(장의 Growth는 그대로) · --rt-only: Cycles 참조·수치 없이 실시간 그림만(RT-STRIPES-01 — PC 화면 재현용 큰 그림)
 * --mask-from <폴더>: 결정 가리개를 앞 대조 폴더의 그림으로 고정(장면 빛·세계를 바꾼 전후를 같은 화소에서)
 * --camera-frame N: 카메라만 그 프레임 것으로 고정(TIDE-SALT-01 — 장면 카메라가 움직이는 동안 같은 벽에서 소금꽃·젖은 선의 시간 변화를 봄)
 * --albedo: 같은 길로 바탕색(층 넣은 뒤 · RT_ALBEDO) 그림 · --normals: 실시간 셰이딩 법선 그림만(TIDE-ROCK-01 — RT_NORMALS 정의 · 결정·물·안개 뺌 · ch<N>_f<F>_<단계>_normals.png = n·0.5+0.5) — Cycles 법선(tools/rt-cycles-normals.py)과 견줌
 * --hv '이름:x0,y0,x1,y1;…'(0..1 비율): 실시간 그림의 그 사각형에서 가로/세로 2차 차분 비(세로 결 — 1보다 크면 세로 줄)·고주파·평균 휘도를 찍음
 * --ref repo  : 저장소 renders/*.png(장면 지문이 문서 값과 같을 때만 — 아니면 다시 렌더) · render: 늘 새로 · 폴더: 그 안 tidewell_chN_fXXXX.png
 * 참조는 /home/claude/rt-compare/ref/<장면 sha 8>_<크기>_<표본>/에 남겨 다시 씀(같은 장면·설정이면 렌더 안 함).
 * 건너뜀(실패 아님 — 출력에 SKIP 이유): bpy가 깔린 python(CW_BLENDER_SIDECAR 또는 python3.13)이 없음 → 전부 · Chromium 없음 → 실시간 쪽.
 * 정직: 실시간 그림은 근사. 이 도구는 "얼마나 다른가"를 잴 뿐 같다고 주장하지 않음. VM Chromium은 소프트웨어 GL이라 시간은 참고만.
 */
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { change, compare, compareMasked, decodePng, encodePng, hvRatio, maskOf, resize, sideBySide, stack, type Compare, type Img, type MaskedCompare } from './rt-metrics.ts'

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, '../..')
const TW = join(ROOT, 'integrations/artworks/tidewell')
/** render_tidewell.py CHAPTERS와 같은 표(대표 프레임 · Growth) — 바뀌면 둘 다 */
export const CHAPTERS: Record<number, [number, number]> = { 1: [480, 0.16], 2: [1760, 0.68], 3: [2760, 0.92], 4: [4600, 0.86], 5: [3200, 0.92] }
/** 저장소 renders/*.png를 만든 장면 지문(ARTWORK_TIDEWELL TIDE-REAL-01 · 640×360 · 24표본 문턱 0.03) */
export const REPO_RENDER_SHA = 'bccae43f6227fb358f2dd4a9400374026d669324cdcd5e9a033464d6188807d7'

export function args(argv: readonly string[]) {
  const opt = (n: string, d: string) => (argv.includes(n) ? argv[argv.indexOf(n) + 1]! : d)
  const [w, h] = opt('--size', '640x360').toLowerCase().split('x').map(Number) as [number, number]
  const tag = opt('--tag', new Date().toISOString().slice(0, 16).replace(/[:T]/g, ''))
  return { chapters: opt('--chapters', '1,2,3,4').split(',').map(Number), w, h, samples: Number(opt('--samples', '24')), tag,
    out: opt('--out', `/home/claude/rt-compare/${tag}`), ref: opt('--ref', 'repo'), blend: resolve(opt('--blend', join(TW, 'blender/tidewell.blend'))), keepJson: argv.includes('--keep-json'), maskFrom: argv.includes('--mask-from') ? resolve(opt('--mask-from', '')) : undefined, renderer: argv.includes('--renderer') ? resolve(opt('--renderer', '')) : undefined, sidecar: argv.includes('--sidecar') ? resolve(opt('--sidecar', '')) : undefined,
    tier: opt('--tier', 'high') as 'high' | 'mid' | 'low', frame: argv.includes('--frame') ? Number(opt('--frame', '0')) : undefined, rtOnly: argv.includes('--rt-only') || argv.includes('--normals') || argv.includes('--albedo'), normals: argv.includes('--normals'), albedo: argv.includes('--albedo'),
    cameraFrame: argv.includes('--camera-frame') ? Number(opt('--camera-frame', '0')) : undefined,
    hv: argv.includes('--hv') ? opt('--hv', '').split(';').filter(Boolean).map((x) => { const [n, r] = x.split(':'); return { name: n!, rect: r!.split(',').map(Number) as [number, number, number, number] } }) : [] }
}

export function findPython(): string | null {
  for (const py of [process.env.CW_BLENDER_SIDECAR, 'python3.13'].filter(Boolean) as string[]) {
    const r = spawnSync(py, ['-c', 'import bpy'], { stdio: 'ignore', timeout: 60_000 })
    if (r.status === 0) return py
  }
  return null
}
export function findChromium(): string | null {
  const p = process.env.CW_PW_CHROMIUM
  if (p && existsSync(p)) return p
  const d = '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'
  return existsSync(d) ? d : null
}

/** 사이드카(진짜 Blender · 앱이 쓰는 것) 한 개 — JSON 줄 주고받기 */
function sidecar(py: string, root = ROOT) {
  const car = spawn(py, [join(root, 'integrations/blender_sidecar.py'), '--stdio'], { stdio: ['pipe', 'pipe', 'ignore'] })
  const waiting = new Map<number, (r: Record<string, unknown>) => void>()
  createInterface({ input: car.stdout! }).on('line', (l) => { if (!l.startsWith('CWJ ')) return; const r = JSON.parse(l.slice(4)) as { id: number }; waiting.get(r.id)?.(r as Record<string, unknown>); waiting.delete(r.id) })
  let id = 0
  const ask = (body: Record<string, unknown>) => new Promise<Record<string, unknown>>((done) => { const n = ++id; waiting.set(n, done); car.stdin!.write(JSON.stringify({ ...body, id: n, gen: { work: 'rt-compare', seq: n } }) + '\n') })
  const close = async () => { car.stdin!.end(); await new Promise((r) => car.once('exit', r)) }
  return { ask, close }
}

/** Cycles 참조 그림들(장마다) — 캐시 → 저장소 → render_tidewell.py */
function references(py: string, a: ReturnType<typeof args>, sha: string): Map<number, string> {
  const out = new Map<number, string>(), name = (ch: number) => `tidewell_ch${ch}_f${String(CHAPTERS[ch]![0]).padStart(4, '0')}.png`
  const cache = join('/home/claude/rt-compare/ref', `${sha.slice(0, 8)}_${a.w}x${a.h}_${a.samples}`)
  mkdirSync(cache, { recursive: true })
  const need: number[] = []
  for (const ch of a.chapters) {
    const c = join(cache, name(ch))
    if (existsSync(c)) { out.set(ch, c); continue }
    const repo = join(TW, 'renders', name(ch))
    if (a.ref === 'repo' && sha === REPO_RENDER_SHA && existsSync(repo)) {
      const im = decodePng(readFileSync(repo))
      if (im.w === a.w && im.h === a.h) { out.set(ch, repo); continue }
      if (Math.abs(im.w / im.h - a.w / a.h) < 0.01 && a.w < im.w) { writeFileSync(c, encodePng(resize(im, a.w, a.h))); out.set(ch, c); continue } // 작게 볼 때(시험): 같은 렌더를 줄임
    }
    if (a.ref !== 'repo' && a.ref !== 'render' && existsSync(join(a.ref, name(ch)))) { out.set(ch, join(a.ref, name(ch))); continue }
    need.push(ch)
  }
  if (need.length) {
    console.log(`Cycles 참조 렌더: 장 ${need.join(',')} · ${a.w}×${a.h} · ${a.samples}표본 → ${cache}`)
    const r = spawnSync(py, [join(TW, 'blender/render_tidewell.py'), '--', a.blend, cache, '--size', `${a.w}x${a.h}`, '--samples', String(a.samples), '--threshold', '0.03', '--chapters', need.join(',')], { stdio: ['ignore', 'inherit', 'inherit'], timeout: 4 * 3600_000 })
    if (r.status !== 0) throw new Error('render_tidewell.py 실패 ' + r.status)
    for (const ch of need) out.set(ch, join(cache, name(ch)))
  }
  return out
}

/** 페이지 묶기 · renderer = 다른 작업 가지(예: RT2 /home/claude/wt/rt-render)의 app/src를 읽기만 해서 그 렌더러로 그림(미리 보기 — 합치기 전 대조) */
export async function bundlePage(renderer?: string): Promise<string> {
  const { build } = await import('rolldown') as { build(o: unknown): Promise<{ output: { code?: string }[] }> }
  const mine = resolve(HERE, '../src') + '/', other = renderer ? resolve(renderer, 'app/src') + '/' : null
  const alias = other ? [{ name: 'rt-renderer-root', resolveId(id: string, from?: string) {
    if (!from || !id.startsWith('.')) return null
    const abs = resolve(dirname(from), id)
    return abs.startsWith(mine) ? other + abs.slice(mine.length) : null
  } }] : []
  const r = await build({ input: join(HERE, 'rt-compare-page.ts'), write: false, platform: 'browser', output: { format: 'iife' }, logLevel: 'silent', plugins: alias })
  return r.output[0]!.code!
}

export interface ChapterResult { chapter: number; frame: number; growth: number; metrics?: Compare; /** RT-Q4: 결정(Crystal)만 덮는 가리개 안 수치 */ crystal?: MaskedCompare | null; rt?: { uploadMs: number; drawMs: number; triangles: number; sceneLights: boolean; stats?: unknown }; skip?: string
  /** TIDE-SALT-01 --hv 사각형마다 세로 결 수치 */ hv?: { name: string; ratio: number; hf: number; mean: number; n: number }[] }

export interface RunResult { out: string; results: ChapterResult[]; time: { pair: string; cycles: ReturnType<typeof change>; rt?: ReturnType<typeof change> }[]; skip?: string }
export async function run(argv: readonly string[]): Promise<RunResult> {
  const a = args(argv)
  const py = findPython()
  if (!py) { console.log('SKIP rt-compare: bpy가 깔린 python 없음(CW_BLENDER_SIDECAR · python3.13)'); return { out: a.out, results: [], time: [], skip: 'bpy' } }
  const sha = createHash('sha256').update(readFileSync(a.blend)).digest('hex')
  mkdirSync(a.out, { recursive: true })
  console.log(`rt-compare: 장면 ${sha.slice(0, 8)} · 장 ${a.chapters.join(',')} · ${a.w}×${a.h} → ${a.out}`)
  const refs = a.rtOnly ? new Map<number, string>() : references(py, a, sha)
  const frameOf = (ch: number) => a.frame ?? CHAPTERS[ch]![0]
  // 실시간 쪽: 사이드카 evaluate(앱과 같은 요청) → JSON → Chromium
  const work = join(process.env.TMPDIR ?? tmpdir(), `rt-compare-${process.pid}`); mkdirSync(work, { recursive: true })
  const blend = join(work, 'tidewell.blend'); copyFileSync(a.blend, blend) // 원본은 읽기만
  const car = sidecar(py, a.sidecar ?? ROOT), jsons = new Map<number, string>()
  try {
    const o = await car.ask({ type: 'open', path: blend }); if (!o.ok) throw new Error('open 실패 ' + JSON.stringify(o).slice(0, 300))
    let fixedCams: unknown = undefined
    if (a.cameraFrame !== undefined) { await car.ask({ type: 'frame', frame: a.cameraFrame }); const c = await car.ask({ type: 'evaluate', measures: [] }); if (!c.ok) throw new Error('카메라 프레임 evaluate 실패'); fixedCams = c.cameras }
    for (const ch of a.chapters) {
      const [, growth] = CHAPTERS[ch]!, frame = frameOf(ch)
      await car.ask({ type: 'frame', frame })
      const e = await car.ask({ type: 'edit', edits: [{ op: 'set-interface', ref: { object: 'Crystal', modifier: 'GeometryNodes' }, input: 'Growth', value: growth }] })
      if (!e.ok) throw new Error('Growth 넣기 실패 ' + JSON.stringify(e).slice(0, 300))
      const ev = await car.ask({ type: 'evaluate', measures: [] })
      if (!ev.ok) throw new Error('evaluate 실패 ' + JSON.stringify(ev).slice(0, 300))
      const f = join(a.keepJson ? a.out : work, `ch${ch}_evaluate.json`); writeFileSync(f, JSON.stringify({ ...ev, frame, ...(fixedCams !== undefined ? { cameras: fixedCams } : {}) })); jsons.set(ch, f)
      console.log(`  장 ${ch}: 프레임 ${frame} · Growth ${growth} · 물체 ${(ev.meshes as unknown[]).length} · 재질 칸 ${Array.isArray(ev.materials) ? 'materials ' + (ev.materials as unknown[]).length : '없음(RT1 전)'} · 빛 ${Array.isArray(ev.lights) ? (ev.lights as unknown[]).length : '없음'} · ${ev.ms} ms`)
    }
  } finally { await car.close() }
  const chromium = findChromium(), results: ChapterResult[] = [], rows: Img[] = [], rtImgs = new Map<number, Img>(), refImgs = new Map<number, Img>()
  if (!chromium) console.log('SKIP 실시간 쪽: Chromium 없음(CW_PW_CHROMIUM)')
  else {
    const { chromium: pw } = await import('@playwright/test')
    const browser = await pw.launch({ executablePath: chromium, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
    try {
      const page = await browser.newPage(), code = await bundlePage(a.renderer)
      await page.route('http://rt.local/**', async (route) => {
        const u = new URL(route.request().url())
        if (u.pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body style="margin:0;background:#000"></body></html>' })
        const ch = Number(u.pathname.match(/ch(\d+)/)?.[1]); return route.fulfill({ contentType: 'application/json', body: readFileSync(jsons.get(ch)!) })
      })
      page.on('console', (m) => { if (m.type() === 'error') console.log('  [page]', m.text()) })
      await page.goto('http://rt.local/'); await page.addScriptTag({ content: code })
      for (const ch of a.chapters) {
        const [, growth] = CHAPTERS[ch]!, frame = frameOf(ch)
        const r = await page.evaluate(([u, w, h, t, tier, nm]) => (globalThis as unknown as { rtRender(u: string, w: number, h: number, x: unknown): Promise<Record<string, unknown>> }).rtRender(u, w, h, { time: t, tier, ...(nm ? { [nm]: true, hide: ['Crystal', 'Brine', 'Mist'] } : {}) }), [`http://rt.local/ch${ch}`, a.w, a.h, frame / 24, a.tier, a.normals ? 'normals' : a.albedo ? 'albedo' : ''] as const)
        if (r.error) { results.push({ chapter: ch, frame, growth, skip: String(r.error) }); continue }
        const hvOf = (im: Img) => a.hv.map((q) => ({ name: q.name, ...hvRatio(im, q.rect) }))
        if (a.rtOnly) { const buf = Buffer.from(String(r.png).split(',')[1]!, 'base64'); writeFileSync(join(a.out, `ch${ch}_f${frame}_${a.tier}_${a.normals ? 'normals' : a.albedo ? 'albedo' : 'rt'}.png`), buf); results.push({ chapter: ch, frame, growth, ...(a.hv.length ? { hv: hvOf(decodePng(buf)) } : {}) }); continue }
        const rt = decodePng(Buffer.from(String(r.png).split(',')[1]!, 'base64')), ref = decodePng(readFileSync(refs.get(ch)!))
        rtImgs.set(ch, rt); refImgs.set(ch, ref)
        writeFileSync(join(a.out, `ch${ch}_rt.png`), encodePng(rt)); copyFileSync(refs.get(ch)!, join(a.out, `ch${ch}_cycles.png`))
        const side = sideBySide(ref, rt); rows.push(side); writeFileSync(join(a.out, `ch${ch}_side.png`), encodePng(side))
        const metrics = compare(ref, rt)
        // RT-Q4: 결정만 그린 그림(다른 물체 숨김 · 같은 카메라·빛) = 가리개 → 결정 안에서만 휘도·퍼짐(면마다 밝기 차)·밝은 몫·ΔE
        const objs = (r.objects as string[] | undefined) ?? [], others = objs.filter((o) => o !== 'Crystal')
        let crystal: MaskedCompare | null = null
        // TIDE-SKILLS2-01 --mask-from <앞 대조 폴더>: 결정 가리개를 그 폴더의 chN_crystal_only.png로 고정(세계 색·안개를 바꾸면 AgX가 검정 둘레를 들어 올려 가리개가 달라짐 — 같은 화소에서 전후를 잼)
        const fixed = a.maskFrom ? join(a.maskFrom, `ch${ch}_crystal_only.png`) : null
        if (fixed && existsSync(fixed)) { const mk = decodePng(readFileSync(fixed)); copyFileSync(fixed, join(a.out, `ch${ch}_crystal_only.png`)); crystal = compareMasked(ref, rt, maskOf(resize(mk, ref.w, ref.h), 24)) }
        else if (objs.includes('Crystal')) {
          const mr = await page.evaluate(([u, w, h, t, hide, tier]) => (globalThis as unknown as { rtRender(u: string, w: number, h: number, x: unknown): Promise<Record<string, unknown>> }).rtRender(u, w, h, { time: t, hide, tier }), [`http://rt.local/ch${ch}`, a.w, a.h, frame / 24, others, a.tier] as const)
          if (!mr.error) { const mk = decodePng(Buffer.from(String(mr.png).split(',')[1]!, 'base64')); writeFileSync(join(a.out, `ch${ch}_crystal_only.png`), encodePng(mk)); crystal = compareMasked(ref, rt, maskOf(resize(mk, ref.w, ref.h), 24)) }
        }
        results.push({ chapter: ch, frame, growth, metrics, crystal, ...(a.hv.length ? { hv: hvOf(rt) } : {}), rt: { uploadMs: Number(r.uploadMs), drawMs: Number(r.drawMs), triangles: Number(r.triangles), sceneLights: !!r.sceneLights, stats: r.stats ?? null } })
      }
    } finally { await browser.close() }
  }
  if (rows.length) writeFileSync(join(a.out, 'all_side.png'), encodePng(stack(rows)))
  // ART-TIME-01: 장 사이(이웃 장)가 두 길 모두에서 실제로 다른가
  const time: RunResult['time'] = []
  for (let i = 1; i < a.chapters.length; i++) {
    if (a.rtOnly) break
    const p = a.chapters[i - 1]!, q = a.chapters[i]!, A = refImgs.get(p) ?? decodePng(readFileSync(refs.get(p)!)), B = refImgs.get(q) ?? decodePng(readFileSync(refs.get(q)!))
    time.push({ pair: `${p}→${q}`, cycles: change(A, B), ...(rtImgs.has(p) && rtImgs.has(q) ? { rt: change(rtImgs.get(p)!, rtImgs.get(q)!) } : {}) })
  }
  writeFileSync(join(a.out, 'metrics.json'), JSON.stringify({ scene: sha, size: [a.w, a.h], samples: a.samples, results, time }, null, 1))
  const f = (v: number | undefined, d = 3) => (v === undefined ? '-' : Number.isFinite(v) ? v.toFixed(d) : '∞')
  console.log('\n장 | 휘도 참조/실시간 (비) | SSIM | ΔE 평균 | 짜임 비 | 채도 비 | 가장 다른 칸(ΔE) | 그리기 ms(소프트웨어 GL)')
  for (const r of results) {
    if (!r.metrics) { console.log(`${r.chapter} | SKIP ${r.skip}`); continue }
    const m = r.metrics, worst = [...m.regions].sort((x, y) => y.dE - x.dE).slice(0, 2).map((x) => `${x.name} ${x.dE.toFixed(1)}`).join(', ')
    console.log(`${r.chapter} | ${f(m.ref.meanLuma)}/${f(m.rt.meanLuma)} (${f(m.lumaRatio, 2)}) | ${f(m.ssim)} | ${f(m.dE, 1)} | ${f(m.detailRatio, 2)} | ${f(m.chromaRatio, 2)} | ${worst} | ${f(r.rt?.drawMs, 0)}`)
  }
  console.log('\n결정만(가리개 안) 장 | 화소 | 휘도 참조/실시간 (비) | 퍼짐 참조/실시간 (비 — 0이면 평평한 판) | 밝은 몫 참조/실시간 | 짜임 비 | ΔE')
  for (const r of results) { const c = r.crystal; if (c) console.log(`${r.chapter} | ${c.pixels} | ${f(c.ref.meanLuma)}/${f(c.rt.meanLuma)} (${f(c.lumaRatio, 2)}) | ${f(c.ref.std)}/${f(c.rt.std)} (${f(c.stdRatio, 2)}) | ${f(c.ref.bright)}/${f(c.rt.bright)} | ${f(c.detailRatio, 2)} | ${f(c.dE, 1)}`) }
  for (const r of results) for (const q of r.hv ?? []) console.log(`세로 결 장 ${r.chapter} 프레임 ${r.frame} ${q.name}: 가로/세로 ${f(q.ratio)} · 고주파 ${f(q.hf, 4)} · 평균 ${f(q.mean)}`)
  for (const t of time) console.log(`시간 ${t.pair}: Cycles 1−SSIM ${f(t.cycles.dissim)} ΔE ${f(t.cycles.dE, 1)} · 실시간 ${t.rt ? `1−SSIM ${f(t.rt.dissim)} ΔE ${f(t.rt.dE, 1)}` : '-'}`)
  rmSync(work, { recursive: true, force: true })
  console.log(`\n→ ${a.out}`)
  return { out: a.out, results, time, ...(chromium ? {} : { skip: 'chromium' }) }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(process.argv.slice(2)).catch((e) => { console.error(e); process.exit(1) })
