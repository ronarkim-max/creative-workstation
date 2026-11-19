/**
 * BLEND-EMBED-01(#112) 구조 보기의 '내장 Blender · Geometry Nodes' 탭: 고른 물체의 실제 GN 그룹 안.
 * 사용자 원문(2026-11-17 08:52): "실제 Geometry Nodes 그룹 내부를 열고, 노드 값과 소켓 연결을 직접 바꿔서 결과가 달라지는 걸 확인".
 * - 그래프: 사이드카가 읽은 노드 위치(location) 그대로 · 소켓 끌어 잇기(출력 → 입력) · 키보드 대안(고르기 두 개 + 잇기)
 * - 값: 이어지지 않은 편집 가능 숫자 입력은 바로 고침 → 명령 blend.edit(되돌리는 짝 = 지금 장면 값) → Undo 한 번
 * - 노출 입력: 작품 파라미터(param.set) — 매체 잇기·자동화가 같은 값을 쓴다
 * - 계산 중에는 편집을 막는다: 되돌리는 짝을 오래된 장면 값으로 만들지 않기 위해(정확한 Undo가 먼저)
 */
import { useRef, useState, useSyncExternalStore } from 'react'
import { PrincipleMapPanel } from './principle-map-panel.tsx'
import { mapOfGn } from '../loop/principle-map.ts'
import { GnIsolatePicker } from './principle-isolate-picker.tsx'
import type { GnGroup, GnRef, GnSocketRef, SidecarEdit } from '../loop/blend-sidecar.ts'
import { isBlendNode, MEASURE_LABEL } from '../model/blend.ts'
import type { DocumentStore } from '../model/history.ts'
import type { NodeId, Project } from '../model/types.ts'
import { blendBridge, blendSync, dispatchBlendEdit, importBlendScene } from './blend-client.ts'
import { appNotice } from './app-notice.ts'
import { gnRule } from '../loop/gn-rule.ts'
import { exprVoiceNode } from '../loop/expr-voice.ts'
import { exprPictureNode } from '../loop/expr-picture.ts'
import { blendTab } from './blend-tab.ts'

const sref = (node: string, s: { name: string; index: number; dir: 'in' | 'out' }): GnSocketRef => ({ node, socket: s.name, dir: s.dir, index: s.index })
const skey = (r: GnSocketRef) => `${r.node}\u0000${r.dir}\u0000${r.index}`
const NW = 170, ROW = 18, HEAD = 22

export function BlendGnEditor({ project, store }: { project: Project; store: DocumentStore }) {
  const target = useSyncExternalStore(blendTab.subscribe, blendTab.get)
  useSyncExternalStore(blendSync.subscribe, blendSync.version)
  const [note, setNote] = useState('')
  const [from, setFrom] = useState(''), [to, setTo] = useState('')
  const [rendering, setRendering] = useState(false)
  const [rulesOpen, setRulesOpen] = useState(false)
  const drag = useRef<GnSocketRef | null>(null)
  const ids = project.composition.nodeOrder.filter((id) => isBlendNode(project.composition.nodes[id]))
  const nodeId: NodeId | undefined = target && ids.includes(target.nodeId) ? target.nodeId : ids[ids.length - 1]
  const node = nodeId ? project.composition.nodes[nodeId] : undefined
  if (!nodeId || !isBlendNode(node)) return <p className="muted">작품에 내장 Blender 장면이 없어요 — 외부 연결의 'Blender 장면 가져오기(.blend)'로 넣어요.</p>
  const live = blendSync.live(nodeId), scene = live?.scene
  const objects = scene?.objects.filter((o) => o.modifiers.some((m) => m.group)) ?? []
  const objName = target?.nodeId === nodeId && objects.some((o) => o.name === target.object) ? target.object : objects[0]?.name
  const obj = objects.find((o) => o.name === objName), mod = obj?.modifiers.find((m) => m.group)
  const group: GnGroup | undefined = mod ? scene?.groups.find((g) => g.name === mod.group) : undefined
  const ref: GnRef | null = obj && mod?.group ? { object: obj.name, modifier: mod.name, group: mod.group } : null
  const busy = live?.state !== 'ready'
  const send = (edit: SidecarEdit, inverse: SidecarEdit, label: string) => { const r = dispatchBlendEdit(store, nodeId, edit, inverse, label); setNote(r.ok ? '' : r.error.message) }
  const link = (a: GnSocketRef, b: GnSocketRef) => {
    if (!ref || !group) return
    const [o, i] = a.dir === 'out' ? [a, b] : [b, a]
    if (o.dir !== 'out' || i.dir !== 'in') { setNote('출력 소켓에서 입력 소켓으로 이어요'); return }
    if (group.links.some((l) => skey(l.to) === skey(i))) { setNote('그 입력은 이미 이어져 있어요 — 먼저 끊어요(되돌리기를 정확히 한 번으로)'); return }
    send({ op: 'link', ref, from: o, to: i }, { op: 'unlink', ref, from: o, to: i }, `GN 잇기: ${o.node}.${o.socket} → ${i.node}.${i.socket}`)
  }
  const head = <header className="blend-gn-head" role="status" data-blend-state={live?.state ?? 'idle'}>
    <strong>내장 Blender · {node.blend.asset.source.name}</strong>
    {' · '}{live?.shaMatches === true ? '원본 지문 같음' : live?.shaMatches === false ? <b style={{ color: '#f99' }}>원본 지문 다름 — 원본이 바뀌었거나 다른 파일</b> : '지문 확인 중'}
    {' · '}Blender {scene?.file.blenderVersion ?? node.blend.asset.blenderVersion}
    {' · '}{live?.state === 'ready' ? `실제 평가 ${live.evalMs ?? '?'}ms` : live?.state === 'error' ? `오류: ${live.error}` : '계산 중…'}
    {' · '}편집 기록 {node.blend.edits.length}{live?.stale ? ` · 버린 늦은 답 ${live.stale}` : ''}
    {target && <button style={{ marginLeft: 8 }} onClick={() => blendTab.close()} title="이 탭의 고름만 닫아요 — 장면·연결은 그대로">고름 닫기</button>}
  </header>
  const gaps = scene && (scene.missing.length || scene.unsupported.length) ? <details open><summary>확인하지 못한 것 {scene.missing.length + scene.unsupported.length}</summary>
    <ul>{scene.missing.map((m) => <li key={'m' + m}>없음: {m}</li>)}{scene.unsupported.map((m) => <li key={'u' + m}>지원 안 함(읽기만): {m}</li>)}</ul></details> : null
  if (!scene || !group || !ref) return <section className="blend-gn" aria-label="내장 Blender Geometry Nodes 편집">{head}{gaps}<p className="muted">{scene ? '이 장면에는 Geometry Nodes 수정자가 달린 물체가 없어요.' : '장면을 읽는 중…'}</p></section>

  // 그래프 배치: Blender 위치(y 위) → 화면(y 아래)
  const xs = group.nodes.map((n) => n.location[0]), ys = group.nodes.map((n) => -n.location[1])
  const x0 = Math.min(...xs) - 20, y0 = Math.min(...ys) - 20
  const pos = new Map(group.nodes.map((n) => [n.name, { x: n.location[0] - x0, y: -n.location[1] - y0 }]))
  const sockXY = (r: GnSocketRef) => { const p = pos.get(r.node)!, n = group.nodes.find((q) => q.name === r.node)!, list = r.dir === 'out' ? n.outputs : n.inputs, k = list.findIndex((s) => s.index === r.index)
    return { x: p.x + (r.dir === 'out' ? NW : 0), y: p.y + HEAD + (r.dir === 'out' ? 0 : n.outputs.length * ROW) + k * ROW + ROW / 2 } }
  const W = Math.max(...group.nodes.map((n) => pos.get(n.name)!.x)) + NW + 40
  const H = Math.max(...group.nodes.map((n) => pos.get(n.name)!.y + HEAD + (n.inputs.length + n.outputs.length) * ROW)) + 40
  const outs = group.nodes.flatMap((n) => n.outputs.map((s) => sref(n.name, s))), ins = group.nodes.flatMap((n) => n.inputs.map((s) => sref(n.name, s)))
  const label = (r: GnSocketRef) => `${r.node} · ${r.socket}`
  const exposed = node.blend.exposed.filter((x) => x.ref.object === ref.object)
  const measures = live?.measures.filter((m) => m.object === ref.object) ?? []

  return <section className="blend-gn" aria-label="내장 Blender Geometry Nodes 편집" data-blend-group={group.name} data-blend-object={ref.object}>
    {head}{gaps}
    <PrincipleMapPanel map={mapOfGn(group, scene)} />
    <GnIsolatePicker group={group} />
    <nav role="group" aria-label="물체" style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>{objects.map((o) => <button key={o.name} aria-pressed={o.name === ref.object} onClick={() => blendTab.open(nodeId, o.name)}>{o.name}</button>)}</nav>
    <p>물체 <b>{ref.object}</b> · 수정자 {ref.modifier} · 그룹 <b>{group.name}</b> (노드 {group.nodes.length} · 연결 {group.links.length})</p>
    <details open={rulesOpen} onToggle={e => setRulesOpen(e.currentTarget.open)}><summary>계산 원리를 소리·그림으로 가져오기</summary>
      {rulesOpen && group.nodes.filter(n => n.type === 'ShaderNodeMath').map(n => {
        const rule = gnRule(group, n)
        if (!rule) return <p key={n.name}>{n.name} · 한 개의 숫자 입력으로 옮길 수 없는 계산</p>
        const add = (make: typeof exprPictureNode) => {
          const added = make(crypto.randomUUID(), rule.source)
          added.label = `${group.name} · ${n.name} (${added.label})`
          const count = project.composition.nodeOrder.length
          const res = store.dispatch({ id: crypto.randomUUID(), label: 'Blender 계산 원리 가져오기', origin: 'user',
            ops: [{ type: 'node.add', args: { node: added, position: { x: 80 + count % 6 * 32, y: 120 + count % 9 * 32 } } }] })
          setNote(res.ok ? '구조에 더했어요. x에 입력을 잇고 출력을 결과에 이어요.' : res.error.message)
        }
        return <div key={n.name}><b>{rule.steps.join(' · ')}</b> · x = {rule.input}
          <pre>{rule.source}</pre><button disabled={busy} onClick={() => add(exprVoiceNode)}>식 소리로 가져오기</button>
          <button disabled={busy} onClick={() => add(exprPictureNode)}>식 그림으로 가져오기</button></div>
      })}
    </details>
    {exposed.length > 0 && <fieldset><legend>노출 입력(작품 파라미터 — 음악·자동화와 같은 값)</legend>{exposed.map((x) => { const p = node.params.find((q) => q.id === x.param); if (!p) return null
      return <label key={x.param} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>{x.input}
        <input type="range" min={p.min} max={p.max} step={(p.max - p.min) / 200 || 0.01} value={p.base} disabled={busy} aria-label={`노출 입력 ${x.input}`} onChange={(e) => { const r = store.dispatch({ id: `blend-iface-${Date.now().toString(36)}`, label: `GN 노출 입력: ${x.input}`, origin: 'user', ops: [{ type: 'param.set', args: { nodeId, paramId: x.param, base: Number(e.target.value) } }] }); if (!r.ok) setNote(r.error.message) }} />
        <output>{p.base.toFixed(3)}</output></label> })}</fieldset>}
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ maxHeight: 420, background: '#15171c', borderRadius: 6 }} role="img" aria-label={`${group.name} 노드 그래프 — 출력 소켓에서 입력 소켓으로 끌어 잇기`}
      onPointerUp={() => { drag.current = null }}>
      {group.links.map((l) => { const a = sockXY(l.from), b = sockXY(l.to); return <path key={skey(l.from) + skey(l.to)} d={`M${a.x},${a.y} C${a.x + 60},${a.y} ${b.x - 60},${b.y} ${b.x},${b.y}`} stroke="#8ab" fill="none" strokeWidth={2} /> })}
      {group.nodes.map((n) => { const p = pos.get(n.name)!, h = HEAD + (n.inputs.length + n.outputs.length) * ROW
        return <g key={n.name} transform={`translate(${p.x},${p.y})`} data-gn-node={n.name}>
          <rect width={NW} height={h} rx={5} fill="#262a33" stroke="#556" />
          <text x={6} y={15} fill="#eef" fontSize={12} fontWeight={600}>{n.label || n.name}</text>
          {[...n.outputs, ...n.inputs].map((s) => ({ s, r: sref(n.name, s) })).map(({ s, r }) => { const q = sockXY(r)
            const v = typeof s.value === 'number' ? ` ${s.value.toFixed(3)}` : ''
            return <g key={skey(r)}>
              <text x={r.dir === 'out' ? NW - 10 : 10} y={q.y - p.y + 4} textAnchor={r.dir === 'out' ? 'end' : 'start'} fill="#bbc" fontSize={11}>{s.name}{r.dir === 'in' && !s.linked ? v : ''}</text>
              <circle cx={r.dir === 'out' ? NW : 0} cy={q.y - p.y} r={5} fill={r.dir === 'out' ? '#7c9' : '#c97'} data-gn-socket={`${n.name}:${r.dir}:${s.index}`} style={{ cursor: 'crosshair' }}
                onPointerDown={(e) => { if (busy) return; e.stopPropagation(); (e.currentTarget as Element).releasePointerCapture?.(e.pointerId); drag.current = r }}
                onPointerUp={(e) => { e.stopPropagation(); const a = drag.current; drag.current = null; if (a && skey(a) !== skey(r)) link(a, r) }}><title>{label(r)}</title></circle>
            </g> })}
        </g> })}
    </svg>
    <fieldset><legend>노드 값(이어지지 않은 입력 — 고치면 실행 취소 한 번)</legend>
      {group.nodes.map((n) => { const edit = n.inputs.filter((s) => s.editable && !s.linked && typeof s.value === 'number'); if (!edit.length) return null
        return <div key={n.name} data-gn-values={n.name}><b>{n.label || n.name}</b>{edit.map((s) => <label key={s.index} style={{ marginLeft: 8 }}>{s.name}
          <input type="number" step="any" defaultValue={s.value as number} key={`${s.value}`} disabled={busy} aria-label={`${n.name} ${s.name}`}
            onKeyDown={(e) => { if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur() }}
            onBlur={(e) => { const v = Number(e.currentTarget.value), old = s.value as number; if (!Number.isFinite(v) || v === old) return
              send({ op: 'set-input', ref, node: n.name, socket: s.index, value: v }, { op: 'set-input', ref, node: n.name, socket: s.index, value: old }, `GN 값: ${n.name}.${s.name} = ${v}`) }} /></label>)}</div> })}
    </fieldset>
    <fieldset><legend>소켓 연결</legend>
      <ul>{group.links.map((l) => <li key={skey(l.from) + skey(l.to)}>{label(l.from)} → {label(l.to)} <button disabled={busy} aria-label={`끊기 ${label(l.from)} → ${label(l.to)}`} onClick={() => send({ op: 'unlink', ref, from: l.from, to: l.to }, { op: 'link', ref, from: l.from, to: l.to }, `GN 끊기: ${label(l.from)} → ${label(l.to)}`)}>끊기</button></li>)}</ul>
      <div role="group" aria-label="키보드로 잇기" style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
        <select aria-label="이을 출력" value={from} onChange={(e) => setFrom(e.target.value)}><option value="">출력 고르기</option>{outs.map((r) => <option key={skey(r)} value={skey(r)}>{label(r)}</option>)}</select>
        <select aria-label="이을 입력" value={to} onChange={(e) => setTo(e.target.value)}><option value="">입력 고르기</option>{ins.map((r) => <option key={skey(r)} value={skey(r)}>{label(r)}</option>)}</select>
        <button disabled={busy || !from || !to} onClick={() => { const a = outs.find((r) => skey(r) === from), b = ins.find((r) => skey(r) === to); if (a && b) link(a, b) }}>잇기</button>
      </div>
    </fieldset>
    {measures.length > 0 && <p role="status" aria-label="3D에서 실제로 계산한 값">{measures.map((m) => `${MEASURE_LABEL[m.name]} ${m.value.toFixed(3)}`).join(' · ')}</p>}
    <div className="control-row"><button disabled={!live?.scene || live.state === 'opening' || live.state === 'error' || rendering} onClick={() => { setRendering(true); void blendSync.render(nodeId).then((u) => { setRendering(false); if (!u) setNote('렌더를 못 받았어요') }) }} title="지금 작품 상태 그대로 내장 Blender로 최종 렌더 한 장">{rendering ? '렌더 중…' : '최종 렌더'}</button>
      {live?.render && <span>렌더 {live.render.ms}ms</span>}</div>
    {live?.render && <img src={live.render.url} alt="내장 Blender 최종 렌더" data-testid="blend-render" style={{ maxWidth: '100%' }} />}
    {note && <p role="alert">{note}</p>}
  </section>
}

/** 외부 연결 패널의 가져오기 줄: 사람이 고른 .blend → 앱 관리 사본(원본은 읽기만) → '내장 Blender 장면' 노드 하나(실행 취소 한 번) */
export function BlendImportRow({ store }: { store: DocumentStore }) {
  const [msg, setMsg] = useState(''), [busy, setBusy] = useState(false)
  const has = !!blendBridge()?.blendImport
  return <div className="control-row td-link">
    <span>Blender 장면(.blend) — Blender 창 없이</span>
    <button disabled={!has || busy} title={has ? '고른 .blend를 앱 관리 폴더에 사본으로 두고(원본은 읽기만) 내장 Blender로 읽어 작품에 넣어요' : '이 실행본에는 내장 Blender가 없어요(데스크톱 앱에서만)'}
      onClick={() => { setBusy(true); setMsg('가져오는 중…'); void importBlendScene(store).then((r) => {
        setBusy(false)
        if (r.ok === 'cancel') { setMsg(''); return }
        if (!r.ok) { setMsg(`못 가져왔어요 · ${r.why}`); return }
        const gap = r.missing.length + r.unsupported.length
        setMsg(`가져왔어요${gap ? ` · 확인하지 못한 것 ${gap}개(구조 보기에 표시)` : ''} — 결과 화면에서 물체를 눌러 '세부 수정'`)
        appNotice(`Blender 장면을 작품에 넣었어요${gap ? ` · 확인하지 못한 것 ${gap}개` : ''}`)
      }) }}>Blender 장면 가져오기(.blend)</button>
    {msg && <p role="status" className="muted">{msg}</p>}
  </div>
}
