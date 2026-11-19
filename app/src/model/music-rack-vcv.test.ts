/** CARDINAL-RACK-01: 우리 랙 ↔ VCV Rack/Cardinal patch.json 모양 — 왕복이 그대로 · 남의 모듈은 빼고 수를 셈 */
import { describe, expect, it } from 'vitest'
import { addRackModule, connectRack, defaultRack, rackProblems, setCableMods, setQmapTarget, setRackBypass, setRackParam } from './music-rack.ts'
import { rackFromVcv, rackToVcv } from './music-rack-vcv.ts'

let n = 0
const id = (p: string) => `${p}${++n}`

describe('CARDINAL-RACK-01 랙 ↔ patch.json', () => {
  it('기본 랙 + 값·바이패스·케이블 조작·qmap이 왕복으로 그대로 · 결과도 검사 통과', () => {
    let r = defaultRack(id)
    const svf = r.modules.find((m) => m.type === 'svf')!, ton = r.modules.find((m) => m.type === 'ton')!
    r = setRackParam(r, svf.id, 'cut', 333); r = setRackBypass(r, ton.id, true)
    r = setCableMods(r, r.cables[0]!.id, { atten: -0.5, slew: 0.25 })
    const q = addRackModule(r, 'qmap', id); r = q.rack; r = setQmapTarget(r, q.id, 1, { m: svf.id, p: 'cut' })
    const c = connectRack(r, { m: r.modules[0]!.id, p: 'vel' }, { m: q.id, p: 'in1' }, id); if (c.ok) r = c.rack
    const v = rackToVcv(r)
    expect(v.modules.every((m) => m.plugin === 'CreativeWorkstation')).toBe(true)
    expect(v.cables.length).toBe(r.cables.length)
    const back = rackFromVcv(JSON.parse(JSON.stringify(v)))
    if ('error' in back) throw new Error(back.error)
    expect(back.skippedModules).toBe(0); expect(back.skippedCables).toBe(0)
    expect(back.rack).toEqual(r)
    expect(rackProblems(back.rack, 'rack', new Set())).toEqual([])
  })
  it('남의 플러그인 모듈(Fundamental VCO)과 그에 닿은 케이블은 빼고 수를 셈 · 틀린 글은 이유', () => {
    const v = rackToVcv(defaultRack(id))
    v.modules.push({ id: 99, plugin: 'Fundamental', model: 'VCO', version: '2.0.0', params: [], pos: [0, 0] })
    v.cables.push({ id: 99, outputModuleId: 99, outputId: 0, inputModuleId: v.modules[5]!.id, inputId: 0 })
    const back = rackFromVcv(v)
    if ('error' in back) throw new Error(back.error)
    expect(back.skippedModules).toBe(1); expect(back.skippedCables).toBe(1)
    expect('error' in rackFromVcv({ nope: 1 })).toBe(true)
  })
})
