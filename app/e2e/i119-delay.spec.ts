/**
 * #119-C 지연 끼우기(그물 Blender 보내기 앞 500 ms) — 사용자 결정 11-27 "코드로: 짧은 입력도 보장 (권장)"(DECISION_REQUESTS 끝 · FC-8 → DEV_CHECKS §19 8차).
 * 지연은 받기 값이 **바뀐 때**를 그 시각과 함께 사건으로 적고, 지연 뒤 같은 순서·간격으로 내보낸다(loop/mesh-delay). 판정을 둘로 나눔(Codex 6차 6 권고):
 *  (가) 유지 입력 — 바뀐 값이 지연보다 오래 이어짐 → 앱 안 시간(앞 관찰 → Blender 송신) > 450 ms(문턱 그대로).
 *  (나) 짧은 펄스 — freq가 **한 바퀴 표본에만** 있는 값(가짜 Max 답을 멈추고 시험이 freq를 직접 넣었다가 그 바퀴가 읽자마자 되돌림):
 *      바쁨: 지연된 송신 때(읽은 뒤 420~820 ms)에 화면 쪽 일감을 막아 바퀴가 건너뜀 — 고치기 전 코드(10 Hz 표본을 늦춰 읽기)는 그 표본을 건너뛰어 펄스를 안 보냄(실패 재현).
 *      안 바쁨: 펄스와 되돌림 사이 간격이 지연 뒤에도 유지됨.
 * 등급: e2e-fake(진짜 앱 화면·그물 중계기·장부 · 가짜 다리).
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures.ts'
import { calls } from './i119-chain-kit.ts'
import { setup } from './i119-chain-setup.ts'
import { cutShort, heldWords, readsOf, type ReadRec } from './chain-match.ts'
test.use({ outsideBlender: true })

type K = Awaited<ReturnType<typeof setup>>
async function withDelay(page: Page, k: K) {
  await k.row('blender').getByRole('button', { name: '지연 끼우기' }).click()
  await expect(k.row('blender').getByTestId('chain-delay')).toBeVisible()
  await expect(k.row('blender').getByTestId('chain-delay')).toContainText('ms')
  await page.waitForTimeout(1500) // 지연 기록이 500 ms 넘게 참
}
const reads = async (page: Page) => page.evaluate(() => (globalThis as unknown as { __cwReads: ReadRec[] }).__cwReads)
const blCalls = async (page: Page, from: number) => (await calls(page)).filter(([k, , at]) => k === 'blender' && at >= from).map(([, x, at]) => ({ v: x.value, at }))
const steps = (k: K, from: number) => k.evs().then((es) => es.flatMap((e) => e.steps).filter((x) => x.program === 'blender' && x.sentAt >= from))
const near = (a: number, b: number) => Math.abs(a - b) <= 1e-4 * Math.max(1, Math.abs(a))

test('#119-C 지연 (가) 유지 입력 — 지연보다 오래 이어진 값은 500 ms 뒤 Blender로(앱 안 시간 > 450 ms)', async ({ page }) => {
  test.setTimeout(90_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  const k = await setup(page)
  await withDelay(page, k)
  // TD 합류는 Live 값이 없어 쉼(고리 안 돎) → 보낸 spin 값이 그대로 이어짐
  const m = await k.sendMarked(0.05)
  let last = -1
  await expect.poll(async () => (last = Math.max(-1, ...(await steps(k, m.t0)).map((x) => x.appMs ?? 0))), { timeout: 10_000, message: '0.05를 보낸 뒤 Blender 단계의 앱 안 시간 > 450 ms' }).toBeGreaterThan(450)
  await page.waitForTimeout(700)
  const held = cutShort(await k.deliveries(), await k.tdReads(), 0.05, m.t0, 600, (c) => (c * 0.37) % 1)
  expect(held.kind, `유지 입력이어야 함(시험 조건) — ${heldWords(held, m.t0, 600)}`).toBe('held')
  test.info().annotations.push({ type: '(가) 유지', description: `앱 안 시간 ${last.toFixed(0)} ms · ${heldWords(held, m.t0, 600)}` })
  expect(errors).toEqual([])
})

/**
 * 한 바퀴짜리 freq 펄스: 가짜 Max 답을 멈추고(frozen) freq를 fP로 넣음 → 그물 바퀴가 fP를 읽는 그 순간(observe) 바로 되돌림(fB) → 펄스는 그 한 표본에만.
 * block이면 읽은 뒤 420 ms부터 820 ms까지 화면 쪽 일감을 막음(바쁨). 돌려줌: 펄스를 읽은 때 r1 · 되돌림을 처음 읽은 때 r2 · 막은 구간 · 그 사이 freq 읽기 수.
 */
async function pulse(page: Page, fP: number, fB: number, block: boolean) {
  return page.evaluate(([fP, fB, block]) => new Promise<{ r1: number; r2: number; blockFrom: number; blockTo: number }>((res, rej) => {
    type O = (read: string, value: number | null, at: number, label?: string) => void
    const w = globalThis as unknown as { __cwChain: { chain: { observe: O } }; __cb: Record<string, (x: unknown) => void>; __maxS: (f: number) => unknown; __calls: [string, { path: string; value: number }, number][] }
    const rule = [...w.__calls].reverse().find(([k, x]) => k === 'max' && x.path === '/max/rule_in')?.[1].value ?? 0
    const put = (f: number) => { w.__cb.mv?.([0, rule, f]); w.__cb.ms?.(w.__maxS(f)) }
    const c = w.__cwChain.chain, orig = c.observe
    let r1 = -1, blockFrom = -1, blockTo = -1
    const stop = setTimeout(() => { c.observe = orig; rej(new Error('5초 안에 그물이 펄스·되돌림을 읽지 않음')) }, 5000)
    c.observe = (read, value, at, label) => {
      orig.call(c, read, value, at, label)
      if (!/(^|\W)freq(\W|$)/.test(label ?? '') || value === null) return
      if (r1 < 0 && Math.abs(value - fP) < 1e-9) {
        r1 = at
        setTimeout(() => put(fB), 0) // 이 바퀴가 끝나자마자 되돌림 — 다음 바퀴부터 fB
        if (block) setTimeout(() => { blockFrom = performance.now(); while (performance.now() < r1 + 820) { /* 바쁨 */ } blockTo = performance.now() }, 420)
      } else if (r1 >= 0 && Math.abs(value - fB) < 1e-9) {
        c.observe = orig; clearTimeout(stop)
        const r2 = at
        const done = () => res({ r1, r2, blockFrom, blockTo })
        if (block) setTimeout(done, 900); else done()
      }
    }
    put(fP)
  }), [fP, fB, block] as const)
}
/** freq를 v로 이어 넣고 Blender가 지연 뒤 받은 값(그 값의 보정 — 펄스가 지연 뒤 나오면 같은 값이어야 함) */
async function hold(page: Page, k: K, f: number) {
  const t = await page.evaluate(() => performance.now())
  await page.evaluate((f) => { const w = globalThis as unknown as { __cb: Record<string, (x: unknown) => void>; __maxS: (f: number) => unknown; __calls: [string, { path: string; value: number }, number][] }
    const rule = [...w.__calls].reverse().find(([k, x]) => k === 'max' && x.path === '/max/rule_in')?.[1].value ?? 0
    w.__cb.mv?.([0, rule, f]); w.__cb.ms?.(w.__maxS(f)) }, f)
  let v: number | null = null
  await expect.poll(async () => { const s = (await steps(k, t)).filter((x) => (x.appMs ?? 0) > 450).at(-1); v = s ? s.value : null; return v !== null }, { timeout: 10_000, message: `freq ${f}를 이어 넣은 뒤 지연된 Blender 단계` }).toBe(true)
  return v!
}

for (const block of [true, false]) {
  test(`#119-C 지연 (나) 짧은 펄스(한 바퀴 표본) — ${block ? '바쁠 때(바퀴 건너뜀)' : '안 바쁠 때'}: 지연 뒤 빠짐없이 같은 순서${block ? '' : '·간격'}으로 Blender로`, async ({ page }) => {
    test.setTimeout(120_000)
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
    const k = await setup(page)
    await withDelay(page, k)
    await page.evaluate(() => { (globalThis as unknown as { __max: { frozen: boolean } }).__max.frozen = true })
    const freqNow = readsOf(await reads(page), /(^|\W)freq(\W|$)/).at(-1)!.value
    const fB = freqNow, fP = Math.round(freqNow * 1.37 * 1000) / 1000
    const vP = await hold(page, k, fP), vB = await hold(page, k, fB) // 보정: 그 freq가 이어지면 Blender가 받는 값
    expect(near(vP, vB), `보정 두 값이 달라야 함(${vP} · ${vB})`).toBe(false)
    await page.waitForTimeout(800)
    const p = await pulse(page, fP, fB, block)
    await page.waitForTimeout(1500)
    const fr = readsOf(await reads(page), /(^|\W)freq(\W|$)/).filter((x) => x.at >= p.r1 && x.at < p.r1 + 1500)
    // 시험 조건: 펄스는 한 표본에만 · (바쁨) 막은 동안 그물 바퀴가 없음(지연된 표본 자리를 건너뜀)
    expect(fr.filter((x) => near(x.value, fP)).length, '펄스는 그물 한 바퀴 표본에만').toBe(1)
    if (block) {
      expect(p.blockTo - p.blockFrom, '화면 쪽 일감을 300 ms 넘게 막음').toBeGreaterThan(300)
      expect(fr.filter((x) => x.at > p.blockFrom && x.at < p.blockTo).length, '막은 동안 그물 바퀴 없음').toBe(0)
      expect(p.blockFrom - p.r1 < 500 && p.blockTo - p.r1 > 600, `막은 구간(${(p.blockFrom - p.r1).toFixed(0)}~${(p.blockTo - p.r1).toFixed(0)} ms)이 지연된 펄스 자리(500~600 ms)를 덮음`).toBe(true)
    }
    const bl = await blCalls(page, p.r1)
    const desc = `펄스 ${fP} 읽음 0 ms · 되돌림 ${fB} ${(p.r2 - p.r1).toFixed(0)} ms${block ? ` · 막음 ${(p.blockFrom - p.r1).toFixed(0)}~${(p.blockTo - p.r1).toFixed(0)} ms` : ''} | Blender 호출 ${bl.map((x) => `${x.v.toFixed(4)}@${(x.at - p.r1).toFixed(0)}`).join(' ')} (펄스 값 ${vP.toFixed(4)} · 되돌림 값 ${vB.toFixed(4)})`
    const iP = bl.findIndex((x) => near(x.v, vP))
    expect(iP, `지연 뒤 펄스 값이 Blender로 감 — ${desc}`).toBeGreaterThanOrEqual(0)
    expect(bl[iP]!.at - p.r1, `펄스는 지연(500 ms) 뒤 — ${desc}`).toBeGreaterThan(450)
    const iB = bl.findIndex((x, i) => i > iP && near(x.v, vB))
    expect(iB, `펄스 다음에 되돌림 값(같은 순서) — ${desc}`).toBeGreaterThan(iP)
    // 순서(장부 — 1초 되보냄은 단계가 아님): 펄스를 읽은 뒤 Blender 단계는 펄스 값 → 되돌림 값 차례
    const order = (await steps(k, p.r1)).sort((x, y) => x.sentAt - y.sentAt).map((x) => x.value)
    expect(order.length >= 2 && near(order[0]!, vP) && near(order[1]!, vB), `장부의 Blender 단계 차례가 펄스 → 되돌림(${order.map((x) => x.toFixed(4)).join(' ')}) — ${desc}`).toBe(true)
    if (!block) { // 같은 간격: 되돌림 − 펄스(지연 뒤 송신) ≈ 되돌림 − 펄스(읽은 때) — 타이머 흔들림만큼
      const gapIn = p.r2 - p.r1, gapOut = bl[iB]!.at - bl[iP]!.at
      expect(Math.abs(gapOut - gapIn), `간격 유지(읽음 ${gapIn.toFixed(0)} ms · 보냄 ${gapOut.toFixed(0)} ms) — ${desc}`).toBeLessThan(60)
    }
    // 장부: 펄스 값의 Blender 단계 · 원인 시각 = 펄스를 읽은 때(앱 안 시간 = 송신 − r1 > 450)
    const st = (await steps(k, p.r1)).find((x) => near(x.value, vP))
    expect(st, `장부에 펄스 값의 Blender 단계 — ${desc}`).toBeTruthy()
    expect(Math.abs(st!.sentAt - (st!.appMs ?? 0) - p.r1), `그 단계의 원인 시각 = 펄스를 읽은 때(앱 안 ${st!.appMs?.toFixed(0)} ms) — ${desc}`).toBeLessThan(1)
    test.info().annotations.push({ type: `(나) 펄스${block ? ' 바쁨' : ''}`, description: desc })
    expect(errors).toEqual([])
  })
}
