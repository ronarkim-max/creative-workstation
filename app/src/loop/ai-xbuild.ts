/**
 * AI-XBUILD-01 (사용자 2026-11-18 22:57 "우리 앱 안에 있는 블렌더랑 터디랑 맥스를 다 합쳐서 작품을 만들 수 있게 … 내가 클로드한테 명령을 하면은
 * 맥스랑 블렌더랑 터디랑 다 연결이 된 작품을 만드는 거야"): AI 답 한 개에 앱 안 노드(기존 planWorld가 검사)와 함께
 * 세 프로그램을 **짓는** 단계를 담는다. 이 파일은 순수(화면·다리 없음) — 모양 검사·AI 설명·잘라 내기만. 실행은 app/ai-xbuild-run.ts.
 *
 *   {"blender": {"edits": [<구조 편집>…], "beat": {"track": "kick|hat|bass", "min": 0.05, "max": 0.95}, "toSound": {"param": "index", "min": 1, "max": 12}}}
 *       → 앱 안 Blender(내장 실행기)에 기본 장면(솔라펑크: 물체 Branches · GN CW_Branches · 입력 Spread · 면적 출력)을 열고 그 위에 구조 편집(BLEND-ALL-01 13종)을 짓는다.
 *         음악 박 → Spread, 평가된 면적 → 음악 FM 값(앱 소리). 편집은 모양 검사만 여기서(장면에 정말 있는지는 사이드카가 답함).
 *   {"td": {"ops": [{"name", "type", "inputs"?: [이 조각 안 이름], "pars"?: [{"name", "value"} | {"name", "expr"}]}…], "root": "<TOP 이름>", "listen": ["sound", …]}}
 *       → TouchDesigner의 우리 /cw_plugged 안에만 새 조각을 만들어 결과 앞에 꽂는다(기존 꽂기 — 사람이 만든 노드는 건드리지 않음 · 빼기 = 실행 취소).
 *         listen = 앱 → TD로 계속 보낼 신호(TD 안에서는 op('/cw_probe/<이름>')['<이름>']로 읽음).
 *   {"max": {"name", "listen": "<신호>", "input": "<물체>", "objects": [{"name", "type", "args"}…], "links": [{"from", "outlet", "to", "inlet"}…]}}
 *       → Max MCP(사용자가 깐 maxmsp-mcp)로 지금 열린 MCP 패치에 ai_<표시>_ 이름 물체·선만 짓는다. 앱이 [udpreceive] → [route /cw/<신호>]를 앞에 붙이고
 *         그 신호를 Max 쪽 포트로도 보낸다(같은 신호를 TD와 Max가 함께 받음). 되돌리기 = 그 이름 물체만 지우기(MCP-UNDO-01).
 *   {"pd": {"statements": ["obj 20 20 r cw_area", "obj 20 50 osc~", …, "connect 0 0 1 0"], "area": {"name": "cw_area", "min": 110, "max": 880}}}
 *       → PD-LITE-01(사용자 2026-11-19 22:13): 앱 안 Pure Data(libpd wasm) — 새 'Pd · AI' 트랙의 패치(FUDI 글)로 작품에 들어감(앱 안 노드와 같은 실행 취소 한 칸).
 *         그 트랙 소리는 앱 믹스로(dac~). 트랙 음표 → [r cw_pitch]·[r cw_vel]·[r cw_gate]. area = Blender 단계가 있으면 평가 면적 → 그 [r 이름](연주 값).
 * TD·Max 쓰기는 MCP 허브(desktop/mcp-hub.cjs) — AI가 쓴 코드를 실행하지 않는다: AI는 **선언형 목록**만 내고, 데스크톱이 다시 검사해
 * 사람이 검토한 고정 틀(TD 파이썬 틀 · Max 구조 도구 순서)로 바꿔 보낸다(렌더러는 코드를 못 보냄 — 기존 안전 경계). TD MCP를 못 쓰면 기존 TD 다리 꽂기로.
 * 이어지지 않은 앱의 단계는 짓지 않고 이유를 남긴다(지어내지 않음 · 나머지는 짓는다).
 */
import { isStructEdit, structProblem, type StructEdit } from '../model/blend-struct.ts'
import { pdProblems, PD_RECEIVE_NAME } from '../model/music-pd.ts'
import { SIGNAL_ORDER, type SignalChannel } from './stream.ts'

export type XApp = 'blender' | 'td' | 'max' | 'pd'
export const XAPP_NAMES: Record<XApp, string> = { blender: 'Blender(앱 안)', td: 'TouchDesigner', max: 'Max', pd: 'Pure Data(앱 안)' }
/** 이어졌는지 — Pd는 앱 안(늘 있음)이라 빠지면 true */
export type XReady = Record<Exclude<XApp, 'pd'>, boolean> & { pd?: boolean; /** PICK-APPS-01(사용자 11-21 14:31 "맥스를 쓰라고 선택 안 했는데 맥스가 연결이 안 됐네 … 왜 하는 거야"): 사람이 빼기로 고른 앱 — AI에게 아예 안 보이고 카드에도 안 나옴 */ off?: readonly XApp[] }
export interface XBlender { edits: StructEdit[]; beat: { track: 'kick' | 'hat' | 'bass'; min: number; max: number } | null; toSound: { param: 'index' | 'ratio'; min: number; max: number } | null }
export interface XTdOp { name: string; type: string; family: 'TOP' | 'CHOP' | 'SOP'; inputs: string[]; pars: ({ name: string; value: number | string | boolean } | { name: string; expr: string })[] }
export interface XTd { ops: XTdOp[]; root: string; listen: SignalChannel[] }
export interface XMaxObj { name: string; type: string; args: (number | string)[] }
export interface XMax { name: string; listen: SignalChannel; input: string; objects: XMaxObj[]; links: { from: string; outlet: number; to: string; inlet: number }[] }
export interface XPd { statements: string[]; area: { name: string; min: number; max: number } | null }
export interface XBuild { blender: XBlender | null; td: XTd | null; max: XMax | null; pd?: XPd | null }
export interface XProblem { app: XApp; text: string }
export const EMPTY_XBUILD: XBuild = { blender: null, td: null, max: null }
export const hasXBuild = (x: XBuild) => !!(x.blender || x.td || x.max || x.pd)

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const NAME = /^[A-Za-z][A-Za-z0-9_]{0,40}$/
/** 데스크톱 RISKY_EXPR·TD _safe_expr와 같은 뜻의 앞단 거르기(최종 판단은 데스크톱·TD) */
const RISKY = /(__|\bimport\b|\bexec\b|\beval\b|\bopen\s*\(|\bcompile\b|\bglobals\b|\blocals\b|\bgetattr\b|\bsetattr\b|\bos\s*\.|\bsys\s*\.|\bsubprocess\b|\bsocket\b|\.run\s*\(|\bmod\s*\(|\bui\s*\.|\bproject\s*\.)/
const channel = (v: unknown): v is SignalChannel => typeof v === 'string' && (SIGNAL_ORDER as readonly string[]).includes(v)
const familyOf = (type: string): XTdOp['family'] | null => (/TOP$/.test(type) ? 'TOP' : /CHOP$/.test(type) ? 'CHOP' : /SOP$/.test(type) ? 'SOP' : null)

/** 답에서 짓기 단계(blender·td·max)를 떼어 내고 나머지 단계(앱 안)는 그대로 돌려준다. 답이 JSON이 아니면 손대지 않음. */
export function splitXBuild(raw: string): { rest: string; spec: XBuild; problems: XProblem[]; found: boolean } {
  let answer: unknown
  try { answer = JSON.parse(raw) } catch { return { rest: raw, spec: EMPTY_XBUILD, problems: [], found: false } }
  if (!isObj(answer) || !Array.isArray(answer.steps)) return { rest: raw, spec: EMPTY_XBUILD, problems: [], found: false }
  const spec: XBuild = { blender: null, td: null, max: null }, problems: XProblem[] = [], rest: unknown[] = []
  let found = false
  for (const step of answer.steps) {
    if (isObj(step) && isObj(step.blender)) { found = true; const r = blenderSpec(step.blender); if (typeof r === 'string') problems.push({ app: 'blender', text: r }); else spec.blender = r; continue }
    if (isObj(step) && isObj(step.td)) { found = true; const r = tdSpec(step.td); if (typeof r === 'string') problems.push({ app: 'td', text: r }); else spec.td = r; continue }
    if (isObj(step) && isObj(step.max)) { found = true; const r = maxSpec(step.max); if (typeof r === 'string') problems.push({ app: 'max', text: r }); else spec.max = r; continue }
    if (isObj(step) && isObj(step.pd)) { found = true; const r = pdSpec(step.pd); if (typeof r === 'string') problems.push({ app: 'pd', text: r }); else spec.pd = r; continue }
    rest.push(step)
  }
  return { rest: found ? JSON.stringify({ ...answer, steps: rest }) : raw, spec, problems, found }
}

function range(v: unknown, lo: number, hi: number): { min: number; max: number } | null {
  if (!isObj(v) || !fin(v.min) || !fin(v.max) || v.min < lo || v.max > hi || v.min >= v.max) return null
  return { min: v.min, max: v.max }
}

export function blenderSpec(b: Record<string, unknown>): XBlender | string {
  const raw = b.edits ?? []
  if (!Array.isArray(raw) || raw.length > 16) return 'blender.edits는 구조 편집 0~16개 목록이에요'
  const edits: StructEdit[] = []
  for (const [i, e] of raw.entries()) {
    if (!isStructEdit(e)) return `blender.edits ${i + 1}번째: 아는 구조 편집이 아니에요(op: node-add·mod-add·obj-add·set-material·set-hidden·set-parent·node-setting·node-mute 등)`
    if (e.op === 'node-remove' || e.op === 'obj-remove' || e.op === 'mod-remove') return `blender.edits ${i + 1}번째: 처음 짓기에서는 빼기(${e.op})를 하지 않아요`
    const bad = structProblem(e); if (bad) return `blender.edits ${i + 1}번째: ${bad}`
    edits.push(e)
  }
  let beat: XBlender['beat'] = null, toSound: XBlender['toSound'] = null
  if (b.beat !== undefined) {
    const r = isObj(b.beat) ? range(b.beat, 0, 1) : null, track = isObj(b.beat) ? b.beat.track : null
    if (!r || (track !== 'kick' && track !== 'hat' && track !== 'bass')) return 'blender.beat는 {"track": "kick|hat|bass", "min", "max"}(0..1, min < max)'
    beat = { track, ...r }
  }
  if (b.toSound !== undefined) {
    const p = isObj(b.toSound) ? b.toSound.param : null, r = isObj(b.toSound) ? range(b.toSound, 0, p === 'ratio' ? 16 : 20) : null
    if (!r || (p !== 'index' && p !== 'ratio')) return 'blender.toSound는 {"param": "index|ratio", "min", "max"}(min < max)'
    toSound = { param: p, ...r }
  }
  return { edits, beat, toSound }
}

export function tdSpec(t: Record<string, unknown>): XTd | string {
  if (!Array.isArray(t.ops) || t.ops.length < 1 || t.ops.length > 24) return 'td.ops는 단계 1~24개 목록이에요'
  const ops: XTdOp[] = [], names = new Set<string>()
  for (const [i, o] of t.ops.entries()) {
    if (!isObj(o) || typeof o.name !== 'string' || !NAME.test(o.name)) return `td.ops ${i + 1}번째: name은 영문으로 시작하는 짧은 이름`
    if (names.has(o.name)) return `td.ops ${i + 1}번째: 이름 '${o.name}'이 겹쳐요`
    const type = typeof o.type === 'string' && /^[a-z][A-Za-z0-9]{1,40}$/.test(o.type) ? o.type : '', family = familyOf(type)
    if (!family) return `td.ops ${i + 1}번째(${o.name}): type은 TOP·CHOP·SOP 종류 이름(예: noiseTOP, levelTOP, lfoCHOP)`
    const inputs = o.inputs ?? []
    if (!Array.isArray(inputs) || inputs.length > 4 || !inputs.every((x) => typeof x === 'string' && names.has(x))) return `td.ops ${i + 1}번째(${o.name}): inputs는 이 조각 안에서 **앞에 나온** 단계 이름만`
    const pars: XTdOp['pars'] = []
    for (const p of (Array.isArray(o.pars) ? o.pars : []).slice(0, 24)) {
      if (!isObj(p) || typeof p.name !== 'string' || !/^\w{1,40}$/.test(p.name)) return `td.ops ${i + 1}번째(${o.name}): pars의 name이 없어요`
      if (typeof p.expr === 'string') { if (p.expr.length > 300 || RISKY.test(p.expr)) return `td.ops ${i + 1}번째(${o.name}).${p.name}: 쓸 수 없는 식이에요`; pars.push({ name: p.name, expr: p.expr }); continue }
      if (!(fin(p.value) || typeof p.value === 'boolean' || (typeof p.value === 'string' && p.value.length <= 120))) return `td.ops ${i + 1}번째(${o.name}).${p.name}: value는 숫자·참거짓·짧은 글`
      pars.push({ name: p.name, value: p.value })
    }
    names.add(o.name); ops.push({ name: o.name, type, family, inputs: inputs as string[], pars })
  }
  const root = typeof t.root === 'string' ? t.root : ops[ops.length - 1]!.name, r = ops.find((o) => o.name === root)
  if (!r || r.family !== 'TOP') return 'td.root는 이 조각의 TOP(그림) 단계 이름이어야 해요'
  const listen = Array.isArray(t.listen) ? t.listen.filter(channel) : []
  return { ops, root, listen: [...new Set(listen)] }
}

/** Max에서 지을 수 있는 물체(데스크톱 mcpBuildAI가 같은 목록으로 다시 검사 — 렌더러를 믿지 않음) */
export const MAX_OBJ_TYPES = ['flonum', 'number', 'expr', 'scale', '*', '+', '-', '/', '%', 'abs', 'mtof', 'line~', 'cycle~', 'saw~', 'rect~', 'tri~', 'noise~', 'pink~', '*~', '+~', 'lores~', 'svf~', 'onepole~', 'clip~', 'tapin~', 'tapout~', 'dac~', 'peakamp~', 'change', 't', 'i', 'f', 'comment', 'message', 'slide', 'snapshot~', 'sig~'] as const
const MAX_ARG = /^[\w.$*+\-/<>=!&|()%~]{1,40}$/

export function maxSpec(m: Record<string, unknown>): XMax | string {
  const name = typeof m.name === 'string' ? m.name.trim().slice(0, 40) : ''
  if (!name) return 'max.name이 없어요'
  if (!channel(m.listen)) return `max.listen은 앱이 보내는 신호 이름 하나(${SIGNAL_ORDER.join('·')})`
  if (!Array.isArray(m.objects) || m.objects.length < 1 || m.objects.length > 40) return 'max.objects는 물체 1~40개 목록이에요'
  const objects: XMaxObj[] = [], names = new Set<string>()
  for (const [i, o] of m.objects.entries()) {
    if (!isObj(o) || typeof o.name !== 'string' || !NAME.test(o.name) || names.has(o.name)) return `max.objects ${i + 1}번째: name은 겹치지 않는 영문 이름`
    if (typeof o.type !== 'string' || !(MAX_OBJ_TYPES as readonly string[]).includes(o.type)) return `max.objects ${i + 1}번째(${o.name}): type은 ${MAX_OBJ_TYPES.join(' ')} 중 하나`
    const args = Array.isArray(o.args) ? o.args : []
    if (args.length > 12 || !args.every((a) => fin(a) || (typeof a === 'string' && MAX_ARG.test(a)))) return `max.objects ${i + 1}번째(${o.name}): args는 숫자·짧은 낱말 12개까지`
    names.add(o.name); objects.push({ name: o.name, type: o.type, args: args as (number | string)[] })
  }
  const links: XMax['links'] = []
  for (const [i, l] of (Array.isArray(m.links) ? m.links : []).slice(0, 80).entries()) {
    if (!isObj(l) || typeof l.from !== 'string' || typeof l.to !== 'string' || !names.has(l.from) || !names.has(l.to)) return `max.links ${i + 1}번째: from·to는 objects의 이름`
    const outlet = fin(l.outlet) ? l.outlet : 0, inlet = fin(l.inlet) ? l.inlet : 0
    if (!Number.isInteger(outlet) || !Number.isInteger(inlet) || outlet < 0 || inlet < 0 || outlet > 8 || inlet > 8) return `max.links ${i + 1}번째: outlet·inlet은 0..8`
    links.push({ from: l.from, outlet, to: l.to, inlet })
  }
  const input = typeof m.input === 'string' && names.has(m.input) ? m.input : objects[0]!.name
  return { name, listen: m.listen, input, objects, links }
}

export const PD_X_MAX_STATEMENTS = 400
/** Pd 단계 모양 — 패치 글 검사는 작품 검사와 같은 pdProblems(머리말·ASCII·크기·connect 모양) */
export function pdSpec(p: Record<string, unknown>): XPd | string {
  if (!Array.isArray(p.statements) || p.statements.length < 1 || p.statements.length > PD_X_MAX_STATEMENTS || !p.statements.every((x) => typeof x === 'string' && x.trim().length > 0)) return `pd.statements는 FUDI 문장(끝 ; 없이) 1~${PD_X_MAX_STATEMENTS}개 목록`
  const statements = (p.statements as string[]).map((x) => x.trim().replace(/;$/, ''))
  if (statements.some((x) => /^__/.test(x))) return 'pd.statements에는 __send·__dsp를 넣지 않아요(앱 안 Pd는 늘 켜져 있음 · 값은 area나 트랙 음표로)'
  const bad = pdProblems({ patch: statements.map((x) => `${x};`).join('\n') }, 'pd')
  if (bad.length) return bad.slice(0, 3).join(' · ')
  let area: XPd['area'] = null
  if (p.area !== undefined && p.area !== null) {
    const a = p.area
    if (!isObj(a) || typeof a.name !== 'string' || !PD_RECEIVE_NAME.test(a.name)) return 'pd.area는 {"name": "<[r 이름]>", "min", "max"}'
    const r = range(a, -1e6, 1e6)
    if (!r) return 'pd.area의 min·max는 수(min < max)'
    area = { name: a.name, ...r }
  }
  return { statements, area }
}

/** TD 조각 → 기존 꽂기(tdPlug)가 받는 모양. 경로는 우리 이름 공간 /cw_ai/<이름> — TD는 /cw_plugged 안에 다시 만든다 */
export function tdPlugOps(t: XTd): { root: string; ops: { path: string; name: string; type: string; family: XTdOp['family']; x: number; y: number; inputs: string[]; refs: string[]; pars: { name: string; label: string; value: number | string | boolean; mode: 'constant' | 'expression'; expr?: string }[] }[] } {
  const path = (n: string) => `/cw_ai/${n}`
  return {
    root: path(t.root),
    ops: t.ops.map((o, i) => ({
      path: path(o.name), name: o.name, type: o.type, family: o.family, x: 200 * i, y: 0, inputs: o.inputs.map(path), refs: [],
      pars: o.pars.map((p) => ('expr' in p ? { name: p.name, label: p.name, value: 0, mode: 'expression' as const, expr: p.expr } : { name: p.name, label: p.name, value: p.value, mode: 'constant' as const })),
    })),
  }
}

/** SPEED-SLIM-01: 지을 수 있는 앱의 단계 문법만 싣는다(이어지지 않았거나 사람이 뺀 앱의 긴 예시는 빼서 부름을 짧게 — 검사는 그대로) */
function pickSteps(all: Record<string, string>, keep: (app: string) => boolean): Record<string, string> {
  return Object.fromEntries(Object.entries(all).filter(([k]) => keep(k)))
}

/** AI에게 주는 짓기 문법 + 지금 이어진 앱(실제 능력대로 — 이어지지 않은 앱은 '짓지 못함'으로) */
export function describeXBuild(on: XReady, required: readonly XApp[] = []): { apps: { app: XApp; ready: boolean; note: string }[]; required: XApp[]; steps: Record<string, string>; rules: string[] } {
  const off = new Set(on.off ?? [])
  return {
    required: required.filter((a) => !off.has(a)),
    apps: ([
      { app: 'blender', ready: on.blender, note: on.blender ? '앱 안 Blender 실행기 있음 — 첫 짓기는 빈 장면(카메라·빛만)에서 시작: 물체·재질·Geometry Nodes를 직접 지음(blender_execute_code 또는 blender 단계)' : '앱 안 Blender 실행기가 없음(이 실행본·화면) — blender 단계는 짓지 못함' },
      { app: 'td', ready: on.td, note: on.td ? 'TouchDesigner 이어짐 — 우리 전용 /cw_ai_<표시> 안에만 새 단계를 지어 결과(out_picture) 앞에 이음' : 'TouchDesigner가 이어지지 않음 — td 단계는 짓지 못함(나머지는 지음)' },
      { app: 'max', ready: on.max, note: on.max ? 'Max가 이어짐 — Max MCP로 지금 열린 MCP 패치에 ai_ 이름 물체를 지음' : 'Max가 이어지지 않음(또는 MCP를 못 씀) — max 단계는 짓지 못함' },
      { app: 'pd', ready: on.pd ?? true, note: '앱 안 Pure Data(Pd 0.56 vanilla, libpd) — 새 트랙의 Pd 패치로 지음 · 소리는 앱 믹스로 · 파일·네트워크 물체(netsend·netreceive·pd~ 등)는 없음' },
    ] as { app: XApp; ready: boolean; note: string }[]).filter((a) => !off.has(a.app)),
    steps: pickSteps({
      blender: '{"blender": {"edits": [{"op": "obj-add", "kind": "uv-sphere|cube|ico-sphere|plane|cylinder|cone|empty", "name": "<이름>", "location": [x,y,z], "scale": [x,y,z]}, {"op": "mod-add", "object": "<물체>", "type": "WAVE|DISPLACE|SUBSURF|ARRAY|SIMPLE_DEFORM|CAST|SOLIDIFY|SMOOTH|TWIST…", "name": "<이름>", "props": {…}}, {"op": "set-hidden", "object": "Branches", "viewport": true, "render": true} …], "beat": {"track": "kick|hat|bass", "min": 0.05, "max": 0.95}, "toSound": {"param": "index", "min": 1, "max": 12}}} — 앱 안 Blender. beat = 음악 그 트랙의 박 → Spread · toSound = 평가 면적 → 음악 FM 베이스 값',
      td: '{"td": {"ops": [{"name": "n1", "type": "noiseTOP", "pars": [{"name": "amp", "expr": "op(\'/cw_probe/sound\')[\'sound\'] / 10"}]}, {"name": "lv", "type": "levelTOP", "inputs": ["n1"], "pars": [{"name": "brightness1", "value": 1.2}]}], "root": "lv", "listen": ["sound"]}} — TouchDesigner 새 조각(TOP으로 끝남). 앱 신호는 op(\'/cw_probe/<신호>\')[\'<신호>\']로 읽음',
      pd: '{"pd": {"statements": ["obj 20 20 r cw_area", "obj 20 50 osc~", "obj 20 80 *~ 0.1", "obj 20 110 dac~", "connect 0 0 1 0", "connect 1 0 2 0", "connect 2 0 3 0", "connect 2 0 3 1"], "area": {"name": "cw_area", "min": 110, "max": 880}}} — 앱 안 Pd 패치(FUDI: obj·msg·floatatom·connect <보내는 번호> <outlet> <받는 번호> <inlet>, 번호는 만든 순서 0부터). 트랙 음표는 [r cw_pitch]·[r cw_vel]·[r cw_gate]로 들어오고, area = Blender 평가 면적 → 그 [r 이름](min..max로)',
      max: '{"max": {"name": "<이름>", "listen": "sound", "input": "sc", "objects": [{"name": "sc", "type": "scale", "args": [0, 20, 110, 440]}, {"name": "osc", "type": "cycle~"}, {"name": "amp", "type": "*~", "args": [0.1]}, {"name": "out", "type": "dac~"}], "links": [{"from": "sc", "to": "osc"}, {"from": "osc", "to": "amp"}, {"from": "amp", "to": "out"}, {"from": "amp", "to": "out", "inlet": 1}]}} — Max 물체·선(앱이 받은 신호를 input 물체에 넣어 줌 · 물체 종류는 정해진 목록)',
    }, (a) => !off.has(a as XApp) && (a === 'pd' ? on.pd ?? true : !!on[a as Exclude<XApp, 'pd'>])),
    rules: [
      `앱이 TD·Max로 보낼 수 있는 신호: ${SIGNAL_ORDER.join(', ')} (sound = 결과에 이어진 첫 FM 소리의 변조 지수 0..20 · surface = 첫 3D 형태 출렁임 0..4 · swarm = 입자 정렬도 0..1) — 그 신호를 내는 앱 안 노드를 같이 지어야 값이 흐름`,
      '여러 프로그램을 쓰라는 요청이면 blender·td·max·pd 단계를 한 답에 함께 넣고, 서로 이어지게(앱 소리 → TD·Max 신호, 음악 박 → Blender, Blender 면적 → 앱 소리·Pd [r 이름], Pd 소리 → 앱 믹스) 짓기',
      '월드 타임라인(WORLD-TIME-01 — 앱의 시계 하나가 모든 프로그램에 감): TouchDesigner /cw_probe의 world_seconds·world_beat·world_bpm·world_playing(OSC /cw/world/…) · Max OSC /cw/world/seconds·beat·bpm·playing · Pure Data [r cw_time] [r cw_beat] [r cw_bpm] [r cw_play] · Blender는 장면 프레임이 따라감(키프레임 애니메이션이 같이 감) — 시간에 맞춰 움직일 것은 이 이름을 읽게 지음',
      '이어지지 않은 앱(ready: false)의 단계는 넣어도 짓지 못함 — 그 부분은 앱 안 계산으로 대신하거나 {"unable": 이유}',
      ...(off.size ? [`사람이 이번에 쓰지 않기로 고른 앱: ${[...off].map((a) => XAPP_NAMES[a]).join('·')} — 그 앱 단계는 넣지 말고, 말도 꺼내지 말 것(연결 안 됨이라고 하지 않음)`] : []),
      ...(required.length ? [`required에 있는 앱(${required.map((a) => XAPP_NAMES[a]).join('·')})은 요청이 부른 이어진 앱 — 그 앱의 짓기 단계({"${required.join('": …}·{"')}": …})를 꼭 넣기. {"send"}는 그 앱 안에 아무것도 짓지 않음(값 하나를 보낼 뿐)`] : []),
    ],
  }
}
