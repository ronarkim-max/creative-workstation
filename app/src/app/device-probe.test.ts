import { describe, expect, it } from 'vitest'
import { analyseProbe, probeBottomUp, probeTopDown, PROBE_H, PROBE_W, runPictureProbe } from './device-probe.ts'

/** 위에서 본 그림을 바꾸기(TD가 그림을 돌리거나 뒤집었다고 치고) */
function transform(src: Uint8Array, w: number, h: number, f: (x: number, y: number) => [number, number]): Uint8Array {
  const out = new Uint8Array(src.length)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [sx, sy] = f(x, y); out.set(src.subarray((sy * w + sx) * 4, (sy * w + sx) * 4 + 4), (y * w + x) * 4) }
  return out
}
const W = 160, H = 90

describe('CW-105 그림 방향 시험(DEVICE-KIT-01)', () => {
  it('그대로 돌아오면 ok · 색 차 0 · 크기 차 0', () => {
    const r = analyseProbe(probeTopDown(W, H), W, H, { width: W, height: H })
    expect(r.orientation).toBe('ok'); expect(r.colourError).toBe(0); expect(r.aspectError).toBe(0)
  })
  it('위아래·좌우·180° 뒤집힘을 각각 알아봄(결과만 보고 성공이라 하지 않게)', () => {
    const p = probeTopDown(W, H)
    expect(analyseProbe(transform(p, W, H, (x, y) => [x, H - 1 - y]), W, H).orientation).toBe('flipped-v')
    expect(analyseProbe(transform(p, W, H, (x, y) => [W - 1 - x, y]), W, H).orientation).toBe('flipped-h')
    expect(analyseProbe(transform(p, W, H, (x, y) => [W - 1 - x, H - 1 - y]), W, H).orientation).toBe('rotated')
    expect(analyseProbe(new Uint8Array(W * H * 4), W, H).orientation).toBe('unknown')
  })
  it('보내는 모양은 아래 줄부터 — 그 줄을 다시 뒤집으면 위에서 본 무늬', () => {
    const b = probeBottomUp(W, H), t = probeTopDown(W, H), row = W * 4
    expect(b.rgba.subarray(0, row)).toEqual(t.subarray((H - 1) * row, H * row))
    expect(probeBottomUp().width).toBe(PROBE_W); expect(probeBottomUp().height).toBe(PROBE_H)
  })
  it('투명 띠: 자홍이 보이면 shown, 검으면 hidden · 색이 바래면 색 차로 드러남 · 늘어나면 크기 차', () => {
    const p = probeTopDown(W, H)
    expect(analyseProbe(p, W, H).alphaStripe).toBe('shown')
    const hidden = p.slice(); for (let i = 0; i < hidden.length; i += 4) if (hidden[i + 3] === 0) { hidden[i] = 0; hidden[i + 1] = 0; hidden[i + 2] = 0 }
    expect(analyseProbe(hidden, W, H).alphaStripe).toBe('hidden')
    const faded = p.map((v, i) => (i % 4 === 3 ? v : Math.round(v * 0.7)))
    const f = analyseProbe(faded, W, H); expect(f.orientation).toBe('ok'); expect(f.colourError).toBeGreaterThan(60)
    expect(analyseProbe(probeTopDown(W, W), W, W, { width: W, height: H }).aspectError).toBeGreaterThan(0.4)
  })
  it('한 번 재기: 보내기 실패·그림 안 옴도 이유와 함께 기록 · 성공이면 분석을 기록', async () => {
    const notes: object[] = [], holds: number[] = []
    const base = { note: async (x: object) => { notes.push(x) }, hold: (ms: number) => { holds.push(ms) } }
    expect(await runPictureProbe({ ...base, send: async () => ({ status: 'not-connected' }), nextFrame: async () => null })).toEqual({ kind: 'picture-probe', failed: '보내기 not-connected' })
    expect(await runPictureProbe({ ...base, send: async () => ({ status: 'sent' }), nextFrame: async () => null })).toMatchObject({ failed: /3초/ })
    const ok = await runPictureProbe({ ...base, send: async () => ({ status: 'sent' }), nextFrame: async () => ({ width: W, height: H, rgba: probeTopDown(W, H) }) })
    expect(ok).toMatchObject({ orientation: 'ok', colourError: 0 })
    expect(notes).toHaveLength(3); expect(holds.every((h) => h > 0)).toBe(true)
    const sends: number[] = []; await runPictureProbe({ ...base, send: async (x) => { sends.push(x.width); return { status: 'sent' } }, nextFrame: async () => null })
    expect(sends.at(-1)).toBe(16) // 시험 뒤 TD from_app을 검게 비움
  })
})
