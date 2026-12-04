// DESIGN-VERIFY-01: 앱이 잰 TD 결과가 안 맞으면 카드가 '지었음'이 아니라 '설계대로 안 됨'(측정 숫자) · 대응표도 안 됨
import { describe, expect, it } from 'vitest'
import { readPart } from './ai-parallel-build.ts'
import { intentStatus } from './ai-intent-outside.ts'
import type { IntentRow } from '../loop/ai-intent.ts'

const content = JSON.stringify({ needed: true, summary: '원', built: ['ra_circ'], checks: [] })
const bad = { ok: false, results: [{ part: '저음이 커지면 붉게', ok: false, text: 'band_low 0→1: 보이는 화면 붉은 정도 0→0 (올라야 하는데 그대로)' }, { part: '킥마다 원', ok: true, text: 'seq_beat 0→1: 보이는 화면 밝은 넓이 0.07→0.34' }], repaired: true }

describe('DESIGN-VERIFY-01 화면', () => {
  it('측정이 안 맞으면 verify.ok=false · 줄마다 ✓/✗', () => {
    const r = readPart('td', { status: 'done', content, writes: { td: 31 }, verify: bad })
    expect(r.verify?.ok).toBe(false)
    expect(r.verify?.lines).toEqual(['✗ 저음이 커지면 붉게 — band_low 0→1: 보이는 화면 붉은 정도 0→0 (올라야 하는데 그대로)', '✓ 킥마다 원 — seq_beat 0→1: 보이는 화면 밝은 넓이 0.07→0.34'])
    expect(r.verify?.repaired).toBe(true)
  })
  it('믿지 않는 입력: ok:true여도 줄 하나가 틀리면 안 맞음 · 모양이 틀린 줄은 버림', () => {
    const r = readPart('td', { status: 'done', content, verify: { ok: true, results: [{ part: 'a', ok: false, text: 'x' }, { nope: 1 }] } })
    expect(r.verify).toEqual({ ok: false, lines: ['✗ a — x'] })
  })
  it('대응표: TD를 부른 부분은 TD가 설계대로 안 나왔으면 앱 안이 됐어도 안 됨', () => {
    const row: IntentRow = { part: '저음이 커지면 TouchDesigner 화면이 붉게', nodes: [], labels: [], behaves: 'follows', ok: true, why: '' }
    const s = intentStatus(row, { apps: [{ app: 'TouchDesigner', status: 'unmet', text: '보이는 결과를 재 보니 설계대로 안 나옴' }] })
    expect(s.ok).toBe(false)
    expect(s.text).toMatch(/안 됨 — TD 확인해 보니 설계대로 안 됨/)
  })
})

describe('DESIGN-VERIFY-02 Max 구조 확인', () => {
  it('구조로 확인한 것은 "소리는 못 잼"을 밝힘', () => {
    const r = readPart('max', { status: 'done', content, verify: { ok: true, kind: 'structure', results: [{ part: '베이스 사인파', ok: true, text: '구조로 확인: cwai_udp → cwai_dac 이어짐(소리는 못 잼)' }] } })
    expect(r.verify?.kind).toBe('structure')
  })
})
