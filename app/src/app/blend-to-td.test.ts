import { describe, expect, it } from 'vitest'
import { stillPlan, rtSettled, EmbeddedToTd, TdLink, embeddedToTdRule, embeddedToTdText, rtTdNote, rtTdStill, tdLink, tdPictureSize, tdStillSize } from './blend-to-td.ts'

const pic = (url: string) => ({ width: 32, height: 18, rgba: new Uint8Array(32 * 18 * 4).fill(url.length) })

describe('EMBED-TO-TD-01 내장 Blender 장면 렌더 → TD from_blender', () => {
  it('크기: 긴 변 1280까지 비율 그대로 줄이고 작은 그림은 그대로 · 16보다 작아지면 보내지 않음', () => {
    expect(tdPictureSize(3840, 2160)).toEqual({ width: 1280, height: 720 })
    expect(tdPictureSize(688, 460)).toEqual({ width: 688, height: 460 })
    expect(tdPictureSize(1000, 2000)).toEqual({ width: 640, height: 1280 })
    expect(tdPictureSize(4000, 40)).toBeNull()
    expect(tdPictureSize(0, 10)).toBeNull()
  })

  it('규칙: 다리 없음 → 못 보냄 · 스위치 꺼짐 → 끔 · 켜짐 + 렌더 → 보냄', () => {
    expect(embeddedToTdRule({ on: true, hasSender: false, url: 'data:a' })).toBe('unavailable')
    expect(embeddedToTdRule({ on: false, hasSender: true, url: 'data:a' })).toBe('off')
    expect(embeddedToTdRule({ on: true, hasSender: true, url: null })).toBe('nothing')
    expect(embeddedToTdRule({ on: true, hasSender: true, url: 'data:a' })).toBe('send')
  })

  it('켜져 있으면 받은 렌더 그 그림을 그대로 보내고(on 함께), 같은 그림은 다시 안 보냄 · 끄면 안 보내고 다시 켜면 지금 그림을 보냄', async () => {
    const sent: { on: boolean; fill: number }[] = []
    const t = new EmbeddedToTd(async (x) => { sent.push({ on: x.on, fill: x.picture.rgba[0]! }); return { status: 'sent' } }, async (u) => pic(u))
    await t.offer('data:abc', true)
    expect(sent).toEqual([{ on: true, fill: 8 }]); expect(t.status).toBe('sent'); expect(t.last).toMatchObject({ width: 32, height: 18 })
    await t.offer('data:abc', true)
    expect(sent).toHaveLength(1)
    await t.offer('data:abc', false)
    expect(sent).toHaveLength(1); expect(t.status).toBe('off')
    await t.offer('data:abc', true)
    expect(sent).toHaveLength(2)
  })

  it('최신 한 장만: 앞 그림을 푸는 동안 온 그림 여럿 중 마지막 것만 보냄(옛것을 쌓지 않음)', async () => {
    const sent: number[] = []
    let release!: () => void
    const gate = new Promise<void>((r) => { release = r })
    const t = new EmbeddedToTd(async (x) => { sent.push(x.picture.rgba[0]!); return { status: 'sent' } }, async (u) => { if (u === 'data:1') await gate; return pic(u) })
    const first = t.offer('data:1', true)
    void t.offer('data:22', true); void t.offer('data:4444', true)
    release(); await first
    expect(sent).toEqual([9]) // 'data:4444'.length — 'data:1'은 그사이 새 그림이 와서 버림, 'data:22'도 덮임
  })

  it('데스크톱 답을 정직하게: TD 안 붙음·밀림은 다음에 같은 그림을 다시 보낼 수 있음 · 바깥 Blender가 쥐고 있음 · 못 풂', async () => {
    const answers = ['not-connected', 'sent', 'external']
    const t = new EmbeddedToTd(async () => ({ status: answers.shift() }), async (u) => (u === 'data:bad' ? null : pic(u)))
    await t.offer('data:x', true); expect(t.status).toBe('not-connected'); expect(embeddedToTdText(t.status, t.last)).toContain('안 붙음')
    await t.offer('data:x', true); expect(t.status).toBe('sent'); expect(embeddedToTdText(t.status, t.last)).toContain('32×18')
    await t.offer('data:y', true); expect(t.status).toBe('external'); expect(embeddedToTdText(t.status, t.last)).toContain('따로 설치한 Blender')
    await t.offer('data:bad', true); expect(t.status).toBe('failed')
    const none = new EmbeddedToTd(undefined)
    await none.offer('data:x', true); expect(none.status).toBe('unavailable'); expect(embeddedToTdText(none.status, null)).toBe('')
  })
})

describe('FX-13 RT 켬 장면 → TD용 진짜 그림 한 장(연결이 있을 때만)', () => {
  const base = { want: true, hash: 'h1', shot: null, gpu: false, ready: true, busy: false, building: false, cameraView: false }
  it('연결이 없거나 재생·짓기·카메라 시점·준비 전이면 안 그림 · 멈추면 GPU 없는 기계 = Solid, GPU = EEVEE 하나 · 같은 장면에 이미 그린 것(또는 최종)이 있으면 더 안 그림', () => {
    expect(rtTdStill({ ...base, want: false })).toBeNull()
    expect(rtTdStill({ ...base, busy: true })).toBeNull()
    expect(rtTdStill({ ...base, building: true })).toBeNull()
    expect(rtTdStill({ ...base, cameraView: true })).toBeNull()
    expect(rtTdStill({ ...base, ready: false })).toBeNull()
    expect(rtTdStill(base)).toBe('solid')
    expect(rtTdStill({ ...base, gpu: true })).toBe('material')
    expect(rtTdStill({ ...base, shot: { hash: 'h1', kind: 'solid' } })).toBeNull()
    expect(rtTdStill({ ...base, shot: { hash: 'h1', kind: 'final' }, gpu: true })).toBeNull()
    expect(rtTdStill({ ...base, shot: { hash: 'h0', kind: 'solid' } })).toBe('solid') // 장면·시점이 바뀜 → 새 한 장
  })
  it('TD용 크기: 칸 비율 그대로 긴 변 1280(작은 칸이면 키움)', () => {
    expect(tdStillSize(1406, 876)).toEqual({ width: 1280, height: 797 })
    expect(tdStillSize(344, 230)).toEqual({ width: 1280, height: 856 })
    expect(tdStillSize(0, 0)).toEqual({ width: 1280, height: 1280 })
  })
  it('이유 글: RT 아님·스위치 꺼짐·연결 없음 → 없음 · 끊김·재생·카메라·그리는 중·못 그림·보냄·TD가 못 받음', () => {
    const o = { rtOn: true, toTd: true, linked: true, status: 'idle' as const, playing: false, cameraView: false, drawing: false, renderFailed: false, fresh: false, last: null }
    expect(rtTdNote({ ...o, rtOn: false })).toBeNull()
    expect(rtTdNote({ ...o, toTd: false })).toBeNull()
    expect(rtTdNote({ ...o, linked: false })).toBeNull()
    expect(rtTdNote({ ...o, linked: false, status: 'not-connected' })?.status).toBe('not-connected')
    expect(rtTdNote({ ...o, playing: true })?.text).toContain('멈추면')
    expect(rtTdNote({ ...o, cameraView: true })?.status).toBe('camera')
    expect(rtTdNote({ ...o, drawing: true })?.status).toBe('drawing')
    expect(rtTdNote({ ...o, renderFailed: true })?.status).toBe('failed-render')
    expect(rtTdNote({ ...o, fresh: true, status: 'sent', last: { width: 1280, height: 797, at: 0 } })?.text).toContain('1280×797')
    expect(rtTdNote({ ...o, fresh: true, status: 'busy' })?.text).toBe('TD로: TD가 앞 장을 아직 받는 중이라 이번 장은 버림')
    expect(rtTdNote({ ...o, fresh: true, status: 'external' })?.status).toBe('external')
    expect(rtTdNote({ ...o, status: 'sent' })?.status).toBe('waiting') // 옛 장면의 '보냄'은 지금 장면 것이 아님
  })
  it('TD 연결 상태: connected → 붙음 · waiting → 떨어짐 · refused는 지금 연결 그대로 · 보낸 결과 not-connected → 떨어짐', async () => {
    const l = new TdLink(); let n = 0; l.subscribe(() => n++)
    l.state('connected'); expect(l.get()).toBe(true)
    l.state('refused:bad-token'); expect(l.get()).toBe(true)
    l.state('waiting'); expect(l.get()).toBe(false); expect(n).toBe(2)
    tdLink.set(true)
    const t = new EmbeddedToTd(async () => ({ status: 'not-connected' }), async () => pic('x'))
    await t.offer('data:x', true)
    expect(tdLink.get()).toBe(false)
  })
})

describe('FX-13 Codex 검토 FAIL 고침(A 끊김 이유 · B 다시 연결 · C 한 장 · D 다시 시도)', () => {
  it('C: 같은 장면·시점에 그린 그림이 있으면 종류가 달라도(GPU를 늦게 알아 Solid뿐) 더 안 그림 — 한 장', () => {
    expect(rtTdStill({ want: true, hash: 'h1', shot: { hash: 'h1', kind: 'solid' }, gpu: true, ready: true, busy: false, building: false, cameraView: false })).toBeNull()
  })
  it('A: 한 번 붙었다 끊기면(waiting) 직전 상태가 보냄·버림이어도 끊김 이유가 남음', () => {
    const o = { rtOn: true, toTd: true, linked: false, ever: true, status: 'sent' as const, playing: false, cameraView: false, drawing: false, renderFailed: false, fresh: true, last: null }
    expect(rtTdNote(o)).toMatchObject({ status: 'not-connected' })
    expect(rtTdNote({ ...o, status: 'busy' })?.text).toContain('끊겨')
    expect(rtTdNote({ ...o, ever: false, status: 'idle' })).toBeNull() // 한 번도 안 붙음 = 보낼 곳 없음(조용)
  })
  it('B: 연결 세대 — 붙거나 끊길 때마다 세대가 늘고 · 같은 그림도 새 세대면 다시 보냄 · 보냄 표시는 그 세대 것', async () => {
    const l = new TdLink()
    l.state('connected'); const g1 = l.gen; l.state('waiting'); l.state('connected')
    expect(l.gen).toBe(g1 + 1); expect(l.ever).toBe(true) // 다시 보냄 세대는 붙을 때만(3차) — 끊김은 옛 답만 무효로(epoch)
    const sent: number[] = []
    const t = new EmbeddedToTd(async () => { sent.push(1); return { status: 'sent' } }, async (u) => pic(u))
    await t.offer('data:same', true, 1); await t.offer('data:same', true, 1)
    expect(sent).toHaveLength(1); expect(t.sentFor('data:same', 1)).toBe(true)
    await t.offer('data:same', true, 2)
    expect(sent).toHaveLength(2); expect(t.sentFor('data:same', 2)).toBe(true)
    expect(t.statusFor('data:same', 3)).toBe(false) // 새 세대는 아직 아무 상태 없음
  })
})

describe('Codex 2차 P2 — 늦게 온 보내기 답이 새 연결 상태를 덮지 않음', () => {
  it('세대 1에서 보낸 답이 끊김·새 연결 뒤에 오면: not-connected여도 지금 연결(세대 2)을 끊김으로 안 바꿈 · sent여도 끊긴 연결을 붙음으로 안 바꿈 · 그 상태는 옛 세대 것', async () => {
    tdLink.state('connected'); const g1 = tdLink.gen
    let answer!: (s: string) => void
    const t = new EmbeddedToTd(() => new Promise((ok) => { answer = (status) => ok({ status }) }), async (u) => pic(u))
    const p = t.offer('data:late', true, g1); await Promise.resolve(); await Promise.resolve()
    tdLink.state('waiting'); tdLink.state('connected'); const g2 = tdLink.gen
    expect(g2).not.toBe(g1); expect(tdLink.get()).toBe(true)
    answer('not-connected'); await p
    expect(tdLink.get(), '살아 있는 새 연결을 끊김으로 안 바꿈').toBe(true)
    expect(t.statusFor('data:late', g2)).toBe(false); expect(t.statusFor('data:late', g1)).toBe(true)
    // 반대: 보내는 사이 끊김 → 옛 'sent' 답이 와도 붙음으로 안 바꿈
    const q = t.offer('data:late2', true, tdLink.gen); await Promise.resolve(); await Promise.resolve()
    tdLink.state('waiting')
    answer('sent'); await q
    expect(tdLink.get(), '끊긴 연결을 다시 붙음으로 안 바꿈').toBe(false)
    tdLink.state('connected')
    expect(t.sentFor('data:late2', tdLink.gen), '다시 붙으면 새 세대 — 그 그림을 다시 보낼 대상').toBe(false)
  })
})

describe('Codex 3차 P2 — 끊긴 동안은 다시 보내지 않음(다시 보냄은 붙을 때만)', () => {
  it('보냄 → waiting만: 다시 보냄 세대(gen)는 그대로(구독자가 같은 그림을 다시 내밀지 않음) · 옛 답 무효용 epoch만 오름 → connected에서 한 번 다시 보냄', async () => {
    const l = new TdLink(); l.state('connected'); const g = l.gen, e = l.epoch
    l.state('waiting')
    expect(l.gen, '끊김은 다시 보냄 세대를 안 바꿈').toBe(g); expect(l.epoch).toBe(e + 1); expect(l.get()).toBe(false)
    l.state('connected'); expect(l.gen).toBe(g + 1); expect(l.epoch).toBe(e + 2)
  })
})

describe('Codex 3차 조사 — 상태 글이 같아도 바뀜을 알림', () => {
  it('sent → (새 세대로 다시 보냄) → sent: 상태 글은 같지만 getRev가 올라 화면이 fresh를 다시 셈', async () => {
    const t = new EmbeddedToTd(async () => ({ status: 'sent' }), async (u) => pic(u))
    await t.offer('data:r', true, 1); const r1 = t.getRev(), s1 = t.get()
    await t.offer('data:r', true, 2)
    expect(t.get()).toBe(s1); expect(t.getRev()).toBeGreaterThan(r1); expect(t.statusFor('data:r', 2)).toBe(true)
  })
})

describe('RT-TD-STILL-02 TD용 한 장은 실행기를 오래 잡지 않게(PC P59: 1280 · 32표본 9~20 s → 끌기 트랙 표본 35 s)', () => {
  it('RT 켬(TD용 한 장): 2.5 s 멈춘 뒤 · EEVEE 16표본 — RT가 아닌 저절로 그림은 예전 그대로(0.7 s · 32표본)', () => {
    expect(stillPlan(true)).toEqual({ waitMs: 2500, eeveeSamples: 16 })
    expect(stillPlan(false)).toEqual({ waitMs: 700, eeveeSamples: 32 })
  })
  it('실시간 화면이 지금 자리를 다 받았나: 트랙 받는 중·표본 없음·지오메트리 프레임이 다른 자리면 아직 · RT 아님·지오메트리 물체 없음이면 막지 않음', () => {
    const base = { sampled: true, frame: 1121, geoFrame: 1121, geoTargets: 2, tracks: 'ready' }
    expect(rtSettled(base)).toBe(true)
    expect(rtSettled({ ...base, tracks: 'loading' })).toBe(false)
    expect(rtSettled({ ...base, sampled: false })).toBe(false)
    expect(rtSettled({ ...base, geoFrame: 481 })).toBe(false)
    expect(rtSettled({ ...base, geoFrame: null, geoTargets: 0 })).toBe(true)
    expect(rtSettled(null)).toBe(true)
    expect(rtSettled({ ...base, tracks: 'none', sampled: false })).toBe(true)
  })
})
