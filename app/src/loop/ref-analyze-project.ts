/**
 * REF-ATTACH-01(#111) 갈래 B — 기존 프로젝트 근거(읽기만 · 첨부 안 스크립트 실행 안 함).
 * - 르네트테이블(.cw.json): 저장된 그래프·연결·값을 그대로(parseProject) → graph · modulation(입력 → … → 출력 사슬) · expr(글로 쓴 식). 등급 structure.
 * - Max(.maxpat): 기존 원리 읽기(intakeMaxpat = parseMaxpat + analyzeMaxpat)를 그대로 쓴다 → graph(상자·선) · modulation(발진기에서 선을 따라간 생성 사슬) ·
 *   expr(gen~ 글 + 옮길 수 있는 값 사슬의 우리 식 — maxpatCandidates). 분석이 '모름'이라 한 것(빠진 의존·닫힌 외부 객체)은 notRead로.
 * - TouchDesigner(.toe)·Blender(.blend): 공개 형식 근거가 없어 파일만으로는 읽지 않는다(toe-source.ts · blend-source.ts 머리말 — 실앱 안에서 읽는 길만 있음).
 *   deps.external이 있으면(앱이 켜져 있어 기존 원리 읽기 길로 받을 수 있을 때) 그 답을 쓰고, 없으면 파일별 이유와 함께 'unsupported'.
 */
import { blendEvidence } from './ref-analyze-blend.ts'
import type { BlendScene } from './blend-sidecar.ts'
import type { AnalysisStatus, Evidence, ProjectFormat, RefAttachment } from './ref-evidence.ts'
import { parseProject } from '../model/format.ts'
import { intakeMaxpat } from './maxpat-capability.ts'
import { maxpatCandidates } from './maxpat-candidates.ts'
import { allPatchers, type MaxBox } from './maxpat-source.ts'
import type { MaxpatAnalysis } from './maxpat-analyze.ts'

export function formatOf(name: string, given?: ProjectFormat): ProjectFormat {
  if (given) return given
  const n = name.toLowerCase()
  if (n.endsWith('.cw.json') || n.endsWith('.json')) return 'renat'
  if (n.endsWith('.maxpat') || n.endsWith('.maxhelp')) return 'max'
  if (n.endsWith('.toe') || n.endsWith('.tox')) return 'td'
  if (n.endsWith('.blend')) return 'blender'
  return 'other'
}

const CHAIN_MAX = 24, CHAIN_DEPTH = 8

/** 그래프에서 시작점들로부터 끝까지(또는 깊이 상한) 간 길 — 고리는 한 번만 */
function chains(starts: readonly string[], next: (id: string) => string[], label: (id: string) => string): string[][] {
  const out: string[][] = []
  const walk = (id: string, path: string[], seen: Set<string>) => {
    if (out.length >= CHAIN_MAX) return
    const nx = next(id).filter((n) => !seen.has(n))
    if (!nx.length || path.length >= CHAIN_DEPTH) { if (path.length >= 2) out.push(path.map(label)); return }
    for (const n of nx) walk(n, [...path, n], new Set(seen).add(n))
  }
  for (const s of starts) walk(s, [s], new Set([s]))
  return out
}

/** 르네트테이블 작품 → 근거 */
export function renatEvidence(text: string, a: RefAttachment): AnalysisStatus {
  const r = parseProject(text)
  if (!r.ok) return { state: 'failed', why: `작품 파일을 읽지 못함: ${r.error.message}` }
  const c = r.document.composition, nodes = c.nodeOrder.map((id) => c.nodes[id]!).filter(Boolean)
  const edges = c.edgeOrder.map((id) => c.edges[id]!).filter(Boolean)
  const out = new Map<string, string[]>(); for (const e of edges) out.set(e.source.nodeId, [...(out.get(e.source.nodeId) ?? []), e.target.nodeId])
  const hasIn = new Set(edges.map((e) => e.target.nodeId))
  const lab = (id: string) => { const n = c.nodes[id]; return n ? `${n.label}(${n.kind})` : id }
  const ch = chains(nodes.filter((n) => !hasIn.has(n.id)).map((n) => n.id), (id) => out.get(id) ?? [], lab)
  const exprs = nodes.filter((n) => n.code?.source).map((n) => `${n.label}: ${n.code!.source}`)
  const ev: Evidence[] = [
    { id: `${a.id}:graph`, attachmentId: a.id, feature: 'graph', grade: 'structure', method: '저장된 작품 그래프(parseProject)',
      summary: `노드 ${nodes.length}개 · 연결 ${edges.length}개 (${nodes.slice(0, 6).map((n) => n.label).join(', ')}${nodes.length > 6 ? ' …' : ''})`,
      data: { nodes: nodes.map((n) => ({ id: n.id, kind: n.kind, label: n.label, mock: n.mock, params: n.params.map((p) => ({ id: p.id, label: p.label, base: p.base, min: p.min, max: p.max })) })), edges: edges.map((e) => ({ from: `${e.source.nodeId}.${e.source.portId}`, to: `${e.target.nodeId}.${e.target.portId}` })) } },
    { id: `${a.id}:modulation`, attachmentId: a.id, feature: 'modulation', grade: 'structure', method: '연결을 따라간 입력 → 출력 사슬',
      summary: ch.length ? `생성 사슬 ${ch.length}개: ${ch.slice(0, 3).map((x) => x.join(' → ')).join(' | ')}` : '이어진 사슬 없음', data: { chains: ch } },
  ]
  if (exprs.length) ev.push({ id: `${a.id}:expr`, attachmentId: a.id, feature: 'expr', grade: 'structure', method: '노드에 글로 쓴 식', summary: `식 ${exprs.length}개: ${exprs.slice(0, 2).join(' · ')}`, data: { exprs } })
  const mocks = nodes.filter((n) => n.mock).map((n) => n.label)
  return { state: 'ok', evidence: ev, notRead: mocks.length ? [`MOCK 노드(실제 계산 아님 — 구조만 참고): ${mocks.join(', ')}`] : [] }
}

/** Max에서 소리를 만드는 물체(발진기·잡음) — 생성 사슬의 시작점. ASSUMPTION: 이 목록 밖 발진기는 시작점으로 안 봄(사슬은 그대로 다른 길로 나올 수 있음) */
export const MAX_SOURCES = new Set(['cycle~', 'saw~', 'phasor~', 'tri~', 'rect~', 'noise~', 'pink~', 'osc~', 'lfo~', 'rand~', 'sig~', 'click~', 'line~', 'curve~', 'adsr~', 'metro', 'counter'])

/** Max 분석 → 근거(읽은 분석 하나에서) */
export function maxEvidence(an: MaxpatAnalysis, a: RefAttachment): AnalysisStatus {
  const pats = allPatchers(an.source.root), boxes = new Map<string, MaxBox>()
  for (const p of pats) for (const b of p.boxes) boxes.set(b.path, b)
  const key = (pPath: string, id: string) => (pPath === '/' ? `/${id}` : `${pPath}/${id}`)
  const next = new Map<string, string[]>(), edges: { from: string; to: string }[] = []
  for (const p of pats) for (const l of p.lines) {
    if (l.disabled) continue
    const f = key(p.path, l.from.box), t = key(p.path, l.to.box)
    edges.push({ from: `${f}:${l.from.port}`, to: `${t}:${l.to.port}` })
    next.set(f, [...(next.get(f) ?? []), t])
  }
  const lab = (path: string) => { const b = boxes.get(path); return b ? (b.text ?? b.cls) : path }
  const starts = [...boxes.values()].filter((b) => MAX_SOURCES.has(b.cls)).map((b) => b.path)
  const ch = chains(starts, (id) => next.get(id) ?? [], lab)
  // 변조 = 소리 만드는 물체가 다른 소리 만드는 물체·곱하기로 들어가는 사슬(FM·AM·링 변조 등) — 한 줄로 구분해 둠
  const modKinds = ch.map((c) => {
    const heads = c.map((x) => x.split(/\s+/)[0]!)
    const srcIdx = heads.map((h, i) => (MAX_SOURCES.has(h) ? i : -1)).filter((i) => i >= 0)
    if (srcIdx.length >= 2) return '발진기 → 발진기(주파수·위상 변조)'
    if (heads.some((h) => h === '*~')) return '발진기 → 곱하기(세기 변조)'
    if (heads.some((h) => h === '+~')) return '발진기 → 더하기(섞기·치우침)'
    return '사슬'
  })
  const cand = maxpatCandidates(an)
  const exprs = [
    ...an.code.filter((k) => k.code).map((k) => `${k.at} (${k.lang}): ${k.code!.slice(0, 300)}`),
    ...cand.cands.filter((k) => k.kind === 'maxpat-chain').map((k) => `${k.target}: ${(k as { rule: { source: string } }).rule.source}`),
  ]
  const ev: Evidence[] = [
    { id: `${a.id}:graph`, attachmentId: a.id, feature: 'graph', grade: 'structure', method: 'maxpat JSON 파싱(기존 원리 읽기 intakeMaxpat)',
      summary: `상자 ${boxes.size}개 · 선 ${edges.length}개 · 소리 만드는 물체 ${starts.length}개(${[...new Set(starts.map((s) => boxes.get(s)!.cls))].join(', ') || '없음'})`,
      data: { nodes: [...boxes.values()].map((b) => ({ id: b.path, kind: b.cls, label: b.text ?? b.cls })), edges } },
    { id: `${a.id}:modulation`, attachmentId: a.id, feature: 'modulation', grade: 'structure', method: '발진기에서 선을 따라간 생성 사슬(maxpat 선 그대로)',
      summary: ch.length ? `생성 사슬 ${ch.length}개: ${ch.slice(0, 3).map((c, i) => `${c.join(' → ')} [${modKinds[i]}]`).join(' | ')}` : '발진기에서 이어진 사슬 없음',
      data: { chains: ch, kinds: modKinds } },
  ]
  if (exprs.length) ev.push({ id: `${a.id}:expr`, attachmentId: a.id, feature: 'expr', grade: 'structure', method: 'gen~ 글 그대로 · 값 사슬을 우리 식으로(기존 maxpatCandidates)', summary: `식 ${exprs.length}개: ${exprs[0]!.slice(0, 120)}`, data: { exprs } })
  const notRead = [
    ...an.deps.filter((d) => d.status === 'missing' || d.status === 'unknown').map((d) => `${d.name}(${d.kind}) — ${d.detail}`),
    ...an.facts.filter((f) => f.grade === 'UNAVAILABLE').map((f) => `${f.at}: ${f.says}`),
    ...cand.refused.slice(0, 6).map((r) => `${r.at} 식으로 못 옮김: ${r.why}`),
  ].slice(0, 20)
  return { state: notRead.length ? 'partial' : 'ok', evidence: ev, notRead, ...(notRead.length ? { why: '일부는 파일만으로 확인 못 함(빠진 의존·닫힌 외부 객체)' } : {}) } as AnalysisStatus
}

export interface ProjectDeps {
  /** TD·Blender 앱이 켜져 있을 때 기존 원리 읽기 길로 받은 결과(없으면 파일만으로는 못 읽음) */
  external?: (format: 'td' | 'blender', file: Blob, a: RefAttachment, signal: AbortSignal) => Promise<AnalysisStatus | null>
  /**
   * BLEND-EMBED-01(#112): 앱에 넣은 Blender 실행기(헤드리스 사이드카)로 .blend를 읽음 — 실행기가 없거나 못 읽으면 null(→ 아래 이유).
   * 읽기만(원본 그대로 · 파일 안 Python 자동 실행 끔). 결과는 ref-analyze-blend.ts blendEvidence로 근거가 됨.
   */
  blend?: (file: Blob, a: RefAttachment, signal: AbortSignal) => Promise<BlendScene | null>
}

export const PROJECT_MAX_CHARS = 4_000_000

export async function analyzeProject(file: Blob, a: RefAttachment, signal: AbortSignal, deps: ProjectDeps = {}): Promise<AnalysisStatus> {
  const fmt = formatOf(a.name, a.format)
  if (fmt === 'td' || fmt === 'blender') {
    const app = fmt === 'td' ? 'TouchDesigner' : 'Blender', ext = fmt === 'td' ? '.toe' : '.blend'
    if (fmt === 'blender' && deps.blend) {
      const scene = await deps.blend(file, a, signal)
      if (signal.aborted) throw new DOMException('취소됨', 'AbortError')
      if (scene) return blendEvidence(scene, a)
    }
    const got = deps.external ? await deps.external(fmt, file, a, signal) : null
    if (got) return got
    return { state: 'unsupported', why: `${ext}는 공개된 파일 형식 근거가 없어 파일만으로는 읽지 않아요 — ${app}에서 열어 두면 기존 원리 읽기(실앱 안 읽기 전용 분석)로 받을 수 있어요${fmt === 'blender' ? ' · 앱에 넣은 Blender 실행기가 있으면 그것으로 읽어요(이 실행본에는 없음)' : ''}` }
  }
  if (fmt === 'other') return { state: 'unsupported', why: `모르는 프로젝트 형식(${a.name}) — 르네트테이블(.cw.json)·Max(.maxpat)만 파일로 읽어요` }
  if (file.size > PROJECT_MAX_CHARS * 4) return { state: 'failed', why: `파일이 너무 큼(${Math.round(file.size / 1e6)}MB)` }
  const text = await file.text()
  if (signal.aborted) throw new DOMException('취소됨', 'AbortError')
  if (fmt === 'renat') return renatEvidence(text, a)
  const r = intakeMaxpat(text, a.name)
  if (!r.ok) return { state: 'failed', why: `Max 패치를 읽지 못함: ${r.error}` }
  return maxEvidence(r.analysis, a)
}
