/**
 * REF-ATTACH-01(#111) 갈래 B — 진짜 Chromium에서 실제 파일 해독(createImageBitmap · <video> seek · decodeAudioData)으로 근거를 읽고,
 * **같은 파일 이름 · 내용만 다른** 통제 입력(e2e/assets/ref/{a,b}/ — 만든 방법: make-assets.py)에서 근거가 실제로 달라지는지 본다.
 * 분석기는 시험 전용 입구(ref-analyze-entry.ts)를 묶어 init script로 싣는다(앱 화면 경로는 갈래 A 시험). 등급: e2e-real-decode.
 */
import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { rolldown } from 'rolldown'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))
async function bundle() {
  const b = await rolldown({ input: here('../src/app/ref-analyze-test-entry.ts'), platform: 'browser', logLevel: 'warn' })
  try { const { output } = await b.generate({ format: 'iife' }); return (output.find((o) => o.type === 'chunk') as { code: string }).code } finally { await b.close() }
}
const b64 = (tag: string, f: string) => readFileSync(here(`./assets/ref/${tag}/${f}`)).toString('base64')

type Ev = { id: string; feature: string; grade: string; data: Record<string, unknown>; span?: { from: number; to: number } }
type St = { state: string; evidence?: Ev[]; notRead?: string[]; why?: string }

test('#111 B: 사진·영상(소리 포함)·Max 패치를 실제로 해독 — 같은 이름·같은 요청에서 내용만 바꾸면 근거가 달라짐', async ({ page }) => {
  test.setTimeout(120_000)
  await page.addInitScript({ content: await bundle() })
  await page.goto('/')
  const run = (tag: string, file: string, kind: string, mime: string) => page.evaluate(async ([data, name, kind, mime]) => {
    const bytes = Uint8Array.from(atob(data!), (c) => c.charCodeAt(0)), blob = new Blob([bytes], { type: mime })
    const a = { id: `${kind}-1`, kind, name, bytes: bytes.length, mime, ordinal: 1 }
    const api = (globalThis as unknown as { __refAnalyze: { analyzeRef: (b: Blob, a: unknown, s: AbortSignal, d?: unknown) => Promise<unknown> } }).__refAnalyze
    return api.analyzeRef(blob, a, new AbortController().signal, { spans: [{ from: 4, to: 10 }] })
  }, [b64(tag, file), file, kind, mime] as const) as Promise<St>
  const get = (s: St, f: string, part?: string) => s.evidence!.find((e) => e.feature === f && (!part || e.id.includes(part)))!

  // 사진: 같은 photo.png — 따뜻한 색 vs 차가운 색
  const pa = await run('a', 'photo.png', 'image', 'image/png'), pb = await run('b', 'photo.png', 'image', 'image/png')
  expect(pa.state).toBe('ok'); expect(pb.state).toBe('ok')
  const top = (s: St) => (get(s, 'palette').data as { colors: string[] }).colors[0]!
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
  const [ra, , ba] = rgb(top(pa)), [rb, , bb] = rgb(top(pb))
  expect(ra).toBeGreaterThan(ba); expect(bb).toBeGreaterThan(rb) // 따뜻한 쪽은 빨강이, 차가운 쪽은 파랑이 큼

  // 영상: 같은 clip.webm — 4~10초 떨림 0.5초 vs 1.0초 · 딸깍 120 vs 80 BPM
  const va = await run('a', 'clip.webm', 'video', 'video/webm'), vb = await run('b', 'clip.webm', 'video', 'video/webm')
  expect(va.state, va.why).toBe('ok'); expect(vb.state, vb.why).toBe('ok')
  const per = (s: St) => get(s, 'period', 'ask4-10')
  expect(per(va).span).toEqual({ from: 4, to: 10 })
  expect((per(va).data as { seconds: number }).seconds).toBeGreaterThan(0.4); expect((per(va).data as { seconds: number }).seconds).toBeLessThan(0.6)
  expect((per(vb).data as { seconds: number }).seconds).toBeGreaterThan(0.85); expect((per(vb).data as { seconds: number }).seconds).toBeLessThan(1.15)
  expect((get(va, 'motion', 'w1').data as { mean: number }).mean).toBeLessThan(0.002) // 0~4초는 멈춤(압축 잡음 정도)
  expect((get(va, 'motion', 'w5').data as { mean: number }).mean).toBeGreaterThan(0.005)
  const bpm = (s: St) => (get(s, 'audio-tempo').data as { bpm: number }).bpm
  expect(Math.abs(bpm(va) - 120)).toBeLessThan(6); expect(Math.abs(bpm(vb) - 80)).toBeLessThan(6)

  // Max: 같은 patch.maxpat — 세기 변조 vs 주파수 변조
  const ma = await run('a', 'patch.maxpat', 'project', 'application/json'), mb = await run('b', 'patch.maxpat', 'project', 'application/json')
  const kinds = (s: St) => (get(s, 'modulation').data as { kinds: string[] }).kinds
  expect(kinds(ma)).toContain('발진기 → 곱하기(세기 변조)'); expect(kinds(mb)).toContain('발진기 → 발진기(주파수·위상 변조)')
  expect(get(ma, 'modulation').grade).toBe('structure')
})

test('#111 B: 깨진 사진·소리 없는 영상·TD 파일 — 파일별로 알리고 멈추지 않음', async ({ page }) => {
  await page.addInitScript({ content: await bundle() })
  await page.goto('/')
  const out = await page.evaluate(async () => {
    const api = (globalThis as unknown as { __refAnalyze: { analyzeRef: (b: Blob, a: unknown, s: AbortSignal) => Promise<{ state: string; why?: string }> } }).__refAnalyze
    const s = new AbortController().signal
    const bad = await api.analyzeRef(new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }), { id: 'i', kind: 'image', name: 'x.png', bytes: 3, mime: 'image/png', ordinal: 1 }, s)
    const vid = await api.analyzeRef(new Blob([new Uint8Array([1, 2, 3])], { type: 'video/webm' }), { id: 'v', kind: 'video', name: 'x.webm', bytes: 3, mime: 'video/webm', ordinal: 1 }, s)
    const td = await api.analyzeRef(new Blob(['x']), { id: 'p', kind: 'project', name: 'x.toe', bytes: 1, mime: '', ordinal: 1 }, s)
    return { bad, vid, td }
  })
  expect(out.bad.state).toBe('failed'); expect(out.vid.state).toBe('failed'); expect(out.td.state).toBe('unsupported')
  expect(out.td.why).toContain('TouchDesigner')
})
