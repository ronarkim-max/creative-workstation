/**
 * D3 검토 M4 — 마이크 배지가 어느 화면에서도 다른 누를 것을 덮지 않고(겹침 0), 배지 '끄기'는 늘 맨 위(눌림). 등급: e2e(진짜 Chromium · 가짜 장치).
 * 재는 법(검토자 재현 zz-d3-overlap을 판정으로): 배지 상자와 겹치는 누를 수 있는 요소마다 가운데·두 모서리에 elementFromPoint → 배지가 돌아오고 · 배지를 치우면 그 요소가 맨 위면 덮음(스크롤 칸에 잘려 원래 안 보이는 부분은 아님).
 * 화면: 음악 편집 · 결과 · 구조 · 나란히 · 타임라인(월드 타임라인) · 결과 화면 도구 숨김(뜬 배지).
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'

test.use({ launchOptions: { ...(process.env.CW_PW_CHROMIUM ? { executablePath: process.env.CW_PW_CHROMIUM } : {}), args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] } })

const PROBE = `(() => {
  const d = document
  const b = d.querySelector('[data-testid="mic-badge"]'); if (!b) return { covered: ['배지 없음'], offTop: false, inBar: false }
  const br = b.getBoundingClientRect(), covered = []
  for (const el of Array.from(d.querySelectorAll('button, a, input, select, textarea, [role="button"], [role="slider"]'))) {
    if (b.contains(el)) continue
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue
    if (r.right < br.left || r.left > br.right || r.bottom < br.top || r.top > br.bottom) continue
    const pts = [[(r.left + r.right) / 2, (r.top + r.bottom) / 2], [r.left + 2, r.top + 2], [r.right - 2, r.bottom - 2]]
    // 덮음 = 배지를 치우면 그 점에서 이 요소가 맨 위(보이는 자리)인데, 배지가 있으면 배지가 맨 위 — 스크롤 칸 밖으로 잘린(원래 안 보이는) 부분은 세지 않음
    const hid = pts.filter(([x, y]) => { const t = d.elementFromPoint(x, y); if (!t || !b.contains(t)) return false; b.style.visibility = 'hidden'; const u = d.elementFromPoint(x, y); b.style.visibility = ''; return !!u && (u === el || el.contains(u)) }).length
    if (hid) covered.push(el.tagName.toLowerCase() + '[' + (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30) + '] ' + hid + '/3')
  }
  const off = Array.from(b.querySelectorAll('button')).find((x) => x.textContent === '끄기'), o = off.getBoundingClientRect()
  const top = d.elementFromPoint((o.left + o.right) / 2, (o.top + o.bottom) / 2)
  return { covered, offTop: top === off, inBar: b.classList.contains('in-bar') }
})()`
const probe = (page: Page) => page.evaluate(PROBE) as Promise<{ covered: string[]; offTop: boolean; inBar: boolean }>

test('D3 M4: 마이크 배지 — 모든 화면에서 겹침 0 · 끄기는 맨 위', async ({ page }) => {
  test.setTimeout(180_000)
  await page.addInitScript(() => { try { globalThis.localStorage.setItem('cw.keepTools.v1', '0') } catch { /* */ } }) // 결과 화면 몰입(도구 숨김)을 켬 — views.spec과 같은 길
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: 'FM 베이스' }); await page.getByRole('button', { name: '트랙 추가' }).click()
  await page.getByRole('button', { name: 'FM 베이스 Pure Data' }).click()
  const box = page.getByRole('region', { name: 'FM 베이스 Pd 구조' }).getByRole('group', { name: '마이크 입력 모드' })
  await box.getByLabel('마이크 모드').selectOption('live')
  await box.getByRole('button', { name: '마이크 켜기(권한)' }).click()
  await page.getByTestId('mic-badge').waitFor()
  await page.waitForTimeout(300)
  const seen: Record<string, unknown> = {}
  const check = async (name: string) => {
    const r = await probe(page); seen[name] = r
    await page.screenshot({ path: `test-results/mic-badge-${name}.png` })
    expect(r.covered, `${name}: 배지가 덮은 것`).toEqual([])
    expect(r.offTop, `${name}: 끄기가 맨 위`).toBe(true)
  }
  await check('music')
  // 결과 화면에서 도구가 숨으면(가만히 둠) 설명 줄도 숨음 → 뜬 배지 · 그때도 겹침 0
  await page.getByRole('button', { name: '결과', exact: true }).first().click()
  await page.keyboard.press('Escape'); await page.evaluate('document.activeElement && document.activeElement.blur()')
  await page.mouse.move(700, 300); await page.waitForTimeout(4500)
  const hidden = await page.locator('.workstation').getAttribute('data-chrome')
  expect(hidden, '결과 화면 도구 숨김이 실제로 일어나야(뜬 배지 시험)').toBe('off')
  await check('결과-도구숨김')
  expect((await probe(page)).inBar).toBe(false) // 줄이 숨으면 뜬 배지
  for (const v of ['결과', '구조', '나란히', '타임라인']) {
    const btn = page.getByRole('button', { name: v, exact: true }); if (!(await btn.count())) { seen[v] = '화면 단추 없음'; continue }
    await btn.first().click(); await page.waitForTimeout(600)
    await check(v)
  }
  test.info().annotations.push({ type: 'overlap', description: JSON.stringify(seen) })
  // 끄기를 실제로 눌러 꺼짐
  await page.getByTestId('mic-badge').getByRole('button', { name: '끄기' }).click()
  await expect(page.getByTestId('mic-badge')).toHaveCount(0)
})
