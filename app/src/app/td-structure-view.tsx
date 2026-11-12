import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { motionCandidates } from '../loop/blender-motion.ts'
import { externalTx } from './external-tx.ts' // PK-18 요청 C: 시간 막대에 거래 상태(확인 안 됨)
import { transportFollow } from './transport-follow.ts'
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
import { bridgeValues, type BridgeKey } from './bridges.ts'
import { renderWork, wavBytes } from './render-wav.ts'
import { CLIP_SOURCES, emptySlots, emptyMidiSlots, notesFrom, sampleAt, sampleWork, type ClipSource } from '../loop/live-clip.ts'
import type { NoteMaterial, Project } from '../model/types.ts'
import type { DocumentStore } from '../model/history.ts'
import { recordingFacts, recordingNode } from '../loop/recording.ts'
import { exprToMax, maxRule } from '../loop/max-to-expr.ts'
import { exprNode } from '../loop/templates.ts'
import { LIVE_INPUT_PORT, MAX_LIVE_INPUTS, isLiveInput, liveInputNode, liveInputTargets, liveInputs } from '../loop/live-input.ts'
import { GROOVE_PORTS, grooveFactText, grooveFacts, grooveNode, isGrooveNode, notesOnGroove, onsetsOf } from '../loop/groove.ts'
import { blendBoundary, blendCandidates, parseBlendReply, type Boundary } from '../loop/blend-source.ts'
import { filterFidelity, parseToeReply, toeBoundary, toeCandidates, toeOpenPath } from '../loop/toe-source.ts'
import { applyPrinciple, checkIntake, cleanIntakes, findIntake, intakeSha, recordOf, type Evidence, type Fidelity, type IntakeRecord, type IntakeStatus, type IntakeVerdict, type KnowledgeRecord, type PrincipleCandidate, type SourceMeta } from '../loop/blend-toe-knowledge.ts'

const SOURCE_TEXT: Record<StructureSource, { name: string; unit: string; refs: string; empty: string }> = {
  td: { name: 'TouchDesigner', unit: 'OP', refs: '식 안의 op() 참조', empty: 'TD에서 설치 스크립트를 실행하면 결과 화면 그림을 만드는 실제 구조가 여기 보여요.' },
  blender: { name: 'Blender', unit: '물체·모디파이어', refs: '드라이버가 읽는 물체', empty: 'Blender에서 blender_bridge.py를 실행하면 장면의 실제 구조(물체·부모·모디파이어 순서·드라이버)가 여기 보여요.' },
  ableton: { name: 'Ableton Live', unit: '트랙·장치', refs: '참조', empty: 'Live 설정 > Link, Tempo & MIDI > Control Surface에서 CreativeWorkstation을 고르면 세트의 실제 구조(트랙·장치·파라미터·소리 흐름)가 여기 보여요.' },
  max: { name: 'Max', unit: '물체', refs: '참조', empty: 'Max에서 creative_workstation_bridge.maxpat를 열면 그 패치의 실제 물체·연결·값이 여기 보여요.' },
}

/** READ-ONLY-HONEST(실제 Blender 2026-11-12): 다리가 쓰기를 받지 않는 단계(움직임·빛)는 고칠 수 있는 칸처럼 보이지 않게 — 글자로만 */
const READ_ONLY_FAMILIES = new Set(['ANIM', 'LIGHT'])
/** EXPR-SHORT(실제 Blender 2026-11-12): 표본 24개짜리 움직임 식은 화면을 덮는다 — 앞부분만 보이고 전체는 마우스를 올리면(title) */
const shortExpr = (e: string, max = 140) => e.length <= max ? e : `${e.slice(0, max)}… (전체 ${e.length}자)`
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
            if (source !== 'td' && source !== 'blender') { setTearNote('뜯기는 아직 TD·Blender만 돼요'); return }
            const item = tearExternal(snap.structure, source, op.path, include, { id: `ext-${crypto.randomUUID()}`, now: Date.now(), thumb: source === 'td' ? tdThumbStore.dataUrl(op.path) : undefined })
            const error = onTear(item)
            setTearNote(error ?? `뜯었어요 · ${item.name} · 단계 ${item.ops.length}개 · 바깥 연결 ${item.sockets.length}곳`)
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

/** Ableton·Max가 보내는 실시간 값(10번/초) — 그 프로그램이 지금 실제로 하는 것(템포·박·세기 등) */
function BridgeLive({ k }: { k: BridgeKey }) {
  const v = useSyncExternalStore(bridgeValues.subscribe, () => bridgeValues.get(k))
  const named = bridgeValues.named(k)
  const follow = useSyncExternalStore(transportFollow.subscribe, transportFollow.get)
  return <p className="structure-report" data-testid={`bridge-live-${k}`} data-state={v.state}>{k === 'ableton' ? 'Ableton' : 'Max'} 지금 · {v.state === 'connected' ? '연결됨' : '기다리는 중'}{named.length ? ' · ' : ''}{named.map((x) => `${x.name} ${x.value === null ? '—' : x.value.toFixed(x.name === '템포' ? 1 : 3)}`).join(' · ')}
    {k === 'ableton' && <label title="Link 아님 — Live 곡 위치(10번/초)를 따라가요, 0.1초 안팎 어긋남. Live가 멈추면 결과는 제 빠르기로"> <input type="checkbox" checked={follow} onChange={(e) => transportFollow.set(e.target.checked)} /> 결과 시계를 Live 재생 위치에 맞추기</label>}</p>
}

/**
 * PD-08A A2: 지금 작품의 실제 출력 → Live MIDI 트랙의 빈 칸에 새 4마디 클립(덮지 않음, Live 답을 기다림) · 노트 하나 바로 들어 보기(CW Bridge 장치 MIDI out).
 * 대응 규칙은 ASSUMPTION(live-clip.ts) — 화면에 그대로 적는다.
 */
function LiveClipMaker({ project, ops }: { project: Project; ops: TdOp[] }) {
  const slots = useMemo(() => emptyMidiSlots(ops), [ops])
  const tempo = Number(ops.find((o) => o.path === '/live')?.pars.find((p) => p.name === 'tempo')?.value) || 120
  const [source, setSource] = useState<ClipSource>('form'), [slot, setSlot] = useState(''), [note, setNote] = useState('')
  const pick = slots.find((x) => x.slot === slot) ?? slots[0]
  const c = window.creativeConnections
  const make = async () => {
    if (!pick || !c?.abletonClip) return
    const values = sampleWork(project, source, 4, tempo)
    if (!values) { setNote(`이 작품에는 ${CLIP_SOURCES.find((x) => x.id === source)!.label} 출력이 없어요`); return }
    const notes = notesFrom(values), label = CLIP_SOURCES.find((x) => x.id === source)!.label
    const r = await c.abletonClip({ path: pick.slot, length: 16, name: `CW · ${label}`.slice(0, 64), notes })
    setNote(r.status === 'applied' ? `${pick.name}에 새 클립(4마디 · 노트 ${notes.length}개 · ${label}) — Live에서 재생해 들어 보세요` : `못 만들었어요: ${r.detail ?? r.status}`)
  }
  // PD-08A A2: 지금 작품의 소리(FM·식 소리 — 화면에서 듣는 같은 엔진)를 4마디 WAV로 그려 Live 오디오 트랙 빈 칸에
  const audioSlots = useMemo(() => emptySlots(ops, 'audio'), [ops]), [aslot, setAslot] = useState(''), [rendering, setRendering] = useState(false)
  const apick = audioSlots.find((x) => x.slot === aslot) ?? audioSlots[0]
  const [bar, setBar] = useState(1)
  const midiTracks = useMemo(() => ops.filter((o) => o.family === 'TRACK' && o.type === 'midi'), [ops])
  const toArrangement = async () => {
    const track = pick?.track ?? midiTracks[0]?.path
    if (!track || !c?.abletonArrangementClip) return
    const values = sampleWork(project, source, 4, tempo)
    if (!values) { setNote(`이 작품에는 ${CLIP_SOURCES.find((x) => x.id === source)!.label} 출력이 없어요`); return }
    const notes = notesFrom(values), label = CLIP_SOURCES.find((x) => x.id === source)!.label, start = (Math.max(1, Math.round(bar)) - 1) * 4
    const r = await c.abletonArrangementClip({ track, start, length: 16, name: `CW · ${label}`.slice(0, 64), notes })
    const tname = midiTracks.find((t) => t.path === track)?.name ?? track
    setNote(r.status === 'applied' ? `${tname} Arrangement ${bar}마디부터 새 클립(4마디 · 노트 ${notes.length}개)` : `못 만들었어요: ${r.detail ?? r.status}`)
  }
  const makeAudio = async () => {
    if (!apick || !c?.saveRender || !c.abletonAudioClip || rendering) return
    setRendering(true)
    try {
      const r = await renderWork(project, (16 * 60) / tempo)
      if (!r) { setNote('이 작품에는 소리 노드(FM·식 소리)가 이어져 있지 않아요'); return }
      const { bytes, clipped } = wavBytes(r.pcm, r.sampleRate)
      const saved = await c.saveRender({ name: 'CW 작품 소리', wav: bytes })
      const res = await c.abletonAudioClip({ path: apick.slot, render: saved.id, name: 'CW · 작품 소리' })
      setNote(res.status === 'applied' ? `${apick.name}에 새 오디오 클립(4마디 · ${r.seconds.toFixed(2)}초 · 소리 ${r.voices}개 · 최대 ${r.peak.toFixed(2)}${clipped ? ` · 잘린 샘플 ${clipped}` : ''}) — 파일: ${saved.path}` : `파일은 남겼지만(${saved.path}) Live에 못 넣었어요: ${res.detail ?? res.status}`)
    } catch (e) { setNote(`소리를 그리지 못했어요: ${e instanceof Error ? e.message : String(e)}`) } finally { setRendering(false) }
  }
  return <section className="live-clip" aria-label="작품 → Live 클립">
    <strong>작품 → Live 클립</strong>
    <label>무엇을 들을까 <select aria-label="클립으로 보낼 출력" value={source} onChange={(e) => setSource(e.target.value as ClipSource)}>{CLIP_SOURCES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
    <label>어디에 <select aria-label="클립 넣을 곳" value={pick?.slot ?? ''} onChange={(e) => setSlot(e.target.value)}>{slots.length ? slots.map((s) => <option key={s.slot} value={s.slot}>{s.name} · 빈 칸 {Number(s.slot.split('/c')[1]) + 1}</option>) : <option value="">MIDI 트랙의 빈 칸 없음</option>}</select></label>
    <button disabled={!pick || !c?.abletonClip} onClick={() => { void make() }}>지금 작품 4마디 → 새 MIDI 클립</button>
    <button disabled={!c?.abletonNote} onClick={() => { void c?.abletonNote?.({ pitch: 60, velocity: 100, duration: 300 }).then((r) => setNote(r.status === 'sent' ? 'CW Bridge 장치에서 C4 한 음을 보냈어요(그 트랙 악기로)' : 'Live에 연결 안 됨')) }}>노트 하나 들어 보기</button>
    <label>Arrangement 마디 <input type="number" min={1} max={9999} aria-label="Arrangement 시작 마디" value={bar} onChange={(e) => setBar(Number(e.target.value) || 1)} style={{ width: '5em' }} /></label>
    <button disabled={!midiTracks.length || !c?.abletonArrangementClip} onClick={() => { void toArrangement() }}>4마디 → Arrangement(빈 자리만)</button>
    <label>소리 넣을 곳 <select aria-label="소리 파일(오디오) 넣을 곳" value={apick?.slot ?? ''} onChange={(e) => setAslot(e.target.value)}>{audioSlots.length ? audioSlots.map((s) => <option key={s.slot} value={s.slot}>{s.name} · 빈 칸 {Number(s.slot.split('/c')[1]) + 1}</option>) : <option value="">오디오 트랙의 빈 칸 없음</option>}</select></label>
    <button disabled={!apick || !c?.saveRender || !c?.abletonAudioClip || rendering} onClick={() => { void makeAudio() }}>{rendering ? '그리는 중…' : '지금 작품 소리 4마디 → 새 오디오 클립'}</button>
    <small className="muted">16분음표마다 그 출력을 단조 5음 음계(C3~, 2옥타브)에 놓음 · 템포 {tempo.toFixed(0)} · 있는 클립은 덮지 않음 · 소리는 파일로 굳혀 넣음(실시간 오디오 아님 · 바깥 입력은 0)</small>
    {note && <p role="status">{note}</p>}
  </section>
}

/**
 * PD-08A S1: Live MIDI 클립 → 작품의 리듬 노드(원본 노트를 읽기만) → 원하는 조절 입력에 잇기 → 그 리듬 그대로 새 Live 클립.
 * 한 동작씩: 고르고 가져오기 · (선택) 잇기 · (선택) 되돌려 보내기. 모두 실행 취소 한 칸(작품 쪽) · Live 원본 클립은 안 바뀜.
 */
/** 작품의 조절 입력 자리(노드 · 포트) — 바깥에서 온 값을 꽂을 곳 */
function controlTargets(project: Project, skip: (n: Project['composition']['nodes'][string]) => boolean) {
  return project.composition.nodeOrder.flatMap((id) => {
    const n = project.composition.nodes[id]
    if (!n || skip(n)) return []
    return n.ports.filter((q) => q.direction === 'in' && q.domain === 'control').map((q) => ({ key: `${id}|${q.id}`, label: `${n.label} · ${q.label}` }))
  })
}
/** 같은 출력 → 같은 입력 선이 이미 있음(두 번 누름 — 2026-11-08 real Live에서 "invalid project"로 보였음) */
function alreadyLinked(project: Project, from: { nodeId: string; portId: string }, target: string): boolean {
  const [nodeId, portId] = target.split('|') as [string, string]
  return project.composition.edgeOrder.some((e) => { const x = project.composition.edges[e]!; return x.source.nodeId === from.nodeId && x.source.portId === from.portId && x.target.nodeId === nodeId && x.target.portId === portId })
}
/** 한 출력 → 한 입력 잇기(그 입력이 하나만 받으면 있던 연결을 바꿈 — 같은 실행 취소 한 칸) */
function linkOps(project: Project, from: { nodeId: string; portId: string }, target: string): import('../model/commands.ts').Op[] {
  const [nodeId, portId] = target.split('|') as [string, string]
  if (alreadyLinked(project, from, target)) return []
  const occupied = project.composition.edgeOrder.map((e) => project.composition.edges[e]!).find((e) => e.target.nodeId === nodeId && e.target.portId === portId)
  const port = project.composition.nodes[nodeId]?.ports.find((q) => q.id === portId)
  const ops: import('../model/commands.ts').Op[] = []
  if (occupied && port?.accepts !== 'multi') ops.push({ type: 'edge.disconnect', args: { edgeId: occupied.id } })
  ops.push({ type: 'edge.connect', args: { edge: { id: `edge-in-${Date.now().toString(36)}`, source: from, target: { nodeId, portId } } } })
  return ops
}

/**
 * PD-08A A3: Live 값(장치 노브·볼륨·팬·템포) → 작품 입력 노드. Live가 10번/초 보내고 결과 바퀴가 지금 값을 읽는다(읽기만).
 * 0..1로 펴는 범위는 Live가 알려 준 범위로 시작하고 노드 값(이 값을 0으로·1로)에서 사람이 바꾼다.
 */
function LiveInputTaker({ project, ops, store }: { project: Project; ops: TdOp[]; store: DocumentStore }) {
  const c = window.creativeConnections
  const choices = useMemo(() => ops.filter((o) => o.family !== 'CLIP').flatMap((o) => o.pars.filter((q) => typeof q.value === 'number').map((q) => ({ key: `${o.path}|${q.name}`, path: o.path, par: q.name, label: `${o.name} · ${q.label}` }))), [ops])
  const inputs = project.composition.nodeOrder.filter((id) => isLiveInput(project.composition.nodes[id]))
  const targets = useMemo(() => controlTargets(project, (n) => isLiveInput(n)), [project])
  const [pick, setPick] = useState(''), [target, setTarget] = useState(''), [note, setNote] = useState(''), [, setTick] = useState(0)
  useEffect(() => { let last = 0; return liveInputs.subscribe(() => { const t = Date.now(); if (t - last > 200) { last = t; setTick((x) => x + 1) } }) }, [])
  const chosen = choices.find((x) => x.key === pick) ?? choices[0]
  const add = async () => {
    if (!chosen || !c?.abletonWatch) return
    const now = liveInputTargets(project).map(({ path, par }) => ({ path, par }))
    if (now.length >= MAX_LIVE_INPUTS) { setNote(`Live 입력은 ${MAX_LIVE_INPUTS}개까지예요`); return }
    const list = [...now, { path: chosen.path, par: chosen.par }], rev = liveInputs.setOrder(list)
    const r = await c.abletonWatch({ targets: list, rev })
    const range = r.ranges?.[list.length - 1]
    if (r.status !== 'applied' || !range) { setNote(`Live가 그 값을 못 찾았어요: ${r.detail ?? r.status}`); return }
    const id = `node-live-input-${Date.now().toString(36)}`
    const res = store.dispatch({ id: `live-input-${id}`, label: `Live 값 입력: ${chosen.label}`, origin: 'user', ops: [{ type: 'node.add', args: { node: liveInputNode(id, chosen, range.lo ?? 0, range.hi ?? 1), position: { x: 40, y: 900 + 40 * inputs.length } } }] })
    setNote(res.ok ? `작품 입력으로 넣었어요 — Live 범위 ${range.lo}~${range.hi}를 0..1로(노드에서 바꿈) · 이제 어디에 이을지 고르세요` : `작품에 못 넣었어요: ${res.error.message}`)
  }
  const last = inputs[inputs.length - 1]
  // PD-12 GAP-007: 받은 그대로 최근 10초 → 작품 재료(기록 노드, 결정적 — 다시 돌리기·소리 파일에 그대로)
  const capture = (id: string) => {
    const n = project.composition.nodes[id]; if (!n) return
    const m = liveInputs.capture(n, 10)
    if (!m) { setNote('기록할 값이 아직 없어요(Live에서 값이 오고 있어야 해요)'); return }
    const nid = `node-recording-${Date.now().toString(36)}`
    const res = store.dispatch({ id: `rec-${nid}`, label: `기록 잡기: ${m.sourceName}`, origin: 'user', ops: [{ type: 'node.add', args: { node: recordingNode(nid, m), position: { x: 260, y: 900 + 40 * inputs.length } } }] })
    setNote(res.ok ? `작품 재료로 남겼어요 — ${recordingFacts(m)} · 구조에서 이어 쓰세요` : `못 남겼어요: ${res.error.message}`)
  }
  const link = () => {
    if (!last || !target) return
    const ops = linkOps(project, { nodeId: last, portId: LIVE_INPUT_PORT }, target)
    if (!ops.length) { setNote(`이미 이어져 있어요: ${project.composition.nodes[last]!.label} → ${targets.find((x) => x.key === target)?.label}`); return }
    const res = store.dispatch({ id: `live-input-link-${Date.now()}`, label: 'Live 값 잇기', origin: 'user', ops })
    setNote(res.ok ? `이었어요: ${project.composition.nodes[last]!.label} → ${targets.find((x) => x.key === target)?.label} — Live에서 노브를 돌려 보세요` : `못 이었어요: ${res.error.message}`)
  }
  return <section className="live-clip" aria-label="Live 값 → 작품 입력">
    <strong>Live 값 → 작품 입력</strong>
    <label>값 <select aria-label="작품 입력으로 쓸 Live 값" value={chosen?.key ?? ''} onChange={(e) => setPick(e.target.value)}>{choices.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select></label>
    <button disabled={!chosen || !c?.abletonWatch} onClick={() => { void add() }}>작품 입력으로</button>
    {last && <><label>어디에 <select aria-label="Live 값을 이을 곳" value={target} onChange={(e) => setTarget(e.target.value)}><option value="">고르기</option>{targets.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select></label>
      <button disabled={!target} onClick={link}>잇기</button></>}
    {inputs.length > 0 && <ul className="muted" aria-label="받는 Live 값">{inputs.map((id) => { const n = project.composition.nodes[id]!, e = isLiveInput(n) ? n.external : null, r = e ? liveInputs.rawOf(e.path, e.par) : null, v = liveInputs.valueFor(project, id); return <li key={id} data-live-input={id}>{n.label}: {v !== undefined && r ? `${r.value} → ${v.toFixed(3)}` : '안 옴(0으로 계산)'} <button onClick={() => capture(id)} aria-label={`최근 10초 기록 잡기: ${n.label}`}>최근 10초 기록 잡기</button></li> })}</ul>}
    <small className="muted">읽기만(Live 값은 그대로) · 10번/초 · 끊기면 0(지어내지 않음) · 다시 돌리기에는 기록이 필요한 바깥 입력</small>
    {note && <p role="status">{note}</p>}
  </section>
}

const GROOVE_OUT_LABEL: Record<string, string> = { [GROOVE_PORTS.hit]: '타격(세기)', [GROOVE_PORTS.push]: '밀림·당김', [GROOVE_PORTS.rest]: '멈춤' }
function LiveGrooveTaker({ project, ops, store }: { project: Project; ops: TdOp[]; store: DocumentStore }) {
  const c = window.creativeConnections
  const clips = useMemo(() => ops.filter((o) => o.family === 'CLIP' && ops.find((t) => t.path === o.path.replace(/\/c\d+$/, ''))?.type === 'midi'), [ops])
  const grooves = project.composition.nodeOrder.filter((id) => isGrooveNode(project.composition.nodes[id]))
  const targets = useMemo(() => controlTargets(project, (n) => isGrooveNode(n)), [project])
  const [clip, setClip] = useState(''), [out, setOut] = useState<string>(GROOVE_PORTS.push), [target, setTarget] = useState(''), [note, setNote] = useState(''), [busy, setBusy] = useState(false)
  const [back, setBack] = useState<ClipSource>('form')
  const pickClip = clips.find((x) => x.path === clip) ?? clips[0]
  const groove = grooves[grooves.length - 1], gnode = groove ? project.composition.nodes[groove] : undefined
  const take = async () => {
    if (!pickClip || !c?.abletonReadClip || busy) return
    setBusy(true)
    try {
      const r = await c.abletonReadClip({ path: pickClip.path })
      if (r.status !== 'applied' || !r.clip) { setNote(`못 읽었어요: ${r.detail ?? r.status}`); return }
      if (!r.clip.notes.length) { setNote('그 클립에 노트가 없어요'); return }
      const material: NoteMaterial = { kind: 'notes', notes: r.clip.notes, lengthBeats: r.clip.length, tempo: r.clip.tempo, sourceId: pickClip.path, sourceName: r.clip.name || pickClip.name }
      const id = `node-live-groove-${Date.now().toString(36)}`, n = grooveNode(id, material)
      const res = store.dispatch({ id: `groove-${id}`, label: `Live 리듬 가져오기: ${material.sourceName}`, origin: 'user', ops: [{ type: 'node.add', args: { node: n, position: { x: 40, y: 760 + 40 * grooves.length } } }] })
      if (!res.ok) { setNote(`작품에 못 넣었어요: ${res.error.message}`); return }
      setNote(['가져왔어요(Live 클립은 그대로) — 구조에 "Live 리듬" 노드', ...grooveFactText(grooveFacts(material, 4), 4)].join('\n'))
    } finally { setBusy(false) }
  }
  const link = () => {
    if (!groove || !target) return
    const ops = linkOps(project, { nodeId: groove, portId: out }, target)
    if (!ops.length) { setNote(`이미 이어져 있어요: ${GROOVE_OUT_LABEL[out]} → ${targets.find((x) => x.key === target)?.label}`); return }
    const res = store.dispatch({ id: `groove-link-${Date.now()}`, label: `Live 리듬 잇기: ${GROOVE_OUT_LABEL[out]}`, origin: 'user', ops })
    setNote(res.ok ? `이었어요: ${GROOVE_OUT_LABEL[out]} → ${targets.find((x) => x.key === target)?.label}${ops.length > 1 ? ' (있던 연결 하나를 바꿈 — 실행 취소로 되돌려요)' : ''}` : `못 이었어요: ${res.error.message}`)
  }
  const sendBack = async () => {
    if (!gnode || !isGrooveNode(gnode) || !c?.abletonClip) return
    const m = gnode.material, tempo = gnode.params.find((q) => q.id === 'tempo')?.base ?? m.tempo
    const slots = emptyMidiSlots(ops), track = m.sourceId.replace(/\/c\d+$/, ''), slot = slots.find((s) => s.track === track) ?? slots[0]
    if (!slot) { setNote('MIDI 트랙에 빈 칸이 없어요'); return }
    const values = sampleAt(project, back, onsetsOf(m).map((o) => (o.beat * 60) / tempo))
    if (!values) { setNote(`이 작품에는 ${CLIP_SOURCES.find((x) => x.id === back)!.label} 출력이 없어요`); return }
    const notes = notesOnGroove(m, values)
    const r = await c.abletonClip({ path: slot.slot, length: m.lengthBeats, name: `${m.sourceName.startsWith('CW · ') ? '' : 'CW · '}${m.sourceName} 리듬`.slice(0, 64), notes })
    setNote(r.status === 'applied' ? `${slot.name} 빈 칸에 새 클립 — 원래 리듬(타격 ${notes.length}번) 그대로, 높이는 ${CLIP_SOURCES.find((x) => x.id === back)!.label}` : `못 만들었어요: ${r.detail ?? r.status}`)
  }
  return <section className="live-clip" aria-label="Live 클립 → 작품 리듬">
    <strong>Live 클립 → 작품 리듬</strong>
    <label>클립 <select aria-label="리듬을 가져올 Live 클립" value={pickClip?.path ?? ''} onChange={(e) => setClip(e.target.value)}>{clips.length ? clips.map((x) => <option key={x.path} value={x.path}>{x.name} (트랙 {Number(x.path.split('/')[2]!.slice(1)) + 1} · 칸 {Number(x.path.split('/c')[1]) + 1})</option>) : <option value="">MIDI 클립 없음</option>}</select></label>
    <button disabled={!pickClip || !c?.abletonReadClip || busy} onClick={() => { void take() }}>{busy ? '읽는 중…' : '리듬 가져오기(읽기만)'}</button>
    {groove && <>
      <label>무엇을 <select aria-label="리듬에서 이을 성질" value={out} onChange={(e) => setOut(e.target.value)}>{Object.entries(GROOVE_OUT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label>어디에 <select aria-label="리듬을 이을 곳" value={target} onChange={(e) => setTarget(e.target.value)}><option value="">고르기</option>{targets.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select></label>
      <button disabled={!target} onClick={link}>잇기</button>
      <label>되돌려 보낼 높이 <select aria-label="리듬 클립의 높이로 쓸 출력" value={back} onChange={(e) => setBack(e.target.value as ClipSource)}>{CLIP_SOURCES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
      <button disabled={!c?.abletonClip} onClick={() => { void sendBack() }}>이 리듬 그대로 → 새 Live 클립</button>
    </>}
    <small className="muted">노트는 원래 값 그대로 저장 · 밀림은 박자 칸(바꿀 수 있는 해석)에서 계산 · 원래 생성 규칙은 알 수 없음 · Live 재생 위치와 맞춘 것 아님(템포만)</small>
    {note && <p role="status" style={{ whiteSpace: 'pre-line' }}>{note}</p>}
  </section>
}

/**
 * PD-08A A6 · S4: Max 패치에서 고른 상자까지의 실제 계산(+ − × ÷ · scale · expr · mtof …)을 우리 식 노드로(규칙 이식 — 출력 복사 아님).
 * Max 원본은 그대로. 옮길 수 없는 상자에서는 멈추고 이유.
 */
function MaxRuleTaker({ ops, store, project }: { ops: TdOp[]; store: DocumentStore; project: Project }) {
  const boxes = useMemo(() => ops.filter((o) => o.family === 'BOX' && o.inputs.length > 0), [ops])
  const [pick, setPick] = useState(''), [note, setNote] = useState('')
  const chosen = boxes.find((b) => b.path === pick) ?? boxes[0]
  const take = () => {
    if (!chosen) return
    const r = maxRule(ops, chosen.path)
    if ('error' in r) { setNote(`못 옮겨요: ${r.error}`); return }
    const id = `node-max-rule-${Date.now().toString(36)}`, n = exprNode(id, r.source)
    n.label = `Max 계산: ${r.boxes.join(' → ')}`.slice(0, 120); n.tags = ['from-max', 'structure']
    const res = store.dispatch({ id: `max-rule-${id}`, label: `Max 계산 가져오기: ${chosen.name}`, origin: 'user', ops: [{ type: 'node.add', args: { node: n, position: { x: 40, y: 1000 } } }] })
    setNote(res.ok ? `우리 식으로 옮겼어요(Max 원본은 그대로): ${r.source}${r.stopAt ? ` · 입력 x = ${r.stopAt}` : ''}${r.notes.length ? ` · 주의: ${r.notes.join(' / ')}` : ''}` : `못 넣었어요: ${res.error.message}`)
  }
  // 반대 방향: 우리 식 노드 → 새 Max 패치 창(같은 뜻을 확인한 것만 — 시계·상태·조건식은 거절)
  const exprs = project.composition.nodeOrder.filter((id) => project.composition.nodes[id]?.code?.lang === 'expr')
  const [epick, setEpick] = useState('')
  const echosen = exprs.find((id) => id === epick) ?? exprs[0]
  const toMax = async () => {
    const n = echosen ? project.composition.nodes[echosen] : undefined, c = window.creativeConnections
    if (!n?.code || !c?.maxNewPatch) return
    const r = exprToMax(n.code.source)
    if (!r.ok) { setNote(`Max로 못 옮겨요: ${r.error}`); return }
    const res = await c.maxNewPatch({ expr: r.text, name: n.label.slice(0, 60) })
    const file = res.path ?? ''
    setNote(res.status === 'opened' ? `새 Max 패치 파일을 만들고 Max로 열었어요(원래 패치는 그대로): [expr ${r.text}] — ${file}` : res.status === 'saved' ? `새 Max 패치 파일만 만들었어요(열지는 못함): ${file}` : `Max로 못 열었어요: ${res.detail ?? res.status}`)
  }
  if (!boxes.length && !exprs.length) return null
  return <section className="live-clip" aria-label="Max 계산 → 우리 식">
    <strong>Max 계산 → 우리 식</strong>
    <label>어느 상자까지 <select aria-label="옮길 Max 상자" value={chosen?.path ?? ''} onChange={(e) => setPick(e.target.value)}>{boxes.map((b) => <option key={b.path} value={b.path}>{b.name}</option>)}</select></label>
    <button onClick={take}>그 계산을 우리 식 노드로</button>
    {exprs.length > 0 && <><label>우리 식 <select aria-label="Max로 보낼 우리 식" value={echosen ?? ''} onChange={(e) => setEpick(e.target.value)}>{exprs.map((id) => <option key={id} value={id}>{project.composition.nodes[id]!.label}</option>)}</select></label>
      <button disabled={!window.creativeConnections?.maxNewPatch} onClick={() => { void toMax() }}>그 식을 새 Max 패치로</button></>}
    <small className="muted">위로 이어진 계산 상자를 따라가 숫자 상자에서 멈춤 · 모르는 상자는 옮기지 않고 이유 · 첫 인자 그대로 실수 계산</small>
    {note && <p role="status">{note}</p>}
  </section>
}

const GRADE_TEXT: Record<Evidence, string> = { SOURCE_VERIFIED: '원본 구조에서 확인', RUNTIME_OBSERVED: '실행 중 관찰', EXPERIMENT_SUPPORTED: '실험으로 뒷받침', RECONSTRUCTED: '재구성(우리가 옮김)', HYPOTHESIS: '가설', UNAVAILABLE: '읽을 수 없음' }
const TRANSLATION_TEXT: Record<PrincipleCandidate['translation'], string> = { exact: '정확히 옮김', approximate: '근사로 옮김', none: '못 옮김' }
const ASK_STATUS: Record<string, string> = { 'not-connected': '연결이 없어요(다리 스크립트가 켜져 있는지 확인)', unknown: '답이 없었어요 — 설치된 다리가 옛것이거나 처리 중 멈춤', rejected: '다리가 거절했어요' }
const UNKNOWN_CODE: Record<string, string> = { scene: '열린 장면이 없어요', 'no-depsgraph': '평가된 장면을 못 읽어요', 'no-root': '그 자리(root)가 없어요', protected: '보호된(개인) COMP — 안을 보지 않아요', 'bad-request': '잘못된 요청', 'bad-shape': '답 모양이 맞지 않아요(다리 판이 다를 수 있음)' }

const INTAKE_TEXT: Record<IntakeStatus, string> = {
  'copy-verified': '분석 사본이 맞아요', 'original-open': '원본이 열려 있어요 — 사본을 여세요', 'unknown-origin': '앱이 만든 사본이 아니에요(원본을 몰라요)',
  'copy-mismatch': '사본이 원본과 달라요(복사 잘못)', 'original-changed': '원본이 바뀌었어요', 'copy-changed': '사본이 만든 뒤 저장돼 바뀌었어요', 'copy-unsaved-edits': '사본에 저장 안 한 변경이 있어요',
}
const PICK_TEXT: Record<string, string> = { cancelled: '고르기를 취소했어요', rejected: '그 파일로는 사본을 만들지 않아요', missing: '파일을 못 찾아요', failed: '사본을 못 만들었어요', 'copy-mismatch': '사본 지문이 원본과 달라요', 'original-changed': '복사하는 사이 원본이 바뀌었어요', error: '데스크톱 오류' }
const short = (sha: string) => `${sha.slice(0, 12)}…`

/**
 * PK-16 (EPL-01, 요청 PK-16-source-analysis (b)(d)): "이 파일의 원리". 사람이 **열어 둔** Blender 장면·TD 네트워크의 실제 생성 구조를
 * 읽기만 해서(쓰기 0 — 다리가 쿡·펄스·프레임 바꾸기를 하지 않음) 원리 후보마다 무엇을 계산하나·근거 등급·정확/근사·주의·같이 보이지만 원인 아닌 것을 보이고,
 * [작품에 넣기] = 기존 식 노드 한 트랜잭션(실행 취소 한 칸, 원본 그대로). 도구로 남기기는 기존 "도구 → 방금 한 것 → 도구로 저장"(새 저장 길 없음).
 * (b) 분석 사본(사용자 PK16-Q1·Q2 2026-11-09 13:59): 사람이 운영체제 열기 창에서 원본을 고르면 데스크톱이 원본 옆에 새 이름 사본(원본은 읽기만·덮지 않음).
 * 앱은 Blender·TD에서 파일을 열지 않는다 — 사본 경로를 보여 주고 사람이 연다. 읽은 뒤 열린 파일이 그 사본임을 데스크톱이 **디스크 지문으로** 다시 재서
 * 맞을 때만 원리 기록에 원본 지문(sourceArtifactHash)을 붙인다(경로만 맞음·저장 안 한 변경·원본이 바뀜이면 null — 지어내지 않음).
 */
function PrincipleTaker({ source, store, onPrinciple }: { source: 'td' | 'blender'; store: DocumentStore; /** 요청 PK-17 (3): 넣은 원리 기록을 라이브러리에 남김(도구 카드가 출처·등급을 옮김) */ onPrinciple?: (rec: KnowledgeRecord) => void }) {
  const c = window.creativeConnections
  const can = source === 'td' ? !!c?.tdAnalyze : !!c?.blenderAnalyze
  const app = source === 'td' ? 'touchdesigner' : 'blender'
  const appName = source === 'td' ? 'TouchDesigner' : 'Blender'
  const [read, setRead] = useState<{ cands: PrincipleCandidate[]; boundary: Boundary; meta: SourceMeta; fid: Record<string, Fidelity | null>; where: string; intake: { record: IntakeRecord | null; verdict: IntakeVerdict } | null } | null>(null)
  const [note, setNote] = useState(''), [busy, setBusy] = useState(false)
  const [intakes, setIntakes] = useState<IntakeRecord[]>([]), [intakeNote, setIntakeNote] = useState(''), [picking, setPicking] = useState(false)
  const canIntake = !!c?.sourceIntakePick
  const loadIntakes = async (): Promise<IntakeRecord[]> => {
    if (!c?.sourceIntakeList) return []
    try { const r = await c.sourceIntakeList(); const xs = r.status === 'ok' ? cleanIntakes(r.intakes) : []; setIntakes(xs); return xs } catch { return [] }
  }
  useEffect(() => { // 처음 한 번 기록만 읽음(파일을 만들지 않음)
    let live = true
    c?.sourceIntakeList?.().then((r) => { if (live && r.status === 'ok') setIntakes(cleanIntakes(r.intakes)) }, () => undefined)
    return () => { live = false }
  }, [c])
  if (!can) return null
  // 열라고 안내하는 것은 온전한 사본만(복사 중 원본이 바뀜·지문 다름 기록은 안내하지 않음 — 그 이유는 고를 때 이미 말함)
  const latest = intakes.filter((r) => (!r.app || r.app === app) && r.originalUnchanged !== false && r.copySha256 === r.originalSha256).sort((a, b) => b.copiedAt - a.copiedAt)[0] ?? null
  const pick = async () => {
    setPicking(true); setIntakeNote('')
    try {
      const r = await c!.sourceIntakePick!({ app }) // 열기 창에 이 프로그램 파일만(경로는 사람이 고름)
      if (r.status !== 'ok') { setIntakeNote(`${PICK_TEXT[r.status] ?? r.status}${r.detail ? ` · ${r.detail}` : ''}`); if (r.record) await loadIntakes(); return }
      await loadIntakes()
      setIntakeNote(`사본을 만들었어요(원본은 그대로 · 원본 지문 ${short(r.record!.originalSha256)} = 사본 지문). 이제 ${appName}에서 아래 사본을 직접 여세요.`)
    } catch (e) { setIntakeNote(`못 만들었어요: ${e instanceof Error ? e.message : String(e)}`) } finally { setPicking(false) }
  }
  /** 열린 파일이 앱이 만든 사본인지: 기록에서 찾고 → 데스크톱이 그 파일만 다시 잼(기록에 없는 경로는 데스크톱이 읽지 않음) */
  const verify = async (openPath: string | null, unsaved: boolean): Promise<{ record: IntakeRecord | null; verdict: IntakeVerdict } | null> => {
    if (!c?.sourceIntakeList) return null
    const record = findIntake(await loadIntakes(), openPath, app)
    if (!record || !openPath) return { record: null, verdict: checkIntake(null, openPath ?? '') }
    let originalShaNow: string | null = null, openSha: string | null = null, extra = ''
    if (record.id && c.sourceIntakeCheck) {
      try {
        const r = await c.sourceIntakeCheck({ id: record.id, openPath })
        if (r.status === 'ok') { originalShaNow = r.originalShaNow ?? null; openSha = r.matches === 'copy' ? r.openSha256 ?? null : null }
        else extra = `데스크톱이 다시 재지 못함: ${r.status}${r.detail ? ` · ${r.detail}` : ''}`
      } catch (e) { extra = `데스크톱이 다시 재지 못함: ${e instanceof Error ? e.message : String(e)}` }
    }
    const verdict = checkIntake(record, openPath, originalShaNow, openSha, { unsaved })
    return { record, verdict: extra ? { ...verdict, notes: [...verdict.notes, extra] } : verdict }
  }
  const ask = async () => {
    setBusy(true); setNote('')
    try {
      const r = source === 'td' ? await c!.tdAnalyze!({}) : await c!.blenderAnalyze!({})
      if (r.status !== 'applied' || r.data === undefined) { setNote(`못 읽었어요: ${ASK_STATUS[r.status] ?? r.status}${r.detail ? ` · ${r.detail}` : ''}`); return }
      if (source === 'blender') {
        const p = parseBlendReply(r.data)
        if (!p.ok) { setNote(`못 읽었어요: ${UNKNOWN_CODE[p.unknown] ?? p.unknown}`); return }
        const a = p.analysis, intake = await verify(a.file.path || null, a.file.dirty)
        setRead({ cands: [...blendCandidates(a), ...motionCandidates(structureStores.blender.get()?.structure)] /* TEAR-SEPARATE-01: 움직임 단계(키프레임)도 후보로 — 움직임만 */, boundary: blendBoundary(a), meta: { app: 'blender', appVersion: a.app.version, adapter: a.adapter, file: a.file.path, sha256: intake ? intakeSha(intake.record, intake.verdict) : null }, fid: {}, where: `${a.file.path || '(저장 안 한 파일)'} · 장면 ${a.scene.name} · 프레임 ${a.scene.frame}`, intake })
      } else {
        const p = parseToeReply(r.data)
        if (!p.ok) { setNote(`못 읽었어요: ${UNKNOWN_CODE[p.unknown] ?? p.unknown}`); return }
        // ASSUMPTION A-PK16-TD-DIRTY: TD 답에는 "저장 안 한 변경" 표시가 없음 → 디스크 지문만 봄(화면이 그렇다고 말함)
        const a = p.analysis, cands = toeCandidates(a), open = toeOpenPath(a), intake = await verify(open, false)
        setRead({ cands, boundary: toeBoundary(a), meta: { app: 'touchdesigner', appVersion: null, adapter: a.adapter, file: open ?? a.folder, sha256: intake ? intakeSha(intake.record, intake.verdict) : null }, fid: Object.fromEntries(cands.filter((x) => x.kind === 'filter').map((x) => [x.id, filterFidelity(a, x)])), where: `${a.root}${open ? ` · ${open}` : a.folder ? ` · ${a.folder}` : ''}`, intake })
      }
    } catch (e) { setNote(`못 물었어요: ${e instanceof Error ? e.message : String(e)}`) } finally { setBusy(false) }
  }
  const put = (cand: PrincipleCandidate) => {
    if (!read) return
    const rec = recordOf(cand, read.meta, Date.now(), read.fid[cand.id] ?? null)
    const tx = applyPrinciple(rec, { nodeId: `node-principle-${Date.now().toString(36)}` })
    if ('error' in tx) { setNote(`못 넣었어요: ${tx.error}`); return }
    const res = store.dispatch(tx)
    if (res.ok) onPrinciple?.(rec)
    setNote(res.ok ? `작품에 넣었어요(원본은 그대로 · 실행 취소 한 번이면 빠짐 · ${rec.sourceArtifactHash ? `원본 지문 ${short(rec.sourceArtifactHash)}` : '원본 지문 없음'}): ${shortExpr(rec.mathOrAlgorithm?.source ?? '')} — 도구로 남기려면 "도구 → 방금 한 것 → 도구로 저장"` : `못 넣었어요: ${res.error.message}`)
  }
  const list = (title: string, xs: string[]) => xs.length > 0 && <li><strong>{title}</strong><ul>{xs.map((x) => <li key={x}>{x}</li>)}</ul></li>
  return <section className="live-clip" aria-label="이 파일의 원리" data-testid="principle-taker">
    <strong>이 파일의 원리</strong>
    {canIntake && <div data-testid="source-intake">
      <button disabled={picking} onClick={() => { void pick() }} title="운영체제 열기 창에서 원본 .blend/.toe를 고르면 같은 폴더에 새 이름의 사본을 만들어요. 원본은 읽기만 — 덮지도 바꾸지도 않아요.">{picking ? '사본 만드는 중…' : '원본 고르기 → 옆에 분석 사본 만들기'}</button>
      {latest && <p className="muted" data-testid="source-intake-copy">이 사본을 {appName}에서 직접 여세요(앱은 열지 않아요 — 작업 중인 장면이 닫히지 않게): <code>{latest.copyPath}</code> · 원본 <code>{latest.originalPath}</code> 그대로 · 원본 지문 {short(latest.originalSha256)}</p>}
      {intakeNote && <p role="status" data-testid="source-intake-note">{intakeNote}</p>}
    </div>}
    <button disabled={busy} onClick={() => { void ask() }} title="지금 열려 있는 파일의 실제 생성 구조를 읽기만 해요(그 프로그램에서 아무것도 바꾸지 않음)">{busy ? '읽는 중…' : read ? '다시 읽기' : `${source === 'td' ? 'TD 네트워크' : 'Blender 장면'}에서 원리 읽기(읽기만)`}</button>
    <small className="muted">지금 열어 둔 것을 읽어요 · {canIntake ? '앱이 만든 사본이면 읽은 뒤 지문으로 확인해 원본 지문을 붙여요' : '이 실행본에는 분석 사본 만들기가 없어요 · 원본 지문 없음'}</small>
    {/* PRINCIPLE-NOTE-TOP(실제 TD 11-12): "작품에 넣었어요"·못 읽은 이유가 긴 후보 목록 아래(칸 안 스크롤 밖)에 있어 안 보였다 — 단추 바로 아래로 */}
    {note && <p role="status">{note}</p>}
    {read && <>
      <p className="muted" data-testid="principle-where">읽은 곳: {read.where}</p>
      {read.intake && <p className="muted" data-testid="principle-intake" data-status={read.intake.verdict.status} data-fingerprint={read.intake.verdict.fingerprint ? 'yes' : 'no'}>
        사본 확인: {INTAKE_TEXT[read.intake.verdict.status]} · {read.meta.sha256 ? `원본 지문 ${short(read.meta.sha256)} 붙임` : '원본 지문 없음(붙이지 않음)'} · {read.intake.verdict.notes.slice(1).join(' / ')}</p>}
      {read.cands.length === 0 && <p role="status">옮길 수 있는 원리를 찾지 못했어요 — 아래 경계에 못 읽은 것이 있어요.</p>}
      <ul className="principle-list">{read.cands.map((x) => { const f = read.fid[x.id]; return <li key={x.id} data-kind={x.kind} data-translation={x.translation} data-grade={x.grade}>
        <span>{x.claim}</span> <small className="muted">· {GRADE_TEXT[x.grade]} · {TRANSLATION_TEXT[x.translation]}{f ? ` · 실제 출력과 잰 상대 오차 ${Math.round(f.rel * 1000) / 1000}(${f.n}개)` : ''}</small>
        {x.expr ? <code title={x.expr.length > 140 ? x.expr : undefined}>{shortExpr(x.expr)}</code> : <small className="muted"> 못 옮긴 이유: {x.stops ?? '—'}</small>}
        {x.notes.length > 0 && <small className="muted"> 주의: {x.notes.join(' / ')}</small>}
        {x.alternatives.length > 0 && <small className="muted" data-testid="principle-alternatives"> 같이 보이지만 원인이라 하지 않음: {x.alternatives.join(' / ')}</small>}
        <button disabled={!x.expr} onClick={() => put(x)} aria-label={`${x.claim} — 작품에 넣기`}>작품에 넣기</button>
      </li> })}</ul>
      <details><summary>경계 — 다른 곳에서 돌리려면 필요한 것 · 못 읽은 것</summary><ul>{list('상태', read.boundary.state)}{list('효과', read.boundary.effects)}{list('자원', read.boundary.resources)}{list('못 읽음', read.boundary.unavailable)}</ul></details>
    </>}
  </section>
}

/** 구조 자리: 우리 구조와 외부 프로그램의 실제 구조를 같은 자리에서 바꿔 본다. 받은 구조가 없으면 탭도 없다. */
export function StructureArea({ ours, onTear, project, store, onPrinciple }: { ours: ReactNode; onTear?: (item: ExternalItem) => string | null; onPrinciple?: (rec: KnowledgeRecord) => void; /** PD-08A: 지금 작품(Live 클립 만들기) */ project?: Project; /** PD-08A S1: Live 리듬 노드를 작품에 넣기 */ store?: DocumentStore }) {
  const td = useSyncExternalStore(structureStores.td.subscribe, structureStores.td.get)
  const blender = useSyncExternalStore(structureStores.blender.subscribe, structureStores.blender.get)
  const ableton = useSyncExternalStore(structureStores.ableton.subscribe, structureStores.ableton.get)
  const maxp = useSyncExternalStore(structureStores.max.subscribe, structureStores.max.get)
  const [tab, setTab] = useState<'ours' | 'combined' | StructureSource>('ours')
  // 결과 화면의 "이 화면을 만드는 실제 구조 보기" 요청이 오면 그 탭으로
  const request = useSyncExternalStore(structureTabRequest.subscribe, structureTabRequest.get)
  const [seen, setSeen] = useState(0)
  if (request && request.n !== seen) { setSeen(request.n); setTab(request.source) }
  // R0-PICK-TRACE-01: 요청이 실은 경로는 그 출처의 구조 화면에만 넘긴다. 사람이 탭을 손으로 바꾸면 그 요청은 끝(되살아나지 않음).
  const want = request && request.path !== undefined && request.source === tab ? { n: request.n, path: request.path } : null
  const choose = (t: typeof tab) => { if (request) structureTabRequest.settle(request.n); setTab(t) }
  if (!td && !blender && !ableton && !maxp) return <>{ours}</>
  return <div className="structure-area">
    <nav className="structure-tabs" aria-label="구조 고르기">
      <button aria-pressed={tab === 'ours'} onClick={() => choose('ours')}>우리 구조</button>
      {td && <button aria-pressed={tab === 'td'} onClick={() => choose('td')}>TouchDesigner 실제 구조</button>}
      {blender && <button aria-pressed={tab === 'blender'} onClick={() => choose('blender')}>Blender 실제 구조</button>}
      {ableton && <button aria-pressed={tab === 'ableton'} onClick={() => choose('ableton')}>Ableton 실제 구조</button>}
      {maxp && <button aria-pressed={tab === 'max'} onClick={() => choose('max')}>Max 실제 구조</button>}
      {td && blender && <button aria-pressed={tab === 'combined'} onClick={() => choose('combined')}>결합 · TD ⇄ Blender</button>}
    </nav>
    <div className="structure-area-body" hidden={tab !== 'ours'}>{ours}</div>
    {tab === 'combined' && td && blender && <div className="structure-area-body"><CombinedView /></div>}
    {(tab === 'td' || tab === 'blender') && <div className="structure-area-body">{store && <PrincipleTaker key={`principle-${tab}`} source={tab} store={store} onPrinciple={onPrinciple} />}<TdStructureView key={tab} source={tab} onTear={onTear} want={want} /></div>}
    {(tab === 'ableton' || tab === 'max') && <div className="structure-area-body"><BridgeLive k={tab} />{tab === 'ableton' && project && ableton && <LiveClipMaker project={project} ops={ableton.structure.ops} />}{tab === 'ableton' && project && ableton && store && <LiveGrooveTaker project={project} ops={ableton.structure.ops} store={store} />}{tab === 'ableton' && project && ableton && store && <LiveInputTaker project={project} ops={ableton.structure.ops} store={store} />}{tab === 'max' && maxp && store && project && <MaxRuleTaker ops={maxp.structure.ops} store={store} project={project} />}<TdStructureView key={tab} source={tab} want={want} /></div>}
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
