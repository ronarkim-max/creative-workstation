/**
 * PRINCIPLE-MAP-01 · PRINCIPLE-EXPORT-01 — 새로 만든 시험 프로젝트(르네트 7 · Max 7 · 진짜 Blender로 짓고 제품 사이드카로 읽은 GN 8)에서
 * 역할·제한·고리·독립 실행 판정이 미리 적은 정답과 같은지, 나눈 조각을 다시 붙이면 실제 결과 바퀴 출력이 같은지, 식 내보내기가 거절할 것을 거절하는지.
 * 등급: unit(진짜 분석기·진짜 결과 바퀴). GN 장면은 fixture(진짜 bpy 5.3.0이 낸 것 — 다시 만들기: docs/working/evidence/EXTRACT-20261118/README.md).
 * 진짜 Blender 계산값과의 왕복은 여기서 돌지 않는다(bpy 필요) — tools/extract-measure.ts --blender 가 잰 기록이 증거 폴더에 있음.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { measureExportMax, measureGn, measureMax, measureRenat, measureSplit, type GnFile, type Score } from './extract-measure.ts'
import { renatCases, maxCases } from '../src/loop/principle-cases.fixture.ts'
import { cycles, exprTraits, mapOfMaxpat, mapOfProject, pieceGroups } from '../src/loop/principle-map.ts'
import { composeChain, exportOffers, exprToGnSpec, exprToMaxExpr, specTree } from '../src/loop/principle-export.ts'
import { joinSplit, splitProject } from '../src/loop/principle-split.ts'
import { intakeMaxpat } from '../src/loop/maxpat-capability.ts'

const gn = JSON.parse(readFileSync(new URL('../src/loop/principle-gn.fixture.json', import.meta.url), 'utf8')) as GnFile
const allRight = (s: Score[]) => { for (const x of s) { expect(x.roles.wrong, x.name).toEqual([]); expect(x.limit.got, `${x.name} 제한`).toEqual(x.limit.want); expect(x.loops.got, `${x.name} 고리`).toBe(x.loops.want); expect(x.verdict.got, `${x.name} 판정`).toBe(x.verdict.want); expect(x.missing.missed, `${x.name} 못 찾은 것`).toEqual([]) } }

describe('PRINCIPLE-MAP-01 역할·관계·의존(세 종류 같은 낱말)', () => {
  it('르네트 작품 7개: 노드 역할 · 제한 · 고리 · 독립 실행 판정 · 바깥 것 목록이 정답과 같음', () => { const s = measureRenat(); expect(s.length).toBe(7); expect(s.reduce((a, x) => a + x.roles.n, 0)).toBeGreaterThanOrEqual(40); allRight(s) })
  it('Max 패치 7개: 물체 역할 · 모르는 외부 객체는 모름 · 없는 파일·장치·네트워크 검출', () => { const s = measureMax(); expect(s.length).toBe(7); allRight(s) })
  it('Blender GN 8개(진짜 Blender가 지은 파일을 제품 사이드카가 읽은 것): 역할 · 시뮬레이션 고리 · 없는 이미지·라이브러리·빈 그룹', () => { expect(gn.blender).toMatch(/^\d/); const s = measureGn(gn); expect(s.length).toBe(8); allRight(s) })
  it('출력마다 어느 입력에서 · 어떤 시간·기억을 거쳐 오는지', () => {
    const m = mapOfProject(renatCases().find((c) => c.name === 'renat-memory')!.project)
    const r = m.relations.find((x) => x.output === 'node-result')!
    expect(r.inputs).toEqual(['s1']); expect(r.state).toEqual(expect.arrayContaining(['smooth', 'osc', 'sim'])); expect(r.time).toEqual(expect.arrayContaining(['late', 'voice']))
  })
  it('모르는 것은 모름: 자유 코드 · 닫힌 외부 객체 — 판정이 그것 때문에 "가능"이 되지 않음', () => {
    const free = mapOfProject(renatCases().find((c) => c.name === 'renat-free-code')!.project)
    expect(free.nodes.find((n) => n.id === 'free')).toMatchObject({ roles: ['unknown'], grade: 'UNAVAILABLE' })
    const c = maxCases().find((x) => x.name === 'max-missing')!, a = intakeMaxpat(c.text, 'm.maxpat'); if (!a.ok) throw new Error(a.error)
    const m = mapOfMaxpat(a.analysis)
    expect(m.nodes.find((n) => n.id === '/grain')!.roles).toEqual(['unknown'])
    expect(m.independence.needs.some((n) => n.status === 'unknown')).toBe(true)
    // 없는 것만 빼고 모르는 것만 남기면 '모름'(가능이 아님)
    const only = intakeMaxpat(JSON.stringify({ patcher: { boxes: [{ box: { id: 'a', maxclass: 'newobj', text: 'mygrain~ 4', numinlets: 1, numoutlets: 1, outlettype: ['signal'] } }], lines: [] } }), 'u.maxpat'); if (!only.ok) throw new Error(only.error)
    expect(mapOfMaxpat(only.analysis).independence.verdict).toBe('unknown')
  })
  it('식 구문에서 시간·기억·제한을 읽음(추측 아님) · 고리 찾기', () => {
    expect(exprTraits('sin(t) * x')).toMatchObject({ time: true, state: false, limit: false })
    expect(exprTraits('prev * 0.9 + x')).toMatchObject({ state: true }); expect(exprTraits('delay(x, 0.1)')).toMatchObject({ delay: true }); expect(exprTraits('clamp(x, 0, 1)')).toMatchObject({ limit: true })
    expect(exprTraits('((')).toMatchObject({ ok: false })
    expect(cycles(['a', 'b', 'c'], [{ from: 'a', to: 'b' }, { from: 'b', to: 'a' }, { from: 'b', to: 'c' }])).toEqual([['a', 'b']])
    expect(cycles(['a'], [{ from: 'a', to: 'a' }])).toEqual([['a']])
  })
})

describe('PRINCIPLE-MAP-01 조각으로 나누고 다시 붙이기', () => {
  it('바깥 것이 없는 작품 5개: 조각 + 잘린 연결만으로 다시 지으면 구조가 글자까지 같고 실제 결과 바퀴 출력 차 0 · 조각마다 따로 돎 · 연결 하나를 빼면 달라짐(대조)', () => {
    const s = measureSplit(2)
    expect(s.length).toBe(5)
    for (const x of s) {
      expect(x.problems, x.name).toEqual([]); expect(x.sameStructure, x.name).toBe(true); expect(x.samples, x.name).toBeGreaterThan(0); expect(x.maxAbsDiff, x.name).toBe(0)
      for (const a of x.alone) expect(a.problems, `${x.name} ${a.name}`).toEqual([])
      if (x.cuts) expect(x.controlStillSame, x.name).toBe(false)
    }
    expect(s.find((x) => x.name === 'renat-two-loops')!.pieces.filter((k) => k === 'feedback').length).toBe(2)
    expect(s.find((x) => x.name === 'renat-fence')!.pieces).toContain('limit')
  }, 60_000)
  it('노드 하나는 한 조각에만 · 고리 안의 지연은 고리 조각에 남음 · 결과 노드는 조각에 담지 않음', () => {
    const p = renatCases().find((c) => c.name === 'renat-echo')!.project, s = splitProject(p)
    const all = s.pieces.flatMap((x) => x.cut.nodes); expect(new Set(all).size).toBe(all.length)
    expect(s.pieces.find((x) => x.kind === 'feedback')!.cut.nodes.sort()).toEqual(['echo', 'mixin'])
    expect(all).not.toContain('node-result'); expect(s.outputs.map((o) => o.id)).toEqual(['node-result'])
    expect(pieceGroups(s.map).map((g) => g.kind)).toEqual(['feedback', 'input', 'time', 'core'])
    // 조각 하나가 빠지면 다시 붙일 때 문제를 말함(조용히 넘어가지 않음)
    expect(joinSplit(p, { ...s, pieces: s.pieces.slice(1) }).problems.length).toBeGreaterThan(0)
  })
})

describe('PRINCIPLE-EXPORT-01 식을 다른 대상의 구조로', () => {
  it('Max: 새 .maxpat 글을 다시 읽어 우리 Max 뜻 모형으로 계산하면 우리 식 값과 같음(실제 Max 아님)', () => { for (const m of measureExportMax()) { expect('error' in m ? m.error : '', m.name).toBe(''); if (!('error' in m)) expect(m.maxAbsDiff, m.name).toBeLessThan(1e-9) } })
  it('Blender: 수학 노드 사슬 spec — 연산·상수·입력 순서 그대로 · 숫자는 모두 실수', () => {
    const s = exprToGnSpec('clamp(x * 2 - 0.5, 0, 1)'); if ('error' in s) throw new Error(s.error)
    expect(s.nodes.map((n) => n.op)).toEqual(['MULTIPLY', 'SUBTRACT', 'MAXIMUM', 'MINIMUM']); expect(specTree(s)).toBe('MINIMUM(MAXIMUM(SUBTRACT(MULTIPLY(x,2),0.5),0),1)')
    expect(exprToMaxExpr('x ^ 2 + 1')).toEqual({ text: '(pow($f1, 2.) + 1.)' })
  })
  it('옮기지 않는 것은 이유와 함께 거절: 시간 · 기억 · 지연 · 조건 · x를 안 씀 · TD는 파일로 못 지음', () => {
    for (const src of ['sin(t) * x', 'prev * 0.9 + x', 'delay(x, 0.1)', 'x > 0 ? x : 0', '3 + 4']) { expect(exprToGnSpec(src)).toHaveProperty('error'); expect(exprToMaxExpr(src)).toHaveProperty('error') }
    const o = exportOffers('sin(x)'); expect(o.find((x) => x.target === 'touchdesigner')).toMatchObject({ ok: false }); expect(o.filter((x) => x.ok).map((x) => x.target)).toEqual(['internal', 'blender-gn', 'max'])
  })
  it('작품에서 이어 붙인 식 사슬(재조합한 구조)을 식 하나로', () => {
    const p = renatCases().find((c) => c.name === 'renat-fence')!.project
    expect(composeChain(p, 'soft')).toEqual({ source: 'tanh((clamp(x * 3, 0.2, 0.8)))', nodes: ['fence', 'soft'] }) // fence는 입력이 둘(더해짐) — 거기가 x
    expect(composeChain(p, 'voice')).toHaveProperty('error')
  })
})
