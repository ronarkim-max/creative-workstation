/**
 * PRINCIPLE-MAP-01 시험·측정용 **새로 만든** 프로젝트들과 미리 적은 정답(역할 · 제한 · 고리 · 독립 실행 판정 · 없는 것).
 * 정답은 principle-map.ts 머리말의 역할 정의에 따라 사람이 읽고 적는 방식으로 개발 에이전트가 적었다 — 독립된 사람의 검증이 아니다(측정 기록에 그렇게 적음).
 * 제품 코드가 아님(시험과 tools/extract-measure.ts만 읽음). 사용자 파일 없음.
 */
import type { Edge, GraphNode, Project } from '../model/types.ts'
import { createSeedProject } from '../model/seed.ts'
import { executeTransaction, type Op } from '../model/commands.ts'
import { exprNode } from './templates.ts'
import { exprVoiceNode } from './expr-voice.ts'
import { exprPictureNode } from './expr-picture.ts'
import { oscNode } from './oscillators.ts'
import { simNode } from './particles.ts'
import { jsBoxNode } from './js-box.ts'
import { readNode, writeNode } from './mesh.ts'
import { midiInputNode } from './midi-input.ts'
import { blendSceneNode } from '../model/blend.ts'
import type { Role } from './principle-map.ts'

export interface CaseAnswers { roles: Record<string, Role>; limit: string[]; loops: number; verdict: 'standalone' | 'not-standalone' | 'unknown'; missing: string[] }
export interface RenatCase { name: string; project: Project; answers: CaseAnswers; /** 결과 바퀴로 다시 붙이기까지 재는가(바깥 것이 없는 작품만) */ runnable: boolean }

const seed = createSeedProject()
const SENSOR = seed.composition.nodes['node-sensor-noise']!, RESULT = seed.composition.nodes['node-result']!
const delay = (id: string, ticks: number): GraphNode => ({ id, kind: 'delay', label: `Delay ${ticks}`, mock: true, ports: [{ id: 'in', label: 'In', direction: 'in', domain: 'control', accepts: 'single' }, { id: 'out', label: 'Out', direction: 'out', domain: 'control' }], params: [], feedthrough: [], delay: { amount: ticks, unit: 'control-ticks' } })
const sensor = (id: string): GraphNode => ({ ...structuredClone(SENSOR), id, label: `Sensor ${id}` })
const expr = (id: string, src: string): GraphNode => ({ ...exprNode(id, src), label: `식 ${src}`.slice(0, 60) })
const E = (id: string, a: string, ap: string, b: string, bp: string): Edge => ({ id, source: { nodeId: a, portId: ap }, target: { nodeId: b, portId: bp } })
function build(name: string, nodes: GraphNode[], edges: Edge[]): Project {
  const base: Project = { ...seed, id: `case-${name}`, name, composition: { nodes: {}, nodeOrder: [], edges: {}, edgeOrder: [] }, layout: { ...seed.layout, nodes: {} } }
  const ops: Op[] = [...nodes.map((n, i) => ({ type: 'node.add' as const, args: { node: structuredClone(n), position: { x: 80 + (i % 4) * 220, y: 80 + Math.floor(i / 4) * 160 } } })), ...edges.map((e) => ({ type: 'edge.connect' as const, args: { edge: e } }))]
  const r = executeTransaction({ document: base, revision: 0 }, { id: `build-${name}`, label: name, origin: 'user', ops })
  if (!r.ok) throw new Error(`${name}: ${r.error.message} ${JSON.stringify(r.error).slice(0, 600)}`)
  return r.state.document
}
const result = () => structuredClone(RESULT)
const BIND_TD = { program: 'td' as const, path: '/project1/lfo1', chan: 'chan1' }
const BIND_BL = { program: 'blender' as const, path: '/Cube', par: 'location_z', label: 'Cube 높이' }

export function renatCases(): RenatCase[] {
  const out: RenatCase[] = []
  out.push({ name: 'renat-seed', project: build('renat-seed', seed.composition.nodeOrder.map((id) => seed.composition.nodes[id]!), seed.composition.edgeOrder.map((id) => seed.composition.edges[id]!)), runnable: true,
    answers: { roles: { 'node-sensor-noise': 'input', 'node-mapper': 'process', 'node-audio-fm': 'time', 'node-particle-motion': 'time', 'node-result': 'output' }, limit: [], loops: 0, verdict: 'standalone', missing: [] } })
  out.push({ name: 'renat-echo', runnable: true, project: build('renat-echo', [sensor('s1'), expr('mixin', 'x * 0.6'), delay('echo', 6), exprVoiceNode('voice', 'sin(2 * pi * 110 * t) * x'), result()],
    [E('e1', 's1', 'out', 'mixin', 'in'), E('e2', 'mixin', 'out', 'echo', 'in'), E('e3', 'echo', 'out', 'mixin', 'in'), E('e4', 'mixin', 'out', 'voice', 'in'), E('e5', 'voice', 'out', 'node-result', 'audio')]),
    answers: { roles: { s1: 'input', mixin: 'process', echo: 'time', voice: 'time', 'node-result': 'output' }, limit: [], loops: 1, verdict: 'standalone', missing: [] } })
  out.push({ name: 'renat-fence', runnable: true, project: build('renat-fence', [sensor('s1'), expr('wob', 'sin(t * 2)'), expr('fence', 'clamp(x * 3, 0.2, 0.8)'), expr('soft', 'tanh(x)'), exprVoiceNode('voice', 'sin(2 * pi * 220 * t + prev * x * 1.5)'), result()],
    [E('e1', 's1', 'out', 'fence', 'in'), E('e2', 'wob', 'out', 'fence', 'in'), E('e3', 'fence', 'out', 'soft', 'in'), E('e4', 'soft', 'out', 'voice', 'in'), E('e5', 'voice', 'out', 'node-result', 'audio')]),
    answers: { roles: { s1: 'input', wob: 'time', fence: 'process', soft: 'process', voice: 'state', 'node-result': 'output' }, limit: ['fence', 'soft'], loops: 0, verdict: 'standalone', missing: [] } })
  out.push({ name: 'renat-memory', runnable: true, project: build('renat-memory', [sensor('s1'), expr('smooth', 'prev * 0.9 + x * 0.1'), oscNode('osc'), simNode('sim'), expr('late', 'delay(x, 0.25)'), exprVoiceNode('voice', 'sin(2 * pi * 330 * t) * x'), result()],
    [E('e1', 's1', 'out', 'smooth', 'in'), E('e2', 'smooth', 'out', 'osc', 'coupling'), E('e3', 'osc', 'order', 'late', 'in'), E('e4', 'late', 'out', 'voice', 'in'), E('e5', 'voice', 'out', 'node-result', 'audio'), E('e6', 'sim', 'out', 'node-result', 'image')]),
    answers: { roles: { s1: 'input', smooth: 'state', osc: 'state', sim: 'state', late: 'time', voice: 'time', 'node-result': 'output' }, limit: [], loops: 0, verdict: 'standalone', missing: [] } })
  out.push({ name: 'renat-two-loops', runnable: true, project: build('renat-two-loops', [sensor('s1'), expr('a', 'x * 0.5'), delay('da', 3), expr('b', 'min(x, 0.9) * 0.7'), delay('db', 9), expr('join', 'x'), exprPictureNode('pic', 'sin(u * 10 + t) * x'), exprVoiceNode('voice', 'sin(2 * pi * 150 * t) * x'), result()],
    [E('e1', 's1', 'out', 'a', 'in'), E('e2', 'a', 'out', 'da', 'in'), E('e3', 'da', 'out', 'a', 'in'), E('e4', 's1', 'out', 'b', 'in'), E('e5', 'b', 'out', 'db', 'in'), E('e6', 'db', 'out', 'b', 'in'), E('e7', 'a', 'out', 'join', 'in'), E('e8', 'b', 'out', 'join', 'in'), E('e9', 'join', 'out', 'pic', 'in'), E('e10', 'pic', 'out', 'node-result', 'image'), E('e11', 'join', 'out', 'voice', 'in'), E('e12', 'voice', 'out', 'node-result', 'audio')]),
    answers: { roles: { s1: 'input', a: 'process', da: 'time', b: 'process', db: 'time', join: 'process', pic: 'time', voice: 'time', 'node-result': 'output' }, limit: ['b'], loops: 2, verdict: 'standalone', missing: [] } })
  out.push({ name: 'renat-outside', runnable: false, project: build('renat-outside', [readNode('td-in', BIND_TD, 'lfo', 0, 1), midiInputNode('knob', { port: 'nanoKONTROL', channel: 1, cc: 7, source: 'device' }), expr('scale', 'x * 2 - 1'), writeNode('bl-out', BIND_BL, 'Cube 높이'), exprVoiceNode('voice', 'sin(2 * pi * 110 * t) * x'), result()],
    [E('e1', 'td-in', 'value', 'scale', 'in'), E('e2', 'scale', 'out', 'bl-out', 'in'), E('e3', 'knob', 'value', 'voice', 'in'), E('e4', 'voice', 'out', 'node-result', 'audio')]),
    answers: { roles: { 'td-in': 'input', knob: 'input', scale: 'process', 'bl-out': 'output', voice: 'time', 'node-result': 'output' }, limit: [], loops: 0, verdict: 'not-standalone', missing: ['TouchDesigner', 'MIDI 장치', 'Blender'] } })
  const blend = blendSceneNode('scene', { copy: 'assets/forest.blend', source: { name: 'forest.blend', sha256: 'a'.repeat(64) }, blenderVersion: '5.3.0' }, [], ['Tree'])
  out.push({ name: 'renat-free-code', runnable: false, project: build('renat-free-code', [sensor('s1'), jsBoxNode('free', 'return x * 2'), blend, result()], [E('e1', 's1', 'out', 'free', 'in')]),
    answers: { roles: { s1: 'input', free: 'unknown', scene: 'process', 'node-result': 'output' }, limit: [], loops: 0, verdict: 'not-standalone', missing: ['assets/forest.blend'] } })
  return out
}

// ───────────── Max ─────────────
type B = [id: string, text: string, ins?: number, outs?: number]
const UI = new Set(['flonum', 'number', 'toggle', 'slider', 'dial', 'button', 'inlet', 'outlet', 'ezdac~', 'comment'])
function patch(boxes: B[], lines: [string, number, string, number][], extra: Record<string, Record<string, unknown>> = {}): string {
  return JSON.stringify({ patcher: { fileversion: 1, appversion: { major: 9, minor: 0, revision: 0 }, classnamespace: 'box', boxes: boxes.map(([id, text, ins = 2, outs = 1], i) => ({ box: {
    id, ...(UI.has(text) ? { maxclass: text } : { maxclass: 'newobj', text }), numinlets: ins, numoutlets: outs, outlettype: Array.from({ length: outs }, () => (text.split(' ')[0]!.endsWith('~') ? 'signal' : '')), patching_rect: [40 + (i % 5) * 130, 40 + Math.floor(i / 5) * 60, 100, 22], ...(extra[id] ?? {}) } })),
    lines: lines.map(([a, ao, b, bi]) => ({ patchline: { source: [a, ao], destination: [b, bi] } })) } })
}
export interface MaxCase { name: string; text: string; bundle: Record<string, string>; answers: CaseAnswers }
const sub = { patcher: { fileversion: 1, classnamespace: 'box', boxes: [{ box: { id: 'obj-1', maxclass: 'inlet', numinlets: 0, numoutlets: 1, outlettype: [''] } }, { box: { id: 'obj-2', maxclass: 'newobj', text: '* 2.', numinlets: 2, numoutlets: 1, outlettype: [''] } }, { box: { id: 'obj-3', maxclass: 'outlet', numinlets: 1, numoutlets: 0 } }], lines: [{ patchline: { source: ['obj-1', 0], destination: ['obj-2', 0] } }, { patchline: { source: ['obj-2', 0], destination: ['obj-3', 0] } }] } }
export function maxCases(): MaxCase[] {
  return [
    { name: 'max-tone', bundle: {}, text: patch([['f', 'flonum', 1, 2], ['osc', 'cycle~ 220', 2, 1], ['amp', '*~ 0.2', 2, 1], ['out', 'dac~', 2, 0]], [['f', 0, 'osc', 0], ['osc', 0, 'amp', 0], ['amp', 0, 'out', 0], ['amp', 0, 'out', 1]]),
      answers: { roles: { '/f': 'input', '/osc': 'time', '/amp': 'process', '/out': 'output' }, limit: [], loops: 0, verdict: 'standalone', missing: [] } },
    { name: 'max-steps', bundle: {}, text: patch([['on', 'toggle', 1, 1], ['clock', 'metro 250', 2, 1], ['count', 'counter 0 7', 5, 4], ['up', '+ 60', 2, 1], ['fence', 'clip 0 127', 3, 1], ['hz', 'mtof', 1, 1], ['show', 'flonum', 1, 2]],
      [['on', 0, 'clock', 0], ['clock', 0, 'count', 0], ['count', 0, 'up', 0], ['up', 0, 'fence', 0], ['fence', 0, 'hz', 0], ['hz', 0, 'show', 0]]),
      answers: { roles: { '/on': 'input', '/clock': 'time', '/count': 'state', '/up': 'process', '/fence': 'process', '/hz': 'process', '/show': 'output' }, limit: ['/fence'], loops: 0, verdict: 'standalone', missing: [] } },
    { name: 'max-echo', bundle: {}, text: patch([['mic', 'adc~', 1, 2], ['sum', '+~', 2, 1], ['tin', 'tapin~ 1000', 1, 1], ['tout', 'tapout~ 250', 1, 1], ['fb', '*~ 0.5', 2, 1], ['soft', 'tanh~', 1, 1], ['spk', 'dac~', 2, 0]],
      [['mic', 0, 'sum', 0], ['sum', 0, 'tin', 0], ['tin', 0, 'tout', 0], ['tout', 0, 'fb', 0], ['fb', 0, 'soft', 0], ['soft', 0, 'sum', 1], ['tout', 0, 'spk', 0]]),
      answers: { roles: { '/mic': 'input', '/sum': 'process', '/tin': 'time', '/tout': 'time', '/fb': 'process', '/soft': 'process', '/spk': 'output' }, limit: ['/soft'], loops: 1, verdict: 'not-standalone', missing: ['adc~'] } },
    { name: 'max-missing', bundle: {}, text: patch([['in', 'inlet', 0, 1], ['grain', 'mygrain~ 4', 2, 1], ['buf', 'buffer~ snd kick.wav', 1, 2], ['play', 'groove~ snd', 3, 2], ['sub', 'p double', 1, 1], ['abs', 'shimmer 3', 1, 1], ['o', 'outlet', 1, 0], ['o2', 'outlet', 1, 0]],
      [['in', 0, 'sub', 0], ['sub', 0, 'abs', 0], ['abs', 0, 'o', 0], ['in', 0, 'play', 0], ['play', 0, 'grain', 0], ['grain', 0, 'o2', 0]], { sub: sub }),
      answers: { roles: { '/in': 'input', '/grain': 'unknown', '/buf': 'state', '/play': 'time', '/sub': 'process', '/abs': 'unknown', '/o': 'output', '/o2': 'output' }, limit: [], loops: 0, verdict: 'not-standalone', missing: ['kick.wav'] } },
    { name: 'max-buses', bundle: {}, text: patch([['knob', 'slider', 1, 1], ['s', 's gain', 1, 0], ['r', 'r gain', 0, 1], ['pct', '* 0.01', 2, 1], ['late', 'pipe 100', 2, 1], ['o', 'outlet', 1, 0], ['in', 'inlet', 0, 1], ['keep', 'int', 2, 1], ['o2', 'outlet', 1, 0], ['far', 's elsewhere', 1, 0]],
      [['knob', 0, 's', 0], ['r', 0, 'pct', 0], ['pct', 0, 'late', 0], ['late', 0, 'o', 0], ['in', 0, 'keep', 1], ['keep', 0, 'o2', 0], ['pct', 0, 'far', 0]]),
      answers: { roles: { '/knob': 'input', '/s': 'process', '/r': 'process', '/pct': 'process', '/late': 'time', '/o': 'output', '/in': 'input', '/keep': 'state', '/o2': 'output', '/far': 'output' }, limit: [], loops: 0, verdict: 'standalone', missing: [] } },
    { name: 'max-net', bundle: {}, text: patch([['net', 'udpreceive 7400', 1, 1], ['pick', 'route /x', 1, 2], ['glide', 'line 0. 20', 3, 2], ['send', 'udpsend 127.0.0.1 7401', 1, 0], ['boot', 'loadbang', 1, 1], ['dice', 'random 100', 2, 1], ['code', 'js helper.js', 1, 1], ['show', 'number', 1, 2]],
      [['net', 0, 'pick', 0], ['pick', 0, 'glide', 0], ['glide', 0, 'send', 0], ['boot', 0, 'dice', 0], ['dice', 0, 'code', 0], ['code', 0, 'show', 0]]),
      answers: { roles: { '/net': 'input', '/pick': 'process', '/glide': 'time', '/send': 'output', '/boot': 'input', '/dice': 'state', '/code': 'process', '/show': 'output' }, limit: [], loops: 0, verdict: 'not-standalone', missing: ['udpreceive 7400', 'helper.js'] } },
    { name: 'max-provided', bundle: { 'shimmer.maxpat': JSON.stringify(sub) }, text: patch([['in', 'inlet', 0, 1], ['abs', 'shimmer 3', 1, 1], ['hold', 'float', 2, 1], ['o', 'outlet', 1, 0]], [['in', 0, 'abs', 0], ['abs', 0, 'hold', 0], ['hold', 0, 'o', 0]]),
      answers: { roles: { '/in': 'input', '/abs': 'process', '/hold': 'state', '/o': 'output' }, limit: [], loops: 0, verdict: 'standalone', missing: [] } },
  ]
}

/** 내보내기(식 → Blender GN · Max)에서 견줄 식과 입력 값들 */
export const EXPORT_CASES: { name: string; source: string; xs: number[] }[] = [
  { name: 'fold', source: 'sin(x * 3) * 0.5 + 0.25', xs: [-2, -0.5, 0, 0.3, 1, 2.5] },
  { name: 'fence', source: 'clamp(x * 2 - 0.5, 0, 1)', xs: [-1, 0, 0.3, 0.6, 1, 4] },
  { name: 'curve', source: 'pow(abs(x), 1.5) / (1 + x * x)', xs: [-3, -1, 0, 0.5, 2, 5] },
  { name: 'blend', source: 'mix(cos(x), tanh(x * 2), 0.3) - min(x, 0.5)', xs: [-2, -0.1, 0, 0.7, 1.9, 3] },
  { name: 'steps', source: 'floor(x * 4) / 4 + sqrt(abs(x)) * exp(-abs(x))', xs: [-1.3, -0.2, 0, 0.26, 0.9, 2.2] },
]
