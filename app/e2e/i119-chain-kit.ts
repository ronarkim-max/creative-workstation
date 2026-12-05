/**
 * #119-C i119-chain 시험의 장부 도우미(FX-15 — 시험 파일이 구조 상한 40 KB를 넘어 나눔: DEV_CHECKS §17). 판정 규칙은 chain-match.ts.
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures.ts'
import { boundTo, continuedAfterBlocked, directNext, overwrittenBy, readsOf, type Delivery, type Ev, type Mark, type Read, type ReadRec } from './chain-match.ts'

export const send = (page: Page, k: string, x: unknown) => page.evaluate(([k, x]) => (globalThis as unknown as { __cb: Record<string, (x: unknown) => void> }).__cb[k as string]?.(x), [k, x] as const)
type Call = [string, { path: string; value: number }, number]
export const calls = (page: Page) => page.evaluate(() => (globalThis as unknown as { __calls: Call[] }).__calls)

/**
 * 사건 장부(__cwChain) 판정 도우미 — FX-15 3차(Codex 2차 FAIL). 규칙 자체는 e2e/chain-match.ts(단위 시험 tools/chain-match.test.ts).
 * - 보내기(sendMarked)와 **같은 일감에서** 앱 시각 t0·그때 있던 단계 열쇠를 찍고, 원하면 '사건 고르기' 지킴이를 단다:
 *   장부에 그 입력의 단계(보낸 뒤 · 그 값)가 든 사건이 생기면 **그 사건 단추가 화면에 처음 그려지는 때**(MutationObserver) 바로 고른다.
 *   2차의 viewEvent는 장부에서 찾은 뒤 단추를 찾아 '최근 6개'에서 밀려나면 실패할 수 있었다 — 고른 뒤에는 장부에 있는 한 그 사건을 보여 줌(제품 그대로).
 * - 앱이 받기에서 실제로 읽은 값(__cwReads): 장부의 observe(read, value, at)를 감싸 적음 — mesh-runner tick이 받기마다 그 바퀴 시각(nowMs)과 **읽은 값 그대로** 부름(관찰만, 동작은 그대로).
 *   3차 첫 판은 expire(nowMs)를 '읽은 바퀴'로 썼다 — expire는 받기가 없는 바퀴에선 안 불리고 읽은 값도 없어(Codex 3차) 읽은 값 자체로 바꿈.
 */
type PickSpec = { prog: string; v: number } | { sched: true }
export async function chainKit(page: Page) {
  await page.evaluate(() => {
    type O = (read: string, value: number | null, at: number, label?: string) => void
    const w = globalThis as unknown as { __cwChain: { chain: { observe: O } }; __cwReads: { read: string; label: string; value: number; at: number; seq: number }[] }
    const c = w.__cwChain.chain, orig = c.observe.bind(c); w.__cwReads = []
    c.observe = (read, value, at, label) => { if (value !== null && Number.isFinite(value)) { w.__cwReads.push({ read, label: label ?? read, value, at, seq: ++(w as unknown as { __cwSeq: number }).__cwSeq }); if (w.__cwReads.length > 20000) w.__cwReads.shift() } orig(read, value, at, label) }
  })
  const evs = (): Promise<Ev[]> => page.evaluate(() => (globalThis as unknown as { __cwChain: { chain: { events(): { id: string; steps: { key: string; program: string; state: string; value: number; sentAt: number; appMs?: number; seenBy?: { at: number }; sched?: unknown }[] }[] } } }).__cwChain.chain.events()
    .map((e) => ({ id: e.id, steps: e.steps.map((x) => ({ key: x.key, program: x.program, state: x.state, value: x.value, sentAt: x.sentAt, ...(x.appMs !== undefined ? { appMs: x.appMs } : {}), ...(x.seenBy ? { seenAt: x.seenBy.at } : {}), ...(x.sched ? { sched: true } : {}) })) })))
  let pickN = 0
  /**
   * TD 값 v를 보냄 + 같은 일감에서 표시(t0·열쇠) · pick이면 지킴이(돌려준 n으로 picked) · down이면 그 순간 Max를 끊음.
   * 보내는 순간을 페이지 안에서 고름: busy = 장부에 가는 중 단계(보냄·적용 — 관찰 전)가 있음(겹침) · noTd = 가는 중인 **TD** 단계가 없음
   * (TD 받기의 변화는 기다리는 TD 단계에 짝지어져 도는 사건에 붙음 — 없으면 그 입력이 제 사건의 첫 단계가 되어 줄 화면이 그 단계를 보여 줌: mesh-chain observe)
   */
  const sendMarked = (v: number, o: { pick?: PickSpec; busy?: boolean; noTd?: boolean; tdPending?: boolean; afterTdReply?: boolean; down?: boolean; kick?: number } = {}) => page.evaluate(([v, pick, busy, noTd, tdPending, down, n, kick, afterTdReply]) => new Promise<Mark & { n: number; busyKeys: string[]; kickEvent: string | null; kickBusy: string[] }>((res, rej) => {
    type S = { key: string; event: string; program: string; state: string; value: number; sentAt: number; sched?: unknown }
    const w = globalThis as unknown as { __cwChain: { chain: { events(): { id: string; steps: S[] }[] } }; __cb: Record<string, (x: unknown) => void>; __tvLog: unknown[]; __max: { down: boolean }; __cwPick?: Record<number, Promise<string>>
      document: { querySelector(s: string): { querySelectorAll(s: string): ArrayLike<{ textContent: string | null; click(): void }> } | null; body: unknown }; MutationObserver: new (f: () => void) => { observe(n: unknown, o: Record<string, boolean>): void; disconnect(): void } }
    const ch = w.__cwChain.chain
    const flyingS = () => ch.events().flatMap((e) => e.steps).filter((x) => x.state === 'sent' || x.state === 'applied' || x.state === 'scheduled')
    const flying = () => flyingS().map((x) => x.key)
    // kick: 고리가 한 값에 머물러(가짜 고리는 고정점으로 수렴할 수 있음) 가는 중 단계가 없을 수 있어, 먼저 다른 TD 값 하나를 넣고 **그 값으로 생긴** 가는 중 단계를 기다림
    // 5차(Codex 4차): '그 kick으로 생긴' = kick 값으로 Max에 보낸 단계(보낸 뒤 생김 · kick 전에 없던 열쇠)가 든 **그 사건**의 단계 — 시각만 보지 않음
    let kickAt: number | null = null, preKick = new Set<string>(), kicks = 0
    // kick 하나가 준비 순간을 못 만들면(그 kick이 TD 답에 덮여 Max로 안 감 · 고리가 한 바퀴 돌고 수렴해 그 틈이 지나감) 1.5초마다 조금 다른 값으로 다시 넣음
    const doKick = () => { if (kick === null) return; preKick = new Set(ch.events().flatMap((e) => e.steps.map((x) => x.key))); kick = (kick as number) + (kicks++ ? 0.007 : 0); kickAt = performance.now(); w.__tvLog.push({ src: 'test', value: kick, at: kickAt, seq: ++(w as unknown as { __cwSeq: number }).__cwSeq }); w.__cb.tv?.([kick]) }
    doKick()
    const kickEv = () => { if (kick === null) return null; const st = ch.events().flatMap((e) => e.steps).find((x) => x.program === 'max' && Math.abs(x.value - (kick as number)) < 1e-9 && x.sentAt >= kickAt! && !preKick.has(x.key)); return st ? st.event : null }
    const fromKick = (f: S[]) => { const e = kickEv(); return e === null ? [] : f.filter((x) => x.event === e && x.sentAt >= kickAt!) }
    const ready = () => {
      const f = flyingS(), k = kick === null ? null : fromKick(f)
      // busy: 가는 중 TD 밖 단계(kick이면 그 kick 사건의 것) · noTd: 가는 중 TD 단계 없음 · tdPending: 그 kick 사건의 TD 단계가 가는 중(새 입력이 그 사건에 붙음)
      // tdPending은 더: 그 TD 단계에 가짜 TD 답이 이미 왔고 앱이 아직 안 읽은 틈(이때 보낸 값이 그 답을 덮어 다음 바퀴가 읽음 → 기다리던 TD 단계에 짝지어 그 사건에 붙음)
      const answered = (x: S) => { const d = (w.__tvLog as { src: string; at: number }[]).filter((y) => y.src === 'td' && y.at > x.sentAt).at(-1); return !!d && !(w as unknown as { __cwReads: { label: string; at: number }[] }).__cwReads.some((r) => /(^|\W)spin(\W|$)/.test(r.label) && r.at > d.at) }
      return (!busy || (k ?? f).some((x) => x.program !== 'td')) && (!noTd || !f.some((x) => x.program === 'td')) && (!tdPending || (k ?? []).some((x) => x.program === 'td' && answered(x)))
        && (!afterTdReply || ((w.__tvLog as { src: string; at: number }[]).filter((y) => y.src === 'td').at(-1)?.at ?? -1e9) > performance.now() - 40) // 6차: 가짜 TD 답이 막 옴(다음 1초 새로고침 답까지 여유)
    }
    let go = () => {
      const keys = ch.events().flatMap((e) => e.steps.map((x) => x.key)), busyKeys = flying(), kickEvent = kickEv(), kickBusy = fromKick(flyingS()).map((x) => `${x.program}:${x.state}:${x.key}`), t0 = performance.now()
      if (down) w.__max.down = true
      ;(w.__tvLog).push({ src: 'test', value: v, at: performance.now(), seq: ++(w as unknown as { __cwSeq: number }).__cwSeq }); w.__cb.tv?.([v])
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
      res({ t0, keys, n: n as number, busyKeys, kickEvent, kickBusy })
    }
    if (!busy && !noTd && !tdPending && !afterTdReply) return go()
    const rekick = setInterval(() => { if (kick !== null && performance.now() - kickAt! > 1500) doKick() }, 100)
    const go0 = go; go = () => { clearInterval(rekick); go0() }
    const until = performance.now() + 10_000
    const wait = () => (ready() ? go() : performance.now() > until ? (clearInterval(rekick), rej(new Error(`10초 동안 보낼 순간이 없음(${busy ? '가는 중인 TD 밖 단계 있음' : ''}${noTd ? ' · 가는 중인 TD 단계 없음' : ''}${tdPending ? ' · kick 사건의 TD 단계가 가는 중' : ''}${afterTdReply ? ' · 가짜 TD 답이 막 옴' : ''}) — 고리가 멈췄거나 쉬지 않음`))) : setTimeout(wait, 2)); wait()
  }), [v, o.pick ?? null, !!o.busy, !!o.noTd, !!o.tdPending, !!o.down, ++pickN, o.kick ?? null, !!o.afterTdReply] as const)
  const picked = (n: number) => page.evaluate((n) => (globalThis as unknown as { __cwPick: Record<number, Promise<string>> }).__cwPick[n]!, n)
  const deliveries = () => page.evaluate(() => (globalThis as unknown as { __tvLog: Delivery[] }).__tvLog)
  /** TD spin 받기(이름으로 고른 그 받기 하나 — 5차: 값이 같다는 것으로 고르지 않음, Codex 4차)에서 앱이 읽은 값 */
  const tdReads = async (): Promise<Read[]> => readsOf(await page.evaluate(() => (globalThis as unknown as { __cwReads: ReadRec[] }).__cwReads), /(^|\W)spin(\W|$)/)
  /** 그 입력의 단계 상태 · 같은 사건 안 다음 단계 · 직접 결과 · 그 사건의 첫 같은-프로그램 단계인가 */
  const chainOf = async (prog: string, v: number, m: Mark) => {
    const b = boundTo(await evs(), prog, v, m); if (!b) return null
    const s = b.ev.steps[b.i]!, d = directNext(b.ev, b.i), cont = continuedAfterBlocked(b.ev, b.i, ['blender', 'td'])
    return { id: b.ev.id, step: s, at: `${prog}:${s.state}`, next: b.ev.steps[b.i + 1] ? `${b.ev.steps[b.i + 1]!.program}:${b.ev.steps[b.i + 1]!.state}` : '없음', direct: d ? `${d.program}:${d.state}` : '없음',
      directIsFirst: !!d && b.ev.steps.find((x) => x.program === d.program) === d, directValue: d ? d.value.toFixed(3) : '', cont: cont.length ? cont.map((x) => `${x.program}:${x.state}`).join(' ') : '없음', first: b.ev.steps.findIndex((x) => x.program === prog) === b.i }
  }
  /** 실패 때 원인 보기: t0 앞뒤의 TD 값 도착 · 그물 바퀴 · Max 호출 · 그 값의 장부 단계 */
  const around = async (v: number, t0: number) => {
    const ds = (await deliveries()).filter((d) => d.at > t0 - 200 && d.at < t0 + 600).map((d) => `${d.src}:${d.value.toFixed(3)}@${(d.at - t0).toFixed(0)}`)
    const ts = (await tdReads()).filter((r) => r.at > t0 - 200 && r.at < t0 + 600).map((r) => `${r.value.toFixed(3)}@${(r.at - t0).toFixed(0)}`)
    const mc = (await calls(page)).filter(([k, , at]) => k === 'max' && at > t0 - 200 && at < t0 + 600).map(([, x, at]) => `${x.value.toFixed(3)}@${(at - t0).toFixed(0)}`)
    const st = (await evs()).flatMap((e) => e.steps.filter((x) => Math.abs(x.value - v) < 1e-9).map((x) => `${e.id}:${x.program}:${x.state}@${(x.sentAt - t0).toFixed(0)}`))
    return `TD 도착 ${ds.join(' ')} | 앱이 읽음 ${ts.join(' ')} | Max 호출 ${mc.join(' ')} | 그 값 단계 ${st.join(' ')}`
  }
  /**
   * v를 보내고 그 값으로 prog에 보낸 단계가 생길 때까지. 안 생기면 **실제로 덮은 기록**(e2e/chain-match overwrittenBy: 보낸 뒤 앱이 처음 읽은 값이 v가 아니고 그 값이
   * 보낸 뒤 · 읽기 전 마지막으로 들어온 가짜 TD 답 · 그 답 = 그 호출 값의 계산)이 있을 때만 다시 보냄 — 없으면 '진짜 유실'로 실패. 다시 보냈으면 그 사실·원인을 시험 기록(annotation)·출력에 남김.
   */
  const sendUntilTaken = async (label: string, prog: string, v: number, o: Parameters<typeof sendMarked>[1] = {}, again?: () => Promise<void>) => {
    let kick = 0
    const opt = () => (o?.kick !== undefined ? { ...o, kick: o.kick + 0.013 * kick++ } : o) // 다시 보낼 때 kick 값은 조금씩 다르게(같은 값이면 변화가 아님)
    let m = await sendMarked(v, opt())
    for (let k = 0; ; k++) {
      const took = await expect.poll(async () => !!(await chainOf(prog, v, m)), { timeout: 2_000 }).toBe(true).then(() => true, () => false)
      if (took) return m
      const ov = overwrittenBy(await deliveries(), await tdReads(), v, m.t0, (c) => (c * 0.37) % 1)
      expect(ov, `${label}: ${v}이 ${prog}로 안 감(${k + 1}번째) — 그 값을 앱이 읽기 전에 가짜 TD 답이 덮은 기록도 없음: 진짜 유실 · ${await around(v, m.t0)}`).not.toBeNull()
      const why = `${label}: ${k + 1}번째 ${v}(앱 ${m.t0.toFixed(1)} ms)를 가짜 TD 답 ${ov!.by.value.toFixed(4)}(호출 motion ${ov!.by.call!.value.toFixed(4)} → ${(ov!.by.at - m.t0).toFixed(1)} ms 뒤 도착)가 덮음 — 앱은 ${(ov!.readAt - m.t0).toFixed(1)} ms 뒤 바퀴에서 그 답을 읽음 → 다시 보냄`
      test.info().annotations.push({ type: '다시 보냄(덮임 기록)', description: why }); console.log(`[i119-chain] ${why}`)
      expect(k, `${label}: 덮임으로 4번 넘게 다시 보냄 — 고리 속도를 다시 볼 것`).toBeLessThan(3)
      if (again) await again() // 다시 보내기 전에 같은 조건을 다시 만듦(겹침 시험: 고리를 다시 돌림)
      m = await sendMarked(v, opt())
    }
  }
  return { evs, sendMarked, picked, deliveries, tdReads, chainOf, around, sendUntilTaken }
}

