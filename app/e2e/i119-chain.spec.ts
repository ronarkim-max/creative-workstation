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
import { boundTo, directNext, overwrittenBy, type Delivery, type Ev, type Mark } from './chain-match.ts'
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
    const tvLog: unknown[] = []; (w as unknown as { __tvLog: unknown[] }).__tvLog = tvLog
    const logTv = (d: unknown) => { tvLog.push(d); if (tvLog.length > 5000) tvLog.shift() }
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
      // FX-15 3차: 답을 낸 때·그 호출 값을 적음(__tvLog) — ⑤ '가짜 TD가 0.71을 덮었나'를 기록으로만 판정
      tdSet: (x: { path: string; value: number }) => { const at = performance.now(); w.__calls.push(['td', x, at]); if (x.path === '/cw_probe/motion') later(() => { const v = (x.value * 0.37) % 1; logTv({ src: 'td', value: v, at: performance.now(), call: { value: x.value, at } }); w.__cb.tv?.([v]) }); return Promise.resolve({ status: 'sent' }) },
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

/**
 * 사건 장부(__cwChain) 판정 도우미 — FX-15 3차(Codex 2차 FAIL). 규칙 자체는 e2e/chain-match.ts(단위 시험 tools/chain-match.test.ts).
 * - 보내기(sendMarked)와 **같은 일감에서** 앱 시각 t0·그때 있던 단계 열쇠를 찍고, 원하면 '사건 고르기' 지킴이를 단다:
 *   장부에 그 입력의 단계(보낸 뒤 · 그 값)가 든 사건이 생기면 **그 사건 단추가 화면에 처음 그려지는 때**(MutationObserver) 바로 고른다.
 *   2차의 viewEvent는 장부에서 찾은 뒤 단추를 찾아 '최근 6개'에서 밀려나면 실패할 수 있었다 — 고른 뒤에는 장부에 있는 한 그 사건을 보여 줌(제품 그대로).
 * - 그물 바퀴 시작 시각(__cwTicks): 장부의 expire(nowMs)를 감싸 적음(바퀴마다 끝에 바퀴 시작 시각으로 부름 — 관찰만, 동작은 그대로).
 */
type PickSpec = { prog: string; v: number } | { sched: true }
async function chainKit(page: Page) {
  await page.evaluate(() => {
    const w = globalThis as unknown as { __cwChain: { chain: { expire(n: number): void } }; __cwTicks: number[] }
    const c = w.__cwChain.chain, orig = c.expire.bind(c); w.__cwTicks = []
    c.expire = (n: number) => { w.__cwTicks.push(n); if (w.__cwTicks.length > 5000) w.__cwTicks.shift(); orig(n) }
  })
  const evs = (): Promise<Ev[]> => page.evaluate(() => (globalThis as unknown as { __cwChain: { chain: { events(): { id: string; steps: { key: string; program: string; state: string; value: number; sentAt: number; appMs?: number; seenBy?: { at: number }; sched?: unknown }[] }[] } } }).__cwChain.chain.events()
    .map((e) => ({ id: e.id, steps: e.steps.map((x) => ({ key: x.key, program: x.program, state: x.state, value: x.value, sentAt: x.sentAt, ...(x.appMs !== undefined ? { appMs: x.appMs } : {}), ...(x.seenBy ? { seenAt: x.seenBy.at } : {}), ...(x.sched ? { sched: true } : {}) })) })))
  let pickN = 0
  /** TD 값 v를 보냄 + 같은 일감에서 표시(t0·열쇠) · pick이면 지킴이(돌려준 n으로 picked) · busy면 장부에 가는 중 단계(보냄·적용 — 아직 관찰 전)가 있는 순간까지 페이지 안에서 기다렸다 보냄(겹침 시험) · down이면 그 순간 Max를 끊음 */
  const sendMarked = (v: number, o: { pick?: PickSpec; busy?: boolean; down?: boolean } = {}) => page.evaluate(([v, pick, busy, down, n]) => new Promise<Mark & { n: number; busyKeys: string[] }>((res, rej) => {
    type S = { key: string; program: string; state: string; value: number; sentAt: number; sched?: unknown }
    const w = globalThis as unknown as { __cwChain: { chain: { events(): { id: string; steps: S[] }[] } }; __cb: Record<string, (x: unknown) => void>; __tvLog: unknown[]; __max: { down: boolean }; __cwPick?: Record<number, Promise<string>>
      document: { querySelector(s: string): { querySelectorAll(s: string): ArrayLike<{ textContent: string | null; click(): void }> } | null; body: unknown }; MutationObserver: new (f: () => void) => { observe(n: unknown, o: Record<string, boolean>): void; disconnect(): void } }
    const ch = w.__cwChain.chain
    const flying = () => ch.events().flatMap((e) => e.steps).filter((x) => x.state === 'sent' || x.state === 'applied').map((x) => x.key)
    const go = () => {
      const keys = ch.events().flatMap((e) => e.steps.map((x) => x.key)), busyKeys = flying(), t0 = performance.now()
      if (down) w.__max.down = true
      ;(w.__tvLog).push({ src: 'test', value: v, at: performance.now() }); w.__cb.tv?.([v])
      if (pick) {
        const before = new Set(keys)
        const find = () => { for (const e of [...ch.events()].reverse()) { const hit = 'sched' in (pick as object) ? !!e.steps.find((x) => x.program === 'max')?.sched : e.steps.some((x) => x.program === (pick as { prog: string }).prog && Math.abs(x.value - (pick as { v: number }).v) < 1e-9 && x.sentAt >= t0 && !before.has(x.key)); if (hit) return e.id } return null }
        w.__cwPick ??= {}
        const p = w.__cwPick[n as number] = new Promise<string>((ok, no) => {
          let mo: { disconnect(): void } | null = null, seen: string | null = null
          const stop = setTimeout(() => { mo?.disconnect(); no(new Error(seen ? `사건 ${seen}이 장부엔 있으나 '사건 고르기' 단추로 못 고름` : '그 입력의 단계가 든 사건이 장부에 안 생김')) }, 20_000)
          const tryPick = () => { const id = find(); if (!id) return; seen = id; const g = w.document.querySelector('[aria-label="사건 고르기"]'); const b = g && Array.from(g.querySelectorAll('button')).find((x) => (x.textContent ?? '').startsWith(`${id} · `)); if (!b) return; mo?.disconnect(); clearTimeout(stop); b.click(); ok(id) }
          const o2 = new w.MutationObserver(tryPick); mo = o2; o2.observe(w.document.body, { childList: true, subtree: true, characterData: true, attributes: true }); tryPick()
        })
        p.catch(() => undefined) // 기다리지 않은 지킴이(다시 보내기 전 것)가 페이지 오류로 새지 않게 — 기다리는 쪽(picked)은 거절을 그대로 받음
      }
      res({ t0, keys, n: n as number, busyKeys })
    }
    if (!busy) return go()
    const until = performance.now() + 10_000
    const wait = () => (flying().length ? go() : performance.now() > until ? rej(new Error('10초 동안 가는 중인 단계가 없음 — 겹칠 사건이 없음(고리가 멈춤)')) : setTimeout(wait, 2)); wait()
  }), [v, o.pick ?? null, !!o.busy, !!o.down, ++pickN] as const)
  const picked = (n: number) => page.evaluate((n) => (globalThis as unknown as { __cwPick: Record<number, Promise<string>> }).__cwPick[n]!, n)
  const deliveries = () => page.evaluate(() => (globalThis as unknown as { __tvLog: Delivery[] }).__tvLog)
  const ticks = () => page.evaluate(() => (globalThis as unknown as { __cwTicks: number[] }).__cwTicks)
  /** 그 입력의 단계 상태 · 같은 사건 안 다음 단계 · 직접 결과 · 그 사건의 첫 같은-프로그램 단계인가 */
  const chainOf = async (prog: string, v: number, m: Mark) => {
    const b = boundTo(await evs(), prog, v, m); if (!b) return null
    const s = b.ev.steps[b.i]!, d = directNext(b.ev, b.i)
    return { id: b.ev.id, step: s, at: `${prog}:${s.state}`, next: b.ev.steps[b.i + 1] ? `${b.ev.steps[b.i + 1]!.program}:${b.ev.steps[b.i + 1]!.state}` : '없음', direct: d ? `${d.program}:${d.state}` : '없음', first: b.ev.steps.findIndex((x) => x.program === prog) === b.i }
  }
  /** 실패 때 원인 보기: t0 앞뒤의 TD 값 도착 · 그물 바퀴 · Max 호출 · 그 값의 장부 단계 */
  const around = async (v: number, t0: number) => {
    const ds = (await deliveries()).filter((d) => d.at > t0 - 200 && d.at < t0 + 600).map((d) => `${d.src}:${d.value.toFixed(3)}@${(d.at - t0).toFixed(0)}`)
    const ts = (await ticks()).filter((t) => t > t0 - 200 && t < t0 + 600).map((t) => (t - t0).toFixed(0))
    const mc = (await calls(page)).filter(([k, , at]) => k === 'max' && at > t0 - 200 && at < t0 + 600).map(([, x, at]) => `${x.value.toFixed(3)}@${(at - t0).toFixed(0)}`)
    const st = (await evs()).flatMap((e) => e.steps.filter((x) => Math.abs(x.value - v) < 1e-9).map((x) => `${e.id}:${x.program}:${x.state}@${(x.sentAt - t0).toFixed(0)}`))
    return `TD 도착 ${ds.join(' ')} | 바퀴 ${ts.join(' ')} | Max 호출 ${mc.join(' ')} | 그 값 단계 ${st.join(' ')}`
  }
  /**
   * v를 보내고 그 값으로 prog에 보낸 단계가 생길 때까지. 안 생기면 **실제로 덮은 기록**(e2e/chain-match overwrittenBy: 보낸 뒤 · 그 값을 읽은 첫 그물 바퀴 시작 전에 들어온
   * 가짜 TD 답 · 그 답 = 그 호출 값의 계산)이 있을 때만 다시 보냄 — 없으면 '진짜 유실'로 실패. 다시 보냈으면 그 사실·원인을 시험 기록(annotation)·출력에 남김.
   */
  const sendUntilTaken = async (label: string, prog: string, v: number, o: Parameters<typeof sendMarked>[1] = {}, again?: () => Promise<void>) => {
    let m = await sendMarked(v, o)
    for (let k = 0; ; k++) {
      const took = await expect.poll(async () => !!(await chainOf(prog, v, m)), { timeout: 2_000 }).toBe(true).then(() => true, () => false)
      if (took) return m
      const ov = overwrittenBy(await deliveries(), await ticks(), v, m.t0, (c) => (c * 0.37) % 1)
      expect(ov, `${label}: ${v}이 ${prog}로 안 감(${k + 1}번째) — 그 값을 앱이 읽기 전에 가짜 TD 답이 덮은 기록도 없음: 진짜 유실 · ${await around(v, m.t0)}`).not.toBeNull()
      const why = `${label}: ${k + 1}번째 ${v}(앱 ${m.t0.toFixed(1)} ms)를 가짜 TD 답 ${ov!.by.value.toFixed(4)}(호출 motion ${ov!.by.call!.value.toFixed(4)} → ${(ov!.by.at - m.t0).toFixed(1)} ms 뒤 도착)가 덮음 — 그 값을 읽은 그물 바퀴는 ${(ov!.readAt - m.t0).toFixed(1)} ms 뒤 시작 → 다시 보냄`
      test.info().annotations.push({ type: '다시 보냄(덮임 기록)', description: why }); console.log(`[i119-chain] ${why}`)
      expect(k, `${label}: 덮임으로 4번 넘게 다시 보냄 — 고리 속도를 다시 볼 것`).toBeLessThan(3)
      if (again) await again() // 다시 보내기 전에 같은 조건을 다시 만듦(겹침 시험: 고리를 다시 돌림)
      m = await sendMarked(v, o)
    }
  }
  return { evs, sendMarked, picked, deliveries, ticks, chainOf, around, sendUntilTaken }
}

async function setup(page: Page) {
  await boot(page)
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
  const kit = await chainKit(page)
  await send(page, 'tv', [0.25]) // 첫 값(바뀐 때를 못 봄) — 앱이 이 값을 받아 Max로 보낸 것까지 기다림(FX-15: 300 ms 고정 대신)
  await expect.poll(async () => (await calls(page)).some(([k, x]) => k === 'max' && x.path === '/max/rule_in' && Math.abs(x.value - 0.25) < 1e-9), { timeout: 10_000 }).toBe(true)
  /** 지킴이가 그 사건을 골랐을 때까지 → 줄 머리가 그 사건 */
  const viewPicked = async (n: number) => { const id = await kit.picked(n); await expect(page.getByTestId('chain-origin')).toContainText(`사건 ${id} `); return id }
  /** 고른 것을 풂 = 판을 다시 엶(보기를 구조 → 결과로 — 그물은 앱에서 계속 돎) → 줄은 다시 마지막 사건 */
  const viewLatest = async () => {
    const nav = page.getByRole('navigation', { name: '보기 방식' })
    await nav.getByRole('button', { name: '구조', exact: true }).click(); await expect(page.getByTestId('mesh-chain')).toHaveCount(0)
    await nav.getByRole('button', { name: '결과', exact: true }).click(); await expect(page.getByTestId('mesh-chain')).toBeVisible()
  }
  /** 줄 화면 = 그 사건의 장부(줄은 사건마다 프로그램의 **첫** 단계를 보여 줌 — 제품 그대로): 같은 순간에 읽어 같을 때까지 */
  const rowsMatchLedger = async (id: string, progs: string[]) => {
    await expect.poll(async () => {
      const ev = (await kit.evs()).find((e) => e.id === id); if (!ev) return `사건 ${id}가 장부에서 빠짐`
      const want = progs.map((p) => `${p}:${ev.steps.find((x) => x.program === p)?.state ?? '(단계 없음)'}`)
      const got = await Promise.all(progs.map(async (p) => `${p}:${(await row(p).getAttribute('data-state', { timeout: 1000 }).catch(() => null)) ?? '(줄 없음)'}`))
      return want.every((x, k) => x === got[k] || (x.endsWith('(단계 없음)') && /:(unreached|waiting|resting)$/.test(got[k]!))) ? 'same' : `장부 ${want.join(' ')} · 줄 ${got.join(' ')}`
    }, { timeout: 10_000, message: `줄 화면이 사건 ${id}의 장부와 같음` }).toBe('same')
  }
  return { panel, chain, row, viewPicked, viewLatest, rowsMatchLedger, ...kit }
}

test('#119-C 다단 사건 · 합류 · 게이트 · 끊김 · 지연 · 박 예약 — 가짜 반응 다리', async ({ page }) => {
  test.setTimeout(150_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  const { chain, row, viewPicked, viewLatest, rowsMatchLedger, sendMarked, chainOf, evs, sendUntilTaken } = await setup(page)

  // ① TD에서 값이 바뀜(입력) → Max 계산 → Blender 되읽기: 같은 사건 · 단계마다 증거와 ms · TD 보내기는 합류(더하기)에서 Live 값이 없어 쉼(이유)
  // FX-15: 줄은 '마지막 사건'을 보여 주고, 바쁜 기계에서는 관찰(seen)→다음 사건이 한 번에 그려져 줄이 seen을 한 번도 안 보일 수 있음(관찰자로 실측)
  // → 0.61로 Max에 보낸 단계(보낸 뒤 생긴 것)가 든 사건을 장부에서 찾고(그 단계의 직접 결과가 Blender 관찰), 줄 화면은 그 사건을 골라 단계마다 본다.
  const m1 = await sendMarked(0.61, { pick: { prog: 'max', v: 0.61 } })
  await expect.poll(async () => { const c = await chainOf('max', 0.61, m1); return c ? `${c.at}${c.first ? '' : '(첫 Max 단계 아님)'} → 다음 ${c.next} · 직접 결과 ${c.direct}` : '0.61 단계 없음' }, { timeout: 10_000, message: '0.61로 Max에 보낸 단계가 관찰되고(seen) 같은 사건 바로 다음 단계 = 그 관찰의 직접 결과 = Blender 관찰' }).toBe('max:seen → 다음 blender:seen · 직접 결과 blender:seen')
  const ev1 = (await chainOf('max', 0.61, m1))!
  expect(await viewPicked(m1.n)).toBe(ev1.id)
  await expect(row('max')).toHaveAttribute('data-state', 'seen') // 줄 화면도 그 사건의 단계마다 관찰됨(FX-15 1차에서 빠졌던 확인 — 되살림)
  await expect(row('max')).toContainText('0.610')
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
  // 이 시험은 **고리가 멈춘 뒤** 보냄(0.47이 제 사건의 첫 Max 단계 — 줄로 막힘·도달 못 함을 봄). 도는 사건과 겹쳐 보내는 경우는 아래 따로 시험('④ 겹침').
  await page.evaluate(() => { (globalThis as unknown as { __max: { down: boolean } }).__max.down = true })
  await expect.poll(async () => { const now = await page.evaluate(() => performance.now()); return (await evs()).every((e) => e.steps.every((x) => now - x.sentAt > 1000)) }, { timeout: 15_000, message: 'Max가 끊긴 뒤 고리가 멈춤(1초 넘게 새 단계 없음)' }).toBe(true)
  const m4 = await sendMarked(0.47, { pick: { prog: 'max', v: 0.47 } })
  await expect.poll(async () => { const c = await chainOf('max', 0.47, m4); return c ? `${c.at}${c.first ? '' : '(첫 Max 단계 아님)'} · 직접 결과 ${c.direct}` : '0.47 단계 없음' }, { timeout: 10_000, message: '0.47로 Max에 보낸 단계가 막히고(blocked) 그 단계로 이어진 단계가 없음' }).toBe('max:blocked · 직접 결과 없음')
  await viewPicked(m4.n)
  await expect(row('max')).toHaveAttribute('data-state', 'blocked')
  await expect(row('max')).toContainText('0.470')
  await expect(row('blender')).toHaveAttribute('data-state', 'unreached')
  await expect(row('blender')).toContainText('막힘')
  await page.screenshot({ path: 'test-results/i119-chain-broken.png' })
  await viewLatest()
  await page.evaluate(() => { (globalThis as unknown as { __max: { down: boolean } }).__max.down = false })

  // ⑤ Blender 보내기 앞에 지연 끼우기(기본 500 ms) → 앞 단계 관찰 → Blender 송신까지 500 ms 넘게
  // FX-15 3차: 고리가 도는 중이라 가짜 TD가 낸 답(motion 되읽기)이 0.71을 앱이 읽기 전에 덮을 수 있음(앱은 연속값의 최신값을 씀 — 옳은 동작).
  // 다시 보냄은 **실제로 덮은 기록**(0.71을 보낸 뒤 · 그 값을 읽은 첫 그물 바퀴 시작 전에 들어온 가짜 TD 답 · 그 답 = 그 호출 값의 계산)이 있을 때만 — 없으면 그대로 실패.
  // 다시 보냈으면 그 사실·원인을 시험 기록(annotation)과 출력에 남김(첫 유실을 가리지 않게).
  const m5 = await sendUntilTaken('⑤', 'max', 0.71, { pick: { prog: 'max', v: 0.71 } })
  await expect.poll(async () => { const c = await chainOf('max', 0.71, m5); return c ? `${c.at} · 직접 결과 ${c.direct}` : '0.71 단계 없음' }, { timeout: 10_000, message: '0.71로 Max에 보낸 단계가 관찰되고 그 관찰의 직접 결과(같은 사건 · 원인 시각 = 그 관찰)가 Blender 관찰(seen)' }).toBe('max:seen · 직접 결과 blender:seen')
  const ev5 = (await chainOf('max', 0.71, m5))!
  // 줄 화면(조건 없이): 그 사건을 골라 줄이 그 사건의 장부와 같은지. 줄은 사건마다 프로그램의 첫 단계를 보여 줘서, 0.71이 그 사건의 첫 Max 단계면 그 값·Blender 관찰까지 줄로 봄
  expect(await viewPicked(m5.n)).toBe(ev5.id)
  await rowsMatchLedger(ev5.id, ['max', 'blender'])
  if (ev5.first) { await expect(row('max')).toContainText('0.710'); await expect(row('blender')).toHaveAttribute('data-state', 'seen') }
  else test.info().annotations.push({ type: '⑤ 줄 화면', description: `0.71은 사건 ${ev5.id}(고리가 도는 사건)의 첫 Max 단계가 아님 — 줄은 첫 단계를 보여 줘 0.71 값은 장부로만 확인(줄=장부 일치는 확인)` })
  await viewLatest()
  await row('blender').getByRole('button', { name: '지연 끼우기' }).click()
  await expect(row('blender').getByTestId('chain-delay')).toBeVisible()
  await page.waitForTimeout(1500)
  await send(page, 'tv', [0.05])
  await expect.poll(() => page.evaluate(() => { const c = (globalThis as unknown as { __cwChain: { chain: { events(): { steps: { program: string; appMs?: number }[] }[] } } }).__cwChain.chain; return Math.max(0, ...c.events().flatMap((e) => e.steps).filter((s) => s.program === 'blender').map((s) => s.appMs ?? 0)) }), { timeout: 10_000 }).toBeGreaterThan(450)

  // ⑥ Max·Blender 보내기를 '1박마다'로 → 공통 시간표 예약: 같은 박에 걸린 둘은 같은 예약 id(같은 사건으로 적용) · 가짜 Max가 적용 확인 → 추정 ±ms · 허용 오차 판정
  await send(page, 'bps', 'connected'); await send(page, 'tps', 'connected')
  await row('max').getByRole('combobox', { name: /보내는 때/ }).selectOption('1')
  await row('blender').getByRole('combobox', { name: /보내는 때/ }).selectOption('1')
  // FX-15 2차: 줄(마지막 사건)은 고리가 돌며 Max 단계 없는 사건으로 바뀌기도 함(실측 1/5) → 첫 Max 단계가 박 예약인 사건을 지킴이가 그 단추가 그려질 때 고름
  const m6 = await sendMarked(0.9, { pick: { sched: true } }); await page.waitForTimeout(700)
  for (const v of [0.2, 0.55]) { await send(page, 'tv', [v]); await page.waitForTimeout(700) }
  await viewPicked(m6.n)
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

// FX-15 3차(Codex 2차 (c)): ④는 고리가 멈춘 뒤 보내므로, '도는 사건과 새 입력이 겹치는' 경우를 따로 — 장부에 가는 중(보냄·적용, 관찰 전) 단계가 있는 **그 순간**
// 페이지 안에서 Max를 끊고 0.47을 보냄. 판정: 0.47의 Max 단계가 막힘(blocked) · 그 단계를 원인으로 이어진 단계 없음(Blender로 안 감) · 줄 화면 = 그 사건의 장부.
test('#119-C ④ 겹침 — 고리가 도는 중 Max가 끊기고 새 입력: 그 입력의 Max 단계 막힘 · 뒤로 안 이어짐', async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  const { row, viewPicked, rowsMatchLedger, chainOf, around, sendUntilTaken } = await setup(page)
  const tdBefore = (await calls(page)).filter(([k]) => k === 'td').length
  await row('td').getByRole('combobox', { name: /합치기/ }).selectOption('control-priority')
  await expect.poll(async () => (await calls(page)).filter(([k]) => k === 'td').length, { timeout: 10_000 }).toBeGreaterThan(tdBefore + 3) // 고리가 여러 바퀴 돎
  // 덮여서 다시 보낼 때는 Max를 다시 잇고 고리를 다시 돌린 뒤(새 TD 값 하나) 같은 조건(가는 중 단계가 있는 순간 · 끊고 보냄)으로
  const again = async () => {
    await page.evaluate(() => { (globalThis as unknown as { __max: { down: boolean } }).__max.down = false })
    const n = (await calls(page)).filter(([k]) => k === 'td').length
    await send(page, 'tv', [0.33])
    await expect.poll(async () => (await calls(page)).filter(([k]) => k === 'td').length, { timeout: 10_000, message: '고리가 다시 돎' }).toBeGreaterThan(n + 2)
  }
  const m = await sendUntilTaken('④ 겹침', 'max', 0.47, { busy: true, down: true, pick: { prog: 'max', v: 0.47 } }, again)
  expect(m.busyKeys.length, '보낸 순간 가는 중인 단계가 있었음(겹침)').toBeGreaterThan(0)
  await expect.poll(async () => { const c = await chainOf('max', 0.47, m); return c ? `${c.at} · 직접 결과 ${c.direct}` : `0.47 단계 없음 · ${await around(0.47, m.t0)}` }, { timeout: 10_000, message: '겹쳐 보낸 0.47의 Max 단계가 막히고 그 단계로 이어진 단계가 없음' }).toBe('max:blocked · 직접 결과 없음')
  const c = (await chainOf('max', 0.47, m))!
  expect(await viewPicked(m.n)).toBe(c.id)
  await rowsMatchLedger(c.id, ['max', 'blender'])
  if (c.first) { await expect(row('max')).toHaveAttribute('data-state', 'blocked'); await expect(row('blender')).toHaveAttribute('data-state', 'unreached') }
  test.info().annotations.push({ type: '④ 겹침', description: `보낸 순간 가는 중 단계 ${m.busyKeys.length}개 · 0.47은 사건 ${c.id}의 ${c.first ? '첫 Max 단계(줄로 막힘·도달 못 함 확인)' : 'Max 단계 중 뒤쪽(도는 사건에 이어 붙음 — 줄=장부 일치만)'}` })
  await page.screenshot({ path: 'test-results/i119-chain-overlap.png' })
  expect(errors).toEqual([])
})
