/**
 * D8-B·C: 내장 Blender 3D 뷰포트의 편집 모드(Tab) — 고른 메시 물체 하나의 **실제 Blender 메시**(사이드카가 읽어 준 기본 메시)를 점·변·면으로 고르고 고친다.
 *  - 1/2/3 = 점·변·면 고르기 · 누르기 = 고르기(Shift = 더하기/빼기) · B = 상자 · A = 모두 · Alt+A = 없음
 *  - G·R·S(숫자 입력·X/Y/Z·Ctrl 눈금 — 물체 모드와 같은 손) · E = 밀어내기(끈 만큼) · M = 가운데로 합치기 · 나누기 = 단추(한 단계)
 *  - 확정 = 작품 명령 한 칸(실행 취소 한 칸). 끌기 중 미리 보기는 앱 안 계산만(사이드카를 부르지 않음) · 메시 다시 읽기 = 확정·실행 취소 뒤 새 평가에 한 번(D8-T08).
 *  - D8-BEVEL: Ctrl+B = 모서리 깎기(끌어서 폭 · 휠 분할 · V 변/점 — blend-mesh-bevel.ts) · 확정 = mesh-op bevel 한 칸.
 *  - 못 고치는 메시(셰이프 키·다중 해상도·링크·너무 큼)·속성을 잃는 연산 = 이유와 거절(D8-T07 — 근사·지우기 없음). 위상이 바뀌면 고른 번호를 다시 정하고 다시 볼 잇기를 띠에(D8-T06).
 */
import { useEffect, useRef, useState } from 'react'
import type { DocumentStore } from '../model/history.ts'
import type { NodeId } from '../model/types.ts'
import { meshBinding, type MeshBinding, type MeshMode, type MeshOpKind } from '../model/blend-mesh.ts'
import { meshTopologyNote } from '../loop/blend-topology.ts'
import { dispatchBlendEdits } from './blend-client.ts'
import { readMesh } from './blend-mesh-client.ts'
import { boxAt, cageOf, commitVerts, opPair, pickAt, pivotOfSel, previewPoints, project, selEdges, selFaces, selectionAfter, toggle, vertCount, worldAt, faceVerts, type Cage } from './blend-mesh-edit.ts'
import { bevelPair, type BevelAffect } from './blend-mesh-bevel.ts'
import { tableRow, type MeshParams, type MeshTableKind } from '../model/blend-mesh-ops.ts'
import { tablePair } from './blend-mesh-edit.ts'
import { toScreen, type OrbitView, type TransformNow, type V3 } from './blend-orbit.ts'

export interface MeshEditState { object: string; cage: Cage | null; sel: Set<number>; mode: MeshMode }
const KIND_LABEL = (k: MeshOpKind) => (k === 'extrude' ? '밀어내기' : k === 'merge' ? '가운데로 합치기' : k === 'subdivide' ? '나누기' : tableRow(k).label)
/** D8-OPS 연산 칸의 미리 보기(버릴 사본의 결과 — 세계 선분) */
export interface TablePreview { kind: MeshTableKind; key: string; lines: [V3, V3][] | null; counts: [number, number, number] | null; why: string | null; busy: boolean }
/** 고르기 모드 → 그 연산의 모드(깎기는 면 모드면 변으로 — 고른 면의 변) · 맞는 모드가 없으면 null */
export const tableMode = (kind: MeshTableKind, mode: MeshMode): MeshMode | null => (mode in tableRow(kind).modes ? mode : kind === 'bevel' && mode === 'face' ? 'edge' : null)
const editsKey = (store: DocumentStore | null | undefined, nodeId: NodeId) => {
  const n = store?.getSnapshot().document.composition.nodes[nodeId]
  return n?.blend ? `${n.blend.asset.copy}|${n.blend.edits.length}` : ''
}

export function useMeshEdit(o: { nodeId: NodeId; store?: DocumentStore | null; evalSeq: number; onStatus: (t: string | null) => void }) {
  const [st, setSt] = useState<MeshEditState | null>(null)
  const live = useRef<MeshEditState | null>(null); live.current = st
  /** 다음에 읽은 메시를 어떻게 받을지(방금 한 위상 연산 · 그 전 케이지·고르기) */
  const after = useRef<{ kind: MeshOpKind | null; before: Cage; sel: Set<number> } | null>(null)
  const fetched = useRef(''), inflight = useRef(false)
  /** 명세 D8 MeshBinding — 지난번 읽은 것(위상이 바뀌면 전·후를 맞대 T06 표시) */
  const bind = useRef<MeshBinding | null>(null)
  /** 확정한 점 자리 — 다시 읽기가 올 때까지 미리 보기 그대로(제자리로 튀지 않게) */
  const [held, setHeld] = useState<Map<number, V3> | null>(null)
  const [note, setNote] = useState<string | null>(null)

  const read = async (object: string, first: boolean) => {
    if (inflight.current) return
    inflight.current = true
    const key = editsKey(o.store, o.nodeId)
    try {
      const r = await readMesh(o.nodeId, object)
      if (live.current?.object !== object && !first) return
      if (!r.ok) { setHeld(null); o.onStatus(`메시를 못 읽었어요: ${r.why}`); if (first) setSt(null); return } // 검토 1차 7: 확정한 미리 보기 자리를 남기지 않음(다시 읽기 실패 = 사이드카 값 모름)
      if (!('mesh' in r)) return
      const c = cageOf(r.mesh)
      if ('why' in c) { setHeld(null); o.onStatus(`이 메시는 앱 편집 모드로 못 고쳐요 — ${c.why}`); setSt(null); return } // D8-T07: 이유와 거절
      fetched.current = key
      setHeld(null)
      const b1 = meshBinding(r.mesh)
      const prev = live.current, a = after.current; after.current = null
      if (first || !prev?.cage) { bind.current = b1; setSt({ object, cage: c, sel: new Set(), mode: prev?.mode ?? 'vert' }); o.onStatus(`편집 모드 · ${object} · 점 ${vertCount(c)}개 · 1/2/3 점·변·면 · G·R·S · E 밀어내기 · M 합치기 · Tab 끝`); return }
      if (prev.cage.topo === c.topo) { bind.current = b1; setSt({ ...prev, cage: c }); return }
      // D8-T06: 위상이 바뀜 — 예전 번호로 고른 것은 무효, 그 물체 포트의 잇기는 다시 확인(저절로 고치지 않음)
      const sel = selectionAfter(prev.cage, c, prev.sel, a && a.before.topo === prev.cage.topo ? a.kind : null)
      const b0 = bind.current, project = o.store?.getSnapshot().document
      const n = b0 && b1 && project ? meshTopologyNote(project, o.nodeId, b0, b1, { before: [vertCount(prev.cage), 0, prev.cage.sizes.length], after: [vertCount(c), 0, c.sizes.length] }) : null
      bind.current = b1
      setNote(n?.text ?? null)
      setSt({ ...prev, cage: c, sel })
    } finally { inflight.current = false }
  }
  // 확정·실행 취소 뒤: 작품 기록이 바뀌었고 새 평가가 왔을 때만 한 번 다시 읽음(재생 중 잇기로 평가가 돌아도 기록이 같으면 안 읽음 — D8-T08)
  useEffect(() => {
    const s = live.current
    if (!s || inflight.current || editsKey(o.store, o.nodeId) === fetched.current) return
    void read(s.object, false)
  }, [o.evalSeq]) // eslint-disable-line react-hooks/exhaustive-deps

  const enter = (object: string) => { if (!o.store) { o.onStatus('여기서는 장면을 고칠 수 없어요(읽기만)'); return } setNote(null); setSt({ object, cage: null, sel: new Set(), mode: live.current?.mode ?? 'vert' }); void read(object, true) }
  const exit = () => { setSt(null); setHeld(null); setNote(null); after.current = null; o.onStatus(null) }
  const setSel = (sel: Set<number>) => { const s = live.current; if (s) setSt({ ...s, sel }) }
  const pick = (v: OrbitView, W: number, H: number, x: number, y: number, more: boolean) => {
    const s = live.current; if (!s?.cage) return
    setSel(toggle(s.sel, pickAt(s.cage, s.mode, project(s.cage, v, W, H), x, y), more))
  }
  const box = (v: OrbitView, W: number, H: number, r: { x0: number; y0: number; x1: number; y1: number }, sub: boolean) => {
    const s = live.current; if (!s?.cage) return
    const hit = boxAt(s.cage, s.mode, project(s.cage, v, W, H), r), out = new Set(s.sel)
    for (const i of hit) if (sub) out.delete(i); else out.add(i)
    setSel(out)
  }
  const all = (on: boolean) => { const s = live.current; if (s?.cage) setSel(on ? new Set(Array.from({ length: vertCount(s.cage) }, (_, i) => i)) : new Set()) }
  const setMode = (mode: MeshMode) => { const s = live.current; if (s) setSt({ ...s, mode }) }
  const pivot = st?.cage ? pivotOfSel(st.cage, st.sel) : null
  /** G·R·S 확정 → mesh-verts 한 칸 */
  const commit = (t: TransformNow) => {
    const s = live.current; if (!s?.cage || !o.store) return
    const pv = pivotOfSel(s.cage, s.sel); if (!pv) return
    const r = commitVerts(s.cage, s.sel, t, pv)
    if (!r) return
    if ('why' in r) { o.onStatus(r.why); return }
    const name = t.kind === 'move' ? '옮기기' : t.kind === 'rotate' ? '돌리기' : '크기'
    const d = dispatchBlendEdits(o.store, o.nodeId, [r], `메시 ${name} · ${s.object} 점 ${r.edit.op === 'mesh-verts' ? r.edit.verts.length : 0}개`)
    if (!d.ok) { o.onStatus(`못 고쳤어요: ${d.error.message}`); return }
    setHeld(previewPoints(s.cage, s.sel, t, pv))
    o.onStatus(null)
  }
  /** E(끈 만큼 — offset 세계) · M · 나누기: 버릴 사본에서 먼저 시험(속성을 잃으면 거절) → 작품 명령 한 칸 */
  const op = async (kind: MeshOpKind, offset: V3 = [0, 0, 0]) => {
    const s = live.current; if (!s?.cage || !o.store) return
    await run(kind, opPair(s.cage, s.sel, kind, s.mode, offset))
  }
  /** D8-BEVEL: Ctrl+B 확정 — 폭(로컬)·분할 수 그대로 mesh-op bevel 한 칸(같은 길: 미리 시험 → 작품 명령) */
  const bevel = async (affect: BevelAffect, width: number, segments: number) => {
    const s = live.current; if (!s?.cage || !o.store) return
    await run('bevel', bevelPair(s.cage, s.sel, affect, width, segments))
  }
  /** D8-OPS 연산 칸: 미리 보기 = 버릴 사본에서 그 연산(사이드카 mesh try + geometry — 장면은 그대로) · 확정 = 같은 길(run) · 취소 = 미리 보기만 지움 */
  const [tpv, setTpv] = useState<TablePreview | null>(null)
  const tpvSeq = useRef(0)
  const previewTable = async (kind: MeshTableKind, params: MeshParams) => {
    const s = live.current; if (!s?.cage) return
    const c = s.cage, mode = tableMode(kind, s.mode), key = JSON.stringify([kind, mode, [...s.sel], params]), seq = ++tpvSeq.current
    if (!mode) { setTpv({ kind, key, lines: null, counts: null, why: `${tableRow(kind).label}: ${Object.keys(tableRow(kind).modes).map((m) => (m === 'vert' ? '점' : m === 'edge' ? '변' : '면')).join('·')} 모드에서 해요`, busy: false }); return }
    const pair = tablePair(c, s.sel, kind, mode, params, 'ck-preview')
    if ('why' in pair) { setTpv({ kind, key, lines: null, counts: null, why: pair.why, busy: false }); return }
    if (pair.edit.op !== 'mesh-op') return
    setTpv({ kind, key, lines: null, counts: null, why: null, busy: true })
    const t = await readMesh(o.nodeId, s.object, pair.edit, true)
    if (seq !== tpvSeq.current || live.current?.cage?.topo !== c.topo) return
    if (!t.ok || !('try' in t)) { setTpv({ kind, key, lines: null, counts: null, why: t.ok ? '미리 보기 답이 아니에요' : t.why, busy: false }); return }
    if (!t.try.ok) { setTpv({ kind, key, lines: null, counts: null, why: t.try.why, busy: false }); return }
    const co = t.try.co, ed = t.try.edges, m = c.matrix, w = (i: number): V3 => { const x = co![3 * i]!, y = co![3 * i + 1]!, z = co![3 * i + 2]!; return [m[0]! * x + m[1]! * y + m[2]! * z + m[3]!, m[4]! * x + m[5]! * y + m[6]! * z + m[7]!, m[8]! * x + m[9]! * y + m[10]! * z + m[11]!] }
    const lines: [V3, V3][] = []; if (co && ed) for (let k = 0; k < ed.length && k < 40000; k += 2) lines.push([w(ed[k]!), w(ed[k + 1]!)])
    setTpv({ kind, key, lines, counts: t.try.counts, why: null, busy: false })
  }
  const cancelTable = () => { tpvSeq.current++; setTpv(null) }
  const commitTable = async (kind: MeshTableKind, params: MeshParams) => {
    const s = live.current; if (!s?.cage || !o.store) return
    const mode = tableMode(kind, s.mode); if (!mode) { o.onStatus(`${tableRow(kind).label}: 이 고르기 모드에서는 못 해요`); return }
    cancelTable()
    await run(kind, tablePair(s.cage, s.sel, kind, mode, params))
  }
  const run = async (kind: MeshOpKind, pair: ReturnType<typeof opPair>) => {
    const s = live.current; if (!s?.cage || !o.store) return
    const store = o.store, c = s.cage
    if ('why' in pair) { o.onStatus(pair.why); return }
    if (pair.edit.op !== 'mesh-op') return
    o.onStatus(`${KIND_LABEL(kind)} 시험 중…`)
    const t = await readMesh(o.nodeId, s.object, pair.edit)
    if (live.current?.cage?.topo !== c.topo) { o.onStatus('그사이 메시가 바뀌었어요 — 다시 해요'); return }
    if (!t.ok) { o.onStatus(`${KIND_LABEL(kind)}: ${t.why}`); return }
    if (!('try' in t)) return
    if (!t.try.ok) { o.onStatus(`${KIND_LABEL(kind)}을(를) 안 했어요 — ${t.try.why}`); return } // D8-T07
    after.current = { kind, before: c, sel: new Set(s.sel) }
    const d = dispatchBlendEdits(store, o.nodeId, [pair], `메시 ${KIND_LABEL(kind)} · ${s.object}`)
    if (!d.ok) { after.current = null; o.onStatus(`못 고쳤어요: ${d.error.message}`); return }
    o.onStatus(`${KIND_LABEL(kind)} · 점 ${vertCount(c)}→${t.try.counts[0]} · 면 ${c.sizes.length}→${t.try.counts[2]} — 실행 취소 한 번으로 되돌려요`)
  }
  return { st, pivot, held, note, enter, exit: () => { cancelTable(); exit() }, pick, box, all, setMode, commit, op, bevel, tpv, previewTable, cancelTable, commitTable }
}
export type MeshEditApi = ReturnType<typeof useMeshEdit>

/** 케이지 그리기(SVG) — 점·변(고른 것 주황) · 면 모드는 고른 면을 칠함. 미리 보기 자리(끌기 중·확정 뒤 다시 읽기 전)가 있으면 그 자리로 */
export function MeshCage(p: { me: MeshEditApi; view: OrbitView; W: number; H: number; preview: Map<number, V3>; /** D8-BEVEL 끄는 중 근사 선(세계) */ bevel?: [V3, V3][] }) {
  const s = p.me.st, c = s?.cage
  if (!s || !c) return null
  const n = vertCount(c), pv = p.preview.size ? p.preview : p.me.held ?? p.preview
  const scr = Array.from({ length: n }, (_, i) => toScreen(p.view, pv.get(i) ?? worldAt(c, i), p.W, p.H))
  const big = c.edges.length / 2 > 20000 // ASSUMPTION D8-BC-DRAW: 변이 아주 많으면 고른 것만 그림(나머지는 실시간 화면의 메시)
  const lines: string[] = [], hot: string[] = []
  for (let k = 0; k < c.edges.length; k += 2) {
    const a = scr[c.edges[k]!], b = scr[c.edges[k + 1]!]; if (!a || !b) continue
    const on = s.sel.has(c.edges[k]!) && s.sel.has(c.edges[k + 1]!)
    if (big && !on) continue
    ;(on ? hot : lines).push(`M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`)
  }
  const faces = s.mode === 'face' ? selFaces(c, s.sel).map((f) => faceVerts(c, f).map((i) => scr[i])).filter((q) => q.every(Boolean)).map((q) => q.map((pt) => `${pt!.x.toFixed(1)},${pt!.y.toFixed(1)}`).join(' ')) : []
  const selCo = [...s.sel].sort((a, b) => a - b).slice(0, 8).map((i) => [0, 1, 2].map((k) => c.co[3 * i + k]!.toFixed(4)).join(',')).join(';')
  return <svg className="blend-mesh-cage" width={p.W} height={p.H} viewBox={`0 0 ${p.W} ${p.H}`} data-testid="blend-mesh-cage" data-mesh-object={c.object} data-mesh-mode={s.mode}
    data-mesh-counts={`${n},${c.edges.length / 2},${c.sizes.length}`} data-mesh-topo={c.topo} data-mesh-sel={s.sel.size} data-mesh-sel-edges={selEdges(c, s.sel).length} data-mesh-sel-faces={selFaces(c, s.sel).length} data-mesh-sel-co={selCo}
    data-mesh-screen={[...s.sel].sort((a, b) => a - b).slice(0, 1).map((i) => scr[i] ? `${scr[i]!.x.toFixed(1)},${scr[i]!.y.toFixed(1)}` : '').join('')}>
    {faces.map((pts, i) => <polygon key={i} points={pts} fill="rgba(255,150,60,.28)" stroke="none" />)}
    <path d={lines.join('')} stroke="rgba(10,10,12,.85)" strokeWidth={1} fill="none" />
    <path d={hot.join('')} stroke="#ffa040" strokeWidth={1.6} fill="none" />
    {p.me.tpv?.lines && p.me.tpv.lines.length > 0 && <path data-testid="blend-mesh-op-preview" data-preview-lines={p.me.tpv.lines.length} d={p.me.tpv.lines.map(([a, b]) => { const x = toScreen(p.view, a, p.W, p.H), y = toScreen(p.view, b, p.W, p.H); return x && y ? `M${x.x.toFixed(1)} ${x.y.toFixed(1)}L${y.x.toFixed(1)} ${y.y.toFixed(1)}` : '' }).join('')} stroke="#7fd3ff" strokeWidth={1.2} strokeDasharray="4 3" fill="none" />}
    {p.bevel && p.bevel.length > 0 && <path data-testid="blend-mesh-bevel-preview" data-bevel-lines={p.bevel.length} d={p.bevel.map(([a, b]) => { const x = toScreen(p.view, a, p.W, p.H), y = toScreen(p.view, b, p.W, p.H); return x && y ? `M${x.x.toFixed(1)} ${x.y.toFixed(1)}L${y.x.toFixed(1)} ${y.y.toFixed(1)}` : '' }).join('')} stroke="#7fd3ff" strokeWidth={1.4} strokeDasharray="4 3" fill="none" />}
    {s.mode === 'vert' && n <= 20000 && scr.map((q, i) => q && <rect key={i} x={q.x - 2} y={q.y - 2} width={4} height={4} fill={s.sel.has(i) ? '#ffa040' : '#15161a'} />)}
  </svg>
}

/** 편집 모드 단추(점·변·면 · E · M · 나누기 · 끝) */
export function MeshEditBar(p: { me: MeshEditApi; onExtrude: () => void; onBevel?: () => void; onOps?: () => void }) {
  const s = p.me.st; if (!s) return null
  const ready = !!s.cage
  return <div className="blend-mesh-bar" role="toolbar" aria-label="메시 편집 모드" data-testid="blend-mesh-bar">
    <strong title="실제 Blender 메시(내장 Blender가 읽어 준 기본 메시 — 수정자 전)를 고쳐요">편집 · {s.object}</strong>
    {(['vert', 'edge', 'face'] as const).map((m, i) => <button key={m} aria-pressed={s.mode === m} onClick={() => p.me.setMode(m)} title={`${i + 1}`}>{m === 'vert' ? '점' : m === 'edge' ? '변' : '면'}</button>)}
    <button disabled={!ready || !s.sel.size} onClick={p.onExtrude} title="E — 고른 것을 밀어내고 끌어서 자리 정함(Enter·누르기 = 확정)">밀어내기</button>
    <button disabled={!ready || s.sel.size < 2} onClick={() => void p.me.op('merge')} title="M — 고른 점을 가운데 한 점으로">합치기</button>
    <button disabled={!ready || !s.sel.size} onClick={() => void p.me.op('subdivide')} title="고른 변을 한 번씩 나눔(면은 격자로 채움)">나누기</button>
    {p.onOps && <button disabled={!ready} onClick={p.onOps} data-testid="blend-mesh-ops-open" title="연산 표(깎기·안쪽 면 I·거리로/처음/마지막 점으로 합치기) — 매개변수·미리 보기(버릴 사본)·확정·취소">연산…</button>}
    {p.onBevel && <button disabled={!ready || !s.sel.size} onClick={p.onBevel} title="Ctrl+B — 고른 변(V = 점)을 깎음 · 끌어서 폭 · 휠 분할 · Enter 확정">모서리 깎기</button>}
    <button onClick={p.me.exit} title="Tab — 물체 모드로">끝</button>
    {p.me.note && <span className="blend-mesh-note" role="status" data-testid="blend-mesh-note">{p.me.note}</span>}
  </div>
}
