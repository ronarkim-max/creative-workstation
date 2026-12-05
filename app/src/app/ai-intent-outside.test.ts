// 11-19 PC: 바깥 앱을 부른 요청 부분은 그 앱이 정말 지어졌을 때만 '확인됨' — 앱 안 대신은 따로
import { describe, expect, it } from 'vitest'
import { intentStatus } from './ai-intent-outside.ts'
import type { IntentRow } from '../loop/ai-intent.ts'

const row = (part: string, ok = true): IntentRow => ({ part, nodes: ['n'], labels: ['숨'], behaves: 'periodic', ok, why: '' })
const max = (status: 'built' | 'failed' | 'skipped' | 'unknown' | 'partial') => [{ app: 'Max', status, text: '' }]

describe('대응표: 바깥 앱 정직성', () => {
  it('Max 짓기 실패 → 안 됨 — Max 없음 · 앱 안 소리로 대신은 따로', () => {
    expect(intentStatus(row('Max 소리도 같이 변하는'), { apps: max('failed') })).toEqual({ ok: false, text: '안 됨 — Max 없음 · 앱 안 소리로 대신 — 확인됨' })
    expect(intentStatus(row('Max 소리도 같이 변하는', false), { apps: max('skipped') })).toEqual({ ok: false, text: '안 됨 — Max 없음' })
    expect(intentStatus(row('맥스로 소리'), {})).toEqual({ ok: false, text: '안 됨 — Max 없음 · 앱 안 소리로 대신 — 확인됨' })
  })
  it('지었음이면 앱 안 판정 그대로 · 모름은 모름 · 짓기 전은 아직', () => {
    expect(intentStatus(row('Max 소리'), { apps: max('built') })).toEqual({ ok: true, text: '확인됨' })
    expect(intentStatus(row('Max 소리'), { apps: max('unknown') }).text).toBe('모름 — Max 됐는지 모름 · 앱 안 소리로 대신 — 확인됨')
    expect(intentStatus(row('TD 그림과 Max 소리'), { pending: true }).text).toBe('확인됨(앱 안) · Max·TD 짓기 전')
  })
  it('앱 이름이 없으면 그대로 · 낱말 일부(maximum)는 Max가 아님 · Blender는 연 장면도 지은 것', () => {
    expect(intentStatus(row('숨 쉬는 표면'), {})).toEqual({ ok: true, text: '확인됨' })
    expect(intentStatus(row('maximum 밝기'), {})).toEqual({ ok: true, text: '확인됨' })
    expect(intentStatus(row('Blender 가지가 흔들림'), { scene: true })).toEqual({ ok: true, text: '확인됨' })
    expect(intentStatus(row('TouchDesigner 그림'), { apps: [{ app: 'TouchDesigner', status: 'failed', text: '' }] }).text).toBe('안 됨 — TD 없음 · 앱 안 그림으로 대신 — 확인됨')
  })
  it('PC-PART-01: 일부 지음(끝 답 없이 MCP로 고친 것만)은 확인됨도 없음도 아님 — 일부', () => {
    expect(intentStatus(row('Max 소리'), { apps: max('partial') })).toEqual({ ok: false, text: '일부 — Max 끝 답 없이 일부만 지음 · 앱 안 소리로 대신 — 확인됨' })
  })
})
