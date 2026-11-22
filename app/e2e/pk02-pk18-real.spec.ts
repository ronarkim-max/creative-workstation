/**
 * PK-02 · PK-18(R4 남은 일 3-2 · R4_TALLY 7절 "판정 정리") — **진짜 종단**: 묶인 앱(Electron · preload · file:// · 배포본 CSP) + 진짜 Blender(bpy 사이드카)
 * + 앱의 진짜 MCP 프록시·정책. 모델 답만 가짜(e2e/assets/ai/fake-claude-mcp.cjs — 앱이 붙여 준 MCP로 blender_execute_code를 부름 · 코드는 시험이 짓기마다 줌).
 * PK-02 원문: 짓기 성공 뒤 같은 Result에 새 프레임 · 실패 후 자동 복구 또는 정확한 이유 · 원본 저장 불변 — 기기 키트 3단계: 새 장(File > New)·장면 바꾸기 뒤에도 그림과 구조가 이어진다.
 *   내장 Blender 길의 '새 장' = 시작 카드 '만들게 하기'(새 작품 · 빈 장면) · '장면 바꾸기' = AI가 MCP로 같은 .blend 안 다른 Scene으로 바꿈 · 다른 .blend 가져오기.
 * PK-18 원문: 실패/중단 시 원본 해시와 외부 상태 차이 정직 보고 — 기기 키트 4단계: 짓는 도중 끊김은 '확인 안 됨'·'못 지었어요'로 남고 성공으로 치지 않음 · 다시 짓기 성공.
 *   "짓는 도중"을 맞추려고 **시험 전용 껍데기**(e2e/assets/blend/slow_sidecar.py — 제품·배포본에 없음)가 표시(# cw-slow)가 든 MCP 코드만 늦추고, 시험이 그 사이 실행기를 죽인다.
 * 등급: e2e-real-electron + real-blender(bpy 모듈, Linux) · 모델은 가짜 · Windows blender.exe·진짜 Claude는 PC 몫.
 */
import { test, expect, _electron, type ElectronApplication, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))
const REPO = here('../../'), ELECTRON_DIR = process.env.CW_ELECTRON_LINUX_DIR, BPY = process.env.CW_BLENDER_SIDECAR
const sha = (f: string) => createHash('sha256').update(readFileSync(f)).digest('hex')
let root = '', appDir = '', home = '', cliLog = '', codeFile = '', delayFile = '', wrapper = ''

test.beforeAll(() => {
  test.skip(!ELECTRON_DIR || !BPY, 'CW_ELECTRON_LINUX_DIR(Electron)과 CW_BLENDER_SIDECAR(bpy가 깔린 Python)이 있어야 돎')
  test.setTimeout(300_000)
  root = mkdtempSync(join(tmpdir(), 'cw-pk02-'))
  appDir = join(root, 'resources', 'app'); home = join(root, 'home'); cliLog = join(root, 'cli.log'); codeFile = join(root, 'codes.json'); delayFile = join(root, 'delay-ms.txt')
  mkdirSync(appDir, { recursive: true }); mkdirSync(home)
  for (const f of readdirSync(join(REPO, 'desktop'))) if ((f.endsWith('.cjs') && !f.includes('.test.')) || f === 'package.json') cpSync(join(REPO, 'desktop', f), join(appDir, f))
  cpSync(join(REPO, 'integrations'), join(root, 'integrations'), { recursive: true, filter: (s) => !s.includes('__pycache__') && !s.endsWith('/tests') })
  execFileSync('npx', ['vite', 'build', '--base', './', '--outDir', join(appDir, 'ui'), '--emptyOutDir'], { cwd: here('../'), stdio: 'pipe' })
  const csp = /^csp = "(.+)"$/m.exec(readFileSync(join(REPO, 'tools', 'package-windows.sh'), 'utf8'))?.[1]
  if (!csp) throw new Error('배포 CSP를 못 읽음')
  const index = join(appDir, 'ui', 'index.html')
  writeFileSync(index, readFileSync(index, 'utf8').replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="${csp}">`))
  // 사이드카 = 진짜 bpy Python + 시험 껍데기(진짜 스크립트를 그대로 돌림 · pid를 남기고 '# cw-slow' MCP 코드만 늦춤)
  writeFileSync(delayFile, '0')
  wrapper = join(root, 'bpy-python.sh')
  writeFileSync(wrapper, `#!/bin/bash\nexec "${BPY}" -s "${here('./assets/blend/slow_sidecar.py')}" "$2" "${delayFile}"\n`); chmodSync(wrapper, 0o755)
})
test.afterAll(() => { if (root) rmSync(root, { recursive: true, force: true }) })

async function launch(): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await _electron.launch({ executablePath: join(ELECTRON_DIR!, 'electron'),
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', appDir],
    env: { ...process.env, HOME: home, XDG_CONFIG_HOME: join(home, '.config'), NODE_OPTIONS: '', CW_BLENDER_SIDECAR: wrapper, CW_CLI_CLAUDE: here('./assets/ai/fake-claude-mcp.cjs'), CW_CLI_CODEX: join(root, 'no-codex'), CW_FAKE_CLI_LOG: cliLog, CW_FAKE_MCP_CODE_FILE: codeFile } as Record<string, string> })
  const page = await app.firstWindow()
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900) })
  return { app, page }
}
/** 물체 하나를 짓는 bpy 코드(이미 있으면 다시 짓지 않음 — 동시 부름에서 여러 번 불려도 하나) */
const objCode = (name: string, z: number, sceneExpr = 'bpy.context.scene') => [
  'import bpy, bmesh',
  `if '${name}' not in bpy.data.objects:`,
  `    me = bpy.data.meshes.new('${name}')`,
  '    bm = bmesh.new()',
  '    bmesh.ops.create_cube(bm, size=1.0)',
  '    bm.to_mesh(me)',
  '    bm.free()',
  `    ob = bpy.data.objects.new('${name}', me)`,
  `    ${sceneExpr}.collection.objects.link(ob)`,
  `    ob.location = (0.0, 0.0, ${z})`,
].join('\n')
/** 같은 .blend 안에 새 Scene을 만들어 물체를 두고 그 Scene으로 바꿈(Blender의 장면 목록 바꾸기와 같은 bpy 길) */
const switchSceneCode = (scene: string, obj: string) => [
  'import bpy, bmesh',
  `if '${scene}' not in bpy.data.scenes:`,
  `    sc = bpy.data.scenes.new('${scene}')`,
  '    cam = bpy.context.scene.camera',
  '    if cam is not None:',
  '        sc.collection.objects.link(cam)',
  '        sc.camera = cam',
  `    me = bpy.data.meshes.new('${obj}')`,
  '    bm = bmesh.new()',
  '    bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=0.8)',
  '    bm.to_mesh(me)',
  '    bm.free()',
  `    ob = bpy.data.objects.new('${obj}', me)`,
  '    sc.collection.objects.link(ob)',
  `    bpy.context.window.scene = bpy.data.scenes['${scene}']`,
  "print('scene', bpy.context.scene.name, [o.name for o in bpy.context.scene.objects])",
].join('\n')
const setCodes = (codes: string[]) => writeFileSync(codeFile, JSON.stringify(codes))

const stage = (page: Page) => page.locator('section.blend-stage')
/** 그림: 결과 화면의 내장 Blender 층이 실제 평가 메시로 그리는 물체 이름들 */
const pictureObjects = (page: Page) => stage(page).getByRole('group', { name: '물체 고르기(키보드)' }).getByRole('button').allInnerTexts()
/** 구조: 구조 보기 → 내장 Blender 장면 그래프의 물체 이름들 */
async function structureObjects(page: Page): Promise<string[]> {
  // 결과 화면에서 가만히 있으면 위 도구 줄이 숨음(사람은 마우스를 움직여 다시 봄) — 같은 동작으로 보이게 한 뒤 누름
  const nav = page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: '내장 Blender · Geometry Nodes' })
  for (let i = 0; i < 5 && !(await nav.isVisible().catch(() => false)); i++) {
    await page.mouse.move(700, 10); await page.mouse.move(720, 20)
    await page.getByRole('button', { name: '구조', exact: true }).click()
    await nav.waitFor({ state: 'visible', timeout: 5000 }).catch(() => undefined)
  }
  await nav.click()
  const sg = page.getByRole('region', { name: '내장 Blender 구조 고치기' }).getByTestId('blend-scene-graph')
  await sg.scrollIntoViewIfNeeded()
  return sg.locator('[data-blend-obj]').evaluateAll((els) => els.map((e) => e.getAttribute('data-blend-obj') ?? ''))
}
/** 결과 화면에서 물체를 고르고 '세부 수정'(구조 보기가 그 장면 노드·물체를 붙잡음 — 장면이 바뀐 뒤 옛 장면을 붙잡는지 보려고) */
async function pickInPicture(page: Page, name: string) {
  await toResult(page)
  await stage(page).getByRole('group', { name: '물체 고르기(키보드)' }).getByRole('button', { name, exact: true }).click()
  await stage(page).getByRole('button', { name: '세부 수정' }).click()
}
const toResult = (page: Page) => page.getByRole('button', { name: '결과', exact: true }).click()
/** 사이드카에 지금 열린 사본(데스크톱 관리자 상태) */
const openedNow = (page: Page) => page.evaluate(async () => ((await (globalThis as unknown as { creativeConnections: { blendStatus(): Promise<{ opened: string | null }> } }).creativeConnections.blendStatus()).opened))
const managedDir = () => { const c = join(home, '.config'); const app = readdirSync(c).find((d) => existsSync(join(c, d, 'blend-scenes'))); if (!app) throw new Error('blend-scenes 없음'); return join(c, app, 'blend-scenes') }

/** 시작 카드 '만들게 하기'(처음이면 바로 · 작품이 있으면 명령 검색 '시작 카드 열기' → 새 작품) → 카드가 '지었음'까지 */
async function build(page: Page, ask: string, again: boolean) {
  if (again) {
    await toResult(page)
    await page.getByRole('button', { name: '명령 검색' }).click()
    await page.getByRole('combobox', { name: '명령 검색' }).fill('시작 카드 열기'); await page.keyboard.press('Enter')
  }
  await page.getByLabel('AI에게 만들게 할 작품').fill(ask)
  await page.getByRole('button', { name: '만들게 하기' }).click()
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' })
  if (await dlg.isVisible({ timeout: 3000 }).catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  const card = page.getByRole('region', { name: 'AI 짓기' })
  await expect(card).toContainText(/Claude가 지은|지은 것:/, { timeout: 240_000 })
  await expect.poll(() => card.innerText(), { timeout: 30_000 }).toMatch(/작품에 남김|남기지 못했어요/).catch(() => undefined)
  return card
}

test('PK-02 진짜 종단: 짓기 성공 → 새 장(새 작품·빈 장면) → 같은 .blend 안 장면 바꾸기 → 다른 .blend 가져오기 → 실행 취소 — 그림·구조·열린 사본이 늘 지금 장면', async () => {
  test.setTimeout(600_000)
  const emptyFile = join(root, 'integrations', 'blender-embed', 'examples', 'empty.blend'), emptySha = sha(emptyFile)
  const { app, page } = await launch()
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))

  // ── 1) 첫 짓기: 빈 장면에 PK02_Tower → 그림·구조에 Tower
  setCodes([objCode('PK02_Tower', 1.5)])
  let card = await build(page, '어둠 속의 탑', false)
  await card.getByRole('button', { name: '닫기' }).click()
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready', { timeout: 90_000 })
  await expect.poll(() => pictureObjects(page), { timeout: 60_000 }).toContain('PK02_Tower')
  await expect.poll(() => structureObjects(page), { timeout: 60_000 }).toContain('PK02_Tower')
  await pickInPicture(page, 'PK02_Tower')
  const h1 = (await stage(page).getAttribute('data-blend-mesh-hash'))!

  // ── 2) 새 장: 시작 카드 → 새 작품 · 빈 장면에 PK02_Arch → 그림·구조에 Arch만(Tower 없음)
  setCodes([objCode('PK02_Arch', 0.5)])
  card = await build(page, '낮은 아치', true)
  await card.getByRole('button', { name: '닫기' }).click()
  await toResult(page)
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready', { timeout: 90_000 })
  await expect.poll(() => pictureObjects(page), { timeout: 60_000 }).toContain('PK02_Arch')
  expect(await pictureObjects(page)).not.toContain('PK02_Tower')
  await expect.poll(() => structureObjects(page), { timeout: 60_000 }).toContain('PK02_Arch')
  expect(await structureObjects(page)).not.toContain('PK02_Tower')
  expect(await stage(page).getAttribute('data-blend-mesh-hash')).not.toBe(h1)
  await page.screenshot({ path: test.info().outputPath('pk02-1-new-chapter.png') })

  // ── 3) 장면 바꾸기(같은 .blend 안): AI가 MCP로 새 Scene 'Chapter2'(PK02_Moon)를 만들고 그 Scene으로 → 그림·구조에 Moon만(Arch 없음)
  setCodes([objCode('PK02_Arch2', 0.5), switchSceneCode('Chapter2', 'PK02_Moon')])
  card = await build(page, '달이 뜨는 둘째 장면', true)
  const cardText = await card.innerText()
  await card.getByRole('button', { name: '닫기' }).click()
  await toResult(page)
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready', { timeout: 90_000 })
  await expect.poll(() => pictureObjects(page), { timeout: 60_000 }).toContain('PK02_Moon')
  expect(await pictureObjects(page)).not.toContain('PK02_Arch2')
  await expect.poll(() => structureObjects(page), { timeout: 60_000 }).toContain('PK02_Moon')
  expect(await structureObjects(page)).not.toContain('PK02_Arch2')
  const moonCopy = await openedNow(page)
  expect(moonCopy).toMatch(/^[0-9a-f]{64}\.blend$/); expect(moonCopy).not.toBe(`${emptySha}.blend`) // 떠 둔 새 사본(그 안의 지금 장면 = Chapter2)
  expect(cardText).toContain('3D: AI가 MCP로 고친 장면을 작품에 남김(새 사본)')
  await pickInPicture(page, 'PK02_Moon')

  // ── 4) 다른 .blend 가져오기(사람이 고른 파일 · 원본은 읽기만) → 그림·구조가 gn-a의 Branches(Moon 없음)
  const orig = join(root, 'my-files', 'gn-a.blend'); mkdirSync(join(root, 'my-files')); cpSync(here('./assets/blend/gn-a.blend'), orig)
  const origSha = sha(orig)
  await app.evaluate(({ dialog }, p) => { (dialog as unknown as { showOpenDialog: unknown }).showOpenDialog = async () => ({ canceled: false, filePaths: [p] }) }, orig)
  const row = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
  if (!(await row.isVisible().catch(() => false))) { await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button').first().click(); if (!(await row.isVisible().catch(() => false))) await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click() }
  await row.click()
  await expect(page.getByText(/가져왔어요/)).toBeVisible({ timeout: 60_000 })
  await toResult(page)
  await expect(stage(page)).toContainText('gn-a.blend', { timeout: 30_000 })
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready', { timeout: 60_000 })
  await expect.poll(() => pictureObjects(page), { timeout: 60_000 }).toContain('Branches')
  expect(await pictureObjects(page)).not.toContain('PK02_Moon')
  await expect.poll(() => structureObjects(page), { timeout: 60_000 }).toContain('Branches')
  expect(await structureObjects(page)).not.toContain('PK02_Moon')
  await expect(page.getByRole('region', { name: '내장 Blender Geometry Nodes 편집' })).toHaveAttribute('data-blend-group', /CW_/)
  expect(await openedNow(page)).toBe(`${origSha}.blend`)

  // ── 5) 실행 취소(가져오기를 뺌) → 그림·구조가 다시 Chapter2(Moon) · 사이드카에 열린 사본도 그 장면의 사본(빠진 gn-a가 아님)
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await toResult(page)
  await expect.poll(() => pictureObjects(page), { timeout: 60_000 }).toContain('PK02_Moon')
  await expect.poll(() => structureObjects(page), { timeout: 60_000 }).toContain('PK02_Moon')
  expect(await structureObjects(page)).not.toContain('Branches')
  await expect.poll(() => openedNow(page), { timeout: 60_000 }).toBe(moonCopy)
  await page.screenshot({ path: test.info().outputPath('pk02-2-after-undo.png') })

  // 원본 저장 불변: 배포본 빈 장면 · 처음 사본 · 사람 파일
  const dir = managedDir()
  expect(sha(emptyFile)).toBe(emptySha); expect(sha(join(dir, `${emptySha}.blend`))).toBe(emptySha); expect(sha(orig)).toBe(origSha)
  expect(errors).toEqual([])
  await app.close()
})

test('PK-18 진짜 종단: 짓는 도중 앱 안 Blender 실행기가 끊김 → 성공으로 치지 않고 잃은 것을 말함 · 원본 그대로 · 실행기 되살아남 → 다시 짓기 성공 · 실행 취소', async () => {
  test.setTimeout(600_000)
  const emptyFile = join(root, 'integrations', 'blender-embed', 'examples', 'empty.blend'), emptySha = sha(emptyFile)
  const busy = `${delayFile}.mcp-busy`
  const { app, page } = await launch()
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  // 첫 MCP 코드는 바로 지음(PK18_Tower) · 둘째는 표시(# cw-slow)라 껍데기가 60초 잠 → 그 사이 실행기를 죽임(사람이 Blender를 닫은 것과 같은 끊김)
  setCodes([objCode('PK18_Tower', 1.5), `# cw-slow\n${objCode('PK18_Spire', 3)}`])
  writeFileSync(`${delayFile}.mcp`, '60000'); rmSync(busy, { force: true })
  writeFileSync(cliLog, '') // 이 시험의 부름만(같은 파일의 PK-02가 앞에서 쓴 기록을 섞지 않음)
  await page.getByLabel('AI에게 만들게 할 작품').fill('끊기는 탑')
  await page.getByRole('button', { name: '만들게 하기' }).click()
  await expect.poll(() => existsSync(busy), { timeout: 240_000 }).toBe(true)
  const pid = Number(readFileSync(busy, 'utf8'))
  expect(pid).toBeGreaterThan(1)
  await page.waitForTimeout(500)
  process.kill(pid, 'SIGKILL')
  rmSync(busy, { force: true }); writeFileSync(`${delayFile}.mcp`, '0')
  let card = page.getByRole('region', { name: 'AI 짓기' })
  await expect(card).toContainText(/Claude가 지은|지은 것:|못 지었/, { timeout: 240_000 })
  // 앱별 줄: 첫 코드(PK18_Tower)는 지었지만 실행기가 멈춰 사라짐 → '지었음'이 아니라 못 지음 + 이유(AI의 끝 답 '숨 쉬는 탑'을 믿지 않음)
  await expect(card).toContainText('Blender 실패 — 못 지음', { timeout: 30_000 })
  await expect(card).toContainText('실행기가 멈춰 MCP로 고친 1번이 사라졌어요')
  const text = await card.innerText()
  expect(text).not.toMatch(/Blender 지었음/); expect(text).not.toContain('3D: AI가 MCP로 고친 장면을 작품에 남김')
  const calls = readFileSync(cliLog, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { call?: { result?: { isError?: boolean; content?: { text: string }[] } } }).filter((c) => c.call)
  expect(calls.map((c) => !!c.call!.result?.isError)).toEqual([false, true]) // 첫 코드는 진짜로 지었고 둘째는 실행기 멈춤으로 실패
  expect(calls[1]!.call!.result!.content![0]!.text).toContain('멈춤')
  await page.screenshot({ path: test.info().outputPath('pk18-1-card.png') })
  await card.getByRole('button', { name: '닫기' }).click()
  // 회복: 실행기가 다시 켜져 작품의 사본(빈 장면)을 다시 엶 — 그림·구조는 지금 Blender 그대로(사라진 탑을 그리지 않음) · 원본·사본 그대로
  await toResult(page)
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready', { timeout: 90_000 })
  expect(await pictureObjects(page)).not.toContain('PK18_Tower')
  await expect.poll(() => structureObjects(page), { timeout: 60_000 }).toContain('Camera')
  expect(await structureObjects(page)).not.toContain('PK18_Tower')
  expect(await openedNow(page)).toBe(`${emptySha}.blend`)
  const dir = managedDir()
  expect(sha(emptyFile)).toBe(emptySha); expect(sha(join(dir, `${emptySha}.blend`))).toBe(emptySha)

  // ── 다시 짓기(끊김 없음) → 지었음 · 작품에 남김 · 실행 취소 한 칸 = 탑 없음 · 다시 하기 = 있음
  setCodes([objCode('PK18_Tower', 1.5)])
  card = await build(page, '다시 서는 탑', true)
  const again = await card.innerText()
  expect(again).not.toContain('실행기가 멈춰'); expect(again).toContain('3D: AI가 MCP로 고친 장면을 작품에 남김(새 사본)')
  await card.getByRole('button', { name: '닫기' }).click()
  await toResult(page)
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready', { timeout: 90_000 })
  await expect.poll(() => pictureObjects(page), { timeout: 60_000 }).toContain('PK18_Tower')
  await expect.poll(() => structureObjects(page), { timeout: 60_000 }).toContain('PK18_Tower')
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect.poll(() => structureObjects(page), { timeout: 60_000 }).not.toContain('PK18_Tower')
  await page.getByRole('button', { name: '다시 실행', exact: true }).click()
  await expect.poll(() => structureObjects(page), { timeout: 60_000 }).toContain('PK18_Tower')
  expect(sha(emptyFile)).toBe(emptySha)
  expect(errors).toEqual([])
  await app.close()
})
