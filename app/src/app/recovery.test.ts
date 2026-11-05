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
