// FX-19 ②: 앱이 보낸 지켜보기 차례 = TD 다리가 받은 차례(값은 그 차례로 옴) — TD 구조에 없는 채널이 앞에 있어도 뒤 채널 값이 밀리지 않음
import { describe, expect, it } from 'vitest'
import type { TdStructure } from '../loop/td-structure.ts'
import { bridgeAccepts, watchRequest } from './route-watch.ts'

const op = (path: string) => ({ path, name: path.split('/').pop()!, type: 'x', family: 'CHOP', x: 0, y: 0, inputs: [], refs: [], pars: [] })
const td: TdStructure = { v: 1, root: '/cw_probe/out_picture', ops: [op('/cw_probe/motion'), op('/cw_probe/spin')] } as unknown as TdStructure
const gone = { path: '/project1/lfo_deleted', chan: 'chan1' }, spin = { path: '/cw_probe/spin', chan: 'motion' }

describe('FX-19 route-watch', () => {
  it('옛 길(구조를 안 봄): 잇기 원천이 TD 구조에 없으면 다리가 빼고 당겨 spin 값이 잇기 자리로 감(재현)', () => {
    const old = watchRequest([gone], [spin], null) // 구조를 모를 때 = 예전 목록 그대로
    const got = bridgeAccepts(old, new Set(td.ops.map((o) => o.path)))
    // 앱은 값 i를 old[i]로 맞춤 → spin 값이 gone 자리로, spin 자리는 값 없음
    expect(old.map((c) => c.path)).toEqual([gone.path, spin.path])
    expect(got.map((c) => c.path)).toEqual([spin.path])
    expect(old.findIndex((c) => c.path === spin.path)).not.toBe(got.findIndex((c) => c.path === spin.path))
  })
  it('고친 길: 받은 구조 안의 경로만 요청 → 다리가 받은 차례와 같음', () => {
    const req = watchRequest([gone], [spin, spin], td)
    expect(req).toEqual([spin])
    expect(bridgeAccepts(req, new Set(td.ops.map((o) => o.path)))).toEqual(req)
  })
  it('겹침 없이 · 잇기 먼저 · 앞 8개', () => {
    const many = Array.from({ length: 10 }, (_, i) => ({ path: '/cw_probe/motion', chan: `c${i}` }))
    expect(watchRequest(many.slice(0, 2), [many[0]!, ...many.slice(2)], td).map((c) => c.chan)).toEqual(['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'])
  })
})
