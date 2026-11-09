/**
 * WIN-BUILD(2026-11-07 사용자 승인): **묶은 Windows 실행본**을 Windows에서 실제로 켜 보는 시험 — 사람이 하던 "받아서 켜 보기"를 GitHub Windows 러너가 한다.
 * 확인: 앱이 묶인 상태로 뜸 · 첫 화면·오류 없음 · 데스크톱 연결 다리(preload)가 있음 · 실제 입자 예제가 돈다(이 실행본의 실제 계산) · 창 크기를 바꿔도 안 깨짐 · 화면 사진.
 * 등급: real-app(Windows 실행본) — 단 TouchDesigner·Blender·Max·소리 장치는 러너에 없어 시험하지 않는다.
 *   CW_EXE=<Creative Workstation.exe 경로> npx playwright test -c e2e-electron/playwright.electron.config.ts
 */
import { _electron as electron, expect, test } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('Windows 실행본: 켜짐 · 첫 화면 · 연결 다리 · 실제 입자 예제 · 오류 없음', async () => {
  const exe = process.env.CW_EXE
  test.skip(!exe, 'CW_EXE가 없음(Windows 작업에서만 돈다)')
  const profile = mkdtempSync(join(tmpdir(), 'cw-smoke-'))
  const app = await electron.launch({ executablePath: exe!, args: [`--user-data-dir=${profile}`], timeout: 60_000 })
  const errors: string[] = []
  try {
    expect(await app.evaluate(({ app: a }) => a.isPackaged)).toBe(true)
    const win = await app.firstWindow()
    win.on('pageerror', (e) => errors.push(e.message))
    // PK-01: 어떤 파일이 막혔는지 알 수 있게 주소도 남김(ERR_BLOCKED_BY_CLIENT는 글만으로는 무엇인지 모름)
    win.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text().slice(0, 300)} @ ${m.location().url.slice(0, 200)}`) })
    win.on('requestfailed', (r) => errors.push(`requestfailed ${r.failure()?.errorText ?? ''} @ ${r.url().slice(0, 200)}`))
    await win.waitForLoadState('domcontentloaded')
    await win.evaluate("localStorage.setItem('cw.keepTools.v1', '1')"); await win.reload() // 도구 계속 보이기(웹 화면 시험과 같은 조건)
    await expect(win.getByText('Creative Workstation').first()).toBeVisible({ timeout: 30_000 })
    expect(await win.evaluate('typeof window.creativeConnections')).toBe('object')
    await win.screenshot({ path: 'test-results/windows-first.png' })
    await win.getByRole('button', { name: '입자 → 소리 예제' }).first().click()
    await expect.poll(() => win.getByTestId('clean-result-canvas').getAttribute('data-sim'), { timeout: 20_000 }).toMatch(/^node-particles-sim:\d/)
    const a = await win.getByTestId('clean-result-canvas').getAttribute('data-sim')
    await expect.poll(() => win.getByTestId('clean-result-canvas').getAttribute('data-sim'), { timeout: 10_000 }).not.toBe(a) // 실제로 계속 계산됨
    // LIB-STORE-Q: 데스크톱 라이브러리는 문서/Creative-Workstation/Library 파일
    await win.getByRole('button', { name: '라이브러리' }).first().click()
    await expect(win.getByTestId('library-where')).toContainText(/Creative-Workstation[\\/]Library/)
    await win.keyboard.press('Escape')
    await win.setViewportSize({ width: 1024, height: 700 })
    await win.getByRole('button', { name: '구조', exact: true }).click()
    await expect(win.locator('.react-flow__node').first()).toBeVisible()
    await win.screenshot({ path: 'test-results/windows-structure.png' })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
