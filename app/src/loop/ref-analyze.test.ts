/**
 * REF-ATTACH-01(#111) 갈래 B — 근거가 **실제 내용에 따라** 달라지는지(같은 파일 이름·같은 요청, 내용만 다름).
 * 사진·영상은 픽셀·프레임 배열을 직접 만들어 순수 계산을 시험(브라우저 해독은 e2e/ref-analyze.spec.ts).
 * Max는 e2e 자산(app/e2e/assets/ref/{a,b}/patch.maxpat — 같은 이름, 세기 변조 vs 주파수 변조)을 그대로 읽음.
 */
import { describe, expect, it } from 'vitest'
import maxA from '../../e2e/assets/ref/a/patch.maxpat?raw'
import maxB from '../../e2e/assets/ref/b/patch.maxpat?raw'
import { imageEvidence, palette } from './ref-analyze-image.ts'
import { audioEvidence, periodOf, videoEvidence, type GrayFrame } from './ref-analyze-video.ts'
import { analyzeProject, renatEvidence } from './ref-analyze-project.ts'
import { analyzeRef } from './ref-analyze.ts'
import type { Evidence, RefAttachment } from './ref-evidence.ts'
import { createSeedProject } from '../model/seed.ts'
import { serializeProject } from '../model/format.ts'

const att = (kind: RefAttachment['kind'], name: string, id = `${kind}-1`): RefAttachment => ({ id, kind, name, bytes: 0, mime: '', ordinal: 1 })
const sig = () => new AbortController().signal
const of = (ev: readonly Evidence[], f: string, idPart?: string) => ev.find((e) => e.feature === f && (!idPart || e.id.includes(idPart)))!

function img(w: number, h: number, f: (x: number, y: number) => [number, number, number]) {
  const px = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = f(x, y), i = (y * w + x) * 4; px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = 255 }
  return px
}

describe('사진 근거', () => {
  const warm = img(48, 32, (x) => (x < 24 ? [200, 70, 40] : [240, 170, 60]))
  const cool = img(48, 32, (x) => (x < 24 ? [30, 60, 140] : [90, 160, 230]))
  it('같은 구도·다른 색 → 주된 색이 실제 픽셀 색(결정적)', () => {
    const a = palette(warm), b = palette(cool)
    expect(a.colors).toEqual(palette(warm).colors) // 같은 입력 = 같은 답
    expect(a.colors.sort()).toEqual(['#c84628', '#f0aa3c'])
    expect(b.colors.sort()).toEqual(['#1e3c8c', '#5aa0e6'])
    expect(a.weights.reduce((p, q) => p + q, 0)).toBeCloseTo(1, 3)
  })
  it('배치·질감: 밝은 것이 오른쪽이면 무게중심이 오른쪽 · 결이 거칠면 결 값이 큼', () => {
    const right = img(40, 40, (x, y) => (x > 28 && y > 10 && y < 30 ? [255, 255, 255] : [0, 0, 0]))
    const left = img(40, 40, (x, y) => (x < 12 && y > 10 && y < 30 ? [255, 255, 255] : [0, 0, 0]))
    const noisy = img(40, 40, (x, y) => (((x * 7 + y * 13) % 5) < 2 ? [255, 255, 255] : [0, 0, 0]))
    const e = (px: Uint8ClampedArray) => imageEvidence(px, 40, 40, att('image', 'p.png'), { w: 40, h: 40 })
    const lr = (of(e(right), 'layout').data as { centroid: number[] }).centroid[0]!, ll = (of(e(left), 'layout').data as { centroid: number[] }).centroid[0]!
    expect(lr).toBeGreaterThan(0.7); expect(ll).toBeLessThan(0.3)
    expect((of(e(noisy), 'texture').data as { grain: number }).grain).toBeGreaterThan((of(e(right), 'texture').data as { grain: number }).grain * 3)
    for (const x of e(right)) expect(x.grade).toBe('measured')
  })
})

/** 12초 · 초당 12장 · 4~10초에만 밝은 점이 가로로 흔들림(주기 per초) */
function shakeFrames(per: number, fps = 12, dur = 12): GrayFrame[] {
  const w = 32, h = 24, out: GrayFrame[] = []
  for (let k = 0; k <= dur * fps; k++) {
    const t = k / fps, g = new Float32Array(w * h), dx = t >= 4 && t < 10 ? 6 * Math.sin((2 * Math.PI * t) / per) : 0
    const cx = Math.round(w / 2 + dx)
    for (let y = 9; y < 15; y++) for (let x = cx - 3; x < cx + 3; x++) g[y * w + x] = 1
    out.push({ t, w, h, g })
  }
  return out
}

describe('영상 근거', () => {
  const a = att('video', 'clip.webm')
  it('사람이 적은 구간(4~10초)의 떨림 주기가 실제 움직임대로 · 구간 밖은 움직임 0', () => {
    for (const per of [0.5, 1.0]) {
      const ev = videoEvidence(a, shakeFrames(per), 12, 12, [{ from: 4, to: 10 }])
      const p = of(ev, 'period', 'ask4-10')
      expect(p.span).toEqual({ from: 4, to: 10 })
      expect((p.data as { seconds: number }).seconds).toBeCloseTo(per, 1)
      expect((p.data as { strength: number }).strength).toBeGreaterThan(0.5)
      expect((of(ev, 'motion', 'w0').data as { mean: number }).mean).toBe(0) // 0~2초는 멈춤
      expect((of(ev, 'motion', 'w5').data as { mean: number }).mean).toBeGreaterThan(0)
    }
  })
  it('주기 찾기: 평평한 신호 = 없음(지어내지 않음)', () => {
    expect(periodOf(Array(40).fill(0.3))).toBeNull()
    expect(periodOf(Array.from({ length: 48 }, (_, i) => Math.sin((2 * Math.PI * i) / 8)))!.lag).toBeCloseTo(8, 0)
  })
  it('소리 시작점·박자: 딸깍 간격대로(0.5초 → 120 · 0.75초 → 80 BPM)', () => {
    const sr = 8000, click = (iv: number) => { const x = new Float32Array(sr * 8); for (let t = 0.1; t < 8; t += iv) for (let i = 0; i < 200; i++) x[Math.round(t * sr) + i] = Math.sin(i) * Math.exp(-i / 40); return x }
    const t1 = of(audioEvidence(a, click(0.5), sr), 'audio-tempo').data as { bpm: number }, t2 = of(audioEvidence(a, click(0.75), sr), 'audio-tempo').data as { bpm: number }
    expect(t1.bpm).toBeCloseTo(120, -1); expect(t2.bpm).toBeCloseTo(80, -1)
  })
  it('analyzeRef: 프레임·소리 뽑기를 바꿔 끼워 끝까지 · 소리 없으면 notRead에 적음', async () => {
    const s = await analyzeRef(new Blob([new Uint8Array(10)]), a, sig(), { spans: [{ from: 4, to: 10 }], extractFrames: async () => ({ frames: shakeFrames(0.5), duration: 12 }), decodeAudio: async () => null })
    expect(s.state).toBe('ok')
    if (s.state !== 'ok') return
    expect(s.notRead.join()).toContain('소리 트랙')
    expect(s.evidence.some((e) => e.id.endsWith('period:ask4-10'))).toBe(true)
  })
  it('취소하면 AbortError(늦은 결과를 상태로 돌려주지 않음)', async () => {
    const c = new AbortController(); c.abort()
    await expect(analyzeRef(new Blob([]), a, c.signal)).rejects.toMatchObject({ name: 'AbortError' })
    const c2 = new AbortController()
    const p = analyzeRef(new Blob([]), a, c2.signal, { extractFrames: async () => { c2.abort(); return { frames: shakeFrames(0.5), duration: 12 } } })
    await expect(p).rejects.toMatchObject({ name: 'AbortError' })
  })
})

describe('프로젝트 근거', () => {
  const read = (tag: string) => (tag === 'a' ? maxA : maxB)
  it('Max: 같은 이름 patch.maxpat — 세기 변조와 주파수 변조가 사슬·종류로 다르게 나옴(실제 선 그대로)', async () => {
    const go = async (tag: string) => {
      const s = await analyzeProject(new Blob([read(tag)]), att('project', 'patch.maxpat'), sig())
      expect(['ok', 'partial']).toContain(s.state)
      if (s.state !== 'ok' && s.state !== 'partial') throw new Error(s.state)
      return of(s.evidence, 'modulation').data as { chains: string[][]; kinds: string[] }
    }
    const am = await go('a'), fm = await go('b')
    expect(am.chains).toContainEqual(['cycle~ 2', '*~', 'dac~'])
    expect(am.kinds).toContain('발진기 → 곱하기(세기 변조)')
    expect(fm.chains).toContainEqual(['cycle~ 3', '*~ 100', '+~ 440', 'cycle~', 'dac~'])
    expect(fm.kinds).toContain('발진기 → 발진기(주파수·위상 변조)')
    expect(fm.kinds).not.toContain('발진기 → 곱하기(세기 변조)')
  })
  it('르네트테이블 작품: 저장된 연결을 바꾸면 그래프·사슬 근거가 달라짐 · 등급 structure', () => {
    const p = createSeedProject(), text1 = serializeProject(p)
    const ids = p.composition.edgeOrder, keep = { ...p, composition: { ...p.composition, edgeOrder: ids.slice(1), edges: Object.fromEntries(ids.slice(1).map((i) => [i, p.composition.edges[i]!])) } }
    const a = renatEvidence(text1, att('project', 'work.cw.json')), b = renatEvidence(serializeProject(keep), att('project', 'work.cw.json'))
    if (a.state !== 'ok' || b.state !== 'ok') throw new Error('읽기 실패')
    expect((of(a.evidence, 'graph').data as { edges: unknown[] }).edges.length).toBe(ids.length)
    expect((of(b.evidence, 'graph').data as { edges: unknown[] }).edges.length).toBe(ids.length - 1)
    expect(of(a.evidence, 'modulation').data).not.toEqual(of(b.evidence, 'modulation').data)
    expect(of(a.evidence, 'graph').grade).toBe('structure')
  })
  it('TD·Blender는 파일만으로 안 읽음 — 파일별 이유 · 실앱 답이 있으면 그것을 씀 · 모르는 형식 · 깨진 파일', async () => {
    const td = await analyzeProject(new Blob(['x']), att('project', 'show.toe'), sig())
    expect(td).toMatchObject({ state: 'unsupported' }); expect((td as { why: string }).why).toContain('TouchDesigner')
    const bl = await analyzeProject(new Blob(['x']), att('project', 'scene.blend'), sig(), { external: async () => ({ state: 'ok', evidence: [], notRead: [] }) })
    expect(bl.state).toBe('ok')
    expect(await analyzeProject(new Blob(['x']), att('project', 'a.ptx'), sig())).toMatchObject({ state: 'unsupported' })
    expect(await analyzeProject(new Blob(['{nope']), att('project', 'bad.maxpat'), sig())).toMatchObject({ state: 'failed' })
    expect(await analyzeProject(new Blob(['{nope']), att('project', 'bad.cw.json'), sig())).toMatchObject({ state: 'failed' })
  })
})
