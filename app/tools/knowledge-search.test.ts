/** AI-EXT-01 기록 검색(등급: 단위 — 진짜 objects.json port_rules · 진짜 Skill 수명주기로 만든 도구 · 원리 기록 모양). */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { searchKnowledge, type PortRule } from '../src/loop/knowledge-search.ts'
import type { KnowledgeRecord } from '../src/loop/blend-toe-knowledge.ts'
import type { Skill } from '../src/loop/skill.ts'

const rules = (JSON.parse(readFileSync(resolve('../integrations/pd-port/objects.json'), 'utf8')) as { port_rules: PortRule[] }).port_rules
const rec = (o: Partial<KnowledgeRecord>): KnowledgeRecord => ({ principleId: 'p1', sourceArtifactHash: null, sourceVersion: '9.0.1', adapterVersion: 'a', claim: 'tapout~ 되먹임 지연이 메아리를 만든다', mathOrAlgorithm: null, prerequisites: ['신호 vector 64'], applicability: ['Max 9'], evidence: [{ operation: 'read-structure', environment: 'max 9.0.1', grade: 'EXTRACTED', detail: '' }] as never, counterexamples: ['이득 1 이상이면 발산'], alternativeExplanations: [], linkedFragmentIds: [], linkedSkillRevisions: [], linkedGeneratorIds: [], rightsAndLicenses: '', lastRevalidatedAt: 0, origin: { app: 'max', file: 'a.maxpat', where: {} as never, kind: 'expr' as never }, ...o })
const skill = (o: Partial<Skill>): Skill => ({ id: 's1', name: '옮긴 LFO 원리를 잇기', mode: 'tool', origin: 'ai', ops: [], roles: [{ role: '$p1', kind: 'external', ports: [], params: [], example: 'Pd', from: 't', pd: { chan: 'cw_out_spread' } }], fresh: [], state: 'draft', revision: 'r1', fixture: {} as never, test: { ok: false, at: 0, message: '역할에 맞는 노드가 없어요' }, ...o })

describe('AI-EXT-01 기록 검색 — 판·조건·실패 함께', () => {
  it('세 기록을 한 질의로 · 반례·실패 글을 숨기지 않음 · 판이 다르거나 모르면 다시 잴 까닭 · 등록 전 도구는 그렇다고', () => {
    const h = searchKnowledge('tapout~ 되먹임 지연 delread~', { records: [rec({})], skills: [skill({})], portRules: rules }, { appVersions: { max: '9.2.0' }, pdEngine: 'Pure Data 0.57' })
    const pr = h.find((x) => x.kind === 'port-rule' && x.id === 'rule:tapout~(float)→delread~')!
    expect(pr.counter.join(' ')).toMatch(/delay 0/) // 옛 규칙이 틀린 실례(반례)
    expect(pr.revalidate).toMatch(/근거 엔진 Pure Data 0\.56\.5.*지금 Pure Data 0\.57/) // 엔진 판이 다르면 다시 잼
    const kr = h.find((x) => x.kind === 'principle')!
    expect(kr.revalidate).toBe('근거 max 9.0.1 · 지금 9.2.0'); expect(kr.counter).toContain('이득 1 이상이면 발산')
    const sk = searchKnowledge('lfo cw_out_spread', { skills: [skill({})] })[0]!
    expect(sk.counter[0]).toMatch(/시험 실패/); expect(sk.revalidate).toMatch(/등록 전/)
    expect(searchKnowledge('lfo', { skills: [skill({ state: 'registered', test: { ok: true, at: 0, message: '통과' } })] })[0]!.revalidate).toBeNull()
    expect(searchKnowledge('', { portRules: rules })).toEqual([])
    const same = searchKnowledge('tapout~ 되먹임 지연 delread~', { records: [rec({ sourceVersion: null })], portRules: rules }, { pdEngine: 'Pure Data 0.56.5' })
    expect(same.find((x) => x.kind === 'principle')!.revalidate).toBe('근거의 max 판을 모름')
    expect(same.find((x) => x.id === 'rule:tapout~(float)→delread~')!.revalidate).toBeNull()
  })
})
