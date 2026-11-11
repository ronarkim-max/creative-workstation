import { describe, expect, it } from 'vitest'
import { cycles, layerViolations, readBudget, readGraph, sizeViolations, sizedFiles } from './arch.ts'

describe('구조 지킴(STRUCT-WIRING-01)', () => {
  const g = readGraph()
  const all = (f: string) => [...g.value.get(f)!, ...g.type.get(f)!]

  it('그래프를 실제로 읽었다(빈 그래프로 통과하지 않게): App이 loop·model을 읽고, 여러 줄 import도 잡는다', () => {
    expect(g.files.length).toBeGreaterThan(150)
    expect(all('app/App.tsx').some((f) => f.startsWith('loop/'))).toBe(true)
    expect(all('app/App.tsx').some((f) => f.startsWith('model/'))).toBe(true)
    expect(g.files.filter((f) => all(f).includes('model/types.ts')).length).toBeGreaterThan(80)
  })

  it('층: model은 loop·app을, loop는 app을 import하지 않는다', () => {
    expect(layerViolations(g)).toEqual([])
  })

  it('층 검사가 거꾸로 가는 import를 실제로 잡는다(일부러 넣은 위반)', () => {
    const bad = { files: ['model/x.ts', 'app/y.tsx'], value: new Map([['model/x.ts', ['app/y.tsx']], ['app/y.tsx', []]]), type: new Map([['model/x.ts', []], ['app/y.tsx', []]]) }
    expect(layerViolations(bad)).toEqual(['model/x.ts → app/y.tsx'])
    const typeOnly = { ...bad, value: new Map([['model/x.ts', []], ['app/y.tsx', []]]), type: new Map([['model/x.ts', ['app/y.tsx']], ['app/y.tsx', []]]) }
    expect(layerViolations(typeOnly)).toEqual(['model/x.ts → app/y.tsx'])
  })

  it('실행되는 import의 순환이 없다', () => {
    expect(cycles(g.files, (f) => g.value.get(f)!)).toEqual([])
  })

  it('순환 찾기가 실제 순환을 잡는다', () => {
    const next = (f: string) => ({ a: ['b'], b: ['c'], c: ['a'], d: ['a'] })[f] ?? []
    expect(cycles(['a', 'b', 'c', 'd'], next)).toEqual([['a', 'b', 'c']])
  })

  it('형식만 순환(import type)은 지금보다 커지지 않는다', () => {
    const groups = cycles(g.files, all)
    const largest = Math.max(0, ...groups.map((c) => c.length))
    expect(largest, `형식 순환 묶음: ${groups.map((c) => c.join(' ')).join(' | ')}`).toBeLessThanOrEqual(readBudget().typeCycleMax)
  })

  it('파일 크기: 기본 상한을 넘는 새 파일이 없고, 이미 큰 파일은 상한보다 커지지 않는다', () => {
    expect(sizeViolations(sizedFiles(), readBudget())).toEqual([])
  })

  it('크기 검사가 넘은 파일·상한 없는 큰 파일·없어진 파일을 실제로 잡는다', () => {
    const budget = { note: '', softLimit: 100, typeCycleMax: 0, files: { 'a.ts': 500, 'gone.ts': 300 } }
    const bad = sizeViolations(new Map([['a.ts', 501], ['b.ts', 101], ['c.ts', 100]]), budget)
    expect(bad.length).toBe(3)
    expect(bad[0]).toContain('a.ts'); expect(bad[1]).toContain('b.ts'); expect(bad[2]).toContain('gone.ts')
  })

  it('상한은 느슨하지 않다: 실제 크기보다 6KB 넘게 큰 상한은 내린다(줄인 만큼 지킴)', () => {
    const sizes = sizedFiles(), loose = Object.entries(readBudget().files).filter(([f, cap]) => cap - (sizes.get(f) ?? cap) > 6000).map(([f]) => f)
    expect(loose).toEqual([])
  })
})
