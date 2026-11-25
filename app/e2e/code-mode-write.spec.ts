/**
 * CODE-MODE-HYBRID-01 CM-03 — 화면 쪽: Code Mode run의 채택이 **화면의 기존 실행 취소 한 칸**(Ctrl+Z)이 되는지.
 * 데스크톱(cm-run-tx.cjs)이 app-work 질문 'cm-*'로 묻는 것을 시험이 대신 묻는다(같은 모양 { id, op, … }).
 * 등급: e2e-fake — 진짜 앱 화면·planFromAI·DocumentStore·runGrouped·Ctrl+Z / 가짜 데스크톱(사이드카는 장면 지문만 흉내: mcp log·revert).
 * 진짜 bpy로 같은 차례(측정 → 작품 값 → Blender 값 → 채택 → 되돌리기)는 desktop/cm-write.test.cjs(진짜 사이드카) — 여기는 화면 연결만.
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { installFakeBlend } from '../src/test/fake-blend-sidecar.ts'

type A = { ok: boolean; text?: string; error?: string }
type W = { creativeConnections: Record<string, unknown>; __ask: (q: unknown) => Promise<A>; __scene: { hash: string; reverts: number[] } }

async function fake(page: Page) {
  await page.addInitScript(installFakeBlend, {})
  await page.addInitScript(() => {
    const w = globalThis as unknown as W
    let listener: ((q: unknown) => void) | null = null, n = 0
    const waiting = new Map<number, (a: A) => void>()
    w.__ask = (q) => new Promise((res) => { const id = ++n; waiting.set(id, res); listener!({ id, ...(q as object) }) })
    w.__scene = { hash: 'H0', reverts: [] }
    const cc = w.creativeConnections as { blendRequest?: (r: { type: string; action?: string; entry?: number; id: number; gen: unknown }) => Promise<unknown> }
    const inner = cc.blendRequest
    Object.assign(w.creativeConnections, {
      onAppWorkAsk: (cb: (q: unknown) => void) => { listener = cb; return () => { listener = null } },
      appWorkAnswer: (a: A & { id: number }) => { waiting.get(a.id)?.(a); waiting.delete(a.id); return Promise.resolve({ status: 'ok' }) },
      // 사이드카 흉내: Code Mode가 사본에 쓴 뒤 지문 H1 · revert 1 → 실행 전 H0
      blendRequest: async (r: { type: string; action?: string; entry?: number; id: number; gen: unknown }) => {
        if (r.type === 'mcp' && r.action === 'log') return { id: r.id, gen: r.gen, ok: true, type: 'mcp', entries: [], hash: w.__scene.hash, dirty: false }
        if (r.type === 'mcp' && r.action === 'revert') { w.__scene.reverts.push(r.entry!); w.__scene.hash = 'H0'; return { id: r.id, gen: r.gen, ok: true, type: 'mcp', reverted: r.entry, hash: 'H0', expected: 'H0' } }
        return inner!(r)
      },
    })
  })
}
const ask = (page: Page, q: unknown) => page.evaluate((q) => (globalThis as unknown as W).__ask(q), q)
const scene = (page: Page) => page.evaluate(() => (globalThis as unknown as W).__scene)
const setScene = (page: Page, hash: string) => page.evaluate((h) => { (globalThis as unknown as W).__scene.hash = h }, hash)

test('CM-03 화면: 후보 미리 보기(작품 그대로) → 채택 = 실행 취소 한 칸(작품 + Blender) → Ctrl+Z 한 번에 둘 다 원래 · stale 채택 거절', async ({ page }) => {
  await fake(page)
  await page.goto('/')
  await expect.poll(async () => (await ask(page, { op: 'cm-revision' })).ok).toBe(true)
  const g = JSON.parse((await ask(page, { op: 'cm-read' })).text!) as { revision: string; nodes: { id: string; params: { id: string; min: number; max: number; value: number }[] }[] }
  const node = g.nodes.find((x) => x.params.length)!, par = node.params[0]!
  const want = Math.round((par.min + (par.max - par.min) * 0.73) * 1000) / 1000
  const valueNow = async () => (JSON.parse((await ask(page, { op: 'cm-read' })).text!) as typeof g).nodes.find((x) => x.id === node.id)!.params.find((p) => p.id === par.id)!.value
  const steps = [{ set: { node: node.id, param: par.id, value: want } }]

  const pv = await ask(page, { op: 'cm-preview', steps })
  expect(pv.ok, pv.error).toBe(true)
  expect(JSON.parse(pv.text!).ops).toEqual([{ type: 'param.set', node: node.id, param: par.id, before: par.value, after: want }])
  expect(await valueNow()).toBe(par.value) // 미리 보기는 작품을 안 바꿈

  await setScene(page, 'H1') // 데스크톱이 사본에 쓴 뒤(미리 보기 상태)
  const c = await ask(page, { op: 'cm-commit', steps, baseRevision: g.revision, label: 'Code Mode 시험', blender: { entry: 1, before: 'H0', after: 'H1' } })
  expect(c.ok, c.error).toBe(true)
  expect(c.text).toMatch(/2곳.*실행 취소 한 번/)
  expect(await valueNow()).toBe(want)
  await page.screenshot({ path: test.info().outputPath('cm03-committed.png') })

  await page.locator('body').click({ position: { x: 5, y: 5 } })
  await page.keyboard.press('Control+z')
  await expect.poll(valueNow).toBe(par.value)
  await expect.poll(async () => (await scene(page)).hash).toBe('H0')
  expect((await scene(page)).reverts).toEqual([1])

  // stale: run이 본 revision 뒤에 작품이 바뀌면 채택 거절(덮지 않음)
  const r0 = JSON.parse((await ask(page, { op: 'cm-revision' })).text!).revision
  const old = String(Number(r0) - 1)
  const s = await ask(page, { op: 'cm-commit', steps, baseRevision: old, blender: null })
  expect(s.ok).toBe(false); expect(s.error).toMatch(/stale-revision/)
  expect(await valueNow()).toBe(par.value)
})
