/**
 * D1 화면(명세 D1 2절 "접힌 모듈 → 인라인 펼침 → 같은 그래프 하위 canvas 열기 → Pd 글 직접 수정") — 기존 Pd 구조 칸 안의 한 묶음(새 패널 없음).
 * 정본 = .pd 레코드(model/pd-record.ts). 모든 조작은 같은 변경 연산(pd-record 편집 함수 → pd-defs withSource) → music.set 한 칸(실행 취소 한 칸).
 * 원문 보존 레코드·앱 안 Pd가 아직 못 돌리는 것은 이유와 함께 보인다(지어내지 않음).
 */
import { useState } from 'react'
import type { MusicApi } from './music-shared.ts'
import type { MusicTrack } from '../model/music.ts'
import { parsePd, pdAddSubpatch, pdConnect, pdRuntime, pdSetText, type PdDoc, type PdEditFail, type PdEditResult, type PdNode } from '../model/pd-record.ts'
import { pdRuntimeStale, swapDef, withSource, type PdStore } from '../model/pd-defs.ts'
import { putPd } from './pd-put.ts'

const shown = (t: string) => t.replace(/\\([$;,\\])/g, '$1')
const KIND: Partial<Record<PdNode['kind'], string>> = { subpatch: '하위 패치', graph: '배열 그래프', abstraction: 'abstraction', clone: 'clone', array: '배열', msg: '메시지', text: '주석' }

export function PdTree({ api, track: t }: { api: MusicApi; track: MusicTrack & { pd: PdStore } }) {
  const store = t.pd, text = store.source ?? store.patch
  const doc = parsePd(text, store.use ?? {})
  const [at, setAt] = useState('')
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  const [editing, setEditing] = useState<{ id: string; v: string } | null>(null)
  const [why, setWhy] = useState('')
  const [sub, setSub] = useState('')
  const [wire, setWire] = useState({ a: '', o: '0', b: '', i: '0' })
  const here = doc.canvases.some((c) => c.canvasId === at) ? at : ''
  const run = (e: PdEditResult | PdEditFail, label: string) => {
    if (!e.ok) { setWhy(e.why); return }
    const w = withSource(store, e.text)
    if (!w.ok) { setWhy(w.why); return }
    setWhy(putPd(api, t, w.store, label))
  }
  const rt = store.source !== undefined ? pdRuntime(store.source, store.use ?? {}) : null
  const stale = pdRuntimeStale(store) // D1 검토 E2: 옛 판 실행 글 — 작품은 그대로 열리고 그 판대로 돎, 바꾸기는 사람이 한 칸으로
  const crumbs: string[] = []
  for (let c: string | undefined = here; c !== undefined && c !== ''; c = doc.canvases.find((q) => q.canvasId === c)?.parentId) crumbs.unshift(c)
  const nameOf = (id: string) => { const c = doc.canvases.find((q) => q.canvasId === id); return c?.kind === 'graph' ? '배열 그래프' : `pd ${c?.name || '(이름 없음)'}` }
  return <div role="group" aria-label={`${t.name} Pd 계층`} className="pd-tree">
    <p>
      <button type="button" className="pd-pick" aria-pressed={here === ''} onClick={() => setAt('')}>맨 위</button>
      {crumbs.map((c) => <span key={c}> › <button type="button" className="pd-pick" aria-pressed={c === here} onClick={() => setAt(c)}>{nameOf(c)}</button></span>)}
      {store.source === undefined ? ' · 평평한 글(하위 패치를 만들면 .pd 정본으로 바뀜)' : ' · .pd 정본(원문 바이트 보존)'}
    </p>
    {stale && <p role="status" aria-label="Pd 실행 글 판">앱 안 Pd 실행 글이 옛 판({stale.from})으로 만들어졌어요 — 정본(.pd)은 그대로이고 지금은 그 판대로 돌아요. 새 판({stale.to})은 Pd 파일 읽기와 같은 길([loadbang]·배열 값·하위 패치 이름이 Pd와 같음).
      {' '}<button onClick={() => setWhy(putPd(api, t, stale.next, `Pd 실행 글 판 ${stale.to}로 다시 만듦`))}>새 판으로 다시 만들기(한 칸)</button></p>}
    <Canvas doc={doc} id={here} depth={0} open={open} toggle={(id) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })} enter={setAt}
      editing={editing} setEditing={setEditing} save={(id, v) => { setEditing(null); run(pdSetText(text, id, v), `Pd 상자 ${id} 글`) }}
      swap={(name, v) => { const r = swapDef(store, name, v); if (!r.ok) setWhy(r.why); else setWhy(putPd(api, t, r.store, `Pd 정의 ${name} 판 ${v}로 교체`)) }} defs={store.defs ?? []} />
    {doc.canvases.find((c) => c.canvasId === here)?.preserved.map((p, k) => <p key={k} role="note" aria-label="원문 보존 레코드"><code>{p.text.slice(0, 80)}</code> — {p.why}</p>)}
    <div role="group" aria-label="하위 패치 만들기">
      <input aria-label="하위 패치 이름" placeholder="이름" value={sub} onChange={(e) => setSub(e.target.value)} />
      <button disabled={!sub} onClick={() => { run(pdAddSubpatch(text, here, sub, 20, 20 + doc.nodes.filter((n) => n.canvasId === here).length * 30), `Pd 하위 패치 ${sub} 만듦`); setSub('') }}>하위 패치 만들기(한 칸)</button>
    </div>
    <div role="group" aria-label="이 캔버스 안 선 잇기">
      {(['a', 'o', 'b', 'i'] as const).map((k) => <input key={k} aria-label={{ a: '보내는 상자', o: '출구', b: '받는 상자', i: '입구' }[k]} placeholder={{ a: '보냄 번호', o: '출구', b: '받음 번호', i: '입구' }[k]} size={3} inputMode="numeric" value={wire[k]} onChange={(e) => setWire({ ...wire, [k]: e.target.value })} />)}
      <button disabled={[wire.a, wire.o, wire.b, wire.i].some((x) => !/^\d+$/.test(x))} onClick={() => run(pdConnect(text, here, +wire.a, +wire.o, +wire.b, +wire.i), `Pd 선 ${wire.a}:${wire.o}→${wire.b}:${wire.i}`)}>잇기(한 칸)</button>
    </div>
    {rt && (rt.blocked.length > 0 || rt.notes.length > 0) && <details><summary>앱 안 Pd 실행 글 메모 {rt.blocked.length ? `· 못 돌리는 것 ${rt.blocked.length}` : ''}</summary>
      <ul>{[...rt.blocked.map((b) => `못 돌림 — ${b}`), ...rt.notes].map((x, k) => <li key={k}>{x}</li>)}</ul></details>}
    {why && <span className="music-warn" role="note" aria-label="Pd 계층 알림">{why}</span>}
  </div>
}

function Canvas(p: { doc: PdDoc; id: string; depth: number; open: ReadonlySet<string>; toggle: (id: string) => void; enter: (id: string) => void; editing: { id: string; v: string } | null; setEditing: (e: { id: string; v: string } | null) => void; save: (id: string, v: string) => void; swap: (name: string, v: number) => void; defs: NonNullable<PdStore['defs']> }) {
  const kids = p.doc.nodes.filter((n) => n.canvasId === p.id).sort((a, b) => a.index - b.index)
  const wires = p.doc.edges.filter((e) => e.canvasId === p.id)
  return <ol start={0} aria-label={p.id ? `캔버스 ${p.id} 상자` : 'Pd 맨 위 상자'} style={p.depth ? { marginLeft: 12 } : undefined}>
    {kids.map((n) => {
      const child = n.childCanvasId, isOpen = !!child && p.open.has(child), ed = p.editing?.id === n.nodeId ? p.editing : null
      const defName = n.definitionRef?.split('@')[0], versions = defName ? p.defs.filter((d) => d.name === defName).map((d) => d.version) : []
      return <li key={n.nodeId} data-node={n.nodeId}>
        {ed ? <><input aria-label={`상자 ${n.nodeId} 글`} value={ed.v} onChange={(e) => p.setEditing({ id: n.nodeId, v: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') p.save(n.nodeId, ed.v); if (e.key === 'Escape') p.setEditing(null) }} />
          <button onClick={() => p.save(n.nodeId, ed.v)}>넣기(한 칸)</button></>
          : <button type="button" className="pd-pick" aria-label={`상자 ${n.nodeId} 글 고치기`} disabled={n.kind === 'array'} onClick={() => p.setEditing({ id: n.nodeId, v: n.text })}><code>{n.kind === 'msg' ? `[${shown(n.text)}(` : n.kind === 'text' ? shown(n.text) : `[${shown(n.text)}]`}</code></button>}
        {KIND[n.kind] && <small> {KIND[n.kind]}</small>}
        {child && <> <button type="button" aria-expanded={isOpen} aria-label={`${n.nodeId} 펼치기`} onClick={() => p.toggle(child)}>{isOpen ? '접기' : '펼치기'}</button>
          <button type="button" aria-label={`${n.nodeId} 열기`} onClick={() => p.enter(child)}>열기</button>
          {!isOpen && <small> ({p.doc.nodes.filter((q) => q.canvasId === child).length}상자)</small>}</>}
        {n.definitionRef && <small> 정의 {n.definitionRef}{Array.isArray(n.instanceArgs?.[0]) ? ` · 복제 ${n.instanceArgs!.length}개` : ''}</small>}
        {defName && versions.length > 1 && <select aria-label={`${defName} 판`} value={n.definitionRef!.split('@')[1]} onChange={(e) => p.swap(defName, Number(e.target.value))}>{versions.map((v) => <option key={v} value={v}>판 {v}</option>)}</select>}
        {n.supportStatus.level !== 'supported' && <small role="note"> — {n.supportStatus.why}</small>}
        {wires.filter((w) => w.from === n.nodeId).map((w) => <small key={`${w.to}.${w.outlet}.${w.inlet}`}> → {w.to.split('/').pop()}:{w.inlet}</small>)}
        {isOpen && <Canvas {...p} id={child} depth={p.depth + 1} />}
      </li>
    })}
  </ol>
}
