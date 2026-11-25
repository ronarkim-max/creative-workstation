/**
 * INTERPLAY-01 「공명 나선 — Interplay」 **Renat Table 작품 파일 짓기**(정본 = 이 글 · 결과 = interplay.cw.json).
 * 사용자 중간 목표(11-25 21:10): Blender·TouchDesigner·Pure Data·앱 시퀀서가 서로 상호작용하며 변하는 작품. 새 시험 작품(PROGRAM-FIRST-01).
 * 앱의 실제 명령(store.dispatch — 사람·AI가 화면·MCP로 보내는 것과 같은 Op)만으로 짓는다(Tidewell 짓기 글과 같은 방법). 손으로 고친 JSON 없음.
 *
 *  ① 3D 움직임 → 소리   : blend.links outputs — 'Helix' 잰 면적(Phase 키·Twist·Bloom을 따라 바뀜) → Pd 트랙 [r cw_area](0..1)
 *  ② 소리 → TD          : 그물 — 앱 안 Pd [s cw_out_level] 받기 → 법칙 → TD /interplay/from_app value0 보내기(PD-OUT-01)
 *  ③ TD → Blender       : 그물 — TD가 계산해 돌려보낸 밝기(TD-BACK-01 /cw/td/brightness) 받기 → 법칙 1 + 8·x → 앱 안 Blender Helix Twist(MESH-EMBED-01)
 *  ④ 노래 → Pd·TD·Blender: 앱 시퀀서 — Pd 트랙 음(cw_pitch·gate·vel) · '맥박' 박 봉우리 → Bloom(blend.links inputs) · 시퀀서 출력 → TD /cw/seq/ip_pulse·ip_note
 *  순환: TD 밝기 → Twist → 면적 → Pd 소리 → TD → 밝기 … — 그물 중계기의 고정 지연(LOOP-01 기본)을 따름. 시간: 96 BPM · 32마디(80초 = Blender 1920프레임).
 * 쓰는 법(저장소 뿌리에서): node integrations/artworks/interplay/project/build_project.ts
 */
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { aiCanvasProject, exprNode } from '../../../../app/src/loop/templates.ts'
import { tdBackReadNode } from '../../../../app/src/loop/td-back.ts'
import { VALUE_PORT, readNode, writeNode } from '../../../../app/src/loop/mesh.ts'
import { createDocumentStore } from '../../../../app/src/model/history.ts'
import { blendSceneNode, type BlendLinkSpec, type BlendAsset, type GnRef } from '../../../../app/src/model/blend.ts'
import { defaultTimeline } from '../../../../app/src/model/timeline.ts'
import { PD_LINK_MODULE } from '../../../../app/src/model/music-pd.ts'
import { pdSourcePath } from '../../../../app/src/model/links.ts'
import { serializeProject } from '../../../../app/src/model/session.ts'
import { validateProject } from '../../../../app/src/model/validate.ts'
import { applyMusicOps } from '../../../../app/src/loop/ai-music-ops.ts'
import { setMaster, setModuleParam, updateTrack } from '../../../../app/src/model/music-edit.ts'
import { musicProblems, type MusicSection } from '../../../../app/src/model/music.ts'
import type { Op } from '../../../../app/src/model/commands.ts'
import type { Project } from '../../../../app/src/model/types.ts'
import type { SceneRead } from '../../tidewell/project/build_project.ts'

const HERE = dirname(fileURLToPath(import.meta.url))
export const BLEND_FILE = resolve(HERE, '../blender/interplay.blend')
export const SCENE_READ = resolve(HERE, 'interplay-scene-read.json')
export const PD_FILE = resolve(HERE, '../pd/interplay.fudi')
export const OUT_FILE = resolve(HERE, 'interplay.cw.json')
export const BPM = 96, BARS = 32
export const HELIX: GnRef = { object: 'Helix', modifier: 'GeometryNodes', group: 'IP_Helix' }
/** 면적 범위(진짜 bpy 실측 — build_interplay.py: 기본 Twist 3·Bloom 0.25에서 6.0..9.0 · Twist 9 → 25 · Bloom 1 → 18) */
export const AREA_RANGE = { inMin: 4, inMax: 30 } as const
export const TD_FROM_APP = '/interplay/from_app'

const rng = (seed: number) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32 } }

/** 노래: 네 장(8마디씩) — 펼침 · 솟음 · 흔들림 · 가라앉음 */
export function interplayOps(): unknown[] {
  const r = rng(0x1e7a)
  const ops: unknown[] = [
    { op: 'bpm', bpm: BPM },
    { op: 'track', preset: 'perc', name: '맥박', as: 'pulse' },
    { op: 'track', preset: 'chord', name: '배경 화음', as: 'pad' },
    { op: 'track', preset: 'empty', name: 'Pd 공명 나선', as: 'pd' },
    { op: 'clip', track: '$pulse', start: 0, length: 32, name: 'I 펼침 — 드문 맥박', steps: { length: 16, div: '1/16', hits: [0, 10], prob: { 10: 0.6 }, vel: { 0: 90, 10: 60 }, pitch: { 0: 60, 10: 67 } } },
    { op: 'clip', track: '$pulse', start: 32, length: 32, name: 'II 솟음 — 맥박이 짙어짐', steps: { length: 16, div: '1/16', hits: [0, 4, 7, 10, 12], prob: { 7: 0.7, 10: 0.8 }, offset: { 7: 0.18 }, vel: { 0: 110, 4: 80, 12: 90 }, pitch: { 0: 60, 4: 64, 7: 67, 10: 72, 12: 64 } } },
    { op: 'clip', track: '$pulse', start: 64, length: 32, name: 'III 흔들림 — 엇박', steps: { length: 16, div: '1/16', hits: [0, 3, 6, 9, 11, 14], prob: { 3: 0.75, 9: 0.6, 14: 0.55 }, offset: { 3: 0.25, 11: -0.2 }, vel: { 0: 120, 6: 100, 11: 95 }, pitch: { 0: 60, 3: 70, 6: 63, 9: 74, 11: 67, 14: 72 } } },
    { op: 'clip', track: '$pulse', start: 96, length: 32, name: 'IV 가라앉음', steps: { length: 32, div: '1/16', hits: [0, 19], prob: { 19: 0.5 }, vel: { 0: 80, 19: 50 }, pitch: { 0: 55, 19: 62 } } },
    { op: 'clip', track: '$pad', start: 0, length: 64, name: 'I–II 화음', notes: [{ at: 0, dur: 30, pitch: 50, vel: 50 }, { at: 0, dur: 30, pitch: 57, vel: 44 }, { at: 32, dur: 30, pitch: 53, vel: 54 }, { at: 32, dur: 30, pitch: 60, vel: 48 }] },
    { op: 'clip', track: '$pad', start: 64, length: 64, name: 'III–IV 화음', notes: [{ at: 0, dur: 30, pitch: 49, vel: 62 }, { at: 0, dur: 30, pitch: 56, vel: 56 }, { at: 32, dur: 30, pitch: 45, vel: 46 }, { at: 32, dur: 30, pitch: 52, vel: 40 }] },
  ]
  const scale = [45, 48, 50, 52, 55, 57, 60, 62, 64, 67, 69, 72]
  const chapter = (start: number, density: number, lo: number, hi: number, name: string) => {
    const notes: { at: number; dur: number; pitch: number; vel: number }[] = []
    for (let b = 0; b < 32; b += 0.5) if (b % 4 === 0 || r() < density) notes.push({ at: b, dur: 0.4, pitch: scale[lo + Math.floor(r() * (hi - lo))]!, vel: Math.round(60 + 50 * r()) })
    ops.push({ op: 'clip', track: '$pd', start, length: 32, name, notes })
  }
  chapter(0, 0.08, 0, 5, 'I Pd — 낮고 드묾'); chapter(32, 0.28, 3, 9, 'II Pd — 오름'); chapter(64, 0.45, 5, 12, 'III Pd — 흩날림'); chapter(96, 0.12, 0, 6, 'IV Pd — 남음')
  return ops
}

export function buildMusic(pdPatch: string): MusicSection {
  let k = 0
  const newId = (p: string) => `ip-${p}${(++k).toString(36)}`
  const r = applyMusicOps(undefined, interplayOps(), newId)
  let m = r.music
  const id = (a: string) => r.alias[a]!
  const mod0 = (t: string) => m.tracks.find((x) => x.id === t)!.chain[0]!.id
  const set = (t: string, mid: string, p: Record<string, number>) => { for (const [k2, v] of Object.entries(p)) m = setModuleParam(m, t, mid, k2, v) }
  set(id('$pulse'), mod0(id('$pulse')), { ratio: 2.4, index: 3.2, ampDecay: 0.22, idxDecay: 0.04, drop: 4, dropTime: 0.02, noise: 0.05, gain: 0.45 })
  const pad = m.tracks.find((x) => x.id === id('$pad'))!
  set(pad.id, pad.chain[0]!.id, { wave: 1, attack: 2.5, decay: 2, sustain: 0.8, release: 4, gain: 0.18, voices: 6 })
  m = updateTrack(m, id('$pulse'), { mix: { gain: -4, pan: -0.1, send: 0.3 } })
  m = updateTrack(m, id('$pad'), { mix: { gain: -8, pan: 0.1, send: 0.35 } })
  m = updateTrack(m, id('$pd'), { mix: { gain: -2, pan: 0, send: 0.15 }, pd: { patch: pdPatch } })
  m = setMaster(m, { gain: -2, limiter: { on: true, ceiling: -1, release: 0.15 } })
  // ④ 노래 → TD: 시퀀서 출력(SEQ-OUT-01) — 맥박 음·Pd 트랙 음을 TD /cw/seq/<이름>(OSC 7401)
  m = { ...m, outs: [
    { id: newId('out'), track: id('$pulse'), what: 'note', app: 'touchdesigner', name: 'ip_pulse', min: 0, max: 1, on: true },
    { id: newId('out'), track: id('$pd'), what: 'note', app: 'touchdesigner', name: 'ip_note', min: 0, max: 1, on: true },
  ] }
  m = { ...m, bars: BARS, seed: 0x1e7a }
  const bad = musicProblems(m)
  if (bad.length) throw new Error(`편곡 검사 실패: ${bad.slice(0, 5).join(' / ')}`)
  return m
}

const N = { TD_BRIGHT: 'node-ip-td-bright', LAW_TWIST: 'node-ip-law-twist', PD_LEVEL: 'node-ip-pd-level', LAW_LEVEL: 'node-ip-law-level', TD_LEVEL: 'node-ip-td-level' }

export function buildInterplayProject(scene: SceneRead, music: MusicSection): { project: Project; json: string; nodeId: string; ops: number; twistPort: string } {
  const p = aiCanvasProject('공명 나선 — Interplay')
  const store = createDocumentStore(p)
  let ops = 0
  const run = (rid: string, label: string, list: Op[]) => { const r = store.dispatch({ id: rid, label, origin: 'user', ops: list }); if (!r.ok) throw new Error(`${label}: ${r.error.message}`); ops += list.length }
  const asset: BlendAsset = { copy: `${scene.file.sha256}.blend`, source: { name: scene.file.name, sha256: scene.file.sha256 }, blenderVersion: scene.file.blenderVersion }
  const groups = scene.objects.flatMap((o) => o.modifiers.filter((m) => m.group).map((m) => ({ ref: { object: o.name, modifier: m.name, group: m.group! }, iface: scene.groups.find((g) => g.name === m.group)?.interface ?? [] })))
  const meshObjects = scene.objects.filter((o) => o.type === 'MESH').map((o) => o.name).slice(0, 8)
  const nodeId = `node-blend-${scene.file.sha256.slice(0, 8)}-interplay`
  const node = blendSceneNode(nodeId, asset, groups, meshObjects)
  const twist = node.blend?.exposed.find((x) => x.input === 'Twist' && x.ref.object === 'Helix')
  if (!twist || !node.ports.some((q) => q.direction === 'in' && q.id === twist.param)) throw new Error('장면에 Helix Twist 입력 포트가 없음')
  run('ip-1', `Blender 장면 가져오기: ${scene.file.name}`, [{ type: 'node.add', args: { node, position: { x: 80, y: 1200 } } }])
  run('ip-2', '공명 나선 32마디 노래', [{ type: 'music.set', args: { music } }])
  const track = (name: string) => { const t = music.tracks.find((x) => x.name === name); if (!t) throw new Error(`트랙 없음: ${name}`); return t }
  const pulse = track('맥박'), pd = track('Pd 공명 나선')
  const links: BlendLinkSpec = {
    inputs: [{ id: 'ip-pulse-bloom', source: { kind: 'step-envelope', trackId: pulse.id, decayTicks: 1920 }, ref: HELIX, input: 'Bloom', map: { inMin: 0, inMax: 1, outMin: 0.12, outMax: 0.95 } }],
    outputs: [{ id: 'ip-area-pd', measure: 'area', object: 'Helix', target: { trackId: pd.id, moduleId: PD_LINK_MODULE, param: 'cw_area' }, map: { ...AREA_RANGE, outMin: 0, outMax: 1, curve: 0.5 } }],
  }
  run('ip-3', '조형 ↔ 노래 잇기(① 면적 → Pd · ④ 맥박 → Bloom)', [{ type: 'blend.links', args: { nodeId, links } }])
  const doc = store.getSnapshot().document
  // 32마디 되풀이(전시처럼 계속 돎 — PC 11-25: 되풀이 없이 끝을 지나면 소리·시퀀서 출력이 멈춤)
  const tl = { ...defaultTimeline(doc), tempo: [{ atBeat: 0, bpm: BPM }], beatsPerBar: 4, loop: { startBeat: 0, lengthBeats: BARS * 4 } }
  run('ip-4', '월드 타임라인 96 BPM', [{ type: 'timeline.set', args: { timeline: tl } }])
  // ② 소리 → TD: 앱 안 Pd [s cw_out_level] → 법칙(사람이 고치는 식) → TD /interplay/from_app value0
  const lawLevel = exprNode(N.LAW_LEVEL, 'x'); lawLevel.label = 'Pd 소리 크기 → TD(그대로)'
  run('ip-5', '② Pd 소리 크기 → TD', [
    { type: 'node.add', args: { node: readNode(N.PD_LEVEL, { program: 'pd', path: pdSourcePath(pd.id), chan: 'cw_out_level' }, 'cw_out_level · 소리 크기', 0, 1), position: { x: 40, y: 1500 } } },
    { type: 'node.add', args: { node: lawLevel, position: { x: 320, y: 1500 } } },
    { type: 'node.add', args: { node: writeNode(N.TD_LEVEL, { program: 'td-par', path: TD_FROM_APP, par: 'value0', label: 'level' }, 'TD · 소리 크기(value0)'), position: { x: 620, y: 1500 } } },
    { type: 'edge.connect', args: { edge: { id: 'e-ip-pd-law', source: { nodeId: N.PD_LEVEL, portId: VALUE_PORT }, target: { nodeId: N.LAW_LEVEL, portId: 'in' } } } },
    { type: 'edge.connect', args: { edge: { id: 'e-ip-law-td', source: { nodeId: N.LAW_LEVEL, portId: 'out' }, target: { nodeId: N.TD_LEVEL, portId: 'in' } } } },
  ])
  // ③ TD → Blender: TD 밝기(TD-BACK-01) → 법칙 1 + 8·x → 앱 안 Blender Helix Twist(MESH-EMBED-01)
  const lawTwist = exprNode(N.LAW_TWIST, '1 + 8 * x'); lawTwist.label = 'TD 밝기 → 나선 감김(1..9)'
  run('ip-6', '③ TD 밝기 → 나선 감김', [
    { type: 'node.add', args: { node: tdBackReadNode(N.TD_BRIGHT, 'brightness', 0, 1), position: { x: 40, y: 1700 } } },
    { type: 'node.add', args: { node: lawTwist, position: { x: 320, y: 1700 } } },
    { type: 'edge.connect', args: { edge: { id: 'e-ip-td-law', source: { nodeId: N.TD_BRIGHT, portId: VALUE_PORT }, target: { nodeId: N.LAW_TWIST, portId: 'in' } } } },
    { type: 'edge.connect', args: { edge: { id: 'e-ip-law-twist', source: { nodeId: N.LAW_TWIST, portId: 'out' }, target: { nodeId, portId: twist.param } } } },
  ])
  const project = store.getSnapshot().document
  const bad = validateProject(project); if (bad.length) throw new Error(`작품 검사 실패: ${JSON.stringify(bad.slice(0, 3))}`)
  return { project, json: serializeProject(project), nodeId, ops, twistPort: twist.param }
}

export const sha256 = (b: Buffer | string) => createHash('sha256').update(b).digest('hex')

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const scene = JSON.parse(readFileSync(SCENE_READ, 'utf8')) as SceneRead
  if (scene.file.sha256 !== sha256(readFileSync(BLEND_FILE))) throw new Error('interplay-scene-read.json이 지금 interplay.blend와 다름 — 다시 읽기')
  const r = buildInterplayProject(scene, buildMusic(readFileSync(PD_FILE, 'ascii')))
  writeFileSync(OUT_FILE, r.json)
  console.log(JSON.stringify({ out: OUT_FILE, sha256: sha256(r.json), ops: r.ops, nodeId: r.nodeId, twistPort: r.twistPort }))
}
