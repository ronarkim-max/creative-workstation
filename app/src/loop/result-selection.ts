/**
 * PK-05 결과 화면 고르기 → 선택 계약(SelectionReply). 지금 고르기(ObjectSelection: 실제 입자·3D 표면·MOCK 입자·도형)는 그대로 두고,
 * "그 결과를 실제로 만든 것"을 계산 주인(executor-contract)·근거 등급과 함께 돌려준다. 저장하지 않음(작업공간 상태).
 * TD 합성 그림 위에서 고르면(FOUR-01 pickThrough) 그 픽셀은 앱 그림 + TD(+Blender)가 섞인 것 — 앱 쪽 후보만 정확히 알고
 * TD·Blender가 그 픽셀에 얼마나 기여했는지는 모른다고 말한다(PK-07이 TD 쪽 원인을 채움). 빈 테두리·오래된 장은 unknown + 이유.
 */
import type { NodeId, Project } from '../model/types.ts'
import type { ObjectSelection } from './object.ts'
import { executionContract, ENGINE_NAMES, type ExecutionContract, type Observed } from './executor-contract.ts'
import { framePixel, type FrameManifest, type SelectionCandidate, type SelectionReply } from './selection-contract.ts'

/** TD 그림 위에서 고를 때의 근거: 지금 보이는 TD 장과 클릭 자리 */
export interface ThroughFrame { frame: FrameManifest; x: number; y: number; now: number; staleMs?: number }

const MOCK_PARTICLES = 'node-particle-motion'

/**
 * 결과 화면에 겹쳐 보이는 외부 그림 canvas의 data-* 에서 FrameManifest를 만든다(contain 맞춤 — external-picture.tsx 그리기와 같은 계산).
 * data-frame-size="WxH"(필수) · data-frame-id · data-frame-at(받은 시각 performance.now() ms) — 없으면 장 번호 0·받은 시각 모름(=now, 오래됨 판정 안 함).
 */
export function throughFrameFrom(source: string, data: { frameSize?: string; frameId?: string; frameAt?: string }, W: number, H: number, x: number, y: number, now: number): ThroughFrame | null {
  const fs = data.frameSize?.split('x').map(Number)
  if (!fs || fs.length !== 2 || !(fs[0]! > 0 && fs[1]! > 0) || !(W > 0 && H > 0)) return null
  const [fw, fh] = fs as [number, number], s = Math.min(W / fw, H / fh), w = fw * s, h = fh * s
  const at = Number(data.frameAt)
  return { frame: { source, frameId: Number(data.frameId) || 0, width: fw, height: fh, view: { x: (W - w) / 2, y: (H - h) / 2, w, h }, receivedAt: Number.isFinite(at) && data.frameAt ? at : now }, x, y, now }
}

export function selectedNodeIds(sel: ObjectSelection): { nodeId: NodeId; what: string }[] {
  const out: { nodeId: NodeId; what: string }[] = []
  for (const s of sel.sim ?? []) out.push({ nodeId: s.nodeId, what: `입자 ${s.indices.length}개` })
  for (const f of sel.form ?? []) out.push({ nodeId: f.nodeId, what: '3D 표면' })
  for (const x of sel.push ?? []) out.push({ nodeId: x.nodeId, what: `밀어내기 입자 #${x.id}(세대 ${x.gen} · ${x.backend === 'webgpu' ? 'GPU에서 읽은 조각' : 'CPU 배열'})` })
  for (const id of sel.shapes) out.push({ nodeId: id, what: '도형' })
  if (sel.particles.length) out.push({ nodeId: MOCK_PARTICLES, what: `궤도 입자 ${sel.particles.length}개` })
  return out
}

export function replyForPick(p: Project, sel: ObjectSelection, through?: ThroughFrame, observed?: Observed, contract?: ExecutionContract): SelectionReply {
  const k = contract ?? executionContract(p, observed)
  const query: SelectionReply['query'] = through ? { kind: 'pixel', frame: through.frame, x: through.x, y: through.y } : { kind: 'pixel', frame: { source: 'app', frameId: 0, width: 0, height: 0, view: { x: 0, y: 0, w: 0, h: 0 }, receivedAt: 0 }, x: 0, y: 0 }
  if (through) {
    if (!framePixel(through.frame, through.x, through.y)) return { query, candidates: [], unknown: '그림 밖(빈 테두리)을 골랐어요' }
    if (through.now - through.frame.receivedAt > (through.staleMs ?? 1500)) return { query, candidates: [], unknown: `${through.frame.source} 그림이 ${Math.round((through.now - through.frame.receivedAt) / 100) / 10}초 전 장이라(새 장이 안 옴) 지금 무엇이 그 자리에 있는지 몰라요` }
  }
  const seen = new Set<NodeId>(), candidates: SelectionCandidate[] = []
  for (const { nodeId, what } of selectedNodeIds(sel)) {
    if (seen.has(nodeId)) continue
    seen.add(nodeId)
    const c = k.nodes.find((n) => n.nodeId === nodeId)
    if (!c) { candidates.push({ owner: { engineId: 'app-cpu', access: 'OBSERVABLE_ONLY', readPermission: true, writePermission: false }, nodeId, evidence: 'UNAVAILABLE', why: `${what} — 이 작품 그래프에 ${nodeId}가 없어요(지워졌거나 다른 버전)` }); continue }
    const why = c.owner.engineId === 'mock' ? `${what} — 가짜(Mock) 계산이라 실제 생성 구조가 아님` : `${what} — ${ENGINE_NAMES[c.owner.engineId]}가 이 작품의 ${c.label}로 실제 계산`
    candidates.push({ owner: c.owner, nodeId, evidence: c.evidence, why })
  }
  if (!candidates.length) return { query, candidates, unknown: through ? '그 자리에 앱이 그린 물체가 없어요 — TD·Blender 쪽 물체 고르기는 아직(PK-06·07)' : '그 자리에 고를 물체가 없어요' }
  const reply: SelectionReply = { query, candidates }
  if (through) {
    // 독립 검토 #7: 그 픽셀의 TD 주인 연산자는 모름 — 그래프의 아무 TD 노드를 붙이지 않고 엔진만
    candidates.push({ owner: { engineId: 'td', access: 'OBSERVABLE_ONLY', readPermission: true, writePermission: false }, evidence: 'HYPOTHESIS', why: 'TD 합성 — 이 픽셀에는 TD(그리고 이어져 있으면 Blender) 그림도 섞여 있어요. 얼마나 기여했는지는 아직 몰라요' })
    reply.ambiguous = '앱 그림과 TD·Blender 그림이 한 픽셀에 섞인 합성 — 앱 쪽 물체는 정확, 외부 기여는 미확인'
  } else if (candidates.length > 1) reply.ambiguous = '여러 물체를 함께 골랐어요(끌어 고르기·Shift)'
  return reply
}

const GRADE_TEXT: Record<string, string> = { SOURCE_VERIFIED: '코드 확인', RUNTIME_OBSERVED: '실행 중 관찰', EXPERIMENT_SUPPORTED: '실험 근거', RECONSTRUCTED: '재구성', HYPOTHESIS: '추정', UNAVAILABLE: '근거 없음' }
/** 사람이 읽는 한 줄씩 */
export function replyLines(r: SelectionReply): string[] {
  if (r.unknown) return [`모름 · ${r.unknown}`]
  return [...r.candidates.map((c) => `${ENGINE_NAMES[c.owner.engineId]} · ${GRADE_TEXT[c.evidence] ?? c.evidence} · ${c.why}`), ...(r.ambiguous ? [`하나로 못 정함 · ${r.ambiguous}`] : [])]
}
