import { test, expect } from './fixtures.ts'

// #118 1~2단계: 이 브라우저에서 WebGPU가 되는가 → 되면 CPU 기준과 같은 seed·고정 dt로 N단계 대조(오차 실측) + compute → draw(같은 버퍼) 확인.
// 안 되면 그 이유로 건너뜀이 아니라 "CPU로 떨어지고 그렇다고 말함"을 확인한다. 실제 GPU 1만 개 실측은 PC(요청표 83).
// 화면 없는 Linux VM: WebGPU는 --enable-unsafe-webgpu일 때만 SwiftShader 소프트웨어 어댑터(isFallbackAdapter)로 됨 — 실제 GPU 증거 아님.

type Cmp = { backend: 'webgpu' | 'cpu'; label: string; ok: boolean | null; probe: { ok: boolean; reason: string; architecture?: string; fallback?: boolean }; moved: number | null; diff: { n: number; maxPos: number; meanPos: number; maxVel: number; idMismatch: number; insideA: number; insideB: number } | null; cpuMs: number; gpuMs: number | null; draw: { lit: number; pixels: number } | null; counters: { created: number; destroyed: number }; insideCpu: number; insideGpu: number | null }
const compare = (page: import('@playwright/test').Page, count: number, steps: number) =>
  page.evaluate(({ count, steps }) => (globalThis as unknown as { __cwPushField: { compare(o: object): Promise<unknown> } }).__cwPushField.compare({ params: [{ id: 'count', base: count }, { id: 'strength', base: 3 }, { id: 'radius', base: 0.6 }], steps }), { count, steps }) as Promise<Cmp>

// 이 파일은 WebGPU를 켠 브라우저(소프트웨어 어댑터 허용)로 돈다 — 기본 실행의 대체 길 확인은 push-field-fallback.spec.ts
test.use({ launchOptions: { ...(process.env.CW_PW_CHROMIUM ? { executablePath: process.env.CW_PW_CHROMIUM } : {}), args: ['--enable-unsafe-webgpu'] } })
test('#118 CPU↔WebGPU 대조: 같은 seed·1/60초 고정 120단계 뒤 위치·속도·반경 안 수가 합의 오차 안 · 계산한 버퍼를 그리기가 그대로 읽음 · 자원 해제', async ({ page }) => {
  await page.goto('/')
  await page.waitForFunction(() => !!(globalThis as unknown as { __cwPushField?: unknown }).__cwPushField)
  const probe = await page.evaluate(() => (globalThis as unknown as { __cwPushField: { probe(): Promise<{ ok: boolean; reason: string }> } }).__cwPushField.probe())
  test.skip(!probe.ok, `이 브라우저에서 WebGPU 못 씀(${probe.reason}) — GPU 대조는 PC 몫(요청표 83)`)
  for (const [count, steps] of [[2000, 120], [10000, 120], [2000, 1200]] as const) {
    const r = await compare(page, count, steps)
    test.info().annotations.push({ type: `대조 ${count}개 ${steps}단계`, description: JSON.stringify({ label: r.label, diff: r.diff, cpuMs: +r.cpuMs.toFixed(1), gpuMs: r.gpuMs && +r.gpuMs.toFixed(1), draw: r.draw, moved: r.moved, inside: [r.insideCpu, r.insideGpu] }) })
    console.log(`#118 ${count}개 ${steps}단계`, r.label, JSON.stringify(r.diff), `cpu ${r.cpuMs.toFixed(1)}ms gpu(제출~읽기) ${r.gpuMs?.toFixed(1)}ms`, JSON.stringify(r.draw), `moved ${r.moved}`)
    expect(r.backend).toBe('webgpu')
    expect(r.diff!.n).toBe(count); expect(r.diff!.idMismatch).toBe(0)
    expect(r.ok, JSON.stringify(r.diff)).toBe(true)
    expect(r.insideCpu).toBeGreaterThan(0) // 규칙이 실제로 작동하는 장면(반경 안 입자가 있음)
    expect(r.draw!.lit).toBeGreaterThan(50) // 그리기 패스가 compute가 쓴 pos 버퍼를 인스턴스로 읽어 실제로 칠함
    if (r.probe.fallback || /swiftshader/i.test(r.probe.architecture ?? '')) expect(r.label).toMatch(/실제 GPU 아님/)
  }
  const c = await page.evaluate(() => (globalThis as unknown as { __cwPushField: { compare(o: object): Promise<{ counters: { created: number; destroyed: number } }> } }).__cwPushField.compare({ params: [{ id: 'count', base: 100 }], steps: 1 }))
  expect(c.counters.created).toBe(4); expect(c.counters.destroyed).toBe(4) // 대조할 때마다 만든 GPU 자원을 다 지움(쌓이지 않음)
})
