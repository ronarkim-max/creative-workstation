/**
 * JS-BOX-WAV-01 (사용자 2026-11-13: "자유 JS가 WAV 내보내기에서 0으로 처리되는 문제를 우선 개선 · 실시간 결과와 내보낸 결과의 일치성").
 * 등급: e2e(진짜 Chromium · 진짜 Worker 안의 QuickJS · 실제 소리 스레드와 OfflineAudioContext · 장치 없음 · 사용자 PC 아님).
 * 자유 코드(늘 0.5)가 식 소리의 높이를 정한다(200 + 400·x Hz): 값이 들어가면 약 400Hz, 0이면 200Hz.
 *  - 안 본 글일 때: 실제 소리 200Hz = 그려 낸 소리 200Hz(둘 다 0으로 — "안 본 자유 코드는 0으로"라고 말함)
 *  - 읽고 누른 뒤: 실제 소리 400Hz = 그려 낸 소리 400Hz(전에는 그려 낸 쪽만 200Hz였다)
 */
import { readFileSync } from 'node:fs'
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'

const JS = 'node-js-wav', VOICE = '1fa2e8ac-4fae-42a4-a322-7d8f230a758e'
function fixture(): Buffer {
  const p = JSON.parse(readFileSync(new URL('../fixtures/benchmarks/W3-ai-chaos-voice.v3.json', import.meta.url), 'utf8')), c = p.composition
  for (const id of ['edge-audio-result', 'c6a3d919-8276-4164-8c2b-9fb822977442']) { delete c.edges[id]; c.edgeOrder = c.edgeOrder.filter((e: string) => e !== id) } // FM 소리는 빼고(식 소리 하나만), 식 소리의 입력은 자유 코드만
  c.nodes[VOICE].code.source = 'ph = (ph + (200 + 400 * x) * dt) % 1; sin(2 * pi * ph) * 0.8'
  c.nodes[JS] = { id: JS, kind: 'mapper', label: '높이 정하는 자유 코드', mock: false, effects: ['stateful', 'reads-time', 'random'], js: { source: 'let n = 0\nfunction step(x, t, dt) { n++; return 0.5 }' }, tags: ['js-box'], params: [], feedthrough: [],
    ports: [{ id: 'in', label: 'x', direction: 'in', domain: 'control', accepts: 'multi', combine: 'control-sum' }, { id: 'out', label: 'Value', direction: 'out', domain: 'control' }] }
  c.nodeOrder.push(JS); p.layout.nodes[JS] = { x: 0, y: 640 }
  c.edges['edge-js-voice'] = { id: 'edge-js-voice', source: { nodeId: JS, portId: 'out' }, target: { nodeId: VOICE, portId: 'in' } }; c.edgeOrder.push('edge-js-voice')
  return Buffer.from(JSON.stringify(p))
}

test('JS-BOX-WAV-01: 자유 코드가 정한 소리 높이가 실제 소리와 그려 낸 소리(WAV)에서 같다 — 안 본 글이면 둘 다 0(200Hz), 읽고 누르면 둘 다 값이 들어감(400Hz) @realtime', async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 0.5)
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'js-wav.v3.json', mimeType: 'application/json', buffer: fixture() })
  const dlg = page.getByRole('alertdialog', { name: '저장하지 않은 변경' }); if (await dlg.isVisible().catch(() => false)) await dlg.getByRole('button', { name: '저장하지 않고 계속' }).click()
  // 버전 하나(나란히 재기 칸을 열려면) — 원래 작품은 그대로
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: '법칙이 다른 후보 만들기' }).click()
  await expect(page.locator('.loop-toast')).toContainText('버전으로 만들었어요')
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('region', { name: '결과 전용 화면' }).hover(); await page.getByRole('button', { name: '소리 켜기' }).click()
  const canvas = page.getByTestId('clean-result-canvas'), meter = page.getByTestId('audio-plug-meter')
  await expect(canvas).toHaveAttribute('data-expr-engine', 'ready')
  // 세기는 보지 않는다: "법칙이 다른 후보 만들기"가 값만 흔든 후보(버전)를 화면에 올리는데 그 후보의 소리 크기(Level)는 만들 때마다 다르다(0.01~0.9). 이 시험이 보는 것은 높이(자유 코드가 정함)
  await expect(meter).toHaveAttribute('data-audio-state', 'sounding', { timeout: 15_000 })
  // 실제 소리의 높이 = 0 지나기 빈도 15표본의 중앙값(PD-07·EXPR-MEMORY-01과 같은 방식)
  const pitch = async () => { const xs: number[] = []; for (let i = 0; i < 15; i++) { await page.waitForTimeout(80); xs.push(Number(await meter.getAttribute('data-audio-zc'))) } xs.sort((a, b) => a - b); return xs[7]! }
  const pitchUntil = async (ok: (hz: number) => boolean) => { let hz = Number.NaN; for (let k = 0; k < 4; k++) { hz = await pitch(); if (ok(hz)) break } return hz }
  // 그려 낸 소리(원래 작품 · 처음 6초)의 사실: 버전 나란히 재기의 "소리 듣기"가 쓰는 같은 renderWork
  const box = page.getByRole('region', { name: '버전 나란히 재기' })
  const openCompare = async () => {
    if (!(await box.isVisible().catch(() => false))) await page.getByRole('navigation', { name: '버전 비교' }).getByRole('button', { name: '나무' }).click()
    await box.getByRole('button', { name: /버전 나란히 재기\(같은 시계로\)|다시 재기/ }).click()
    await expect(box).toContainText('처음부터 같은 시계·같은 seed로 다시 돌림')
  }
  const listen = box.getByRole('button', { name: /^소리 듣기: / }).first(), status = box.getByRole('status')
  const rendered = async () => {
    await openCompare(); await listen.click(); await expect(status).toContainText('재생 중(6초', { timeout: 40_000 })
    const facts = (await status.getAttribute('data-render'))!, note = await status.innerText()
    await listen.click() // 멈춤
    return { zc: Number(/zc=([\d.]+)/.exec(facts)![1]), js: /js=([^;]+)/.exec(facts)![1]!, note }
  }
  // 1) 안 본 글: 실제 소리도 그려 낸 소리도 자유 코드를 0으로 → 200Hz
  const liveBlocked = await pitchUntil((hz) => hz > 185 && hz < 215)
  expect(liveBlocked).toBeGreaterThan(185); expect(liveBlocked).toBeLessThan(215)
  const outBlocked = await rendered()
  expect(outBlocked.zc).toBeGreaterThan(195); expect(outBlocked.zc).toBeLessThan(205); expect(outBlocked.js).toBe('0/1/0'); expect(outBlocked.note).toContain('안 본 자유 코드 1개는 0으로')
  // 2) 읽고 누름 → 실제 소리 400Hz
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('complementary', { name: '작품 구성' }).getByRole('button', { name: '높이 정하는 자유 코드', exact: true }).click()
  await page.getByLabel('Inspector').getByTestId('js-box-approve').click()
  await expect(page.getByLabel('Inspector').getByTestId('js-box')).toHaveAttribute('data-js-value', '0.5', { timeout: 15_000 })
  await page.getByRole('button', { name: '결과', exact: true }).click()
  const liveUsed = await pitchUntil((hz) => hz > 380 && hz < 420)
  expect(liveUsed).toBeGreaterThan(380); expect(liveUsed).toBeLessThan(420)
  // 3) 그려 낸 소리도 400Hz(전에는 200Hz였다) — 처음 두 바퀴(약 0.07초)는 값이 아직 안 와 200Hz라 평균이 아주 조금 낮음
  const outUsed = await rendered()
  expect(outUsed.zc).toBeGreaterThan(395); expect(outUsed.zc).toBeLessThan(405); expect(outUsed.js).toBe('1/0/0'); expect(outUsed.note).toContain('자유 코드 1개 들어감')
  expect(Math.abs(outUsed.zc - liveUsed)).toBeLessThan(20) // 실제 소리 ≈ 그려 낸 소리
})
