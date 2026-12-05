/**
 * AI-BLEND-KEEP-01(R4 남은 일 5번 "AI가 MCP로 고친 Blender 장면이 작품 기록에 안 남음(다시 열면 사라짐)") — **진짜 종단**:
 * 묶인 앱(Electron · preload · file:// · 배포본 CSP) + 진짜 Blender(bpy 사이드카) + 앱의 진짜 MCP 프록시·정책. 모델 답만 가짜:
 * 가짜 Claude CLI(e2e/assets/ai/fake-claude-mcp.cjs)가 앱이 붙여 준 MCP로 blender_execute_code를 불러 장면에 'AI_Tower'를 짓는다.
 * 확인: 시작 화면 '만들게 하기' → 첫 짓기 카드 '작품에 남김' · 장면 구조에 AI_Tower → 실행 취소 한 칸 = AI_Tower 없음(예전 사본) · 다시 하기 = 있음
 *       → 저장 → 앱을 끄고 다시 켜 그 파일 열기 → AI_Tower가 그대로(고치기 전에는 사라졌음) · 저장 파일은 앱 관리 사본 이름만 · 배포본 빈 장면·처음 사본은 그대로.
 * 등급: e2e-real-electron + real-blender(bpy 모듈, Linux) · 모델은 가짜(진짜 Claude는 PC 몫).
 */
import { test, expect, _electron, type ElectronApplication, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))
const REPO = here('../../'), ELECTRON_DIR = process.env.CW_ELECTRON_LINUX_DIR, BPY = process.env.CW_BLENDER_SIDECAR
const sha = (f: string) => createHash('sha256').update(readFileSync(f)).digest('hex')
let root = '', appDir = '', home = '', cliLog = ''

test.beforeAll(() => {
  test.skip(!ELECTRON_DIR || !BPY, 'CW_ELECTRON_LINUX_DIR(Electron)과 CW_BLENDER_SIDECAR(bpy가 깔린 Python)이 있어야 돎')
  test.setTimeout(300_000)
  root = mkdtempSync(join(tmpdir(), 'cw-blend-keep-'))
  appDir = join(root, 'resources', 'app'); home = join(root, 'home'); cliLog = join(root, 'cli.log')
  mkdirSync(appDir, { recursive: true }); mkdirSync(home)
  for (const f of readdirSync(join(REPO, 'desktop'))) if ((f.endsWith('.cjs') && !f.includes('.test.')) || f === 'package.json') cpSync(join(REPO, 'desktop', f), join(appDir, f))
  cpSync(join(REPO, 'integrations'), join(root, 'integrations'), { recursive: true, filter: (s) => !s.includes('__pycache__') && !s.endsWith('/tests') })
  execFileSync('npx', ['vite', 'build', '--base', './', '--outDir', join(appDir, 'ui'), '--emptyOutDir'], { cwd: here('../'), stdio: 'pipe' })
  const csp = /^csp = "(.+)"$/m.exec(readFileSync(join(REPO, 'tools', 'package-windows.sh'), 'utf8'))?.[1]
  if (!csp) throw new Error('배포 CSP를 못 읽음')
  const index = join(appDir, 'ui', 'index.html')
  writeFileSync(index, readFileSync(index, 'utf8').replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="${csp}">`))
})

async function launch(): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await _electron.launch({ executablePath: join(ELECTRON_DIR!, 'electron'),
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', appDir],
    env: { ...process.env, HOME: home, XDG_CONFIG_HOME: join(home, '.config'), NODE_OPTIONS: '', CW_BLENDER_SIDECAR: BPY!, CW_CLI_CLAUDE: here('./assets/ai/fake-claude-mcp.cjs'), CW_CLI_CODEX: join(root, 'no-codex'), CW_FAKE_CLI_LOG: cliLog } as Record<string, string> })
  const page = await app.firstWindow()
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900) })
  return { app, page }
}
const stage = (page: Page) => page.locator('section.blend-stage')
/** 구조 → 내장 Blender 장면 그래프의 물체 이름들 */
async function sceneObjects(page: Page): Promise<string[]> {
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('navigation', { name: '구조 고르기' }).getByRole('button', { name: '내장 Blender · Geometry Nodes' }).click()
  const sg = page.getByRole('region', { name: '내장 Blender 구조 고치기' }).getByTestId('blend-scene-graph')
  await sg.scrollIntoViewIfNeeded()
  return sg.locator('[data-blend-obj]').evaluateAll((els) => els.map((e) => e.getAttribute('data-blend-obj') ?? ''))
}
const managedDir = () => { const c = join(home, '.config'); const app = readdirSync(c).find((d) => existsSync(join(c, d, 'blend-scenes'))); if (!app) throw new Error('blend-scenes 없음'); return join(c, app, 'blend-scenes') }

test('AI-BLEND-KEEP-01 진짜 종단: AI가 MCP로 지은 Blender 물체가 작품에 남음 — 실행 취소 한 칸·다시 하기 · 저장 → 앱 다시 켜 열기 → 그대로', async () => {
  test.setTimeout(420_000)
  const emptyFile = join(root, 'integrations', 'blender-embed', 'examples', 'empty.blend'), emptySha = sha(emptyFile)
  let { app, page } = await launch()
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.getByLabel('AI에게 만들게 할 작품').fill('어둠 속에 서 있는 탑과 낮은 숨')
  await page.getByRole('button', { name: '만들게 하기' }).click()
  const card = page.getByRole('region', { name: 'AI 짓기' })
  await expect(card).toContainText(/Claude가 지은|지은 것:/, { timeout: 240_000 }) // MCP 줄은 마지막 부름 것(동시 부름이면 Blender는 다른 부름) — 지은 것은 아래 CLI 기록과 장면으로
  // 떠 두기가 끝날 때까지(카드 한 줄) — 어느 쪽인지는 맨 끝에서 따짐(고침을 빼고 돌리면 아래 '다시 열기'가 먼저 실패하게)
  await expect.poll(() => card.innerText(), { timeout: 20_000 }).toMatch(/작품에 남김|남기지 못했어요/).catch(() => undefined)
  const cardText = await card.innerText()
  await page.screenshot({ path: test.info().outputPath('keep-0-card.png') })
  const calls = readFileSync(cliLog, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { tools?: string[]; call?: { result?: { isError?: boolean } } })
  expect(calls.some((c) => c.tools?.includes('blender_execute_code'))).toBe(true)
  expect(calls.some((c) => c.call && !c.call.result?.isError)).toBe(true) // 진짜 MCP 길로 진짜 Blender에 지었음
  await card.getByRole('button', { name: '닫기' }).click()
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready', { timeout: 90_000 })
  await expect.poll(() => sceneObjects(page), { timeout: 60_000 }).toContain('AI_Tower')

  // 실행 취소 한 칸 = 떠 두기 전(예전 사본 + 기록) → 장면에 AI_Tower 없음 · 다시 하기 = 있음
  const undo = page.getByRole('button', { name: '실행 취소', exact: true }), redo = page.getByRole('button', { name: '다시 실행', exact: true })
  await undo.click()
  await expect.poll(() => sceneObjects(page), { timeout: 60_000 }).not.toContain('AI_Tower')
  await redo.click()
  await expect.poll(() => sceneObjects(page), { timeout: 60_000 }).toContain('AI_Tower')

  // 저장 → 작품 파일에는 떠 둔 사본 이름(앱 관리 폴더 기준)과 그 전 사본 · 경로 없음
  const saved = join(root, 'keep-work.json')
  await app.evaluate(({ session, dialog }, p) => { session.defaultSession.on('will-download', (_e: unknown, item: { setSavePath(p: string): void }) => { item.setSavePath(p) }); dialog.showSaveDialog = (async () => ({ canceled: false, filePath: p })) as unknown as typeof dialog.showSaveDialog }, saved) // SAVE-WIN-01
  await page.locator('button.save-button').click()
  await expect.poll(() => existsSync(saved), { timeout: 20_000 }).toBe(true)
  const text = readFileSync(saved, 'utf8'); expect(text).not.toContain(root)
  const nodes = Object.values((JSON.parse(text) as { composition: { nodes: Record<string, { blend?: { asset: { copy: string; source: { sha256: string }; kept?: { sha256: string; from: string } }; edits: unknown[] } }> } }).composition.nodes).filter((n) => n.blend)
  expect(nodes).toHaveLength(1)
  const asset = nodes[0]!.blend!.asset, dir = managedDir()
  expect(asset.copy).toMatch(/^[0-9a-f]{64}\.blend$/); expect(asset.kept?.sha256).toBe(asset.copy.slice(0, 64)); expect(asset.source.sha256).toBe(emptySha)
  expect(asset.kept?.from).toBe(`${emptySha}.blend`)
  expect(sha(join(dir, asset.copy))).toBe(asset.kept!.sha256) // 떠 둔 사본 = 그 지문
  expect(sha(join(dir, `${emptySha}.blend`))).toBe(emptySha); expect(sha(emptyFile)).toBe(emptySha) // 처음 사본·배포본 빈 장면은 그대로
  await app.close()

  // 앱을 다시 켜 그 파일 열기 → 새 프로세스의 새 Blender가 떠 둔 사본을 엶 → AI_Tower 그대로
  ;({ app, page } = await launch())
  page.on('pageerror', (e) => errors.push(e.message))
  await page.getByLabel('작품 파일 열기').setInputFiles(saved)
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready', { timeout: 90_000 })
  await expect.poll(() => sceneObjects(page), { timeout: 60_000 }).toContain('AI_Tower')
  await expect(page.getByRole('region', { name: '내장 Blender Geometry Nodes 편집' })).toContainText('원본 지문 같음')
  await page.screenshot({ path: test.info().outputPath('keep-1-reopened.png') })
  expect(cardText).toContain('3D: AI가 MCP로 고친 장면을 작품에 남김(새 사본)')
  expect(errors).toEqual([])
  await app.close()
})
