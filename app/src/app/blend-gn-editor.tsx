/**
 * BLEND-EMBED-01(#112) 구조 보기의 '내장 Blender · Geometry Nodes' 탭: 고른 물체의 실제 GN 그룹 안.
 * 사용자 원문(2026-11-17 08:52): "실제 Geometry Nodes 그룹 내부를 열고, 노드 값과 소켓 연결을 직접 바꿔서 결과가 달라지는 걸 확인".
 * - 그래프: 사이드카가 읽은 노드 위치(location) 그대로 · 소켓 끌어 잇기(출력 → 입력) · 키보드 대안(고르기 두 개 + 잇기)
 * - 값: 이어지지 않은 편집 가능 숫자 입력은 바로 고침 → 명령 blend.edit(되돌리는 짝 = 지금 장면 값) → Undo 한 번
 * - 노출 입력: 작품 파라미터(param.set) — 매체 잇기·자동화가 같은 값을 쓴다
 * - 계산 중에는 편집을 막는다: 되돌리는 짝을 오래된 장면 값으로 만들지 않기 위해(정확한 Undo가 먼저)
 */
import { useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { PrincipleMapPanel } from './principle-map-panel.tsx'
import { mapOfGn } from '../loop/principle-map.ts'
import { GnIsolatePicker } from './principle-isolate-picker.tsx'
import type { GnGroup, GnRef, GnSocketRef, SidecarEdit } from '../loop/blend-sidecar.ts'
import { sockKey as skey, sockLabel } from '../loop/blend-graph.ts'
import { NODE_KINDS, type StructEdit } from '../model/blend-struct.ts'
import { GnGraph, type GnActions } from './blend-node-graph.tsx'
import { isBlendNode, MEASURE_LABEL } from '../model/blend.ts'
import type { DocumentStore } from '../model/history.ts'
import type { NodeId, Project } from '../model/types.ts'
import { blendBridge, blendSync, dispatchBlendEdit, dispatchStructEdit, importBlendScene } from './blend-client.ts'
import { appNotice } from './app-notice.ts'
import { gnRule } from '../loop/gn-rule.ts'
import { exprVoiceNode } from '../loop/expr-voice.ts'
import { exprPictureNode } from '../loop/expr-picture.ts'
import { blendTab, shownBlendNode } from './blend-tab.ts'
import { paramSetOps } from './world-lane-touch.ts'

const sref = (node: string, s: { name: string; index: number; dir: 'in' | 'out' }): GnSocketRef => ({ node, socket: s.name, dir: s.dir, index: s.index })
const freeName = (base: string, taken: (n: string) => boolean) => { if (!taken(base)) return base; for (let i = 1; i < 999; i++) { const n = `${base}.${String(i).padStart(3, '0')}`; if (!taken(n)) return n } return `${base}.${Date.now()}` }

export function BlendGnEditor({ project, store }: { project: Project; store: DocumentStore }) {
  const target = useSyncExternalStore(blendTab.subscribe, blendTab.get)
  useSyncExternalStore(blendSync.subscribe, blendSync.version)
  const [note, setNote] = useState('')
  const [from, setFrom] = useState(''), [to, setTo] = useState('')
  const [rendering, setRendering] = useState(false)
  const [rulesOpen, setRulesOpen] = useState(false)
  const [pending, setPending] = useState(false), [done, setDone] = useState(''), [nodeType, setNodeType] = useState(NODE_KINDS[0]!.type)
  const actRef = useRef<GnActions | null>(null)
  // 노드 안 단추가 늘 지금 장면으로 움직이게: 그래프에는 바뀌지 않는 손잡이 하나만 넘김(매 그림마다 노드를 다시 만들지 않음)
  const act = useMemo<GnActions>(() => ({ setInput: (...a) => actRef.current?.setInput(...a), mute: (...a) => actRef.current?.mute(...a), setting: (...a) => actRef.current?.setting(...a), remove: (...a) => actRef.current?.remove(...a), link: (...a) => actRef.current?.link(...a), unlink: (...a) => actRef.current?.unlink(...a), open: (g) => actRef.current?.open?.(g) }), [])
  const nodeId: NodeId | undefined = shownBlendNode(project) // PK-02: 그림과 같은 장면(고른 물체는 그 장면일 때만)
  const node = nodeId ? project.composition.nodes[nodeId] : undefined
  if (!nodeId || !isBlendNode(node)) return <p className="muted">작품에 내장 Blender 장면이 없어요 — 외부 연결의 'Blender 장면 가져오기(.blend)'로 넣어요.</p>
  const live = blendSync.live(nodeId), scene = live?.scene
  const objects = scene?.objects.filter((o) => o.modifiers.some((m) => m.group)) ?? []
  const objName = target?.nodeId === nodeId && objects.some((o) => o.name === target.object) ? target.object : objects[0]?.name
  // GN-NODES-01: 장면 그래프에서 고른 GN 수정자(없으면 첫 GN 수정자) · 그룹 노드 안으로 들어간 길(path)
  // VIEW3D-05(FINAL 3절): 안쪽 그룹도 고침 — ref.group = 그 그룹(사이드카 _resolve는 그 수정자에서 닿는 그룹이면 받음). Blender처럼 그 그룹을 쓰는 곳이 모두 바뀜(쓰는 곳 수를 보임)
  const obj = objects.find((o) => o.name === objName), mod = (target?.nodeId === nodeId && target.object === objName ? obj?.modifiers.find((m) => m.group && m.name === target.modifier) : undefined) ?? obj?.modifiers.find((m) => m.group)
  const top: GnGroup | undefined = mod ? scene?.groups.find((g) => g.name === mod.group) : undefined
  const path = (target?.nodeId === nodeId && target.object === objName ? target.path ?? [] : []).filter((g) => scene?.groups.some((q) => q.name === g))
  const inner = path.length ? scene?.groups.find((g) => g.name === path[path.length - 1]) : undefined
  const group: GnGroup | undefined = inner ?? top, nested = !!inner && inner !== top
  const ref: GnRef | null = obj && mod?.group && group ? { object: obj.name, modifier: mod.name, group: group.name } : null
  const users = nested && scene ? scene.groups.reduce((k, g) => k + g.nodes.filter((n) => n.group === group!.name).length, 0) + scene.objects.reduce((k, o) => k + o.modifiers.filter((m) => m.group === group!.name).length, 0) : 0
  const busy = live?.state !== 'ready' || pending
  const send = (edit: SidecarEdit, inverse: SidecarEdit, label: string) => { const r = dispatchBlendEdit(store, nodeId, edit, inverse, label); setNote(r.ok ? '' : r.error.message); setDone('') }
  const run = (edit: StructEdit, label: string) => { setPending(true); setNote(''); setDone('')
    void dispatchStructEdit(store, nodeId, edit, label).then((r) => { setPending(false); setDone(r.ok ? `${label} — 실행 취소 한 번으로 되돌려요` : `못 했어요 · ${r.why}`) }) }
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
    {live?.sceneBehind ? <span data-blend-scene-behind="1">{' · '}잇기가 도는 중 — 노드 값은 잇기가 멈추면 다시 읽어요(모양·재기는 지금 평가)</span> : null}
    {target && <button style={{ marginLeft: 8 }} onClick={() => blendTab.close()} title="이 탭의 고름만 닫아요 — 장면·연결은 그대로">고름 닫기</button>}
  </header>
  const gaps = scene && (scene.missing.length || scene.unsupported.length) ? <details open><summary>확인하지 못한 것 {scene.missing.length + scene.unsupported.length}</summary>
    <ul>{scene.missing.map((m) => <li key={'m' + m}>없음: {m}</li>)}{scene.unsupported.map((m) => <li key={'u' + m}>지원 안 함(읽기만): {m}</li>)}</ul></details> : null
  if (!scene || !group || !ref) return <section className="blend-gn" aria-label="내장 Blender Geometry Nodes 편집">{head}{gaps}<p className="muted">{scene ? '이 장면에는 Geometry Nodes 수정자가 달린 물체가 없어요.' : '장면을 읽는 중…'}</p></section>

  const outs = group.nodes.flatMap((n) => n.outputs.map((s) => sref(n.name, s))), ins = group.nodes.flatMap((n) => n.inputs.map((s) => sref(n.name, s)))
  const label = sockLabel
  actRef.current = {
    setInput: (n, sk, value) => { if (ref) send({ op: 'set-input', ref, node: n.name, socket: sk.index, value }, { op: 'set-input', ref, node: n.name, socket: sk.index, value: sk.value as number | number[] | boolean }, `GN 값: ${n.name}.${sk.name} = ${Array.isArray(value) ? value.join(', ') : value}`) },
    mute: (n, mute) => { if (ref) run({ op: 'node-mute', ref, node: n.name, mute }, `노드 ${n.name} ${mute ? '끔' : '켬'}`) },
    setting: (n, prop, value) => { if (ref) run({ op: 'node-setting', ref, node: n.name, prop, value }, `${n.name} ${prop} = ${value}`) },
    remove: (n) => { if (ref) run({ op: 'node-remove', ref, node: n.name }, `노드 빼기: ${n.name}`) },
    link,
    unlink: (l) => { if (ref) send({ op: 'unlink', ref, from: l.from, to: l.to }, { op: 'link', ref, from: l.from, to: l.to }, `GN 끊기: ${label(l.from)} → ${label(l.to)}`) },
    open: (g) => { if (!(target?.nodeId === nodeId && target.object === ref.object)) blendTab.open(nodeId, ref.object, ref.modifier); blendTab.enter(g) }, // 고른 물체 없이 탭을 열었을 때도 들어감
  }
  const known = scene.groups.map((g) => g.name)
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
        <input type="range" min={p.min} max={p.max} step={sliderStep(p.min, p.max)} value={p.base} disabled={busy} aria-label={`노출 입력 ${x.input}`} onChange={(e) => { const r = store.dispatch({ id: `blend-iface-${Date.now().toString(36)}`, label: `GN 노출 입력: ${x.input}`, origin: 'user', ops: paramSetOps(store, nodeId, x.param, Number(e.target.value)) }) /* WORLD-LANE-TOUCH: 타임라인이 잡은 값이면 그 자리에 점 */; if (!r.ok) setNote(r.error.message) }} />
        <output>{p.base.toFixed(3)}</output></label> })}</fieldset>}
    <nav className="gn-crumbs" aria-label="지금 보는 곳(장면 › 물체 › 수정자 › 그룹)">
      <button onClick={() => document.querySelector('[data-testid="blend-scene-graph"]')?.scrollIntoView({ block: 'center' })} title="아래 장면 그래프(물체 → 수정자 → 결과)로">장면</button>›<span>{ref.object}</span>›<span>{ref.modifier}</span>›
      <button aria-current={path.length ? undefined : 'location'} disabled={!path.length} onClick={() => blendTab.leave(0)}>{mod!.group}</button>
      {path.map((g, i) => <span key={`${g}/${i}`}>›<button aria-current={i === path.length - 1 ? 'location' : undefined} disabled={i === path.length - 1} onClick={() => blendTab.leave(i + 1)}>{g}</button></span>)}
      {nested && <small className="muted" title="Blender와 같음 — 그룹은 한 곳에 있고 그 그룹 노드들이 같은 것을 씀">안쪽 그룹 · 이 그룹을 쓰는 곳 {users}곳이 함께 바뀌어요</small>}
    </nav>
    {<div className="gn-toolbar" role="group" aria-label="노드 더하기"><select aria-label="더할 노드" value={nodeType} onChange={(e) => setNodeType(e.target.value)}>{NODE_KINDS.map((k) => <option key={k.type} value={k.type}>{k.label}</option>)}</select>
      <button disabled={busy} onClick={() => { const lab = NODE_KINDS.find((k) => k.type === nodeType)!.label.replace(/\(.*\)/, '').trim(), name = freeName(lab, (q) => group.nodes.some((x) => x.name === q))
        const xs = group.nodes.map((n) => n.location[0]), ys = group.nodes.map((n) => n.location[1])
        run({ op: 'node-add', ref, type: nodeType, name, location: [xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : 0, ys.length ? Math.min(...ys) - 220 : 0] }, `노드 더하기: ${name}`) }}>노드 더하기</button>
      <small className="muted">더한 노드는 그래프 아래쪽에 생겨요 — 소켓을 끌어 이어요 · 실제 Blender 구조(사이드카가 읽음)</small></div>}
    <GnGraph group={group} ro={false} busy={busy} act={act} known={known} />
    {done && <p role="status" aria-label="구조 고치기 결과">{done}</p>}
    {<fieldset><legend>키보드로 잇기(끌기의 대안)</legend>
      <div role="group" aria-label="키보드로 잇기" style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
        <select aria-label="이을 출력" value={from} onChange={(e) => setFrom(e.target.value)}><option value="">출력 고르기</option>{outs.map((r) => <option key={skey(r)} value={skey(r)}>{label(r)}</option>)}</select>
        <select aria-label="이을 입력" value={to} onChange={(e) => setTo(e.target.value)}><option value="">입력 고르기</option>{ins.map((r) => <option key={skey(r)} value={skey(r)}>{label(r)}</option>)}</select>
        <button disabled={busy || !from || !to} onClick={() => { const a = outs.find((r) => skey(r) === from), b = ins.find((r) => skey(r) === to); if (a && b) link(a, b) }}>잇기</button>
      </div>
    </fieldset>}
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

/** 노출 입력 슬라이더 눈금: 범위/200 근처의 10의 거듭제곱(0.01·0.1…) — 범위/200 그대로면 눈금이 값과 어긋나 슬라이더가 6을 6.045로 잡았음(접근성 값 ≠ 표시, DEMO-01) */
const sliderStep = (min: number, max: number) => { const r = (max - min) / 200; return r > 0 && Number.isFinite(r) ? 10 ** Math.floor(Math.log10(r)) : 0.01 }
