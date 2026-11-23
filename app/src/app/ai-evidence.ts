/**
 * PK-12 2단계: AI 요청 패널이 읽는 "지금 고른 것"의 자리(작업공간 상태 — 작품·저장 형식에 안 들어감).
 * 고르는 화면(소리 고르기 PK-08 · 결과 고르기 PK-05·06·07)이 여기에 알리고, AI 패널은 구조 제안을 부를 때 여기서 증거 묶음을 만든다.
 * 붙이는 자리(App.tsx·audio-select.tsx)는 다른 소유자 → docs/working/parallel/requests/PK-12-ai-evidence.md. 붙기 전엔 비어 있어 증거 없이(예전처럼) 부름.
 * 새 엔진·새 저장소가 아니라 기존 structureStores·tdViewStore와 같은 모양의 작은 구독 자리.
 */
import type { Project } from '../model/types.ts'
import type { AudioSelection, TapHost } from '../loop/audio-selection.ts'
import { tapStoreOf } from '../loop/audio-selection.ts'
import type { SelectionReply } from '../loop/selection-contract.ts'
import { evidenceBundle, type EvidenceBundle, type EvidenceInputs } from '../loop/evidence-observer.ts'

interface State { host: TapHost | null; audio: AudioSelection | null; pick: { reply: SelectionReply; at: number } | null; resultT: number | null }
let state: State = { host: null, audio: null, pick: null, resultT: null }
let version = 0
const listeners = new Set<() => void>()
const emit = () => { version++; listeners.forEach((f) => f()) }

export const aiEvidence = {
  subscribe: (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } },
  getVersion: () => version,
  /** 앱 소리 엔진(탭이 붙은) — 사람이 고르지 않아도 최근 소리를 근거로 */
  setAudioHost(host: TapHost | null) { if (state.host !== host) { state = { ...state, host }; emit() } },
  /** 사람이 고른 소리 구간(PK-08 selectAudio 답) — null이면 지움 */
  setAudioSelection(audio: AudioSelection | null) { state = { ...state, audio }; emit() },
  /** 사람이 고른 그림(PK-05 replyForPick · PK-06/07 합친 답). at = 그 답을 받은 시각(performance.now) */
  setPick(reply: SelectionReply | null, at = performance.now()) { state = { ...state, pick: reply ? { reply, at } : null }; emit() },
  setResultTime(t: number | null) { state = { ...state, resultT: t } },
  has: () => !!(state.host || state.audio || state.pick),
  /** 지금 상태로 묶음 입력(시험·패널 공통) */
  inputs(revision?: number): EvidenceInputs {
    const out: EvidenceInputs = {}
    if (state.host || state.audio) { const store = state.host ? tapStoreOf(state.host) : null; if (store) out.audio = { store, selection: state.audio } }
    if (state.pick) out.pick = { reply: state.pick.reply, now: performance.now() }
    if (state.resultT !== null) out.resultT = state.resultT
    if (revision !== undefined) out.revision = revision
    return out
  },
  bundle(p: Project, revision?: number): EvidenceBundle { return evidenceBundle(p, this.inputs(revision)) },
  /** 시험용 */
  reset() { state = { host: null, audio: null, pick: null, resultT: null }; emit() },
}
