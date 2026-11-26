/**
 * #119-C 다단 연결(VM 몫) — 가짜 데스크톱이 **반응하는** 가짜 TD·Max·Blender(값을 받으면 스스로 계산해 다음 값을 돌려줌)로 여러 앱을 거치는 왕복:
 *   TD spin(입력) → Max rule_in → (Max 계산) freq → Blender 돌기 → (Blender 되읽기) → TD motion(합류: Live 노브 + Blender)
 * 확인: 사건 하나가 단계마다 같은 ID로 이어짐 · 증거(보냄·적용 확인·관찰·되읽기)와 구간 ms · 합류 '더하기'에서 값 없는 Live 때문에 TD 보내기 쉼(이유) ·
 *   '우선순위'로 바꾸면 Blender 길로 보냄 · 게이트 끼우기(열림 안 이어짐 = 닫힘 → 쉼, 0을 안 보냄) · 실행 취소 · Max가 끊기면 Blender 단계 '도달 못 함' ·
 *   지연 끼우기(500 ms만큼 늦게 보냄) · 박마다 보내기(공통 시간표 예약 — 같은 박 = 같은 예약 id).
 * 등급: e2e-fake(진짜 앱 화면·명령·Undo·그물 중계기·공통 시간표 · 가짜 다리 — 진짜 TD·Max는 PC 요청표).
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures.ts'
test.use({ outsideBlender: true })

async function boot(page: Page) {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __cb: Record<string, (x: unknown) => void>; __calls: unknown[]; __max: { down: boolean; applied: boolean }; creativeConnections: unknown }
    w.__cb = {}; w.__calls = []; w.__max = { down: false, applied: true }
    const no = () => Promise.reject(new Error('not in this test'))
    const on = (k: string) => (cb: (x: unknown) => void) => { w.__cb[k] = cb; return () => undefined }
    const par = (name: string, value: number) => ({ name, label: name, value, mode: 'constant' })
    const op = (path: string, name: string, family: string, extra: Record<string, unknown> = {}) => ({ path, name, type: 'x', family, x: 0, y: 0, inputs: [], refs: [], pars: [], ...extra })
    const maxS = (freq: number) => ({ v: 1, root: '/max', ops: [op('/max/rule_in', 'flonum', 'BOX', { pars: [par('value', 0)] }), op('/max/o16', 'scale 0. 1. 48. 84.', 'BOX', { inputs: ['/max/rule_in'] }), op('/max/o17', 'mtof', 'BOX', { inputs: ['/max/o16'] }), op('/max/freq', 'flonum', 'BOX', { inputs: ['/max/o17'], pars: [par('value', freq)] })] })
    const blS = (z: number) => ({ v: 1, root: '/CW_Probe', ops: [op('/CW_Probe', 'CW_Probe', 'OBJ', { pars: [par('rotation_euler_z', z)] })] })
    const later = (f: () => void) => setTimeout(f, 25)
    w.creativeConnections = Object.freeze({
      askLocalAI: no, sendOsc: no, blenderRequest: no,
      startAbleton: () => Promise.resolve({ status: 'listening', port: 7423 }), stopAbleton: () => Promise.resolve({ status: 'stopped' }),
      onAbletonStructure: on('as'), onAbletonValues: on('av'), onAbletonState: on('ast'), onAbletonWatch: on('aw'),
      abletonWatch: () => Promise.resolve({ status: 'applied', ranges: [{ lo: 0, hi: 1 }] }), abletonSet: () => Promise.resolve({ status: 'sent' }),
      startMax: () => Promise.resolve({ status: 'listening', port: 7424 }), stopMax: () => Promise.resolve({ status: 'stopped' }),
      onMaxStructure: on('ms'), onMaxValues: on('mv'), onMaxState: on('mst'),
      // 가짜 Max: rule_in을 받으면 scale → mtof로 freq를 계산해 값(소리 세기, rule_in, freq)을 돌려줌 · 끊김 흉내
      maxSet: (x: { path: string; value: number }) => { w.__calls.push(['max', x, performance.now()]); if (w.__max.down) return Promise.resolve({ status: 'not-connected' })
        if (x.path === '/max/rule_in') later(() => { const f = 440 * 2 ** ((48 + 36 * x.value - 69) / 12); w.__cb.mv?.([0, x.value, f]); w.__cb.ms?.(maxS(f)) })
        return Promise.resolve({ status: w.__max.applied ? 'applied' : 'sent' }) },
      // 가짜 TD: motion을 받으면 spin = (motion · 0.37) 소수 부분을 계산해 채널 값으로 돌려줌
      tdWatch: () => Promise.resolve({ status: 'sent', count: 1 }), onTdValues: on('tv'),
      tdSet: (x: { path: string; value: number }) => { w.__calls.push(['td', x, performance.now()]); if (x.path === '/cw_probe/motion') later(() => w.__cb.tv?.([(x.value * 0.37) % 1])); return Promise.resolve({ status: 'sent' }) },
      // 가짜 Blender: 돌기를 받으면 그 값을 가진 구조를 다시 보냄(되읽기)
      blenderSet: (x: { path: string; value: number }) => { w.__calls.push(['blender', x, performance.now()]); later(() => w.__cb.bs?.(blS(x.value))); return Promise.resolve({ status: 'applied' }) },
      startTdPicture: () => Promise.resolve({ status: 'listening' }), stopTdPicture: () => Promise.resolve({}), onTdFrame: on('tf'), onTdStructure: on('ts'),
      startBlenderPicture: () => Promise.resolve({ status: 'listening' }), stopBlenderPicture: () => Promise.resolve({}), onBlenderFrame: on('bf'), onBlenderStructure: on('bs'),
      onBlenderPictureState: on('bps'), onTdPictureState: on('tps'), // 공통 시간표 실행기가 '이어짐'을 아는 길
    })
    ;(w as unknown as { __maxS: unknown; __blS: unknown }).__maxS = maxS; (w as unknown as { __blS: unknown }).__blS = blS
  })
}
const send = (page: Page, k: string, x: unknown) => page.evaluate(([k, x]) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb[k as string]?.(x), [k, x] as const)
type Call = [string, { path: string; value: number }, number]
const calls = (page: Page) => page.evaluate(() => (globalThis as unknown as { __calls: Call[] }).__calls)

test('#119-C 다단 사건 · 합류 · 게이트 · 끊김 · 지연 · 박 예약 — 가짜 반응 다리', async ({ page }) => {
  test.setTimeout(150_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await boot(page)
  // 사건 장부(__cwChain) — FX-15 2차(Codex FAIL: 합계·'새 사건' 확인은 그 입력값·단계 순서와 묶이지 않았고 장부 200개 넘침에 흔들림):
  // 판정은 **그 입력값으로 보낸 단계**(값 · 보낸 시각 ≥ 보내기 직전 앱 시각)를 찾아 그 사건 안의 단계 순서로 본다. 합계·길이를 세지 않아 오래된 사건이 빠져도 같음.
  type Sv = { program: string; state: string; value: number; sentAt: number }
  type Ev = { id: string; steps: Sv[] }
  const evs = () => page.evaluate(() => (globalThis as unknown as { __cwChain: { chain: { events(): Ev[] } } }).__cwChain.chain.events().map((e) => ({ id: e.id, steps: e.steps.map((x) => ({ program: x.program, state: x.state, value: x.value, sentAt: x.sentAt })) })))
  const appNow = () => page.evaluate(() => performance.now())
  // 그물 바퀴는 시작 때 시각(nowMs)을 잡고 그 바퀴 안에서 들어온 값을 읽음 → 그 값의 단계 sentAt은 보내기 직전 시각보다 한 바퀴(100 ms)까지 앞설 수 있음(실측)
  const TICK = 200
  /** 입력값 v로 prog에 보낸 단계(t0 − 한 바퀴 뒤)가 든 사건과 그 단계 자리 — 없으면 null */
  const boundTo = async (prog: string, v: number, t0: number) => {
    for (const e of (await evs()).reverse()) { const i = e.steps.findIndex((x) => x.program === prog && Math.abs(x.value - v) < 1e-9 && x.sentAt >= t0 - TICK); if (i >= 0) return { ev: e, i } }
    return null
  }
  /** 그 입력값 단계의 상태 + 같은 사건 안에서 그 뒤 단계들(프로그램:상태) — 순서 판정용 */
  const chainOf = async (prog: string, v: number, t0: number) => { const b = await boundTo(prog, v, t0); return b ? { id: b.ev.id, at: `${prog}:${b.ev.steps[b.i]!.state}`, after: b.ev.steps.slice(b.i + 1).map((x) => `${x.program}:${x.state}`), first: b.ev.steps.findIndex((x) => x.program === prog) === b.i } : null }
  /** 줄 화면을 그 사건으로(사람이 '사건 고르기'에서 고름) — 고리가 돌아 새 사건이 와도 그 사건을 보여 줌 */
  const viewEvent = async (id: string) => {
    await expect.poll(() => page.evaluate((id) => {
      const g = (globalThis as unknown as { document: { querySelector(s: string): { querySelectorAll(s: string): ArrayLike<{ textContent: string | null; click(): void }> } | null } }).document.querySelector('[aria-label="사건 고르기"]')
      const b = g && Array.from(g.querySelectorAll('button')).find((x) => (x.textContent ?? '').startsWith(`${id} · `)); if (!b) return false; b.click(); return true
    }, id), { message: `사건 ${id}를 '사건 고르기'에서 고름(최근 6개 안)`, intervals: [20, 50, 100] }).toBe(true)
    await expect(page.getByTestId('chain-origin')).toContainText(`사건 ${id} `)
  }
  /** 고른 것을 풂 = 판을 다시 엶(보기를 구조 → 결과로 — 그물은 앱에서 계속 돎) → 줄은 다시 마지막 사건 */
  const viewLatest = async () => {
    const nav = page.getByRole('navigation', { name: '보기 방식' })
    await nav.getByRole('button', { name: '구조', exact: true }).click(); await expect(page.getByTestId('mesh-chain')).toHaveCount(0)
    await nav.getByRole('button', { name: '결과', exact: true }).click(); await expect(page.getByTestId('mesh-chain')).toBeVisible()
  }
  await page.goto('/')
  const par = (name: string, label: string, value: number) => ({ name, label, value, mode: 'constant' })
  const op = (path: string, name: string, family: string, extra: Record<string, unknown> = {}) => ({ path, name, type: 'x', family, x: 0, y: 0, inputs: [], refs: [], pars: [], ...extra })
  await send(page, 'ast', 'connected')
  await send(page, 'as', { v: 1, root: '/live', ops: [op('/live/r0/d0', 'Reverb', 'DEVICE', { pars: [par('p0', 'Device On', 1), par('p1', 'Predelay', 0.3), par('p2', 'Decay Time', 0.5)] })] })
  await send(page, 'mst', 'connected')
  await page.evaluate(() => { const w = globalThis as unknown as { __cb: Record<string, (x: unknown) => void>; __maxS: (f: number) => unknown; __blS: (z: number) => unknown }; w.__cb.ms!(w.__maxS(220)); w.__cb.bs!(w.__blS(0.5)) })
  await send(page, 'ts', { v: 1, root: '/cw_probe/out_picture', ops: [op('/cw_probe/motion', 'motion', 'CHOP', { chans: ['motion'], pars: [par('const0value', 'Value', 1)] }), op('/cw_probe/spin', 'spin', 'CHOP', { chans: ['motion'], inputs: ['/cw_probe/motion'] })] })
  await page.getByRole('button', { name: '네 프로그램 그물 · 서로 움직임' }).click()
  const panel = page.getByRole('complementary', { name: '네 프로그램 그물' })
  const chain = panel.getByTestId('mesh-chain')
  const row = (prog: string) => chain.locator(`[data-testid="chain-row"][data-program="${prog}"]`)
  await send(page, 'tv', [0.25]) // 첫 값(바뀐 때를 못 봄) — 앱이 이 값을 받아 Max로 보낸 것까지 기다림(FX-15: 300 ms 고정 대신)
  await expect.poll(async () => (await calls(page)).some(([k, x]) => k === 'max' && x.path === '/max/rule_in' && Math.abs(x.value - 0.25) < 1e-9), { timeout: 10_000 }).toBe(true)

  // ① TD에서 값이 바뀜(입력) → Max 계산 → Blender 되읽기: 같은 사건 · 단계마다 증거와 ms · TD 보내기는 합류(더하기)에서 Live 값이 없어 쉼(이유)
  // FX-15: 줄은 '마지막 사건'을 보여 주고, 바쁜 기계에서는 관찰(seen)→다음 사건(freq 되읽기)이 한 번에 그려져 줄이 seen을 한 번도 안 보일 수 있음(관찰자로 실측).
  // 그래서 0.61로 Max에 보낸 단계가 든 사건을 장부에서 찾고(그 뒤 같은 사건에서 Blender가 관찰됨 — 순서), 줄 화면은 그 사건을 골라 단계마다 본다.
  const t1 = await appNow()
  await send(page, 'tv', [0.61])
  await expect.poll(async () => { const c = await chainOf('max', 0.61, t1); return c ? `${c.at}${c.first ? '' : '(첫 Max 단계 아님)'} → ${c.after[0] ?? '없음'}` : '0.61 단계 없음' }, { timeout: 10_000, message: '0.61로 Max에 보낸 단계가 관찰되고(seen) 같은 사건에서 바로 뒤 Blender가 관찰됨' }).toBe('max:seen → blender:seen')
  const ev1 = (await chainOf('max', 0.61, t1))!
  expect([ev1.at, ev1.after[0]]).toEqual(['max:seen', 'blender:seen']) // 한 사건 id가 Max → (바로 다음 단계) Blender로
  await viewEvent(ev1.id)
  await expect(row('max')).toHaveAttribute('data-state', 'seen') // 줄 화면도 그 사건의 단계마다 관찰됨(FX-15 1차에서 빠졌던 확인 — 되살림)
  await expect(row('blender')).toHaveAttribute('data-state', 'seen')
  await expect(row('td')).toHaveAttribute('data-state', 'resting')
  await expect(row('td')).toContainText('값이 안 옴')
  await expect(chain.getByTestId('chain-origin')).toContainText('spin')
  await expect(row('max').getByTestId('chain-spans')).toContainText(/호스트 송신 → 외부 적용: [\d.]+ ms 실측/)
  await expect(row('max').getByTestId('chain-spans')).toContainText('관찰')
  await expect(row('blender').getByTestId('chain-spans')).toContainText('되읽기')
  await page.screenshot({ path: 'test-results/i119-chain-1.png' })
  await viewLatest()

  // ② 합치기를 '우선순위'로(사람이 고름) → 값 없는 Live 연결을 건너뛰고 Blender 길로 TD에 보냄 → 고리가 프로그램을 지나 돎
  const tdBefore = (await calls(page)).filter(([k]) => k === 'td').length
  await row('td').getByRole('combobox', { name: /합치기/ }).selectOption('control-priority')
  await expect.poll(async () => (await calls(page)).filter(([k]) => k === 'td').length, { timeout: 10_000 }).toBeGreaterThan(tdBefore)
  // ③ Max 보내기 앞에 게이트 끼우기 → 열림이 안 이어져 닫힘 → Max로 안 보냄(0도 안 보냄) · 이유
  await row('max').getByRole('button', { name: '게이트 끼우기' }).click()
  await expect(row('max').getByTestId('chain-gate')).toContainText('닫힘', { timeout: 10_000 })
  await page.waitForTimeout(400)
  const mx = (await calls(page)).filter(([k]) => k === 'max').length
  await send(page, 'tv', [0.12]); await page.waitForTimeout(800)
  expect((await calls(page)).filter(([k]) => k === 'max').length).toBe(mx)
  await expect(row('max')).toHaveAttribute('data-state', 'resting')
  await page.screenshot({ path: 'test-results/i119-chain-gate.png' })
  // 실행 취소 한 칸 → 게이트 빠짐 → 다시 보냄
  await page.locator('body').click({ position: { x: 5, y: 5 } })
  await page.keyboard.press('Control+z')
  await expect(row('max').getByTestId('chain-gate')).toHaveCount(0)
  await send(page, 'tv', [0.33])
  await expect.poll(async () => (await calls(page)).filter(([k]) => k === 'max').length, { timeout: 10_000 }).toBeGreaterThan(mx)

  // ④ Max가 끊김 → Max 단계 막힘 · 그 뒤 Blender 단계 '도달 못 함'(조용히 넘기지 않음)
  await page.evaluate(() => { (globalThis as unknown as { __max: { down: boolean } }).__max.down = true })
  // 고리가 멈출 때까지(Max가 막혀 새 단계가 안 생김 — 장부에 1초 넘게 새 단계 없음 · 같은 값 1초 새로고침은 단계가 아님) 기다린 뒤 보냄
  // → 0.47이 도는 사건 중간에 붙지 않고 제 사건의 첫 Max 단계가 됨(줄은 사건마다 첫 단계를 보여 줌)
  await expect.poll(async () => { const now = await appNow(); return (await evs()).every((e) => e.steps.every((x) => now - x.sentAt > 1000)) }, { timeout: 15_000, message: 'Max가 끊긴 뒤 고리가 멈춤(1초 넘게 새 단계 없음)' }).toBe(true)
  const t4 = await appNow()
  await send(page, 'tv', [0.47])
  // FX-15: 줄(마지막 사건)은 끊기기 전에 떠난 값의 늦은 되읽기로 잠깐 'seen'일 수 있음 → 0.47로 Max에 보낸 단계가 막힌 사건을 장부에서 찾아 그 사건을 줄 화면에서 봄
  await expect.poll(async () => { const c = await chainOf('max', 0.47, t4); return c ? `${c.at}${c.first ? '' : '(첫 Max 단계 아님)'}${c.after.some((x) => x.startsWith('blender:')) ? '(그 뒤 Blender로 감)' : ''}` : '0.47 단계 없음' }, { timeout: 10_000, message: '0.47로 Max에 보낸 단계가 막히고(blocked) 그 사건은 Blender로 안 감' }).toBe('max:blocked')
  await viewEvent((await chainOf('max', 0.47, t4))!.id)
  await expect(row('max')).toHaveAttribute('data-state', 'blocked')
  await expect(row('blender')).toHaveAttribute('data-state', 'unreached')
  await expect(row('blender')).toContainText('막힘')
  await page.screenshot({ path: 'test-results/i119-chain-broken.png' })
  await viewLatest()
  await page.evaluate(() => { (globalThis as unknown as { __max: { down: boolean } }).__max.down = false })

  // ⑤ Blender 보내기 앞에 지연 끼우기(기본 500 ms) → 앞 단계 관찰 → Blender 송신까지 500 ms 넘게
  // FX-15: ②부터 '우선순위' 고리가 돌아 새 사건이 쉬지 않고 생김 → 줄은 '마지막 사건'(아직 가는 중)을 보여, 바쁜 기계에선 0.71 사건의 Blender가 관찰된 순간을
  // 줄이 한 번도 안 보일 수 있음(실측: 장부엔 blender:seen, 줄은 waiting/applied만). 그래서 0.71로 Max에 보낸 단계 뒤 같은 사건에서 Blender가 관찰됐는지를 장부에서 찾고 그 사건을 줄에서 봄.
  // 고리가 도는 중이라 가짜 TD가 바로 뒤에 낸 값(motion 되읽기)이 같은 그물 바퀴(100 ms) 안에서 0.71을 덮을 수 있음(앱은 연속값의 최신값을 씀 — 옳은 동작).
  // 그때만(0.71 뒤 25 ms 안팎에 TD가 답한 기록이 있을 때만) 다시 보냄 — 그 밖에 0.71 단계가 없으면 그대로 실패.
  let t5 = 0
  for (let k = 0; k < 4; k++) {
    t5 = await appNow()
    await send(page, 'tv', [0.71])
    const took = await expect.poll(async () => !!(await boundTo('max', 0.71, t5)), { timeout: 2_000 }).toBe(true).then(() => true, () => false)
    if (took) break
    const over = (await calls(page)).some(([k2, , at]) => k2 === 'td' && at + 25 >= t5 - 30)
    expect(over, '0.71이 Max로 안 갔는데 가짜 TD가 그 뒤 덮은 값도 없음').toBe(true)
  }
  await expect.poll(async () => { const c = await chainOf('max', 0.71, t5); return c ? (c.after.includes('blender:seen') ? 'blender:seen 뒤따름' : `${c.id} ${c.at} → ${c.after.join(' ')}`) : '0.71 단계 없음' }, { timeout: 10_000, message: '0.71로 Max에 보낸 뒤 같은 사건에서 Blender 단계가 관찰됨(seen)' }).toBe('blender:seen 뒤따름')
  const ev5 = (await chainOf('max', 0.71, t5))!
  if (ev5.first) { await viewEvent(ev5.id); await expect(row('blender')).toHaveAttribute('data-state', 'seen'); await viewLatest() } // 줄은 사건마다 첫 단계를 보여 줌 — 0.71이 그 사건의 첫 Max 단계일 때만 줄로도 봄
  await row('blender').getByRole('button', { name: '지연 끼우기' }).click()
  await expect(row('blender').getByTestId('chain-delay')).toBeVisible()
  await page.waitForTimeout(1500)
  await send(page, 'tv', [0.05])
  await expect.poll(() => page.evaluate(() => { const c = (globalThis as unknown as { __cwChain: { chain: { events(): { steps: { program: string; appMs?: number }[] }[] } } }).__cwChain.chain; return Math.max(0, ...c.events().flatMap((e) => e.steps).filter((s) => s.program === 'blender').map((s) => s.appMs ?? 0)) }), { timeout: 10_000 }).toBeGreaterThan(450)

  // ⑥ Max·Blender 보내기를 '1박마다'로 → 공통 시간표 예약: 같은 박에 걸린 둘은 같은 예약 id(같은 사건으로 적용) · 가짜 Max가 적용 확인 → 추정 ±ms · 허용 오차 판정
  await send(page, 'bps', 'connected'); await send(page, 'tps', 'connected')
  await row('max').getByRole('combobox', { name: /보내는 때/ }).selectOption('1')
  await row('blender').getByRole('combobox', { name: /보내는 때/ }).selectOption('1')
  for (const v of [0.9, 0.2, 0.55]) { await send(page, 'tv', [v]); await page.waitForTimeout(700) }
  // FX-15 2차: 줄(마지막 사건)은 고리가 돌며 Max 단계 없는 사건으로 바뀌기도 함(실측 1/5) → 첫 Max 단계가 박 예약인 사건을 장부에서 찾아 그 사건을 줄에서 봄
  const schedEv = () => page.evaluate(() => (globalThis as unknown as { __cwChain: { chain: { events(): { id: string; steps: { program: string; sched?: unknown }[] }[] } } }).__cwChain.chain.events().filter((e) => !!e.steps.find((x) => x.program === 'max')?.sched).map((e) => e.id).at(-1) ?? null)
  await expect.poll(schedEv, { timeout: 15_000, message: '첫 Max 단계가 박 예약인 사건이 생김' }).not.toBeNull()
  await viewEvent((await schedEv())!)
  await expect(row('max').getByTestId('chain-spans')).toContainText(/박 [\d.]+ 예약 mesh-b/)
  type St = { program: string; sched?: { requestId: string; beat?: number; status: string; accuracy?: string } }
  const sched = () => page.evaluate(() => (globalThis as unknown as { __cwChain: { chain: { events(): { steps: St[] }[] } } }).__cwChain.chain.events().flatMap((e) => e.steps).filter((s) => !!s.sched))
  await expect.poll(async () => (await sched()).some((s) => s.program === 'max' && s.sched!.status === 'applied' && /추정 ±/.test(s.sched!.accuracy ?? '')), { timeout: 20_000 }).toBe(true)
  // 같은 박 예약에 든 Max·Blender 둘 다 적용 확인(가짜 Blender도 applied) — 같은 예약 id
  await expect.poll(async () => { const xs = (await sched()).filter((s) => s.sched!.status === 'applied'); const ids = (p: string) => new Set(xs.filter((s) => s.program === p).map((s) => s.sched!.requestId)); const b = ids('blender'); return [...ids('max')].some((id) => b.has(id)) }, { timeout: 20_000 }).toBe(true)
  const beats = (await sched()).map((s) => s.sched!.beat!)
  expect(beats.every((b) => Number.isInteger(b))).toBe(true) // 1박마다 = 정수 박에만
  await page.screenshot({ path: 'test-results/i119-chain-beat.png' })
  expect(errors).toEqual([])
})
