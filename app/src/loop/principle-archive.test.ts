/**
 * ARCHIVE-RESTORE-01(사용자 결정 2026-11-16 14:5x · 요청표 28 "보관 칸으로 옮기고 되살리기" · CW-1002):
 * 가득 → 보관 칸으로 옮김(지우지 않음) · 되살리기 · 가득일 때 맞바꿈 · 도구가 쓰는 기록은 옮기지 않음 · 보관 칸도 가득이면 아무것도 지우지 않고 이유 ·
 * 영구 삭제는 그 함수를 부를 때만 · 저장 → 다시 읽기 · 데스크톱 파일 합치기 왕복. 등급: unit(진짜 라이브러리 함수·저장 형식).
 */
import { describe, expect, it } from 'vitest'
import { addPrinciple, deleteArchivedPrinciple, MAX_ARCHIVED_PRINCIPLES, MAX_PRINCIPLES, principleCapNote, readLibrary, readLibraryChecked, restorePrinciple, writeLibrary, type LibraryState } from './library.ts'
import { mergeLibraries } from '../app/library-backend.ts'
import type { KnowledgeRecord } from './blend-toe-knowledge.ts'

/** 저장 형식 검사(cleanKnowledge)를 통과하는 온전한 기록 — 저장·다시 읽기 시험이 진짜 모양으로 돌게 */
const rec = (i: number, linked = false) => ({
  principleId: `p-${i}`, claim: `원리 ${i}`, adapterVersion: 't1', rightsAndLicenses: '시험', lastRevalidatedAt: i, sourceArtifactHash: null,
  prerequisites: [], applicability: [], counterexamples: [], alternativeExplanations: [], linkedFragmentIds: [], linkedSkillRevisions: linked ? [`s@${i}`] : [], linkedGeneratorIds: [],
  mathOrAlgorithm: null, evidence: [{ operation: 'read', grade: 'SOURCE_VERIFIED' }], origin: { app: 'touchdesigner', file: 'a.toe', kind: 'feedback', where: {} },
} as unknown as KnowledgeRecord)
const base = { version: 1, items: [], externals: [], skills: [{ id: 's', name: '도구' }] } as unknown as LibraryState
const full = (linkedFirst = 0) => { let s = base; for (let i = 0; i < MAX_PRINCIPLES; i++) s = addPrinciple(s, rec(i, i < linkedFirst), i); return s }
const ids = (xs: readonly { principleId: string }[] | undefined) => (xs ?? []).map((k) => k.principleId)
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) } } }

describe('ARCHIVE-RESTORE-01 원리 기록 보관 칸', () => {
  it('가득 → 도구가 쓰지 않는 가장 오래된 것이 보관 칸으로(지우지 않음 · 옮긴 때 기록) · 도구가 쓰는 기록은 옮기지 않음', () => {
    const s = full(3), n = addPrinciple(s, rec(500), 9999)
    expect(n.principles).toHaveLength(MAX_PRINCIPLES)
    expect(ids(n.principles).slice(0, 3)).toEqual(['p-0', 'p-1', 'p-2']) // 도구가 쓰는 기록은 그대로
    expect(n.principleArchive).toEqual([{ ...rec(3), archivedAt: 9999 }]) // 옮긴 것 — 내용 그대로
    expect(principleCapNote(s, n, rec(500))).toContain('보관 칸으로 옮겼어요')
    // 모두 합치면 하나도 사라지지 않음
    expect(new Set([...ids(n.principles), ...ids(n.principleArchive)]).size).toBe(MAX_PRINCIPLES + 1)
  })
  it('되살리기: 자리가 있으면 그대로 · 가득이면 가장 오래된(도구가 안 쓰는) 것과 맞바꿈 · 맞바꿀 것이 없으면 되살리지 않고 이유', () => {
    const s = addPrinciple(full(), rec(500), 1) // p-0이 보관으로
    const r = restorePrinciple(s, 'p-0', 2)
    expect(ids(r.state.principles).at(-1)).toBe('p-0') // 방금 손댄 것으로 맨 뒤
    expect(ids(r.state.principleArchive)).toEqual(['p-1']); expect(r.state.principleArchive![0]!.archivedAt).toBe(2)
    expect(r.note).toContain('맞바꿨어요'); expect(r.note).toContain('원리 1')
    // 자리가 있으면 맞바꾸지 않음
    const roomy = { ...base, principles: [rec(7)], principleArchive: [{ ...rec(8), archivedAt: 1 }] } as LibraryState
    const r2 = restorePrinciple(roomy, 'p-8', 3)
    expect(ids(r2.state.principles)).toEqual(['p-7', 'p-8']); expect(r2.state.principleArchive).toBeUndefined(); expect(r2.note).not.toContain('맞바꿨')
    // 모두 도구가 쓰면 되살리지 않음(상태 그대로)
    const locked = { ...full(MAX_PRINCIPLES), principleArchive: [{ ...rec(900), archivedAt: 1 }] } as LibraryState
    const r3 = restorePrinciple(locked, 'p-900', 4)
    expect(r3.state).toBe(locked); expect(r3.note).toContain('되살리지 못했어요')
    expect(restorePrinciple(s, 'nope').state).toBe(s)
  })
  it('보관 칸도 가득이면 아무것도 옮기지·지우지 않고 새 기록을 안 넣음 — 이유와 푸는 길 · 영구 삭제는 사람이 부를 때만', () => {
    const arch = Array.from({ length: MAX_ARCHIVED_PRINCIPLES }, (_, i) => ({ ...rec(10_000 + i), archivedAt: i }))
    const s = { ...full(), principleArchive: arch } as LibraryState
    const n = addPrinciple(s, rec(500), 5)
    expect(n).toBe(s)
    expect(principleCapNote(s, n, rec(500))).toContain('보관 칸도')
    const freed = deleteArchivedPrinciple(s, 'p-10000')
    expect(freed.principleArchive).toHaveLength(MAX_ARCHIVED_PRINCIPLES - 1); expect(freed.principles).toBe(s.principles)
    expect(ids(addPrinciple(freed, rec(500), 6).principles).at(-1)).toBe('p-500')
  })
  it('같은 id를 다시 넣으면 보관 칸 것은 빠지고 새 기록이 그 자리(한 기록이 두 곳에 있지 않음)', () => {
    const s = { ...base, principles: [rec(1)], principleArchive: [{ ...rec(2), archivedAt: 1 }] } as LibraryState
    const n = addPrinciple(s, { ...rec(2), claim: '새 원리 2' } as KnowledgeRecord, 3)
    expect(n.principleArchive).toBeUndefined(); expect(n.principles!.at(-1)!.claim).toBe('새 원리 2')
  })
  it('저장 → 다시 읽기 · 모양이 틀린 보관 기록만 버리고 알림 · 데스크톱 파일과 합치기에서도 보관 칸이 남음', () => {
    const s = addPrinciple(full(), rec(500), 42), st = mem()
    expect(writeLibrary(st, s).ok).toBe(true)
    const back = readLibrary(st)
    expect(back.principleArchive).toEqual(s.principleArchive); expect(ids(back.principles)).toEqual(ids(s.principles))
    // 손상: 보관 기록 하나가 모양이 틀림 → 그것만 버리고 알림(덮어 잃지 않게)
    const raw = JSON.parse(JSON.stringify(s)) as { principleArchive: unknown[] }; raw.principleArchive.push({ principleId: 'x' })
    const bad = { getItem: () => JSON.stringify(raw) }
    expect(readLibraryChecked(bad).problem?.dropped).toBe(1)
    // 옛 기록(보관 칸 없음)은 그대로 읽힘
    expect(readLibrary({ getItem: () => JSON.stringify({ version: 1, items: [], externals: [], principles: [rec(1)] }) }).principleArchive).toBeUndefined()
    // 데스크톱 파일(stored) + 이번 실행(current) 합치기: 보관 칸 합침 · 지금 기록에 있는 id는 보관에서 빠짐
    const stored = { ...base, principles: [rec(1)], principleArchive: [{ ...rec(2), archivedAt: 1 }] } as LibraryState
    const current = { ...base, principles: [rec(1), rec(4)], principleArchive: [{ ...rec(3), archivedAt: 2 }, { ...rec(1), archivedAt: 3 }] } as LibraryState
    const m = mergeLibraries(stored, current)
    expect(ids(m.principleArchive).sort()).toEqual(['p-2', 'p-3']); expect(ids(m.principles).sort()).toEqual(['p-1', 'p-4']) // p-1은 지금 기록에 있으니 보관에서 빠짐
    // 다시 켤 때: 저장소에서 보관한 기록이 예전 localStorage 사본(current)엔 아직 지금 기록으로 있음 → 되살아나지 않음(e2e에서 찾음 — 새로 고침 뒤 보관 칸이 비던 것)
    const kept = mergeLibraries({ ...base, principles: [rec(1)], principleArchive: [{ ...rec(2), archivedAt: 1 }] } as LibraryState, { ...base, principles: [rec(1), rec(2)] } as LibraryState)
    expect(ids(kept.principles)).toEqual(['p-1']); expect(ids(kept.principleArchive)).toEqual(['p-2'])
  })
})
