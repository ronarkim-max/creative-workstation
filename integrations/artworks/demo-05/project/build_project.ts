/**
 * DEMO-05 「실시간 인터랙티브 — 들은 그대로 남김」 작품 파일 짓기(정본 = 이 글 · 결과 = demo-05.cw.json). docs/working/demos/DEMO_05.md
 * 입력 하나(OSC `/cw/td/touch` 0..1 → 앱 127.0.0.1:7414 — 폰·센서 OSC 앱·TD 어느 것이든 같은 꼴)가 동시에:
 *  소리: 앱 안 Pd [r cw_td_touch] → 음 높이·크기  ·  그림: 받기 노드 → 식(사람이 고치는 법칙) → 앱 안 Blender 'Orb' Swell(공이 부풂)
 * 둘째 작품 demo-05-picture.cw.json: 같은 입력·같은 Pd, 그림 몫만 받기 노드 → 식 그림(결과 화면의 픽셀 식). 처음 만들 때 이 길이 늘 0이던 결함(받기 값이
 * 결과 바퀴 장부에 없음)을 FIX-TF-01로 고친 뒤 더함 — DEMO_05.md.
 * 12-04(D4 사건): Pd 패치가 손이 0.5를 넘어 올라갈 때마다 bang 하나를 [s cw_out_tap]으로 → demo-05-picture의 Pd 받기 노드가 사건 연산 `counter`로
 *  bang을 잃지 않고 셈(범위 0..10 → 0..1) → 같은 식 그림 x에 더해짐(x = 손 + 올린 횟수/10). 실행 취소 한 칸이면 사건 연산이 빠지고 예전 동작(마지막 수 — bang은 수가 아니라 0).
 * 재생 중 '● 들은 그대로 녹음'이 그 실시간 소리를 그대로 WAV로 남긴다(오프라인 WAV는 실시간 입력이 빠졌다고 알림 — FX-12).
 * 쓰는 법(저장소 뿌리): node integrations/artworks/demo-05/project/build_project.ts
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { blendNodeOf, demoStore, isMain, sceneFor, sha256 } from '../../demo-kit.ts'
import { exprNode, template } from '../../../../app/src/loop/templates.ts'
import { EXPR_PICTURE_PORT } from '../../../../app/src/loop/expr-picture.ts'
import { tdBackReadNode } from '../../../../app/src/loop/td-back.ts'
import { VALUE_PORT } from '../../../../app/src/loop/mesh.ts'
import { applyMusicOps } from '../../../../app/src/loop/ai-music-ops.ts'
import { setMaster, updateTrack } from '../../../../app/src/model/music-edit.ts'
import { MUSIC_PPQ, musicProblems } from '../../../../app/src/model/music.ts'
import { readNode } from '../../../../app/src/loop/mesh.ts'
import { pdSourcePath } from '../../../../app/src/model/links.ts'

const HERE = new URL('.', import.meta.url).pathname
export const OUT = resolve(HERE, 'demo-05.cw.json'), PD = resolve(HERE, '../pd/demo-05.fudi'), BLEND = resolve(HERE, '../blender/demo-05.blend'), SCENE = resolve(HERE, 'demo-05-scene-read.json'), OUT_PICTURE = resolve(HERE, 'demo-05-picture.cw.json')
export const TOUCH = 'node-d5-touch', LAW = 'node-d5-law', PIC = 'node-d5-picture', TAPS = 'node-d5-taps'
/** 사건 연산 글(D4) · 받기 범위(올린 횟수 0..10 → 0..1) */
export const TAP_EVENTS = 'counter', TAP_MAX = 10

function pdPart(d: ReturnType<typeof demoStore>): string {
  let k = 0
  const r = applyMusicOps(undefined, [{ op: 'bpm', bpm: 100 }, { op: 'track', preset: 'empty', name: 'Pd 손 소리', as: 'pd' }], (p) => `d5-${p}${(++k).toString(36)}`)
  let m = updateTrack(r.music, r.alias['$pd']!, { pd: { patch: readFileSync(PD, 'ascii') } })
  m = { ...setMaster(m, { gain: -2, limiter: { on: true, ceiling: -1, release: 0.15 } }), bars: 8, loop: { from: 0, to: 8 * 4 * MUSIC_PPQ } }
  const bad = musicProblems(m); if (bad.length) throw new Error(bad.join(' / '))
  d.run('Pd 손 소리 트랙', [{ type: 'music.set', args: { music: m } }])
  return r.alias['$pd']!
}

export function buildDemo05() {
  const d = demoStore('데모 05 — 손에 소리와 그림이 함께')
  pdPart(d)
  const node = blendNodeOf(sceneFor(BLEND, SCENE), 'demo05')
  const swell = node.blend?.exposed.find((x) => x.input === 'Swell' && x.ref.object === 'Orb')
  if (!swell) throw new Error('장면에 Orb Swell 입력이 없음')
  const law = exprNode(LAW, 'x'); law.label = '입력 → Orb Swell(그대로)'
  d.run('Blender 장면 가져오기: demo-05.blend', [{ type: 'node.add', args: { node, position: { x: 700, y: 300 } } }])
  d.run('입력 → 식 → Orb Swell', [
    { type: 'node.add', args: { node: tdBackReadNode(TOUCH, 'touch', 0, 1), position: { x: 100, y: 300 } } },
    { type: 'node.add', args: { node: law, position: { x: 400, y: 300 } } },
    { type: 'edge.connect', args: { edge: { id: 'e-d5-touch-law', source: { nodeId: TOUCH, portId: VALUE_PORT }, target: { nodeId: LAW, portId: 'in' } } } },
    { type: 'edge.connect', args: { edge: { id: 'e-d5-law-swell', source: { nodeId: LAW, portId: 'out' }, target: { nodeId: node.id, portId: swell.param } } } },
  ])
  return d.finish()
}

/** 같은 입력 → 결과 화면의 식 그림(픽셀 식 · x = 입력) */
export function buildDemo05Picture() {
  const d = demoStore('데모 05b — 손에 소리와 식 그림이 함께')
  const pd = pdPart(d)
  const pic = { ...template('expr-picture'), id: PIC, label: '손 그림(식)' }
  pic.code = { lang: 'expr', source: 'x * sin(u * 24 * x + t * 3) * (1 - v * 0.5)' }
  d.run('입력 → 식 그림', [
    { type: 'node.add', args: { node: tdBackReadNode(TOUCH, 'touch', 0, 1), position: { x: 100, y: 300 } } },
    { type: 'node.add', args: { node: pic, position: { x: 420, y: 300 } } },
    { type: 'edge.connect', args: { edge: { id: 'e-d5-touch-pic', source: { nodeId: TOUCH, portId: VALUE_PORT }, target: { nodeId: PIC, portId: EXPR_PICTURE_PORT } } } },
    { type: 'edge.connect', args: { edge: { id: 'e-d5-pic-out', source: { nodeId: PIC, portId: 'out' }, target: { nodeId: 'node-result', portId: 'image' } } } },
  ])
  const taps = readNode(TAPS, { program: 'pd', path: pdSourcePath(pd), chan: 'cw_out_tap' }, 'cw_out_tap · 손 올림 사건', 0, TAP_MAX)
  taps.external = { ...taps.external!, events: TAP_EVENTS } as typeof taps.external
  d.run(`Pd 사건 → 사건 연산 ${TAP_EVENTS} → 식 그림 x에 더함`, [
    { type: 'node.add', args: { node: taps, position: { x: 100, y: 460 } } },
    { type: 'edge.connect', args: { edge: { id: 'e-d5-taps-pic', source: { nodeId: TAPS, portId: VALUE_PORT }, target: { nodeId: PIC, portId: EXPR_PICTURE_PORT } } } },
  ])
  return d.finish()
}

if (isMain(import.meta.url)) { const b = buildDemo05Picture(); writeFileSync(OUT_PICTURE, b.json); console.log(JSON.stringify({ out: OUT_PICTURE, sha256: sha256(b.json), ops: b.ops })) }
if (isMain(import.meta.url)) { const r = buildDemo05(); writeFileSync(OUT, r.json); console.log(JSON.stringify({ out: OUT, sha256: sha256(r.json), ops: r.ops })) }
