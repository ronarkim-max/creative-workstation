/**
 * AI-XBUILD-01 실행(사용자 2026-11-18 22:57 · 23:02): 시작 화면 첫 짓기의 답에 blender·td·max 단계가 있으면 —
 *  1) 앱 안 Blender(내장 실행기 — 사용자 결정 22:07 "우리 앱 안에 있는 블렌더로 전부"): 빈 장면(또는 붙인 장면)을 열고, 이을 Geometry Nodes 숫자 입력이 있으면 음악·잇기(박 → 그 입력 · 면적 → 음악 FM)와
 *     AI 구조 편집(되돌리기를 사이드카가 먼저 만듦)을 **앱 안 노드와 함께 한 명령**으로 넣는다 = 실행 취소 한 칸.
 *     바깥 Blender(Blender MCP)는 쓰지 않는다 — '따로 설치한 Blender도 쓰기'를 켰을 때만의 길(BLEND-ALL-01)이고 AI 짓기는 그 길을 부르지 않음.
 *  2) TouchDesigner: MCP 허브(TDMCP)로 — 선언형 목록을 데스크톱이 다시 검사해 고정 틀로 보냄(AI 코드를 실행하지 않음). MCP가 안 되면 기존 TD 다리 꽂기(/cw_plugged).
 *  3) Max: MCP 허브(maxmsp-mcp)로 ai_<표시>_ 물체만. 앱 신호를 Max 포트로도 보냄.
 *  4) 앱 → TD·Max 신호 보내기를 켬(listen).
 *  5) PD-LITE-01: 앱 안 Pure Data — 새 'Pd · AI' 트랙(패치 = AI 문장)을 작품 명령에 더함(1과 같은 한 칸). Blender 단계가 있으면 평가 면적 → 그 Pd [r 이름] 잇기 줄도.
 * 앱마다 무엇을 지었는지(못 지은 이유 포함) 진행 카드에. 카드의 '실행 취소'는 작품 한 칸 + 바깥 앱에 지은 것 지우기.
 * 한계(정직하게): 바깥 앱 지우기는 작품 실행 취소(Ctrl+Z) 한 칸에 묶이지 않는다 — 카드 단추로 함께 지움(ASSUMPTION AIX-UNDO).
 */
import type { DocumentStore } from '../model/history.ts'
import type { Op } from '../model/commands.ts'
import type { XBuild, XBlender, XTd, XMax, XPd, XReady } from '../loop/ai-xbuild.ts'
import type { MusicSection } from '../model/music.ts'
import type { BlendLinkSpec } from '../model/blend.ts'
import { addTrack } from '../model/music-edit.ts'
import { newPd, PD_LINK_MODULE } from '../model/music-pd.ts'
import { tdPlugOps, XAPP_NAMES } from '../loop/ai-xbuild.ts'
import { beatAreaExample, GN_LINK_INPUT, GN_LINK_REF } from '../loop/beat-area-example.ts'
import { adoptOpened, blendBridge, blendSync, invertOnOpened, openBlendNode } from './blend-client.ts'
import { FIRST_SCENE_EXAMPLE, giveBackFirstScene, shortSceneName, takeFirstScene } from './ai-first-scene.ts'
import type { GraphNode } from '../model/types.ts'
import type { BlendSpec } from '../model/blend.ts'
import type { BlendScene, Gen } from '../loop/blend-sidecar.ts'
import { newMusicId } from './music-shared.ts'
import { streamHub } from './stream-hub.ts'
import type { AppBuilt } from './ai-build-progress.ts'
import { worldNow } from '../loop/ai-build.ts'
import { aiApps } from './ai-apps.tsx'
import type { SignalChannel } from '../loop/stream.ts'

/** 지금 지을 수 있는 앱(AI에게 정직하게 알릴 것) — Blender는 앱 안 실행기, TD·Max는 다리가 구조를 보내오는지 */
export function xReadyNow(): XReady {
  const w = worldNow(), x = window.creativeConnections
  const picked = aiApps.picked(), off = picked ? (['blender', 'td', 'max', 'pd'] as const).filter((a) => !picked.includes(a)) : []
  return { blender: !!blendBridge()?.blendImport, td: !!w.td && !!(x?.mcpBuildAI || x?.tdPlug), max: !!w.max && !!x?.mcpBuildAI, pd: true, ...(off.length ? { off } : {}) }
}

const tagNow = () => `${Date.now().toString(36).slice(-6)}${Math.random().toString(36).slice(2, 6)}`.replace(/[^a-z0-9]/g, '').slice(0, 12)

/** 앱 안 Blender: 작품에 넣을 명령(한 칸에 함께) — 실패하면 이유 */
export async function blenderOps(spec: XBlender, aiMusic?: MusicSection): Promise<{ ok: true; ops: Op[]; text: string; adopt: () => void } | { ok: false; why: string }> {
  // AI-FIRST-SCENE-01: 첫 짓기가 AI를 부르기 전에 연 장면이 있으면 그것(그사이 MCP로 고친 장면) — 없으면 지금 연다
  let o: { node: GraphNode & { blend: BlendSpec }; scene: BlendScene; gen: Gen; placed?: boolean } | null = takeFirstScene()
  const pre = o // AI-SHOW-BLEND-01: 미리 연 장면 — 아래가 실패하면 돌려놓아 장면 노드로라도 작품에 들어가게
  const fail = (why: string) => { if (pre) giveBackFirstScene(pre); return { ok: false as const, why } }
  if (!o) {
    const f = await openBlendNode({ example: FIRST_SCENE_EXAMPLE })
    if (f.ok !== true) return { ok: false, why: f.ok === 'cancel' ? '장면 열기를 그만뒀어요' : f.why }
    o = f
  }
  const { node, scene } = o
  // LIVE-BUILD-01: 시작 때 작품에 넣은 장면이면 node.add 없이 · 구조 편집 되돌리기는 그 노드의 맞춤이 쉴 때 다음 세대로(도는 바퀴를 '늦음'으로 만들지 않게)
  const placed = !!o.placed
  if (placed) await blendSync.idle(node.id)
  const gen = (placed ? blendSync.nextGen(node.id) : null) ?? o.gen
  const add: Op[] = placed ? [] : [{ type: 'node.add', args: { node, position: { x: 80, y: 1200 } } }]
  // 열린 장면의 **진짜로 읽힌** 첫 노출 숫자 입력과 그 물체 면적으로 잇는다(이름을 지어내지 않음)
  const ex0 = node.blend.exposed.find((x) => x.input === GN_LINK_INPUT && x.ref.object === GN_LINK_REF.object) ?? node.blend.exposed[0]
  const ex = ex0 && scene.objects.some((x) => x.name === ex0.ref.object) ? ex0 : null
  // AI-ATTACH-01: 붙인 장면처럼 이을 Geometry Nodes 숫자 입력이 없으면 박·면적 잇기 없이 장면과 구조 편집만(지어낸 이름으로 잇지 않음)
  if (!ex) {
    const inv0 = await invertOnOpened(gen, spec.edits)
    if (!inv0.ok) return fail(`구조 편집을 못 지어요: ${inv0.why}`)
    const ed: Op[] = spec.edits.map((edit, i) => ({ type: 'blend.edit', args: { nodeId: node.id, edit, inverse: inv0.inverses[i]! } }))
    return { ok: true, ops: [...add, ...ed], text: `${shortSceneName(scene.file.name)} · 편집 ${spec.edits.length} · 이을 Geometry Nodes 숫자 입력이 없어 박·면적 잇기는 안 함`, adopt: () => { if (!placed) adoptOpened(node.id, node.blend.asset.copy) } }
  }
  // AI-MUSIC-KEEP-01: 이번 짓기에서 AI가 시퀀서를 이미 지었으면(app_music) 그 음악을 덮지 않고 거기에 잇는다(FM이 없으면 면적 → 소리 줄은 안 만듦)
  const ex1 = beatAreaExample(newMusicId), kept = aiMusic?.tracks.length ? aiMusic : null
  const music = kept ?? ex1.music, links = ex1.links
  if (kept) {
    links.inputs[0]!.source = { kind: 'step-envelope', trackId: kept.tracks[0]!.id, decayTicks: 1920 }
    const fmT = kept.tracks.find((t) => t.chain.some((m) => m.type === 'fm'))
    if (fmT) links.outputs[0]!.target = { trackId: fmT.id, moduleId: fmT.chain.find((m) => m.type === 'fm')!.id, param: 'index' }; else links.outputs = []
  }
  const want = spec.beat ? music.tracks.find((t) => spec.beat!.track === 'kick' ? /킥|kick/i.test(t.name) : spec.beat!.track === 'hat' ? /햇|hat/i.test(t.name) : t.chain.some((m) => m.type === 'fm')) : null
  const input = links.inputs[0]!, output = links.outputs[0]
  input.ref = ex.ref; input.input = ex.input; if (output) output.object = ex.ref.object
  if (spec.beat) { if (want && input.source.kind === 'step-envelope') input.source = { ...input.source, trackId: want.id }; input.map = { ...input.map, outMin: spec.beat.min, outMax: spec.beat.max } }
  if (spec.toSound && output) { output.target = { ...output.target, param: spec.toSound.param }; output.map = { ...output.map, outMin: spec.toSound.min, outMax: spec.toSound.max } }
  const inv = await invertOnOpened(gen, spec.edits)
  if (!inv.ok) return fail(`구조 편집을 못 지어요: ${inv.why}`)
  const edits: Op[] = spec.edits.map((edit, i) => ({ type: 'blend.edit', args: { nodeId: node.id, edit, inverse: inv.inverses[i]! } }))
  return {
    ok: true,
    ops: [...add, ...(kept ? [] : [{ type: 'music.set', args: { music } } as Op]), { type: 'blend.links', args: { nodeId: node.id, links } }, ...edits],
    text: `${shortSceneName(scene.file.name)} · 편집 ${spec.edits.length} · 박 → ${ex.input}${output ? ` · ${ex.ref.object} 면적 → FM ${output.target.param}` : ''}`,
    adopt: () => { if (!placed) adoptOpened(node.id, node.blend.asset.copy) },
  }
}

/** AI-FIRST-SCENE-01: 답에 Blender 단계가 없어도 첫 짓기가 연 장면은 작품에 '장면 노드'로 함께 넣는다(실행 취소 한 칸에 빠지면 사본도 닫힘) */
export function firstSceneOps(): { ops: Op[]; text: string; adopt: () => void } | null {
  const o = takeFirstScene(); if (!o) return null
  // LIVE-BUILD-01: 이미 작품에 넣었으면 더 넣을 것 없음(이미 맡음)
  if (o.placed) return { ops: [], text: shortSceneName(o.scene.file.name), adopt: () => undefined }
  return { ops: [{ type: 'node.add', args: { node: o.node, position: { x: 80, y: 1200 } } }], text: shortSceneName(o.scene.file.name), adopt: () => adoptOpened(o.node.id, o.node.blend.asset.copy) }
}

/**
 * 앱 안 Pd: 작품 명령에 'Pd · AI' 트랙을 더한다. inApp(Blender 명령 등)에 music.set이 있으면 그 음악에 더하고, 없으면 지금 음악에 더해 music.set을 붙임.
 * blend.links가 있고 area가 있으면 첫 면적 출력과 같은 물체의 면적 → Pd [r 이름] 줄을 더함. 돌려줌: 새 명령 목록 + 카드 글
 */
export function withPdOps(inApp: Op[], spec: XPd, current: MusicSection): { ok: true; ops: Op[]; text: string } | { ok: false; why: string } {
  const ops = inApp.map((o) => o)
  const at = ops.findIndex((o) => o.type === 'music.set')
  const base = at >= 0 ? (ops[at]!.args as { music: MusicSection }).music : current
  let made: { music: MusicSection; trackId: string }
  try { made = addTrack(base, 'bass', newMusicId, 'Pd · AI') } catch (e) { return { ok: false, why: e instanceof Error ? e.message : String(e) } }
  const patch = `${spec.statements.map((x) => `${x};`).join('\n')}\n`
  const music: MusicSection = { ...made.music, tracks: made.music.tracks.map((t) => (t.id === made.trackId ? { ...t, pd: newPd(patch) } : t)) }
  if (at >= 0) ops[at] = { type: 'music.set', args: { music } }; else ops.push({ type: 'music.set', args: { music } })
  let linked = ''
  const li = ops.findIndex((o) => o.type === 'blend.links')
  if (spec.area && li >= 0) {
    const a = ops[li]!.args as { nodeId: string; links: BlendLinkSpec | null }
    const first = a.links?.outputs.find((o) => o.measure === 'area')
    if (a.links && first) {
      const out = { id: `pd-${spec.area.name}`, measure: 'area' as const, object: first.object, target: { trackId: made.trackId, moduleId: PD_LINK_MODULE, param: spec.area.name }, map: { ...first.map, outMin: spec.area.min, outMax: spec.area.max } }
      ops[li] = { type: 'blend.links', args: { ...a, links: { ...a.links, outputs: [...a.links.outputs.filter((o) => o.id !== out.id), out] } } } as Op
      linked = ` · ${first.object} 면적 → Pd [r ${spec.area.name}] ${spec.area.min}..${spec.area.max}`
    }
  }
  const objs = spec.statements.filter((x) => /^(obj|msg|floatatom|symbolatom|listbox|text)\b/.test(x)).length
  const wires = spec.statements.filter((x) => /^connect\b/.test(x)).length
  return { ok: true, ops, text: `새 트랙 'Pd · AI'에 상자 ${objs}개·선 ${wires}개(앱 안 Pd) · 소리는 앱 믹스로${linked}${spec.area && !linked ? ` · [r ${spec.area.name}]는 Blender 면적이 없어 비어 있어요` : ''}` }
}

async function buildTd(t: XTd, tag: string): Promise<{ r: AppBuilt; undo?: () => Promise<string> }> {
  const x = window.creativeConnections, name = XAPP_NAMES.td
  if (x?.mcpBuildAI) {
    const r = await x.mcpBuildAI({ target: 'td', tag, spec: { ops: t.ops.map((o) => ({ name: o.name, type: o.type, inputs: o.inputs, pars: o.pars })), root: t.root } }).catch((e: unknown) => ({ status: 'rejected' as const, detail: e instanceof Error ? e.message : String(e) }))
    if (r.status === 'applied') return { r: { app: name, status: 'built', text: `MCP(TDMCP)로 /cw_ai_${tag} 안에 ${t.ops.length}단계를 지어 결과 앞에 이었어요` }, undo: async () => (await x.mcpUndoAI!({ target: 'td', tag })).detail }
    if (r.status === 'unknown') return { r: { app: name, status: 'unknown', text: `MCP로 보냈지만 어디까지 됐는지 몰라요 — ${r.detail.slice(0, 160)}` }, undo: async () => (await x.mcpUndoAI!({ target: 'td', tag })).detail }
    if (!x.tdPlug) return { r: { app: name, status: 'failed', text: `MCP로 못 지었어요 — ${r.detail.slice(0, 200)}` } }
    // MCP를 못 쓰면(동의 창·서버 없음 등) 기존 TD 다리 꽂기로 — 같은 선언형 목록, /cw_plugged 안에만
    const p = tdPlugOps(t), id = `ai-${tag}`
    const b = await x.tdPlug({ id, root: p.root, ops: p.ops as never }).catch((e: unknown) => ({ status: 'rejected', detail: e instanceof Error ? e.message : String(e) }))
    const ok = (b as { status: string }).status === 'applied'
    return ok ? { r: { app: name, status: 'built', text: `MCP는 안 됨(${r.detail.slice(0, 80)}) → TD 다리로 /cw_plugged 안에 ${t.ops.length}단계를 꽂았어요` }, undo: async () => (await x.tdUnplug!({ id })).detail ?? '' } : { r: { app: name, status: 'failed', text: `MCP(${r.detail.slice(0, 80)})도 다리 꽂기(${String((b as { detail?: string }).detail ?? '').slice(0, 80)})도 안 됐어요` } }
  }
  return { r: { app: name, status: 'skipped', text: '데스크톱 앱이 아니라 지을 길이 없어요' } }
}

async function buildMax(m: XMax, tag: string): Promise<{ r: AppBuilt; undo?: () => Promise<string> }> {
  const x = window.creativeConnections, name = XAPP_NAMES.max
  if (!x?.mcpBuildAI) return { r: { app: name, status: 'skipped', text: '데스크톱 앱이 아니라 지을 길이 없어요' } }
  const r = await x.mcpBuildAI({ target: 'max', tag, spec: { listen: m.listen, input: m.input, objects: m.objects, links: m.links } }).catch((e: unknown) => ({ status: 'rejected' as const, detail: e instanceof Error ? e.message : String(e), varnames: undefined }))
  const names = 'varnames' in r ? r.varnames : undefined
  const undo = names?.length ? async () => (await x.mcpUndoAI!({ target: 'max', tag, varnames: names })).detail : undefined
  if (r.status === 'applied') return { r: { app: name, status: 'built', text: `MCP(maxmsp-mcp)로 물체 ${m.objects.length + 2}개(받기 udpreceive·route 포함)를 지었어요 · 앱 신호 '${m.listen}'을 받음` }, ...(undo ? { undo } : {}) }
  if (r.status === 'unknown') return { r: { app: name, status: 'unknown', text: `MCP로 보냈지만 어디까지 됐는지 몰라요 — ${r.detail.slice(0, 160)}` }, ...(undo ? { undo } : {}) }
  return { r: { app: name, status: 'failed', text: `MCP로 못 지었어요 — ${r.detail.slice(0, 200)}` } }
}

/** MCP 상태 한 줄(정직하게 — 모르면 모른다고) */
/**
 * 허브 오류 글 한 줄(11-19 PC: 'MCP: 허브 켜짐( File "C:\\…\\pd-mcp-server\\.venv\\Lib)'처럼 파이썬 오류 조각이 카드에 섞였음).
 * 허브가 켜져 있으면 지난 오류는 보이지 않고, 꺼졌을 때만 traceback 줄·경로를 뺀 마지막 줄을 짧게.
 */
export function shortError(e: string): string {
  const lines = e.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^(File "|Traceback|\^|~)/.test(l))
  const last = (lines.at(-1) ?? '').replace(/[A-Za-z]:\\[^\s"')]+|\/[^\s"')]+\/[^\s"')]+/g, '…')
  return (last || '오류').slice(0, 60)
}
export async function mcpLine(): Promise<string> {
  const x = window.creativeConnections
  if (!x?.mcpReady) return '이 실행본에는 MCP 허브가 없어요'
  try {
    const s = await x.mcpReady()
    const yes = (b: boolean | null) => (b === null ? '모름' : b ? '이어짐' : '안 이어짐'), picked = aiApps.picked(), wants = (a: 'td' | 'max') => !picked || picked.includes(a) // PICK-APPS-01: 뺀 앱은 안 씀
    return [`허브 ${s.hub.running ? '켜짐' : '꺼짐'}${!s.hub.running && s.hub.lastError ? `(${shortError(s.hub.lastError)})` : ''}`, `uv ${s.uv ? '있음' : '없음'}`, `Blender MCP 서버 폴더 ${s.servers.blender ? '있음' : '없음'}(AI 짓기는 앱 안 Blender를 씀 — 바깥 Blender MCP는 '따로 설치한 Blender도 쓰기'를 켰을 때만)`, ...(wants('max') ? [`Max MCP 폴더 ${s.servers.max ? '있음' : '없음'}`] : []), ...(wants('td') ? [`TD ${yes(s.apps.td)}`] : []), ...(wants('max') ? [`Max ${yes(s.apps.max)}`] : [])].join(' · ')
  } catch (e) { return `MCP 상태를 못 읽었어요: ${e instanceof Error ? e.message : String(e)}` }
}

/** 바깥 앱(TD·Max) 짓기와 신호 켜기 — 작품 명령은 이미 들어간 뒤 */
export async function buildOutside(spec: XBuild): Promise<{ apps: AppBuilt[]; undo?: () => Promise<string> }> {
  const tag = tagNow(), apps: AppBuilt[] = [], undos: (() => Promise<string>)[] = []
  const listen = new Set<SignalChannel>()
  if (spec.td) { const t = await buildTd(spec.td, tag); apps.push(t.r); if (t.undo) undos.push(t.undo); if (t.r.status === 'built') spec.td.listen.forEach((c) => listen.add(c)) }
  if (spec.max) { const m = await buildMax(spec.max, tag); apps.push(m.r); if (m.undo) undos.push(m.undo); if (m.r.status === 'built') listen.add(spec.max.listen) }
  const s = streamHub.get()
  // 실행 취소 때 신호도 짓기 전으로(PC 11판: 빈 작품으로 되돌려도 AI가 켠 신호가 계속 나갔음) — 원래 켜져 있었으면 채널만 되돌림
  const before = s ? { on: s.on, channels: [...s.getChannels()], alsoMax: s.alsoMax } : null
  if (s && listen.size) {
    s.setChannels([...listen]); if (spec.max && apps.some((a) => a.app === XAPP_NAMES.max && a.status === 'built')) s.setAlsoMax(true)
    if (!s.on) s.start()
    apps.push({ app: '신호', status: s.multi ? 'built' : 'skipped', text: s.multi ? `앱 → ${[...listen].join('·')} 신호를 계속 보내요(TD${s.alsoMax ? '·Max' : ''})` : '이 실행본은 여러 신호를 못 보내요' })
  }
  if (!undos.length) return { apps }
  return { apps, undo: async () => { const out: string[] = []; for (const u of undos.reverse()) { try { out.push(await u()) } catch (e) { out.push(e instanceof Error ? e.message : String(e)) } } if (s && before) { s.setAlsoMax(before.alsoMax); s.setChannels(before.channels); if (!before.on && s.on) { s.stop(); out.push('신호 멈춤') } } return out.join(' · ') } }
}

/** 작품 한 칸: 앱 안 Blender 명령 + 앱 안 노드(AI) — 같은 실행 취소 한 칸 */
export function dispatchWithBlender(store: DocumentStore, blender: Op[], ai: readonly Op[], label: string): { ok: true } | { ok: false; error: { message: string } } {
  // LIVE-BUILD-01: 장면도 노드도 이미 작품에 바로 들어가 남은 것이 없으면 넣지 않음(빈 칸을 만들지 않음 — 명령은 빈 거래를 거절)
  if (!blender.length && !ai.length) return { ok: true }
  return store.dispatch({ id: `ai-xbuild-${tagNow()}`, label, origin: 'ai', ops: [...blender, ...ai] })
}
