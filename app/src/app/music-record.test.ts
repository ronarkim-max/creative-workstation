/**
 * FX-12 검토 11-26 회귀: 녹음 세션이 서로 섞이지 않음(A 멈춤 직후·끝 알림 전 B 시작) · 끝 알림이 없을 때 이 세션만 받은 데까지 · 버린 수를 덮지 않음.
 * 등급: unit(가짜 처리기 — 메시지 순서를 시험이 정함 · 진짜 MusicRecorder). 진짜 처리기·Web Audio는 e2e/music-record.spec.ts.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MusicRecorder, REC_END_WAIT_MS, type RecTransport } from './music-record.ts'

function fakeTransport() {
  const posted: Record<string, unknown>[] = []
  const t: RecTransport & { posted: typeof posted; send: (d: Record<string, unknown>) => void } = {
    posted, recListener: null, recordable: true, sampleRate: 48000, state: 'playing',
    recPost: (m) => { posted.push(m) }, subscribe: () => () => {},
    send: (d) => t.recListener?.(d),
  }
  return t
}
const chunk = (v: number, n: number, size = 4) => ({ kind: 'rec', n, L: new Float32Array(size).fill(v), R: new Float32Array(size).fill(-v) })
afterEach(() => vi.useRealTimers())

describe('FX-12 녹음 세션', () => {
  it('A 멈춤 → (A 끝 알림 전) B 시작 → A·B 조각과 끝 알림이 각자에게', async () => {
    vi.useFakeTimers()
    const t = fakeTransport(), rec = new MusicRecorder(t)
    let pa: Promise<import('./music-record.ts').Recording> | null = null
    expect(rec.start(() => {})).toBe('started')
    const a = t.posted.at(-1)!.id as number
    t.send({ ...chunk(1, 4), id: a })
    pa = rec.stop()
    expect(rec.start(() => {})).toBe('started') // A가 아직 끝나지 않았어도 B 시작
    const b = t.posted.at(-1)!.id as number
    expect(b).not.toBe(a)
    t.send({ ...chunk(1, 2), id: a }); t.send({ kind: 'rec-end', id: a, dropped: 3, sampleRate: 48000 }) // A의 남은 조각·끝 알림이 늦게 옴
    t.send({ ...chunk(2, 4), id: b })
    const ra = await pa
    expect(Array.from(ra.L)).toEqual([1, 1, 1, 1, 1, 1]); expect(ra.dropped).toBe(3); expect(ra.ended).toBe('processor')
    const pb = rec.stop()
    vi.advanceTimersByTime(REC_END_WAIT_MS - 10) // A의 타이머가 B를 일찍 끝내지 않음
    t.send({ ...chunk(2, 1), id: b }); t.send({ kind: 'rec-end', id: b, dropped: 0, sampleRate: 48000 })
    const rb = await pb
    expect(Array.from(rb.L)).toEqual([2, 2, 2, 2, 2]); expect(rb.ended).toBe('processor')
    expect(t.recListener).toBeNull()
  })
  it('끝 알림이 없으면 그 세션만 받은 데까지 — ended: timeout · 버린 수 -1로 덮지 않음', async () => {
    vi.useFakeTimers()
    const t = fakeTransport(), rec = new MusicRecorder(t)
    rec.start(() => {}); const a = t.posted.at(-1)!.id as number
    t.send({ ...chunk(1, 4), id: a })
    const p = rec.stop()
    vi.advanceTimersByTime(REC_END_WAIT_MS + 1)
    const r = await p
    expect(r.L.length).toBe(4); expect(r.ended).toBe('timeout'); expect(r.dropped).toBe(0)
    t.send({ kind: 'rec-end', id: a, dropped: 9 }) // 늦게 온 끝 알림은 무시
  })
  it('멈춤·돌려줌 메시지에 세션 id(처리기가 다른 세션 버퍼를 섞지 않게)', () => {
    const t = fakeTransport(), rec = new MusicRecorder(t)
    rec.start(() => {}); const a = t.posted.at(-1)!.id as number
    t.send({ ...chunk(1, 4), id: a })
    expect(t.posted.at(-1)).toMatchObject({ kind: 'rec-buf', id: a })
    void rec.stop(); expect(t.posted.at(-1)).toMatchObject({ kind: 'rec-stop', id: a })
  })
  it('검토 2차: 끝 알림 없이 끝나도 세션을 시작할 때의 샘플레이트(그사이 장치가 44.1k로 바뀌어도)', async () => {
    vi.useFakeTimers()
    const t = fakeTransport(), rec = new MusicRecorder(t)
    rec.start(() => {}); const a = t.posted.at(-1)!.id as number
    t.send({ ...chunk(1, 4), id: a })
    ;(t as { sampleRate: number }).sampleRate = 44100 // 장치를 다시 켬
    const p = rec.stop(); vi.advanceTimersByTime(REC_END_WAIT_MS + 1)
    expect((await p).sampleRate).toBe(48000)
  })
})

describe('검토 2차: 손·AI로 보낸 Pd 값 표시의 수명', () => {
  it('그 트랙이 없어지거나 Pd가 아니게 되면 지움 · 남은 Pd 트랙은 그대로', async () => {
    const { MusicTransport } = await import('./music-transport.ts')
    const { emptyMusic } = await import('../model/music.ts')
    const tr = new MusicTransport()
    tr.setWork('w1')
    tr.handPdSent.set('p1', { patch: 'x', work: 'w1' }); tr.handPdSent.set('p2', { patch: 'y', work: 'w1' })
    tr.update({ ...emptyMusic(), tracks: [{ id: 'p1', pd: { patch: 'x' } }, { id: 'p2' }] } as never)
    expect([...tr.handPdSent.keys()]).toEqual(['p1'])
  })
  it('검토 3차: 같은 id의 Pd 트랙이 있어도 패치를 바꿔 끼우면 지움 · 앞 글에 이어 붙이면 그대로(이어 지음) · 다른 작품으로 바뀌면 모두 지움', async () => {
    const { MusicTransport } = await import('./music-transport.ts')
    const { emptyMusic } = await import('../model/music.ts')
    const tr = new MusicTransport(), mus = (patch: string) => ({ ...emptyMusic(), tracks: [{ id: 'p1', pd: { patch } }] }) as never
    tr.setWork('w1'); tr.handPdSent.set('p1', { patch: 'obj 0 0 r a;\n', work: 'w1' })
    tr.update(mus('obj 0 0 r a;\nobj 0 0 osc~;\n')); expect(tr.handPdSent.has('p1')).toBe(true) // 이어 붙임
    tr.update(mus('obj 0 0 r b;\n')); expect(tr.handPdSent.has('p1')).toBe(false) // 바꿔 끼움
    tr.handPdSent.set('p1', { patch: 'obj 0 0 r b;\n', work: 'w1' })
    tr.setWork('w2'); tr.update(mus('obj 0 0 r b;\n')); expect(tr.handPdSent.size).toBe(0) // 같은 id·같은 패치라도 다른 작품
  })
})
