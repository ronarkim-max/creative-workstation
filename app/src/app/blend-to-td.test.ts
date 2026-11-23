import { describe, expect, it } from 'vitest'
import { EmbeddedToTd, embeddedToTdRule, embeddedToTdText, tdPictureSize } from './blend-to-td.ts'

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
