/**
 * CW-108·CW-403·CW-404 자동 범위: 진짜 Chromium · 진짜 Web Audio(가짜 출력 장치) · 앱이 쓰는 처리기 묶음.
 * 엔진 상태 줄이 문제 종류를 나눠 보이는지 — 정책(소리 막힘)·부하·음량 안전·메모리·지연(부품별 · 브라우저 보고값/모름 구분) · 장치 실측 없음을 말함.
 * 확인 못 함: 실제 장치 지연·xrun·청취 — 요청 표.
 */
import { expect, test } from './fixtures.ts'

test('@realtime 음악 엔진 상태: 정책·부하·리미터 지연·메모리·브라우저 보고값을 나눠 보임 · 소리가 막히면 바로 "정책"으로', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: '킥(원샷)' })
  await page.getByRole('button', { name: '트랙 추가' }).click()
  for (const i of [1, 5, 9, 13]) await page.getByRole('button', { name: `킥 ${i}번 스텝: 끔` }).click()
  const health = page.getByRole('status', { name: '음악 엔진 상태' })
  await expect(health).toContainText('소리 꺼짐')
  const lim = page.getByLabel('리미터', { exact: true })
  if (!(await lim.isChecked())) await lim.check()
  await page.getByRole('button', { name: '재생' }).click()
  await expect(health).toContainText('소리 켜짐', { timeout: 15_000 })
  await expect.poll(async () => page.evaluate(() => (globalThis as unknown as { __cwMusic: { transport: { applied: unknown[] } } }).__cwMusic.transport.applied.length), { timeout: 15_000 }).toBeGreaterThanOrEqual(4)
  await expect(health).toContainText('부하: 놓침 0')
  await expect(health).toContainText(/마스터 리미터 1\.[45]\d ms/) // 설계값(미리 보기) — 표본률마다 프레임은 다르지만 약 1.5 ms
  await expect(health).toContainText(/처리기 블록 2\.\d\d ms/)
  await expect(health).toContainText(/브라우저 버퍼 (\d+(\.\d+)? ms\(보고\)|모름)/) // 브라우저가 준 값은 "보고", 안 주면 "모름" — 0이라 하지 않음
  await expect(health).toContainText(/지연 추정 ≥/) // 실측이 아니고 귀까지 모르는 몫이 있음
  await expect(health).toContainText('장치 실측(지연·xrun) 없음')
  await expect(health).toContainText(/트루피크 -?[\d.]+ dBTP/)
  await expect(health).not.toContainText('샘플 0.00 MB') // 킥 원샷 PCM을 소리 스레드에 보냄
  // 리미터를 끄면 그 지연 몫이 빠짐
  await lim.uncheck()
  await expect(health).not.toContainText('마스터 리미터', { timeout: 5_000 })
  // 브라우저·장치가 소리를 멈추면(정책 등) 보고가 끊겨도 바로 정직하게
  await page.evaluate(async () => { await (globalThis as unknown as { __cwMusic: { transport: { ctx: { suspend(): Promise<void> } } } }).__cwMusic.transport.ctx.suspend() })
  await expect(health).toContainText('브라우저가 소리를 막음', { timeout: 5_000 })
})
