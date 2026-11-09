/**
 * PK-14 외부(TD·Blender) 개입 — 설계·판정(E1 unit). 지금은 켜지 않음: 계획은 늘 enabled:false·거절 이유, 보내는 길 없음.
 * 판정은 PK-07 TD 사본 실험 답 모양(진짜 다리 코드 td_pick.experiment가 내는 키)을 받는다 — A2(개입 없이 다시 잰 값)가 없으면 원인이라 하지 않음.
 */
import { describe, expect, it } from 'vitest'
import tdPickPy from '../../../integrations/td_pick.py?raw'
import { EXTERNAL_INTERVENTIONS_ENABLED, judgeTdExperiment, judgedCandidate, luma, planExternalIntervention, type ExternalInterventionRequest } from './causal-external.ts'
import { contribCandidate } from './td-pick.ts'

const req = (o: Partial<ExternalInterventionRequest> = {}): ExternalInterventionRequest => ({ engine: 'td', path: '/project1/bloom1', kind: 'bypass', measure: { at: 'pixel', u: 0.4, v: 0.6 }, initiatedBy: 'person', ...o })

describe('계획: 지금은 켜지 않음 · 사람이 누를 때만 · 사본에서만', () => {
  it('켜기 스위치는 꺼져 있음(PK-18 실기기 T1~T6 + 사용자 결정 전)', () => {
    expect(EXTERNAL_INTERVENTIONS_ENABLED).toBe(false)
    const p = planExternalIntervention(req(), { id: 'c1', at: 1 })
    expect(p.enabled).toBe(false)
    expect(p.runnable).toBe(false)
    expect(p.refused[0]).toContain('꺼져 있어요')
  })
  it('설계 순서는 A-B-A(개입 없이 다시 재기 포함) · 거래 대상은 우리 공간(TD)·사본(Blender) — 사람 원본이 아님', () => {
    const td = planExternalIntervention(req(), { id: 'c1', at: 1, before: false })
    expect(td.steps.join('\n')).toMatch(/A1[\s\S]*B:[\s\S]*A2/)
    expect(td.tx?.target).toEqual({ engine: 'td', kind: 'own-scope', ref: '/cw_probe/lab_causal' })
    expect(td.tx?.reads[0]).toEqual({ path: '/project1/bloom1', par: 'bypass', expect: false })
    const bl = planExternalIntervention(req({ engine: 'blender', path: 'Tree/Leaves', kind: 'mute-modifier', measure: { at: 'object', objectPath: 'Tree/Leaves' }, frame: 42 }), { id: 'c2', at: 1, before: true })
    expect(bl.tx?.target.kind).toBe('copy')
    expect(bl.steps.join('\n')).toContain('frame_set')
    expect(bl.tx?.writes[0]).toEqual({ path: 'Tree/Leaves', par: 'show_render', before: true, after: false })
  })
  it('AI·자동 시작, 원본 대상, 우리 공간 것, 엔진에 안 맞는 개입, 그림 밖 점은 거절(거래도 만들지 않음 — 원본·자동)', () => {
    expect(planExternalIntervention(req({ initiatedBy: 'ai' }), { id: 'x', at: 1 }).refused.join()).toContain('사람이 누를 때만')
    expect(planExternalIntervention(req({ initiatedBy: 'auto' }), { id: 'x', at: 1 }).tx).toBeNull()
    const orig = planExternalIntervention(req({ where: 'original' }), { id: 'x', at: 1 })
    expect(orig.refused.join()).toContain('사본에서만'); expect(orig.tx).toBeNull()
    expect(planExternalIntervention(req({ path: '/cw_probe/look' }), { id: 'x', at: 1 }).refused.join()).toContain('우리 공간')
    expect(planExternalIntervention(req({ kind: 'hide' }), { id: 'x', at: 1 }).refused.join()).toContain('Blender 개입')
    expect(planExternalIntervention(req({ measure: { at: 'pixel', u: 1.2, v: 0.5 } }), { id: 'x', at: 1 }).refused.join()).toContain('그림 밖')
    expect(planExternalIntervention(req({ kind: 'set' }), { id: 'x', at: 1 }).refused.join()).toContain('숫자')
  })
})

describe('판정: 같은 때 바뀌기만 한 것은 원인이 아님(A2 바닥값)', () => {
  const base = { target: '/project1/bloom1', kind: 'bypass', original: [0.8, 0.8, 0.8, 1], before: [0.8, 0.8, 0.8, 1], after: [0.3, 0.3, 0.3, 1], delta: 0.5, copyMatches: true, copied: 4, read: 1 }
  it('지금 PK-07 답(A2 없음): 차이가 커도 uncontrolled · HYPOTHESIS · 후보로 올리지 않음 — PK-07 contribCandidate는 EXPERIMENT_SUPPORTED로 올림(요청 §1)', () => {
    const j = judgeTdExperiment('/project1/bloom1', base)
    expect(j.verdict).toBe('uncontrolled'); expect(j.evidence).toBe('HYPOTHESIS')
    expect(judgedCandidate('/project1/bloom1', j)).toBeNull()
    expect(contribCandidate('/project1/bloom1', base)?.evidence).toBe('EXPERIMENT_SUPPORTED') // 차이(요청으로 넘김)
  })
  it('A2가 있고 개입 효과가 흔들림보다 크면 effect · EXPERIMENT_SUPPORTED', () => {
    const j = judgeTdExperiment('/project1/bloom1', { ...base, before2: [0.79, 0.79, 0.79, 1] })
    expect(j.verdict).toBe('effect'); expect(j.evidence).toBe('EXPERIMENT_SUPPORTED')
    expect(j.floor).toBeCloseTo(0.03, 6)
    expect(judgedCandidate('/project1/bloom1', j)?.evidence).toBe('EXPERIMENT_SUPPORTED')
  })
  it('흔들리는 그림(시간이 흐름)에서 개입 효과가 흔들림 안이면 none — 후보 아님', () => {
    const j = judgeTdExperiment('/project1/bloom1', { ...base, after: [0.6, 0.6, 0.6, 1], before2: [0.5, 0.5, 0.5, 1] })
    expect(j.verdict).toBe('none')
    expect(judgedCandidate('/project1/bloom1', j)).toBeNull()
  })
  it('빼도 안 바뀜(delta 0)도 none — 후보로 올리지 않음(PK-07 contribCandidate는 weight 0 EXPERIMENT_SUPPORTED로 올림, 요청 §1)', () => {
    const same = { ...base, after: base.before, delta: 0, before2: base.before }
    expect(judgeTdExperiment('/project1/bloom1', same).verdict).toBe('none')
    expect(contribCandidate('/project1/bloom1', same)?.evidence).toBe('EXPERIMENT_SUPPORTED')
  })
  it('사본이 원래와 다르면 copy-mismatch · 깨진 답·다른 대상은 invalid(믿지 않는 입력)', () => {
    expect(judgeTdExperiment('/project1/bloom1', { ...base, copyMatches: false, before2: base.before }).verdict).toBe('copy-mismatch')
    expect(judgeTdExperiment('/project1/other', base).verdict).toBe('invalid')
    expect(judgeTdExperiment('/project1/bloom1', { ...base, before2: 'x' }).verdict).toBe('invalid')
    expect(judgeTdExperiment('/project1/bloom1', { ...base, after: [1, 'a'] }).verdict).toBe('invalid')
  })
  it('밝기 식은 다리(td_pick.luma)와 같음', () => {
    const py = tdPickPy
    expect(py).toContain('return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]')
    expect(luma([1, 0, 0])).toBeCloseTo(0.2126, 9)
  })
  it('지금 다리 코드가 내는 실험 답 키(td_pick.experiment)를 그대로 읽음', () => {
    const py = tdPickPy
    for (const k of ['target', 'kind', 'original', 'before', 'after', 'delta', 'copyMatches']) expect(py).toContain(`'${k}':`)
  })
})
