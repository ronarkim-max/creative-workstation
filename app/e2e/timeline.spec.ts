import { test, expect } from './fixtures.ts'

/**
 * RESULT-TIMELINE-01(사용자 2026-11-08 "결과 창에 타임라인" · "평소엔 숨김, 필요할 때 나타남"):
 * 기본 결과 화면에는 타임라인이 안 보임 → 결과 아래쪽으로 마우스를 가져가면 나타남 → 시간을 고르면 TD tree_ctrl에 seek·seekid를 보냄,
 * 재생/멈춤은 playing. 작품 시간 표시는 TD가 보낸 tree_clock 값(가짜 시계 아님). TD 구조에 시계가 없으면 타임라인 자체가 없음.
 */
test('RESULT-TIMELINE-01: 평소 숨김 → 아래쪽으로 마우스면 나타남 → 시간 고르기·멈추기가 TD 값으로 · 시계 없으면 안 생김', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __s?: (s: unknown) => void; __v?: (v: unknown) => void; __watch: unknown[]; __sets: unknown[]; creativeConnections: unknown }
    w.__watch = []; w.__sets = []
    const no = () => Promise.reject(new Error('not in this test'))
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startTdPicture: () => Promise.resolve({ status: 'listening', port: 7421 }), stopTdPicture: () => Promise.resolve({ status: 'stopped' }),
      onTdFrame: () => () => undefined, onTdThumb: () => () => undefined,
      onTdStructure: (cb: (s: unknown) => void) => { w.__s = cb; return () => undefined },
      tdWatch: (x: unknown) => { w.__watch.push(x); return Promise.resolve({ status: 'sent', count: 0 }) },
      onTdValues: (cb: (v: unknown) => void) => { w.__v = cb; return () => undefined },
      tdSet: (x: unknown) => { w.__sets.push(x); return Promise.resolve({ status: 'applied' }) },
      blenderSet: no,
    })
  })
  await page.goto('/?start=example')
  const timeline = page.getByRole('group', { name: '작품 시간(타임라인)', includeHidden: true })
  await expect(timeline).toHaveCount(0) // 시계가 없는 TD(또는 TD 없음)에는 타임라인 자체가 없음
  const op = (name: string, type: string, pars: unknown[]) => ({ path: `/cw_probe/${name}`, name, type, family: 'CHOP', x: 0, y: 0, inputs: [], refs: [], pars })
  await page.evaluate((ops) => { (globalThis as unknown as { __s: (s: unknown) => void }).__s({ v: 1, root: '/cw_probe/tree_ctrl', ops }) }, [
    op('tree_ctrl', 'constantCHOP', [['const0name', 'cycle'], ['const0value', 120], ['const3name', 'playing'], ['const3value', 1], ['const4name', 'rate'], ['const4value', 1], ['const5name', 'seek'], ['const6name', 'seekid']].map(([name, value]) => ({ name, label: name, value, mode: 'constant' }))),
    op('tree_clock', 'scriptCHOP', []),
  ])
  await expect(timeline).toHaveAttribute('data-shown', 'false') // 평소에는 숨김(RES-01과 함께)
  await expect(timeline).toHaveAttribute('aria-hidden', 'true')
  const stage = (await page.locator('.result-stage-container').boundingBox())!
  await page.mouse.move(stage.x + stage.width / 2, stage.y + stage.height / 2)
  await expect(timeline).toHaveAttribute('data-shown', 'false') // 가운데는 그대로
  await page.mouse.move(stage.x + stage.width / 2, stage.y + stage.height - 30)
  await expect(timeline).toHaveAttribute('data-shown', 'true')
  // 나타나면 TD의 작품 시간을 지켜보고, TD가 보낸 값으로 표시
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __watch: { channels: unknown[] }[] }).__watch.at(-1))).toEqual({ channels: [{ path: '/cw_probe/tree_clock', chan: 't' }] })
  await page.evaluate(() => (globalThis as unknown as { __v: (v: unknown) => void }).__v([30]))
  await expect(timeline.locator('output')).toHaveText('0:30 / 2:00 · 새싹')
  // 시간 고르기 → seek 다음 seekid
  const slider = timeline.getByRole('slider', { name: '작품 시간' })
  await slider.fill('100'); await slider.blur()
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __sets: { par: string; value: number }[] }).__sets.slice(0, 2))).toEqual([
    { path: '/cw_probe/tree_ctrl', par: 'const5value', value: 100, confirm: true }, { path: '/cw_probe/tree_ctrl', par: 'const6value', value: 1, confirm: true }])
  await expect(timeline.locator('output')).toHaveText('1:40 / 2:00 · 다 자람') // 옮긴 자리(TD가 새 시간을 보낼 때까지 옛 값으로 안 돌아감)
  await page.evaluate(() => (globalThis as unknown as { __v: (v: unknown) => void }).__v([100.4]))
  await expect(timeline.locator('output')).toHaveText('1:40 / 2:00 · 다 자람')
  await timeline.getByRole('button', { name: '작품 시간 멈추기' }).click()
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __sets: unknown[] }).__sets.at(-1))).toEqual({ path: '/cw_probe/tree_ctrl', par: 'const3value', value: 0, confirm: true })
  await expect(timeline.getByRole('button', { name: '작품 시간 재생' })).toBeVisible()
  await page.screenshot({ path: 'test-results/timeline-shown.png' })
})
