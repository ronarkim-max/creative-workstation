/**
 * ART-TIDEWELL-01 「조수정 — Tidewell」 **Renat Table 작품 파일 짓기**(정본 = 이 글 · 결과 = tidewell.cw.json).
 * 앱의 실제 명령(store.dispatch — 사람·AI가 화면·MCP로 보내는 것과 같은 Op)만으로 짓는다. 손으로 고친 JSON 없음.
 *
 *  1) Blender 장면 가져오기 — 앱 가져오기(blend-client.ts importBlendScene)와 같은 노드(blendSceneNode)·같은 명령 node.add.
 *     장면을 읽는 것은 진짜 내장 Blender 사이드카(integrations/blender_sidecar.py `read`) — 읽은 것은 tidewell-scene-read.json에 남김(아래 --read).
 *     사본 이름 = <sha256>.blend(앱 관리 폴더 userData/blend-scenes 안 이름 — 앱 가져오기와 같은 규칙).
 *  2) music.set — 소리 담당이 지은 64마디 편곡(tidewell-music.json = build_music.ts 결과).
 *  3) blend.links — 고리 1: 물방울 틱 트랙 박 봉우리 → GN Growth · 고리 2: Crystal 평가 면적 → Pd [r cw_area](0..1) · 심부 드론 FM 변조 지수.
 *  4) timeline.set — 72 BPM 월드 타임라인 + 값 레인: Pd [r cw_growth](고리 5 — 이 작업에서 고친 레인 → Pd) · Dissolve·빛·카메라는 Blender 키(프레임이 따라감).
 *  5) node.add / edge.connect — 고리 4: TD가 계산해 보낸 밝기(TD-BACK-01 받기 노드) → 법칙(식) → Max 보내기 노드.
 * 못 지은 것(앱 기능이 모자람)은 지어내지 않고 BLANKS에.
 *
 * 쓰는 법(저장소 뿌리에서):
 *   node integrations/artworks/tidewell/project/build_project.ts            → tidewell.cw.json (tidewell-scene-read.json을 씀)
 *   CW_BLENDER_SIDECAR=<bpy python> node …/build_project.ts --read          → 진짜 Blender로 tidewell.blend를 다시 읽어 tidewell-scene-read.json부터 다시
 */
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { aiCanvasProject, exprNode } from '../../../../app/src/loop/templates.ts'
import { tdBackReadNode } from '../../../../app/src/loop/td-back.ts'
import { VALUE_PORT, writeNode } from '../../../../app/src/loop/mesh.ts'
import { createDocumentStore } from '../../../../app/src/model/history.ts'
import { blendSceneNode, type BlendLinkSpec, type BlendAsset, type GnGroupInterface, type GnRef } from '../../../../app/src/model/blend.ts'
import { defaultTimeline } from '../../../../app/src/model/timeline.ts'
import { addWorldLane, pdLaneNode, setWorldLanePoint } from '../../../../app/src/model/world-lanes.ts'
import { PD_LINK_MODULE } from '../../../../app/src/model/music-pd.ts'
import { serializeProject } from '../../../../app/src/model/session.ts'
import { validateProject } from '../../../../app/src/model/validate.ts'
import type { MusicSection } from '../../../../app/src/model/music.ts'
import type { Op } from '../../../../app/src/model/commands.ts'
import type { Project } from '../../../../app/src/model/types.ts'

const HERE = dirname(fileURLToPath(import.meta.url))
export const BLEND_FILE = resolve(HERE, '../blender/tidewell.blend')
export const SCENE_READ = resolve(HERE, 'tidewell-scene-read.json')
export const MUSIC_FILE = resolve(HERE, 'tidewell-music.json')
export const OUT_FILE = resolve(HERE, 'tidewell.cw.json')

/** 사이드카 read 답 가운데 작품 노드를 짓는 데 쓰는 것만(물체·수정자·그룹 인터페이스) */
export interface SceneRead {
  file: { name: string; sha256: string; blenderVersion: string }
  objects: { name: string; type: string; modifiers: { name: string; type: string; group?: string }[] }[]
  groups: { name: string; interface: GnGroupInterface[] }[]
}

/** 진짜 내장 Blender 사이드카로 tidewell.blend를 열고 읽음(앱의 가져오기가 하는 open → read와 같은 요청) */
export function readSceneWithSidecar(python: string, blend = BLEND_FILE): SceneRead {
  const reqs = [{ id: 1, gen: { work: 'tw-build', seq: 1 }, type: 'open', path: blend }, { id: 2, gen: { work: 'tw-build', seq: 2 }, type: 'read' }]
  const r = spawnSync(python, [resolve(HERE, '../../../blender_sidecar.py'), '--stdio'], { input: reqs.map((x) => JSON.stringify(x)).join('\n') + '\n', encoding: 'utf8', maxBuffer: 256 << 20, timeout: 300_000 })
  const lines = (r.stdout ?? '').split('\n').filter((l) => l.startsWith('CWJ ')).map((l) => JSON.parse(l.slice(4)) as { id: number; ok: boolean; type?: string; scene?: SceneRead; error?: string })
  const read = lines.find((l) => l.id === 2)
  if (!read?.ok || read.type !== 'scene' || !read.scene) throw new Error(`사이드카가 장면을 못 읽음: ${read?.error ?? r.stderr?.slice(-400)}`)
  const sc = read.scene
  return {
    file: sc.file,
    objects: sc.objects.map((o) => ({ name: o.name, type: o.type, modifiers: o.modifiers.map((m) => ({ name: m.name, type: m.type, ...(m.group ? { group: m.group } : {}) })) })),
    groups: sc.groups.map((g) => ({ name: g.name, interface: g.interface })),
  }
}

export const CRYSTAL: GnRef = { object: 'Crystal', modifier: 'GeometryNodes', group: 'TW_Crystal' }
/** 면적 범위(art-blend 실측: Growth 0.05..0.95 → 약 0.3..55 · 문서 6절) */
export const AREA_RANGE = { inMin: 0.3, inMax: 55 } as const
/** 월드 박(72 BPM · 4/4): 장 I 0 · II 48 · III 128 · IV 192 · 끝 256 */
export const CHAPTER_BEATS = [0, 48, 128, 192, 256] as const
/** 고리 5(Pd): 결정 성장값 곡선 — 렌더 대표값(I 0.16 · II 0.68 · III 0.92 · IV 0.86)을 장 가운데에 두고 III의 녹음 꼭대기(프레임 3040 = 박 152)에서 내려감 */
export const GROWTH_LANE: { beat: number; value: number; curve: 'linear' | 'smooth' | 'hold' }[] = [
  { beat: 0, value: 0.04, curve: 'smooth' }, { beat: 24, value: 0.16, curve: 'smooth' }, { beat: 88, value: 0.68, curve: 'smooth' },
  { beat: 136, value: 0.92, curve: 'smooth' }, { beat: 152, value: 0.4, curve: 'smooth' }, { beat: 172, value: 0.78, curve: 'smooth' }, { beat: 224, value: 0.86, curve: 'hold' },
]

/** 앱 기능이 모자라 작품 파일에 못 넣은 것(지어내지 않음) */
export const BLANKS = [
  '앱 소리 신호(sound) → TD 보내기(신호 보내기 채널 고르기)는 앱 세션 상태(loop/stream.ts)라 작품 파일에 저장되지 않음 — 열 때마다 사람이 외부 연결 → 신호에서 sound를 켬',
  '작품 파일에 .blend 사본이 들어가지 않음(사본 이름만) — 다른 컴퓨터에서 열려면 먼저 같은 tidewell.blend를 가져오기(같은 sha256 → 같은 사본 이름)',
  '월드 타임라인 레인이 내장 Blender 노드의 노출 입력(Growth·Dissolve)을 겨누면 결과 계산 사본에만 들어가고 사이드카로는 안 감(blend-stage가 레인 넣기 전 작품으로 맞춤) — 이 작품은 Dissolve·빛·카메라를 Blender 키에 맡김(월드 프레임이 따라감)',
  'TD 밝기 → Max 보내기 노드는 Max 다리(cw_max_patch.js)가 구조에서 찾는 숫자 상자 경로를 씀 — tidewell_fdn.maxpat는 OSC /cw/surface로 받으므로 같은 이름의 숫자 상자(tw_fdn_size)를 PC에서 더해야 실제로 닿음(미검증)',
  'Pd [s cw_out_resonance]·[s cw_out_section](Pd → 앱)을 받는 길이 앱에 없음 — 패치 안에서만 쓰임',
]

const TD_NODE = 'node-tw-td-bright', LAW_NODE = 'node-tw-law', MAX_NODE = 'node-tw-max-size'

export function buildTidewellProject(scene: SceneRead, music: MusicSection): { project: Project; json: string; nodeId: string; ops: number } {
  const p = aiCanvasProject('조수정 — Tidewell')
  const store = createDocumentStore(p)
  let ops = 0
  const run = (id: string, label: string, list: Op[]) => { const r = store.dispatch({ id, label, origin: 'user', ops: list }); if (!r.ok) throw new Error(`${label}: ${r.error.message}`); ops += list.length }
  // 1) 장면 노드 — blend-client.ts openBlendNode와 같은 계산(수정자에 그룹이 있는 것 · MESH 물체 8개까지)
  const asset: BlendAsset = { copy: `${scene.file.sha256}.blend`, source: { name: scene.file.name, sha256: scene.file.sha256 }, blenderVersion: scene.file.blenderVersion }
  const groups = scene.objects.flatMap((o) => o.modifiers.filter((m) => m.group).map((m) => ({ ref: { object: o.name, modifier: m.name, group: m.group! }, iface: scene.groups.find((g) => g.name === m.group)?.interface ?? [] })))
  const meshObjects = scene.objects.filter((o) => o.type === 'MESH').map((o) => o.name).slice(0, 8)
  const nodeId = `node-blend-${scene.file.sha256.slice(0, 8)}-tidewell`
  const node = blendSceneNode(nodeId, asset, groups, meshObjects)
  if (!node.blend?.exposed.some((x) => x.input === 'Growth' && x.ref.object === 'Crystal')) throw new Error('장면에 Crystal Growth 입력이 없음')
  run('tw-1', `Blender 장면 가져오기: ${scene.file.name}`, [{ type: 'node.add', args: { node, position: { x: 80, y: 1200 } } }])
  // 2) 편곡
  run('tw-2', 'Tidewell 64마디 편곡', [{ type: 'music.set', args: { music } }])
  const track = (name: string) => { const t = music.tracks.find((x) => x.name === name); if (!t) throw new Error(`트랙 없음: ${name}`); return t }
  const drip = track('물방울 틱'), pd = track('Pd 결정 공명'), deep = track('심부 드론')
  const fm = deep.chain.find((m) => m.type === 'fm'); if (!fm) throw new Error('심부 드론에 FM 없음')
  // 3) 잇기(고리 1·2)
  const links: BlendLinkSpec = {
    inputs: [{ id: 'tw-drip-growth', source: { kind: 'step-envelope', trackId: drip.id, decayTicks: 7680 }, ref: CRYSTAL, input: 'Growth', map: { inMin: 0, inMax: 1, outMin: 0.05, outMax: 0.95 } }],
    outputs: [
      { id: 'tw-area-pd', measure: 'area', object: 'Crystal', target: { trackId: pd.id, moduleId: PD_LINK_MODULE, param: 'cw_area' }, map: { ...AREA_RANGE, outMin: 0, outMax: 1, curve: 0.5 } },
      { id: 'tw-area-fm', measure: 'area', object: 'Crystal', target: { trackId: deep.id, moduleId: fm.id, param: 'index' }, map: { ...AREA_RANGE, outMin: 0.8, outMax: 4.2, curve: 0.5 } },
    ],
  }
  run('tw-3', '결정 ↔ 소리 잇기(박 → Growth · 면적 → Pd·FM)', [{ type: 'blend.links', args: { nodeId, links } }])
  // 4) 월드 타임라인: 72 BPM + Pd 성장 레인(고리 5)
  const doc = store.getSnapshot().document
  let tl = { ...defaultTimeline(doc), tempo: [{ atBeat: 0, bpm: music.bpm }], beatsPerBar: 4 }
  const laneId = 'wl-tw-pd-growth'
  tl = addWorldLane(tl, { id: laneId, node: pdLaneNode(pd.id), param: 'cw_growth', min: 0, max: 1, points: [] })
  for (const q of GROWTH_LANE) tl = setWorldLanePoint(tl, laneId, q.beat, q.value, q.curve)
  run('tw-4', '월드 타임라인 · Pd 성장 레인', [{ type: 'timeline.set', args: { timeline: tl } }])
  // 5) 고리 4: TD 밝기 → 법칙 → Max FDN 크기(td-back.test.ts loop4와 같은 모양)
  const law = exprNode(LAW_NODE, '0.3 + 0.6 * x'); law.label = 'TD 밝기 → Max 잔향 크기'
  run('tw-5', 'TD 밝기 → Max 잔향 크기', [
    { type: 'node.add', args: { node: tdBackReadNode(TD_NODE, 'brightness', 0, 0.5), position: { x: 40, y: 1600 } } },
    { type: 'node.add', args: { node: law, position: { x: 320, y: 1600 } } },
    { type: 'node.add', args: { node: writeNode(MAX_NODE, { program: 'max', path: '/max/tw_fdn_size', par: 'value', label: 'FDN 크기' }, 'Tidewell FDN 크기'), position: { x: 620, y: 1600 } } },
    { type: 'edge.connect', args: { edge: { id: 'e-tw-td-law', source: { nodeId: TD_NODE, portId: VALUE_PORT }, target: { nodeId: LAW_NODE, portId: 'in' } } } },
    { type: 'edge.connect', args: { edge: { id: 'e-tw-law-max', source: { nodeId: LAW_NODE, portId: 'out' }, target: { nodeId: MAX_NODE, portId: 'in' } } } },
  ])
  const project = store.getSnapshot().document
  const bad = validateProject(project); if (bad.length) throw new Error(`작품 검사 실패: ${JSON.stringify(bad.slice(0, 3))}`)
  return { project, json: serializeProject(project), nodeId, ops }
}

export const sha256 = (b: Buffer | string) => createHash('sha256').update(b).digest('hex')

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--read')) {
    const py = process.env.CW_BLENDER_SIDECAR; if (!py) throw new Error('--read에는 CW_BLENDER_SIDECAR(bpy가 깔린 python)가 필요')
    const sc = readSceneWithSidecar(py)
    if (sc.file.sha256 !== sha256(readFileSync(BLEND_FILE))) throw new Error('읽은 지문이 파일과 다름')
    writeFileSync(SCENE_READ, JSON.stringify(sc, null, 1) + '\n')
  }
  const scene = JSON.parse(readFileSync(SCENE_READ, 'utf8')) as SceneRead
  if (scene.file.sha256 !== sha256(readFileSync(BLEND_FILE))) throw new Error('tidewell-scene-read.json이 지금 tidewell.blend와 다름 — --read로 다시 읽기')
  const r = buildTidewellProject(scene, JSON.parse(readFileSync(MUSIC_FILE, 'utf8')) as MusicSection)
  writeFileSync(OUT_FILE, r.json)
  console.log(JSON.stringify({ out: OUT_FILE, sha256: sha256(r.json), ops: r.ops, nodeId: r.nodeId, blanks: BLANKS.length }))
}
