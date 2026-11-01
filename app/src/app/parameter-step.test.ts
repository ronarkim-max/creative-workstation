import { describe, expect, it } from 'vitest'
import { stepParameterDraft as step } from './parameter-step.ts'

describe('stepParameterDraft', () => {
  it('steps up and down by span/200 without binary artifacts', () => {
    expect(step('0.6', 0.6, 0, 1, 1, false)).toBe('0.605')
    expect(step('0.5', 0.6, 0, 1, -1, false)).toBe('0.495')
    expect(step('50', 50, 0, 100, 1, false)).toBe('50.5')
  })

  it('fine step uses span/2000', () => {
    expect(step('0.6', 0.6, 0, 1, 1, true)).toBe('0.6005')
    expect(step('0.6', 0.6, 0, 1, -1, true)).toBe('0.5995')
  })

  it('steps from the current draft, not the committed base', () => {
    expect(step('0.2', 0.6, 0, 1, 1, false)).toBe('0.205')
  })

  it('clamps to bounds', () => {
    expect(step('1', 1, 0, 1, 1, false)).toBe('1')
    expect(step('0.998', 0.5, 0, 1, 1, false)).toBe('1')
    expect(step('0.001', 0.5, 0, 1, -1, false)).toBe('0')
    expect(step('0', 0, 0, 1, -1, true)).toBe('0')
  })

  it('keeps precision on very small ranges', () => {
    expect(step('0', 0, 0, 1e-200, 1, false)).toBe('5e-203')
    expect(step('0', 0, 0, 1e-9, 1, false)).toBe('5e-12')
    expect(step('5e-12', 0, 0, 1e-9, 1, false)).toBe('1e-11')
    expect(step('0', 0, 0, 1e-9, 1, true)).toBe('5e-13')
    expect(step('1e-9', 0, 0, 1e-9, 1, false)).toBe('1e-9')
  })

  it('handles negative ranges', () => {
    expect(step('-7', -7, -10, -5, 1, false)).toBe('-6.975')
    expect(step('-7', -7, -10, -5, -1, false)).toBe('-7.025')
    expect(step('-10', -7, -10, -5, -1, false)).toBe('-10')
    expect(step('-0.005', 0, -1, 1, 1, true)).toBe('-0.004')
  })

  it('returns min for zero span', () => {
    expect(step('3', 3, 3, 3, 1, false)).toBe('3')
    expect(step('3', 3, 3, 3, -1, true)).toBe('3')
    expect(step('4', 3, 3, 3, 1, false)).toBeNull()
  })

  it('rejects invalid drafts instead of resetting', () => {
    for (const draft of ['', '   ', 'abc', 'NaN', 'Infinity', '-Infinity', '2', '-0.1']) expect(step(draft, 0.5, 0, 1, 1, false)).toBeNull()
  })

  it('rejects invalid bounds, base and direction', () => {
    expect(step('0.5', 0.5, NaN, 1, 1, false)).toBeNull()
    expect(step('0.5', 0.5, 0, Infinity, 1, false)).toBeNull()
    expect(step('0.5', 0.5, 1, 0, 1, false)).toBeNull()
    expect(step('0.5', NaN, 0, 1, 1, false)).toBeNull()
    expect(step('0.5', 2, 0, 1, 1, false)).toBeNull()
    expect(step('0.5', 0.5, 0, 1, 0 as unknown as 1, false)).toBeNull()
  })

  it('rejects a non-finite span', () => {
    expect(step('0', 0, -Number.MAX_VALUE, Number.MAX_VALUE, 1, false)).toBeNull()
  })
})
