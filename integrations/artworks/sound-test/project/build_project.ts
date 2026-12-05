/**
 * SOUND-TEST-01(사용자 2026-11-24 07:19 "맥스 퓨어데이터 소리 나오게 만들어놔. 그리고 지금 만든 작품은 버려 간단한걸로 새로만들어 테스트용"):
 * 소리 길 시험 작품 **「소리 시험 — 앱·Pd·Max」** 짓기(정본 = 이 글 · 결과 = sound-test.cw.json). 조수정(tidewell) 파일은 지우지 않고 쓰지만 않음.
 * 앱의 실제 명령(store.dispatch — 사람·AI가 보내는 것과 같은 Op)과 편곡 말(app_music ops)·사람 편집 함수만으로 짓는다.
 *
 * 소리 길 셋을 따로 들리게(어느 길이 막혔는지 바로 알게):
 *  ① 앱 소리 엔진: '핑' 트랙(디튠드 소우) 8분음 — 시퀀서가 이 음을 Max로도 보냄(시퀀서 출력 → /cw/seq/st_ping)
 *  ② 앱 안 Pure Data: 'Pd 사인' 트랙 — 기본 Pd 패치(cw_pitch → 사인 두 개 → 게이트 엔벨로프 → dac~) · 4분음 낮은 음
 *  ③ Max: sound_test.maxpat([udpreceive 7405] → 핑 사인 + 월드 박마다 딸깍 → dac~, 열면 dsp start)
 *  + 결과 화면 '소리 켜기': FM 노드 하나를 결과의 소리 입력에 이어 둠(전 작품은 이어진 소리 노드가 없어 '조용함'이었음)
 * 편곡 클립 대신 트랙 기본 패턴(끝없이 되풀이) + 월드 타임라인 4마디 되풀이 — 곡 끝을 지나 빈 곳을 재생하는 일이 없게.
 *
 * 쓰는 법(저장소 뿌리에서): node integrations/artworks/sound-test/project/write_project.ts → 같은 폴더 sound-test.cw.json
 * (이 글은 Node API를 쓰지 않음 — 앱 시험(app/src/loop/sound-test-artwork.test.ts)이 그대로 불러 씀)
 */
import { aiCanvasProject, template } from '../../../../app/src/loop/templates.ts'
import { applyMusicOps } from '../../../../app/src/loop/ai-music-ops.ts'
import { setMaster, updateTrack } from '../../../../app/src/model/music-edit.ts'
import { musicProblems, type MusicSection } from '../../../../app/src/model/music.ts'
import { PD_DEFAULT_PATCH } from '../../../../app/src/model/music-pd.ts'
import { createDocumentStore } from '../../../../app/src/model/history.ts'
import { defaultTimeline } from '../../../../app/src/model/timeline.ts'
import { serializeProject } from '../../../../app/src/model/session.ts'
import { validateProject } from '../../../../app/src/model/validate.ts'
import type { Project } from '../../../../app/src/model/types.ts'

export const BPM = 100
export const BARS = 4
/** Max 패치가 받는 이름(sound_test.maxpat의 /cw/seq/st_ping) */
export const MAX_PING = 'st_ping'

export function soundTestMusic(): MusicSection {
  let k = 0
  const newId = (p: string) => `st-${p}${(++k).toString(36)}`
  const r = applyMusicOps(undefined, [
    { op: 'bpm', bpm: BPM },
    { op: 'track', preset: 'lead', name: '핑(앱 소리 → Max)', as: 'ping' },
    { op: 'track', preset: 'empty', name: 'Pd 사인', as: 'pd' },
    // 핑: 8분음 여덟 개(한 마디) — 음정이 올라가 Max 쪽 음높이 변화도 들림
    { op: 'pattern', track: '$ping', steps: { length: 8, div: '1/8', hits: [0, 1, 2, 3, 4, 5, 6, 7], pitch: { 0: 72, 1: 74, 2: 76, 3: 79, 4: 81, 5: 79, 6: 76, 7: 74 }, vel: { 0: 110, 4: 100 } } },
    // Pd: 4분음 넷 — 낮은 사인
    { op: 'pattern', track: '$pd', steps: { length: 4, div: '1/4', hits: [0, 1, 2, 3], pitch: { 0: 48, 1: 55, 2: 52, 3: 55 }, gate: { 0: 0.6, 1: 0.6, 2: 0.6, 3: 0.6 } } },
  ], newId)
  let m = r.music
  const ping = r.alias['$ping']!, pd = r.alias['$pd']!
  m = updateTrack(m, ping, { mix: { gain: -6, pan: -0.2, send: 0 } })
  m = updateTrack(m, pd, { mix: { gain: 0, pan: 0.2, send: 0 }, pd: { patch: PD_DEFAULT_PATCH } })
  m = setMaster(m, { gain: -2, limiter: { on: true, ceiling: -1, release: 0.15 } })
  m = { ...m, outs: [{ id: newId('out'), track: ping, what: 'note', app: 'max', name: MAX_PING, min: 0, max: 1, on: true }], bars: BARS, seed: 0x50d }
  const bad = musicProblems(m)
  if (bad.length) throw new Error(`편곡 검사 실패: ${bad.slice(0, 5).join(' / ')}`)
  return m
}

const FM_NODE = 'node-st-fm'

export function buildSoundTestProject(): { project: Project; json: string; ops: number } {
  const p = aiCanvasProject('소리 시험 — 앱·Pd·Max')
  const store = createDocumentStore(p)
  let ops = 0
  const run = (id: string, label: string, list: Parameters<typeof store.dispatch>[0]['ops']) => { const r = store.dispatch({ id, label, origin: 'user', ops: list }); if (!r.ok) throw new Error(`${label}: ${r.error.message}`); ops += list.length }
  const result = p.composition.nodeOrder.find((id) => p.composition.nodes[id]!.kind === 'output')!
  // 결과 '소리 켜기'가 실제로 울리게: FM 노드 → 결과의 소리 입력
  const fm = { ...template('audio'), id: FM_NODE, label: 'FM 시험음' }
  run('st-1', 'FM 시험음 → 결과 소리', [
    { type: 'node.add', args: { node: fm, position: { x: 500, y: 400 } } },
    { type: 'edge.connect', args: { edge: { id: 'e-st-fm-result', source: { nodeId: FM_NODE, portId: 'out' }, target: { nodeId: result, portId: 'audio' } } } },
  ])
  const music = soundTestMusic()
  run('st-2', '소리 시험 편곡(핑 → Max · Pd 사인)', [{ type: 'music.set', args: { music } }])
  const doc = store.getSnapshot().document
  const tl = { ...defaultTimeline(doc), tempo: [{ atBeat: 0, bpm: BPM }], beatsPerBar: 4, loop: { startBeat: 0, lengthBeats: BARS * 4 } }
  run('st-3', '월드 타임라인 4마디 되풀이', [{ type: 'timeline.set', args: { timeline: tl } }])
  const project = store.getSnapshot().document
  const bad = validateProject(project); if (bad.length) throw new Error(`작품 검사 실패: ${JSON.stringify(bad.slice(0, 3))}`)
  return { project, json: serializeProject(project), ops }
}
