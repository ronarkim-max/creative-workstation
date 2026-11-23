// WIN-KIT-01 다시 재기(2026-11-18 3차) — 묶인 Windows 실행본에서 "Windows 실측" 단추(화면 점검 · 프레임 10초)를 보기 세 개 × 창 크기 여럿에서 누른다.
// 순서·판정: docs/working/WIN_KIT_20261117.md 9·10번(판정은 app/tools/win-verdict.ts — 이 스크립트는 누르기만 하고 기록은 앱이 CW_DEVICE_LOG에 씀).
// 조작은 playwright-core(_electron)로 화면 단추·Alt+1/2/3(앱의 보기 바꾸기 단축키)를 앱 창에만 보냄. 별도 프로필·시험 라이브러리. 설치·관리자 권한 없음.
// 쓰기(Windows): node win-probe-run.mjs --pw <playwright-core 폴더> --exe <Renat Table.exe> --work <작업 폴더(out\ · profile\ · library\)>
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); if (i < 0 || !process.argv[i + 1]) throw new Error(`--${k} 필요`); return process.argv[i + 1] }
const PW = arg('pw'), EXE = arg('exe'), WORK = arg('work')
const { _electron } = createRequire(import.meta.url)(PW)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
for (const d of ['profile', 'library', 'out']) mkdirSync(join(WORK, d), { recursive: true })
const log = { kind: 'win-probe-run', started: new Date().toISOString(), steps: [] }
const save = () => writeFileSync(join(WORK, 'out', 'win-probe-run.json'), JSON.stringify(log, null, 1))
let app
try {
  app = await _electron.launch({ executablePath: EXE, args: [`--user-data-dir=${join(WORK, 'profile')}`], env: { ...process.env, CW_DEVICE_LOG: join(WORK, 'out'), CW_WIN_KIT_LIBRARY: join(WORK, 'library') }, timeout: 90_000 })
  const page = await app.firstWindow()
  page.on('pageerror', (e) => { (log.pageErrors ??= []).push(e.message.slice(0, 200)) })
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.show(); w.focus() })
  // 작품: 시작 카드의 "구조부터 랜덤 생성"(11-17 실측과 같은 종류의 구조 — 연결선이 많은 화면)
  const VIEW = { 1: '결과', 2: '구조', 3: '나란히' }, toView = async (v) => { await page.getByRole('button', { name: VIEW[v], exact: true }).click({ timeout: 10_000 }) }
  // 결과만 보는 중에는 위 도구 줄이 숨음 — 사용자 설정 '도구 계속 보이기'를 켜고 보기 단추로 바꿈(Alt+숫자는 창 메뉴 단축키라 화면 쪽 키 입력으로는 안 먹음 — 3차 실측)
  await page.getByRole('region', { name: '시작' }).waitFor({ state: 'visible', timeout: 60_000 }).catch(() => {}) // 첫 화면이 그려질 때까지
  const pin = page.getByRole('button', { name: '도구 계속 보이기' }); if (await pin.isVisible().catch(() => false)) { await pin.click(); log.toolbarPinned = true }
  const start = page.getByRole('region', { name: '시작' })
  if (await start.isVisible().catch(() => false)) {
    await start.getByRole('button', { name: '구조부터 랜덤 생성' }).first().click(); await sleep(2500)
    const go = start.getByRole('button', { name: '이걸로 시작' }) // 후보를 보여 준 뒤 사람이 고르는 단추
    if (await go.isVisible().catch(() => false)) await go.click(); else if (await start.isVisible().catch(() => false)) await start.getByRole('button', { name: '시작 카드 닫기' }).click()
    await sleep(1000)
  }
  log.nodes = await page.evaluate(() => document.querySelectorAll('.react-flow__node').length).catch(() => null)
  log.startCardGone = !(await start.isVisible().catch(() => false))
  const openProbe = async () => {
    await toView(2); await sleep(800)
    const b = page.getByRole('button', { name: '화면 점검' })
    if (!(await b.isVisible().catch(() => false))) { await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click({ timeout: 10_000 }); await sleep(400) }
    return (await b.isVisible().catch(() => false))
  }
  log.nodesInStructure = await (async () => { await toView(2); await sleep(1000); return page.evaluate(() => ({ nodes: document.querySelectorAll('.react-flow__node').length, edges: document.querySelectorAll('.react-flow__edge').length })) })().catch(() => null)
  const sizes = [{ name: 'max', max: true }, { name: '1920x1080', w: 1920, h: 1080 }, { name: '960x1000', w: 960, h: 1000 }, { name: '960x700(창 최소 크기 WIN-MIN-01)', w: 960, h: 700 }]
  for (const s of sizes) {
    await app.evaluate(({ BrowserWindow }, s) => { const w = BrowserWindow.getAllWindows()[0]; if (s.max) w.maximize(); else { w.unmaximize(); w.setBounds({ x: 40, y: 40, width: s.w, height: s.h }) } w.focus() }, s)
    await sleep(1500)
    const inner = await page.evaluate(() => ({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio }))
    for (const v of [1, 2, 3]) {
      const ok = await openProbe()
      if (!ok) { log.steps.push({ size: s.name, view: v, probe: 'screen', error: '실측 단추가 안 보임' }); save(); continue }
      await page.getByRole('button', { name: '화면 점검' }).click()
      await toView(v)
      await sleep(4500)
      log.steps.push({ size: s.name, inner, view: v, probe: 'screen', t: new Date().toISOString() }); save()
    }
  }
  // 프레임 10초: 최대화 창에서 결과·구조·나란히, 그리고 결과 보기 한 번 더(두 번째 표본)
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.maximize(); w.focus() })
  await sleep(1500)
  for (const v of [1, 2, 3, 1]) {
    const ok = await openProbe()
    if (!ok) { log.steps.push({ view: v, probe: 'frame', error: '실측 단추가 안 보임' }); save(); continue }
    await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].focus() })
    await page.getByRole('button', { name: '프레임 10초' }).click()
    await toView(v)
    await sleep(15_000)
    log.steps.push({ view: v, probe: 'frame', focused: await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFocused()), t: new Date().toISOString() }); save()
  }
  await sleep(1000)
} catch (e) { log.aborted = String(e.stack ?? e).slice(0, 1200); console.log('ABORT', log.aborted) } finally {
  try { await app?.close() } catch { /* 이미 닫힘 */ }
  log.finished = new Date().toISOString(); save(); console.log('DONE', log.steps.length, log.aborted ? '(중단됨)' : '')
}
