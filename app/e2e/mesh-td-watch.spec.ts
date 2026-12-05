/**
 * FX-19 일부(SURVEY_A_F D-4 · A-03): PC R2·R5 "그물 TD 사건 칸이 '못 봄' — TD에서 spin은 계속 바뀌는데 앱 사건 줄이 '다음 입력에서 관찰'로 안 감".
 * 가짜 TD를 **진짜 TD 다리(integrations/touchdesigner_setup.py `_apply_watch`·`_watch_message`)와 같은 규칙**으로 둔다:
 *  - 지켜보기 요청(tdWatch)은 TD가 **가장 최근에 보낸 구조에 있는 경로만** 받고 나머지는 빼서 목록을 당긴다(빈자리를 남기지 않음).
 *  - 값은 받은 목록 차례대로 매 프레임 보낸다. TD가 다시 켜지면(새 연결) 받은 목록·구조 경로를 잊는다.
 * 재현 ①: TD가 다시 켜져 앱이 '이어짐' 때 지켜보기를 보냈는데 그때 TD는 아직 구조를 안 보냄 → TD가 요청을 다 버림 → 앱은 다시 안 보냄 → spin 값이 영영 안 옴.
 * 재현 ②(앱 목록 앞쪽에 TD 구조에 없는 채널 → TD가 빼고 당겨 보내 spin 자리가 밀림)는 단위 시험 route-watch.test.ts.
 * 등급: e2e-fake(진짜 앱 화면·그물 중계기·사건 장부 · 가짜 TD — 진짜 TD 다리와 같은 받기 규칙을 흉내).
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures.ts'
test.use({ outsideBlender: true })

type W = { __cb: Record<string, (x: unknown) => void>; __td: { paths: Set<string>; watch: { path: string; chan: string }[]; spin: number; requests: number }; __tdS: () => unknown; creativeConnections: unknown }

async function boot(page: Page) {
  await page.addInitScript(() => {
    const w = globalThis as unknown as W
    w.__cb = {}; w.__td = { paths: new Set(), watch: [], spin: 0, requests: 0 }
    const no = () => Promise.reject(new Error('not in this test'))
    // 진짜 preload처럼 듣는 쪽 여럿(마지막 하나만 남기지 않음)
    const subs: Record<string, ((x: unknown) => void)[]> = {}
    const on = (k: string) => (cb: (x: unknown) => void) => { (subs[k] ??= []).push(cb); w.__cb[k] = (x) => subs[k]!.forEach((f) => f(x)); return () => { subs[k] = subs[k]!.filter((f) => f !== cb) } }
    const par = (name: string, value: number) => ({ name, label: name, value, mode: 'constant' })
    const op = (path: string, name: string, extra: Record<string, unknown> = {}) => ({ path, name, type: 'x', family: 'CHOP', x: 0, y: 0, inputs: [], refs: [], pars: [], ...extra })
    w.__tdS = () => ({ v: 1, root: '/cw_probe/out_picture', ops: [op('/cw_probe/motion', 'motion', { chans: ['motion'], pars: [par('const0value', 1)] }), op('/cw_probe/spin', 'spin', { chans: ['motion'], inputs: ['/cw_probe/motion'] })] })
    // 진짜 TD 다리처럼: 구조를 보낼 때 그 경로를 기억(_snapshot_paths) · 지켜보기는 그 안의 것만, 빈자리 없이 당겨서(_apply_watch)
    const sendStructure = () => { const s = w.__tdS() as { ops: { path: string }[] }; w.__td.paths = new Set(s.ops.map((o) => o.path)); w.__cb.ts?.(s) }
    ;(w as unknown as { __sendTdStructure: () => void }).__sendTdStructure = sendStructure
    setInterval(() => { // 매 프레임 값(_watch_message) — spin은 TD 안에서 스스로 계속 돎
      w.__td.spin = (w.__td.spin + 0.013) % 1
      if (w.__td.watch.length) w.__cb.tv?.(w.__td.watch.map((c) => (c.path === '/cw_probe/spin' ? w.__td.spin : c.path === '/cw_probe/motion' ? 1 : null)))
    }, 50)
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      tdWatch: (x: { channels: { path: string; chan: string }[] }) => { w.__td.requests++; w.__td.watch = x.channels.slice(0, 8).filter((c) => w.__td.paths.has(c.path)); return Promise.resolve({ status: 'sent', count: x.channels.length }) },
      onTdValues: on('tv'),
      tdSet: () => Promise.resolve({ status: 'applied' }),
      blenderSet: () => Promise.resolve({ status: 'applied' }),
      startTdPicture: () => Promise.resolve({ status: 'listening' }), stopTdPicture: () => Promise.resolve({}), onTdFrame: on('tf'), onTdStructure: on('ts'),
      startBlenderPicture: () => Promise.resolve({ status: 'listening' }), stopBlenderPicture: () => Promise.resolve({}), onBlenderFrame: on('bf'), onBlenderStructure: on('bs'),
      onBlenderPictureState: on('bps'), onTdPictureState: on('tps'),
    })
  })
  await page.goto('/')
  await page.evaluate(() => { const w = globalThis as unknown as W & { __sendTdStructure: () => void }; w.__cb.tps?.('connected'); w.__sendTdStructure(); w.__cb.bs?.({ v: 1, root: '/CW_Probe', ops: [{ path: '/CW_Probe', name: 'CW_Probe', type: 'x', family: 'OBJ', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'rotation_euler_z', label: 'z', value: 0.5, mode: 'constant' }] }] }) })
  await page.getByRole('button', { name: '네 프로그램 그물 · 서로 움직임' }).click()
}
/** 앱 사건 장부가 spin 받기에서 본 바뀜(사건 수) */
const spinEvents = (page: Page) => page.evaluate(() => (globalThis as unknown as { __cwChain: { chain: { events(): { origin: { kind: string; label: string } }[] } } }).__cwChain.chain.events().filter((e) => e.origin.kind === 'read' && /spin/.test(e.origin.label)).length)

test('FX-19 ① TD가 다시 켜진 뒤 구조보다 먼저 온 지켜보기를 TD가 버려도, 앱이 구조를 받으면 다시 요청해 spin 바뀜을 본다', async ({ page }) => {
  await boot(page)
  await expect.poll(() => spinEvents(page), { timeout: 10_000, message: '처음 연결: spin 바뀜이 앱에 옴' }).toBeGreaterThan(3)
  // TD 다시 켜짐: 받은 목록·구조 경로를 잊음 → '이어짐' 때 앱이 보낸 지켜보기는 구조 전이라 다 버려짐 → 그 뒤 TD가 구조를 보냄
  await page.evaluate(() => { const w = globalThis as unknown as W & { __sendTdStructure: () => void }; w.__td.paths = new Set(); w.__td.watch = []; w.__cb.tps?.('waiting'); w.__cb.tps?.('connected') })
  await page.waitForTimeout(200)
  await page.evaluate(() => { (globalThis as unknown as { __sendTdStructure: () => void }).__sendTdStructure() })
  const before = await spinEvents(page)
  await expect.poll(async () => (await spinEvents(page)) - before, { timeout: 8_000, message: 'TD가 다시 켜진 뒤에도 spin 바뀜이 앱에 옴(다리가 버린 요청을 앱이 다시 보냄)' }).toBeGreaterThan(3)
})
