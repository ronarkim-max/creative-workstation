import { describe, expect, it } from 'vitest'
import { createSeedProject } from '../model/seed.ts'
import { AUTOSAVE_KEY, PREVIOUS_KEY, keepPrevious, readAutosave, writeAutosave } from './recovery.ts'

class MemoryStorage implements Storage {
  data = new Map<string, string>(); full = false
  get length() { return this.data.size }
  clear() { this.data.clear() }
  getItem(k: string) { return this.data.get(k) ?? null }
  key(i: number) { return [...this.data.keys()][i] ?? null }
  removeItem(k: string) { this.data.delete(k) }
  setItem(k: string, v: string) { if (this.full) { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e } this.data.set(k, v) }
}

describe('PROJECT-RECOVERY-01 자동 저장·복구', () => {
  it('쓰고 다시 읽으면 같은 작품(엄격 검사 통과), 저장 안 됨 표시도 그대로', () => {
    const s = new MemoryStorage(), p = createSeedProject()
    p.composition.nodes['node-mapper']!.params[0]!.base = 0.33
    expect(writeAutosave(s, p, true, 1000)).toBeNull()
    const r = readAutosave(s)
    expect(r && r.ok && r.dirty && r.at === 1000 && r.document.composition.nodes['node-mapper']!.params[0]!.base).toBe(0.33)
  })
  it('없으면 null, 깨졌거나 모양이 다르거나 작품 규칙에 안 맞으면 이유(지우지 않음)', () => {
    const s = new MemoryStorage()
    expect(readAutosave(s)).toBeNull()
    for (const bad of ['{', JSON.stringify({ v: 2 }), JSON.stringify({ v: 1, at: 1, dirty: true, project: '{"x":1}' })]) {
      s.setItem(AUTOSAVE_KEY, bad)
      const r = readAutosave(s)
      expect(r && !r.ok).toBe(true)
      expect(s.getItem(AUTOSAVE_KEY)).toBe(bad)
    }
  })
  it('용량이 차면 숨기지 않고 알림, 직전 작업은 따로', () => {
    const s = new MemoryStorage()
    expect(keepPrevious(s, createSeedProject(), 5)).toBeNull()
    expect(readAutosave(s, PREVIOUS_KEY)).toMatchObject({ ok: true, at: 5 })
    expect(readAutosave(s)).toBeNull()
    s.full = true
    expect(writeAutosave(s, createSeedProject(), true, 6)).toContain('QuotaExceededError')
  })
})

describe('Q-03 확장: 버전도 자동 저장', () => {
  it('같은 작품 id일 때만 되살리고, 깨진 버전은 빼고 센다, 개수 상한', async () => {
    const { writeVersions, readVersions, keepPreviousVersions, VERSIONS_KEY, PREVIOUS_VERSIONS_KEY, MAX_SAVED_VERSIONS } = await import('./recovery.ts')
    const { createSeedProject } = await import('../model/seed.ts')
    const mem = new Map<string, string>()
    const s = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v) }, removeItem: (k: string) => { mem.delete(k) } } as unknown as Storage
    const doc = createSeedProject(), cur = structuredClone(doc)
    cur.composition.nodes['node-mapper']!.params[0]!.base = 0.9
    const v = { id: 'v1', name: '실험', startT: 1.5, sourceId: null, parentId: null, createdAt: 5, baseRevision: 3, base: doc, current: cur }
    expect(writeVersions(s, doc.id, [v], 10)).toBeNull()
    const r = readVersions(s, doc.id)
    expect(r.dropped).toBe(0)
    expect(r.versions[0]).toMatchObject({ id: 'v1', startT: 1.5, baseRevision: 3 })
    expect(r.versions[0]!.current.composition.nodes['node-mapper']!.params[0]!.base).toBe(0.9)
    expect(readVersions(s, 'other-work').versions).toEqual([]) // 다른 작품에는 붙지 않음
    // 깨진 버전 하나는 빼고 셈
    const raw = JSON.parse(mem.get(VERSIONS_KEY)!); raw.versions.push({ id: 'bad' }); mem.set(VERSIONS_KEY, JSON.stringify(raw))
    expect(readVersions(s, doc.id)).toMatchObject({ dropped: 1 })
    keepPreviousVersions(s)
    expect(readVersions(s, doc.id, PREVIOUS_VERSIONS_KEY).versions).toHaveLength(1)
    expect(writeVersions(s, doc.id, Array.from({ length: MAX_SAVED_VERSIONS + 2 }, (_, i) => ({ ...v, id: `v${i}` })), 11)).toContain(`최근 ${MAX_SAVED_VERSIONS}개`)
    expect(readVersions(s, doc.id).versions).toHaveLength(MAX_SAVED_VERSIONS)
  })
})

describe('KEEP-STARRED-01: "막 해 봐" 후보는 별표 한 것만 남는다', () => {
  it('후보(candidate) 중 별표 안 한 것은 저장하지 않고, 별표·사람이 만든 버전은 남으며 다시 읽어도 표시가 그대로', async () => {
    const { writeVersions, readVersions } = await import('./recovery.ts')
    const { keptVersions } = await import('./version-save.ts')
    const mem = new Map<string, string>()
    const s = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v) }, removeItem: (k: string) => { mem.delete(k) } } as unknown as Storage
    const doc = createSeedProject()
    const base = { startT: 0, sourceId: null, parentId: null, createdAt: 1, baseRevision: 0, base: doc, current: doc }
    const list: import('./recovery.ts').SavedVersion[] = [{ ...base, id: 'mine', name: '내 실험' }, { ...base, id: 'c1', name: '후보 1', candidate: true }, { ...base, id: 'c2', name: '후보 2', candidate: true, starred: true }]
    expect(keptVersions(list).map((v) => v.id)).toEqual(['mine', 'c2'])
    writeVersions(s, doc.id, keptVersions(list), 2)
    const back = readVersions(s, doc.id).versions
    expect(back.map((v) => v.id)).toEqual(['mine', 'c2'])
    expect(back[1]).toMatchObject({ candidate: true, starred: true })
    expect(back[0]!.candidate).toBeUndefined()
  })
})
