/**
 * PD-LITE-01 Pd 구조 칸: 그 트랙의 Pd 패치를 **앱 안 Pd에 실제로 돌려 본** 구조(상자·선·못 만든 상자)로 보이고,
 * 패치 글(FUDI)을 사람이 직접 고친다(작품 검사 pdProblems → 실행 취소 한 칸). AI·Pd MCP가 지은 것과 사람이 고친 것이 같은 글이다.
 * 값 보내기([r 이름]에 수 하나)는 연주 값 — 작품 글에 남지 않음.
 * PD-INTEG 선택 맞춤: 구조에서 상자·선을 고르면 패치 글에서 그 문장이 골라지고, 글에 커서를 두면 구조에서 그 상자·선이 골라진다(pd-select.ts).
 */
import { pdDynamicBoxes } from '../model/pd-dynamic.ts'
import { useEffect, useRef, useState } from 'react'
import type { MusicTrack } from '../model/music.ts'
import { pdProblems, type PdGraph } from '../model/music-pd.ts'
import { pdHealthText, routedVoices, type PdHealthReport } from './pd-health-text.ts'
import { musicTransport, type MusicApi } from './music-shared.ts'
import { probeGraph } from './pd-bridge.ts'
import { pickAt, samePick, spanOfConnection, spanOfObject, type PdPick } from './pd-select.ts'
import { RoutePanel } from './route-ui.tsx'
import { pdOut, pdSendNames } from '../loop/pd-out.ts'
import { pdSourcePath } from '../model/links.ts'
import { PdPortBox } from './pd-port-box.tsx'
import { PdTree } from './pd-tree.tsx'
import { putPd } from './pd-put.ts'
import { withSource, type PdStore } from '../model/pd-defs.ts'
import { PdIoBox } from './pd-io-box.tsx'
import { PdIslandBox } from './pd-island-box.tsx'

const shown = (t: string) => t.replace(/\\([$;,\\])/g, '$1') // Pd 화면처럼(\$1 → $1)
const receivesOf = (g: PdGraph | null) => [...new Set((g?.objects ?? []).map((o) => /^(?:r|receive)\s+([A-Za-z_][\w-]*)$/.exec(o.text)?.[1]).filter((x): x is string => !!x))]

export function PdPanel({ api, track: t }: { api: MusicApi; track: MusicTrack & { pd: PdStore } }) {
  const patch = t.pd.patch
  const src = t.pd.source // D1: .pd 정본이 있으면 글 칸은 정본을 고침(patch는 그 실행 글)
  const text = src ?? patch
  const [graph, setGraph] = useState<PdGraph | null>(null)
  const [why, setWhy] = useState('')
  const [edit, setEdit] = useState<{ base: string; text: string } | null>(null)
  const draft = edit && edit.base === text ? edit.text : text // 패치가 바뀌면(AI·실행 취소) 고치던 글은 새 패치로
  const [send, setSend] = useState<{ name: string; v: string }>({ name: '', v: '' })
  useEffect(() => { let live = true; void probeGraph(patch).then((g) => { if (live) { setGraph(g); setWhy(g ? '' : 'Pd를 불러오지 못했어요') } }); return () => { live = false } }, [patch])
  const recv = receivesOf(graph)
  const dyn = graph && patch.trim() ? pdDynamicBoxes(patch, graph.objects.length) : 0 // D1 3차: 패치가 실행 중에 지은 상자(정직하게 셈)
  const ta = useRef<HTMLTextAreaElement>(null)
  const [pick, setPick] = useState<PdPick | null>(null)
  const choose = (p: PdPick) => { // 구조 → 글
    setPick(p)
    const sp = src === undefined && draft === patch ? (p.kind === 'object' ? spanOfObject(patch, p.i) : spanOfConnection(patch, p.c)) : null
    if (sp && ta.current) { ta.current.focus(); ta.current.setSelectionRange(sp.start, sp.end) }
  }
  const fromText = () => { const el = ta.current; if (el && src === undefined && draft === patch) { const p = pickAt(patch, el.selectionStart); if (p && !samePick(p, pick)) setPick(p) } } // 글 → 구조
  const save = () => {
    if (src !== undefined) { const w = withSource(t.pd, draft); const bad = w.ok ? putPd(api, t, w.store, 'Pd 정본 고침') : w.why; if (bad) setWhy(bad); else setEdit(null); return }
    const bad = pdProblems({ patch: draft }, 'Pd')
    if (bad.length) { setWhy(bad.slice(0, 3).join(' · ')); return }
    api.apply((m) => ({ ...m, tracks: m.tracks.map((x) => (x.id === t.id ? { ...x, pd: { ...x.pd, patch: draft } } : x)) }), `Pd 패치 고침 · ${t.name}`)
    setEdit(null) // 넣은 뒤 고치던 글을 비움 — 안 그러면 실행 취소로 옛 패치가 돌아왔을 때 base가 같아 넣었던 글이 다시 보였음(AIX-1 e2e로 찾음)
  }
  const [health, setHealth] = useState<PdHealthReport | null>(null)
  useEffect(() => musicTransport.subscribe(() => { const h = musicTransport.report?.pdHealth?.[t.id] ?? null; setHealth((o) => (JSON.stringify(o) === JSON.stringify(h) ? o : h)) }), [t.id])
  return <section className="music-chain" aria-label={`${t.name} Pd 구조`}>
    <h3>{t.name} · Pure Data(앱 안)</h3>
    {graph ? <>
      {/* 11-19 PC: 빈 패치에 '상자 0개 · 선 0개'만 보여 무엇이 잘못됐는지 몰랐음 — 빈 글이면 그렇다고, 글은 있는데 상자가 0이면 그것도 */}
      {!patch.trim() ? <p role="status">빈 패치 — 상자 없음 · 아래 글 칸에 obj·connect를 쓰거나 AI에게 지으라고 하세요</p>
        : graph.objects.length === 0 ? <p role="status">패치 글은 있는데 앱 안 Pd가 만든 상자가 없어요 — 글을 확인하세요</p>
        : <p>상자 {graph.objects.length}개 · 선 {graph.connections.length}개{graph.objects.some((o) => !o.ok) ? ` · 못 만든 상자 ${graph.objects.filter((o) => !o.ok).length}개(점선)` : ''}{dyn ? ` · 동적으로 생긴 상자 ${dyn}개(맨 위 캔버스 기준 순 증가 — 패치가 실행 중에 지었다 지운 것은 서로 빠지고 하위 패치 안은 안 셈 · 패치 글에 없음 · 다시 지으면 사라짐)` : ''}</p>}
      <ol aria-label="Pd 상자" start={0}>{graph.objects.map((o) => <li key={o.i} style={o.ok ? undefined : { textDecoration: 'line-through dotted' }}>
        <button type="button" className="pd-pick" aria-pressed={pick?.kind === 'object' && pick.i === o.i} aria-label={`Pd 상자 ${o.i} 고르기`} onClick={() => choose({ kind: 'object', i: o.i })}>
          <code>{o.kind === 'obj' ? `[${shown(o.text)}]` : o.kind === 'msg' ? `[${shown(o.text)}(` : `${o.kind} ${shown(o.text)}`}</code></button> {o.in}·{o.out}{dyn && o.i >= graph.objects.length - dyn ? ' (동적)' : ''}
        {graph.connections.filter((c) => c[0] === o.i).map((c) => <button type="button" className="pd-pick" key={c.join('.')} aria-pressed={pick?.kind === 'connection' && pick.c.join() === c.join()} aria-label={`Pd 선 ${c.join(' ')} 고르기`} onClick={() => choose({ kind: 'connection', c })}> → {c[2]}:{c[3]}</button>)}
      </li>)}</ol>
      {pick && <p role="status" aria-label="Pd 고른 것">{pick.kind === 'object' ? `고른 상자 ${pick.i}` : `고른 선 ${pick.c[0]}:${pick.c[1]} → ${pick.c[2]}:${pick.c[3]}`}{draft !== patch ? ' (고치는 중 — 글 자리는 고친 뒤 맞춤)' : ''}</p>}
    </> : <p role="status">{why || '구조를 읽는 중…'}</p>}
    <PdTree api={api} track={t} />
    <label>{src !== undefined ? 'Pd 정본 글(.pd — #N canvas · #X …, 원문 바이트 보존)' : '패치 글(FUDI — obj·msg·connect …)'}<textarea ref={ta} aria-label={`${t.name} Pd 패치 글`} rows={8} spellCheck={false} value={draft} onChange={(e) => setEdit({ base: text, text: e.target.value })} onSelect={fromText} onClick={fromText} onKeyUp={fromText} /></label>
    <button disabled={draft === text} onClick={save}>패치 고치기(실행 취소 한 칸)</button>
    <PdPortBox onText={(fudi) => setEdit({ base: text, text: fudi })} />
    <PdIoBox api={api} track={t} />
    <PdIslandBox api={api} track={t} health={health} />
    {why && graph && <span className="music-warn" role="note">{why}</span>}
    {health && <p className="music-warn" role="status" aria-label="Pd 처리기 상태">{pdHealthText(health, routedVoices(graph), pdOut.eventLoss(pdSourcePath(t.id)).cut)}</p>}
    {recv.length > 0 && <div role="group" aria-label={`${t.name} Pd 값 보내기`}>
      <select aria-label="받는 이름" value={send.name} onChange={(e) => setSend({ ...send, name: e.target.value })}><option value="">[r 이름]</option>{recv.map((n) => <option key={n} value={n}>{n}</option>)}</select>
      <input aria-label="보낼 수" type="number" value={send.v} onChange={(e) => setSend({ ...send, v: e.target.value })} />
      <button disabled={!send.name || send.v === '' || !Number.isFinite(Number(send.v))} onClick={() => musicTransport.pdSend(t.id, send.name, Number(send.v), 'hand')}>보내기(연주 값)</button>
    </div>}
    {/* PD-OUT-01: [s cw_out_이름] 값 → Blender(기존 잇기 고르기 그대로). TD 값·Max 상자로는 '하나로' 보기에서 그 [s] 상자의 '값'을 이어 그물로 */}
    {window.creativeConnections?.blenderSet && <RoutePanel key={t.id} op={{ path: pdSourcePath(t.id), name: t.name, chans: pdSendNames(patch) }} program="pd" />}
  </section>
}
