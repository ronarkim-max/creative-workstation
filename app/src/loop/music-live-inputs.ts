/**
 * FX-12: 이 작품의 소리를 **실시간에만** 바꾸는 연결(오프라인 WAV 내보내기에는 안 들어감 — 같은 작품을 다시 계산할 뿐이라 그 순간의 바깥 값이 없음).
 * 내보내기 알림이 이것을 정직하게 말하고 '들은 그대로'(녹음)를 가리킨다. 월드 타임라인 Pd 레인(pdLanes)은 재생기가 시각대로 다시 보내므로 WAV에도 들어감 — 여기 없음.
 */
import type { Project } from '../model/types.ts'
import { isBlendNode } from '../model/blend.ts'
import { pdTdNames } from './td-back.ts'

export function liveMusicInputs(p: Pick<Project, 'composition' | 'music'>): string[] {
  const out: string[] = []
  const blendToMusic = p.composition.nodeOrder.some((id) => { const n = p.composition.nodes[id]; return isBlendNode(n) && (n.blend.links?.outputs.length ?? 0) > 0 })
  if (blendToMusic) out.push('3D 잰 값 → 소리')
  const pd = (p.music?.tracks ?? []).filter((t) => !!t.pd?.patch)
  if (pd.some((t) => pdTdNames(t.pd!.patch).size > 0)) out.push('TD → Pd')
  if (pd.length && (p.music?.outs ?? []).some((o) => o.on && o.app === 'pd')) out.push('시퀀서 → Pd')
  return out
}
