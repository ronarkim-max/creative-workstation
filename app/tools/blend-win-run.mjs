// BLEND-EMBED-01(#112) Windows 실기기 종단 — 묶인 Windows 배포본(Renat Table.exe + resources\blender\blender.exe)에 대고
// `app/e2e/blend-embed-real.spec.ts`와 같은 순서를 돈다(사용자 원문 2026-11-17 08:52: "가져오기 → 내부 노드 편집 → 음악과 양방향 연결 →
// Undo → 저장·재열기 → 최종 렌더까지 검증해줘. 3D 계산이 늦어져도 오디오가 계속 도는지 확인").
// 등급: 실제 Windows · 실제 배포 exe · 실제 묶인 Blender · 실제 GPU · 실제 음악 엔진. 조작은 playwright-core(_electron)로 화면 단추를 누름.
// 시험이 대신하는 것은 운영체제 저장·열기 창의 답뿐(e2e와 같음). Linux e2e의 "평가마다 +1500ms" 껍데기는 묶인 exe 길에는 못 끼움 —
// 여기서는 **재생 중에 진짜 최종 렌더**를 돌려(같은 실행기가 렌더에 묶여 평가가 밀림) 그동안의 오디오 놓침을 잰다.
// 쓰기(Windows): node blend-win-run.mjs --pw <playwright-core 폴더> --exe <Renat Table.exe> --work <새 시험 폴더> --assets <gn-a/b.blend · test-gn-scene.blend · blend-ref-iife.js 폴더>
// 설치·관리자 권한·레지스트리 없음. 별도 프로필(--user-data-dir)·시험 라이브러리. 결과: <work>\blend-win-result.json(경로의 사용자 이름은 가림).
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const arg = (k) => { const i = process.argv.indexOf(`--${k}`); if (i < 0 || !process.argv[i + 1]) throw new Error(`--${k} 필요`); return process.argv[i + 1] }
const PW = arg('pw'), EXE = arg('exe'), WORK = arg('work'), ASSETS = arg('assets')
const { _electron } = createRequire(import.meta.url)(PW)
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex')
const mask = (s) => String(s).replace(/([A-Za-z]:\\Users\\)[^\\"']+/gi, '$1<user>')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const out = { kind: 'blend-win-run', started: new Date().toISOString(), exe: mask(EXE), checks: [], stages: {} }
const save = () => writeFileSync(join(WORK, 'blend-win-result.json'), JSON.stringify(out, null, 1))
const check = (name, ok, detail) => { out.checks.push({ name, ok: !!ok, ...(detail === undefined ? {} : { detail }) }); console.log(ok ? 'ok  ' : 'FAIL', name, detail === undefined ? '' : JSON.stringify(detail)); save(); return !!ok }
const must = (name, ok, detail) => { if (!check(name, ok, detail)) throw new Error(`멈춤: ${name}`) }
async function poll(fn, ok, timeout = 30_000, every = 200) { const t = Date.now(); let v; for (;;) { try { v = await fn() } catch { v = undefined } if (ok(v)) return v; if (Date.now() - t > timeout) return v; await sleep(every) } }
const ps = (cmd) => { try { return execFileSync('powershell', ['-NoProfile', '-Command', cmd], { encoding: 'utf8', timeout: 30_000 }) } catch (e) { return `ERR ${e.message}` } }

mkdirSync(WORK, { recursive: true })
for (const d of ['profile', 'library', 'out', 'my-files']) mkdirSync(join(WORK, d), { recursive: true })
const ROOT = dirname(EXE), bundled = join(ROOT, 'resources', 'blender', 'blender.exe')
const exampleFile = join(ASSETS, 'test-gn-scene.blend') // 시험 자산(배포본에는 예제 장면이 없음) — 데스크톱에 CW_TEST_BLEND로 알림
const userBlenderCfg = join(process.env.APPDATA ?? '', 'Blender Foundation', 'Blender', '5.3')
out.bundledBlenderExists = existsSync(bundled)
out.userBlender53ConfigBefore = existsSync(userBlenderCfg)

let app, page
async function launch() {
  app = await _electron.launch({ executablePath: EXE, args: [`--user-data-dir=${join(WORK, 'profile')}`, '--autoplay-policy=no-user-gesture-required'],
    env: { ...process.env, CW_DEVICE_LOG: join(WORK, 'out'), CW_WIN_KIT_LIBRARY: join(WORK, 'library'), CW_TEST_BLEND: exampleFile }, timeout: 90_000 })
  page = await app.firstWindow()
  if (await page.evaluate(() => localStorage.getItem('cw.testScenes.v1')) !== '1') { await page.evaluate(() => localStorage.setItem('cw.testScenes.v1', '1')); await page.reload() } // 시험 장면 입구(사용자 목록에 없음)
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w?.setContentSize(1440, 900); w?.show(); w?.focus() })
  page.on('pageerror', (e) => { (out.pageErrors ??= []).push(mask(e.message)) })
}
const stage = () => page.locator('section.blend-stage')
const hash = async () => await stage().getAttribute('data-blend-mesh-hash')
async function evalAfter(seq) {
  await poll(() => stage().getAttribute('data-blend-eval'), (v) => v && v !== seq, 30_000)
  await poll(() => stage().getAttribute('data-blend-state'), (v) => v === 'ready', 30_000)
  return await stage().getAttribute('data-blend-eval')
}
const area = async () => Number(/면적 ([\d.]+)/.exec(await page.getByRole('status', { name: '3D에서 실제로 계산한 값' }).innerText())[1])
const probe = () => page.evaluate(() => {
  const g = globalThis, t = g.__cwMusic.transport, v = g.__cwBlendLink.now()
  const fm = (m) => m?.tracks.flatMap((x) => x.chain).find((x) => x.type === 'fm')?.params.index
  const rep = t.report ?? {}
  return { state: t.state, applied: t.applied.length, missed: t.missed.length, reportMissed: rep.missed ?? -1, reportLate: rep.late ?? null, reportOverflow: rep.overflow ?? rep.overflowed ?? null, reportKeys: Object.keys(rep), load: t.health?.().load ?? null,
    fm: fm(t.current), running: v.running, inputs: Object.values(v.inputs), outputs: Object.values(v.outputs), stats: v.stats, now: performance.now() }
})
const blenderProcs = () => {
  const raw = ps("Get-CimInstance Win32_Process -Filter \"Name='blender.exe'\" | ForEach-Object { $p = Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue; [pscustomobject]@{ pid = $_.ProcessId; parent = $_.ParentProcessId; path = $_.ExecutablePath; cmd = $_.CommandLine; window = [int64]$p.MainWindowHandle; title = $p.MainWindowTitle } } | ConvertTo-Json -Compress")
  try { const j = JSON.parse(raw || '[]'); return (Array.isArray(j) ? j : [j]) } catch { return [{ error: mask(raw).slice(0, 300) }] }
}

try {
  must('묶인 blender.exe가 배포 폴더 안에 있음', out.bundledBlenderExists)
  const exampleSha = sha(exampleFile); out.exampleSha = exampleSha
  const procsBefore = blenderProcs()
  out.blenderProcsBefore = procsBefore.map((p) => ({ pid: p.pid, path: mask(p.path), window: p.window }))
  await launch()
  const mainPid = await app.evaluate(() => process.pid)

  // 1) 시작 카드 시험 장면 → 첫 메시
  const exampleBtn = page.getByRole('button', { name: '내장 Blender 시험 장면' })
  must('시작 카드 시험 장면 단추가 켜짐(내장 Blender를 찾음)', await poll(() => exampleBtn.isEnabled(), (v) => v === true, 60_000))
  const t0 = Date.now()
  await exampleBtn.click()
  must('예제 → 첫 메시(ready)', (await poll(() => stage().getAttribute('data-blend-state'), (v) => v === 'ready', 180_000)) === 'ready')
  out.stages.bootToFirstMeshMs = Date.now() - t0
  const userData = await app.evaluate(({ app: a }) => a.getPath('userData'))
  const managed = join(userData, 'blend-scenes')
  check('앱 관리 사본 = 예제 지문 하나', JSON.stringify(readdirSync(managed).filter((f) => f.endsWith('.blend'))) === JSON.stringify([`${exampleSha}.blend`]) && sha(join(managed, `${exampleSha}.blend`)) === exampleSha)
  check('프로필이 시험 폴더 안(사용자 프로필 아님)', userData.toLowerCase().startsWith(join(WORK, 'profile').toLowerCase()))
  // 어느 blender.exe가 도는가
  const procs = blenderProcs(), ours = procs.filter((p) => !procsBefore.some((b) => b.pid === p.pid))
  out.blenderProcsOurs = ours.map((p) => ({ pid: p.pid, parent: p.parent, parentIsApp: p.parent === mainPid, path: mask(p.path), cmd: mask(p.cmd), window: p.window, title: p.title ?? '' }))
  check('새로 뜬 blender.exe는 전부 배포 폴더 안 것(설치된 Blender 아님)', ours.length > 0 && ours.every((p) => String(p.path).toLowerCase() === bundled.toLowerCase()), out.blenderProcsOurs.map((p) => p.path))
  check('묶인 Blender에 창 없음(--background)', ours.length > 0 && ours.every((p) => p.window === 0 && /--background/.test(String(p.cmd))))
  check('공장 설정 · 파일 안 Python 자동 실행 끔', ours.length > 0 && ours.every((p) => /--factory-startup/.test(String(p.cmd)) && /--disable-autoexec/.test(String(p.cmd))))
  let seq = await stage().getAttribute('data-blend-eval')
  const h0 = await hash()
  const statusText = await stage().getByRole('status').first().innerText()
  out.stages.evalMsFirst = Number(/실제 평가 ([\d.]+)ms/.exec(statusText)?.[1] ?? NaN)

  // 2) 뷰포트 물체 클릭 → 세부 수정 → 실제 GN 그룹
  const vp = page.getByTestId('blend-viewport'), box = await vp.boundingBox()
  let picked = false
  for (const [fx, fy] of [[0.5, 0.5], [0.45, 0.55], [0.55, 0.45], [0.4, 0.6], [0.6, 0.4], [0.5, 0.6], [0.5, 0.4]]) {
    await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy)
    if (await stage().getByText('고른 물체: Branches').isVisible().catch(() => false)) { picked = true; break }
  }
  must('뷰포트에서 실제 메시를 눌러 물체(Branches)를 고름', picked)
  await stage().getByRole('button', { name: '세부 수정' }).click()
  let gn = page.getByRole('region', { name: '내장 Blender Geometry Nodes 편집' })
  must('실제 Geometry Nodes 그룹(CW_Branches) 내부가 열림', (await poll(() => gn.getAttribute('data-blend-group'), (v) => v === 'CW_Branches', 30_000)) === 'CW_Branches')
  const gnText = await gn.innerText()
  out.stages.blenderVersionShown = /Blender (\d+\.\d+(?:\.\d+)?)/.exec(gnText)?.[1] ?? null
  check('원본 지문 같음 표시', gnText.includes('원본 지문 같음'))
  check('노드 12개', (await gn.locator('[data-gn-node]').count()) === 12, await gn.locator('[data-gn-node]').count())
  const a0 = await area(); out.stages.area0 = a0

  // 3) 노드 값 바꾸기
  const depth = gn.getByRole('spinbutton', { name: 'Leaf Depth' })
  check('Leaf Depth 처음 값 2', (await depth.inputValue()) === '2')
  await depth.fill('5'); await depth.press('Enter')
  seq = await evalAfter(seq)
  const h1 = await hash(), a1 = await area(); out.stages.area1 = a1
  must('노드 값(Leaf Depth 2→5) → 메시·면적이 달라짐', h1 !== h0 && a1 > a0 * 1.3, { a0, a1 })
  // 4) 소켓 연결 끊기
  await gn.getByRole('button', { name: '끊기 Lift · Vector → SetPosition · Offset' }).click()
  seq = await evalAfter(seq)
  const h2 = await hash()
  must('소켓 연결 끊기 → 또 달라짐', h2 !== h1 && h2 !== h0)
  check('편집 기록 2', (await gn.innerText()).includes('편집 기록 2'))
  // 5) Undo ×2 · Redo ×2 · Undo(이음 되살림)
  const undo = page.getByRole('button', { name: /^실행 취소/ }).first(), redo = page.getByRole('button', { name: /^다시 실행/ }).first()
  await undo.click(); seq = await evalAfter(seq); const u1 = await hash()
  await undo.click(); seq = await evalAfter(seq); const u2 = await hash(), au = await area()
  await redo.click(); seq = await evalAfter(seq); const r1 = await hash()
  await redo.click(); seq = await evalAfter(seq); const r2 = await hash()
  must('Undo ×2 → 처음 메시 · Redo ×2 → 편집된 메시', u1 === h1 && u2 === h0 && Math.abs(au - a0) < 1e-4 && r1 === h1 && r2 === h2)
  await undo.click(); seq = await evalAfter(seq)
  must('Undo(끊기 되돌림 = 소켓 다시 이음) → Leaf Depth 5 메시', (await hash()) === h1)
  let linksPanel = page.getByRole('region', { name: '내장 Blender 장면과 음악 잇기' })
  check('음악과 잇기 2줄(박 → Spread · 면적 → FM)', (await linksPanel.locator('[data-blend-link]').count()) === 2 && (await linksPanel.innerText()).includes('Branches · Spread') && (await linksPanel.innerText()).includes('Branches 면적'))

  // 6) 시퀀서 재생: 킥 박 → Spread → 면적 → FM 지수
  const musicBtn = page.getByRole('button', { name: '음악', exact: true })
  await musicBtn.click()
  const music = page.getByRole('region', { name: '음악 편집' })
  await music.getByRole('button', { name: '재생' }).click()
  must('재생 뒤 3D로 값이 감(musicSent > 3)', ((await poll(async () => (await probe()).stats?.musicSent ?? 0, (v) => v > 3, 30_000)) ?? 0) > 3)
  const seen = []
  for (let i = 0; i < 40; i++) { const p = await probe(); if (p.fm !== undefined && p.outputs[0]) seen.push({ fm: p.fm, spread: p.inputs[0], measured: p.outputs[0].measured, value: p.outputs[0].value }); await sleep(100) }
  const fms = [...new Set(seen.map((s) => s.fm.toFixed(3)))], spreads = seen.map((s) => s.spread)
  const map = (m) => 1 + 11 * Math.min(1, Math.max(0, (m - 0.5) / 3))
  out.stages.fmSeen = fms.length; out.stages.spreadRange = [Math.min(...spreads), Math.max(...spreads)]; out.stages.areaWhilePlaying = [Math.min(...seen.map((s) => s.measured)), Math.max(...seen.map((s) => s.measured))]
  check('시퀀서 박 → GN 입력(Spread)이 움직임(폭 > 0.3)', Math.max(...spreads) - Math.min(...spreads) > 0.3, out.stages.spreadRange)
  check('3D 계산값(면적) → 신스 FM 지수: 4초 동안 값 4가지 이상', fms.length >= 4, fms.length)
  check('엔진 FM 값 = 실제 평가 면적을 옮긴 값(전부)', seen.length > 0 && seen.every((s) => Math.abs(s.value - map(s.measured)) < 1e-6 && s.fm >= 1 && s.fm <= 12 && s.fm !== 2.5))
  const before = await probe()
  out.stages.rttFastMs = before.stats.lastRttMs; out.stages.reportKeys = before.reportKeys
  check('빠를 때 오디오 놓침 0', before.missed === 0 && before.reportMissed === 0, { missed: before.missed, reportMissed: before.reportMissed })

  // 7) 재생 10초 더(보통 부하) — 기준선
  { const s0 = await probe(); await sleep(10_000); const s1 = await probe()
    out.stages.baseline10s = { applied: s1.applied - s0.applied, missed: s1.missed - s0.missed, reportMissed: s1.reportMissed, reportLate: s1.reportLate, reportOverflow: s1.reportOverflow, replies: s1.stats.replies - s0.stats.replies, coalesced: s1.stats.coalesced - s0.stats.coalesced, rttMs: s1.stats.lastRttMs, load: s1.load, errors: s1.stats.errors }
    check('재생 10초: 놓침 0 · 음 계속 적용', s1.missed === 0 && s1.reportMissed === 0 && s1.applied - s0.applied > 40, out.stages.baseline10s) }
  await music.getByRole('button', { name: '정지' }).click()
  check('멈추면 연주 값을 뗌(FM 2.5 · 잇기 멈춤)', (await poll(async () => (await probe()).fm, (v) => v === 2.5, 15_000)) === 2.5 && (await poll(async () => (await probe()).running, (v) => v === false, 15_000)) === false)
  await music.getByRole('button', { name: '음악 편집 닫기' }).click()

  // 8) 저장 → 앱 끄고 다시 켜 열기
  const saved = join(WORK, 'gn-work.json')
  await app.evaluate(({ session }, p) => { globalThis.__dl = { state: 'none', t0: 0, ms: null }; session.defaultSession.on('will-download', (_e, item) => { item.setSavePath(p); globalThis.__dl = { state: 'progressing', t0: Date.now(), ms: null }; item.once('done', (_e2, state) => { globalThis.__dl = { state, t0: globalThis.__dl.t0, ms: Date.now() - globalThis.__dl.t0 } }) }) }, saved)
  await poll(() => gn.locator('header[role="status"]').getAttribute('data-blend-state'), (v) => v === 'ready', 30_000)
  await poll(() => area(), (v) => Math.abs(v - a1) < 1e-4, 30_000)
  await page.locator('button.save-button').click()
  must('저장 파일이 생김', await poll(() => existsSync(saved), (v) => v === true, 30_000))
  const text = readFileSync(saved, 'utf8'), flat = JSON.stringify(JSON.parse(text))
  check('작품에는 사본 이름만(이 컴퓨터 경로 없음) · 잇기도 저장', flat.includes(`"copy":"${exampleSha}.blend"`) && !/[A-Za-z]:\\\\/.test(text) && !text.includes('Users') && flat.includes('"measure":"area"') && flat.includes('"input":"Spread"'))
  // 내려받기(저장)가 끝난 뒤에 끔 — 1차 실측: 끝나기 전에 앱을 끄면 Chromium이 그 파일을 지움(아래 saveDone에 걸린 시간)
  const dl = await poll(() => app.evaluate(() => globalThis.__dl), (v) => v && v.state !== 'progressing' && v.state !== 'none', 60_000)
  out.stages.saveDone = dl
  check('저장(내려받기)이 completed로 끝남', dl?.state === 'completed' && existsSync(saved), dl)
  await app.close(); app = undefined
  await sleep(1500)
  must('앱을 끈 뒤에도 저장 파일이 남아 있음', existsSync(saved))
  const left = blenderProcs().filter((p) => !procsBefore.some((b) => b.pid === p.pid))
  check('앱을 끄면 묶인 Blender 프로세스도 끝남', left.length === 0, left.map((p) => p.pid))
  await launch()
  gn = page.getByRole('region', { name: '내장 Blender Geometry Nodes 편집' }); linksPanel = page.getByRole('region', { name: '내장 Blender 장면과 음악 잇기' })
  const tOpen = Date.now()
  await page.getByLabel('작품 파일 열기').setInputFiles(saved)
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  must('다시 켜 열기 → ready', (await poll(() => stage().getAttribute('data-blend-state'), (v) => v === 'ready', 180_000)) === 'ready')
  must('다시 연 메시 = 저장 전 메시(편집 기록 다시 적용)', (await poll(() => hash(), (v) => v === h1, 60_000)) === h1)
  out.stages.reopenToMeshMs = Date.now() - tOpen
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: '내장 Blender · Geometry Nodes' }).click()
  await poll(() => gn.innerText(), (v) => v?.includes('편집 기록 1'), 30_000)
  check('다시 연 뒤: 원본 지문 같음 · 편집 기록 1 · Leaf Depth 5 · 잇기 2줄 · 면적 같음', (await gn.innerText()).includes('원본 지문 같음') && (await gn.innerText()).includes('편집 기록 1') && (await gn.getByRole('spinbutton', { name: 'Leaf Depth' }).inputValue()) === '5' && (await linksPanel.locator('[data-blend-link]').count()) === 2 && Math.abs((await area()) - a1) < 1e-4)
  check('예제 원본·사본 지문 그대로', sha(exampleFile) === exampleSha && sha(join(managed, `${exampleSha}.blend`)) === exampleSha)

  // 9) 최종 렌더(조용할 때) — 시간·크기
  const renderOnce = async () => {
    const dir = join(managed, 'renders'), n0 = existsSync(dir) ? readdirSync(dir).length : 0, prev = /렌더 ([\d.]+)ms/.exec(await gn.innerText())?.[1]
    const t = Date.now()
    await gn.getByRole('button', { name: '최종 렌더' }).click()
    return { t, done: async () => { const now = /렌더 ([\d.]+)ms/.exec(await gn.innerText().catch(() => ''))?.[1]; return !!now && (now !== prev || (existsSync(dir) && readdirSync(dir).length > n0)) } }
  }
  { const r = await renderOnce()
    must('최종 렌더가 끝남', await poll(r.done, (v) => v === true, 600_000, 500))
    const img = gn.getByTestId('blend-render')
    await poll(() => img.isVisible(), (v) => v === true, 30_000)
    const dims = await img.evaluate(async (el) => { await el.decode(); return { w: el.naturalWidth, h: el.naturalHeight, data: el.src.startsWith('data:image/png;base64,'), chars: el.src.length } })
    out.stages.render = { ...dims, blenderMs: Number(/렌더 ([\d.]+)ms/.exec(await gn.innerText())[1]), wallMs: Date.now() - r.t, files: readdirSync(join(managed, 'renders')).length }
    check('렌더 그림 960×540 PNG', dims.w === 960 && dims.h === 540 && dims.data && dims.chars > 20_000, out.stages.render) }

  // 9b) 3D가 실제로 바쁠 때(재생 중 최종 렌더 — 같은 실행기라 평가가 렌더 뒤로 밀림)의 오디오
  try {
    await page.getByRole('button', { name: '음악', exact: true }).click()
    const m2 = page.getByRole('region', { name: '음악 편집' })
    await m2.getByRole('button', { name: '재생' }).click()
    await poll(async () => (await probe()).stats?.musicSent ?? 0, (v) => v > 3, 30_000)
    await m2.getByRole('button', { name: '음악 편집 닫기' }).click()
    await sleep(2000)
    const s0 = await probe()
    const r = await renderOnce(), track = []
    let finished = false
    while (Date.now() - r.t < 600_000) { const p = await probe(); track.push({ now: p.now, applied: p.applied, missed: p.missed, seq: p.stats.lastAppliedSeq, rtt: p.stats.lastRttMs }); if (await r.done()) { finished = true; break } await sleep(200) }
    const s1 = await probe(), gaps = track.slice(1).map((t, i) => t.now - track[i].now)
    out.stages.busyRender = { finished, wallMs: Date.now() - r.t, blenderMs: Number(/렌더 ([\d.]+)ms/.exec(await gn.innerText())?.[1] ?? NaN), stateAfter: s1.state, applied: s1.applied - s0.applied, missed: s1.missed - s0.missed, reportMissed: s1.reportMissed, reportLate: s1.reportLate, reportOverflow: s1.reportOverflow,
      replies: s1.stats.replies - s0.stats.replies, coalesced: s1.stats.coalesced - s0.stats.coalesced, maxRttMs: Math.max(...track.map((t) => t.rtt ?? 0)), staleDropped: s1.stats.staleDropped, lateTimedOut: s1.stats.lateTimedOut, errors: s1.stats.errors, load: s1.load,
      uiMaxGapMs: gaps.length ? Math.round(Math.max(...gaps)) : null, seqMonotonic: track.every((t, i) => i === 0 || t.seq >= track[i - 1].seq), samples: track.length }
    check('재생 중 최종 렌더: 오디오가 계속 돎(playing) · 놓침 0 · 음 계속 적용', finished && s1.state === 'playing' && s1.missed - s0.missed === 0 && s1.reportMissed === 0 && s1.applied > s0.applied, out.stages.busyRender)
    check('재생 중 최종 렌더: 음악에 넣은 3D 값의 출처는 늘 더 새 요청', out.stages.busyRender.seqMonotonic)
    await page.getByRole('button', { name: '음악', exact: true }).click()
    await m2.getByRole('button', { name: '정지' }).click()
    await poll(async () => (await probe()).running, (v) => v === false, 15_000)
    await m2.getByRole('button', { name: '음악 편집 닫기' }).click()
  } catch (e) { check('재생 중 최종 렌더 측정', false, mask(e.message).slice(0, 300)) }

  // 10) 사람 .blend 가져오기(시험 자산 gn-a 복사본) — 원본은 읽기만
  const orig = join(WORK, 'my-files', 'gn-a.blend'); cpSync(join(ASSETS, 'gn-a.blend'), orig)
  const origSha = sha(orig), origM = statSync(orig).mtimeMs; out.userFileSha = origSha
  await app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] }) }, orig)
  const row = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
  if (!(await row.isVisible().catch(() => false))) { await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button').first().click(); if (!(await row.isVisible().catch(() => false))) await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click() }
  const tImp = Date.now()
  await row.click()
  must('사람 파일 가져오기 → "가져왔어요"', await poll(() => page.getByText(/가져왔어요/).first().isVisible(), (v) => v === true, 120_000))
  out.stages.importMs = Date.now() - tImp
  check('원본 그대로(sha · 수정 시각 · 폴더에 다른 파일 없음)', sha(orig) === origSha && statSync(orig).mtimeMs === origM && JSON.stringify(readdirSync(join(WORK, 'my-files'))) === JSON.stringify(['gn-a.blend']))
  check('앱 관리 사본 둘(예제 · 가져온 것)', JSON.stringify(readdirSync(managed).filter((f) => f.endsWith('.blend')).sort()) === JSON.stringify([`${exampleSha}.blend`, `${origSha}.blend`].sort()))
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await poll(() => stage().innerText(), (v) => v?.includes('gn-a.blend'), 30_000)
  await poll(() => stage().getAttribute('data-blend-state'), (v) => v === 'ready', 60_000)
  const hA = await hash()
  check('가져온 장면이 결과 화면에(다른 메시)', (await stage().innerText()).includes('gn-a.blend') && !!hA && hA !== h1)
  check('파일 안 Python이 돌지 않음(AUTOEXEC_RAN 물체 없음)', (await stage().getByRole('button', { name: 'AUTOEXEC_RAN' }).count()) === 0)

  // 11) #111 첨부 읽기: gn-a / gn-b → 근거가 다름 · 편집 중인 장면은 그대로
  try {
    const code = readFileSync(join(ASSETS, 'blend-ref-iife.js'), 'utf8')
    const files = { a: [...readFileSync(join(ASSETS, 'gn-a.blend'))], b: [...readFileSync(join(ASSETS, 'gn-b.blend'))] }
    const R = await page.evaluate(async ({ code, files }) => {
      new Function(code)()
      const api = globalThis.__blendRef
      const one = async (name, bytes) => {
        const a = { id: `att-${name}`, name, kind: 'project', format: 'blender', size: bytes.length }
        const t = performance.now()
        const r = await api.analyzeRef(new Blob([new Uint8Array(bytes)]), a, new AbortController().signal, { blend: api.blendReadAttachment })
        return { state: r.state, why: r.why ?? null, ms: performance.now() - t, evidence: (r.evidence ?? []).map((e) => ({ feature: e.feature, grade: e.grade, value: { summary: e.summary, data: e.data } })) }
      }
      return { a: await one('gn-a.blend', files.a), b: await one('gn-b.blend', files.b) }
    }, { code, files })
    const graph = (x) => JSON.stringify(x.evidence.filter((e) => e.feature === 'graph').map((e) => e.value))
    out.stages.refAnalyze = { ms: [Math.round(R.a.ms), Math.round(R.b.ms)], states: [R.a.state, R.b.state], why: [R.a.why, R.b.why].map((w) => w && mask(w)), evidenceCounts: [R.a.evidence.length, R.b.evidence.length] }
    check('#111 첨부 읽기: 두 .blend 모두 읽힘 · 근거가 다름(원뿔 4×4 / 원기둥 6×6)', R.a.state === 'ok' && R.b.state === 'ok' && graph(R.a) !== graph(R.b) && graph(R.a).includes('GeometryNodeMeshCone') && graph(R.b).includes('GeometryNodeMeshCylinder') && graph(R.a).includes('"Vertices X":4') && graph(R.b).includes('"Vertices X":6'), out.stages.refAnalyze)
    check('분석이 편집 중인 장면을 건드리지 않음 · 임시 사본 지움', (await hash()) === hA && readdirSync(join(managed, 'analyze')).length === 0)
  } catch (e) { check('#111 첨부 읽기', false, mask(e.message).slice(0, 300)) }

  out.userBlender53ConfigAfter = existsSync(userBlenderCfg)
  check('사람 Blender 설정 폴더(AppData\\Blender 5.3)를 만들지 않음', out.userBlender53ConfigBefore === out.userBlender53ConfigAfter, { before: out.userBlender53ConfigBefore, after: out.userBlender53ConfigAfter })
  out.gpu = await page.evaluate(() => { try { const c = document.createElement('canvas').getContext('webgl2'); const e = c.getExtension('WEBGL_debug_renderer_info'); return e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : null } catch { return null } })
  check('화면 오류 없음', !(out.pageErrors?.length), out.pageErrors)
} catch (e) {
  out.aborted = mask(e.stack ?? e.message).slice(0, 1500)
  console.log('ABORT', out.aborted)
  try { await page?.screenshot({ path: join(WORK, 'abort.png') }) } catch { /* 화면이 없으면 넘어감 */ }
} finally {
  try { await app?.close() } catch { /* 이미 닫힘 */ }
  out.finished = new Date().toISOString()
  out.pass = out.checks.filter((c) => c.ok).length; out.fail = out.checks.filter((c) => !c.ok).length
  save()
  console.log(`DONE pass ${out.pass} fail ${out.fail}${out.aborted ? ' (중단됨)' : ''}`)
}
