/**
 * EXP-SAMPLE-SCHED-01 ① 지금 길의 적용 오차 재현 — 진짜 앱(빌드본) · 진짜 Chromium · 진짜 Web Audio(장치 없는 기계의 가짜 출력) · 등급 e2e(실험).
 * 같은 작은 작품: FM 소리 하나(변조 관계 'ratio'를 첫 값으로) → 결과. "다음 박에" 예약(모의 제안: ratio를 한 칸 올림) → 실제로 변조기 주파수를 바꾸라고
 * Web Audio에 말한 순간(setTargetAtTime의 시작 시각)과 그 박 경계의 오디오 시각을 견준다. 화면 버벅임 = 메인 스레드를 주기적으로 막음.
 * 재는 것: 목표 박 경계(예약 순간의 결과 시계↔오디오 시계 짝으로 옮김) 대비 "바꾸기 시작" 시각 · 지금 길은 그 뒤 30ms 시정수로 서서히(90%까지 +69ms).
 * 결과 JSON = experiments/sample-sched/bench/current-path.json (시험이 씀 — 수치는 이 기계·이 실행의 것).
 */
import { expect } from '@playwright/test'
import { writeFileSync, mkdirSync } from 'node:fs'
import { test } from './fixtures.ts'
import { firstArtworkProject } from '../src/loop/artwork.ts'
import { serializeProject } from '../src/model/format.ts'

const CARRIER = 220
function smallWork(): Buffer {
  const p = structuredClone(firstArtworkProject()), c = p.composition
  const keep = new Set(['node-audio-fm', 'node-result'])
  for (const id of [...c.nodeOrder]) if (!keep.has(id)) delete c.nodes[id]
  c.nodeOrder = ['node-audio-fm', 'node-result']
  for (const id of [...c.edgeOrder]) { const e = c.edges[id]!; if (!keep.has(e.source.nodeId) || !keep.has(e.target.nodeId)) { delete c.edges[id] } }
  c.edgeOrder = c.edgeOrder.filter((id) => c.edges[id])
  const fm = c.nodes['node-audio-fm']!
  fm.params = [{ id: 'ratio', label: '변조 비', base: 1, min: 0.01, max: 16 }, ...fm.params.map((q) => (q.id === 'carrier' ? { ...q, base: CARRIER } : q))]
  for (const k of Object.keys(p.layout.nodes)) if (!keep.has(k)) delete p.layout.nodes[k]
  return Buffer.from(serializeProject(p), 'utf8')
}

// 페이지 안에서 도는 관찰기(DOM 형은 이 시험 tsconfig에 없어 작은 모양으로 적음)
const PROBE = () => {
  type Ctx = { currentTime: number; sampleRate: number }
  type Param = { setTargetAtTime(v: number, start: number, tc: number): unknown }
  const g = globalThis as unknown as Record<string, unknown> & { AudioContext: new (o?: unknown) => Ctx; AudioParam: { prototype: Param }; performance: { now(): number } }
  const ctxs: Ctx[] = []; g.__cwCtxs = ctxs
  const Orig = g.AudioContext
  g.AudioContext = class extends (Orig as unknown as new (o?: unknown) => object) { constructor(o?: unknown) { super(o); ctxs.push(this as unknown as Ctx) } } as unknown as typeof Orig
  const sets: { v: number; start: number; at: number; perf: number }[] = []; g.__cwSets = sets
  const orig = g.AudioParam.prototype.setTargetAtTime
  g.AudioParam.prototype.setTargetAtTime = function (this: Param, v: number, start: number, tc: number) { if (sets.length < 400000) sets.push({ v, start, at: ctxs[0]?.currentTime ?? -1, perf: g.performance.now() }); return orig.call(this, v, start, tc) }
  const events: Record<string, unknown>[] = []; g.__cwEvents = events
  g.__cwExpProbe = (e: Record<string, unknown>) => { const c = ctxs[0]; events.push({ ...e, audio: c ? c.currentTime : null, perf: g.performance.now() }) }
  let timer: ReturnType<typeof setInterval> | null = null
  g.__cwStutter = (blockMs: number, everyMs: number) => { if (timer) clearInterval(timer); timer = null; if (blockMs > 0) timer = setInterval(() => { const t = g.performance.now(); while (g.performance.now() - t < blockMs) { /* 메인 스레드를 막음 = 화면 버벅임 */ } }, everyMs) }
}

test('EXP ① 지금 길: "다음 박에 변조 비 바꾸기"가 박 경계에서 얼마나 늦게·서서히 바뀌나 — 버벅임 없음 / 있음', async ({ page }) => {
  test.setTimeout(240_000)
  await page.addInitScript(PROBE)
  await page.goto('/?start=example')
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'exp-fm.v3.json', mimeType: 'application/json', buffer: smallWork() })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  const stage = page.getByRole('region', { name: '결과 전용 화면' })
  await stage.hover(); await page.getByRole('button', { name: '소리 켜기' }).click()
  await expect(page.getByTestId('audio-plug-meter')).toHaveAttribute('data-audio-state', 'sounding')
  await page.getByRole('button', { name: '나란히', exact: true }).click()
  await page.getByRole('switch', { name: 'AI 요청' }).or(page.getByRole('button', { name: 'AI 요청', exact: true })).first().click()
  await page.getByRole('region', { name: 'AI 요청' }).locator('summary', { hasText: '모의 제안 시험' }).click()
  await page.getByRole('region', { name: 'AI 요청' }).getByRole('button', { name: '선택 대상에 제안 만들기' }).click()
  await page.getByRole('switch', { name: '변경 검토' }).or(page.getByRole('button', { name: '변경 검토', exact: true })).first().click()
  const sched = page.getByRole('group', { name: '박자에 맞춰 적용' })
  await sched.getByRole('button', { name: /박자 켜기/ }).click()
  // 첫 제안은 박자 켜기 전에 만든 것 — 그대로 예약해도 되지만 같은 조건을 위해 이 제안부터 시험에 씀
  let ratioNow = 1
  const STEP = (16 - 0.01) / 10
  // 모의 제안 규칙(panels.tsx propose): 다음 = 지금 + (최대−최소)/10, 최대를 넘으면 지금 − 한 칸. 첫 제안(박자 켜기 전에 만든 것)이 첫 시험에 쓰임
  const nextRatio = () => { ratioNow = ratioNow + STEP > 16 ? ratioNow - STEP : ratioNow + STEP; return ratioNow }
  const rows: Record<string, unknown>[] = []
  const once = async (label: string) => {
    if (!(await page.getByRole('group', { name: '박자에 맞춰 적용' }).isVisible())) {
      // 변경 검토를 열면 AI 요청 칸이 닫힌다 — 다시 열어 새 모의 제안 → 변경 검토
      await page.getByRole('switch', { name: 'AI 요청' }).or(page.getByRole('button', { name: 'AI 요청', exact: true })).first().click()
      const ai = page.getByRole('region', { name: 'AI 요청' })
      const sum = ai.locator('details', { hasText: '모의 제안 시험' })
      if (!(await sum.getAttribute('open').catch(() => null) !== null)) await ai.locator('summary', { hasText: '모의 제안 시험' }).click()
      await ai.getByRole('button', { name: '선택 대상에 제안 만들기' }).click()
      await page.getByRole('switch', { name: '변경 검토' }).or(page.getByRole('button', { name: '변경 검토', exact: true })).first().click()
    }
    const sched2 = page.getByRole('group', { name: '박자에 맞춰 적용' })
    await sched2.getByLabel('적용 시점').selectOption('beat')
    const before = await page.evaluate(() => ((globalThis as unknown as { __cwEvents: unknown[] }).__cwEvents.length))
    await sched2.getByRole('button', { name: '박자에 맞춰 적용' }).click()
    await expect.poll(() => page.evaluate((b) => (globalThis as unknown as { __cwEvents: { kind: string }[] }).__cwEvents.slice(b).some((e) => e.kind !== 'armed'), before), { timeout: 15000 }).toBe(true)
    await page.waitForTimeout(400) // 적용 다음 바퀴의 Web Audio 호출까지
    const r = await page.evaluate(({ before, carrier, ratio }) => {
      const g = globalThis as unknown as { __cwEvents: { kind: string; resultNow: number; target?: number; audio: number | null }[]; __cwSets: { v: number; start: number }[]; __cwCtxs: { sampleRate: number }[] }
      const ev = g.__cwEvents.slice(before), armed = ev.find((e) => e.kind === 'armed')!, done = ev.find((e) => e.kind !== 'armed')!
      const sr = g.__cwCtxs[0]!.sampleRate, targetAudio = armed.audio! + (armed.target! - armed.resultNow)
      // 변조기 주파수 = carrier × 새 비(모의 제안의 다음 값) — 그 값으로 가라는 첫 호출(다른 소리 값과 섞이지 않게 값으로 찾음)
      const want = carrier * ratio, call = g.__cwSets.find((s) => s.start >= armed.audio! - 1e-6 && Math.abs(s.v - want) < 1e-6 * want)
      return { sr, state: done.kind, ratio, armedResult: armed.resultNow, armedAudio: armed.audio!, target: armed.target!, committedResult: done.resultNow, committedAudio: done.audio, targetAudio, changeStart: call?.start ?? null, newMod: call?.v ?? null }
    }, { before, carrier: CARRIER, ratio: nextRatio() })
    const err = r.changeStart === null ? null : r.changeStart - r.targetAudio
    rows.push({ label, ...r, startErrMs: err === null ? null : err * 1000, startErrSamples: err === null ? null : Math.round(err * r.sr), reach90Ms: err === null ? null : err * 1000 + 30 * Math.log(10), commitToWebAudioMs: r.changeStart === null || r.committedAudio === null ? null : (r.changeStart - r.committedAudio) * 1000, lateByResultMs: (r.committedResult - r.target) * 1000, audioPerResult: r.committedAudio === null ? null : (r.committedAudio - r.armedAudio) / (r.committedResult - r.armedResult) })
  }
  for (let i = 0; i < 5; i++) await once('버벅임 없음')
  await page.evaluate(() => (globalThis as unknown as { __cwStutter: (a: number, b: number) => void }).__cwStutter(70, 100))
  for (let i = 0; i < 5; i++) await once('버벅임(100ms마다 70ms 막음)')
  await page.evaluate(() => (globalThis as unknown as { __cwStutter: (a: number, b: number) => void }).__cwStutter(0, 0))
  mkdirSync(new URL('../../experiments/sample-sched/bench/', import.meta.url), { recursive: true })
  writeFileSync(new URL(`../../experiments/sample-sched/bench/${process.env.CW_PACKAGED_APP ? 'packaged-' : ''}current-path.json`, import.meta.url), JSON.stringify({ when: new Date().toISOString(), grade: 'e2e 실험(Chromium 가짜 출력 장치 · 이 기계)', carrier: CARRIER, rows }, null, 1))
  console.log(JSON.stringify(rows.map((r) => [r.label, r.state, r.startErrSamples, r.commitToWebAudioMs, r.lateByResultMs, r.audioPerResult])))
  // 이 시험은 재현(측정)이다 — 지금 길이 샘플 정확하지 않다는 것을 기록. 적용은 됐어야 함(정시 판정은 하지 않음)
  for (const r of rows) expect(r.changeStart, `${String(r.label)}: 새 변조 비가 Web Audio에 들어가야 함`).not.toBeNull()
})
