// SAVE-WIN-01: 데스크톱 다리가 있으면 <a download>(blob/data)를 바이트로 메인에 넘김 · 차례 지킴 · 다리가 없으면 그대로
import { describe, expect, it } from 'vitest'
import { dataUrlBytes, installDesktopDownload, isDesktopDownload } from './desktop-download'

const anchor = (download: string, href: string) => ({ download, href }) as unknown as HTMLAnchorElement

describe('installDesktopDownload', () => {
  it('2차 검토: 저장 답 held:false(장부·표식 모두 못 씀) → 그 체크포인트를 이 컴퓨터 저장소에 남김(다시 켜도 참조)', async () => {
    localStorage.removeItem('cw.meshHold.v1')
    try {
      const proto = { click() {} }
      installDesktopDownload({ saveDownload: async () => ({ ok: true, held: false, ckpts: ['ck-x'] }) }, proto, undefined, async () => new Uint8Array([1]).buffer)
      proto.click.call(anchor('creative-workstation-a.json', 'blob:x'))
      for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0))
      expect(JSON.parse(localStorage.getItem('cw.meshHold.v1')!).refs).toEqual([{ ckpt: 'ck-x' }])
    } finally { localStorage.removeItem('cw.meshHold.v1') }
  })
  it('blob/data 내려받기만 다리로 · 다른 링크는 원래 클릭', async () => {
    const calls: string[] = []
    const proto = { click(this: HTMLAnchorElement) { calls.push('orig ' + this.href) } }
    const got: [string, number[]][] = []
    let slow: (b: ArrayBuffer) => void = () => undefined
    const read = (href: string) => href.includes('slow') ? new Promise<ArrayBuffer>((r) => { slow = r }) : Promise.resolve(new Uint8Array([href.length]).buffer)
    const off = installDesktopDownload({ saveDownload: async (n, b) => { got.push([n, [...b]]) } }, proto, undefined, read)
    proto.click.call(anchor('song.wav', 'blob:slow'))
    proto.click.call(anchor('song.events.json', 'data:x'))
    proto.click.call(anchor('', 'file:///x'))
    expect(calls).toEqual(['orig file:///x'])
    await new Promise((r) => setTimeout(r, 0))
    expect(got).toEqual([]) // 앞의 WAV가 아직 — 뒤의 로그가 먼저 가지 않음
    slow(new Uint8Array([9, 9]).buffer)
    await new Promise((r) => setTimeout(r, 0)); await new Promise((r) => setTimeout(r, 0))
    expect(got).toEqual([['song.wav', [9, 9]], ['song.events.json', [6]]])
    off()
    proto.click.call(anchor('a.json', 'blob:x'))
    expect(calls.at(-1)).toBe('orig blob:x')
  })
  it('기본 읽기: CSP로 fetch를 못 해도 createObjectURL에 넘긴 Blob · data: 주소를 읽음', async () => {
    const proto = { click() {} }, got: [string, string][] = []
    const off = installDesktopDownload({ saveDownload: async (n, b) => { got.push([n, new TextDecoder().decode(b)]) } }, proto)
    const u = URL.createObjectURL(new Blob(['{"a":1}']))
    proto.click.call(anchor('w.json', u)); URL.revokeObjectURL(u) // 바로 풀어도 이미 읽기 시작
    proto.click.call(anchor('d.txt', 'data:text/plain;charset=utf-8,%ED%95%9C%20x'))
    proto.click.call(anchor('b.txt', 'data:text/plain;base64,aGk='))
    for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0))
    off()
    expect(got).toEqual([['w.json', '{"a":1}'], ['d.txt', '한 x'], ['b.txt', 'hi']])
    expect([...dataUrlBytes('data:,ab')]).toEqual([97, 98])
  })
  it('다리가 없으면 아무것도 안 바꿈', () => {
    const proto = { click() {} }, before = proto.click
    installDesktopDownload(undefined, proto)
    expect(proto.click).toBe(before)
    expect(isDesktopDownload({ download: 'a', href: 'blob:x' })).toBe(true)
    expect(isDesktopDownload({ download: '', href: 'blob:x' })).toBe(false)
  })
})
