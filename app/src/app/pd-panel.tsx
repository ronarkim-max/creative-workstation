/**
 * PD-LITE-01 Pd 구조 칸: 그 트랙의 Pd 패치를 **앱 안 Pd에 실제로 돌려 본** 구조(상자·선·못 만든 상자)로 보이고,
 * 패치 글(FUDI)을 사람이 직접 고친다(작품 검사 pdProblems → 실행 취소 한 칸). AI·Pd MCP가 지은 것과 사람이 고친 것이 같은 글이다.
 * 값 보내기([r 이름]에 수 하나)는 연주 값 — 작품 글에 남지 않음.
 */
import { useEffect, useState } from 'react'
import type { MusicTrack } from '../model/music.ts'
import { pdProblems, type PdGraph } from '../model/music-pd.ts'
import { musicTransport, type MusicApi } from './music-shared.ts'
import { probeGraph } from './pd-bridge.ts'

const shown = (t: string) => t.replace(/\\([$;,\\])/g, '$1') // Pd 화면처럼(\$1 → $1)
const receivesOf = (g: PdGraph | null) => [...new Set((g?.objects ?? []).map((o) => /^(?:r|receive)\s+([A-Za-z_][\w-]*)$/.exec(o.text)?.[1]).filter((x): x is string => !!x))]

export function PdPanel({ api, track: t }: { api: MusicApi; track: MusicTrack & { pd: { patch: string } } }) {
  const patch = t.pd.patch
  const [graph, setGraph] = useState<PdGraph | null>(null)
  const [why, setWhy] = useState('')
  const [edit, setEdit] = useState<{ base: string; text: string } | null>(null)
  const draft = edit && edit.base === patch ? edit.text : patch // 패치가 바뀌면(AI·실행 취소) 고치던 글은 새 패치로
  const [send, setSend] = useState<{ name: string; v: string }>({ name: '', v: '' })
  useEffect(() => { let live = true; void probeGraph(patch).then((g) => { if (live) { setGraph(g); setWhy(g ? '' : 'Pd를 불러오지 못했어요') } }); return () => { live = false } }, [patch])
  const recv = receivesOf(graph)
  const save = () => {
    const bad = pdProblems({ patch: draft }, 'Pd')
    if (bad.length) { setWhy(bad.slice(0, 3).join(' · ')); return }
    api.apply((m) => ({ ...m, tracks: m.tracks.map((x) => (x.id === t.id ? { ...x, pd: { patch: draft } } : x)) }), `Pd 패치 고침 · ${t.name}`)
  }
  return <section className="music-chain" aria-label={`${t.name} Pd 구조`}>
    <h3>{t.name} · Pure Data(앱 안)</h3>
    {graph ? <>
      {/* 11-19 PC: 빈 패치에 '상자 0개 · 선 0개'만 보여 무엇이 잘못됐는지 몰랐음 — 빈 글이면 그렇다고, 글은 있는데 상자가 0이면 그것도 */}
      {!patch.trim() ? <p role="status">빈 패치 — 상자 없음 · 아래 글 칸에 obj·connect를 쓰거나 AI에게 지으라고 하세요</p>
        : graph.objects.length === 0 ? <p role="status">패치 글은 있는데 앱 안 Pd가 만든 상자가 없어요 — 글을 확인하세요</p>
        : <p>상자 {graph.objects.length}개 · 선 {graph.connections.length}개{graph.objects.some((o) => !o.ok) ? ` · 못 만든 상자 ${graph.objects.filter((o) => !o.ok).length}개(점선)` : ''}</p>}
      <ol aria-label="Pd 상자" start={0}>{graph.objects.map((o) => <li key={o.i} style={o.ok ? undefined : { textDecoration: 'line-through dotted' }}>
        <code>{o.kind === 'obj' ? `[${shown(o.text)}]` : o.kind === 'msg' ? `[${shown(o.text)}(` : `${o.kind} ${shown(o.text)}`}</code> {o.in}·{o.out}
        {graph.connections.filter((c) => c[0] === o.i).map((c) => <span key={c.join('.')}> → {c[2]}:{c[3]}</span>)}
      </li>)}</ol>
    </> : <p role="status">{why || '구조를 읽는 중…'}</p>}
    <label>패치 글(FUDI — obj·msg·connect …)<textarea aria-label={`${t.name} Pd 패치 글`} rows={8} spellCheck={false} value={draft} onChange={(e) => setEdit({ base: patch, text: e.target.value })} /></label>
    <button disabled={draft === patch} onClick={save}>패치 고치기(실행 취소 한 칸)</button>
    {why && graph && <span className="music-warn" role="note">{why}</span>}
    {recv.length > 0 && <div role="group" aria-label={`${t.name} Pd 값 보내기`}>
      <select aria-label="받는 이름" value={send.name} onChange={(e) => setSend({ ...send, name: e.target.value })}><option value="">[r 이름]</option>{recv.map((n) => <option key={n} value={n}>{n}</option>)}</select>
      <input aria-label="보낼 수" type="number" value={send.v} onChange={(e) => setSend({ ...send, v: e.target.value })} />
      <button disabled={!send.name || send.v === '' || !Number.isFinite(Number(send.v))} onClick={() => musicTransport.pdSend(t.id, send.name, Number(send.v))}>보내기(연주 값)</button>
    </div>}
  </section>
}
