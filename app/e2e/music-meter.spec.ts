/**
 * FX-10(D-C6 · C-05): 월드 박자 3/4 작품에서 음악 편집의 마디 번호(편곡 재생 위치·눈금자 맞춤·스텝 그리드 마디 눈금)와 WAV 내보내기 마디 수가 작품 박자를 따른다.
 * 진짜 Chromium · 앱 화면 · 같은 엔진(renderMusic). 엔진 틱(1박 = 3840)은 그대로 — 마디만 3박.
 */
import { expect, test } from './fixtures.ts'
import { savedProjectBytes } from './save.ts'

test('FX-10 3/4 작품: 편곡 마디.박 · 눈금자 한 칸 = 3박 · 스텝 그리드 마디 눈금 · WAV 마디 수', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const p = JSON.parse((await savedProjectBytes(page)).toString('utf8'))
  p.timeline = { tempo: [{ atBeat: 0, bpm: 120 }], beatsPerBar: 3, loop: null, leader: 'app-result', tempoOwner: 'app' }
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'waltz.v3.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(p)) })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: '킥(원샷)' }); await page.getByRole('button', { name: '트랙 추가' }).click()
  await page.getByRole('button', { name: /^킥 1번 스텝:/ }).click()
  // 스텝 그리드: 1/16 칸 12개 = 3박 = 한 마디 → 13번째 칸에 마디 눈금 '2'
  const cells = page.locator('.music-steps .music-cell')
  await expect(cells.nth(12)).toHaveAttribute('data-bar', 'true'); await expect(cells.nth(12).locator('.seq-ruler')).toHaveText('2')
  await expect(cells.nth(4)).not.toHaveAttribute('data-bar', 'true') // 4/4라면 여기가 마디였음
  // 편곡 눈금자: 마디 맞춤 한 칸 = 3박
  const ruler = page.getByRole('slider', { name: '시간 눈금자' })
  await ruler.focus(); await page.keyboard.press('Home'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight')
  await expect(page.getByLabel('재생 위치', { exact: true })).toHaveText('3.1')
  await expect(ruler).toHaveAttribute('aria-valuenow', '6') // 6박 = 월드 3.1
  await ruler.focus(); await page.keyboard.press('Home')
  // WAV: Bars 2 = 2마디 × 3박 = 3초(120 BPM)
  await page.getByRole('button', { name: '음악 더 보기' }).click()
  await page.getByLabel('마디 수').fill('2')
  await page.getByRole('button', { name: 'WAV 내보내기' }).click()
  await expect(page.locator('.music-note')).toContainText(/1마디부터 2마디\(3박 마디\) 3\.00초/)
})
