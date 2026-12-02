/**
 * 작품 파일 형식(v3, v2는 열 때 옮김) — 모양 검사·저장·열기의 **단일 원본**.
 * CW-200(2026-11-07): session.ts에서 그대로 옮김(내용 같음). 명령(commands.ts)도 이 검사를 써서
 * "명령은 받아들였는데 저장·다시 열기는 안 되는 작품"이 생기지 않게 한다. session.ts는 같은 이름을 다시 내보낸다.
 */
import { timelineProblem } from './timeline.ts'
import { extStateProblem } from './ext-state.ts'
import { wekProblem } from './wek.ts'
import { blendProblem } from './blend.ts'
import { freeze } from 'immer'
import { musicProblems } from './music.ts'
import { musicPdProblems } from './pd-defs.ts'
import { layerProblem } from './image-layers.ts'
import { externalNodeId, migrateLinksIntoGraph, routeEdgeIds } from './links.ts'
import { EFFECT_KINDS, VALUE_SHAPES, type ExternalLinks, type Project } from './types.ts'
import { validateProject } from './validate.ts'
import { MAX_SOURCE } from './expr.ts'
import { JS_BOX } from './js-box.ts'

export type ProjectFormatErrorCode =
  | 'invalid-input'
  | 'too-large'
  | 'invalid-json'
  | 'too-deep'
  | 'unsupported-schema'
  | 'dangerous-key'
  | 'non-finite-number'
  | 'negative-zero'
  | 'non-json-value'
  | 'invalid-shape'
  | 'unknown-field'
  | 'invalid-document'

export interface ProjectFormatError {
  readonly code: ProjectFormatErrorCode
  readonly message: string
}

export type ParseProjectResult =
  | { readonly ok: true; readonly document: Project }
  | { readonly ok: false; readonly error: ProjectFormatError }

export class ProjectFormatException extends Error {
  readonly code: ProjectFormatErrorCode
  constructor(code: ProjectFormatErrorCode, message: string) {
    super(message)
    this.name = 'ProjectFormatException'
    this.code = code
  }
}

export const MAX_PROJECT_BYTES = 2 * 1024 * 1024

// ------------------------------------------------------------------ project files

const MAX_DEPTH = 64
const DANGEROUS_KEYS = new Set(['__proto__', 'prototype', 'constructor'])
const NODE_KINDS: readonly string[] = ['source', 'mapper', 'audio', 'visual', 'output', 'delay', 'external', 'mapping']
const DOMAINS: readonly string[] = ['control', 'audio', 'image', 'event', 'state']
const DELAY_UNITS: readonly string[] = ['samples', 'frames', 'control-ticks', 'event-ticks']

const formatError = (code: ProjectFormatErrorCode, message: string) => new ProjectFormatException(code, message)

/** Plain-JSON guard: plain objects/arrays, finite non-negative-zero numbers, no dangerous keys. */
function checkJson(value: unknown, path: string, depth: number): void {
  if (depth > MAX_DEPTH) throw formatError('too-deep', `${path}: nesting exceeds ${MAX_DEPTH} levels.`)
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw formatError('non-finite-number', `${path}: numbers must be finite.`)
    if (Object.is(value, -0)) throw formatError('negative-zero', `${path}: -0 is not supported.`)
    return
  }
  if (typeof value !== 'object') throw formatError('non-json-value', `${path}: ${typeof value} is not JSON data.`)
  const isArray = Array.isArray(value)
  const proto: unknown = Object.getPrototypeOf(value)
  if (!isArray && proto !== Object.prototype && proto !== null) {
    throw formatError('non-json-value', `${path}: only plain objects are allowed.`)
  }
  if (isArray) {
    for (let i = 0; i < value.length; i++) {
      if (!Object.hasOwn(value, i)) throw formatError('non-json-value', `${path}[${i}]: sparse arrays are not allowed.`)
    }
  }
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key === 'symbol') throw formatError('non-json-value', `${path}: symbol keys are not allowed.`)
    if (isArray && key === 'length') continue
    if (DANGEROUS_KEYS.has(key)) throw formatError('dangerous-key', `${path}: key "${key}" is not allowed.`)
    const descriptor = Object.getOwnPropertyDescriptor(value, key)
    if (!descriptor || !('value' in descriptor)) {
      throw formatError('non-json-value', `${path}.${key}: accessor properties are not allowed.`)
    }
    // Like JSON, undefined object properties are treated as absent.
    if (descriptor.value === undefined && !isArray) continue
    checkJson(descriptor.value, isArray ? `${path}[${key}]` : `${path}.${key}`, depth + 1)
  }
}

type Rec = Record<string, unknown>
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)
const shapeError = (path: string, message: string): never => {
  throw formatError('invalid-shape', `${path}: ${message}`)
}

/** Requires `required` fields and rejects unknown ones (undefined-valued keys count as absent). */
function fields(value: unknown, path: string, required: readonly string[], optional: readonly string[] = []): Rec {
  if (!isRec(value)) return shapeError(path, 'expected an object')
  for (const key of required) if (value[key] === undefined) shapeError(path, `missing field "${key}"`)
  for (const key of Object.keys(value)) {
    if (value[key] !== undefined && !required.includes(key) && !optional.includes(key)) {
      throw formatError('unknown-field', `${path}: unknown field "${key}"`)
    }
  }
  return value
}

const text = (v: unknown, path: string): string => (typeof v === 'string' ? v : shapeError(path, 'expected a string'))
const finite = (v: unknown, path: string): number => (typeof v === 'number' ? v : shapeError(path, 'expected a number'))
const list = (v: unknown, path: string): unknown[] => (Array.isArray(v) ? v : shapeError(path, 'expected an array'))
const record = (v: unknown, path: string): Rec => (isRec(v) ? v : shapeError(path, 'expected an object'))
const oneOf = (v: unknown, path: string, allowed: readonly string[]): void => {
  if (typeof v !== 'string' || !allowed.includes(v)) shapeError(path, `expected one of ${allowed.join(', ')}`)
}

/** CW-300 TYPE-01 포트 칸(모두 선택). 단위 이름은 글자이기만 하면 된다 — 표에 없는 단위는 "모름"(막지 않음, units.ts). */
const PORT_TYPE_FIELDS = ['unit', 'shape', 'tags']
function checkTypeFields(port: Rec, path: string): void {
  if (port.unit !== undefined) text(port.unit, `${path}.unit`)
  if (port.shape !== undefined) oneOf(port.shape, `${path}.shape`, VALUE_SHAPES)
  if (port.tags !== undefined) list(port.tags, `${path}.tags`).forEach((t, i) => text(t, `${path}.tags[${i}]`))
}

function checkPort(value: unknown, path: string): void {
  const isInput = isRec(value) && value.direction === 'in'
  const port = isInput
    ? fields(value, path, ['id', 'label', 'domain', 'direction', 'accepts'], ['combine', ...PORT_TYPE_FIELDS])
    : fields(value, path, ['id', 'label', 'domain', 'direction'], PORT_TYPE_FIELDS)
  checkTypeFields(port, path)
  text(port.id, `${path}.id`)
  text(port.label, `${path}.label`)
  oneOf(port.domain, `${path}.domain`, DOMAINS)
  oneOf(port.direction, `${path}.direction`, ['in', 'out'])
  if (!isInput) return
  oneOf(port.accepts, `${path}.accepts`, ['single', 'multi'])
  if (port.combine !== undefined) oneOf(port.combine, `${path}.combine`, ['control-sum', 'control-max', 'control-priority', 'event-merge', 'audio-sum', 'image-layers'])
}

function checkNode(value: unknown, path: string): void {
  const node = fields(value, path, ['id', 'kind', 'label', 'mock', 'ports', 'params'], ['feedthrough', 'delay', 'material', 'external', 'mapping', 'state', 'effects', 'tags', 'code', 'js', 'wek', 'blend'])
  if (node.tags !== undefined) list(node.tags, `${path}.tags`).forEach((t, i) => text(t, `${path}.tags[${i}]`))
  if (node.code !== undefined) {
    const c = fields(node.code, `${path}.code`, ['lang', 'source'], [])
    oneOf(c.lang, `${path}.code.lang`, ['expr'])
    const src = text(c.source, `${path}.code.source`)
    if (src.length > MAX_SOURCE) shapeError(`${path}.code.source`, `longer than ${MAX_SOURCE}`)
    // 식이 틀려도 저장은 막지 않는다(TYPE-01 "저장은 막지 않음") — 계산할 때 0 + 이유
  }
  if (node.js !== undefined) {
    const j = fields(node.js, `${path}.js`, ['source'], [])
    const src = text(j.source, `${path}.js.source`)
    if (src.length > JS_BOX.maxSource) shapeError(`${path}.js.source`, `longer than ${JS_BOX.maxSource}`)
    if (node.kind !== 'mapper' || node.code !== undefined) shapeError(`${path}.js`, 'only on a mapper node without code')
  }
  if (node.wek !== undefined) { const bad = node.kind === 'mapper' && node.code === undefined && node.js === undefined ? wekProblem(node.wek) : 'only on a mapper node without code/js'; if (bad) shapeError(`${path}.wek`, bad) }
  if (node.blend !== undefined) { const bad = node.kind === 'visual' ? blendProblem(node.blend) : 'only on a visual node'; if (bad) shapeError(`${path}.blend`, bad) }
  if (node.effects !== undefined) list(node.effects, `${path}.effects`).forEach((e, i) => oneOf(e, `${path}.effects[${i}]`, EFFECT_KINDS))
  if (node.state !== undefined) list(node.state, `${path}.state`).forEach((item, i) => {
    const at = `${path}.state[${i}]`, slot = fields(item, at, ['id', 'label', 'shape', 'version'], ['unit'])
    text(slot.id, `${at}.id`); text(slot.label, `${at}.label`); oneOf(slot.shape, `${at}.shape`, [...VALUE_SHAPES, 'opaque'])
    if (!Number.isInteger(slot.version) || (slot.version as number) < 0) shapeError(`${at}.version`, 'expected a non-negative integer')
    if (slot.unit !== undefined) text(slot.unit, `${at}.unit`)
  })
  if (node.external !== undefined) {
    const at = `${path}.external`, b = record(node.external, at)
    oneOf(b.program, `${at}.program`, ['td', 'blender', 'ableton', 'max', 'td-par', 'midi', 'mic', 'pd'])
    const e = b.program === 'td' || b.program === 'pd' ? fields(b, at, ['program', 'path', 'chan'], b.program === 'pd' ? ['expect', 'events'] : ['expect']) : fields(b, at, ['program', 'path', 'par', 'label'], ['expect'])
    for (const k of Object.keys(e)) if (k !== 'expect') text(e[k], `${at}.${k}`)
    if (e.expect !== undefined) { const x = fields(e.expect, `${at}.expect`, [], ['uid', 'type', 'family', 'valueType']); for (const k of Object.keys(x)) text(x[k], `${at}.expect.${k}`) } // I119-B
  }
  if (node.mapping !== undefined) checkRouteSettings(record(node.mapping, `${path}.mapping`), `${path}.mapping`, false)
  if (node.material !== undefined) {
    const at = `${path}.material`
    if (record(node.material, at).kind === 'recording') {
      const m = fields(node.material, at, ['kind', 'rec', 'sourceId', 'sourceName'])
      const rec = fields(m.rec, `${at}.rec`, ['spec', 'samples', 'gaps', 'dropped'])
      const spec = fields(rec.spec, `${at}.rec.spec`, ['id', 'label', 'min', 'max', 'gapAfter'], ['unit'])
      text(spec.id, `${at}.rec.spec.id`); text(spec.label, `${at}.rec.spec.label`)
      if (spec.unit !== undefined) text(spec.unit, `${at}.rec.spec.unit`)
      const lo = finite(spec.min, `${at}.rec.spec.min`), hi = finite(spec.max, `${at}.rec.spec.max`)
      if (!(hi > lo)) shapeError(`${at}.rec.spec`, 'expected min < max')
      if (!(finite(spec.gapAfter, `${at}.rec.spec.gapAfter`) > 0)) shapeError(`${at}.rec.spec.gapAfter`, 'expected a positive number')
      const samples = list(rec.samples, `${at}.rec.samples`)
      if (samples.length > 4000) shapeError(`${at}.rec.samples`, 'expected at most 4000 samples')
      let last = -Infinity
      samples.forEach((item, i) => {
        const x = fields(item, `${at}.rec.samples[${i}]`, ['device', 'receivedMs', 'value'])
        const d = fields(x.device, `${at}.rec.samples[${i}].device`, ['clock', 'value', 'epoch'])
        oneOf(d.clock, `${at}.rec.samples[${i}].device.clock`, ['monotonic'])
        const t = finite(d.value, `${at}.rec.samples[${i}].device.value`); finite(d.epoch, `${at}.rec.samples[${i}].device.epoch`)
        if (t <= last) shapeError(`${at}.rec.samples[${i}]`, 'expected increasing times'); last = t
        finite(x.receivedMs, `${at}.rec.samples[${i}].receivedMs`); finite(x.value, `${at}.rec.samples[${i}].value`)
      })
      list(rec.gaps, `${at}.rec.gaps`).forEach((g, i) => { const a = list(g, `${at}.rec.gaps[${i}]`); if (a.length !== 2) shapeError(`${at}.rec.gaps[${i}]`, 'expected [from, to]'); finite(a[0], `${at}.rec.gaps[${i}][0]`); finite(a[1], `${at}.rec.gaps[${i}][1]`) })
      finite(rec.dropped, `${at}.rec.dropped`)
      text(m.sourceId, `${at}.sourceId`); text(m.sourceName, `${at}.sourceName`)
    } else if (record(node.material, at).kind === 'notes') {
      const m = fields(node.material, at, ['kind', 'notes', 'lengthBeats', 'tempo', 'sourceId', 'sourceName'])
      const len = finite(m.lengthBeats, `${at}.lengthBeats`), tempo = finite(m.tempo, `${at}.tempo`)
      if (!(len > 0 && len <= 4096)) shapeError(`${at}.lengthBeats`, 'expected 0..4096 beats')
      if (!(tempo >= 20 && tempo <= 999)) shapeError(`${at}.tempo`, 'expected 20..999 BPM')
      const notes = list(m.notes, `${at}.notes`)
      if (notes.length > 2048) shapeError(`${at}.notes`, 'expected at most 2048 notes')
      notes.forEach((item, i) => {
        const n = fields(item, `${at}.notes[${i}]`, ['pitch', 'start', 'duration', 'velocity', 'probability', 'mute'])
        const pitch = finite(n.pitch, `${at}.notes[${i}].pitch`), start = finite(n.start, `${at}.notes[${i}].start`)
        if (!Number.isInteger(pitch) || pitch < 0 || pitch > 127) shapeError(`${at}.notes[${i}].pitch`, 'expected 0..127')
        if (start < 0 || start > len) shapeError(`${at}.notes[${i}].start`, 'expected inside the clip')
        if (!(finite(n.duration, `${at}.notes[${i}].duration`) > 0)) shapeError(`${at}.notes[${i}].duration`, 'expected a positive number')
        const v = finite(n.velocity, `${at}.notes[${i}].velocity`), pr = finite(n.probability, `${at}.notes[${i}].probability`)
        if (v < 0 || v > 127) shapeError(`${at}.notes[${i}].velocity`, 'expected 0..127')
        if (pr < 0 || pr > 1) shapeError(`${at}.notes[${i}].probability`, 'expected 0..1')
        if (typeof n.mute !== 'boolean') shapeError(`${at}.notes[${i}].mute`, 'expected a boolean')
      })
      text(m.sourceId, `${at}.sourceId`)
      text(m.sourceName, `${at}.sourceName`)
    } else {
    const m = fields(node.material, at, ['kind', 'samples', 'rate', 'sourceId', 'sourceName'])
    oneOf(m.kind, `${at}.kind`, ['motion'])
    const samples = list(m.samples, `${at}.samples`)
    if (samples.length < 2 || samples.length > 4000) shapeError(`${at}.samples`, 'expected 2..4000 samples')
    samples.forEach((v, i) => { if (finite(v, `${at}.samples[${i}]`) < 0) shapeError(`${at}.samples[${i}]`, 'expected a non-negative number') })
    if (!(finite(m.rate, `${at}.rate`) > 0)) shapeError(`${at}.rate`, 'expected a positive number')
    text(m.sourceId, `${at}.sourceId`)
    text(m.sourceName, `${at}.sourceName`)
    }
  }
  text(node.id, `${path}.id`)
  oneOf(node.kind, `${path}.kind`, NODE_KINDS)
  text(node.label, `${path}.label`)
  if (typeof node.mock !== 'boolean') shapeError(`${path}.mock`, 'expected a boolean')
  list(node.ports, `${path}.ports`).forEach((port, i) => checkPort(port, `${path}.ports[${i}]`))
  list(node.params, `${path}.params`).forEach((item, i) => {
    const at = `${path}.params[${i}]`
    const param = fields(item, at, ['id', 'label', 'base', 'min', 'max'], ['unit'])
    text(param.id, `${at}.id`)
    text(param.label, `${at}.label`)
    for (const key of ['base', 'min', 'max']) finite(param[key], `${at}.${key}`)
    if (param.unit !== undefined) text(param.unit, `${at}.unit`)
  })
  if (node.feedthrough !== undefined) {
    list(node.feedthrough, `${path}.feedthrough`).forEach((item, i) => {
      const at = `${path}.feedthrough[${i}]`
      const pair = list(item, at)
      if (pair.length !== 2) shapeError(at, 'expected [inputPortId, outputPortId]')
      text(pair[0], `${at}[0]`)
      text(pair[1], `${at}[1]`)
    })
  }
  if (node.delay !== undefined) {
    const delay = fields(node.delay, `${path}.delay`, ['amount', 'unit'])
    finite(delay.amount, `${path}.delay.amount`)
    oneOf(delay.unit, `${path}.delay.unit`, DELAY_UNITS)
  }
}

function checkEndpoint(value: unknown, path: string): void {
  const end = fields(value, path, ['nodeId', 'portId'])
  text(end.nodeId, `${path}.nodeId`)
  text(end.portId, `${path}.portId`)
}

/** 잇기 설정의 정확한 모양(v2 links.routes[i]와 v3 mapping 노드가 함께 씀). 규칙(범위·곡선)은 validateProject. */
function checkRouteSettings(r: Rec, at: string, withEnds: boolean): void {
  const core = ['inMin', 'inMax', 'outMin', 'outMax', 'round', 'on']
  fields(r, at, withEnds ? ['id', 'from', 'to', ...core] : core, ['curve', 'smooth', 'novelty', 'group'])
  if (withEnds) {
    text(r.id, `${at}.id`)
    const from = fields(r.from, `${at}.from`, ['path', 'chan']); text(from.path, `${at}.from.path`); text(from.chan, `${at}.from.chan`)
    const to = fields(r.to, `${at}.to`, ['path', 'par', 'label']); text(to.path, `${at}.to.path`); text(to.par, `${at}.to.par`); text(to.label, `${at}.to.label`)
  }
  for (const k of ['inMin', 'inMax', 'outMin', 'outMax']) finite(r[k], `${at}.${k}`)
  if (typeof r.round !== 'boolean' || typeof r.on !== 'boolean') shapeError(at, 'round and on must be true or false')
  if (r.curve !== undefined) list(r.curve, `${at}.curve`).forEach((pt, j) => list(pt, `${at}.curve[${j}]`).forEach((v, k) => finite(v, `${at}.curve[${j}][${k}]`)))
  if (r.smooth !== undefined) finite(r.smooth, `${at}.smooth`)
  if (r.novelty !== undefined) finite(r.novelty, `${at}.novelty`)
  if (r.group !== undefined) text(r.group, `${at}.group`)
}

function checkPictureSettings(value: unknown, at: string): void {
  const mix = fields(value, at, ['mode', 'front', 'top', 'blend', 'opacity'])
  oneOf(mix.mode, `${at}.mode`, ['front', 'layer'])
  oneOf(mix.front, `${at}.front`, ['td', 'blender'])
  oneOf(mix.top, `${at}.top`, ['td', 'blender'])
  text(mix.blend, `${at}.blend`)
  finite(mix.opacity, `${at}.opacity`)
}

/**
 * 모양 검사 + 옛 판 옮기기. v2(외부 잇기가 links 칸)는 v3(외부 잇기가 그래프의 노드·연결)으로 바꿔 돌려준다(UCR-FORMAT-Q).
 * 들어온 글(원래 파일)은 바꾸지 않는다 — 새 객체를 만든다.
 */
function checkShape(data: unknown): Project {
  if (!isRec(data)) return shapeError('$', 'project root must be an object')
  if (data.schemaVersion !== 2 && data.schemaVersion !== 3) {
    throw formatError('unsupported-schema', `Unsupported schemaVersion ${String(JSON.stringify(data.schemaVersion))}; expected 3 (or 2, migrated).`)
  }
  const v2 = data.schemaVersion === 2
  const root = fields(data, '$', ['schemaVersion', 'id', 'name', 'composition', 'layout'], v2 ? ['links'] : ['pictures', 'timing', 'music', 'timeline', 'external'])
  text(root.id, '$.id')
  text(root.name, '$.name')
  const comp = fields(root.composition, '$.composition', ['nodes', 'nodeOrder', 'edges', 'edgeOrder'])
  for (const [id, node] of Object.entries(record(comp.nodes, '$.composition.nodes'))) {
    checkNode(node, `$.composition.nodes.${id}`)
  }
  list(comp.nodeOrder, '$.composition.nodeOrder').forEach((id, i) => text(id, `$.composition.nodeOrder[${i}]`))
  for (const [id, item] of Object.entries(record(comp.edges, '$.composition.edges'))) {
    const at = `$.composition.edges.${id}`
    const edge = fields(item, at, ['id', 'source', 'target'], ['layer'])
    text(edge.id, `${at}.id`)
    if (edge.layer !== undefined) { const bad = layerProblem(edge.layer); if (bad) shapeError(`${at}.layer`, bad) }
    checkEndpoint(edge.source, `${at}.source`)
    checkEndpoint(edge.target, `${at}.target`)
  }
  list(comp.edgeOrder, '$.composition.edgeOrder').forEach((id, i) => text(id, `$.composition.edgeOrder[${i}]`))
  const layout = fields(root.layout, '$.layout', ['nodes'])
  for (const [id, item] of Object.entries(record(layout.nodes, '$.layout.nodes'))) {
    const at = `$.layout.nodes.${id}`
    const pos = fields(item, at, ['x', 'y'])
    finite(pos.x, `${at}.x`)
    finite(pos.y, `${at}.y`)
  }
  if (v2 && root.links !== undefined) {
    // COMBINE-01 v2: exact shape here, rules (counts, ranges, names) in validateProject after migration
    const links = fields(root.links, '$.links', ['routes', 'mix', 'blenderToTd'])
    list(links.routes, '$.links.routes').forEach((item, i) => checkRouteSettings(record(item, `$.links.routes[${i}]`), `$.links.routes[${i}]`, true))
    checkPictureSettings(links.mix, '$.links.mix')
    if (typeof links.blenderToTd !== 'boolean') shapeError('$.links.blenderToTd', 'expected true or false')
  }
  if (!v2 && root.pictures !== undefined) {
    const pictures = fields(root.pictures, '$.pictures', ['mix', 'blenderToTd'])
    checkPictureSettings(pictures.mix, '$.pictures.mix')
    if (typeof pictures.blenderToTd !== 'boolean') shapeError('$.pictures.blenderToTd', 'expected true or false')
  }
  if (!v2 && root.timing !== undefined) {
    const t = fields(root.timing, '$.timing', ['on', 'bpm', 'beatsPerBar'])
    if (typeof t.on !== 'boolean') shapeError('$.timing.on', 'expected true or false')
    if (typeof t.bpm !== 'number' || !Number.isFinite(t.bpm) || t.bpm < 20 || t.bpm > 400) shapeError('$.timing.bpm', 'expected 20..400')
    if (typeof t.beatsPerBar !== 'number' || !Number.isInteger(t.beatsPerBar) || t.beatsPerBar < 1 || t.beatsPerBar > 32) shapeError('$.timing.beatsPerBar', 'expected an integer 1..32')
  }
  if (!v2 && root.music !== undefined) {
    const problems = [...musicProblems(root.music), ...musicPdProblems(root.music)]
    if (problems.length) shapeError('$.music', problems.slice(0, 5).join(' · '))
  }
  if (!v2 && root.timeline !== undefined) { const bad = timelineProblem(root.timeline); if (bad) shapeError('$.timeline', bad) }
  if (!v2 && root.external !== undefined) { const bad = extStateProblem(root.external); if (bad) shapeError('$.external', bad) } // EXT-STATE-01
  if (!v2) return data as unknown as Project
  // v2 → v3: 같은 내용, 잇기만 그래프로(새 객체)
  const { links, ...rest } = JSON.parse(JSON.stringify(data)) as Record<string, unknown> & { links?: ExternalLinks }
  const project = { ...rest, schemaVersion: 3 } as unknown as Project
  if (links) {
    for (const r of links.routes) if (hasOwnKey(project.composition.nodes, r.id)) throw formatError('invalid-document', `v2 → v3: route id ${JSON.stringify(r.id).slice(0, 80)} clashes with a node id`)
    const clash = v2Clash(project, links)
    if (clash) throw formatError('invalid-document', `v2 → v3: ${clash} — 원래 파일은 그대로예요. 그 이름을 바꾼 뒤 다시 열어 주세요`)
    migrateLinksIntoGraph(project, links)
  }
  return project
}
const hasOwnKey = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k)

/**
 * CW-202: v2 잇기를 그래프로 옮길 때 새로 생기는 이름(잇기 노드·외부 노드·연결 id)이 사람이 만든 노드·연결과 겹치는지.
 * 전에는 겹치면 "순서에 반복된 ID"·"포트가 없음" 같은 안쪽 말로만 거절됐다. 같은 TD 채널을 두 잇기가 함께 쓰는 것은 겹침이 아니다(뜻대로 한 노드).
 */
function v2Clash(project: Project, links: ExternalLinks): string | null {
  const userNodes = new Set(Object.keys(project.composition.nodes)), userEdges = new Set(Object.keys(project.composition.edges))
  const routeIds = new Set<string>(), ext = new Set<string>()
  for (const r of links.routes) {
    if (routeIds.has(r.id)) return `잇기 이름 ${JSON.stringify(r.id).slice(0, 80)}이 두 번 있어요`
    routeIds.add(r.id)
    for (const b of [{ program: 'td', path: r.from.path, chan: r.from.chan }, { program: 'blender', path: r.to.path, par: r.to.par, label: r.to.label }] as const) {
      const id = externalNodeId(b)
      if (userNodes.has(id)) return `잇기 ${JSON.stringify(r.id).slice(0, 80)}가 만들 외부 노드 이름 ${id}을 이미 다른 노드가 쓰고 있어요`
      ext.add(id)
    }
    const e = routeEdgeIds(r.id)
    for (const id of [e.in, e.out]) if (userEdges.has(id)) return `잇기 ${JSON.stringify(r.id).slice(0, 80)}가 만들 연결 이름 ${JSON.stringify(id).slice(0, 80)}을 이미 다른 연결이 쓰고 있어요`
  }
  for (const id of routeIds) if (ext.has(id)) return `잇기 이름 ${JSON.stringify(id).slice(0, 80)}이 다른 잇기의 외부 노드 이름과 같아요`
  return null
}

/** Full guard chain: plain JSON, exact shape (unknown fields rejected), then semantic validation. */
export function inspectProject(data: unknown): Project {
  checkJson(data, '$', 0)
  const project = checkShape(data)
  let issues: { code: string; message: string }[]
  try {
    issues = validateProject(project)
  } catch (error) {
    throw formatError('invalid-document', `Project validation failed: ${String(error)}`)
  }
  if (issues.length > 0) {
    throw formatError('invalid-document', issues.slice(0, 5).map((i) => `${i.code}: ${i.message}`).join('; '))
  }
  return project
}

/** Serializes a valid project as canonical JSON. Throws ProjectFormatException for invalid input. */
export function serializeProject(project: Project): string {
  const output = JSON.stringify(inspectProject(project), null, 2)
  // 열기(parseProject)와 같은 기준: 글자 수와 바이트(UTF-8) 둘 다. 전에는 글자 수만 봐서 한글이 많은 작품은 저장은 되고 다시 열리지 않았다(CW-200).
  if (output.length > MAX_PROJECT_BYTES || new TextEncoder().encode(output).byteLength > MAX_PROJECT_BYTES) throw formatError('too-large', 'Serialized project exceeds the size limit.')
  return output
}

/**
 * Parses untrusted project text without throwing. The result is a fresh frozen document; loading it
 * into a store is a replacement, not an undoable edit.
 */
export function parseProject(text: string): ParseProjectResult {
  try {
    if (typeof text !== 'string') throw formatError('invalid-input', 'Project file content must be text.')
    if (text.length > MAX_PROJECT_BYTES || new TextEncoder().encode(text).byteLength > MAX_PROJECT_BYTES) {
      throw formatError('too-large', `Project files are limited to ${MAX_PROJECT_BYTES} bytes.`)
    }
    let data: unknown
    try {
      data = JSON.parse(text)
    } catch (error) {
      throw formatError('invalid-json', `Not valid JSON: ${error instanceof Error ? error.message : String(error)}`)
    }
    return { ok: true, document: freeze(inspectProject(data), true) }
  } catch (error) {
    const failure: ProjectFormatError =
      error instanceof ProjectFormatException
        ? { code: error.code, message: error.message }
        : { code: 'invalid-document', message: `Project could not be read: ${String(error)}` }
    return { ok: false, error: freeze(failure) }
  }
}
