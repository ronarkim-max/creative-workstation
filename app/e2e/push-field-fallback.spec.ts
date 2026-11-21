import { test, expect } from './fixtures.ts'

// #118: 기본 실행(WebGPU 깃발 없음)에서 계산 길 고르기 — 못 쓰면 CPU로 떨어지고 이유·상한을 말함(저장값은 그대로). 쓸 수 있으면 대조가 합의 안.

type Cmp = { ran: number; backend: 'webgpu' | 'cpu'; label: string; ok: boolean | null; probe: { ok: boolean; reason: string; architecture?: string; fallback?: boolean }; diff: { n: number; maxPos: number; meanPos: number; maxVel: number; idMismatch: number; insideA: number; insideB: number } | null; cpuMs: number; gpuMs: number | null; draw: { lit: number; pixels: number } | null; counters: { created: number; destroyed: number }; insideCpu: number; insideGpu: number | null }
const compare = (page: import('@playwright/test').Page, count: number, steps: number) =>
  page.evaluate(({ count, steps }) => (globalThis as unknown as { __cwPushField: { compare(o: object): Promise<unknown> } }).__cwPushField.compare({ params: [{ id: 'count', base: count }, { id: 'strength', base: 3 }, { id: 'radius', base: 0.6 }], steps }), { count, steps }) as Promise<Cmp>

test('#118 WebGPU를 못 쓰면 CPU로 떨어지고 그 이유를 말함(기본 실행 — 이 VM은 어댑터 없음) · 쓸 수 있으면 WebGPU로 대조', async ({ page }) => {
  await page.goto('/')
  await page.waitForFunction(() => !!(globalThis as unknown as { __cwPushField?: unknown }).__cwPushField)
  const r = await compare(page, 20000, 10)
  console.log('#118 기본 실행', r.label)
  if (r.backend === 'cpu') {
    expect(r.diff).toBeNull(); expect(r.probe.ok).toBe(false)
    expect(r.label).toMatch(/CPU 계산\(WebGPU 못 씀: .+\)/)
    expect(r.ran).toBe(10000) // 표시 글의 수 = 실제로 돈 수
    expect(r.label).toMatch(/10,000개만 돎.*20,000개는 그대로/) // 상한을 넘은 수는 숨기지 않고, 저장된 값을 몰래 고치지 않음
  } else {
    expect(r.ok).toBe(true)
  }
})
