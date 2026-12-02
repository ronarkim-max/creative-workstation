/**
 * D4(FC-7 · 명세 spec/D1-D9_APPROVED_20261202.html D4 · MESH_CHAIN_ROWS_FEATURE_MEMO) 사건 추적 표시 — 등급 unit(ChainTracker 그대로 · 프로그램 반응은 시험이 흉내).
 * D4-T01 같은 사건이 같은 앱을 3번 넘게 지나도 전부 · T02 뒤 방문의 오류도 요약에 · T06 보관·단계 상한으로 지운 수가 정확 · T08 짝짓기 추정 ≠ 확정 · T09 화면 계산은 오디오 길 밖·상한 안(UI가 소리를 막지 않음 — 처리기는 이 장부를 모름).
 */
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ChainTracker, EVENT_KEEP, STEP_MAX, chainRows, chainSummary, chainVisits, correlationOf } from '../src/loop/mesh-chain.ts'

/** 받기 r에서 시작한 사건 하나가 TD → Max → Blender를 n바퀴 도는 꼴(같은 받기의 원인을 이어받음 — 고리 사건) */
function loop(n: number, blockLast = false) {
  const t = new ChainTracker(); t.setHops([], 'g')
  t.observe('r', 0, 0); t.observe('r', 1, 10)
  let at = 20
  for (let k = 0; k < n; k++) for (const p of ['td', 'max', 'blender']) {
    const s = t.send(`w-${p}`, p, k + 0.1, at += 10, ['r'])
    if (blockLast && k === n - 1 && p === 'max') t.result(s, 'not-connected', at + 1)
    else t.result(s, 'applied', at + 1)
  }
  return { t, e: t.events().at(-1)! }
}

describe('D4 사건 추적 표시', () => {
  it('T01: 같은 사건이 같은 앱을 3번 지남 → 전체 보기에 9단계 전부(앱마다 1·2·3번째) · 기본 줄은 보내기마다 최신 단계 + 지난 횟수', () => {
    const { t, e } = loop(3)
    const v = chainVisits(e)
    expect(v.map((x) => `${x.step.program}#${x.visit}`)).toEqual(['td#1', 'max#1', 'blender#1', 'td#2', 'max#2', 'blender#2', 'td#3', 'max#3', 'blender#3'])
    const rows = chainRows(t, e, [])
    expect(rows.map((r) => `${r.hop.write}:${r.visits}:${r.step!.value}`)).toEqual(['w-td:3:2.1', 'w-max:3:2.1', 'w-blender:3:2.1']) // 전에는 첫 단계(0.1)만
  })
  it('T02: 마지막 바퀴 Max가 막힘 → 요약에 Max 막힘 1(뒤 방문의 오류) · 기본 줄도 Max = 막힘', () => {
    const { t, e } = loop(3, true)
    expect(chainSummary(e).map((x) => `${x.program}:${x.steps}:${x.errors.map((y) => `${y.state}${y.n}`).join(',')}`)).toEqual(['td:3:', 'max:3:blocked1', 'blender:3:'])
    expect(chainRows(t, e, []).find((r) => r.hop.write === 'w-max')!.state).toBe('blocked')
  })
  it('T06: 사건 보관 상한(200)을 넘으면 지운 수가 정확 · 한 사건 단계 상한(1000)을 넘으면 끝난 단계부터 지우고 그 수를 셈(기다리는 단계는 남김)', () => {
    const t = new ChainTracker(); t.setHops([], 'g')
    for (let i = 0; i < EVENT_KEEP + 7; i++) { t.observe(`r${i}`, 0, i); t.observe(`r${i}`, 1, i + 0.5) }
    expect(t.events().length).toBe(EVENT_KEEP); expect(t.dropped).toBe(7)
    const u = new ChainTracker(); u.setHops([], 'g'); u.observe('r', 0, 0); u.observe('r', 1, 1)
    const pending = u.send('w', 'td', -1, 2, ['r']) // 기다리는 단계(답 없음)
    for (let i = 0; i < STEP_MAX + 4; i++) u.result(u.send('w', 'td', i, 3 + i, ['r']), 'not-connected', 3 + i)
    const e = u.events().at(-1)!
    expect(e.steps.length).toBe(STEP_MAX); expect(e.cut).toBe(5); expect(e.steps).toContain(pending)
  })
  it('T08: 다음 입력 변화로 짝지은 단계 = 추정(inferred) · 다리 적용 답 = 적용 확인(confirmed) · 보냄만 = 모름 — 추정을 확정으로 올리지 않음', () => {
    const t = new ChainTracker()
    t.setHops([{ write: 'w', program: 'td', feeds: ['r'], reads: [{ read: 'r2', via: 'structure', why: '' }] }], 'g')
    t.observe('r', 0, 0); t.observe('r2', 0, 0); t.observe('r', 1, 10)
    const a = t.send('w', 'td', 1, 20, ['r']); expect(correlationOf(a)).toBe('unknown')
    t.result(a, 'applied', 30); expect(correlationOf(a)).toBe('confirmed')
    t.observe('r2', 5, 40); expect(a.state).toBe('seen'); expect(correlationOf(a)).toBe('inferred') // 관찰로 짝지으면 '추정'(적용 확인보다 강한 인과 주장이 아님)
    expect(chainVisits(t.events().at(-1)!)[0]!.correlation).toBe('inferred')
  })
  it('T09: 사건 장부·줄 계산은 화면 스레드 — 소리 처리기(worklets)는 그 파일을 불러오지 않음 · 큰 장부(200사건 × 50단계) 전부 다시 계산해도 100 ms 안', () => {
    const dir = resolve('src/worklets')
    for (const f of readdirSync(dir).filter((x: string) => x.endsWith('.ts'))) expect(readFileSync(resolve(dir, f), 'utf8')).not.toMatch(/mesh-chain|latency-events/)
    const t = new ChainTracker(); t.setHops([], 'g')
    for (let i = 0; i < 200; i++) { t.observe(`r${i}`, 0, i); t.observe(`r${i}`, 1, i + 0.5); for (let k = 0; k < 50; k++) t.send(`w${k % 3}`, ['td', 'max', 'blender'][k % 3]!, k, i + 1 + k / 100, [`r${i}`]) }
    const t0 = performance.now(); for (const e of t.events()) { chainRows(t, e, []); chainSummary(e); chainVisits(e) } const ms = performance.now() - t0
    expect(ms).toBeLessThan(100) // 화면은 고른 사건 하나만 계산(이것은 200개 전부 — 실측 VM 약 12 ms)
    console.log('D4_T09_MS_ALL', ms.toFixed(2))
  })
})
