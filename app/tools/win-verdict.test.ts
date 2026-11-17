import { describe, expect, it } from 'vitest'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { judgeWin, readWinOut, LIMITS, MANUAL, type Kit, type Note, type Manual } from './win-verdict.ts'

// WIN-KIT-01: 판정기 — 기록이 없으면 NO-DATA(PASS 아님) · 사람 칸이 비면 NEEDS-MANUAL · 기준을 넘으면 FAIL
const allManual = (pass = true): Manual => ({ checks: { ...Object.fromEntries(Object.values(MANUAL).flat().map((m) => [m.key, { pass }])), 'pk19.dualMonitor': { pass } } })
const g = (v: ReturnType<typeof judgeWin>, id: string) => v.find((x) => x.id === id)!
const T0 = Date.parse('2026-11-17T10:00:00Z')

function good(): { notes: Note[]; kit: Kit[] } {
  const screen = (view: string, w: number, h: number): Note => ({ kind: 'screen-probe', view, dpr: 1.5, innerW: w, innerH: h, problems: 0, sample: [], canvasScale: 1 })
  return {
    notes: [
      { kind: 'library-read', test: true, hasError: true, ok: false, missing: null, ms: 3, t: T0 - 5000 },
      { kind: 'recovery-probe', prompt: true, ok: true, dirty: true, nodes: 5, t: T0 + 3000 },
      { kind: 'second-instance', t: T0 + 14000 },
      { kind: 'quota-probe', full: true, filledMB: 9.9, warning: '자동 저장을 하지 못했어요(QuotaExceededError) · 파일로 저장해 두세요', originalIntact: true, originalPresent: true },
      { kind: 'library-read', test: true, hasError: false, ok: true, missing: 1, ms: 2 },
      { kind: 'bulk-search', status: 'measured', writeMs: 420, readMs: 180, bytes: 4_000_000, items: 200, dropped: 0, broken: false, parseMs: 90, searchP50: 0.3, searchMax: 2 },
      { kind: 'picture-port', port: 7421, ok: false, inUse: true, error: 'listen EADDRINUSE' },
      { kind: 'picture-state', state: 'refused:bad-token' },
      { kind: 'frame-probe', view: 'result', frames: 600, budgetMs: 16.67, p95: 18, dropRatio: 0.01, gpu: 'ANGLE (NVIDIA GeForce GTX 1660 SUPER)', heapBeforeMB: 80, heapAfterMB: 84 },
      screen('result', 1600, 900), screen('structure', 1600, 900), screen('side', 1600, 900), screen('result', 2560, 1080),
    ],
    kit: [
      { kind: 'library-broken', sha256: 'AA' }, { kind: 'library-broken-after', present: true, sha256: 'AA' },
      { kind: 'crash', killedAt: new Date(T0).toISOString(), killed: 4, leftAfterKill: 0, mainProcessesAfterDuplicate: 1, windowsAfterDuplicate: 1 },
      { kind: 'library-partial', sha256: 'BB' }, { kind: 'library-partial-after', present: true, sha256: 'BB' },
      { kind: 'port-hold', port: 7421, held: true }, { kind: 'port-impostor', port: 7421, connected: true, closedByApp: true, closedAfterMs: 3010 },
      { kind: 'display', count: 2, scale: 1.5 },
    ],
  }
}

describe('WIN-KIT-01 win-verdict', () => {
  it('기록이 없으면 모두 NO-DATA — PASS라 하지 않음', () => {
    const v = judgeWin({ notes: [], kit: [], manual: allManual() })
    expect(v.map((x) => x.id)).toEqual(['CW-107', 'CW-203', 'CW-204', 'CW-207', 'CW-405', 'PK-05', 'CW-906', 'PK-19'])
    for (const x of v) expect(x.grade).toBe('NO-DATA')
  })
  it('기록이 다 있고 사람 확인도 통과면 PASS · 사람 칸이 비면 NEEDS-MANUAL', () => {
    const { notes, kit } = good()
    for (const x of judgeWin({ notes, kit, manual: allManual() })) expect(x.grade, `${x.id}: ${x.why.join(' / ')}`).toBe('PASS')
    const half = judgeWin({ notes, kit, manual: {} })
    expect(g(half, 'CW-203').grade).toBe('NEEDS-MANUAL'); expect(g(half, 'CW-203').manual.length).toBe(2)
    expect(g(half, 'CW-204').grade).toBe('PASS') // 사람 칸 없는 항목
  })
  it('CW-107: 망가진 라이브러리를 앱이 지우거나 덮으면 FAIL', () => {
    const { notes, kit } = good()
    const k = kit.map((x) => (x.kind === 'library-broken-after' ? { ...x, sha256: 'CHANGED' } : x))
    expect(g(judgeWin({ notes, kit: k, manual: allManual() }), 'CW-107').grade).toBe('FAIL')
    const gone = kit.map((x) => (x.kind === 'library-broken-after' ? { ...x, present: false, sha256: null } : x))
    expect(g(judgeWin({ notes, kit: gone, manual: allManual() }), 'CW-107').why.join()).toContain('없어짐')
  })
  it('CW-203: 복구 물음이 강제 종료 뒤 안 나오거나 창이 둘이면 FAIL · 세 시험 중 일부만이면 NO-DATA', () => {
    const { notes, kit } = good()
    const noPrompt = notes.map((n) => (n.kind === 'recovery-probe' ? { ...n, prompt: false } : n))
    expect(g(judgeWin({ notes: noPrompt, kit, manual: allManual() }), 'CW-203').grade).toBe('FAIL')
    const two = kit.map((x) => (x.kind === 'crash' ? { ...x, windowsAfterDuplicate: 2 } : x))
    expect(g(judgeWin({ notes, kit: two, manual: allManual() }), 'CW-203').grade).toBe('FAIL')
    const onlyCrash = kit.filter((x) => !String(x.kind).startsWith('library-partial'))
    expect(g(judgeWin({ notes: notes.filter((n) => n.kind !== 'quota-probe'), kit: onlyCrash, manual: allManual() }), 'CW-203').grade).toBe('NO-DATA')
    // 강제 종료 **전** 기록은 근거로 쓰지 않음
    const early = notes.map((n) => (n.kind === 'recovery-probe' ? { ...n, t: T0 - 1 } : n))
    expect(g(judgeWin({ notes: early, kit, manual: allManual() }), 'CW-203').grade).toBe('FAIL')
    const noWarn = notes.map((n) => (n.kind === 'quota-probe' ? { ...n, warning: null } : n))
    expect(g(judgeWin({ notes: noWarn, kit, manual: allManual() }), 'CW-203').grade).toBe('FAIL')
  })
  it('CW-204: 기준을 넘거나 못 읽은 항목이 있으면 FAIL', () => {
    const { notes, kit } = good()
    const slow = notes.map((n) => (n.kind === 'bulk-search' ? { ...n, searchMax: LIMITS.searchMsMax + 1 } : n))
    expect(g(judgeWin({ notes: slow, kit, manual: allManual() }), 'CW-204').grade).toBe('FAIL')
    const drop = notes.map((n) => (n.kind === 'bulk-search' ? { ...n, dropped: 1 } : n))
    expect(g(judgeWin({ notes: drop, kit, manual: allManual() }), 'CW-204').grade).toBe('FAIL')
    const off = notes.map((n) => (n.kind === 'bulk-search' ? { kind: 'bulk-search', status: 'off' } : n))
    expect(g(judgeWin({ notes: off, kit, manual: allManual() }), 'CW-204').grade).toBe('NO-DATA')
  })
  it('CW-207: 포트를 잡혔는데 기록이 없거나 가짜 연결을 안 끊으면 FAIL', () => {
    const { notes, kit } = good()
    expect(g(judgeWin({ notes: notes.filter((n) => n.kind !== 'picture-port'), kit, manual: allManual() }), 'CW-207').grade).toBe('FAIL')
    const open = kit.map((x) => (x.kind === 'port-impostor' ? { ...x, closedByApp: false } : x))
    expect(g(judgeWin({ notes, kit: open, manual: allManual() }), 'CW-207').grade).toBe('FAIL')
    expect(g(judgeWin({ notes: notes.filter((n) => n.kind !== 'picture-state'), kit, manual: allManual() }), 'CW-207').grade).toBe('FAIL')
  })
  it('CW-405: 끊김이 많거나 소프트웨어 그리기면 PASS 아님', () => {
    const { notes, kit } = good()
    const drops = notes.map((n) => (n.kind === 'frame-probe' ? { ...n, dropRatio: 0.2 } : n))
    expect(g(judgeWin({ notes: drops, kit, manual: allManual() }), 'CW-405').grade).toBe('FAIL')
    const sw = notes.map((n) => (n.kind === 'frame-probe' ? { ...n, gpu: 'Google SwiftShader' } : n))
    expect(g(judgeWin({ notes: sw, kit, manual: allManual() }), 'CW-405').grade).toBe('NO-DATA')
  })
  it('CW-405 30장/초(실측 2026-11-17: 296장 · 끊김 1%): 화면이 30Hz면 사람 판정으로 넘김(PASS 아님) · 화면이 60Hz거나 주사율 기록이 없으면 FAIL 그대로', () => {
    const { notes, kit } = good()
    const pc = notes.map((n) => (n.kind === 'frame-probe' ? { ...n, frames: 296, seconds: 10.03, budgetMs: 33.33, p50: 33.3, p95: 33.6, drops: 3, dropRatio: 0.01 } : n))
    const withHz = (hz: number[] | null) => kit.map((x) => (x.kind === 'display' ? (hz ? { ...x, refresh: hz } : (({ refresh: _r, ...rest }) => rest)(x as Record<string, unknown>)) : x)) as typeof kit
    const noRec = g(judgeWin({ notes: pc, kit: withHz(null), manual: allManual() }), 'CW-405')
    expect(noRec.grade).toBe('FAIL'); expect(noRec.why.join()).toContain('놓친 장 5'); expect(noRec.why.join()).toContain('기록이 없어')
    const sixty = g(judgeWin({ notes: pc, kit: withHz([60, 60]), manual: allManual() }), 'CW-405')
    expect(sixty.grade).toBe('FAIL'); expect(sixty.why.join()).toContain('화면 탓이 아님')
    const thirty = g(judgeWin({ notes: pc, kit: withHz([30]), manual: allManual() }), 'CW-405')
    expect(thirty.grade).toBe('NEEDS-MANUAL'); expect(thirty.manual.join()).toContain('cw405.rateJudged')
    const judged = (pass: boolean) => g(judgeWin({ notes: pc, kit: withHz([30]), manual: { checks: { ...allManual().checks, 'cw405.rateJudged': { pass } } } }), 'CW-405').grade
    expect(judged(true)).toBe('PASS'); expect(judged(false)).toBe('FAIL')
    // 30Hz 화면이라도 끊김이 기준을 넘으면 FAIL(다른 기준은 그대로)
    const bad = pc.map((n) => (n.kind === 'frame-probe' ? { ...n, dropRatio: 0.2 } : n))
    expect(g(judgeWin({ notes: bad, kit: withHz([30]), manual: allManual() }), 'CW-405').grade).toBe('FAIL')
    // 기준(≥ 300장)을 채운 기록은 주사율과 상관없이 예전 그대로
    expect(g(judgeWin({ notes, kit: withHz(null), manual: allManual() }), 'CW-405').grade).toBe('PASS')
  })
  it('PK-05·CW-906·PK-19: 닿을 수 없는 조작·배율 어긋남은 FAIL · 화면이 하나면 듀얼은 남음', () => {
    const { notes, kit } = good()
    const clip = notes.map((n) => (n.kind === 'screen-probe' && n.view === 'structure' ? { ...n, problems: 2, sample: ['닿을 수 없음: button "x"'] } : n))
    const v = judgeWin({ notes: clip, kit, manual: allManual() })
    expect(g(v, 'CW-906').grade).toBe('FAIL'); expect(g(v, 'PK-19').grade).toBe('FAIL')
    const blur = notes.map((n) => (n.kind === 'screen-probe' && n.view === 'result' ? { ...n, canvasScale: 0.66 } : n))
    expect(g(judgeWin({ notes: blur, kit, manual: allManual() }), 'PK-05').grade).toBe('FAIL')
    const one = kit.map((x) => (x.kind === 'display' ? { ...x, count: 1 } : x))
    const p = g(judgeWin({ notes, kit: one, manual: allManual() }), 'PK-19')
    expect(p.grade).toBe('NEEDS-MANUAL'); expect(p.why.join()).toContain('화면이 하나')
    const dpr1 = notes.map((n) => (n.kind === 'screen-probe' ? { ...n, dpr: 1 } : n))
    expect(g(judgeWin({ notes: dpr1, kit, manual: allManual() }), 'PK-05').grade).toBe('NO-DATA')
  })
  it('readWinOut: 시험 기록 jsonl의 note와 키트 json(BOM 포함)을 읽음', () => {
    const d = mkdtempSync(join(tmpdir(), 'winkit-'))
    writeFileSync(join(d, 'device-log-a.jsonl'), [JSON.stringify({ t: 5, kind: 'note', note: { kind: 'quota-probe', full: true } }), JSON.stringify({ t: 6, kind: 'call', channel: 'cw:x' }), 'broken line'].join('\n'))
    writeFileSync(join(d, 'crash-1.json'), '﻿' + JSON.stringify({ kind: 'crash', killed: 1 }))
    writeFileSync(join(d, 'library-broken-after.json'), JSON.stringify({ kind: 'library-broken-after', present: true }))
    writeFileSync(join(d, 'manual.json'), '﻿' + JSON.stringify({ checks: { 'cw107.openCorrupt': { pass: true } } }))
    const o = readWinOut(d)
    expect(o.notes).toEqual([{ kind: 'quota-probe', full: true, t: 5 }])
    expect(o.kit.map((k) => k.kind).sort()).toEqual(['crash', 'library-broken-after'])
    expect(o.manual.checks?.['cw107.openCorrupt']?.pass).toBe(true)
  })
})
