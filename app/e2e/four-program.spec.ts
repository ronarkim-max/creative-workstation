/**
 * FOUR-01(사용자 2026-11-08 "블렌더·TD·맥스·에이블턴 다 활용해서 하나의 작품"): 가짜 데스크톱이 Live·Max 구조를 보내면
 * 시작 카드 "네 프로그램으로 한 작품"이 받은 실제 구조로 작품을 짓고(Live 값 입력 · Max 계산을 옮긴 식 · 앱 입자·3D·식 소리),
 * 이어지지 않은 TD·Blender는 쓰지 않고 이유를 말하며, 입자 정렬을 Max 규칙 자리(rule_in)에 계속 넣는다(Max가 직접 계산). 실행 취소 한 번이면 빈 작품.
 * 등급: e2e-fake(진짜 프로그램 아님 — 진짜는 CURRENT_STATE 2026-11-08 FOUR-01 실제 PC 확인).
 */
import { expect, test } from './fixtures.ts'

test('네 프로그램 한 작품: 받은 구조만 쓰고, 빠진 것은 이유 · Max 규칙 자리에 값이 흐름 · 실행 취소 한 번', async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __cb: Record<string, (x: unknown) => void>; __calls: unknown[]; creativeConnections: unknown }
    w.__cb = {}; w.__calls = []
    const no = () => Promise.reject(new Error('not in this test'))
    const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startAbleton: () => Promise.resolve({ status: 'listening', port: 7423 }), stopAbleton: () => Promise.resolve({ status: 'stopped' }),
      onAbletonStructure: on('as'), onAbletonValues: on('av'), onAbletonState: on('ast'),
      abletonWatch: (x: unknown) => { w.__calls.push(['watch', x]); return Promise.resolve({ status: 'applied', ranges: [{ lo: 0, hi: 1 }] }) },
      startMax: () => Promise.resolve({ status: 'listening', port: 7424 }), stopMax: () => Promise.resolve({ status: 'stopped' }),
      onMaxStructure: on('ms'), onMaxValues: on('mv'), onMaxState: on('mst'),
      maxSet: (x: unknown) => { w.__calls.push(['max', x]); return Promise.resolve({ status: 'sent' }) },
    })
  })
  await page.goto('/')
  const send = (k: string, x: unknown) => page.evaluate(([k, x]) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb[k as string]!(x), [k, x] as const)
  const par = (name: string, label: string, value: number) => ({ name, label, value, mode: 'constant' })
  await send('ast', 'connected')
  await send('as', { v: 1, root: '/live', ops: [
    { path: '/live/t1/d0', name: 'Producer_Pal', type: 'MxDeviceAudioEffect', family: 'DEVICE', x: 0, y: 0, inputs: [], refs: [], pars: [par('p0', 'live.button', 0)] },
    { path: '/live/r0/d0', name: 'Reverb', type: 'Reverb', family: 'DEVICE', x: 200, y: 0, inputs: [], refs: [], pars: [par('p0', 'Device On', 1), par('p1', 'Predelay', 0.3)] },
  ] })
  await send('mst', 'connected')
  await send('ms', { v: 1, root: '/max', ops: [
    { path: '/max/rule_in', name: 'flonum', type: 'flonum', family: 'BOX', x: 0, y: 0, inputs: [], refs: [], pars: [par('value', '값', 0)] },
    { path: '/max/o16', name: 'scale 0. 1. 48. 84.', type: 'scale', family: 'BOX', x: 0, y: -100, inputs: ['/max/rule_in'], refs: [], pars: [] },
    { path: '/max/o17', name: 'mtof', type: 'mtof', family: 'BOX', x: 0, y: -200, inputs: ['/max/o16'], refs: [], pars: [] },
  ] })
  await page.getByRole('button', { name: '네 프로그램으로 한 작품' }).click()
  const panel = page.getByRole('complementary', { name: '네 프로그램 한 작품' })
  await expect(panel.locator('[data-program=live]')).toContainText('Reverb · Predelay → 입자 무리의 힘')
  await expect(panel.locator('[data-program=max]')).toContainText('scale 0. 1. 48. 84. → mtof')
  await expect(panel.locator('[data-program=td]')).toHaveAttribute('data-used', 'false')
  await expect(panel.locator('[data-program=blender]')).toContainText('안 씀')
  const calls = () => page.evaluate(() => (globalThis as unknown as { __calls: [string, { path?: string; value?: number }][] }).__calls)
  await expect.poll(async () => (await calls()).some(([k]) => k === 'watch')).toBe(true)
  // 입자 정렬이 Max 규칙 자리로 계속 들어감(Max가 같은 계산을 직접 함)
  await expect.poll(async () => (await calls()).filter(([k, x]) => k === 'max' && x.path === '/max/rule_in').length, { timeout: 10_000 }).toBeGreaterThan(2)
  await page.screenshot({ path: 'test-results/four-program.png' })
  const outline = page.getByRole('complementary', { name: '작품 구성' })
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(outline).toContainText('Max 계산: scale 0. 1. 48. 84. → mtof')
  await expect(outline).toContainText('Live 값: Reverb · Predelay')
  await page.getByRole('button', { name: '실행 취소' }).click()
  await expect(outline).not.toContainText('Max 계산')
})
