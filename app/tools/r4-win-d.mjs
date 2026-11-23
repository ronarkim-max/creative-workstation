// R4 PC 실측 4차(2026-11-18) — 묶인 Windows 실행본(BLEND-3718464)에서 Codex 수정(요청표 56·58 · 저장 보호)과 11-18 추가 기능을 다시 잰다.
// 조작은 playwright-core(_electron)로 앱 창의 단추만 누름(사람 손이 아님). 단계마다 새 프로필·새 폴더(<work>\<단계>\). 설치·관리자 권한·레지스트리 없음.
// 사용자 파일은 안 엶(작품은 시작 카드 예제·랜덤 구조, 저장은 시험 폴더에만). 결과: <work>\r4-win-d.json(경로의 사용자 이름은 가림 · 스크린샷 없음).
// 쓰기(Windows): node r4-win-d.mjs --pw <playwright-core 폴더> --exe <Renat Table.exe> --work <새 시험 폴더> [--only port,aria,render,save,perf,kill,long,port2,max,pick] [--long-sec 1200]
import { createRequire } from 'node:module'
import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { connect, createServer } from 'node:net'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); if (i < 0 || !process.argv[i + 1]) { if (d !== undefined) return d; throw new Error(`--${k} 필요`) } return process.argv[i + 1] }
const PW = arg('pw'), EXE = arg('exe'), WORK = arg('work'), ONLY = arg('only', 'port,aria,render,save,perf,kill,long').split(','), LONG = Number(arg('long-sec', '1200'))
const { _electron } = createRequire(import.meta.url)(PW)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const mask = (s) => String(s).replace(/([A-Za-z]:\\Users\\)[^\\"']+/gi, '$1<user>')
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex')
mkdirSync(WORK, { recursive: true })
const OUT = join(WORK, 'r4-win-d.json')
const out = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : { kind: 'r4-win-d', exe: mask(EXE), stages: {} }
const save = () => writeFileSync(OUT, JSON.stringify(out, null, 1))
async function poll(fn, ok, timeout = 30_000, every = 200) { const t = Date.now(); let v; for (;;) { try { v = await fn() } catch { v = undefined } if (ok(v)) return v; if (Date.now() - t > timeout) return v; await sleep(every) } }
const ps = (cmd) => { try { return execFileSync('powershell', ['-NoProfile', '-Command', cmd], { encoding: 'utf8', timeout: 30_000 }) } catch (e) { return `ERR ${e.message}` } }
const ROOT = dirname(EXE), bundled = join(ROOT, 'resources', 'blender', 'blender.exe')
const blenderProcs = () => { const raw = ps("Get-CimInstance Win32_Process -Filter \"Name='blender.exe'\" | ForEach-Object { [pscustomobject]@{ pid = $_.ProcessId; parent = $_.ParentProcessId; path = $_.ExecutablePath } } | ConvertTo-Json -Compress"); try { const j = JSON.parse(raw || '[]'); return Array.isArray(j) ? j : [j] } catch { return [] } }

async function launch(dir) {
  for (const d of ['profile', 'library', 'out']) mkdirSync(join(dir, d), { recursive: true })
  const app = await _electron.launch({ executablePath: EXE, args: [`--user-data-dir=${join(dir, 'profile')}`, '--autoplay-policy=no-user-gesture-required'], env: { ...process.env, CW_DEVICE_LOG: join(dir, 'out'), CW_WIN_KIT_LIBRARY: join(dir, 'library') }, timeout: 90_000 })
  const page = await app.firstWindow(); page.setDefaultTimeout(20_000)
  if (await page.evaluate(() => localStorage.getItem('cw.testScenes.v1')) !== '1') { await page.evaluate(() => localStorage.setItem('cw.testScenes.v1', '1')); await page.reload() } // 시험 장면 입구(사용자 목록에 없음) · 장면 파일은 환경 변수 CW_TEST_BLEND(test-gn-scene.blend 경로)로 줌
  const errors = []; page.on('pageerror', (e) => errors.push(mask(e.message).slice(0, 200)))
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.setContentSize(1440, 900); w.show(); w.focus() })
  await page.getByRole('region', { name: '시작' }).waitFor({ state: 'visible', timeout: 60_000 }).catch(() => {})
  return { app, page, errors }
}
const closeApp = async (app) => { try { await app?.close() } catch { /* 이미 닫힘 */ } }
const deviceLog = (dir) => readdirSync(join(dir, 'out')).filter((f) => f.startsWith('device-log-')).flatMap((f) => readFileSync(join(dir, 'out', f), 'utf8').split('\n').filter(Boolean).map((l) => { try { const j = JSON.parse(l); return j.kind === 'note' && j.note ? { t: j.t, ...j.note } : j } catch { return null } }).filter(Boolean))
const randomWork = async (page) => {
  const start = page.getByRole('region', { name: '시작' })
  await start.getByRole('button', { name: '구조부터 랜덤 생성' }).first().click(); await sleep(2500)
  const go = start.getByRole('button', { name: '이걸로 시작' }); if (await go.isVisible().catch(() => false)) await go.click(); else if (await start.isVisible().catch(() => false)) await start.getByRole('button', { name: '시작 카드 닫기' }).click()
  await sleep(1000)
}
const pin = async (page) => { const b = page.getByRole('button', { name: '도구 계속 보이기' }); if (await b.isVisible().catch(() => false)) await b.click() }
const view = (page, name) => page.getByRole('button', { name, exact: true }).click({ timeout: 10_000 })
const blendExample = async (page) => {
  const stage = page.locator('section.blend-stage')
  await page.getByRole('button', { name: '내장 Blender 시험 장면' }).click()
  await poll(() => stage.getAttribute('data-blend-state'), (v) => v === 'ready', 180_000)
  const vp = page.getByTestId('blend-viewport'), box = await vp.boundingBox()
  for (const [fx, fy] of [[0.5, 0.5], [0.45, 0.55], [0.55, 0.45], [0.4, 0.6], [0.6, 0.4], [0.5, 0.6], [0.5, 0.4]]) { await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy); if (await stage.getByText('고른 물체: Branches').isVisible().catch(() => false)) break }
  await stage.getByRole('button', { name: '세부 수정' }).click()
  const gn = page.getByRole('region', { name: '내장 Blender Geometry Nodes 편집' })
  await poll(() => gn.getAttribute('data-blend-group'), (v) => v === 'CW_Branches', 30_000)
  return { stage, gn }
}
const probe = (page) => page.evaluate(() => { const g = globalThis, t = g.__cwMusic.transport, v = g.__cwBlendLink.now(), r = t.report ?? {}
  return { state: t.state, applied: t.applied.length, missed: t.missed.length, rMissed: r.missed ?? -1, rLate: r.late ?? -1, rOverflow: r.overflow ?? -1, stats: v.stats, running: v.running, inputs: Object.values(v.inputs), outputs: Object.values(v.outputs).map((o) => o?.measured), now: performance.now() } })
const music = (page) => page.getByRole('region', { name: '음악 편집' })
const play = async (page) => { await page.getByRole('button', { name: '음악', exact: true }).click(); await music(page).getByRole('button', { name: '재생' }).click(); await poll(async () => (await probe(page)).stats?.musicSent ?? 0, (v) => v > 3, 30_000); await music(page).getByRole('button', { name: '음악 편집 닫기' }).click() }
const stop = async (page) => { await page.getByRole('button', { name: '음악', exact: true }).click(); await music(page).getByRole('button', { name: '정지' }).click(); await poll(async () => (await probe(page)).running, (v) => v === false, 15_000); await music(page).getByRole('button', { name: '음악 편집 닫기' }).click() }

const stages = {
  // 요청표 56 ①②④: 그림 받기 포트(7421)를 다른 프로그램이 쥔 채 앱을 켬 → 안내 글 → 풀림 → 앱이 스스로 다시 여는가
  async port(dir) {
    const r = { port: 7421 }
    const srv = createServer((s) => s.destroy())
    const held = await new Promise((res) => { srv.once('error', (e) => res(String(e.code ?? e))); srv.listen(7421, '127.0.0.1', () => res(true)) })
    r.held = held
    if (held !== true) return r // 다른 프로그램이 이미 쥠 — 못 잼
    const heldFrom = Date.now()
    const { app, page, errors } = await launch(dir)
    try {
      const fail = await poll(() => deviceLog(dir).filter((l) => l.kind === 'picture-port'), (v) => v?.some((l) => l.ok === false), 40_000, 500)
      r.logWhileHeld = (fail ?? []).slice(0, 3).map((l) => ({ ok: l.ok, inUse: l.inUse ?? null, error: l.error ? mask(l.error).slice(0, 160) : null }))
      await randomWork(page); await pin(page)
      const notice = async () => (await page.locator('.workstation').innerText().catch(() => '')).split('\n').filter((l) => /받을 수 없어요|다른 프로그램이 쓰고|열 수 없어요/.test(l)).map((l) => l.slice(0, 220))
      r.noticeWhileHeld = await notice()
      r.rawErrorInNotice = r.noticeWhileHeld.some((l) => /Error invoking|EADDRINUSE|remote method|listen /.test(l))
      // ④ 오류 띠·'음악' 단추가 외부 연결 패널을 덮는가 — 구조 보기에서 패널을 펴고, 앱의 "화면 점검"(새 기준)과 직접 잰 겹침
      await view(page, '구조'); await sleep(800)
      const probeBtn = page.getByRole('button', { name: '화면 점검' })
      if (!(await probeBtn.isVisible().catch(() => false))) { await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click({ timeout: 10_000 }).catch(() => {}); await sleep(500) }
      const overlap = () => page.evaluate(() => {
        const covers = [...document.querySelectorAll('.workstation > .workspace-error[role="alert"], button.music-open')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 })
        const controls = [...document.querySelectorAll('.workstation :is(button, input, select, summary)')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && !covers.some((c) => c === e || c.contains(e)) })
        const hits = []
        for (const el of controls) { const b = el.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2; if (cx < 0 || cy < 0 || cx > innerWidth || cy > innerHeight) continue
          const at = document.elementFromPoint(cx, cy), by = covers.find((c) => at && (c === at || c.contains(at))); if (by) hits.push(`${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30)} ← ${by.className || by.tagName}`) }
        return { covers: covers.map((c) => `${c.tagName.toLowerCase()}.${String(c.className).slice(0, 40)}`), alertVisible: !!document.querySelector('.workstation > .workspace-error[role="alert"]'), controls: controls.length, hits }
      })
      r.overlapStructure = await overlap()
      if (await probeBtn.isVisible().catch(() => false)) { await probeBtn.click(); await sleep(4500); r.screenProbeWhileHeld = deviceLog(dir).filter((l) => l.kind === 'win-probe' || l.kind === 'screen-probe').slice(-1).map((l) => ({ kind: l.kind, view: l.view ?? null, problems: (l.problems ?? l.reach ?? []).slice?.(0, 12) ?? l.problems }))[0] ?? null }
      // 패널 최대화(있으면) — 오류 띠가 패널 첫 줄을 덮는가
      const big = page.getByRole('button', { name: /외부.*(크게|최대화|넓게)|^(크게 보기|최대화)$/ }).first()
      if (await big.isVisible().catch(() => false)) { await big.click(); await sleep(600); r.overlapMaximized = await overlap(); await page.keyboard.press('Escape').catch(() => {}) } else r.overlapMaximized = '최대화 단추를 이름으로 못 찾음'
      // 풀기
      const heldMs = Date.now() - heldFrom
      await new Promise((res) => srv.close(res)); const released = Date.now(); r.heldMs = heldMs
      const ok = await poll(() => deviceLog(dir).filter((l) => l.kind === 'picture-port'), (v) => v?.some((l) => l.ok === true), 30_000, 250)
      r.recoveredWithoutRestart = !!ok?.some((l) => l.ok === true); r.recoverMs = r.recoveredWithoutRestart ? Date.now() - released : null
      r.attemptsLogged = (ok ?? []).length
      await sleep(1500)
      r.noticeAfterRelease = await notice()
      // 다시 열린 포트가 진짜 듣는가: 비밀 값 없는 연결을 앱이 끊는가(CW-207 가짜 연결과 같은 뜻 — 포트가 앱 것임을 확인)
      r.listenAfter = await new Promise((res) => { const t0 = Date.now(), c = connect(7421, '127.0.0.1'); let done = false; const fin = (v) => { if (!done) { done = true; c.destroy(); res(v) } }
        c.once('connect', () => { const j = Buffer.from('{"v":1,"token":"not-the-secret"}'), len = Buffer.alloc(4); len.writeUInt32BE(j.length); c.write(Buffer.concat([Buffer.from('CWH1'), len, j])) })
        c.once('close', () => fin({ connected: true, closedByAppMs: Date.now() - t0 })); c.once('error', (e) => fin({ connected: false, error: String(e.code ?? e) })); setTimeout(() => fin({ connected: true, closedByAppMs: null }), 6000) })
      r.refusedLogged = deviceLog(dir).filter((l) => l.kind === 'picture-state' && /refused/.test(String(l.state))).map((l) => l.state).slice(-2)
      r.pageErrors = errors
    } finally { srv.close(); await closeApp(app) }
    return r
  },
  // 요청표 56 ③⑤: 실제 구조 그림(TD·Max·Blender)의 노드 접근성 이름이 서로 다른가 · TD가 옛 다리로 거절될 때 이유가 구조 보기에 보이는가(앱 쪽 글만 읽음 — 외부 창은 안 건드림)
  async aria(dir) {
    const r = {}
    const { app, page } = await launch(dir)
    try {
      await randomWork(page); await pin(page); await view(page, '구조'); await sleep(8000) // 외부 앱이 떠 있으면 구조가 들어올 시간
      r.own = await page.evaluate(() => { const n = [...document.querySelectorAll('.react-flow__node')].map((e) => e.getAttribute('aria-label') ?? ''); return { nodes: n.length, distinct: new Set(n).size, sample: n.slice(0, 3) } })
      const nav = page.getByRole('navigation', { name: '구조 고르기' }), tabs = await nav.getByRole('button').allInnerTexts().catch(() => [])
      r.tabs = tabs
      r.views = []
      for (const t of tabs) {
        if (!/TouchDesigner|Max|Blender|Live|TD/.test(t)) continue
        await nav.getByRole('button', { name: t, exact: true }).click().catch(() => {}); await sleep(2500)
        const v = await page.evaluate(() => { const n = [...document.querySelectorAll('.react-flow__node')].map((e) => e.getAttribute('aria-label') ?? ''); const empty = [...document.querySelectorAll('.structure-view p.muted')].map((p) => p.textContent.trim().slice(0, 200)); return { nodes: n.length, distinct: new Set(n).size, unnamed: n.filter((x) => !x).length, sample: n.slice(0, 3), emptyText: empty.slice(0, 2) } })
        r.views.push({ tab: t, ...v })
      }
      r.pictureStates = [...new Set(deviceLog(dir).filter((l) => l.kind === 'picture-state').map((l) => String(l.state)))].slice(0, 8)
    } finally { await closeApp(app) }
    return r
  },
  // 요청표 58: 음악 재생(3D와 이어진 채) 중 '최종 렌더' 8번 — 박이 계속 가면서 그 요청의 그림이 화면에 오는가 · 편집 뒤 오래된 답은 버려지는가
  async render(dir) {
    const r = {}
    const { app, page, errors } = await launch(dir)
    try {
      const { stage, gn } = await blendExample(page)
      const renders = join(await app.evaluate(({ app: a }) => a.getPath('userData')), 'blend-scenes', 'renders'), count = () => existsSync(renders) ? readdirSync(renders).length : 0
      const img = gn.getByTestId('blend-render'), src = async () => { const s = await img.getAttribute('src', { timeout: 800 }).catch(() => null); return s ? createHash('sha1').update(s).digest('hex').slice(0, 12) : null }
      const btn = gn.getByRole('button', { name: /^(최종 렌더|렌더 중)/ })
      await play(page)
      const s0 = await probe(page), tries = []
      for (let i = 0; i < 8; i++) {
        const n0 = count(), i0 = await src(), p0 = await probe(page), t = Date.now(); let clicked = 'ok'
        try { await btn.click({ timeout: 5000 }) } catch (e) { clicked = /Timeout/.test(e.message) ? 'timeout(단추가 꺼져 있음)' : mask(e.message).slice(0, 80) }
        const res = await poll(async () => ({ files: count(), img: await src(), alert: await gn.getByRole('alert').innerText({ timeout: 500 }).catch(() => '') }), (v) => v && ((v.files > n0 && v.img && v.img !== i0) || /못 받았/.test(v.alert)), 40_000, 250)
        const p1 = await probe(page)
        tries.push({ clicked, fileWritten: (res?.files ?? 0) > n0, pictureArrived: !!res?.img && res.img !== i0, alert: (res?.alert ?? '').slice(0, 80), wallMs: Date.now() - t, appliedDuring: p1.applied - p0.applied, missedDuring: p1.missed - p0.missed, stillPlaying: p1.state === 'playing' })
        await sleep(600)
      }
      const s1 = await probe(page)
      r.whilePlaying = { tries, arrived: tries.filter((t) => t.pictureArrived).length, files: tries.filter((t) => t.fileWritten).length, audio: { state: s1.state, applied: s1.applied - s0.applied, missed: s1.missed - s0.missed, rMissed: s1.rMissed, rLate: s1.rLate, rOverflow: s1.rOverflow }, link: { replies: s1.stats.replies - s0.stats.replies, staleDropped: s1.stats.staleDropped, lateTimedOut: s1.stats.lateTimedOut, errors: s1.stats.errors } }
      save()
      await stop(page); await poll(() => stage.getAttribute('data-blend-state'), (v) => v === 'ready', 60_000)
      // 오래된 답 버리기: 멈춘 채 렌더를 누르고 곧바로 노드 값을 바꿈(편집) → 그 렌더 그림이 편집 전 것이면 화면에 오면 안 됨
      { const i0 = await src(), n0 = count(); await btn.click({ timeout: 10_000 }); const d = gn.getByRole('spinbutton', { name: 'Leaf Depth' }); await d.fill('4'); await d.press('Enter')
        const res = await poll(async () => ({ files: count(), img: await src(), alert: await gn.getByRole('alert').innerText({ timeout: 500 }).catch(() => ''), label: await btn.innerText().catch(() => '') }), (v) => v && (v.files > n0 || /못 받았|버렸|바뀌/.test(v.alert)), 40_000, 250)
        await sleep(2500)
        r.staleAfterEdit = { fileWritten: (res?.files ?? 0) > n0, pictureChanged: (await src()) !== i0, alert: (await gn.getByRole('alert').innerText({ timeout: 500 }).catch(() => '')).slice(0, 120) } }
      r.pageErrors = errors
    } finally { await closeApp(app) }
    return r
  },
  // 저장 직후 종료: 새 이름 / 이미 있는 시험 사본 × 저장 완료 전 창 닫기 / 완료 뒤 닫기 → 파일이 온전한가 · 다시 열리는가
  async save(dir) {
    const r = { cases: [] }
    for (const c of [{ name: 'new-before', existing: false, wait: false }, { name: 'new-after', existing: false, wait: true }, { name: 'existing-before', existing: true, wait: false }, { name: 'existing-after', existing: true, wait: true }]) {
      const d = join(dir, c.name), file = join(d, 'files', 'work.json'); mkdirSync(join(d, 'files'), { recursive: true })
      const one = { name: c.name }
      let prevSha = null
      if (c.existing) { const seed = join(dir, 'new-after', 'files', 'work.json'); if (!existsSync(seed)) { one.skipped = '앞 사례 파일 없음'; r.cases.push(one); continue } writeFileSync(file, readFileSync(seed)); prevSha = sha(file); one.prevBytes = statSync(file).size }
      let app, page, pid = null
      try {
        ({ app, page } = await launch(d))
        pid = await app.evaluate(() => process.pid)
        await randomWork(page); await pin(page); await view(page, '구조').catch(() => {}); await sleep(800)
        await app.evaluate(({ session }, p) => { globalThis.__dl = { state: 'none', t0: 0, ms: null, name: null }; session.defaultSession.on('will-download', (_e, item) => { item.setSavePath(p); globalThis.__dl = { state: 'progressing', t0: Date.now(), ms: null, name: item.getFilename() }; item.once('done', (_e2, state) => { globalThis.__dl = { ...globalThis.__dl, state, ms: Date.now() - globalThis.__dl.t0 } }) }) }, file)
        one.nodes = await page.evaluate(() => document.querySelectorAll('.react-flow__node').length).catch(() => null)
        const t = Date.now()
        try { await page.locator('button.save-button').click({ timeout: 8000 }) } catch (e) {
          one.saveClickDebug = await page.evaluate(() => { const b = document.querySelector('button.save-button'), r = b.getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { disabled: b.disabled, rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], at: at ? `${at.tagName.toLowerCase()}.${String(at.className).slice(0, 60)} "${(at.textContent ?? '').trim().slice(0, 40)}"` : null, dialogs: [...document.querySelectorAll('[role=dialog],[role=alertdialog]')].map((d) => d.getAttribute('aria-label')) } }).catch(() => null)
          throw e }
        if (c.wait) { const dl = await poll(() => app.evaluate(() => globalThis.__dl), (v) => v && v.state !== 'progressing' && v.state !== 'none', 60_000, 50); one.download = dl }
        else one.dlStateAtClose = await app.evaluate(() => globalThis.__dl).catch(() => null)
        one.closeAfterClickMs = Date.now() - t
        // 사람이 창 닫기(X)를 누른 것과 같은 길: BrowserWindow.close()
        await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0]?.close() }).catch(() => {})
        const gone = await poll(() => ps(`if (Get-Process -Id ${pid} -ErrorAction SilentlyContinue) { 'alive' } else { 'gone' }`).trim(), (v) => v === 'gone', 30_000, 500)
        one.processGone = gone === 'gone'; one.closeToExitMs = Date.now() - t - one.closeAfterClickMs
      } catch (e) { one.error = mask(e.message).replace(/\u001b\[\d+m/g, '').slice(0, 700) } finally { await Promise.race([closeApp(app), sleep(15_000)]) }
      // 우리가 켠 시험 앱이 아직 살아 있으면(닫기 실패) 그 pid만 끝냄 — 다음 사례가 뜰 수 있게. 기록에 남김
      if (pid && ps(`if (Get-Process -Id ${pid} -ErrorAction SilentlyContinue) { 'alive' } else { 'gone' }`).trim() === 'alive') { one.forcedCleanup = true; ps(`Stop-Process -Id ${pid} -Force -ErrorAction SilentlyContinue`) }
      await sleep(1500)
      one.exists = existsSync(file); one.bytes = one.exists ? statSync(file).size : 0
      if (one.exists) { const text = readFileSync(file, 'utf8'); try { const j = JSON.parse(text); one.validJson = true; one.nodeCountInFile = Object.keys(j?.composition?.nodes ?? j?.project?.composition?.nodes ?? {}).length } catch { one.validJson = false } one.sha = sha(file); if (prevSha) one.sameAsPrev = one.sha === prevSha }
      one.leftovers = readdirSync(join(d, 'files')).filter((f) => f !== 'work.json')
      // 다시 열기
      if (one.exists && one.validJson) { const { app: a2, page: p2 } = await launch(d); try { await p2.getByLabel('작품 파일 열기').setInputFiles(file); const dlg = p2.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click(); await sleep(2500); await pin(p2); await view(p2, '구조').catch(() => {}); await sleep(1200); one.reopenNodes = await p2.evaluate(() => document.querySelectorAll('.react-flow__node').length); one.reopenAlert = (await p2.locator('.workstation > .workspace-error[role="alert"]').innerText({ timeout: 500 }).catch(() => '')).slice(0, 120) } catch (e) { one.reopenError = mask(e.message).slice(0, 160) } finally { await closeApp(a2) } }
      r.cases.push(one); out.stages.save = r; save()
    }
    return r
  },
  // 11-18 Codex 추가(화면 길): 음악과 잇기 새 줄 만들기 · 지연/반복/되먹임 · 직접/박 규칙/자율 전환(재생 중) · Undo
  async perf(dir) {
    const r = {}
    const { app, page, errors } = await launch(dir)
    try {
      const { stage } = await blendExample(page)
      const panel = page.getByRole('region', { name: '내장 Blender 장면과 음악 잇기' }), rows = () => panel.locator('[data-blend-link]').count()
      r.rows0 = await rows()
      // 새 줄: 박 → 3D
      const inputs = await panel.locator('select[name="input"] option').allInnerTexts(); r.inputChoices = inputs
      if (inputs.length > 1) await panel.locator('select[name="input"]').selectOption({ index: 1 })
      await panel.getByRole('button', { name: '박 → 3D 잇기' }).click(); await sleep(500)
      r.rowsAfterAddIn = await rows()
      await panel.getByRole('button', { name: '3D → 음악 잇기' }).click(); await sleep(500)
      r.rowsAfterAddOut = await rows()
      const undo = page.getByRole('button', { name: /^실행 취소/ }).first()
      await undo.click(); await sleep(400); await undo.click(); await sleep(400); r.rowsAfterUndo2 = await rows()
      // 첫 줄의 연결 연주 칸
      const row = panel.locator('ul[aria-label="들어가는 쪽: 앱 → 3D"] li').first()
      await row.getByText('연결 연주와 기록').click(); await sleep(300)
      await row.getByLabel('지연·반복 켜기').check(); await sleep(300)
      const setN = async (label, v) => { const el = row.getByLabel(label, { exact: true }); await el.fill(String(v)); await el.press('Tab'); await sleep(250) }
      await setN('지연 (박)', 0.5); await setN('반복 횟수', 3); await setN('되먹임 비율', 0.5)
      await setN('직전 3D 면적을 입력에 되먹이는 비율', 0.2)
      r.echoFields = { delay: await row.getByLabel('지연 (박)', { exact: true }).inputValue(), repeats: await row.getByLabel('반복 횟수', { exact: true }).inputValue(), feedback: await row.getByLabel('되먹임 비율', { exact: true }).inputValue(), areaMix: await row.getByLabel('직전 3D 면적을 입력에 되먹이는 비율', { exact: true }).inputValue() }
      // 재생 중 전환: 직접 → 박 규칙 → 자율
      await play(page)
      await row.getByLabel('재생 위치에 조작 기록').check()
      const s0 = await probe(page), track = [], sample = async (ms, tag) => { const t = Date.now(); while (Date.now() - t < ms) { const p = await probe(page); track.push({ tag, now: p.now, in0: p.inputs[0], seq: p.stats.lastAppliedSeq, rtt: p.stats.lastRttMs, replies: p.stats.replies }); await sleep(100) } }
      await row.getByRole('button', { name: '직접 연주', exact: true }).click(); await row.getByLabel('직접 연주 값').fill('0.8'); await sample(5000, 'manual')
      await row.getByRole('button', { name: '박 규칙', exact: true }).click(); await sample(5000, 'rule')
      await row.getByRole('button', { name: '자율 변화', exact: true }).click(); await sample(5000, 'auto')
      const s1 = await probe(page)
      const by = (tag) => { const xs = track.filter((t) => t.tag === tag).map((t) => t.in0).filter((x) => typeof x === 'number'); return { samples: xs.length, distinct: new Set(xs.map((x) => x.toFixed(4))).size, min: xs.length ? Math.min(...xs) : null, max: xs.length ? Math.max(...xs) : null } }
      // 3D 답 간격: replies 수가 늘어난 표본 사이 시간
      const marks = track.filter((t, i) => i > 0 && t.replies > track[i - 1].replies).map((t) => t.now), gaps = marks.slice(1).map((t, i) => t - marks[i])
      r.switching = { manual: by('manual'), rule: by('rule'), auto: by('auto'), audio: { state: s1.state, applied: s1.applied - s0.applied, missed: s1.missed - s0.missed, rMissed: s1.rMissed, rLate: s1.rLate, rOverflow: s1.rOverflow }, replies: s1.stats.replies - s0.stats.replies, maxRttMs: Math.max(...track.map((t) => t.rtt ?? 0)), replyGapMaxMs: gaps.length ? Math.round(Math.max(...gaps)) : null, replyGapNote: '100ms 표본 간격으로 본 값(그보다 가늘게는 못 봄)', errors: s1.stats.errors }
      await stop(page)
      r.cueCountText = (await row.locator('select option').allInnerTexts().catch(() => [])).filter((t) => /박 ·/.test(t)).length
      r.stateAfter = await stage.getAttribute('data-blend-state')
      r.pageErrors = errors
    } finally { await closeApp(app) }
    return r
  },
  // PK-18 닮은꼴(내장 Blender 길): 평가 도중 우리 앱이 띄운 묶인 blender.exe만 끝냄 → 앱이 정직하게 알리고 다음 편집에서 되살아나는가
  async kill(dir) {
    const r = {}
    const before = blenderProcs()
    const { app, page, errors } = await launch(dir)
    try {
      const { stage, gn } = await blendExample(page)
      const mainPid = await app.evaluate(() => process.pid)
      const ours = blenderProcs().filter((p) => !before.some((b) => b.pid === p.pid) && String(p.path).toLowerCase() === bundled.toLowerCase())
      r.ours = ours.map((p) => ({ pid: p.pid, parentIsApp: p.parent === mainPid, bundled: true }))
      if (ours.length !== 1) { r.skipped = '우리 묶인 blender.exe를 하나로 못 가림 — 아무것도 끝내지 않음'; return r }
      const h0 = await stage.getAttribute('data-blend-mesh-hash')
      // 무거운 편집을 걸어 두고(Grid 160) 곧바로 그 프로세스를 끝냄
      const names = await gn.getByRole('spinbutton').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label'))), gx = names.find((n) => /Grid.*Vertices X/.test(n))
      const el = gn.getByRole('spinbutton', { name: gx ?? 'Leaf Depth' }); await el.fill(gx ? '160' : '6'); await el.press('Enter')
      await sleep(60)
      r.taskkill = ps(`Stop-Process -Id ${ours[0].pid} -Force -ErrorAction SilentlyContinue; 'sent'`).trim()
      const t = Date.now()
      const seen = []
      while (Date.now() - t < 20_000) { const st = await stage.getAttribute('data-blend-state').catch(() => null), txt = (await stage.getByRole('status').first().innerText({ timeout: 500 }).catch(() => '')).slice(0, 140), al = (await page.locator('.blend-stage [role="alert"], .blend-gn [role="alert"]').first().innerText({ timeout: 300 }).catch(() => '')).slice(0, 140); const k = `${st}|${txt}|${al}`; if (!seen.length || seen[seen.length - 1].k !== k) seen.push({ ms: Date.now() - t, k }); await sleep(250) }
      r.statesAfterKill = seen.map((s) => ({ ms: s.ms, text: mask(s.k) }))
      // 다음 편집으로 되살아나는가
      const d = gn.getByRole('spinbutton', { name: 'Leaf Depth' }); await d.fill('3'); await d.press('Enter')
      const st = await poll(() => stage.getAttribute('data-blend-state'), (v) => v === 'ready', 90_000)
      const now = blenderProcs().filter((p) => !before.some((b) => b.pid === p.pid))
      r.recovered = { state: st, meshChanged: (await stage.getAttribute('data-blend-mesh-hash')) !== h0, newProc: now.map((p) => ({ pid: p.pid, bundled: String(p.path).toLowerCase() === bundled.toLowerCase(), samePid: p.pid === ours[0].pid })), leafDepth: await d.inputValue() }
      const undo = page.getByRole('button', { name: /^실행 취소/ }).first(); await undo.click(); await sleep(1500)
      r.undoAfterRecover = await poll(() => stage.getAttribute('data-blend-state'), (v) => v === 'ready', 60_000)
      r.pageErrors = errors
    } finally { await closeApp(app) }
    r.leftAfterClose = blenderProcs().filter((p) => !before.some((b) => b.pid === p.pid)).length
    return r
  },
  // Windows 실시간 장시간 재생(음악 ↔ 내장 Blender): 오디오 계수 · 3D 답 간격. 청취는 사람 몫
  async long(dir) {
    const r = { seconds: LONG }
    const { app, page, errors } = await launch(dir)
    try {
      await blendExample(page)
      await play(page)
      const s0 = await probe(page), t0 = Date.now(), rtts = [], marks = []; let last = s0.stats.replies, lastSeq = s0.stats.lastAppliedSeq, mono = true, minute = []
      while (Date.now() - t0 < LONG * 1000) {
        const p = await probe(page)
        if (p.stats.replies > last) { marks.push(p.now); last = p.stats.replies }
        if (p.stats.lastAppliedSeq < lastSeq) mono = false; lastSeq = p.stats.lastAppliedSeq
        if (p.stats.lastRttMs != null) rtts.push(p.stats.lastRttMs)
        if (minute.length < Math.floor((Date.now() - t0) / 60_000)) { minute.push({ min: minute.length + 1, applied: p.applied - s0.applied, missed: p.missed - s0.missed, rLate: p.rLate, rOverflow: p.rOverflow, replies: p.stats.replies - s0.stats.replies, state: p.state }); r.minute = minute; out.stages.long = r; save() }
        await sleep(100)
      }
      const s1 = await probe(page), gaps = marks.slice(1).map((t, i) => t - marks[i]).sort((a, b) => a - b), q = (xs, f) => xs.length ? Math.round(xs[Math.min(xs.length - 1, Math.floor(xs.length * f))] * 10) / 10 : null
      rtts.sort((a, b) => a - b)
      r.wallSec = Math.round((Date.now() - t0) / 100) / 10
      r.audio = { stateAfter: s1.state, applied: s1.applied - s0.applied, missed: s1.missed - s0.missed, rMissed: s1.rMissed, rLate: s1.rLate, rOverflow: s1.rOverflow }
      r.link = { replies: s1.stats.replies - s0.stats.replies, coalesced: s1.stats.coalesced - s0.stats.coalesced, staleDropped: s1.stats.staleDropped, lateTimedOut: s1.stats.lateTimedOut, errors: s1.stats.errors, seqMonotonic: mono, rttP50: q(rtts, 0.5), rttP95: q(rtts, 0.95), rttMax: q(rtts, 1), replyGapP50: q(gaps, 0.5), replyGapP95: q(gaps, 0.95), replyGapMax: q(gaps, 1), replyGapNote: '100ms 표본 간격으로 본 값' }
      r.heap = await page.evaluate(() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e5) / 10 : null)
      await stop(page)
      r.pageErrors = errors
    } finally { await closeApp(app) }
    return r
  },
  // CW-207을 키트 도구 그대로(integrations\win-kit\port.ps1 -Hold / -Impostor): out\port-*.json을 판정 도구(win-verdict.ts)가 읽음
  async port2(dir) {
    const r = {}, kit = join(ROOT, 'integrations', 'win-kit', 'port.ps1')
    for (const d of ['out']) mkdirSync(join(dir, d), { recursive: true })
    const hold = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', kit, '-Work', dir, '-Hold', '-Seconds', '40'], { stdio: 'ignore', windowsHide: true })
    const holdDone = new Promise((res) => hold.once('exit', (c) => res(c)))
    await sleep(2500)
    const { app, page } = await launch(dir)
    try {
      const notice = async () => (await page.locator('.workstation').innerText().catch(() => '')).split('\n').filter((l) => /받을 수 없어요|다른 프로그램이 쓰고|열 수 없어요/.test(l)).map((l) => l.slice(0, 220))
      await poll(() => deviceLog(dir).filter((l) => l.kind === 'picture-port'), (v) => v?.some((l) => l.ok === false), 30_000, 500)
      r.noticeWhileHeld = await notice()
      r.holdExit = await holdDone; const released = Date.now()
      const ok = await poll(() => deviceLog(dir).filter((l) => l.kind === 'picture-port'), (v) => v?.some((l) => l.ok === true), 30_000, 100)
      r.recoveredWithoutRestart = !!ok?.some((l) => l.ok === true); r.recoverMsAfterHoldExit = r.recoveredWithoutRestart ? Date.now() - released : null
      r.failedAttempts = (ok ?? []).filter((l) => l.ok === false).length
      await sleep(1500); r.noticeAfterRelease = await notice()
      r.impostor = ps(`& '${kit}' -Work '${dir}' -Impostor`).replace(/\s+/g, ' ').slice(0, 300)
      await sleep(1500)
      r.states = deviceLog(dir).filter((l) => l.kind === 'picture-state').map((l) => String(l.state)).slice(-4)
    } finally { await closeApp(app) }
    return r
  },
  // CW-106 · PK-04(Max 몫): 앱의 "Max 실제 구조 · 세부 수정"에서 숫자 값 하나를 바꾸고(→ cw:max-set) 다시 원래 값으로 돌려놓음. Max 창 자체는 안 건드림(시험 패치 사본이 떠 있을 때만 뜻이 있음)
  async max(dir) {
    const r = {}
    const { app, page, errors } = await launch(dir)
    try {
      await randomWork(page); await pin(page); await view(page, '구조'); await sleep(8000)
      const nav = page.getByRole('navigation', { name: '구조 고르기' }), tab = nav.getByRole('button', { name: /^Max 실제 구조/ })
      if (!(await tab.isVisible().catch(() => false))) { r.skipped = 'Max 실제 구조 탭 없음(Max가 앱에 안 이어짐)'; return r }
      await tab.click(); await sleep(2500)
      const nodes = page.locator('.react-flow__node[aria-label^="Max"]'); r.maxNodes = await nodes.count()
      const params = page.locator('.td-params'), tried = []
      let done = false
      for (let i = 0; i < Math.min(r.maxNodes, 60) && !done; i++) {
        const n = nodes.nth(i), label = await n.getAttribute('aria-label')
        await n.click({ timeout: 3000, force: true }).catch(() => {})
        await sleep(250)
        const num = params.locator('input[type="number"]').first()
        if (!(await num.isVisible().catch(() => false))) { if (tried.length < 5) tried.push(`${label}: 고칠 숫자 없음`); continue }
        const name = await num.getAttribute('aria-label'), before = await num.inputValue(), b = Number(before), after = String(Math.abs(b) < 1e-9 ? 1 : Math.round((b + (Math.abs(b) >= 10 ? 1 : 0.1)) * 1000) / 1000)
        const setTo = async (v) => { const el = params.getByRole('spinbutton', { name, exact: true }).first(); await el.fill(v); await el.press('Enter'); await sleep(2500); return { shown: await el.inputValue().catch(() => null), note: (await page.locator('.td-structure [role="status"], .td-structure .note, .td-note').first().innerText({ timeout: 500 }).catch(() => '')).slice(0, 160) } }
        const a = await setTo(after), calls1 = deviceLog(dir).filter((l) => l.kind === 'call' && l.channel === 'cw:max-set')
        const back = await setTo(before), calls2 = deviceLog(dir).filter((l) => l.kind === 'call' && l.channel === 'cw:max-set')
        r.edit = { node: label, param: name, before, after, shownAfter: a.shown, noteAfter: a.note, restoredShown: back.shown, noteRestore: back.note, calls: calls2.map((l) => ({ ok: l.ok, status: l.status ?? null, value: l.target?.value ?? null })), sentAfter: calls1.length, sentRestore: calls2.length - calls1.length }
        done = true
      }
      r.triedWithoutNumber = tried
      r.pageErrors = errors
    } finally { await closeApp(app) }
    return r
  },
  // PK-06(외부 Blender 길 · 되는 만큼): 결과 화면의 Blender 그림을 눌러 고르기(cw:blender-pick)가 답을 주는가. 가림·인스턴스·여러 카메라 장면은 Blender 창을 조작해야 해서 여기서는 못 만듦
  async pick(dir) {
    const r = {}
    const { app, page, errors } = await launch(dir)
    try {
      await randomWork(page); await pin(page); await view(page, '결과'); await sleep(6000)
      const box = await page.evaluate(() => { const c = [...document.querySelectorAll('.workstation canvas, .workstation img')].map((e) => e.getBoundingClientRect()).filter((b) => b.width > 300 && b.height > 200).sort((a, b) => b.width * b.height - a.width * a.height)[0]; return c ? { x: c.left, y: c.top, w: c.width, h: c.height } : null })
      r.picture = box && { w: Math.round(box.w), h: Math.round(box.h) }
      if (!box) { r.skipped = '결과 그림을 못 찾음'; return r }
      for (const [fx, fy] of [[0.5, 0.5], [0.35, 0.55], [0.65, 0.45], [0.5, 0.7], [0.25, 0.3], [0.75, 0.75]]) { await page.mouse.click(box.x + box.w * fx, box.y + box.h * fy); await sleep(1500) }
      const calls = deviceLog(dir).filter((l) => l.kind === 'call' && /pick|analyze/.test(String(l.channel)))
      r.calls = calls.map((l) => ({ channel: l.channel, ok: l.ok, status: l.status ?? null, ms: l.ms, reply: JSON.stringify(l.reply ?? null).slice(0, 160) }))
      r.pickPanel = (await page.locator('.workstation').innerText().catch(() => '')).split('\n').filter((l) => /고른|고르기/.test(l)).slice(0, 6).map((l) => l.slice(0, 120))
      r.pageErrors = errors
    } finally { await closeApp(app) }
    return r
  },
}

for (const name of ONLY) {
  if (!stages[name]) continue
  const dir = join(WORK, name); mkdirSync(dir, { recursive: true })
  const t = Date.now()
  try { out.stages[name] = { ...(await stages[name](dir)), started: new Date(t).toISOString(), tookSec: Math.round((Date.now() - t) / 1000) } }
  catch (e) { out.stages[name] = { ...(out.stages[name] ?? {}), aborted: mask(e.stack ?? e.message).slice(0, 900) } }
  save(); console.log('STAGE', name, out.stages[name].aborted ? 'ABORT' : 'done', Math.round((Date.now() - t) / 1000) + 's')
}
out.finished = new Date().toISOString(); save(); console.log('DONE')
