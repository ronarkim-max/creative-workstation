// @vitest-environment node
// CW-201 (마스터 플랜 P2): 사람이 화면에서 **실제로 하는 방식**(끌기 = gesture, 연속 키 = coalesce)도 CLI와 같은 결과인가.
// 기존 tools/equivalence.test.ts는 "문서 저장소에 거래 하나"까지만 비교했다 — 화면은 끄는 동안 거래를 여러 번 바꾸고 마지막에 하나로 묶는다.
// 여기서는 inspector.tsx(값 끌기)·structure.tsx(노드 끌기)·키보드 미세 조절과 같은 호출 순서로 저장소를 움직여, 끝 문서·기록 수·되돌리기·오류 코드를 CLI와 비교한다.
// 등급: unit/CLI(브라우저 화면 아님 — 화면 흐름 자체는 e2e smoke "정밀 숫자 조절…"·"구조·드래그…"가 확인).
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Op, Transaction } from '../src/model/commands.ts'
import { createDocumentStore } from '../src/model/history.ts'
import { createSeedProject } from '../src/model/seed.ts'
import { parseProject, serializeProject } from '../src/model/session.ts'

const dir = mkdtempSync(join(tmpdir(), 'cw-equiv-ui-'))
const startFile = join(dir, 'seed.json')
writeFileSync(startFile, serializeProject(createSeedProject()))
let seq = 0
const ui = (ops: Op[]): Transaction => ({ id: `ui-${++seq}`, label: 'ui', origin: 'user', ops })
const ser = serializeProject
const param = (base: number): Op => ({ type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'amount', base } })
const move = (x: number, y: number): Op => ({ type: 'node.move', args: { nodeId: 'node-mapper', x, y } })

function cli(ops: Op[]): { ok: true; after: string } | { ok: false; code: string } {
  const id = ++seq, txFile = join(dir, `tx-${id}.json`), out = join(dir, `out-${id}.json`)
  writeFileSync(txFile, JSON.stringify({ label: 'cli', ops }))
  const r = spawnSync(process.execPath, ['tools/cw.ts', 'apply', startFile, txFile, '--out', out, '--json'], { encoding: 'utf8' })
  if (r.status !== 0) return { ok: false, code: (JSON.parse(r.stdout) as { error?: { code: string } }).error?.code ?? 'usage' }
  const p = parseProject(readFileSync(out, 'utf8'))
  if (!p.ok) throw new Error('CLI 결과를 다시 열 수 없음')
  return { ok: true, after: ser(p.document) }
}

describe('CW-201 화면 방식 = CLI', () => {
  const original = ser(createSeedProject())

  it('값 끌기(inspector: begin → update 여러 번 → commit) = CLI 마지막 값 한 번 · 기록 1개 · 되돌리면 처음', () => {
    const store = createDocumentStore(createSeedProject())
    expect(store.beginGesture('param-node-mapper-amount', 'Amount 변경').ok).toBe(true)
    for (const v of [0.61, 0.7, 0.83, 0.42]) expect(store.updateGesture(ui([param(v)])).ok).toBe(true)
    expect(store.commitGesture().ok).toBe(true)
    const c = cli([param(0.42)])
    expect(c.ok).toBe(true)
    if (c.ok) expect(ser(store.getSnapshot().document)).toBe(c.after)
    expect(store.getHistory().past.length).toBe(1)
    store.undo()
    expect(ser(store.getSnapshot().document)).toBe(original)
  })

  it('노드 끌기(structure: begin → node.move 여러 번 → commit) = CLI node.move 마지막 자리', () => {
    const store = createDocumentStore(createSeedProject())
    store.beginGesture('move-node-mapper', '노드 이동')
    for (const [x, y] of [[10, 10], [40, 22], [123, -7]] as const) store.updateGesture(ui([move(x, y)]))
    store.commitGesture()
    const c = cli([move(123, -7)])
    if (!c.ok) throw new Error(c.code)
    expect(ser(store.getSnapshot().document)).toBe(c.after)
    expect(store.getHistory().past.length).toBe(1)
  })

  it('연속 키(같은 coalesceKey로 dispatch 여러 번) = CLI 마지막 값 · 기록 1개', () => {
    const store = createDocumentStore(createSeedProject())
    for (const v of [0.61, 0.62, 0.63]) expect(store.dispatch(ui([param(v)]), { coalesceKey: 'node-mapper/amount' }).ok).toBe(true)
    const c = cli([param(0.63)])
    if (!c.ok) throw new Error(c.code)
    expect(ser(store.getSnapshot().document)).toBe(c.after)
    expect(store.getHistory().past.length).toBe(1)
  })

  it('끄는 중 범위 밖 값: 화면도 CLI도 같은 오류 코드로 거절하고, 끌기를 끝내면 마지막 좋은 값만 남는다', () => {
    const store = createDocumentStore(createSeedProject())
    store.beginGesture('param-node-mapper-amount', 'Amount 변경')
    store.updateGesture(ui([param(0.7)]))
    const bad = store.updateGesture(ui([param(1.5)]))
    expect(bad.ok).toBe(false)
    const c = cli([param(1.5)])
    expect(c.ok).toBe(false)
    if (!bad.ok && !c.ok) { expect(bad.error.code).toBe('out-of-range'); expect(c.code).toBe('out-of-range') }
    store.commitGesture()
    const good = cli([param(0.7)])
    if (!good.ok) throw new Error(good.code)
    expect(ser(store.getSnapshot().document)).toBe(good.after)
  })

  it('끌기 취소(Esc = cancelGesture) = 아무것도 안 함(CLI에서 아무 명령도 안 보낸 것과 같음)', () => {
    const store = createDocumentStore(createSeedProject())
    store.beginGesture('param-node-mapper-amount', 'Amount 변경')
    store.updateGesture(ui([param(0.9)]))
    store.cancelGesture()
    expect(ser(store.getSnapshot().document)).toBe(original)
    expect(store.getHistory().past.length).toBe(0)
  })
})
