/**
 * REF-ATTACH-01(#111) 갈래 A — 분석기 자리. 11-17 갈래 B(`app/src/loop/ref-analyze.ts` analyzeRef)와 합침 → `ANALYZER`가 진짜 분석기.
 * `defaultAnalyzer`(옛 자리 — 시험·대체용)는 정직하게:
 * - 르네트 테이블 프로젝트(.cw.json): 저장된 그래프(노드·연결)를 실제로 읽음(구조 = 원본의 사실) — 내용이 맞지 않으면 'failed'
 * - 사진·영상·Max·TouchDesigner·Blender: '분석기 없음'으로 쓸 수 없음(지어내지 않음)
 * 원본은 읽기만(File.text). 첨부 안 스크립트는 실행하지 않는다.
 */
import type { AnalysisStatus, Evidence, RefAttachment, TimeSpan } from '../loop/ref-evidence.ts'
import { analyzeRef } from '../loop/ref-analyze.ts'

/** opts.spans: 프롬프트에 적은 영상 구간(만들 때 다시 읽기 — C) */
export type RefAnalyzer = (file: File, attachment: RefAttachment, signal: AbortSignal, opts?: { spans?: readonly TimeSpan[] }) => Promise<AnalysisStatus>

const aborted = (signal: AbortSignal) => { if (signal.aborted) throw new DOMException('취소됨', 'AbortError') }

/** 르네트 테이블 저장 파일에서 그래프만 — format.ts 전체 검사는 B의 몫(여기는 열쇠 모양만 확인) */
async function readRenat(file: File, a: RefAttachment, signal: AbortSignal): Promise<AnalysisStatus> {
  const text = await file.text(); aborted(signal)
  let doc: unknown
  try { doc = JSON.parse(text) } catch { return { state: 'failed', why: 'JSON으로 읽을 수 없어요(깨졌거나 르네트 테이블 저장 파일이 아님)' } }
  const comp = (doc as { composition?: { nodes?: Record<string, { kind?: string; label?: string }>; edges?: Record<string, { source?: { nodeId?: string }; target?: { nodeId?: string } }> } })?.composition
  if (!comp || typeof comp.nodes !== 'object' || !comp.nodes) return { state: 'failed', why: '르네트 테이블 작품 구조(composition.nodes)가 없어요' }
  const nodes = Object.entries(comp.nodes).map(([id, n]) => ({ id, kind: String(n?.kind ?? '?'), label: String(n?.label ?? id) }))
  const edges = Object.values(comp.edges ?? {}).map((e) => ({ from: String(e?.source?.nodeId ?? '?'), to: String(e?.target?.nodeId ?? '?') }))
  const ev: Evidence = { id: `${a.id}-graph`, attachmentId: a.id, feature: 'graph', grade: 'structure', method: '르네트 테이블 저장 파일 JSON 읽기',
    summary: `노드 ${nodes.length}개(${nodes.slice(0, 6).map((n) => n.label).join('·')}${nodes.length > 6 ? '…' : ''}) · 연결 ${edges.length}개`, data: { nodes, edges } }
  return { state: 'ok', evidence: [ev], notRead: ['값·식(기본 분석기는 구조만 읽음)'] }
}

export const defaultAnalyzer: RefAnalyzer = async (file, a, signal) => {
  aborted(signal)
  if (a.kind === 'project' && a.format === 'renat') return readRenat(file, a, signal)
  const what = a.kind === 'image' ? '사진' : a.kind === 'video' ? '영상' : `${a.format ?? ''} 프로젝트`
  return { state: 'unsupported', why: `${what} 분석기가 아직 없어요` }
}

/** 지금 쓰는 분석기 — 갈래 B(ref-analyze.ts, 실제 픽셀·프레임·소리·Max/르네트 구조 읽기)를 씀. defaultAnalyzer는 시험·대체용으로 남김 */
export const ANALYZER: RefAnalyzer = (file, a, signal, opts) => analyzeRef(file, a, signal, opts?.spans?.length ? { spans: opts.spans } : {})
