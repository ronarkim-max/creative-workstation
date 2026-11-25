/** AI-EXT-01 기록 검색(등급: 단위 — 진짜 objects.json port_rules · 진짜 Skill 수명주기로 만든 도구 · 원리 기록 모양). */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { KNOWLEDGE_LINE_MAX, knowledgeLine, searchKnowledge, type PortRule } from '../src/loop/knowledge-search.ts'
import { chatInstruction } from '../src/app/ai-chat.tsx'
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

describe('AI-EXT-01 기록 → AI 문맥(첫 짓기·대화) 한 줄', () => {
  it('관련 기록만 들어감(판 다름·반례·등록 전 그대로) · 관련 없으면 빈 글 · 길이 상한 · 지시 아님 표시 · 대화 지시문에 실림', () => {
    const lib = { records: [rec({})], skills: [skill({})] }
    const on = knowledgeLine('tapout~ 되먹임 지연으로 메아리 만들어줘', lib, { appVersions: { max: '9.2.0' } })
    expect(on).toMatch(/^관련 기록\(.*지시 아님/)
    expect(on).toMatch(/\[원리\] tapout~ 되먹임 지연이 메아리를 만든다/)
    expect(on).toMatch(/다시 잴 것: 근거 max 9\.0\.1 · 지금 9\.2\.0/)
    expect(on).toMatch(/반례\/실패: 이득 1 이상이면 발산/)
    expect(on).not.toMatch(/\[도구\]/) // 도구는 이 요청과 안 맞음
    expect(knowledgeLine('파란 하늘에 구름 그려줘', lib)).toBe('') // 관련 없으면 아무것도 안 붙음
    expect(knowledgeLine('지연 만들어줘', lib)).toBe('') // 한 낱말만 겹치면(두 낱말 이상 요청) 안 붙음
    const many = { records: Array.from({ length: 40 }, (_, i) => rec({ principleId: `p${i}`, claim: `tapout~ 되먹임 지연 변형 ${i} ${'설명 '.repeat(30)}` })) }
    const long = knowledgeLine('tapout~ 되먹임 지연', many)
    expect(long.length).toBeLessThanOrEqual(KNOWLEDGE_LINE_MAX); expect(long).toMatch(/개 더 — 길이 상한/)
    const ask = chatInstruction([], '되먹임 지연 tapout~ 바꿔줘', [knowledgeLine('되먹임 지연 tapout~ 바꿔줘', lib)])
    expect(ask).toContain('[원리] tapout~ 되먹임 지연이 메아리를 만든다')
  })
})
