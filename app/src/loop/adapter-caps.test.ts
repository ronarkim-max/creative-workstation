/**
 * PK-04 5차: 어댑터 능력 표의 판정(writeAccess) — 같은 프로그램 안에서도 값마다 다름. 등급: unit(가짜 구조).
 * 표가 어댑터 원본과 같은지는 tools/adapter-caps.test.ts(원본 글 대조).
 */
import { describe, expect, it } from 'vitest'
import { ADAPTER_CAPS, writeAccess } from './adapter-caps.ts'
import type { TdOp, TdStructure } from './td-structure.ts'

const op = (o: Partial<TdOp> & Pick<TdOp, 'path' | 'family'>): TdOp => ({ name: o.path, type: 'x', x: 0, y: 0, inputs: [], refs: [], pars: [], ...o })
const par = (name: string, value: number | string, mode: 'constant' | 'expression' = 'constant') => ({ name, label: name, value, mode })

describe('PK-04 5차 writeAccess — 같은 프로그램 안에서도 값마다 다름(프로그램 종류로 정하지 않음)', () => {
  it('TD: 채널은 받기만 · 연산자 값은 구조에서 constant일 때만', () => {
    expect(writeAccess({ program: 'td', path: '/cw_probe/spin', chan: 'r' })).toMatchObject({ ok: false, via: null })
    const s: TdStructure = { v: 1, root: '/a', ops: [op({ path: '/a/k', family: 'CHOP', pars: [par('const0value', 1), par('const1value', 0, 'expression'), par('name0', 'x')] })] }
    const b = (p: string) => ({ program: 'td-par' as const, path: '/a/k', par: p, label: p })
    expect(writeAccess(b('const0value'))).toMatchObject({ ok: true, basis: 'shape', via: 'tdSet' })
    expect(writeAccess(b('const0value'), s)).toMatchObject({ ok: true, basis: 'structure' })
    expect(writeAccess(b('const1value'), s)).toMatchObject({ ok: false, basis: 'structure' })
    expect(writeAccess(b('name0'), s).ok).toBe(false)
    // 구조에 안 실린 값(TD 다리는 기본값을 싣지 않음 — TD Constant CHOP const2value): TD는 실제 값을 보고 받아 줌 → 거절이라 하지 않고 모양 판정에 머묾
    expect(writeAccess(b('const2value'), s)).toMatchObject({ ok: true, basis: 'shape' })
    expect(writeAccess(b('const2value'), s).why).toMatch(/실려 있지 않아/)
    expect(writeAccess({ program: 'td-par', path: '/a/gone', par: 'x', label: 'x' }, s).why).toMatch(/구조에 \/a\/gone가 없어요/)
  })
  it('Blender: 물체·모디파이어 값은 씀 · 빛 단계·드라이버 값은 받기만', () => {
    const s: TdStructure = { v: 1, root: '/S', ops: [
      op({ path: '/Cube', family: 'OBJ', pars: [par('location_x', 0), par('rotation_euler_z', 0, 'expression')] }),
      op({ path: '/Cube/Wave', family: 'MOD', pars: [par('height', 0.5)] }),
      op({ path: '/Lamp/light', family: 'LIGHT', pars: [par('energy', 10)] }),
    ] }
    const b = (path: string, p: string) => writeAccess({ program: 'blender', path, par: p, label: p }, s)
    expect(b('/Cube', 'location_x').ok).toBe(true); expect(b('/Cube/Wave', 'height').ok).toBe(true)
    expect(b('/Cube', 'rotation_euler_z')).toMatchObject({ ok: false, basis: 'structure' })
    expect(b('/Lamp/light', 'energy').why).toMatch(/LIGHT 단계/)
  })
  it('Max: UI 상자의 value만', () => {
    const s: TdStructure = { v: 1, root: '/max', ops: [op({ path: '/max/f', family: 'BOX', pars: [par('value', 0)] }), op({ path: '/max/expr', family: 'BOX' })] }
    expect(writeAccess({ program: 'max', path: '/max/f', par: 'value', label: 'f' }, s).ok).toBe(true)
    expect(writeAccess({ program: 'max', path: '/max/expr', par: 'value', label: 'e' }, s).ok).toBe(false)
    expect(writeAccess({ program: 'max', path: '/max/f', par: 'size', label: 'f' }).ok).toBe(false)
  })
  it('Live: 장치 pN·트랙 볼륨·곡 tempo는 씀(실행 중 자동화 거절은 따로 적음) · 클립 값·마스터 뮤트·모르는 경로는 아님', () => {
    const b = (path: string, p: string) => writeAccess({ program: 'ableton', path, par: p, label: p })
    expect(b('/live/t0/d1', 'p3').ok).toBe(true); expect(b('/live/t0', 'volume').ok).toBe(true); expect(b('/live', 'tempo').ok).toBe(true)
    expect(b('/live/t0/d1', 'gain').ok).toBe(false); expect(b('/live/t0/c2', 'is_playing').ok).toBe(false)
    expect(b('/live/master', 'mute').ok).toBe(false); expect(b('/elsewhere', 'p1').ok).toBe(false)
    expect(ADAPTER_CAPS.ableton.write!.runtimeRefusals.join(' ')).toMatch(/자동화/)
  })
  it('MIDI·마이크는 받기만', () => {
    expect(writeAccess({ program: 'midi', path: 'dev', par: 'cc:1:7', label: 'cc' }).ok).toBe(false)
    expect(writeAccess({ program: 'mic', path: 'mic', par: 'level', label: 'l' }).ok).toBe(false)
  })
})
