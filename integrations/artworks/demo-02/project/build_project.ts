/**
 * DEMO-02 「매체 연결(양방향)」 작품 파일 짓기(정본 = 이 글 · 결과 = demo-02.cw.json). docs/working/demos/DEMO_02.md
 *  소리 → 3D : 앱 안 Pd [s cw_out_level](소리 크기 0..1) → 그물 받기 → 식(사람이 고치는 법칙) → 앱 안 Blender 'Orb' GN Swell
 *  3D → 소리 : 'Orb'의 진짜 평가 면적 → blend.links outputs → Pd [r cw_area] → 음 높이
 *  12-04(P3·D2 섬 실행 계획): Pd 패치에 서로 닿지 않는 덩어리 둘(고리 · 낮은 드론) → 앱 제안기가 섬 2개를 제안 → 진짜 Pd wasm으로
 *   원래 계획과 섬 계획을 같은 입력으로 그려 비트까지 같음을 확인한 계획(지문 포함)을 작품에 채택(화면 '적용(검증 뒤)'과 같은 함수·같은 명령 한 칸).
 *   (12-02 패치의 [expr] 둘은 제안기가 '못 나눔'으로 보는 상자라 같은 계산의 바닐라 상자 [* 600]·[+ 150]·[- 60]·[/ 37]·[clip 0 1]로 바꿈)
 * 쓰는 법(저장소 뿌리): node integrations/artworks/demo-02/project/build_project.ts [--read]
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { verifyIslands } from '../../../../app/src/loop/pd-island-verify.ts'
import { resolve } from 'node:path'
import { blendNodeOf, demoStore, isMain, sceneFor, sha256 } from '../../demo-kit.ts'
import { exprNode } from '../../../../app/src/loop/templates.ts'
import { VALUE_PORT, readNode } from '../../../../app/src/loop/mesh.ts'
import { applyMusicOps } from '../../../../app/src/loop/ai-music-ops.ts'
import { setMaster, updateTrack } from '../../../../app/src/model/music-edit.ts'
import { musicProblems } from '../../../../app/src/model/music.ts'
import { PD_LINK_MODULE } from '../../../../app/src/model/music-pd.ts'
import { pdSourcePath } from '../../../../app/src/model/links.ts'
import { defaultTimeline } from '../../../../app/src/model/timeline.ts'
import type { BlendLinkSpec } from '../../../../app/src/model/blend.ts'

const HERE = new URL('.', import.meta.url).pathname
export const BLEND = resolve(HERE, '../blender/demo-02.blend'), SCENE = resolve(HERE, 'demo-02-scene-read.json'), OUT = resolve(HERE, 'demo-02.cw.json'), PD = resolve(HERE, '../pd/demo-02.fudi')
export const BPM = 90, BARS = 8
/** 면적 범위(진짜 bpy: Swell 0 → 약 2.0 · 1 → 약 40) */
export const AREA = { inMin: 2, inMax: 41 } as const
/** 앱 묶음 안 Pd 엔진(진짜 libpd wasm) — 섬 계획 검증 */
export const PD_WASM = resolve(HERE, '../../../../app/src/worklets/pd/pd-lite.wasm')
export const N = { PD_LEVEL: 'node-d2-pd-level', LAW: 'node-d2-law' }

export function buildDemo02() {
  const d = demoStore('데모 02 — Pd와 Blender가 서로 움직임')
  const node = blendNodeOf(sceneFor(BLEND, SCENE), 'demo02')
  const swell = node.blend?.exposed.find((x) => x.input === 'Swell' && x.ref.object === 'Orb')
  if (!swell) throw new Error('장면에 Orb Swell 입력이 없음')
  d.run('Blender 장면 가져오기: demo-02.blend', [{ type: 'node.add', args: { node, position: { x: 700, y: 400 } } }])
  let k = 0
  const r = applyMusicOps(undefined, [{ op: 'bpm', bpm: BPM }, { op: 'track', preset: 'empty', name: 'Pd 숨', as: 'pd' }], (p) => `d2-${p}${(++k).toString(36)}`)
  const pd = r.alias['$pd']!
  let m = updateTrack(r.music, pd, { pd: { patch: readFileSync(PD, 'ascii') } })
  m = setMaster(m, { gain: -2, limiter: { on: true, ceiling: -1, release: 0.15 } })
  m = { ...m, bars: BARS }
  const bad = musicProblems(m); if (bad.length) throw new Error(bad.join(' / '))
  d.run('Pd 숨 트랙', [{ type: 'music.set', args: { music: m } }])
  // 섬 실행 계획: 제안 → 진짜 Pd wasm 검증 → 맞을 때만 채택(pd-island-box.tsx '적용(검증 뒤)'과 같은 verifyIslands · 한 칸)
  const mod = new WebAssembly.Module(readFileSync(PD_WASM))
  const t = m.tracks.find((x) => x.id === pd)!
  const v = verifyIslands(t.pd!, pd, mod as never)
  if (!v.ok) throw new Error(`섬 계획 검증 실패: ${v.why}`)
  m = { ...m, tracks: m.tracks.map((x) => (x.id === pd ? { ...x, pd: { ...x.pd!, plan: v.plan } } : x)) }
  d.run(`섬 계획 적용(섬 ${v.plan.islands.length}개)`, [{ type: 'music.set', args: { music: m } }])
  const links: BlendLinkSpec = { inputs: [], outputs: [{ id: 'd2-area-pd', measure: 'area', object: 'Orb', target: { trackId: pd, moduleId: PD_LINK_MODULE, param: 'cw_area' }, map: { ...AREA, outMin: 0, outMax: 1 } }] }
  d.run('3D → 소리: Orb 면적 → Pd [r cw_area]', [{ type: 'blend.links', args: { nodeId: node.id, links } }])
  const law = exprNode(N.LAW, 'x'); law.label = 'Pd 소리 크기 → Orb Swell(그대로)'
  d.run('소리 → 3D: Pd 소리 크기 → Orb Swell', [
    { type: 'node.add', args: { node: readNode(N.PD_LEVEL, { program: 'pd', path: pdSourcePath(pd), chan: 'cw_out_level' }, 'cw_out_level · 소리 크기', 0, 1), position: { x: 60, y: 400 } } },
    { type: 'node.add', args: { node: law, position: { x: 360, y: 400 } } },
    { type: 'edge.connect', args: { edge: { id: 'e-d2-pd-law', source: { nodeId: N.PD_LEVEL, portId: VALUE_PORT }, target: { nodeId: N.LAW, portId: 'in' } } } },
    { type: 'edge.connect', args: { edge: { id: 'e-d2-law-swell', source: { nodeId: N.LAW, portId: 'out' }, target: { nodeId: node.id, portId: swell.param } } } },
  ])
  const tl = { ...defaultTimeline(d.doc()), tempo: [{ atBeat: 0, bpm: BPM }], beatsPerBar: 4, loop: { startBeat: 0, lengthBeats: BARS * 4 } }
  d.run('월드 타임라인 90 BPM · 8마디 되풀이', [{ type: 'timeline.set', args: { timeline: tl } }])
  return { ...d.finish(), nodeId: node.id, pdTrack: pd, islands: v.plan.islands, planFp: v.plan.fp }
}

if (isMain(import.meta.url)) { const r = buildDemo02(); writeFileSync(OUT, r.json); console.log(JSON.stringify({ out: OUT, sha256: sha256(r.json), ops: r.ops, nodeId: r.nodeId, pd: r.pdTrack, islands: r.islands, planFp: r.planFp })) }
