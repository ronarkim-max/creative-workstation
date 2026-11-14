/**
 * CW-203 복구의 경계 (마스터 플랜 P2): 일이 잘못될 때 **원래 좋은 기록이 남는지**, 남지 않는 것은 무엇인지 고정한다.
 * 형식은 바꾸지 않는다(영속 형식 변경은 사용자 확인 대상). 데스크톱은 창이 하나뿐(desktop/main.cjs requestSingleInstanceLock) — 창 중복은 브라우저 개발 화면에서만.
 */
import { describe, expect, it } from 'vitest'
import { createSeedProject } from '../model/seed.ts'
import { serializeProject } from '../model/session.ts'
import { AUTOSAVE_KEY, PREVIOUS_KEY, VERSIONS_KEY, keepPrevious, keepPreviousVersions, readAutosave, readVersions, writeAutosave, writeVersions, PREVIOUS_VERSIONS_KEY } from './recovery.ts'

class Mem implements Storage {
  data = new Map<string, string>(); full = false; writes = 0
  get length() { return this.data.size }
  clear() { this.data.clear() }
  getItem(k: string) { return this.data.get(k) ?? null }
  key(i: number) { return [...this.data.keys()][i] ?? null }
  removeItem(k: string) { this.data.delete(k) }
  setItem(k: string, v: string) { this.writes++; if (this.full) { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e } this.data.set(k, v) }
}
const work = (amount: number) => { const p = createSeedProject(); p.composition.nodes['node-mapper']!.params[0]!.base = amount; return p }
const amountOf = (r: ReturnType<typeof readAutosave>) => (r && r.ok ? r.document.composition.nodes['node-mapper']!.params[0]!.base : null)
const version = (id: string, amount: number) => ({ id, name: id, startT: 0, sourceId: null, parentId: null, createdAt: 1, baseRevision: 0, base: createSeedProject(), current: work(amount) })

describe('CW-203 자동 저장이 실패할 때', () => {
  it('용량이 차서 새 기록을 못 쓰면: 앞의 좋은 기록은 그대로 남고(되살릴 수 있음), 알림은 숨기지 않는다', () => {
    const s = new Mem()
    expect(writeAutosave(s, work(0.3), true, 100)).toBeNull()
    s.full = true
    expect(writeAutosave(s, work(0.9), true, 200)).toContain('QuotaExceededError')
    const r = readAutosave(s)
    expect(amountOf(r)).toBe(0.3) // 잃는 것 = 마지막 실패 이후 바뀐 것만
    expect(r && r.ok && r.at).toBe(100) // 언제 것인지 시각으로 보인다
  })
  it('다른 작품으로 바꾸기 직전 "직전 작업"을 못 남기면 알림 — 자동 저장 기록은 건드리지 않음', () => {
    const s = new Mem()
    writeAutosave(s, work(0.4), true, 100)
    s.full = true
    expect(keepPrevious(s, work(0.4), 150)).toContain('QuotaExceededError')
    expect(amountOf(readAutosave(s))).toBe(0.4)
    expect(readAutosave(s, PREVIOUS_KEY)).toBeNull()
  })
  it('버전 자동 저장이 실패하면 앞의 버전 목록이 통째로 남는다(일부만 쓰인 목록은 없음)', () => {
    const s = new Mem(), id = createSeedProject().id
    expect(writeVersions(s, id, [version('a', 0.1), version('b', 0.2)], 10)).toBeNull()
    s.full = true
    expect(writeVersions(s, id, [version('a', 0.1), version('b', 0.2), version('c', 0.3)], 20)).toContain('QuotaExceededError')
    expect(readVersions(s, id).versions.map((v) => v.id)).toEqual(['a', 'b'])
  })
})

describe('CW-203 기록이 반쯤 깨졌을 때', () => {
  it('끝이 잘린 자동 저장(디스크 손상 등)은 이유를 말하고 지우지 않는다 — 사람이 보기 전에는 덮지 않는 것은 화면(recovery-ui)이 맡음', () => {
    const s = new Mem()
    writeAutosave(s, work(0.5), true, 1)
    const whole = s.getItem(AUTOSAVE_KEY)!
    const cut = whole.slice(0, Math.floor(whole.length * 0.6))
    s.setItem(AUTOSAVE_KEY, cut)
    const r = readAutosave(s)
    expect(r && !r.ok && r.reason).toBe('자동 저장 기록이 깨졌어요')
    expect(s.getItem(AUTOSAVE_KEY)).toBe(cut)
  })
  it('기록 바깥은 멀쩡하고 안의 작품만 규칙에 안 맞으면 그 이유를 그대로 보인다', () => {
    const s = new Mem()
    const bad = JSON.parse(serializeProject(createSeedProject())); bad.composition.nodes['node-mapper'].params[0].base = 7
    s.setItem(AUTOSAVE_KEY, JSON.stringify({ v: 1, at: 1, dirty: true, project: JSON.stringify(bad) }))
    const r = readAutosave(s)
    expect(r && !r.ok && r.reason).toContain('자동 저장된 작품을 열 수 없어요')
  })
})

describe('CW-203 잃을 수 있는 범위 (지금 설계 — 정직하게 고정)', () => {
  it('"직전 작업"은 한 칸: 작품을 두 번 바꾸면 처음 것은 직전 작업에서 밀려난다(파일로 저장하지 않았다면)', () => {
    const s = new Mem()
    keepPrevious(s, work(0.11), 1) // A → B로 바꿀 때 A
    keepPrevious(s, work(0.22), 2) // B → C로 바꿀 때 B
    expect(amountOf(readAutosave(s, PREVIOUS_KEY))).toBe(0.22)
  })
  it('버전은 최근 32개만 · 넘으면 그렇다고 말한다', () => {
    const s = new Mem(), id = createSeedProject().id
    const many = Array.from({ length: 34 }, (_, i) => version(`v${i}`, i / 100))
    expect(writeVersions(s, id, many, 1)).toContain('최근 32개')
    expect(readVersions(s, id).versions[0]!.id).toBe('v2')
  })
  it('버전을 "직전 작업" 쪽으로 옮겨도 원래 기록은 남는다(복사)', () => {
    const s = new Mem(), id = createSeedProject().id
    writeVersions(s, id, [version('a', 0.1)], 1)
    keepPreviousVersions(s)
    expect(s.getItem(PREVIOUS_VERSIONS_KEY)).toBe(s.getItem(VERSIONS_KEY))
  })
})
