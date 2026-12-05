/** CW-BUS-01 화면 쪽: 버스 값 → [r cw_bus_이름]을 가진 Pd 트랙만 · Pd [s cw_out_이름] → 버스(바뀐 것만). 등급: unit. */
import { describe, expect, it } from 'vitest'
import { busToPd, pdBusNames, pdToBus, usesBus } from './cw-bus-run.ts'
import type { Project } from '../model/types.ts'

const doc = (patches: string[]) => ({ music: { tracks: patches.map((p, i) => ({ id: `t${i}`, name: `t${i}`, pd: { patch: p } })) } }) as unknown as Project

describe('CW-BUS-01', () => {
  it('Pd가 듣는 버스 이름 · 버스를 쓰는 작품', () => {
    expect([...pdBusNames('#X obj 10 10 r cw_bus_growth;\n#X obj 1 1 receive cw_bus_bloom;\n#X obj 1 1 r cw_td_x;')]).toEqual(['growth', 'bloom'])
    expect(usesBus(doc(['#X obj 1 1 osc~ 220;']))).toBe(false)
    expect(usesBus(doc(['#X obj 1 1 r cw_bus_growth;']))).toBe(true)
    expect(usesBus(doc(['#X obj 1 1 s cw_out_pitch;']))).toBe(true)
  })
  it('버스 묶음은 그 이름을 듣는 트랙에만', () => {
    const sent: string[] = []
    const n = busToPd({ growth: 0.4, other: 1 }, doc(['#X obj 1 1 r cw_bus_growth;', '#X obj 1 1 osc~ 1;']), (t, name, v) => { sent.push(`${t}:${name}=${v}`); return true })
    expect(n).toBe(1); expect(sent).toEqual(['t0:cw_bus_growth=0.4'])
  })
  it('Pd 값 → 버스: cw_out_만 · 바뀐 것만', () => {
    const sent = new Map<string, number>()
    expect(pdToBus(new Map([['cw_out_pitch', 0.5], ['x', 1]]), sent)).toEqual({ pitch: 0.5 })
    expect(pdToBus(new Map([['cw_out_pitch', 0.5]]), sent)).toEqual({})
    expect(pdToBus(new Map([['cw_out_pitch', 0.6], ['cw_out_Bad', 1]]), sent)).toEqual({ pitch: 0.6 })
  })
})
