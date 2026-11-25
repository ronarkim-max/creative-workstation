/**
 * SEMPORT-07 진짜 Pd로 구조 탐색(등급: 실제 엔진 pd-serve 오프라인 · 모델 호출 0). 수용 기준: docs/working/AI_EXT_20261125.md 묶음 7(구현 전 고정).
 * 숫자는 이긴 쪽을 정해 두지 않는다 — 시험은 계약(같은 예산·재현·무음은 깨짐 아님·후보가 실제 구조/편집 가능)만 확인하고 비교 수치는 기록한다.
 */
import { writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { PD_SERVE, runPatch } from './pd-dsptest/engine.ts'
import { archiveOf, explore, extractPrinciple, interventions, measureStruct, patchOf, pcmHash, principleOf, RANGES, renderStruct, ruleSet, summary, transplant, type Mode, type StructGenome } from './pd-struct-explore.ts'
import { qdSearch } from '../src/loop/map-elites.ts'

describe.skipIf(!existsSync(PD_SERVE))('SEMPORT-07 구조 탐색(진짜 Pd)', () => {
  it('무음은 깨짐이 아님(진짜 0 출력) · 되먹임 지연 패치는 이름이 단마다 달라 열림', () => {
    // 검토 항목 7: 옛 'silent' 입력(링 0.5 Hz → 저역 80 → 자르기)은 실제 무음이 아니었고 출력이 0인지도 안 봤음 → 진짜 0 출력 fixture(구동 ×0)
    const zero: StructGenome = { base: 110, stages: [{ kind: 'clip', drive: 0 }] }
    const out = renderStruct(zero).out
    expect(out.every((ch) => ch.length > 0 && ch.every((v) => v === 0))).toBe(true) // 모든 채널·모든 표본이 정확히 0
    const silent = measureStruct(zero)
    expect(silent).toMatchObject({ ok: true, desc: [RANGES[0][0], 0] })
    // 보관소(qdSearch — 탐색과 같은 규칙)가 이 무음 후보를 정상 후보로 칸에 넣음(깨짐 0)
    const a = qdSearch<StructGenome>({ ranges: RANGES, bins: [6, 6], budget: 2, initial: 2, seed: 1, random: () => zero, mutate: () => zero, evaluate: measureStruct, search: 'random' })
    expect(a.broken.count).toBe(0); expect(a.filled).toBe(1); expect(a.cells.find((c) => c)!.genome).toEqual(zero)
    const quiet = measureStruct({ base: 110, stages: [{ kind: 'ring', hz: 0.5 }, { kind: 'lop', hz: 80 }, { kind: 'clip', drive: 1 }] }) // 옛 입력: 무음 아님(작은 소리) — 그대로 ok
    expect(quiet.ok).toBe(true); expect(quiet.rms!).toBeGreaterThan(1e-6)
    const fb = measureStruct({ base: 110, stages: [{ kind: 'delayfb', ms: 30, gain: 0.8 }, { kind: 'delayfb', ms: 7, gain: 0.5 }] })
    expect(fb.ok).toBe(true)
    expect(patchOf({ base: 110, stages: [{ kind: 'delayfb', ms: 30, gain: 0.8 }, { kind: 'delayfb', ms: 7, gain: 0.5 }] })).toMatch(/fb0[\s\S]*fb1/)
  })
  it('같은 예산(48)·같은 시드 셋으로 셋 비교 · 같은 시드 = 같은 보관소 · 후보 = 실제 Pd 글 + 생성 원리 · 사람이 고치면 소리가 바뀜', () => {
    const rows: Record<string, unknown>[] = []
    for (const seed of [1, 2, 3]) for (const mode of ['param-only', 'struct-random', 'struct-map-elites'] as Mode[]) rows.push({ seed, mode, ...summary(explore(mode, { budget: 48, seed })) })
    // 같은 보관소(검토 항목 7): summary가 아니라 정규화한 칸·유전자·성질·깨짐·곡선 전부 · 다른 시드는 달라야(비교가 실제로 민감한지)
    const one = archiveOf(explore('struct-map-elites', { budget: 48, seed: 1 })), again = archiveOf(explore('struct-map-elites', { budget: 48, seed: 1 }))
    expect(again).toEqual(one)
    expect(archiveOf(explore('struct-map-elites', { budget: 48, seed: 2 }))).not.toEqual(one)
    expect(summary(explore('struct-map-elites', { budget: 48, seed: 1 }))).toEqual(Object.fromEntries(Object.entries(rows.find((r) => r.seed === 1 && r.mode === 'struct-map-elites')!).filter(([k]) => k !== 'seed' && k !== 'mode')))
    for (const r of rows) { expect(r.evaluations).toBe(48); expect(r.runnable as number).toBeGreaterThan(0.5) }
    for (const r of rows.filter((x) => x.mode === 'param-only')) expect(r.distinctRules).toBe(1) // 구조 고정이면 규칙은 하나
    const mean = (m: Mode, k: string) => rows.filter((r) => r.mode === m).reduce((s, r) => s + (r[k] as number), 0) / 3
    const table = (['param-only', 'struct-random', 'struct-map-elites'] as Mode[]).map((m) => ({ mode: m, filled: mean(m, 'filled'), distinctRules: mean(m, 'distinctRules'), runnable: mean(m, 'runnable') }))
    console.log('[SEMPORT-07]', JSON.stringify(table)); writeFileSync('/tmp/semport-07.json', JSON.stringify({ rows, table }, null, 1))
    // 사람이 한 후보를 고름 → Pd 글을 직접 고침(첫 단 파라미터) → 진짜 Pd 소리가 바뀜
    const a = explore('struct-map-elites', { budget: 48, seed: 2 }), pick = a.cells.find((c) => c && c.genome.stages.some((s) => s.kind === 'lop'))!
    expect(principleOf(pick.genome)).toMatch(/저역/); expect(ruleSet(pick.genome)).toContain('lop')
    const text = patchOf(pick.genome), edited = text.replace(/lop~ [\d.]+/, 'lop~ 9000')
    const rms = (t: string) => { const x = runPatch(t, { seconds: 0.5, engine: 'native', sampleRate: 16000 }).out[0]!; return Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length) }
    expect(edited).not.toBe(text)
    expect(Math.abs(rms(edited) - rms(text))).toBeGreaterThan(1e-5)
  }, 600_000)
})

describe.skipIf(!existsSync(PD_SERVE))('SEMPORT-08 포착 → 격리 개입 → 원리 추출 → 재조합(진짜 Pd)', () => {
  it('링 변조가 만든 시간 변화: 개입 기록 · 재현 · 최소 단 · 다른 원천에서 따로 잼 · 원본 그대로', () => {
    // 포착: 사람이 고른 후보(구조 탐색에서 나온 꼴 — 링 변조 2 Hz가 진폭을 흔들고, 저역·자르기는 덧붙은 단)
    const picked: StructGenome = { base: 110, stages: [{ kind: 'lop', hz: 3000 }, { kind: 'ring', hz: 2 }, { kind: 'clip', drive: 1.5 }] }
    const g = structuredClone(picked), before = JSON.stringify(g)
    const r = interventions(g)
    console.log('[SEMPORT-08] 현상', r.base.desc, '재현', r.repro, JSON.stringify(r.effects))
    expect(r.repro).toBe(true) // 같은 조건 두 번 그린 PCM 전체의 바이트 지문이 같음(비트 같음 — 같은 pd-serve·같은 기계 범위)
    expect(r.reproHash[0]).toMatch(/^[0-9a-f]{64}$/); expect(r.reproHash[0]).toBe(r.reproHash[1]); expect(r.reproFrames).toBe(16000)
    // 지문은 한 표본 1 ULP 차이도 잡음(같은 성질 숫자라도 PCM이 다르면 다름)
    const pcm = renderStruct(picked).out, bent = pcm.map((c) => c.slice()); const u = new Uint32Array(bent[0]!.buffer); u[1234] = u[1234]! ^ 1
    expect(pcmHash(bent)).not.toBe(pcmHash(pcm)); expect(pcmHash(pcm)).toBe(r.reproHash[0])
    const ring = r.effects.filter((e) => e.stage === 1)
    expect(ring.map((e) => e.kind).sort()).toEqual(['constant', 'remove'])
    expect(ring.every((e) => e.evidence === '개입으로 달라짐')).toBe(true) // 링을 빼거나 상수로 → 시간 변화가 사라짐(이 시험에서 영향을 지지 — 필요충분이라 하지 않음)
    expect(r.effects.find((e) => e.stage === 0 && e.kind === 'remove')!.evidence).toBe('개입해도 그대로')
    const p = extractPrinciple(g)
    console.log('[SEMPORT-08] 원리', principleOf({ base: g.base, stages: p.stages }), p.desc, '시도', p.tried)
    expect(p.stages.map((s) => s.kind)).toContain('ring')
    expect(p.stages.length).toBeLessThan(g.stages.length)
    const t = transplant(p.stages, [220, 55], r.base.desc)
    console.log('[SEMPORT-08] 다른 원천', JSON.stringify(t))
    for (const x of t) expect(x.ok).toBe(true) // 유지됐는지(kept)는 결과 그대로 기록 — 기준을 정해 두지 않음
    expect(JSON.stringify(g)).toBe(before) // 개입은 사본에서만
  }, 300_000)
})
