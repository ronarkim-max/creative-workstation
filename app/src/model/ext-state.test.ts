/**
 * EXT-STATE-01 작품 파일 형식: external 칸(바깥 앱 상태) — 옛 파일 그대로 열림 · 담은 것 그대로 왕복 · 모르는 칸·앱·잘못된 값 거절 ·
 * 저장 덧붙이기(setSaveExtras)가 작품 파일 상한에 걸리면 작게 → 그래도 안 되면 덧붙이지 않고 저장. 등급: unit(순수).
 */
import { afterEach, describe, expect, it } from 'vitest'
import { parseProject, serializeProject, setSaveExtras } from './session.ts'
import { serializeProject as serializePlain } from './format.ts'
import { createSeedProject } from './seed.ts'
import { extStateProblem, type ExternalState } from './ext-state.ts'
import type { Project } from './types.ts'

const ext = (): ExternalState => ({ v: 1, apps: {
  td: { savedAt: 1, sets: [{ path: '/cw_probe/level', par: 'value0', value: 0.25, label: 'TD 값', uid: '412' }], plugs: [{ id: 'frag-1', root: '/x/out', label: '꽂기', ops: [{ path: '/x/out', name: 'out', type: 'nullTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [] }] }], builds: ['td_feedback'],
    structure: { v: 1, root: '/cw_probe/out_picture', ops: [{ path: '/cw_probe/level', name: 'level', type: 'constantCHOP', family: 'CHOP', x: 1, y: 2, inputs: [], refs: [], pars: [{ name: 'value0', label: 'v', value: 0.25, mode: 'constant' }], uid: '412' }] }, structureAt: 1 },
  max: { savedAt: 2, sets: [{ path: '/max/freq', par: 'value', value: 440, label: 'Max freq' }], plugs: [], builds: [] },
} })
const withExt = (e: unknown) => JSON.stringify({ ...JSON.parse(serializePlain(createSeedProject())) as object, external: e })

afterEach(() => setSaveExtras(null))

describe('EXT-STATE-01 작품 파일의 바깥 앱 상태', () => {
  it('옛 파일(external 없음)은 그대로 열리고 저장해도 external 칸이 생기지 않음', () => {
    const text = serializePlain(createSeedProject())
    const r = parseProject(text); expect(r.ok).toBe(true)
    if (r.ok) { expect(r.document.external).toBeUndefined(); expect(JSON.parse(serializeProject(r.document))).not.toHaveProperty('external') }
  })
  it('담은 것은 바이트 그대로 왕복(열기 → 저장)', () => {
    const r = parseProject(withExt(ext())); expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.document.external).toEqual(ext())
    expect(parseProject(serializePlain(r.document))).toEqual(r)
  })
  it('모르는 칸·모르는 앱(내장 blender)·같은 자리 두 번·잘못된 값은 거절(지금 작품은 그대로)', () => {
    const bad: unknown[] = [
      { ...ext(), extra: 1 },
      { v: 1, apps: { blender: ext().apps.td } },
      { v: 2, apps: {} },
      { v: 1, apps: { td: { ...ext().apps.td!, sets: [ext().apps.td!.sets[0]!, ext().apps.td!.sets[0]!] } } },
      { v: 1, apps: { td: { ...ext().apps.td!, sets: [{ path: 'no-slash', par: 'v', value: 1, label: 'x' }] } } },
      { v: 1, apps: { max: { ...ext().apps.max!, sets: [{ path: '/max/a', par: 'value', value: 'text', label: 'x' }] } } },
      { v: 1, apps: { td: { ...ext().apps.td!, builds: ['a', 'a'] } } },
      { v: 1, apps: { td: { ...ext().apps.td!, structure: { v: 1, root: '/r', ops: [{ path: '/r' }] } } } },
    ]
    for (const b of bad) {
      expect(extStateProblem(b)).not.toBeNull()
      const r = parseProject(withExt(b)); expect(r.ok).toBe(false)
    }
  })
  it('저장 덧붙이기: 등록되면 덧붙인 판을 저장 · 너무 크면 lean으로 다시 · 그래도 크면 덧붙이지 않은 그대로', () => {
    const seed = createSeedProject()
    setSaveExtras((p: Project) => ({ ...p, external: ext() }))
    expect(JSON.parse(serializeProject(seed)).external).toEqual(ext())
    const huge = 'x'.repeat(2_200_000)
    const calls: boolean[] = []
    setSaveExtras((p: Project, lean: boolean) => { calls.push(lean); return lean ? { ...p, external: { v: 1, apps: { max: ext().apps.max! } } } : { ...p, external: { v: 1, apps: { max: { ...ext().apps.max!, sets: [{ path: '/max/a', par: 'value', value: 1, label: huge.slice(0, 256) }] , builds: [] } } }, name: huge } })
    expect(JSON.parse(serializeProject(seed)).external.apps.max.sets[0].path).toBe('/max/freq')
    expect(calls).toEqual([false, true])
    setSaveExtras((p: Project) => ({ ...p, name: huge }))
    expect(JSON.parse(serializeProject(seed)).name).toBe(seed.name) // 저장은 실패하지 않음
  })
})
