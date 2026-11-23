/** FOUR-01: 합친 TD 화면 위 누른 자리 → 앱 그림 자리(TD가 앱 그림을 화면 전체에 채워 섞음). 등급: unit(계산). */
import { describe, expect, it } from 'vitest'
import { relaySize, throughTd } from './app-to-td.ts'

describe('앱 그림 → TD · TD 화면 위 고르기', () => {
  it('보낼 크기: 너비 640, 앱 그림 비율, 한도 밖이면 없음', () => {
    expect(relaySize(3840, 1900)).toEqual({ width: 640, height: 317 })
    expect(relaySize(100, 0)).toBeNull()
    expect(relaySize(10, 1000)).toBeNull()
  })
  it('넓은 결과 화면(2:1)에 16:9 TD 그림이 가운데 → 그 칸 안의 비율이 앱 그림 전체의 같은 비율', () => {
    const W = 2000, H = 1000, fw = 1280, fh = 720, dw = H * fw / fh, ox = (W - dw) / 2
    expect(throughTd(ox, 0, W, H, fw, fh)).toEqual([0, 0])
    expect(throughTd(W / 2, H / 2, W, H, fw, fh)).toEqual([W / 2, H / 2])
    const [x, y] = throughTd(ox + dw * 0.25, H * 0.75, W, H, fw, fh)!
    expect(x).toBeCloseTo(W * 0.25, 9); expect(y).toBeCloseTo(H * 0.75, 9)
    expect(throughTd(ox - 1, 10, W, H, fw, fh)).toBeNull() // 검은 띠는 고르지 않음
  })
})
