/**
 * FX-12: 이 작품의 소리를 **실시간에만** 바꾸는 연결(오프라인 WAV 내보내기에는 안 들어감 — 같은 작품을 다시 계산할 뿐이라 그 순간의 바깥 값이 없음).
 * 내보내기 알림이 이것을 정직하게 말하고 '들은 그대로'(녹음)를 가리킨다. 월드 타임라인 Pd 레인(pdLanes)은 재생기가 시각대로 다시 보내므로 WAV에도 들어감 — 여기 없음.
 */
import { PD_APP_SOURCE } from '../model/music-pd.ts'
import { PD_MIC_REC, PD_MIC_SOURCE } from '../model/music-mic.ts'
import type { MusicSection } from '../model/music.ts'
import type { Project } from '../model/types.ts'
import { isBlendNode } from '../model/blend.ts'
import { pdTdNames } from './td-back.ts'

export function liveMusicInputs(p: Pick<Project, 'composition' | 'music'>, o: { handPd?: { has(trackId: string): boolean } } = {}): string[] {
  const out: string[] = []
  const tracks = new Set((p.music?.tracks ?? []).map((t) => t.id))
  // 검토 11-26: Blender 출력이 이 작품의 음악 트랙을 겨눌 때만(다른 곳으로 가는 출력은 소리를 안 바꿈)
  const blendToMusic = p.composition.nodeOrder.some((id) => { const n = p.composition.nodes[id]; return isBlendNode(n) && (n.blend.links?.outputs ?? []).some((x) => !!x.target && tracks.has(x.target.trackId)) })
  if (blendToMusic) out.push('3D 잰 값 → 소리')
  const pd = (p.music?.tracks ?? []).filter((t) => !!t.pd?.patch)
  if (pd.some((t) => pdTdNames(t.pd!.patch).size > 0)) out.push('TD → Pd')
  if (pd.length && (p.music?.outs ?? []).some((x) => x.on && x.app === 'pd')) out.push('시퀀서 → Pd')
  if (pd.some((t) => o.handPd?.has(t.id))) out.push('손·AI로 보낸 Pd 값')
  // RUE P1.5 검토 N3: 재현 불가 입력 — 앱 그래프 소리 → Pd [adc~](WAV 길에 그래프 소리가 없어 조용). 마이크 Live(D3)도 같은 줄에 더한다(D3-T06 꼴 — 내보내기 순간 알림)
  if (pd.some((t) => t.pd!.ins?.some((x) => x.track === PD_APP_SOURCE))) out.push('앱 그래프 소리 → Pd(WAV에선 조용)')
  if (micLiveIn(p.music)) out.push('마이크 Live → Pd(기록 안 된 입력 — WAV에선 조용)') // D3-T06
  return out
}

/** D3-T06: 마이크 실시간(@mic)을 받는 Pd 입력이 있나 — 내보내기 전에 '녹음 자산으로 · 무음으로 · 취소'를 고르게 */
export const micLiveIn = (m: MusicSection | undefined): boolean => !!m?.tracks.some((t) => t.pd?.ins?.some((x) => x.track === PD_MIC_SOURCE))
/** 내보내기만(작품은 그대로): 마이크 실시간 입력을 Capture 녹음 자산으로 바꾼 사본 — 녹음이 없으면 null */
export function micToRecorded<M extends MusicSection>(m: M): M | null {
  if (!m.mic?.rec) return null
  return { ...m, tracks: m.tracks.map((t) => (t.pd?.ins?.some((x) => x.track === PD_MIC_SOURCE) ? { ...t, pd: { ...t.pd, ins: t.pd.ins.map((x) => (x.track === PD_MIC_SOURCE ? { ...x, track: PD_MIC_REC } : x)) } } : t)) }
}
