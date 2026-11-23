/**
 * BLEND-EMBED-01(#112) 갈래 C — "3D 계산이 늦어져도 오디오가 계속 도는지"(사용자 11-17 08:52 · 이슈 완료 조건 3)를 진짜 Chromium·진짜 음악 엔진(AudioWorklet MusicPlayer)에서.
 * 박 ↔ 면적 잇기(beat-area-example): 시퀀서 킥 박 → GN 'Spread' → (사이드카) 평가 면적 → 베이스 FM 변조 지수(연주 값 — transport.update에 사본).
 * 사이드카는 **느린 가짜**(평가마다 2초 늦게 · 시험 전용 — 실제 Blender 아님): 실제 Blender 종단은 사이드카 갈래 A·메인의 Windows 실측.
 * 등급: e2e-real-audio + fake-sidecar.
 */
import { test, expect } from './fixtures.ts'
import { fileURLToPath } from 'node:url'
import { rolldown } from 'rolldown'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))
async function bundle() {
  const b = await rolldown({ input: here('../src/app/blend-link-test-entry.ts'), platform: 'browser', logLevel: 'warn' })
  try { const { output } = await b.generate({ format: 'iife' }); return (output.find((o) => o.type === 'chunk') as { code: string }).code } finally { await b.close() }
}

test('@realtime #112 C: 음악 재생 중 3D 평가가 2초씩 늦어도 오디오 놓침 0 · 소리 계속 · 늦은 답이 최신 값을 덮지 않음', async ({ page }) => {
  test.setTimeout(120_000)
  await page.addInitScript({ content: await bundle() })
  await page.goto('/')
  await page.mouse.click(5, 5) // 소리 켜기 몸짓
  const out = await page.evaluate(async () => {
    type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
    const g = globalThis as Any, api = g.__blendLink, t = g.__cwMusic.transport
    let n = 0
    const { music, links } = api.beatAreaExample((p: string) => `${p}-${++n}`)
    await t.play(music, 0)
    const side = api.fakeSlowSidecar({ delayMs: (r: Any) => (r.type === 'evaluate' ? 2000 : 30) })
    const overrides = new Map()
    const sentIdx: number[] = []
    const link = new api.BlendLink(links, {
      send: side.send, nowMs: () => performance.now(), gen: () => ({ work: 'w', seq: 0 }),
      onMusicParam: (tgt: Any, value: number) => { overrides.set('fm', { ...tgt, value }); sentIdx.push(value); t.update(api.musicPerformCopy(music, overrides)) },
    }, { minIntervalMs: 33, staleMs: 4000, musicMinIntervalMs: 0 })
    // 화면 바퀴: 들리는 위치로 박 봉우리를 넣고 tick — 메인 스레드는 기다리지 않음
    const raf = (f: () => void) => (g.requestAnimationFrame as (f: () => void) => number)(f)
    const frames: number[] = []
    const t0 = performance.now()
    await new Promise<void>((done) => { const step = () => { frames.push(performance.now()); link.feedMusic(music, t.heardTick()); link.tick(); if (performance.now() - t0 < 9000) raf(step); else done() }; raf(step) })
    await new Promise((r) => setTimeout(r, 2500)) // 마지막 날아간 답까지
    const gaps = frames.slice(1).map((f, i) => f - frames[i]!)
    const last = side.log.filter((r: Any) => r.type === 'edit').at(-1)
    const lastSpread = last.edits[0].value
    const fmNow = t.current.tracks.find((x: Any) => x.id === links.outputs[0].target.trackId).chain.find((m: Any) => m.id === links.outputs[0].target.moduleId).params.index
    const r = { applied: t.applied.length, missed: t.missed.length, reportMissed: t.report?.missed ?? -1, stats: { ...link.stats }, maxGap: Math.max(...gaps), frames: frames.length, edits: side.log.filter((x: Any) => x.type === 'edit').length, fmNow, expect: api.mapRange(api.branchArea(lastSpread), links.outputs[0].map), docIndex: music.tracks.find((x: Any) => x.id === links.outputs[0].target.trackId).chain.find((m: Any) => m.id === links.outputs[0].target.moduleId).params.index }
    t.stop()
    return r
  })
  // 오디오: 9초 동안 음이 계속 적용되고 놓침 0(3D 답을 기다리지 않음)
  expect(out.applied).toBeGreaterThan(40)
  expect(out.missed).toBe(0)
  expect(out.reportMissed).toBe(0)
  // 화면 바퀴도 막히지 않음(3D 답을 기다리는 동안 계속 돎)
  expect(out.frames).toBeGreaterThan(200)
  expect(out.maxGap).toBeLessThan(500)
  // 3D는 따라올 만큼만: 2초 평가 동안 한 번에 하나 — 9초에 많아야 5번 남짓, 그사이 값은 합쳐짐
  expect(out.edits).toBeLessThanOrEqual(6); expect(out.edits).toBeGreaterThanOrEqual(3)
  expect(out.stats.coalesced).toBeGreaterThan(100)
  expect(out.stats.replies).toBeGreaterThanOrEqual(3)
  // 음악 엔진이 쓴 FM 지수 = 마지막으로 보낸 Spread의 면적(늦은 답이 덮지 않음) · 작품 문서는 그대로(연주 값)
  expect(out.fmNow).toBeCloseTo(out.expect, 5)
  expect(out.docIndex).toBe(2.5)
})
