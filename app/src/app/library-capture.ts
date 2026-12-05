import { captureMedia } from './ai-groups.ts'
import { tapStoreOf } from '../loop/audio-selection.ts'
import { autoName, downsample, measureTraits, recordFrames, recordFromWindow, type CaptureLength } from '../loop/capture.ts'
import { cutFragment, type CutChoice } from '../loop/cut.ts'
import type { LibraryItem } from '../loop/library.ts'
import { describeSelection, extractRule, objectMotion, rulesFor, selectionSize, type ObjectSelection } from '../loop/object.ts'
import type { SimLive } from '../loop/sim-live.ts'
import { GAP_SECONDS, SAMPLE_INTERVAL, type TraceRecorder } from '../loop/trace.ts'
import { tearTrajectory } from '../loop/trajectory.ts'
import type { DocumentStore } from '../model/history.ts'
import { serializeProject } from '../model/format.ts' // EXT-STATE-01: 라이브러리 기록에는 바깥 앱 사본을 덧붙이지 않음
import type { FmVoice } from './audio-engine.ts'
import { upstream } from './view.ts'

/**
 * 결과에서 라이브러리 항목 만들기 세 가지(물체 뜯기 · 소리에서 뜯기 · 통째로 잡기) — App.tsx에서 옮김(STRUCT-WIRING-01, 동작 그대로).
 * 화면 상태를 건드리지 않는다: 만든 항목 또는 못 만든 이유(notice)만 돌려주고, 라이브러리에 넣기·알림은 부르는 쪽(App)이 한다.
 */
type Committed = ReturnType<DocumentStore['getCommittedState']>
export type Made = { item: LibraryItem } | { notice: string }

/**
 * 고른 물체를 뜯어 라이브러리에 넣는다(사용자 정정 2026-11-03, CAP-01 정정).
 * 실제로 움직인 모습(방금 10초) + 만드는 규칙(실제 구조) + 사람이 고른 같이 움직이는 것.
 */
export function tearObject({ objSel, recorder, committed, simLive, voice, includedIds, choice }: { objSel: ObjectSelection; recorder: TraceRecorder; committed: Committed; simLive: SimLive; voice: FmVoice; includedIds: string[]; choice: CutChoice }): Made {
  if (!selectionSize(objSel)) return { notice: '먼저 결과에서 마음에 드는 물체를 클릭하거나 끌어서 고르세요.' }
  const win = recorder.window(10)
  if (win.frames.length < 2) return { notice: '아직 기록이 없어요. 결과가 움직이는 동안 뜯어 주세요.' }
  const doc = committed.document
  const base = recordFromWindow(win, serializeProject(doc), committed.revision)
  const motion = objectMotion(win.frames, objSel, doc)
  const record = { ...base, speed: motion.speed.length === base.t.length ? motion.speed : base.speed }
  const rules = rulesFor(doc, objSel), included = includedIds.filter(id => rules.connected.some(c => c.nodeId === id))
  // PD-04: 자른 것은 조각에서 빼고(소켓), 고른 상태는 지금 장부에서 담는다
  const frag = cutFragment(doc, rules.producers, rules.ruleNodes, included, choice, committed.revision, simLive)
  // PK-09: 경계 궤적(소켓 원래 입력·상태 슬롯·원래 출력·시계) — Closure 밖 독립 기록, Closure 소켓에는 참조(해시)만
  const traj = tearTrajectory(simLive, doc, frag, { seconds: 10, revision: committed.revision, store: tapStoreOf(voice) })
  const ruleJson = frag.ruleJson
  const frames = recordFrames(record), traits = measureTraits(frames), seconds = frames[frames.length - 1]!.t - frames[0]!.t
  const media = [describeSelection(objSel), ...included.map(id => doc.composition.nodes[id]?.label ?? id)]
  const at = new Date()
  const item: LibraryItem = { id: `obj-${at.getTime()}-${Math.random().toString(36).slice(2, 7)}`, kind: 'capture', name: autoName(traits, seconds, media, at), nameEdited: false, folder: '', tags: [], createdAt: at.getTime(), seconds, media, traits, preview: downsample(record.speed, 48), record,
    object: { particles: objSel.particles.slice(0, 2000), shapes: objSel.shapes, path: motion.path, ruleNodeIds: frag.nodes.filter((id) => !included.includes(id)), includedIds: included, ruleJson,
      closure: traj?.closure ?? frag.closure, ...(traj ? { trajectory: traj.trajectory } : {}), ...(choice.cutOut.length ? { cutOut: [...choice.cutOut] } : {}), ...(frag.state.length ? { state: frag.state } : {}),
      ...(objSel.sim?.length ? { sim: { picks: objSel.sim, stateEvents: simLive.eventsBetween(win.frames[0]!.t, win.frames[win.frames.length - 1]!.t) } } : {}) } }
  return { item }
}

/**
 * 소리에서 움직임 뜯기(매체 동등성): 그 소리 노드가 방금 10초 동안 밝아지고 어두워진 움직임(실시간 변조 지수)을
 * 움직임 재료로, 만드는 규칙(그 소리 노드를 거슬러 찾은 실제 구조)과 함께 라이브러리로. 바람은 같은 시각의 기록에서.
 */
/** CW-407(11-14): 소리 기록에서 끊긴 구간·달라고 한 길이보다 짧은지 — 전에는 늘 "끊김 없음·안 잘림"으로 적었음(짧은 기록을 숨김) */
/** 4차(Codex): now = 지금 시각(결과 기록의 마지막 장) — 소리 기록의 끝이 지금보다 오래 전이면(그 뒤 기록이 멈춤) 끝의 빈 곳도 끊김·잘림으로(옛 10초를 최근 10초로 보이지 않게) */
export function soundCoverage(t: readonly number[], asked: number, now?: number): { gaps: [number, number][]; truncated: boolean } {
  const gaps: [number, number][] = [], r = (x: number) => Math.round(x * 1e4) / 1e4
  for (let i = 1; i < t.length; i++) if (t[i]! - t[i - 1]! > GAP_SECONDS) gaps.push([r(t[i - 1]!), r(t[i]!)])
  const last = t.length ? t[t.length - 1]! : 0, stale = now !== undefined && t.length > 0 && now - last > GAP_SECONDS
  if (stale) gaps.push([r(last), r(now)])
  const span = t.length > 1 ? last - t[0]! : 0
  return { gaps, truncated: stale || span < asked - SAMPLE_INTERVAL * 2 }
}
export function tearSoundItem({ nodeId, recorder, committed, voice }: { nodeId: string; recorder: TraceRecorder; committed: Committed; voice: Pick<FmVoice, 'historyOf'> }): Made {
  const h = voice.historyOf(nodeId, 10)
  if (h.t.length < 2) return { notice: '아직 이 소리의 기록이 없어요. 결과가 흐르는 동안 뜯어 주세요.' }
  const doc = committed.document, frames = recorder.window(12).frames
  const windAt = (t: number) => { let best = frames[0]; for (const f of frames) if (Math.abs(f.t - t) < Math.abs((best?.t ?? Infinity) - t)) best = f; return best?.wind ?? 1 }
  const r4 = (v: number) => Math.round(v * 10000) / 10000
  const startRev = frames.find((f) => f.t >= h.t[0]!)?.revision
  const record = { t: h.t.map(r4), wind: h.t.map((t) => r4(windAt(t))), speed: h.index.map(r4), ...soundCoverage(h.t, 10, frames.length ? frames[frames.length - 1]!.t : undefined), projectJson: serializeProject(doc), revision: committed.revision, ...(startRev !== undefined ? { firstRevision: startRev } : {}) }
  const recFrames = recordFrames(record), traits = measureTraits(recFrames), seconds = recFrames[recFrames.length - 1]!.t - recFrames[0]!.t
  const label = doc.composition.nodes[nodeId]?.label ?? nodeId, rule = upstream(doc, nodeId).nodeIds
  const at = new Date()
  const item: LibraryItem = { id: `snd-${at.getTime()}-${Math.random().toString(36).slice(2, 7)}`, kind: 'capture', name: autoName(traits, seconds, [`소리 ${label}`], at), nameEdited: false, folder: '', tags: ['소리'], createdAt: at.getTime(), seconds, media: [`소리 ${label}`], traits, preview: downsample(record.speed, 48), record,
    object: { particles: [], shapes: [], path: [], ruleNodeIds: rule, includedIds: [], ruleJson: extractRule(doc, rule) } }
  return { item }
}

/** 보조: 방금 지나간 captureLength초를 통째로 잡는다(우클릭 메뉴에서만). */
export function captureWindow({ recorder, committed, captureLength }: { recorder: TraceRecorder; committed: Committed; captureLength: CaptureLength }): { item: LibraryItem; truncated: boolean } | { notice: string } {
  const win = recorder.window(captureLength)
  if (win.frames.length < 2) return { notice: '아직 잡을 기록이 없어요. 결과가 흐르는 동안 잡아 주세요.' }
  const record = recordFromWindow(win, serializeProject(committed.document), committed.revision)
  const frames = recordFrames(record), traits = measureTraits(frames)
  const seconds = frames[frames.length - 1]!.t - frames[0]!.t
  const media = captureMedia(committed.document) // MEDIA-ANY(R3): 노드 이름이 아니라 이 작품에 실제로 있는 것으로
  const at = new Date()
  const item: LibraryItem = { id: `cap-${at.getTime()}-${Math.random().toString(36).slice(2, 7)}`, kind: 'capture', name: autoName(traits, seconds, media, at), nameEdited: false, folder: '', tags: [], createdAt: at.getTime(), seconds, media, traits, preview: downsample(record.speed, 48), record }
  return { item, truncated: win.truncated }
}
