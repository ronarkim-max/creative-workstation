import { describe, expect, it } from 'vitest'
import { judge, MANUAL, type Line, type Manual } from './device-verdict.ts'

let t = 0
const call = (channel: string, ok: boolean, extra: Partial<Line> = {}): Line => ({ t: (t += 100), kind: 'call', channel, ok, status: ok ? 'applied' : 'rejected', ms: 50, ...extra })
const allManual = (pass = true): Manual => ({ checks: Object.fromEntries(Object.values(MANUAL).flat().map((m) => [m.key, { pass }])), 'CW-105': { alphaExpected: 'hidden' } })
const grade = (v: ReturnType<typeof judge>, id: string) => v.find((x) => x.id === id)!

function goodLog(): Line[] {
  t = 0
  const l: Line[] = []
  for (let i = 0; i < 30; i++) { l.push(call('cw:mcp-build', true, { target: { build: 'probe-test' } })); l.push(call('cw:mcp-undo', true, { target: { build: 'probe-test' } })) }
  l.push(call('cw:mcp-build', false, { status: 'unknown', target: { build: 'probe-test' } }), call('cw:mcp-build', true, { target: { build: 'probe-test' } }))
  l.push({ t: (t += 31000), kind: 'frame-rate', stream: 'blender', frames: 400, seconds: 30 })
  for (let i = 0; i < 40; i++) l.push(call(i % 2 ? 'cw:td-set' : 'cw:osc', true, { status: 'sent', target: { target: 'touchdesigner' } }))
  l.push(call('cw:blender-pick', true), call('cw:blender-analyze', true))
  l.push(call('cw:max-set', true, { status: 'not-connected' }), call('cw:max-set', true, { status: 'sent' }))
  l.push({ t: (t += 100), kind: 'note', note: { kind: 'picture-probe', orientation: 'ok', colourError: 20, aspectError: 0, alphaStripe: 'hidden' } })
  return l
}
const goodSoak = [{ ev: 'start' }, { ev: 'end', why: 'duration', errors: 0, secondsSending: 601, probes: { asked: 120, answered: 120, timeouts: 0, maxMs: 80 } }]

describe('실기기 시험 판정(DEVICE-KIT-01)', () => {
  it('기록이 하나도 없으면 PASS가 하나도 없음(NO-DATA)', () => {
    const v = judge([], [], allManual())
    expect(v.every((x) => x.grade === 'NO-DATA')).toBe(true)
    expect(v.map((x) => x.id)).toEqual(['PD-13', 'PK-02', 'PK-03', 'PK-04', 'PK-06', 'PK-18', 'CW-103', 'CW-105', 'CW-106'])
  })
  it('좋은 기록 + 사람 확인 전부 통과 → 전부 PASS', () => {
    const v = judge(goodLog(), goodSoak, allManual())
    expect(v.filter((x) => x.grade !== 'PASS').map((x) => `${x.id} ${x.grade} ${x.why.join('|')}`)).toEqual([])
  })
  it('사람 확인이 빠지면 NEEDS-MANUAL, 하나라도 실패면 FAIL', () => {
    const v = judge(goodLog(), goodSoak, {})
    expect(grade(v, 'PK-02').grade).toBe('NEEDS-MANUAL'); expect(grade(v, 'PK-02').manual).toHaveLength(2)
    expect(grade(v, 'CW-105').grade).toBe('NEEDS-MANUAL') // 투명 띠 기대값 없음
    expect(grade(v, 'PD-13').grade).toBe('PASS')
    expect(grade(judge(goodLog(), goodSoak, allManual(false)), 'PK-06').grade).toBe('FAIL')
  })
  it('PK-02: 29회만 · 마지막 짓기 뒤 그림이 없으면 FAIL', () => {
    const l = goodLog(); const i = l.findIndex((x) => x.channel === 'cw:mcp-undo'); l[i] = { ...l[i]!, ok: false }
    expect(grade(judge(l, goodSoak, allManual()), 'PK-02').grade).toBe('FAIL')
    expect(grade(judge(goodLog().filter((x) => x.kind !== 'frame-rate'), goodSoak, allManual()), 'PK-02').grade).toBe('FAIL')
  })
  it('PK-03: 답 없음 1번 · 10분 못 채움 · 끝 줄 없음 → FAIL', () => {
    const bad = (end: object) => grade(judge([], [{ ev: 'start' }, { ev: 'end', ...end }], allManual()), 'PK-03').grade
    expect(bad({ errors: 0, secondsSending: 601, probes: { asked: 10, answered: 9, timeouts: 1 } })).toBe('FAIL')
    expect(bad({ errors: 0, secondsSending: 300, probes: { asked: 10, answered: 10, timeouts: 0 } })).toBe('FAIL')
    expect(grade(judge([], [{ ev: 'start' }, { ev: 'probe' }], allManual()), 'PK-03').grade).toBe('FAIL')
  })
  it('PK-18·CW-106: 끊김 시험을 안 했으면 NO-DATA, 끊긴 뒤 복구 안 되면 FAIL', () => {
    const noFail = goodLog().filter((x) => !(x.channel === 'cw:mcp-build' && !x.ok))
    expect(grade(judge(noFail, goodSoak, allManual()), 'PK-18').grade).toBe('NO-DATA')
    const noRecover = goodLog(); noRecover.splice(noRecover.findIndex((x) => x.channel === 'cw:mcp-build' && !x.ok) + 1, 1)
    expect(grade(judge(noRecover, goodSoak, allManual()), 'PK-18').grade).toBe('FAIL')
    const maxStuck = goodLog().filter((x) => !(x.channel === 'cw:max-set' && x.status === 'sent'))
    expect(grade(judge(maxStuck, goodSoak, allManual()), 'CW-106').grade).toBe('FAIL')
  })
  it('CW-103: 되먹임 폭주(초당 수백 회)면 FAIL · CW-105: 뒤집힌 그림·기대와 다른 투명 띠면 FAIL', () => {
    const storm: Line[] = Array.from({ length: 200 }, (_, i) => ({ t: i * 2, kind: 'call', channel: 'cw:td-set', ok: true, status: 'sent' })) // 2 ms마다 = 초당 500회
    expect(grade(judge(storm, [], allManual()), 'CW-103').grade).toBe('FAIL')
    const probe = (note: object) => grade(judge([{ t: 1, kind: 'note', note: { kind: 'picture-probe', colourError: 10, aspectError: 0, alphaStripe: 'hidden', orientation: 'ok', ...note } }], [], allManual()), 'CW-105').grade
    expect(probe({})).toBe('PASS'); expect(probe({ orientation: 'flipped-v' })).toBe('FAIL'); expect(probe({ alphaStripe: 'shown' })).toBe('FAIL'); expect(probe({ failed: '보내기 not-connected' })).toBe('FAIL')
  })
})

describe('기록 폴더 읽기', () => {
  it('Windows PowerShell이 붙인 BOM·깨진 줄이 있어도 읽음 · CLI가 FAIL이면 1로 끝남', async () => {
    const { mkdtempSync, writeFileSync } = await import('node:fs'), { join } = await import('node:path'), { tmpdir } = await import('node:os')
    const { readOut } = await import('./device-verdict.ts')
    const dir = mkdtempSync(join(tmpdir(), 'dv-'))
    writeFileSync(join(dir, 'manual.json'), '﻿{"checks":{"pk06.hidden":{"pass":false}}}')
    writeFileSync(join(dir, 'device-log-x.jsonl'), '﻿{"t":1,"kind":"call","channel":"cw:blender-pick","ok":true}\n{broken\n')
    writeFileSync(join(dir, 'live-soak-x.jsonl'), '{"ev":"start"}\n')
    const r = readOut(dir)
    expect(r.lines).toHaveLength(1); expect(r.soak).toHaveLength(1); expect(r.manual.checks?.['pk06.hidden']?.pass).toBe(false)
    expect(grade(judge(r.lines, r.soak, r.manual), 'PK-06').grade).toBe('FAIL')
  })
})
