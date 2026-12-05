/**
 * FX-05 진짜 종단(데스크톱 길): 묶인 앱(Electron · preload webUtils 경로 · file:// · 배포 CSP)에서 WAV 가져오기 → 앱 관리 사본 userData/samples/<sha256>.wav ·
 * 작품에 원래 경로·길이 → 앱을 껐다 켜 작품 파일만 열면 ① 사본에서 저절로 다시 연결 ② 사본이 없으면 원래 경로에서 지문 확인 뒤 다시 들임(사본도 다시 생김)
 * ③ 사본도 없고 원본이 바뀌었으면 정직한 경고(그 트랙만 소리 없음). 원본 바이트는 늘 그대로.
 * + FX-06: 같은 묶인 앱에서 WAV 내보내기가 일꾼 스레드로(화면 줄로 물러나지 않음).
 * 등급: e2e-real-electron(Linux). Windows 배포본·실제 열기 창은 PC 몫.
 */
import { test, expect, _electron, type Page, type ElectronApplication } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))
const REPO = here('../../'), ELECTRON_DIR = process.env.CW_ELECTRON_LINUX_DIR
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex')
function wav(seconds = 0.25, sr = 44100): Buffer {
  const n = Math.round(seconds * sr), b = Buffer.alloc(44 + n * 2)
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22)
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 220 * i) / sr) * 12000 * (1 - i / n)), 44 + i * 2)
  return b
}

let root = '', appDir = '', home = ''
test.beforeAll(() => {
  test.skip(!ELECTRON_DIR, 'CW_ELECTRON_LINUX_DIR(Electron)이 있어야 돎')
  test.setTimeout(300_000)
  root = mkdtempSync(join(tmpdir(), 'cw-sample-real-'))
  appDir = join(root, 'resources', 'app'); home = join(root, 'home')
  mkdirSync(appDir, { recursive: true }); mkdirSync(home)
  for (const f of readdirSync(join(REPO, 'desktop'))) if ((f.endsWith('.cjs') && !f.includes('.test.')) || f === 'package.json') cpSync(join(REPO, 'desktop', f), join(appDir, f))
  execFileSync('npx', ['vite', 'build', '--base', './', '--outDir', join(appDir, 'ui'), '--emptyOutDir'], { cwd: here('../'), stdio: 'pipe' })
  const csp = /^csp = "(.+)"$/m.exec(readFileSync(join(REPO, 'tools', 'package-windows.sh'), 'utf8'))?.[1]
  if (!csp) throw new Error('배포 CSP를 못 읽음')
  const index = join(appDir, 'ui', 'index.html')
  writeFileSync(index, readFileSync(index, 'utf8').replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="${csp}">`))
})
test.afterAll(() => { if (root) rmSync(root, { recursive: true, force: true }) })

async function launch(): Promise<{ app: ElectronApplication; page: Page; errors: string[] }> {
  const app = await _electron.launch({ executablePath: join(ELECTRON_DIR!, 'electron'), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', appDir],
    env: { ...process.env, HOME: home, XDG_CONFIG_HOME: join(home, '.config'), NODE_OPTIONS: '' } as Record<string, string> })
  const page = await app.firstWindow(), errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900) })
  await page.evaluate(() => localStorage.setItem('cw.keepTools.v1', '1')); await page.reload() // 화면 시험과 같게 도구를 늘 보임(사람처럼 마우스를 먼저 움직이지 않으므로)
  await page.getByRole('button', { name: '구조부터 랜덤 생성' }).click()
  const go = page.getByRole('button', { name: '이걸로 시작' }); if (await go.isVisible({ timeout: 5000 }).catch(() => false)) await go.click()
  return { app, page, errors }
}
const openMusic = async (page: Page) => { await page.getByRole('button', { name: '음악', exact: true }).click(); await expect(page.getByRole('region', { name: '음악 편집' })).toBeVisible({ timeout: 20_000 }) }
const music = (page: Page) => page.evaluate(() => { const w = globalThis as unknown as { __cwMusic: { transport: { current: unknown }; sessionSamples: Map<string, unknown>; render: (m: unknown, o: unknown) => { rms: number; missingSamples: string[] } } }; const r = w.__cwMusic.render(w.__cwMusic.transport.current, { files: (h: string) => w.__cwMusic.sessionSamples.get(h) ?? null }); return { rms: r.rms, missing: r.missingSamples.length } })
async function saveBytes(page: Page): Promise<string> { // 저장 창은 Playwright가 못 누름 — 앱이 저장하려고 만든 바로 그 내용(e2e/save.ts와 같은 길)
  await page.evaluate(`(() => { globalThis.__cwSaved = null; const make = URL.createObjectURL.bind(URL); URL.createObjectURL = (b) => { globalThis.__cwSaved = b; return make(b) }; const click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) return; return click.call(this) } })()`)
  await page.getByRole('button', { name: /^저장( •)?$/ }).click()
  await page.waitForFunction('!!globalThis.__cwSaved', undefined, { timeout: 10_000 })
  return await page.evaluate('globalThis.__cwSaved.text()') as string
}
async function openWork(page: Page, file: string) {
  await page.getByLabel('작품 파일 열기').first().setInputFiles(file)
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible({ timeout: 3000 }).catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await page.getByRole('button', { name: '음악', exact: true }).click()
}

const wavsIn = (d: string) => readdirSync(d).filter((f) => f.endsWith('.wav'))
test('FX-05 진짜 종단: WAV 가져오기 → 앱 관리 사본 → 껐다 켜 열기(사본 · 원래 경로 · 둘 다 없음)', async () => {
  test.setTimeout(600_000)
  const srcDir = join(root, 'my-sounds'); mkdirSync(srcDir)
  const src = join(srcDir, 'my-tone.wav') /* 한글 이름 경로는 Playwright(Electron)의 setInputFiles가 change를 안 일으켜 시험에서는 영문 — 한글 이름은 desktop/sample-store.test.cjs가 진짜 파일로 봄 */, bytes = wav(), h = sha(bytes); writeFileSync(src, bytes)
  const work = join(root, 'song.cw.json')
  let managed = ''
  // 1) 가져오기 · 저장
  {
    const { app, page, errors } = await launch()
    try {
      managed = join(await app.evaluate(({ app: a }) => a.getPath('userData')), 'samples')
      await openMusic(page)
      await page.getByLabel('새 트랙 종류').selectOption({ label: '킥(원샷)' }); await page.getByRole('button', { name: '트랙 추가' }).click()
      await page.getByRole('button', { name: /^킥 1번 스텝:/ }).click()
      await page.getByLabel('샘플러(원샷·슬라이스) WAV 가져오기').setInputFiles(src)
      await expect(page.getByLabel('샘플러(원샷·슬라이스) 샘플')).toHaveValue(/^a:/)
      await expect.poll(() => (existsSync(managed) ? wavsIn(managed) : [])).toEqual([`${h}.wav`])
      expect(JSON.parse(readFileSync(join(managed, 'picked.json'), 'utf8'))).toEqual({ [h]: [src] }) // 검토 11-26: 사람이 고른 원래 경로를 앱 데이터에 기억(작품 파일의 경로는 여기 있을 때만 읽음)
      expect(sha(readFileSync(join(managed, `${h}.wav`)))).toBe(h)
      const a = await music(page); expect(a.missing).toBe(0); expect(a.rms).toBeGreaterThan(0.005)
      // FX-06도 같은 묶인 앱(file:// · 배포 CSP)에서: 내보내기 일꾼 스레드가 뜨고(화면 줄로 물러나지 않음) 가져온 샘플이 든 WAV를 만듦 — 저장 창은 건너뜀(e2e/save.ts와 같은 길)
      await page.evaluate(`(() => { globalThis.__cwBlobs = []; const make = URL.createObjectURL.bind(URL); URL.createObjectURL = (b) => { globalThis.__cwBlobs.push(b); return make(b) }; const click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) return; return click.call(this) } })()`)
      await page.getByRole('button', { name: '음악 더 보기' }).click(); await page.getByRole('button', { name: 'WAV 내보내기' }).click()
      await expect(page.locator('.music-note')).toContainText('WAV 내보냄', { timeout: 60_000 })
      await expect(page.locator('.music-note')).not.toContainText('화면 줄에서 그림')
      await expect(page.locator('.music-note')).not.toContainText('없는 샘플')
      await page.getByRole('button', { name: '음악 편집 닫기' }).click(); await page.getByRole('button', { name: '구조', exact: true }).click()
      const text = await saveBytes(page); writeFileSync(work, text)
      const asset = JSON.parse(text).music.assets.find((x: { kind: string }) => x.kind === 'file')
      expect(asset.file).toMatchObject({ name: 'my-tone.wav', sha256: h, path: src }); expect(asset.file.seconds).toBeCloseTo(0.25, 2)
      expect(text).not.toContain('data:audio')
      expect(errors).toEqual([])
    } finally { await app.close().catch(() => {}) }
  }
  // 2) 껐다 켜 작품만 열기 — 사본에서 저절로
  {
    const { app, page } = await launch()
    try {
      await openWork(page, work)
      await expect.poll(async () => (await music(page)).missing, { timeout: 20_000 }).toBe(0)
      await expect(page.getByRole('note').filter({ hasText: '이 세션에 없어요' })).toHaveCount(0)
      await page.screenshot({ path: test.info().outputPath('sample-from-copy.png') })
    } finally { await app.close().catch(() => {}) }
  }
  // 3) 사본을 지움 → 원래 경로에서 지문 확인 뒤 다시 들임(사본도 다시 생김)
  rmSync(join(managed, `${h}.wav`))
  {
    const { app, page } = await launch()
    try {
      await openWork(page, work)
      await expect(page.getByText(/원래 자리에서 지문을 맞춰 보고 다시 들였어요: my-tone\.wav/).first()).toBeVisible({ timeout: 20_000 })
      expect((await music(page)).missing).toBe(0)
      expect(wavsIn(managed)).toEqual([`${h}.wav`])
    } finally { await app.close().catch(() => {}) }
  }
  // 4) 사본도 없고 원본이 바뀜 → 바꿔 연결하지 않고 정직하게 경고(지금 문구 + 까닭)
  rmSync(join(managed, `${h}.wav`)); writeFileSync(src, Buffer.concat([bytes, Buffer.alloc(2)]))
  {
    const { app, page } = await launch()
    try {
      await openWork(page, work)
      await expect(page.getByRole('note').filter({ hasText: /샘플 파일 없음: my-tone\.wav \(원래 자리의 파일이 바뀌었어요/ })).toBeVisible({ timeout: 20_000 })
      expect((await music(page)).missing).toBe(1)
      expect(wavsIn(managed)).toEqual([])
      await page.screenshot({ path: test.info().outputPath('sample-changed.png') })
    } finally { await app.close().catch(() => {}) }
  }
})
