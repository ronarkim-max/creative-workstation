import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { externalTx } from './external-tx.ts' // PK-18 요청 C: 시간 막대에 거래 상태(확인 안 됨)
import { ReactFlow, Handle, Position, Controls, BaseEdge, EdgeLabelRenderer, getBezierPath, type Node, type NodeProps, type Edge, type EdgeProps, type ReactFlowInstance } from '@xyflow/react'
import { tearExternal, type ExternalItem } from '../loop/external-fragment.ts'
import { branchFrom, describeResult, editExternalValue, externalHistory } from './external-edits.ts'
import { branchNotes, branchNoteText, editablePar, editedMoment, type MomentEdit } from './branch-notes.ts'
import { MappingEditor, RoutePanel } from './route-ui.tsx'
import { useLinks } from './links-doc.ts'
import { applyCurve } from '../model/links.ts'
import { bundles, type Route } from '../loop/routes.ts'
import type { StructureMoment, TdPar } from '../loop/td-structure.ts'
import { MAX_MOMENTS, momentChanges, structureStores, structureTabRequest, tdGraph, tdThumbStore, tdUpstream, tdVersionsStore, tdViewStore, type StructureSource, type TdOp } from '../loop/td-structure.ts'
import { watchPaneRefit } from './pane-refit'
import type { Project } from '../model/types.ts'
import type { DocumentStore } from '../model/history.ts'
import { type KnowledgeRecord } from '../loop/blend-toe-knowledge.ts'
import { BridgeLive, LiveClipMaker, LiveGrooveTaker, LiveInputTaker, MaxRuleTaker } from './structure-live-takers.tsx'
import { PrincipleTaker } from './principle-taker.tsx'
import { MaxpatFileTaker, maxFileTab } from './maxpat-file-taker.tsx'

const SOURCE_TEXT: Record<StructureSource, { name: string; unit: string; refs: string; empty: string }> = {
  td: { name: 'TouchDesigner', unit: 'OP', refs: '식 안의 op() 참조', empty: 'TD에서 설치 스크립트를 실행하면 결과 화면 그림을 만드는 실제 구조가 여기 보여요.' },
  blender: { name: 'Blender', unit: '물체·모디파이어', refs: '드라이버가 읽는 물체', empty: 'Blender에서 blender_bridge.py를 실행하면 장면의 실제 구조(물체·부모·모디파이어 순서·드라이버)가 여기 보여요.' },
  ableton: { name: 'Ableton Live', unit: '트랙·장치', refs: '참조', empty: 'Live 설정 > Link, Tempo & MIDI > Control Surface에서 CreativeWorkstation을 고르면 세트의 실제 구조(트랙·장치·파라미터·소리 흐름)가 여기 보여요.' },
  max: { name: 'Max', unit: '물체', refs: '참조', empty: 'Max에서 creative_workstation_bridge.maxpat를 열면 그 패치의 실제 물체·연결·값이 여기 보여요.' },
}

/** READ-ONLY-HONEST(실제 Blender 2026-11-12): 다리가 쓰기를 받지 않는 단계(움직임·빛)는 고칠 수 있는 칸처럼 보이지 않게 — 글자로만 */
const READ_ONLY_FAMILIES = new Set(['ANIM', 'LIGHT'])
/** TD 값 한 줄: 일반 숫자·켜기/끄기는 바로 바꾸기(TD-WRITE, 바꾸기 전 값 기록 → 실행 취소), 식은 잠금, 글은 읽기만. */
function ParRow({ source, path, p, editable, onNote }: { source: StructureSource; path: string; p: TdPar; editable: boolean; onNote: (m: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = async (after: number | boolean) => {
    if (after === p.value) return
    const r = await editExternalValue(source, { path, par: p.name, label: p.label, before: p.value as number | boolean, after })
    onNote(describeResult(source, r, `${p.label} → ${String(after)}`))
  }
  const lockedExpr = p.mode === 'expression'
  const canEdit = editable && p.mode === 'constant' && (typeof p.value === 'number' || typeof p.value === 'boolean')
  return <tr data-mode={p.mode}>
    <th scope="row" title={p.name}>{p.label}</th>
    <td>{canEdit && typeof p.value === 'boolean'
      ? <input type="checkbox" aria-label={`${p.label} 값`} checked={p.value} onChange={(e) => { void commit(e.target.checked) }} />
      : canEdit && typeof p.value === 'number'
        ? <input type="number" step="any" aria-label={`${p.label} 값`} value={draft ?? String(p.value)} onChange={(e) => setDraft(e.target.value)}
            onBlur={() => { if (draft !== null) { const v = Number(draft); setDraft(null); if (draft.trim() !== '' && Number.isFinite(v)) void commit(v) } }}
            onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setDraft(null) }} />
        : String(p.value)}</td>
    <td>{lockedExpr ? <span title={source === 'blender' ? '드라이버가 정하는 값은 덮어쓰지 않아요(원래 의도를 지키려고).' : '식은 덮어쓰지 않아요(원래 의도를 지키려고). 식 편집은 따로.'}><code>{p.expr}</code> 🔒</span> : p.mode === 'constant' ? '' : p.mode}</td>
  </tr>
}

/** 사건 타임라인의 표시: 외부 기록 종류 → 이름과 매체 색(디자인 시스템 v1: 색은 의미만). */
const EVENT_KIND = { set: { name: '값 바꿈', color: 'var(--m-control)' }, plug: { name: '꽂기', color: 'var(--m-image)' }, branch: { name: '복사본', color: 'var(--m-event)' }, 'remove-copy': { name: '복사본 지움', color: 'var(--m-event)' }, build: { name: '뒤에서 짓기', color: 'var(--m-geometry, var(--m-image))' } } as const

/**
 * TIMELINE-EDIT-01(사용자 2026-11-09 14:3x "새 분기로"): 고른 순간(구간이면 그 시작 순간)의 **기록된 값**을 보여 주고, 사람이 바꾼 값을 그 순간 값 위에 얹어
 * "이 순간부터 다시"(branchFrom)와 같은 길로 새 복사본을 만든다. 기록·원래 작품은 그대로, 앱 실행 취소 = 복사본 지우기(값까지 함께 — 한 번).
 * 고정 값만 바꿀 수 있고(식·드라이버는 잠금 — 복사본도 그 순간 식 그대로), 기록에 없는 값(기본값이던 것)은 목록에 없다.
 */
function MomentEditor({ source, range, onDone }: { source: 'td' | 'blender'; range: readonly StructureMoment[]; onDone: (note: string) => void }) {
  const start = range[0]!
  const ops = start.structure.ops.filter((o) => o.pars.length > 0)
  const [opPath, setOpPath] = useState(() => (ops.find((o) => o.path === start.structure.root && o.pars.some(editablePar)) ?? ops.find((o) => o.pars.some(editablePar)) ?? ops[0])?.path ?? '')
  const [edits, setEdits] = useState<Map<string, MomentEdit>>(new Map())
  const [busy, setBusy] = useState(false)
  const op = ops.find((o) => o.path === opPath)
  const k = (path: string, par: string) => `${path}\u0000${par}`
  const put = (path: string, par: string, value: TdPar['value'] | null) => setEdits((m) => { const n = new Map(m); if (value === null) n.delete(k(path, par)); else n.set(k(path, par), { path, par, value }); return n })
  const plan = editedMoment(start, [...edits.values()])
  const make = async () => {
    setBusy(true)
    const note = branchNoteText(range, plan.changed)
    const label = `${new Date(start.at).toLocaleTimeString()}부터 다시 · ${plan.changed.length ? `값 ${plan.changed.length}개 바꿈` : '그 순간 값'}${range.length > 1 ? ' · 구간' : ''}`
    const msg = await branchFrom(plan.moment, source, { label, onMade: (id) => branchNotes.add({ id, text: note, structure: plan.moment.structure }) })
    setBusy(false); onDone(msg)
  }
  return <div className="td-moment-edit" role="group" aria-label="이 순간 값으로 새 분기">
    <p className="muted">{range.length > 1 ? `구간 ${new Date(start.at).toLocaleTimeString()}–${new Date(range.at(-1)!.at).toLocaleTimeString()}의 시작 순간` : `${new Date(start.at).toLocaleTimeString()} 순간`} 기록된 값 · 바꾼 값은 새 복사본에만 들어가요(기록·원래 작품은 그대로)</p>
    <label>단계 <select aria-label="고칠 단계" value={opPath} onChange={(e) => setOpPath(e.target.value)}>
      {ops.map((o) => <option key={o.path} value={o.path}>{o.name} · {o.type}{o.pars.some(editablePar) ? '' : ' (고칠 값 없음)'}</option>)}
    </select></label>
    {op && <table className="td-pars"><tbody>{op.pars.map((p) => {
      const e = edits.get(k(op.path, p.name)), v = e ? e.value : p.value
      const can = editablePar(p)
      return <tr key={p.name} data-mode={p.mode} data-edited={e ? 'true' : undefined}>
        <th scope="row" title={p.name}>{p.label}</th>
        <td>{!can ? <span title="식·드라이버는 복사본에서도 그 순간 것 그대로(잠금)">{p.mode === 'constant' ? String(p.value) : <><code>{p.expr}</code> 🔒</>}</span>
          : typeof p.value === 'boolean' ? <input type="checkbox" aria-label={`${p.label} 새 값`} checked={v as boolean} onChange={(ev) => put(op.path, p.name, ev.target.checked === p.value ? null : ev.target.checked)} />
          : typeof p.value === 'number' ? <input type="number" step="any" aria-label={`${p.label} 새 값`} value={String(v)} onChange={(ev) => { const n = Number(ev.target.value); put(op.path, p.name, ev.target.value.trim() === '' || !Number.isFinite(n) || n === p.value ? null : n) }} />
          : <input type="text" aria-label={`${p.label} 새 값`} value={String(v)} onChange={(ev) => put(op.path, p.name, ev.target.value === p.value ? null : ev.target.value)} />}</td>
        <td>{e ? <small className="muted">기록 {String(p.value)}</small> : ''}</td>
      </tr>
    })}</tbody></table>}
    <p className="muted">{plan.changed.length ? `바꿀 값 ${plan.changed.length}개: ${plan.changed.map((c) => `${c.op}.${c.label}`).join(', ')}` : '바꾼 값 없음 — 그 순간 값 그대로 복사본'}</p>
    <button className="primary" disabled={busy} onClick={() => { void make() }}>새 분기 만들기{plan.changed.length ? ` (값 ${plan.changed.length}개 바꿔서)` : ''}</button> <button onClick={() => onDone('')}>닫기</button>
  </div>
}

/**
 * 여기서부터 다시(A5, TD·Blender) + 사건 타임라인(레퍼런스 174418·174423): 받은 구조의 순간(옅은 눈금), 앱에서 한 외부 쓰기(매체 색 점),
 * 고른 순간(흰 점)을 같은 시간 축에. 고른 순간의 값으로 TD 복사본을 만들고, 복사본을 결과 화면에서 번갈아 비교한다.
 */
function TimeBar({ source }: { source: StructureSource }) {
  const snap = useSyncExternalStore(structureStores[source].subscribe, structureStores[source].get)
  const moments = structureStores[source].moments()
  const allVersions = useSyncExternalStore(tdVersionsStore.subscribe, tdVersionsStore.get)
  const versions = allVersions.filter((v) => v.source === source)
  const viewing = useSyncExternalStore(tdViewStore.subscribe, tdViewStore.get)
  useSyncExternalStore(externalHistory.subscribe, externalHistory.getVersion)
  const events = externalHistory.entries().filter((e) => e.source === source)
  const [index, setIndex] = useState<number | null>(null)
  const [note, setNote] = useState('')
  // TIMELINE-EDIT-01: 구간 = 고른 순간과 다른 한 끝(Shift+누르기·Shift+화살표). null = 한 순간. 편집은 구간 시작 순간에서 분기.
  const [other, setOther] = useState<number | null>(null), [editing, setEditing] = useState(false)
  useSyncExternalStore(branchNotes.subscribe, branchNotes.get)
  // TIMELINE-UP(사용자 2026-11-06 "확대·축소, 특정 지점을 집어 지정"): 보이는 구간(전체의 0..1 비율). null = 전체.
  // 결과 화면에는 시간 UI를 두지 않는다(승인된 원칙) — 구조 화면의 이 막대에만.
  const [win, setWin] = useState<{ a: number; b: number } | null>(null)
  if (!snap || !moments.length) return null
  const last = moments.length - 1
  const i = index === null ? last : Math.min(index, last)
  const m = moments[i]!
  const t0 = moments[0]!.at, t1 = Math.max(snap.at, ...events.map((e) => e.at), t0 + 1)
  const va = win?.a ?? 0, vb = win?.b ?? 1
  const frac = (t: number) => ((t - t0) / (t1 - t0) - va) / (vb - va)
  const x = (t: number) => `${(Math.min(1, Math.max(0, frac(t))) * 100).toFixed(3)}%`
  const inView = (t: number) => { const f = frac(t); return f >= -0.001 && f <= 1.001 }
  const zoom = (factor: number, at = 0.5) => {
    const span = Math.min(1, Math.max(0.002, (vb - va) / factor)), center = va + at * (vb - va)
    let a = center - at * span, b = a + span
    if (a < 0) { b -= a; a = 0 } if (b > 1) { a -= b - 1; b = 1 }
    setWin(span >= 0.999 ? null : { a: Math.max(0, a), b: Math.min(1, b) })
  }
  const pan = (by: number) => { if (!win) return; const span = vb - va, a = Math.min(1 - span, Math.max(0, va + by * span)); setWin({ a, b: a + span }) }
  // TIMELINE-HAND: 앱이 하지 않은 변화(그 프로그램에서 사람이 바꾼 것 등) — 순간 바로 앞 2초 안에 앱 사건이 없으면 표시
  const touched = externalHistory.touchedAt(source)
  const hand = moments.slice(1).flatMap((mo, k) => {
    // 앱이 보낸 것(기록·되돌리기·다시 하기·잇기). 되돌리기는 그 프로그램의 답을 받은 뒤 기록돼 바뀐 구조보다 늦게 남을 수 있어(real-app) 뒤로도 1.5초
    if (touched.some((t) => t >= mo.at - 2500 && t <= mo.at + 1500)) return []
    const what = momentChanges(moments[k]!.structure, mo.structure)
    return what.length ? [{ at: mo.at, what }] : []
  })
  const ago = Math.max(0, Math.round((snap.at - m.at) / 1000))
  const canView = source === 'td' && !!window.creativeConnections?.tdView
  const pickAt = (clientX: number, el: HTMLElement, extend = false) => {
    const r = el.getBoundingClientRect(), t = t0 + (va + ((clientX - r.left) / Math.max(1, r.width)) * (vb - va)) * (t1 - t0)
    let best = 0
    for (let k = 1; k < moments.length; k++) if (Math.abs(moments[k]!.at - t) < Math.abs(moments[best]!.at - t)) best = k
    if (extend) { setOther(best === i ? null : best); return }
    setOther(null); setIndex(best === last ? null : best)
  }
  const step = (to: number, extend = false) => {
    const k = Math.max(0, Math.min(last, to))
    if (extend) { setOther(k === i ? null : k); return }
    setOther(null); setIndex(k === last ? null : k)
  }
  const o = other === null ? null : Math.min(other, last)
  const lo = o === null ? i : Math.min(i, o), hi = o === null ? i : Math.max(i, o)
  const range = moments.slice(lo, hi + 1)
  const canBranch = source === 'td' || source === 'blender'
  return <div className="td-time" aria-label={`${SOURCE_TEXT[source].name} 시간 기록`}>
    <div className="td-time-head">
      <span className="td-time-label">여기서부터 다시</span>
      <span className="td-time-value">{new Date(m.at).toLocaleTimeString()} <small>{i === last ? '지금' : `${ago}초 전`} · 기록 {moments.length}개(바뀔 때만, 최근 {MAX_MOMENTS}개)</small></span>
      {canBranch ? <>
        <button onClick={() => { void branchFrom(m, source).then(setNote) }}>이 순간부터 다시 · 복사본으로</button>
        <button aria-pressed={editing} onClick={() => setEditing(!editing)} title="고른 순간(구간이면 시작 순간)의 값으로 새 분기를 만들고 거기서 값을 바꿔요 — 기록·원래 작품은 그대로 · 구간은 Shift+누르기·Shift+화살표">{range.length > 1 ? '이 구간 편집 · 새 분기로' : '이 순간 편집 · 새 분기로'}</button>
      </> : <small className="muted">복사본 만들기는 아직 TD·Blender만 — 고른 순간의 값은 아래 "가져오기"로</small>}
    </div>
    {range.length > 1 && <small className="muted" aria-live="polite">구간 {new Date(range[0]!.at).toLocaleTimeString()}–{new Date(range.at(-1)!.at).toLocaleTimeString()} · 기록 {range.length}개 · 편집하면 시작 순간에서 갈라져요</small>}
    <div className="td-track" role="slider" tabIndex={0} aria-label="기록된 순간" aria-valuemin={0} aria-valuemax={last} aria-valuenow={i}
      aria-valuetext={`${new Date(m.at).toLocaleTimeString()} · ${i === last ? '지금' : `${ago}초 전`}`}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); pickAt(e.clientX, e.currentTarget, e.shiftKey) }}
      onPointerMove={(e) => { if (e.buttons & 1) pickAt(e.clientX, e.currentTarget, e.shiftKey) }}
      onWheel={(e) => { const r = e.currentTarget.getBoundingClientRect(); if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) pan(Math.sign(e.deltaX || e.deltaY) * 0.2); else zoom(e.deltaY < 0 ? 1.5 : 1 / 1.5, Math.min(1, Math.max(0, (e.clientX - r.left) / Math.max(1, r.width)))) }}
      onDoubleClick={() => setWin(null)}
      onKeyDown={(e) => {
        if (e.key === '+' || e.key === '=') { e.preventDefault(); zoom(1.5, frac(m.at)); return }
        if (e.key === '-') { e.preventDefault(); zoom(1 / 1.5, frac(m.at)); return }
        if (e.key === '0') { e.preventDefault(); setWin(null); return }
        const map: Record<string, number> = { ArrowLeft: i - 1, ArrowDown: i - 1, ArrowRight: i + 1, ArrowUp: i + 1, Home: 0, End: last, PageDown: i - 10, PageUp: i + 10 }
        if (e.key in map) {
          e.preventDefault()
          if (e.shiftKey && e.key !== 'Home' && e.key !== 'End') { const from = o ?? i; step(from + (map[e.key]! - i), true) } else step(map[e.key]!, e.shiftKey)
        }
      }}>
      <span className="td-track-line" />
      {range.length > 1 && <span className="td-range" data-testid="td-range" style={{ left: x(range[0]!.at), width: `calc(${x(range.at(-1)!.at)} - ${x(range[0]!.at)})` }} />}
      {moments.filter((mo) => inView(mo.at)).map((mo) => <span key={mo.at} className="td-tick" style={{ left: x(mo.at) }} />)}
      {versions.filter((v) => inView(v.momentAt)).map((v) => <span key={`v-${v.id}`} className="td-mark td-mark-version" title={`${new Date(v.momentAt).toLocaleTimeString()} 복사본`} style={{ left: x(v.momentAt), borderColor: EVENT_KIND.branch.color }} />)}
      {hand.filter((h) => inView(h.at)).map((h) => <span key={`h-${h.at}`} className="td-mark td-mark-hand" title={`${new Date(h.at).toLocaleTimeString()} ${SOURCE_TEXT[source].name}에서 바뀜 · ${h.what.slice(0, 4).join(' · ')}${h.what.length > 4 ? ` 외 ${h.what.length - 4}` : ''}`} style={{ left: x(h.at) }} />)}
      {events.filter((e) => inView(e.at)).map((e, k) => <span key={`e-${k}-${e.at}`} className={`td-mark${e.unconfirmed ? ' unconfirmed' : ''}`} data-unconfirmed={e.unconfirmed ? 'true' : undefined} title={`${new Date(e.at).toLocaleTimeString()} ${EVENT_KIND[e.kind].name} · ${e.label}${e.tx ? ` · ${externalTx.describe(e.tx)}` : ''}`} style={{ left: x(e.at), background: EVENT_KIND[e.kind].color }} />)}
      {inView(m.at) && <span className="td-now" style={{ left: x(m.at) }} />}
    </div>
    <div className="td-time-zoom" role="group" aria-label="시간 막대 확대">
      <button onClick={() => zoom(1.5, frac(m.at))} title="확대(막대 위 휠 · + 키)">확대</button>
      <button onClick={() => zoom(1 / 1.5, frac(m.at))} disabled={!win} title="축소(휠 · − 키)">축소</button>
      <button onClick={() => pan(-0.5)} disabled={!win || va <= 0} aria-label="앞으로 옮기기">◀</button>
      <button onClick={() => pan(0.5)} disabled={!win || vb >= 1} aria-label="뒤로 옮기기">▶</button>
      <button onClick={() => setWin(null)} disabled={!win} title="전체 보기(막대 두 번 누르기 · 0 키)">전체</button>
      <small className="muted">{win ? `보이는 구간 ${Math.round((vb - va) * (t1 - t0) / 1000)}초 · ${Math.round(1 / (vb - va) * 10) / 10}배` : '전체'}</small>
    </div>
    <div className="td-time-legend" aria-hidden="true">
      <span>{new Date(t0 + va * (t1 - t0)).toLocaleTimeString()}</span>
      {(['set', 'plug', 'branch'] as const).map((k) => <span key={k}><i style={{ background: EVENT_KIND[k].color }} />{EVENT_KIND[k].name}</span>)}
      <span><i className="td-mark-hand-key" />{SOURCE_TEXT[source].name}에서 바뀜</span>
      <span>{new Date(t0 + vb * (t1 - t0)).toLocaleTimeString()}</span>
    </div>
    {editing && canBranch && <MomentEditor key={`${range[0]!.at}-${range.length}`} source={source} range={range} onDone={(n) => { setEditing(false); if (n) setNote(n) }} />}
    {versions.length > 0 && <ul className="td-versions" aria-label={source === 'td' ? 'TD 복사본' : 'Blender 복사본'}>
      {versions.map((v) => <li key={v.id}>
        <span>{new Date(v.momentAt).toLocaleTimeString()} 복사본{source === 'blender' ? ' · Blender 화면에서 원래 오른쪽에 나란히' : ''}</span>
        {branchNotes.of(v.id) && <small className="muted td-version-note">메모: {branchNotes.of(v.id)!.text}</small>}
        {canView && (viewing === v.root
          ? <button aria-pressed="true" onClick={() => tdViewStore.set(null)}>원래 결과 보기</button>
          : <button onClick={() => tdViewStore.set(v.root)}>결과 화면에서 이 복사본 보기</button>)}
      </li>)}
    </ul>}
    {note && <p className="muted" aria-live="polite">{note}</p>}
  </div>
}

type TdNode = Node<{ op: TdOp; isRoot: boolean; source: StructureSource }, 'tdop'>
function TdOpNode({ data, selected }: NodeProps<TdNode>) {
  useSyncExternalStore(tdThumbStore.subscribe, tdThumbStore.version)
  const td = data.source === 'td'
  const thumb = td && data.op.family === 'TOP' ? tdThumbStore.get(data.op.path) : undefined
  const tdViewing = useSyncExternalStore(tdViewStore.subscribe, tdViewStore.get)
  const viewing = td ? tdViewing : null
  return <div className={`module-node td-op family-${data.op.family} ${selected ? 'selected' : ''} ${(viewing ? viewing === data.op.path : data.isRoot) ? 'td-root' : ''}`}>
    <Handle type="target" position={Position.Left} /><small className="td-op-kind">{data.op.family} · {data.op.type}{(viewing ? viewing === data.op.path : data.isRoot) ? ' · 앱 화면' : ''}</small><strong>{data.op.name}</strong>
    {thumb && <img className="td-thumb" src={thumb} alt={`${data.op.name}가 지금 그리는 그림`} />}
    <small className="td-op-count">{data.op.pars.filter((p) => p.mode === 'expression').length ? `식 ${data.op.pars.filter((p) => p.mode === 'expression').length}개 · ` : ''}바뀐 값 {data.op.pars.length}개</small>
    <Handle type="source" position={Position.Right} />
  </div>
}
const nodeTypes = { tdop: TdOpNode }

/**
 * 결과 화면에 보이는 그림을 실제로 만드는 외부 프로그램의 구조. 값은 바꿀 수 있고(바꾸기 전 값 기록 → 실행 취소),
 * 새로 만드는 것은 우리 COMP 안에만. 우리 구조와 따로, 같은 자리에서 본다.
 * TD: OP·연결·op() 참조, 단계별 그림·단계 보기. Blender: 물체·부모·모디파이어 순서·드라이버 참조.
 */
export function TdStructureView({ source = 'td', onTear, want = null }: { source?: StructureSource; onTear?: (item: ExternalItem) => string | null; /** R0-PICK-TRACE-01: 결과에서 고른 실제 물체의 경로를 골라 달라는 요청(이 출처의 것만 넘어옴) */ want?: { n: number; path: string } | null }) {
  const store = structureStores[source], text = SOURCE_TEXT[source]
  const snap = useSyncExternalStore(store.subscribe, store.get)
  const container = useRef<HTMLDivElement>(null), [ready, setReady] = useState(false)
  const flow = useRef<ReactFlowInstance<TdNode> | null>(null), userMoved = useRef(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [include, setInclude] = useState<string[]>([])
  const [tearNote, setTearNote] = useState('')
  const [editNote, setEditNote] = useState('')
  const show = (id: string | null) => { setSelected(id); setInclude([]); setTearNote(''); setEditNote('') }
  // R0-PICK-TRACE-01: 요청받은 경로가 받은 구조에 있으면 그 단계를 고르고 요청을 끝낸다(한 번만). 없으면 아무것도 고르지 않고 — 앞서 보던
  // 다른 물체의 값을 그 물체인 것처럼 남기지 않음 — 구조가 올 때까지 기다린다(고르기 직후 다리가 새 구조를 바로 보냄). 지어내지 않는다.
  const wantN = want?.n, wantPath = want?.path
  const wantFound = !!(snap && wantPath !== undefined && snap.structure.ops.some((o) => o.path === wantPath))
  useEffect(() => {
    if (wantN === undefined || wantPath === undefined) return
    if (wantFound) { show(wantPath); structureTabRequest.settle(wantN) } else show(null)
  }, [wantN, wantPath, wantFound])
  /** 사람이 직접 고름(빈 곳 누르기 포함) — 기다리던 요청은 버린다(나중에 구조가 와도 선택을 빼앗지 않음) */
  const pick = (id: string | null) => { if (wantN !== undefined) structureTabRequest.settle(wantN); show(id) }
  /** UX-MULTISELECT(TD·Blender 구조): Ctrl/Shift+클릭 = 함께 뜯을 단계 더하기/빼기. 한 조각은 한 결과 단계와 그 위쪽만 담을 수 있어서
   *  위쪽이 아닌 단계는 더하지 않고 이유를 말한다(조각 모양을 바꾸지 않음). 아래쪽 단계를 누르면 그 단계가 새 기준이 된다. */
  const addPick = (id: string) => {
    if (!snap || !selected || id === selected) return pick(id)
    if (tdUpstream(snap.structure, selected).has(id)) { setInclude((list) => list.includes(id) ? list.filter((x) => x !== id) : [...list, id]); return }
    const up = tdUpstream(snap.structure, id)
    if (up.has(selected)) { setSelected(id); setInclude([selected, ...include].filter((p) => up.has(p) && p !== id)); setEditNote(''); return }
    setTearNote(`${id}는 ${selected}를 만드는 흐름에 없어 한 조각으로 함께 뜯을 수 없어요 · 따로 뜯어 주세요`)
  }
  useEffect(() => {
    const el = container.current; if (!el) return
    // 패널 크기가 바뀌면(사람이 칸을 넓히거나 보기를 바꾸면) 구조를 다시 화면에 맞춘다. 직접 확대/이동한 뒤에는 그대로 둔다.
    // PANE-REFIT(real-app 2026-11-07): 구조 ↔ 나란히로 칸이 바뀌면 React Flow가 새 크기를 잰 뒤에 맞춰야 한다(바로 맞추면 옛 크기로 맞춰 노드가 잘림).
    return watchPaneRefit(el, () => setReady(true), () => { if (!userMoved.current) void flow.current?.fitView({ padding: 0.08 }) })
  }, [])
  const tdViewing = useSyncExternalStore(tdViewStore.subscribe, tdViewStore.get)
  const viewing = source === 'td' ? tdViewing : null
  const canView = source === 'td' && !!window.creativeConnections?.tdView
  const graph = useMemo(() => (snap ? tdGraph(snap.structure, source === 'td') : null), [snap, source])
  const related = useMemo(() => (snap && selected ? tdUpstream(snap.structure, selected) : new Set<string>()), [snap, selected])
  // TD-REFIT(real-app 2026-11-07): 꽂기·빼기로 단계가 바뀌면(실행 취소 포함) 구조가 화면 한쪽에 몰려 남았다. 사람이 직접 옮기거나
  // 확대하지 않았으면, 보이는 단계 목록이 바뀔 때 다시 화면에 맞춘다(값만 바뀌면 그대로).
  const shape = graph ? graph.nodes.map((n) => n.id).join('|') : ''
  useEffect(() => { if (!userMoved.current && shape) { const id = window.setTimeout(() => { if (!userMoved.current) void flow.current?.fitView({ padding: 0.08 }) }, 120); return () => window.clearTimeout(id) } }, [shape]) // 새 단계의 크기를 잰 뒤에
  if (!snap || !graph) return <section className="structure-view td-structure" aria-label={`${text.name} 구조`}><p className="muted">아직 {text.name} 구조를 받지 않았어요. {text.empty}</p></section>
  const nodes: TdNode[] = graph.nodes.map((n) => ({ id: n.id, type: 'tdop', position: { x: n.x, y: n.y }, data: { op: n.op, isRoot: n.isRoot, source }, selected: n.id === selected || include.includes(n.id), className: related.has(n.id) ? 'dependency-node' : '', draggable: false, width: 210 }))
  const edges: Edge[] = graph.edges.map((e) => ({ id: e.id, source: e.source, target: e.target, className: `${e.kind === 'ref' ? 'td-ref-edge' : ''} ${related.has(e.target) && related.has(e.source) ? 'dependency-edge' : ''}`, animated: e.kind === 'ref' }))
  const op = selected ? snap.structure.ops.find((o) => o.path === selected) : undefined
  return <section className="structure-view td-structure" aria-label={`${text.name} 구조`}>
    <div className="td-structure-row">
    <div ref={container} className="structure-canvas" data-testid={`${source}-structure-canvas`} data-op-count={nodes.length}>
      {ready && <ReactFlow<TdNode> nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView minZoom={0.1} maxZoom={2.5} colorMode="dark" nodesDraggable={false} nodesConnectable={false} deleteKeyCode={null}
        onNodeClick={(e, n) => (e.ctrlKey || e.metaKey || e.shiftKey ? addPick(n.id) : pick(n.id))} multiSelectionKeyCode={null} onPaneClick={() => pick(null)} onInit={(i) => { flow.current = i }} onMoveStart={(e) => { if (e) userMoved.current = true }}><Controls showInteractive={false} onZoomIn={() => { userMoved.current = true }} onZoomOut={() => { userMoved.current = true }} onFitView={() => { userMoved.current = false }} /></ReactFlow>}
    </div>
    {op ? <div className="td-params" aria-label={`${op.name} 매개변수`}>
      <strong>{op.path}</strong> <small>{op.family} · {op.type}{source === 'td' ? ' · 기본값에서 바뀐 것만 · 숫자·켜기/끄기는 바로 바꿀 수 있어요' : source === 'blender' ? (op.family === 'ANIM' ? ' · 읽기만 — 움직임 곡선의 표본(값 칸은 첫 키의 값). 뜯어서 다른 물체에 꽂거나, 원리 읽기로 작품에 넣어요' : op.family === 'LIGHT' ? ' · 읽기만 — 빛 자체(종류·세기·색). 뜯어서 다른 자리에 새 빛으로 꽂아요' : ' · 사용자 속성·모디파이어의 숫자·켜기/끄기는 바로 바꿀 수 있어요') : source === 'ableton' ? ' · 파라미터·볼륨·팬·뮤트·템포를 바로 바꿀 수 있어요(그 파라미터 범위 안에서만)' : ' · 숫자 상자·슬라이더 같은 UI 물체 값을 바로 바꿀 수 있어요'}</small>
      <table><tbody>{op.pars.map((p) => <ParRow key={`${op.path}/${p.name}/${String(p.value)}`} source={source} path={op.path} p={p} editable={!READ_ONLY_FAMILIES.has(op.family) && !!(source === 'td' ? window.creativeConnections?.tdSet : source === 'blender' ? window.creativeConnections?.blenderSet : source === 'ableton' ? window.creativeConnections?.abletonSet : window.creativeConnections?.maxSet)} onNote={setEditNote} />)}</tbody></table>
      {editNote && <p aria-live="polite" className="muted">{editNote}</p>}
      {!op.pars.length && <p className="muted">{source === 'td' ? '기본값에서 바뀐 매개변수가 없어요.' : '보여 줄 값이 없어요.'}</p>}
      {op.family === 'TOP' && canView && (viewing === op.path || (op.path === snap.structure.root && !viewing)
        ? <p className="muted">{op.path === snap.structure.root ? '지금 결과 화면에 보이는 원래 결과예요.' : '지금 결과 화면에 이 단계가 보여요.'}</p>
        : <button onClick={() => tdViewStore.set(op.path === snap.structure.root ? null : op.path)}>{op.path === snap.structure.root ? '결과 화면을 원래 결과로' : '결과 화면에서 이 단계 보기'}</button>)}
      {viewing && viewing !== op.path && canView && <button onClick={() => tdViewStore.set(null)}>원래 결과로 돌아가기</button>}
      {source === 'td' && op.family === 'CHOP' && window.creativeConnections?.tdWatch && window.creativeConnections?.blenderSet && <RoutePanel key={op.path} op={op} />}
      {onTear && <details className="td-tear" open>
        <summary>뜯기 · 이 단계를 라이브러리로</summary>
        {[...related].filter((p) => p !== op.path).length > 0 && <p className="muted">함께 넣을 위쪽 단계(고르지 않으면 이 단계만, 바깥과 이어지던 자리는 기억해요 · 구조에서 Ctrl/Shift+클릭으로도 고름):</p>}
        {[...related].filter((p) => p !== op.path).map((p) => {
          const o = snap.structure.ops.find((x) => x.path === p)
          return <label key={p} className="check"><input type="checkbox" checked={include.includes(p)} onChange={(e) => setInclude((list) => e.target.checked ? [...list, p] : list.filter((x) => x !== p))} />{o?.name ?? p} <small>{o?.type}</small></label>
        })}
        <button onClick={() => {
          try {
            const item = tearExternal(snap.structure, source, op.path, include, { id: `ext-${crypto.randomUUID()}`, now: Date.now(), thumb: source === 'td' ? tdThumbStore.dataUrl(op.path) : undefined })
            const error = onTear(item)
            setTearNote(error ?? `뜯었어요 · ${item.name} · 단계 ${item.ops.length}개 · 바깥 연결 ${item.sockets.length}곳${source === 'max' || source === 'ableton' ? ' · 보관·비교만(꽂기는 아직)' : ''}`)
          } catch (e) { setTearNote(e instanceof Error ? e.message : '뜯지 못했어요') }
        }}>라이브러리로 뜯기</button>
        {tearNote && <p aria-live="polite" className="muted">{tearNote}</p>}
      </details>}
    </div> : <div className="td-params muted">{want && !wantFound && <p role="status" data-testid="structure-want-missing">고른 {want.path} — 받은 {text.name} 구조에 아직 없어요(다른 것을 대신 고르지 않았어요 · 구조가 오면 골라요).</p>}{text.unit}를 고르면 값과 식, 그것을 만드는 구조가 보여요.</div>}
    </div>
    {(source === 'td' ? window.creativeConnections?.tdBranch : window.creativeConnections?.blenderBranch) && <TimeBar source={source} />}
    <p className="structure-report">{text.name} 실제 구조 · 값만 바꿈(식·드라이버는 잠금, 새로 만드는 건 우리 것 안에만) · {text.unit} {nodes.length}개 · 실선=연결, 움직이는 점선={text.refs} · 받은 시각 {new Date(snap.at).toLocaleTimeString()}</p>
  </section>
}



/** 구조 자리: 우리 구조와 외부 프로그램의 실제 구조를 같은 자리에서 바꿔 본다. 받은 구조가 없으면 탭도 없다. */
export function StructureArea({ ours, onTear, project, store, onPrinciple }: { ours: ReactNode; onTear?: (item: ExternalItem) => string | null; onPrinciple?: (rec: KnowledgeRecord) => void; /** PD-08A: 지금 작품(Live 클립 만들기) */ project?: Project; /** PD-08A S1: Live 리듬 노드를 작품에 넣기 */ store?: DocumentStore }) {
  const td = useSyncExternalStore(structureStores.td.subscribe, structureStores.td.get)
  const blender = useSyncExternalStore(structureStores.blender.subscribe, structureStores.blender.get)
  const ableton = useSyncExternalStore(structureStores.ableton.subscribe, structureStores.ableton.get)
  const maxp = useSyncExternalStore(structureStores.max.subscribe, structureStores.max.get)
  const [tab, setTab] = useState<'ours' | 'combined' | 'maxfile' | StructureSource>('ours')
  // 결과 화면의 "이 화면을 만드는 실제 구조 보기" 요청이 오면 그 탭으로
  const request = useSyncExternalStore(structureTabRequest.subscribe, structureTabRequest.get)
  const [seen, setSeen] = useState(0)
  if (request && request.n !== seen) { setSeen(request.n); setTab(request.source) }
  // R0-PICK-TRACE-01: 요청이 실은 경로는 그 출처의 구조 화면에만 넘긴다. 사람이 탭을 손으로 바꾸면 그 요청은 끝(되살아나지 않음).
  const want = request && request.path !== undefined && request.source === tab ? { n: request.n, path: request.path } : null
  const choose = (t: typeof tab) => { if (request) structureTabRequest.settle(request.n); setTab(t) }
  // MAXPAT-FILE-ENTRY-01: "Max 파일"은 연결 없이도 쓴다(파일에서 읽음). 외부 구조가 없을 때의 배치는 그대로(탭 줄 없음) — 사람이 "Max 파일에서 원리 읽기"를 고른 뒤에만 탭이 생김
  const maxFileAsked = useSyncExternalStore(maxFileTab.subscribe, maxFileTab.get)
  const [maxFileSeen, setMaxFileSeen] = useState(0)
  if (store && maxFileAsked !== maxFileSeen) { setMaxFileSeen(maxFileAsked); setTab('maxfile') }
  if (!td && !blender && !ableton && !maxp && !(store && maxFileAsked > 0)) return <>{ours}</>
  return <div className="structure-area">
    <nav className="structure-tabs" aria-label="구조 고르기">
      <button aria-pressed={tab === 'ours'} onClick={() => choose('ours')}>우리 구조</button>
      {td && <button aria-pressed={tab === 'td'} onClick={() => choose('td')}>TouchDesigner 실제 구조</button>}
      {blender && <button aria-pressed={tab === 'blender'} onClick={() => choose('blender')}>Blender 실제 구조</button>}
      {ableton && <button aria-pressed={tab === 'ableton'} onClick={() => choose('ableton')}>Ableton 실제 구조</button>}
      {maxp && <button aria-pressed={tab === 'max'} onClick={() => choose('max')}>Max 실제 구조</button>}
      {store && <button aria-pressed={tab === 'maxfile'} onClick={() => choose('maxfile')} title="Max 패치 파일(.maxpat)에서 생성 관계를 읽어 작품에 넣기 — Max가 켜져 있지 않아도 돼요">Max 파일</button>}
      {td && blender && <button aria-pressed={tab === 'combined'} onClick={() => choose('combined')}>결합 · TD ⇄ Blender</button>}
    </nav>
    <div className="structure-area-body" hidden={tab !== 'ours'}>{ours}</div>
    {tab === 'maxfile' && store && <div className="structure-area-body"><MaxpatFileTaker store={store} onPrinciple={onPrinciple} /></div>}
    {tab === 'combined' && td && blender && <div className="structure-area-body"><CombinedView /></div>}
    {(tab === 'td' || tab === 'blender') && <div className="structure-area-body">{store && <PrincipleTaker key={`principle-${tab}`} source={tab} store={store} onPrinciple={onPrinciple} />}<TdStructureView key={tab} source={tab} onTear={onTear} want={want} /></div>}
    {(tab === 'ableton' || tab === 'max') && <div className="structure-area-body"><BridgeLive k={tab} />{tab === 'ableton' && project && ableton && <LiveClipMaker project={project} ops={ableton.structure.ops} />}{tab === 'ableton' && project && ableton && store && <LiveGrooveTaker project={project} ops={ableton.structure.ops} store={store} />}{tab === 'ableton' && project && ableton && store && <LiveInputTaker project={project} ops={ableton.structure.ops} store={store} />}{tab === 'max' && maxp && store && project && <MaxRuleTaker ops={maxp.structure.ops} store={store} project={project} />}<TdStructureView key={tab} source={tab} onTear={onTear} want={want} /></div>}
  </div>
}

/** 잇기 선 위의 작은 곡선 그림(누르면 Mapping 편집기가 옆에 펼쳐짐). */
function MiniCurve({ route }: { route: Route }) {
  const pts = route.curve ?? [[0, 0], [1, 1]]
  const d = Array.from({ length: 17 }, (_, i) => { const x = i / 16; return `${i ? 'L' : 'M'}${(2 + x * 32).toFixed(1)},${(22 - applyCurve(pts, x) * 20).toFixed(1)}` }).join(' ')
  return <svg viewBox="0 0 36 24" width={36} height={24} aria-hidden="true"><rect x={2} y={2} width={32} height={20} className="mini-curve-frame" /><path d={d} className="mini-curve-line" /></svg>
}

type RouteEdgeData = { key: string; routes: Route[]; on: boolean; label: string; open: boolean; onOpen: (key: string) => void }
type RouteEdgeT = Edge<RouteEdgeData, 'route'>
function RouteEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data }: EdgeProps<RouteEdgeT>) {
  const [path, lx, ly] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition })
  return <>
    <BaseEdge id={id} path={path} className={`combined-route-edge ${data?.on ? '' : 'off'}`} />
    {data && <EdgeLabelRenderer>
      <button className={`combined-route-label nodrag nopan ${data.on ? '' : 'off'}`} style={{ transform: `translate(-50%, -50%) translate(${lx}px, ${ly}px)` }}
        aria-pressed={data.open} aria-label={`잇기 Mapping 펼치기: ${data.label}`} title={data.label} onClick={() => data.onOpen(data.key)}>
        <MiniCurve route={data.routes[0]!} />{data.routes.length > 1 && <small>×{data.routes.length}</small>}{(data.routes[0]!.novelty ?? 0) > 0 && <small title="똑같이 ↔ 새롭게">새 {Math.round(data.routes[0]!.novelty! * 100)}%</small>}
      </button>
    </EdgeLabelRenderer>}
  </>
}
const combinedEdgeTypes = { route: RouteEdge }

/**
 * COMBINE-01 결합 보기: TD 실제 구조(왼쪽)와 Blender 실제 구조(오른쪽)를 한 화면에 놓고, 두 프로그램을 잇는 것을 선으로 그린다.
 * TD CHOP → Blender 값(잇기, 묶음은 하나의 곡선 그림) · Blender 화면 → TD from_blender(켜져 있을 때 점선).
 * 곡선 그림을 누르면 옆에 Mapping 편집기. 구조 자체(값·꽂기·복사본)는 각 실제 구조 탭에서.
 */
export function CombinedView() {
  const td = useSyncExternalStore(structureStores.td.subscribe, structureStores.td.get)
  const blender = useSyncExternalStore(structureStores.blender.subscribe, structureStores.blender.get)
  const links = useLinks()
  const container = useRef<HTMLDivElement>(null), [ready, setReady] = useState(false)
  const flow = useRef<ReactFlowInstance<TdNode, Edge> | null>(null), userMoved = useRef(false)
  const [open, setOpen] = useState<string | null>(null)
  const [note, setNote] = useState('')
  useEffect(() => {
    const el = container.current; if (!el) return
    // PANE-REFIT(real-app 2026-11-07): 구조 ↔ 나란히로 칸이 바뀌면 React Flow가 새 크기를 잰 뒤에 맞춰야 한다(바로 맞추면 옛 크기로 맞춰 노드가 잘림).
    return watchPaneRefit(el, () => setReady(true), () => { if (!userMoved.current) void flow.current?.fitView({ padding: 0.08 }) })
  }, [])
  const layout = useMemo(() => {
    if (!td || !blender) return null
    const a = tdGraph(td.structure, true), b = tdGraph(blender.structure)
    const span = (ns: { x: number; y: number }[]) => ({ minX: Math.min(...ns.map((n) => n.x)), maxX: Math.max(...ns.map((n) => n.x)), midY: (Math.min(...ns.map((n) => n.y)) + Math.max(...ns.map((n) => n.y))) / 2 })
    const sa = span(a.nodes), sb = span(b.nodes)
    const dx = sa.maxX + 210 + 420 - sb.minX, dy = sa.midY - sb.midY
    const nodes: TdNode[] = [
      ...a.nodes.map((n) => ({ id: `td:${n.id}`, type: 'tdop' as const, position: { x: n.x, y: n.y }, data: { op: n.op, isRoot: n.isRoot, source: 'td' as const }, draggable: false, width: 210 })),
      ...b.nodes.map((n) => ({ id: `bl:${n.id}`, type: 'tdop' as const, position: { x: n.x + dx, y: n.y + dy }, data: { op: n.op, isRoot: n.isRoot, source: 'blender' as const }, draggable: false, width: 210 })),
    ]
    const inner: Edge[] = [
      ...a.edges.map((e) => ({ id: `td:${e.id}`, source: `td:${e.source}`, target: `td:${e.target}`, className: e.kind === 'ref' ? 'td-ref-edge' : '', animated: e.kind === 'ref' })),
      ...b.edges.map((e) => ({ id: `bl:${e.id}`, source: `bl:${e.source}`, target: `bl:${e.target}`, className: e.kind === 'ref' ? 'td-ref-edge' : '', animated: e.kind === 'ref' })),
    ]
    const fromBlender = td.structure.ops.find((o) => o.name === 'from_blender')?.path
    return { nodes, inner, tdPaths: new Set(a.nodes.map((n) => n.id)), blPaths: new Set(b.nodes.map((n) => n.id)), fromBlender, blRoot: blender.structure.root }
  }, [td, blender])
  if (!layout) return <section className="structure-view combined-view" aria-label="TD ⇄ Blender 결합"><p className="muted">TD와 Blender 구조를 둘 다 받으면 결합이 한 화면에 보여요.</p></section>
  const groups = bundles(links.routes)
  const keyOf = (list: Route[]) => list[0]!.group ?? list[0]!.id
  const shown = groups.filter((list) => list.some((r) => layout.tdPaths.has(r.from.path) && layout.blPaths.has(r.to.path)))
  const hidden = links.routes.filter((r) => !(layout.tdPaths.has(r.from.path) && layout.blPaths.has(r.to.path))).length
  const routeEdges: Edge[] = shown.flatMap((list) => {
    const key = keyOf(list), on = list.some((r) => r.on), head = list[0]!
    const label = list.length > 1 ? `${head.from.chan} 묶음 ${list.length}개` : `${head.from.chan} → ${head.to.label}`
    // 묶음은 선마다 그리되, 곡선 그림은 첫 선에만(같은 곡선을 공유)
    return list.filter((r) => layout.tdPaths.has(r.from.path) && layout.blPaths.has(r.to.path)).map((r, i): Edge => ({
      id: `route:${r.id}`, source: `td:${r.from.path}`, target: `bl:${r.to.path}`, type: i === 0 ? 'route' : undefined,
      className: `combined-route-edge ${on ? '' : 'off'}`, data: i === 0 ? { key, routes: list, on, label, open: open === key, onOpen: (k: string) => setOpen(open === k ? null : k) } : undefined,
    }))
  })
  const back: Edge[] = links.blenderToTd && layout.fromBlender && layout.blPaths.has(layout.blRoot)
    ? [{ id: 'blender-to-td', source: `bl:${layout.blRoot}`, target: `td:${layout.fromBlender}`, className: 'combined-back-edge', animated: true, label: 'Blender 화면 → TD', labelBgStyle: { fill: '#151619' }, labelStyle: { fill: '#c9cdd6', fontSize: 11 } }]
    : []
  const openList = shown.find((list) => keyOf(list) === open) ?? groups.find((list) => keyOf(list) === open)
  return <section className="structure-view combined-view" aria-label="TD ⇄ Blender 결합">
    <div className="td-structure-row">
      <div ref={container} className="structure-canvas" data-testid="combined-structure-canvas" data-route-edges={routeEdges.length} data-back-edge={back.length}>
        {ready && <ReactFlow<TdNode, Edge> nodes={layout.nodes} edges={[...layout.inner, ...routeEdges, ...back]} nodeTypes={nodeTypes} edgeTypes={combinedEdgeTypes} fitView minZoom={0.05} maxZoom={2.5} colorMode="dark"
          nodesDraggable={false} nodesConnectable={false} deleteKeyCode={null} onInit={(i) => { flow.current = i }} onMoveStart={(e) => { if (e) userMoved.current = true }}><Controls showInteractive={false} onZoomIn={() => { userMoved.current = true }} onZoomOut={() => { userMoved.current = true }} onFitView={() => { userMoved.current = false }} /></ReactFlow>}
      </div>
      {openList ? <div className="td-params" aria-label="잇기 Mapping">
        <strong>{openList.length > 1 ? `${openList[0]!.from.chan} 묶음 ${openList.length}개` : `${openList[0]!.from.chan} → ${openList[0]!.to.label}`}</strong>
        <small className="muted combined-side-note">{openList.some((r) => r.on) ? '켜짐' : '꺼짐'} · 켜기/끄기·지우기는 TD 구조 탭의 CHOP에서</small>
        <MappingEditor key={keyOf(openList)} routes={openList} onNote={setNote} />
        {note && <p aria-live="polite" className="muted">{note}</p>}
        <button onClick={() => setOpen(null)}>닫기</button>
      </div> : <div className="td-params muted">선 위의 곡선 그림을 누르면 그 잇기의 Mapping이 여기 펼쳐져요. TD CHOP에서 새 잇기를 만들려면 TD 구조 탭에서 CHOP을 고르세요.</div>}
    </div>
    <p className="structure-report">결합 · 왼쪽 TD, 오른쪽 Blender · 굵은 선=TD 값 → Blender 값(잇기 {links.routes.length}개{hidden ? `, 지금 구조에 없는 ${hidden}개는 안 그림` : ''}) · {links.blenderToTd ? (layout.fromBlender ? '점선=Blender 화면 → TD from_blender' : 'Blender 화면 → TD 켜짐이지만 TD 구조에 from_blender가 없어요') : 'Blender 화면 → TD 꺼짐'}</p>
  </section>
}
