/**
 * SEMPORT-01(AI-EXT-01 첫 묶음) — Max 제어 흐름 원리(한 사건을 여러 곳에 차례로 나눔)를 Pd로 옮길 때 **사건 순서**가 지켜지는가.
 * 등급: 실제 엔진(VM 진짜 Pd 0.56.5 pd-serve) + 단위(Max 규칙 신탁). **Max 실행 대조가 아님** — 신탁은 Max 문서 규칙
 * (Cycling '74 Max 8 Tutorial 5: 한 출구 → 여러 입구는 받는 입구 자리로 오른쪽 → 왼쪽, 같으면 아래 → 위)으로 .maxpat를 읽는 작은 모형.
 * 실제 Max에서 같은 fixture를 돌리는 것은 PC 몫(docs/working/AI_EXT_20261125.md 묶음 기록 'PC 확인 목록').
 * 수용 기준(구현 전 고정): 같은 문서 5절 AC1~AC6.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { PD_SERVE } from './pd-dsptest/engine.ts'

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, '../..')
const FIX = resolve(ROOT, 'integrations/pd-port/fixtures/event-order.maxpat')
const CONV = resolve(ROOT, 'integrations/pd-port/maxpat2pd.py')
const require = createRequire(import.meta.url)
// oxlint-disable-next-line no-explicit-any
type Any = any
const { PdServe } = require(resolve(ROOT, 'desktop/patch-control-pd.cjs')) as { PdServe: new () => Any }

// ── Max 규칙 신탁(변환기 코드와 따로 쓴 모형 — receive·print·+·trigger만, 신호는 무시) ──
interface MBox { id: string; text: string; numinlets?: number; patching_rect: number[] }
function maxOracle(maxpat: Any) {
  const boxes = new Map<string, MBox>(maxpat.patcher.boxes.map((w: Any) => [w.box.id, w.box]))
  const lines: [string, number, string, number][] = maxpat.patcher.lines.map((w: Any) => [...w.patchline.source, ...w.patchline.destination])
  const inletAt = (b: MBox, i: number) => { const [x, y, w] = b.patching_rect; const n = b.numinlets ?? 1; return [x! + (n > 1 ? (i * (w! - 7)) / (n - 1) : 0), y!] }
  const store = new Map<string, number>(), log: string[] = []
  const send = (src: string, outlet: number, v: number) => {
    const cords = lines.filter((l) => l[0] === src && l[1] === outlet)
      .sort((a, b) => { const pa = inletAt(boxes.get(a[2])!, a[3]), pb = inletAt(boxes.get(b[2])!, b[3]); return pb[0]! - pa[0]! || pb[1]! - pa[1]! })
    for (const [, , d, di] of cords) recv(d, di, v)
  }
  const recv = (id: string, inlet: number, v: number) => {
    const [name, ...args] = boxes.get(id)!.text.split(' ')
    if (name === 'print') log.push(`${args[0] ?? 'print'}: ${v}`)
    else if (name === '+') { if (inlet === 1) store.set(id, v); else send(id, 0, Math.trunc(v + (store.get(id) ?? Number(args[0] ?? 0)))) } // Max [+ ] 인자 없음 = 정수
    else if (name === 'gate') { if (inlet === 0) store.set(id, v); else if (store.get(id)) send(id, 0, v) } // gate 1: 왼쪽 = 열기(0 닫힘), 오른쪽 = 값
    else if (name === 't' || name === 'trigger') for (let o = args.length - 1; o >= 0; o--) send(id, o, v)
    else if (!name!.endsWith('~')) throw new Error(`신탁이 모르는 상자 ${name}`)
  }
  return (receiver: string, v: number) => {
    log.length = 0
    for (const b of boxes.values()) { const [n, a] = b.text?.split(' ') ?? []; if ((n === 'r' || n === 'receive') && a === receiver) send(b.id, 0, v) }
    return [...log]
  }
}

const tmp = mkdtempSync(join(tmpdir(), 'semport-'))
function convert(order: 'max' | 'none') {
  const out = join(tmp, `eo-${order}.pd`), rep = join(tmp, `eo-${order}.json`)
  execFileSync('python3', ['-I', CONV, FIX, '-o', out, '--report', rep, '--order', order, '--force'], { stdio: 'pipe' })
  return { text: readFileSync(out, 'utf8'), report: JSON.parse(readFileSync(rep, 'utf8')) }
}
const INPUTS: [string, number][] = [['go', 1], ['go', 2], ['go', 3], ['go2', 1], ['go2', 2], ['go2', 3], ['go3', 1], ['go3', 2], ['go3', 3]]
async function trace(pd: Any, text: string) {
  const empty = await pd.save(); await pd.load('pd-canvas', empty); await pd.log()
  await pd.load('pd-canvas', text); const loadLog: string = await pd.log()
  const rows: string[][] = []
  for (const [r, v] of INPUTS) { await pd.fudi(`__send ${r} ${v};`); await pd.render(64); rows.push((await pd.log() as string).split('\n').filter(Boolean)) }
  return { rows, loadLog }
}
const sha = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex')

const haveEngine = existsSync(PD_SERVE)
describe.skipIf(!haveEngine)('SEMPORT-01 Max 사건 순서 → Pd(진짜 Pd 엔진)', () => {
  let pd: Any
  const oracle = maxOracle(JSON.parse(readFileSync(FIX, 'utf8')))
  const want = INPUTS.map(([r, v]) => oracle(r, v))
  const before = sha(FIX)
  beforeAll(() => { pd = new PdServe() })
  afterAll(async () => { await pd?.close() })

  it('신탁 자체: (a) 오른쪽 → 왼쪽 · (b) 아래 → 위 · (c) 오른쪽 입구 먼저라 합 = 2v', () => {
    expect(want[0]).toEqual(['B: 1', 'C: 1', 'A: 1'])
    expect(want[3]).toEqual(['LOW: 1', 'HIGH: 1'])
    expect(want.slice(6)).toEqual([['SUM: 2'], ['SUM: 4'], ['SUM: 6']])
  })

  it('AC1·AC2 변환 결과(Max 차례 trigger)가 열리고 사건 열이 신탁과 같음 · 신호 갈래는 그대로', async () => {
    const { text, report } = convert('max')
    const { rows, loadLog } = await trace(pd, text)
    expect(loadLog).not.toMatch(/error|couldn't create/i)
    const g = await pd.graph('pd-canvas')
    expect(g.objects.filter((b: Any) => b.kind !== 'text' && b.ok === 0)).toEqual([])
    expect(g.connections.length).toBe((text.match(/^#X connect /gm) ?? []).length)
    expect(rows).toEqual(want)
    // (d) 신호: osc~ 출구 갈래에 trigger 없음 — 두 [*~]로 바로
    expect(report.event_order.map((e: Any) => e.at)).toEqual(['/obj-1', '/obj-5', '/obj-8'])
    expect(text).toMatch(/^#X connect 10 0 11 0;$/m); expect(text).toMatch(/^#X connect 10 0 12 0;$/m)
  })

  it('AC2 기준선(--order none = 이름 치환·선 차례)은 (a)(b)(c)에서 틀림 — 시험이 결함을 잡음', async () => {
    const { rows } = await trace(pd, convert('none').text)
    expect(rows[0]).toEqual(['A: 1', 'B: 1', 'C: 1']) // Pd = 선 만든 차례
    expect(rows[0]).not.toEqual(want[0])
    expect(rows[3]).not.toEqual(want[3])
    expect(rows.slice(6)).toEqual([['SUM: 1'], ['SUM: 3'], ['SUM: 5']]) // 왼쪽(뜨거운) 입구가 먼저 → 옛 값으로 계산
  })

  it('AC3 분류: 모든 상자·갈래가 네 분류 중 하나 · 전체 = 가장 약한 것 · 기준선 갈래는 조건부', () => {
    const LV = ['exact', 'conditional', 'approximate', 'unsupported']
    const m = convert('max').report.semantic, n = convert('none').report.semantic
    for (const it of [...m.items, ...n.items]) { expect(LV).toContain(it.level); expect(it.why).toBeTruthy(); expect(it.basis).toBeTruthy() }
    const objs = m.items.filter((i: Any) => i.aspect === 'object')
    expect(objs.length).toBe(14) // 실행 상자 14개 빠짐없이(주석 상자는 실행 뜻이 없어 항목 없음)
    expect(m.items.filter((i: Any) => i.aspect === 'event-order').map((i: Any) => i.level)).toEqual(['exact', 'exact', 'exact'])
    expect(n.items.filter((i: Any) => i.aspect === 'event-order').map((i: Any) => i.level)).toEqual(['conditional', 'conditional', 'conditional'])
    expect(m.overall).toBe(LV[Math.max(...m.items.map((i: Any) => LV.indexOf(i.level)))])
    expect(m.overall).not.toBe('exact') // [+ ]는 near(Max 정수 연산) · 시간 항목 조건부
    expect(m.items.find((i: Any) => i.max === '+')!.level).toBe('conditional')
  })

  it('AC4 사람이 Pd 글에서 trigger 두 선을 맞바꾸면 진짜 Pd 차례가 그대로 바뀜 · SAVE → LOAD 같은 열', async () => {
    const { text } = convert('max')
    // (a)의 trigger(상자 15): 출구 2 → B(2) · 출구 0 → A(1) 를 맞바꿈 → A, C, B
    const edited = text.replace('#X connect 15 2 2 0;', '#X connect 15 2 1 0;').replace('#X connect 15 0 1 0;', '#X connect 15 0 2 0;')
    expect(edited).not.toBe(text)
    const r = await trace(pd, edited)
    expect(r.rows[0]).toEqual(['A: 1', 'C: 1', 'B: 1'])
    const saved: string = await pd.save()
    const again = await trace(pd, saved)
    expect(again.rows).toEqual(r.rows)
  })

  it('SEMPORT-02 gate 1 → spigot(입구 맞바꿈): 진짜 Pd 사건 열 = 신탁 · 옛 변환기는 못 옮김(자리 상자)', async () => {
    const mp = { patcher: { boxes: [
      { box: { id: 'obj-1', maxclass: 'newobj', text: 'r ctl', numinlets: 0, numoutlets: 1, outlettype: [''], patching_rect: [20, 20, 40, 22] } },
      { box: { id: 'obj-2', maxclass: 'newobj', text: 'r val', numinlets: 0, numoutlets: 1, outlettype: [''], patching_rect: [120, 20, 40, 22] } },
      { box: { id: 'obj-3', maxclass: 'newobj', text: 'gate 1', numinlets: 2, numoutlets: 1, outlettype: [''], patching_rect: [20, 80, 120, 22] } },
      { box: { id: 'obj-4', maxclass: 'newobj', text: 'print OUT', numinlets: 1, numoutlets: 0, outlettype: [], patching_rect: [20, 140, 60, 22] } }],
    lines: [{ patchline: { source: ['obj-1', 0], destination: ['obj-3', 0] } }, { patchline: { source: ['obj-2', 0], destination: ['obj-3', 1] } }, { patchline: { source: ['obj-3', 0], destination: ['obj-4', 0] } }] } }
    const f = join(tmp, 'gate.maxpat'), o = join(tmp, 'gate.pd'); writeFileSync(f, JSON.stringify(mp))
    execFileSync('python3', ['-I', CONV, f, '-o', o, '--force'], { stdio: 'pipe' })
    const steps: [string, number][] = [['val', 5], ['ctl', 1], ['val', 6], ['val', 7], ['ctl', 0], ['val', 8]]
    const orc = maxOracle(mp), want = steps.map(([r, v]) => orc(r, v))
    const empty = await pd.save(); await pd.load('pd-canvas', empty); await pd.log(); await pd.load('pd-canvas', readFileSync(o, 'utf8')); await pd.log()
    const got: string[][] = []
    for (const [r, v] of steps) { await pd.fudi(`__send ${r} ${v};`); got.push((await pd.log() as string).split('\n').filter(Boolean)) }
    expect(want).toEqual([[], [], ['OUT: 6'], ['OUT: 7'], [], []])
    expect(got).toEqual(want)
  })

  it('AC5 원본 .maxpat 그대로(SHA-256)', () => { convert('max'); convert('none'); expect(sha(FIX)).toBe(before) })
})
