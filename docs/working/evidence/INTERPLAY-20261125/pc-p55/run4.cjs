// INTERPLAY-01 PC P55 최종 확인(진짜 PC 배포본 · 진짜 TD · 앱 안 Blender 사이드카 · 앱 안 Pd).
// 앱을 --inspect/--remote-debugging-port로 켜고(배포본 main.cjs가 허락하는 길) Playwright(connectOverCDP)로 화면을 누르고 값을 읽는다.
// 이 글은 시험 도구다(작품·앱을 고치지 않음). TD 쪽은 시험 도구 /interplay/inbox(ip_inbox.py)로 기록·잠깐 멈춤만.
const { chromium } = require('playwright-core')
const { spawn } = require('node:child_process')
const { createHash } = require('node:crypto')
const { createSocket } = require('node:dgram')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.join(process.env.USERPROFILE, 'Documents', 'Creative-Workstation')
const PROJ = path.join(ROOT, 'projects', 'interplay-20261125')
const WORK = path.join(PROJ, 'interplay-loop.cw.json'), BLEND = path.join(PROJ, 'interplay.blend')
const EXE = path.join(process.env.LOCALAPPDATA, 'Programs', 'Renat Table', 'Renat Table.exe')
const INBOX = path.join(ROOT, 'ip_inbox.py')
const STAMP = new Date().toISOString().replace(/[-:T]/g, '').slice(4, 12)
const OUT = path.join(ROOT, 'ipf', 'out-' + STAMP); fs.mkdirSync(OUT, { recursive: true })
const RPORT = 9333, IPORT = 9339
const N = { stamp: STAMP, exe: EXE }
const sha = (b) => createHash('sha256').update(b).digest('hex')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const log = (...a) => { const s = new Date().toISOString().slice(11, 19) + ' ' + a.map((x) => typeof x === 'string' ? x : JSON.stringify(x)).join(' '); fs.appendFileSync(path.join(OUT, 'progress.txt'), s + '\n'); console.log(s) }
const dump = () => fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify(N, null, 1))
async function poll(fn, ok, timeout = 30000, every = 250) { const t = Date.now(); let v; while (Date.now() - t < timeout) { try { v = await fn(); if (ok(v)) return v } catch (e) { v = 'ERR ' + e.message } await sleep(every) } throw new Error('poll timeout · last=' + JSON.stringify(v)?.slice(0, 300)) }
const inbox = (code) => { fs.writeFileSync(INBOX, '# ipf ' + Date.now() + '\n' + code + '\n', 'utf8'); log('inbox', code.split('\n')[0]) }
const TDLOG = fs.readFileSync(path.join(PROJ, 'td_log.py'), 'utf8').replace('if n > 80:', 'if n > 240:').replace('if n in (20, 50):', 'if n in (30, 90, 150, 210):')

// ── 앱 켜기 · 두 연결(화면 CDP · 메인 inspector)
let child = null
async function launch(debug = true) {
  child = spawn(EXE, debug ? [`--inspect=${IPORT}`, `--remote-debugging-port=${RPORT}`] : [], { detached: true, stdio: 'ignore' }); child.unref()
  if (!debug) return null
  await poll(async () => (await fetch(`http://127.0.0.1:${RPORT}/json/version`)).ok, (v) => v === true, 60000, 500)
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${RPORT}`)
  const page = await poll(async () => browser.contexts().flatMap((c) => c.pages()).find((p) => !p.url().startsWith('devtools')), (p) => !!p, 60000)
  await page.waitForLoadState('domcontentloaded')
  const list = await poll(async () => (await fetch(`http://127.0.0.1:${IPORT}/json/list`)).json(), (l) => Array.isArray(l) && l.length > 0, 30000)
  const ws = new WebSocket(list[0].webSocketDebuggerUrl); await new Promise((ok, bad) => { ws.onopen = ok; ws.onerror = bad })
  let id = 0; const wait = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id) } }
  const main = (expr) => new Promise((ok, bad) => { const i = ++id; wait.set(i, (d) => d.result?.exceptionDetails ? bad(new Error(JSON.stringify(d.result.exceptionDetails).slice(0, 400))) : ok(d.result?.result?.value)); ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression: expr, awaitPromise: true, returnByValue: true, includeCommandLineAPI: true } })) })
  await main(`(()=>{const e=(typeof require!=='undefined'?require:process.mainModule.require)('electron'); globalThis.__ipE=e;
    e.session.defaultSession.on('will-download',(_e,item)=>{item.setSavePath(globalThis.__ipSave)});
    e.dialog.showOpenDialog=async()=>({canceled:false,filePaths:[${JSON.stringify(BLEND)}]}); e.dialog.showSaveDialog=async()=>({canceled:false,filePath:globalThis.__ipSave}); return 'ok'})()`)
  const errors = []; page.on('pageerror', (e) => errors.push(e.message))
  return { browser, page, main, ws, errors }
}
async function quit(s) {
  try { await s.main(`(()=>{globalThis.__ipE.app.exit(0);return 1})()`) } catch { /* 끊김 = 꺼짐 */ }
  await poll(async () => { try { await fetch(`http://127.0.0.1:${RPORT}/json/version`); return false } catch { return true } }, (v) => v, 30000, 500)
  await sleep(3000)
}

// ── 화면 도우미(e2e artwork-interplay-real.spec.ts와 같은 길)
const stage = (p) => p.locator('section.blend-stage')
const settle = (p) => poll(() => stage(p).getAttribute('data-blend-state'), (v) => v === 'ready', 180000, 500)
const tl = (p) => p.getByRole('region', { name: '월드 타임라인' })
const probe = (page) => page.evaluate(() => {
  const g = globalThis, t = g.__cwMusic.transport, v = g.__cwBlendLink.now(), w = g.__cwWorld, m = g.__cwMesh
  const mesh = (id) => { const x = m?.live.get(id); return x ? { raw: x.raw, sent: x.sent, status: x.status, why: x.why ?? '' } : null }
  const mb = document.querySelector('button.music-open')
  return { state: t.state, missed: t.missed.length, reportMissed: t.report?.missed ?? -1, pdWasm: !!t.report?.pdWasm,
    running: v.running, inputs: v.inputs, outputs: v.outputs, stats: v.stats, beat: w.clock.get().positionBeats, seqOut: g.__cwSeqOut?.run?.view ?? null,
    pdLevel: mesh('node-ip-pd-level'), tdLevel: mesh('node-ip-td-level'), tdBright: mesh('node-ip-td-bright'),
    musicEditorOpen: !!document.querySelector('.music-editor, [aria-label="음악 편집"]'), musicBtnPressed: mb ? mb.getAttribute('aria-pressed') : null,
    tdWrites: (m?.trace.list() ?? []).filter((e) => e.nodeId === 'node-ip-td-level').slice(-3).map((e) => ({ value: e.value, status: e.status, program: e.program })) }
})
async function seekBeat(page, beat) {
  const r = tl(page).getByRole('slider', { name: '타임라인 자리(박)' })
  await r.focus(); await page.keyboard.press('Home')
  for (let i = 0; i < Math.floor(beat / 4); i++) await page.keyboard.press('Shift+ArrowRight')
  for (let i = 0; i < beat % 4; i++) await page.keyboard.press('ArrowRight')
  await poll(async () => (await probe(page)).beat, (b) => Math.abs(b - beat) < 1e-3, 15000)
}
async function gnView(page) {
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: '내장 Blender · Geometry Nodes' }).click()
}
async function areaNow(page) {
  await gnView(page)
  const st = page.getByRole('status', { name: '3D에서 실제로 계산한 값' })
  const txt = await poll(() => st.innerText(), (t) => /면적 [\d.]+/.test(t), 60000)
  await page.getByRole('button', { name: '결과', exact: true }).click()
  return Number(/면적 ([\d.]+)/.exec(txt)[1])
}
async function save(s, to) {
  await s.main(`(()=>{globalThis.__ipSave=${JSON.stringify(to)};return 1})()`)
  if (fs.existsSync(to)) fs.rmSync(to)
  const { page } = s
  if (!(await page.locator('button.save-button').isVisible())) await page.getByRole('button', { name: '구조', exact: true }).click()
  const btn = page.locator('button.save-button')
  if (await btn.isVisible().catch(() => false)) await btn.click(); else await btn.evaluate((b) => b.click())
  await poll(() => fs.existsSync(to) && fs.statSync(to).size > 1000, (v) => v, 30000)
  await sleep(500)
  return fs.readFileSync(to)
}
async function openWork(page, file) {
  await page.getByLabel('작품 파일 열기').first().setInputFiles(file)
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' })
  if (await dlg.isVisible({ timeout: 3000 }).catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await sleep(2000)
  if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
}
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name), timeout: 60000 }).catch((e) => log('shot fail', name, e.message))
function oscFloat(address, v) {
  const pad = (s) => { const b = Buffer.from(s + '\0', 'ascii'); return Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]) }
  const f = Buffer.alloc(4); f.writeFloatBE(v); return Buffer.concat([pad(address), pad(',f'), f])
}
const uniq = (xs) => new Set(xs.filter(Number.isFinite).map((x) => x.toFixed(4))).size
const range = (xs) => { const f = xs.filter(Number.isFinite); return f.length ? [Math.min(...f), Math.max(...f)] : null }

async function run() {
  N.buildInfo = fs.readFileSync(path.join(path.dirname(EXE), 'BUILD-INFO.txt'), 'utf8').split('\n').slice(1, 3).join(' | '); log('build', N.buildInfo)
  N.blendSha = sha(fs.readFileSync(BLEND)); N.workSha = sha(fs.readFileSync(WORK))
  let s = await launch(); let { page } = s
  N.ua = await page.evaluate(() => navigator.userAgent)
  log('launched', N.ua)
  await sleep(4000)
  // 시작 화면이면 빈 작품으로 시작(e2e와 같은 길)
  const start = page.getByRole('button', { name: '구조부터 랜덤 생성' })
  if (await start.isVisible({ timeout: 5000 }).catch(() => false)) { await start.click(); { const ok = page.getByRole('button', { name: '이걸로 시작' }); if (await ok.isVisible({ timeout: 5000 }).catch(() => false)) await ok.click() } }
  // ── 가져오기(.blend)
  const row = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
  await page.getByRole('button', { name: '구조', exact: true }).click()
  if (!(await row.isVisible().catch(() => false))) {
    const sum = page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender')
    if (!(await sum.isVisible().catch(() => false))) { await page.getByRole('button', { name: '나란히', exact: true }).click(); await page.getByRole('navigation', { name: '편집 도구 선택' }).getByRole('button', { name: '외부 연결' }).click() }
    if (!(await row.isVisible().catch(() => false))) await sum.click()
  }
  await row.click()
  await poll(() => page.getByText(/가져왔어요/).first().isVisible(), (v) => v, 180000, 500)
  log('blend imported')
  await openWork(page, WORK)
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await poll(() => stage(page).innerText(), (t) => t.includes('interplay.blend'), 60000)
  await settle(page)
  await gnView(page)
  const linksPanel = page.getByRole('region', { name: '내장 Blender 장면과 음악 잇기' })
  N.open = { links: await linksPanel.locator('[data-blend-link]').count() }
  await shot(page, 'pc-p55-open-gn.png')
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('button', { name: '타임라인', exact: true }).click()
  await poll(() => tl(page).isVisible(), (v) => v, 15000)
  N.open.probe = await probe(page); dump(); log('opened', N.open.links)

  // ── ③ 앱 쪽(멈춤 · 박 32): TD 보내기를 잠깐 멈추고 같은 OSC 모양으로 0.05/0.95/0.05 → 그물 → Twist → 진짜 면적
  await seekBeat(page, 32)
  N.tdBrightBeforePause = (await probe(page)).tdBright
  inbox("op('/interplay/frame').par.active = False\nprint('IPF frame off')")
  await sleep(2500)
  const tx = createSocket('udp4'); let bright = 0.05
  const timer = setInterval(() => tx.send(oscFloat('/cw/td/brightness', bright), 7414, '127.0.0.1'), 40)
  const at = async (b) => {
    bright = b
    await poll(async () => (await probe(page)).tdBright?.raw ?? null, (v) => v !== null && Math.abs(v - b) < 1e-4, 30000)
    await sleep(3000); await settle(page); await sleep(1500); await settle(page)
    return { bright: b, area: await areaNow(page), mesh: (await probe(page)).tdBright }
  }
  try {
    const lo = await at(0.05), hi = await at(0.95); await gnView(page); await shot(page, 'pc-p55-bright-hi.png'); await page.getByRole('button', { name: '결과', exact: true }).click()
    const lo2 = await at(0.05)
    N.loop3 = { lo, hi, lo2 }
  } finally { clearInterval(timer); tx.close(); inbox("op('/interplay/frame').par.active = True\nprint('IPF frame on')") }
  dump(); log('loop3', N.loop3)
  await sleep(2000)

  // ── 재생 30초(음악 편집 화면 닫힌 채): TD 기록 시작 → 박 0 → 타임라인 재생
  inbox(TDLOG)
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await seekBeat(page, 0)
  const pre = await probe(page)
  N.musicClosed = { editorOpen: pre.musicEditorOpen, btnPressed: pre.musicBtnPressed }
  await tl(page).getByRole('button', { name: '타임라인 재생' }).first().click()
  await poll(async () => (await probe(page)).state, (v) => v === 'playing', 30000)
  const seen = []; const tP = Date.now()
  while (Date.now() - tP < 30000) {
    const p = await probe(page); const o = p.outputs['ip-area-pd']
    seen.push({ t: Date.now() - tP, bloom: p.inputs['ip-pulse-bloom'] ?? NaN, measured: o?.measured ?? NaN, pd: o?.value ?? NaN, level: p.pdLevel?.raw ?? NaN, tdLevelSent: p.tdLevel?.sent ?? NaN, tdLevelStatus: p.tdLevel?.status, bright: p.tdBright?.raw ?? NaN, twist: p.tdBright?.sent ?? NaN, beat: p.beat })
    if (seen.length === 60) await shot(page, 'pc-p55-playing.png')
    await sleep(150)
  }
  const s1 = await probe(page)
  const mapOk = seen.filter((x) => Number.isFinite(x.measured)).every((x) => Math.abs(x.pd - Math.pow(Math.min(1, Math.max(0, (x.measured - 4) / 26)), 0.5)) < 1e-5)
  const twistOk = seen.filter((x) => Number.isFinite(x.bright) && Number.isFinite(x.twist)).every((x) => Math.abs(x.twist - (1 + 8 * x.bright)) < 1e-4)
  N.play = { samples: seen.length, beatSpan: [seen[0]?.beat, seen.at(-1)?.beat], bloomDistinct: uniq(seen.map((x) => x.bloom)), bloomRange: range(seen.map((x) => x.bloom)),
    areaDistinct: uniq(seen.map((x) => x.measured)), areaRange: range(seen.map((x) => x.measured)), pdDistinct: uniq(seen.map((x) => x.pd)), pdMapOk: mapOk,
    levelDistinct: uniq(seen.map((x) => x.level)), levelRange: range(seen.map((x) => x.level)), tdLevelSentDistinct: uniq(seen.map((x) => x.tdLevelSent)), tdLevelStatus: s1.tdLevel,
    brightDistinct: uniq(seen.map((x) => x.bright)), brightRange: range(seen.map((x) => x.bright)), twistDistinct: uniq(seen.map((x) => x.twist)), twistRange: range(seen.map((x) => x.twist)), twistLawOk: twistOk,
    seqOutView: s1.seqOut, tdWrites: s1.tdWrites, missed: s1.missed, reportMissed: s1.reportMissed, pdWasm: s1.pdWasm, stats: s1.stats, state: s1.state,
    musicDuring: { editorOpen: s1.musicEditorOpen, btnPressed: s1.musicBtnPressed } }
  fs.writeFileSync(path.join(OUT, 'play-samples.json'), JSON.stringify(seen))
  dump(); log('play', { bloom: N.play.bloomDistinct, area: N.play.areaDistinct, pd: N.play.pdDistinct, level: N.play.levelDistinct, bright: N.play.brightDistinct, seq: s1.seqOut })

  // ── 사람 고치기(재생 중): Bloom 범위 끝 0.95 → 0.2
  await gnView(page)
  const endBox = linksPanel.getByRole('spinbutton', { name: 'Bloom 범위 끝' })
  N.humanEdit = { before: await endBox.inputValue() }
  await endBox.fill('0.2'); await endBox.press('Enter'); await sleep(1500)
  const after = []; const tE = Date.now()
  while (Date.now() - tE < 8000) { const v = (await probe(page)).inputs['ip-pulse-bloom']; if (Number.isFinite(v)) after.push(v); await sleep(150) }
  Object.assign(N.humanEdit, { bloomMaxBefore: Math.max(...seen.map((x) => x.bloom).filter(Number.isFinite)), bloomMaxAfter: Math.max(...after), n: after.length })
  await shot(page, 'pc-p55-human-edit.png')
  await tl(page).getByRole('button', { name: '타임라인 멈추기' }).first().click().catch(async () => { await page.getByRole('button', { name: '타임라인', exact: true }).click(); await tl(page).getByRole('button', { name: '타임라인 멈추기' }).first().click() })
  await poll(async () => (await probe(page)).state, (v) => v !== 'playing', 30000)
  const edited = await save(s, path.join(OUT, 'w-edited.json'))
  const undo = page.getByRole('button', { name: /^실행 취소/ }).first()
  await undo.click(); await sleep(800)
  await gnView(page)
  N.undo = { valueAfterUndo: await linksPanel.getByRole('spinbutton', { name: 'Bloom 범위 끝' }).inputValue() }
  const back = await save(s, path.join(OUT, 'w-undo.json'))
  Object.assign(N.undo, { editedSha: sha(edited), undoSha: sha(back), undoEqualsOriginalFile: sha(back) === N.workSha })
  dump(); log('edit/undo', N.humanEdit, N.undo)
  N.errors1 = s.errors

  // ── 저장 → 앱 닫기 → 다시 켜 열기
  await quit(s)
  s = await launch(); page = s.page; await sleep(4000)
  const st2 = page.getByRole('button', { name: '구조부터 랜덤 생성' })
  if (await st2.isVisible({ timeout: 5000 }).catch(() => false)) { await st2.click(); { const ok = page.getByRole('button', { name: '이걸로 시작' }); if (await ok.isVisible({ timeout: 5000 }).catch(() => false)) await ok.click() } }
  await openWork(page, path.join(OUT, 'w-edited.json'))
  await page.getByRole('button', { name: '결과', exact: true }).click().catch(() => undefined)
  await settle(page)
  await gnView(page)
  const lp2 = page.getByRole('region', { name: '내장 Blender 장면과 음악 잇기' })
  N.reopen = { links: await lp2.locator('[data-blend-link]').count(), bloomEnd: await lp2.getByRole('spinbutton', { name: 'Bloom 범위 끝' }).inputValue() }
  await shot(page, 'pc-p55-reopen.png')
  const re = await save(s, path.join(OUT, 'w-reopen.json'))
  Object.assign(N.reopen, { savedSha: sha(re), sameAsBeforeClose: sha(re) === sha(edited) })
  N.errors2 = s.errors
  dump(); log('reopen', N.reopen)
  await quit(s)
  await launch(false) // 사람이 쓰는 보통 켜기로 되돌림
  log('done')
}
run().then(() => process.exit(0), (e) => { N.fatal = String(e && e.stack || e); dump(); log('FATAL', N.fatal); process.exit(1) })
