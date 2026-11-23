// @vitest-environment node
// Q-14 완료 기준 / Q-27 5항: 같은 작품 + 같은 명령을 세 길(사람 조작=문서 저장소, CLI, AI 제안)로 넣으면
// 결과 내용·오류 코드·되돌리기 결과가 같아야 한다. 시험 등급: unit/CLI (실제 앱 아님).
import { spawnSync } from 'node:child_process'
import { emptyMusic } from '../src/model/music.ts'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { executeTransaction, OP_HELP, type CommandState, type Op, type OpType, type Transaction } from '../src/model/commands.ts'
import { createDocumentStore } from '../src/model/history.ts'
import { defaultMixSpec } from '../src/model/links.ts'
import { createSeedProject } from '../src/model/seed.ts'
import { exprPictureNode } from '../src/loop/expr-picture.ts'
import { applyProposal, createProposal, parseProject, serializeProject } from '../src/model/session.ts'
import type { Edge, GraphNode, LinkRoute } from '../src/model/types.ts'
import { exprNode } from '../src/loop/templates.ts'
import { jsBoxNode } from '../src/loop/js-box.ts'
import { blendSceneNode } from '../src/model/blend.ts'
import { wekNode, wekRecord, wekTrained, wekDefault } from '../src/loop/wek-learn.ts'

const dir = mkdtempSync(join(tmpdir(), 'cw-equiv-'))
const startFile = join(dir, 'seed.json')
writeFileSync(startFile, serializeProject(createSeedProject()))
let seq = 0

const lfo = (): GraphNode => ({
  id: 'node-lfo', kind: 'source', label: 'LFO', mock: true,
  ports: [{ id: 'out', label: 'Out', direction: 'out', domain: 'control' }],
  params: [{ id: 'rate', label: 'Rate', base: 1, min: 0, max: 10 }],
  feedthrough: [],
})
const lfoEdge = (): Edge => ({ id: 'edge-lfo-audio', source: { nodeId: 'node-lfo', portId: 'out' }, target: { nodeId: 'node-audio-fm', portId: 'mod' } })
const route = (): LinkRoute => ({
  id: 'route-eq', from: { path: '/project1/null1', chan: 'tx' }, to: { path: '/Cube', par: 'height', label: '높이' },
  inMin: 0, inMax: 1, outMin: 0, outMax: 2, round: false, on: true,
})
const tx = (ops: Op[]): Transaction => ({ id: 'tx-eq', label: '동등성', origin: 'user', ops })

/** 명령 하나씩 하나씩의 올바른 예. Record<OpType,…>라서 새 명령이 생기면 여기도 채워야 빌드된다. */
const VALID: Record<OpType, Op[]> = {
  'node.add': [{ type: 'node.add', args: { node: lfo(), position: { x: 5, y: 7 } } }],
  'node.remove': [{ type: 'node.remove', args: { nodeId: 'node-particle-motion' } }],
  'node.move': [{ type: 'node.move', args: { nodeId: 'node-mapper', x: 11, y: 12 } }],
  'node.rename': [{ type: 'node.rename', args: { nodeId: 'node-mapper', label: '새 이름' } }],
  'node.code.set': [
    { type: 'node.add', args: { node: exprNode('node-expr-eq'), position: { x: 0, y: 500 } } },
    { type: 'node.code.set', args: { nodeId: 'node-expr-eq', source: 'x * (1 + sin(t * 3))' } },
  ],
  'node.js.set': [
    { type: 'node.add', args: { node: jsBoxNode('node-js-eq'), position: { x: 0, y: 560 } } },
    { type: 'node.js.set', args: { nodeId: 'node-js-eq', source: 'const step = (x) => x * 2' } },
  ],
  'blend.edit': [ // #112 내장 Blender 장면 노드 + GN 그룹 안 소켓 값 하나 바꾸기(되돌리는 짝 함께)
    { type: 'node.add', args: { node: blendSceneNode('node-blend-eq', { copy: 'blend-copies/eq.blend', source: { name: 'eq.blend', sha256: 'a'.repeat(64) }, blenderVersion: '4.5.0' }, [{ ref: { object: 'Tree', modifier: 'GeometryNodes', group: 'Branch' }, iface: [{ name: 'Spread', index: 1, type: 'FLOAT', dir: 'in', value: 0.5, min: 0, max: 2 }] }], ['Tree']), position: { x: 0, y: 700 } } },
    { type: 'blend.edit', args: { nodeId: 'node-blend-eq', edit: { op: 'set-input', ref: { object: 'Tree', modifier: 'GeometryNodes', group: 'Branch' }, node: 'Math', socket: 1, value: 0.7 }, inverse: { op: 'set-input', ref: { object: 'Tree', modifier: 'GeometryNodes', group: 'Branch' }, node: 'Math', socket: 1, value: 0.2 } } },
  ],
  'blend.traces': [ // TRACE-01: 원인 추적 기록(줄마다 근거 등급) 남기기
    { type: 'node.add', args: { node: blendSceneNode('node-blend-tr', { copy: 'tr.blend', source: { name: 'tr.blend', sha256: 'd'.repeat(64) }, blenderVersion: '5.3.0' }, [{ ref: { object: 'Tree', modifier: 'GeometryNodes', group: 'Branch' }, iface: [{ name: 'Spread', index: 1, type: 'FLOAT', dir: 'in', value: 0.5, min: 0, max: 2 }] }], ['Tree']), position: { x: 0, y: 900 } } },
    { type: 'blend.traces', args: { nodeId: 'node-blend-tr', traces: [{ id: 'tr-1', object: 'Tree', rows: [{ id: 'node:Grid', from: '노드 Grid', to: 'Tree · Branch', medium: '3D', grade: 'measured', why: '꺼 보니 메시가 사라짐' }, { id: 'guess:name:Tree.001', from: 'Tree.001', to: 'Tree', medium: '구조', grade: 'estimated', why: '이름이 비슷할 뿐' }], counts: { structure: 0, measured: 1, estimated: 1 } }] } },
  ],
  'blend.moments': [ // MOMENT-01: 재생 중 잡은 순간(그 순간 실제 3D 입력·음악 연주 값·잰 3D 값·장면 상태 지문) 남기기
    { type: 'node.add', args: { node: blendSceneNode('node-blend-mo', { copy: 'mo.blend', source: { name: 'mo.blend', sha256: 'e'.repeat(64) }, blenderVersion: '5.3.0' }, [{ ref: { object: 'Tree', modifier: 'GeometryNodes', group: 'Branch' }, iface: [{ name: 'Spread', index: 1, type: 'FLOAT', dir: 'in', value: 0.5, min: 0, max: 2 }] }], ['Tree']), position: { x: 0, y: 1000 } } },
    { type: 'blend.moments', args: { nodeId: 'node-blend-mo', moments: [{ id: 'm-1', label: '12박', tick: 5760, beat: 12, inputs: [{ param: 'gn:Tree:Spread', value: 1.5 }], music: [], measures: [{ object: 'Tree', name: 'area', value: 3.25 }], sceneHash: 'f'.repeat(64), edits: 0 }] } },
  ],
  'blend.keep': [ // AI-BLEND-KEEP-01: AI가 MCP로 고친 장면을 떠 둔 새 사본으로(편집 기록은 그 사본에 들어감)
    { type: 'node.add', args: { node: blendSceneNode('node-blend-kp', { copy: 'kp.blend', source: { name: 'kp.blend', sha256: 'e'.repeat(64) }, blenderVersion: '5.3.0' }, [], ['Tree']), position: { x: 0, y: 1100 } } },
    { type: 'blend.keep', args: { nodeId: 'node-blend-kp', copy: `${'a'.repeat(64)}.blend`, sha256: 'a'.repeat(64) } },
  ],
  'blend.links': [ // #112 합침: 내장 장면 ⇄ 음악 잇기(박 → GN 입력 · 3D 계산 값 → 음악 모듈 값) 넣기
    { type: 'node.add', args: { node: blendSceneNode('node-blend-lk', { copy: 'lk.blend', source: { name: 'lk.blend', sha256: 'b'.repeat(64) }, blenderVersion: '5.3.0' }, [{ ref: { object: 'Tree', modifier: 'GeometryNodes', group: 'Branch' }, iface: [{ name: 'Spread', index: 1, type: 'FLOAT', dir: 'in', value: 0.5, min: 0, max: 2 }] }], ['Tree']), position: { x: 0, y: 900 } } },
    { type: 'blend.links', args: { nodeId: 'node-blend-lk', links: { inputs: [{ id: 'in-1', source: { kind: 'step-envelope', trackId: 'tr-kick', decayTicks: 480 }, ref: { object: 'Tree', modifier: 'GeometryNodes', group: 'Branch' }, input: 'Spread', map: { inMin: 0, inMax: 1, outMin: 0.1, outMax: 0.9 } }], outputs: [{ id: 'out-1', measure: 'area', object: 'Tree', target: { trackId: 'tr-bass', moduleId: 'm-fm', param: 'index' }, map: { inMin: 0, inMax: 4, outMin: 1, outMax: 12 } }] } } },
  ],
  'node.wek.set': [
    { type: 'node.add', args: { node: wekNode('node-wek-eq'), position: { x: 0, y: 620 } } },
    { type: 'node.wek.set', args: { nodeId: 'node-wek-eq', wek: (() => { const a = wekRecord(wekDefault(), [0, 0], 0.1), b = a.ok ? wekRecord(a.spec, [1, 1], 0.9) : a, c = b.ok ? wekTrained(b.spec) : b; if (!c.ok) throw new Error(c.why); return c.spec })() } },
  ],
  'edge.connect': [
    { type: 'node.add', args: { node: lfo(), position: { x: 0, y: 300 } } },
    { type: 'edge.connect', args: { edge: lfoEdge(), replace: true } },
  ],
  'edge.disconnect': [{ type: 'edge.disconnect', args: { edgeId: 'edge-audio-result' } }],
  'edge.layer.set': [ // IMAGE-LAYERS-01: 식 그림 두 장을 결과에 레이어로 → 위 레이어 곱하기 60% → 한 칸 아래로
    { type: 'node.add', args: { node: exprPictureNode('pic-eq-a'), position: { x: 0, y: 700 } } },
    { type: 'node.add', args: { node: exprPictureNode('pic-eq-b'), position: { x: 0, y: 760 } } },
    { type: 'edge.connect', args: { edge: { id: 'e-pic-a', source: { nodeId: 'pic-eq-a', portId: 'out' }, target: { nodeId: 'node-result', portId: 'image' } }, replace: true } },
    { type: 'edge.connect', args: { edge: { id: 'e-pic-b', source: { nodeId: 'pic-eq-b', portId: 'out' }, target: { nodeId: 'node-result', portId: 'image' } }, layer: true } },
    { type: 'edge.layer.set', args: { edgeId: 'e-pic-b', layer: { mode: 'multiply', opacity: 0.6 }, move: -1 } },
  ],
  'param.set': [{ type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'amount', base: 0.25 } }],
  'link.route.add': [{ type: 'link.route.add', args: { route: route() } }],
  'link.route.remove': [
    { type: 'link.route.add', args: { route: route() } },
    { type: 'link.route.remove', args: { routeId: 'route-eq' } },
  ],
  'link.route.update': [
    { type: 'link.route.add', args: { route: route() } },
    { type: 'link.route.update', args: { routeId: 'route-eq', changes: { outMax: 3, on: false } } },
  ],
  'link.mix.set': [{ type: 'link.mix.set', args: { mix: { ...defaultMixSpec(), mode: 'layer', opacity: 0.5 } } }],
  'link.blenderToTd.set': [{ type: 'link.blenderToTd.set', args: { on: false } }],
  'timing.set': [{ type: 'timing.set', args: { timing: { on: true, bpm: 96, beatsPerBar: 3 } } }],
  'music.set': [{ type: 'music.set', args: { music: { ...emptyMusic(7), bpm: 127 } } }],
  'timeline.set': [ // CW-302 S2: 시간축을 넣으면 음악·박자 BPM이 0박 템포를 따라감(한 거래)
    { type: 'music.set', args: { music: { ...emptyMusic(7), bpm: 127 } } },
    { type: 'timeline.set', args: { timeline: { tempo: [{ atBeat: 0, bpm: 90 }, { atBeat: 8, bpm: 140 }], beatsPerBar: 3, loop: { startBeat: 0, lengthBeats: 16 }, leader: 'app-result', tempoOwner: 'app' } } },
  ],
}

/** 틀린 명령(아무것도 바뀌면 안 됨). */
const INVALID: [string, Op[]][] = [
  ['out-of-range', [{ type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'amount', base: 9 } }]],
  ['not-found', [{ type: 'edge.disconnect', args: { edgeId: 'edge-ghost' } }]],
  ['duplicate-id', [{ type: 'node.add', args: { node: { ...lfo(), id: 'node-mapper' }, position: { x: 0, y: 0 } } }]],
  ['empty-transaction', []],
  ['중간에 틀리면 앞의 것도 취소', [
    { type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'amount', base: 0.1 } },
    { type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'amount', base: 9 } },
  ]],
]

const startState = (): CommandState => ({ document: createSeedProject(), revision: 0 })
const ser = (d: Parameters<typeof serializeProject>[0]) => serializeProject(d)

/** 길 1: 사람 조작과 같은 문서 저장소. */
function viaStore(ops: Op[]) {
  const store = createDocumentStore(createSeedProject())
  const r = store.dispatch(tx(ops))
  if (!r.ok) return { ok: false as const, code: r.error.code, after: ser(store.getSnapshot().document) }
  const after = ser(store.getSnapshot().document)
  const u = store.undo(), afterUndo = ser(store.getSnapshot().document)
  const re = store.redo(), afterRedo = ser(store.getSnapshot().document)
  return { ok: true as const, after, undoOk: u.ok, afterUndo, redoOk: re.ok, afterRedo }
}

/** 길 2: CLI(새 파일로만 저장). */
function viaCli(ops: Op[]) {
  const id = ++seq
  const txFile = join(dir, `tx-${id}.json`), out = join(dir, `out-${id}.json`)
  writeFileSync(txFile, JSON.stringify({ id: 'tx-eq', label: '동등성', ops }))
  const r = spawnSync(process.execPath, ['tools/cw.ts', 'apply', startFile, txFile, '--out', out, '--json'], { encoding: 'utf8' })
  if (r.status !== 0) {
    const parsed = JSON.parse(r.stdout) as { ok: false; error?: { code: string } }
    return { ok: false as const, code: parsed.error?.code ?? 'usage', status: r.status }
  }
  const p = parseProject(readFileSync(out, 'utf8'))
  if (!p.ok) throw new Error('CLI 결과를 다시 열 수 없음')
  return { ok: true as const, after: ser(p.document) }
}

/** 길 3: AI 제안(범위 안에서만, 'ai' 항목 하나로 적용). */
function viaProposal(ops: Op[]) {
  const base = startState()
  const probe = executeTransaction(base, tx(ops))
  const store = createDocumentStore(createSeedProject())
  // 틀린 명령은 쓸 자리를 알 수 없으니 임의의 한 자리를 범위로 준다(범위 검사보다 명령 검사가 먼저 걸려야 한다)
  const scope = probe.ok ? probe.entry.writeKeys : ['["param.value","node-mapper","amount"]']
  const readKeys = probe.ok ? probe.entry.readKeys : []
  const p = createProposal(base, tx(ops), { readKeys, scope })
  if (!p.ok) return { ok: false as const, code: p.error.cause?.code ?? p.error.code }
  const a = applyProposal(store, p.proposal)
  if (a.status !== 'applied') return { ok: false as const, code: `apply-${a.status}` }
  const after = ser(store.getSnapshot().document)
  const origins = store.getHistory().past.map((e) => e.origin)
  const u = store.undo()
  return { ok: true as const, after, origins, afterUndo: ser(store.getSnapshot().document), undoOk: u.ok }
}

describe('Q-14·Q-27: 사람 조작 = CLI = AI 제안 (같은 작품·같은 명령 → 같은 결과)', () => {
  const original = ser(createSeedProject())

  it('열두 가지 명령 모두 OP_HELP에 있고 예가 있다(빠뜨리면 빌드·시험 실패)', () => {
    expect(Object.keys(VALID).sort()).toEqual(Object.keys(OP_HELP).sort())
  })

  for (const [type, ops] of Object.entries(VALID)) {
    it(`${type}: 세 길의 결과 문서가 글자까지 같고, 되돌리면 처음으로 돌아온다`, () => {
      const direct = executeTransaction(startState(), tx(ops))
      expect(direct.ok).toBe(true)
      const expected = direct.ok ? ser(direct.state.document) : ''
      expect(expected).not.toBe(original) // 시험이 실제로 무언가를 바꾸는지

      const s = viaStore(ops), c = viaCli(ops), a = viaProposal(ops)
      expect(s.ok && s.after).toBe(expected)
      expect(c.ok && c.after).toBe(expected)
      expect(a.ok && a.after).toBe(expected)

      if (s.ok) {
        expect(s.undoOk && s.redoOk).toBe(true)
        expect(s.afterUndo).toBe(original)
        expect(s.afterRedo).toBe(expected)
      }
      if (a.ok) {
        expect(a.undoOk).toBe(true)
        expect(a.afterUndo).toBe(original)
        expect(a.origins).toEqual(['ai']) // AI가 한 것은 사람 것과 구별되어 남는다
      }
    })
  }

  for (const [name, ops] of INVALID) {
    it(`틀린 명령 「${name}」: 세 길 모두 거절하고 같은 오류 코드, 작품은 그대로`, () => {
      const direct = executeTransaction(startState(), tx(ops))
      expect(direct.ok).toBe(false)
      const code = direct.ok ? '' : direct.error.code
      const s = viaStore(ops), c = viaCli(ops), a = viaProposal(ops)
      expect(s.ok).toBe(false); expect(c.ok).toBe(false); expect(a.ok).toBe(false)
      expect(!s.ok && s.code).toBe(code)
      expect(!c.ok && c.code).toBe(code)
      expect(!a.ok && a.code).toBe(code)
      expect(!s.ok && s.after).toBe(original) // 저장소는 아무것도 안 바뀜
    })
  }

  it('CLI에는 되돌리기 명령이 없다: 대신 원래 파일을 덮지 않는 것이 되돌리기다(기록용 사실 확인)', () => {
    const before = readFileSync(startFile, 'utf8')
    viaCli(VALID['param.set'])
    expect(readFileSync(startFile, 'utf8')).toBe(before)
  })
})
