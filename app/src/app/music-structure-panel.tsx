/**
 * 작품 구조 보기 안의 "음악 구조"(MUSIC-STRUCT-01 · 요청 표 36 길 ①): 시퀀서에서 고른 스텝의 트랙을 **읽기 전용 파생 보기**로 그림.
 * 작품 그래프를 바꾸지 않는다(노드를 끌거나 잇지 못함 — 음악 데이터에서 그때그때 읽음). 모듈을 누르면 음악 편집의 그 모듈로(값은 거기서 고침).
 */
import { useMemo, useSyncExternalStore } from 'react'
import type { DocumentStore } from '../model/history.ts'
import { deriveTrackStructure, type StructEdge, type StructNode } from '../model/music-structure.ts'
import { musicLink, useMusicPick } from './music-structure-link.ts'

const W = 168, H = 58, GX = 40, GY = 34
const EDGE_TEXT: Record<StructEdge['kind'], string> = { note: '음표', audio: '소리', mod: '조절', lock: '락', send: '센드', source: '읽음', cable: '케이블', map: '대상' }

export function MusicStructurePanel({ store }: { store: DocumentStore }) {
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot)
  const pick = useMusicPick()
  const music = snap.document.music
  const s = useMemo(() => (music && pick ? deriveTrackStructure(music, pick.trackId, pick.steps) : null), [music, pick])
  if (!pick || !music) return null
  if (!s) return <section className="music-struct" aria-label="음악 구조(파생 보기)"><p className="muted">고른 스텝의 트랙이 이 작품에 없어요(지워졌거나 다른 작품) — 음악 편집에서 다시 고르세요.</p><button onClick={() => musicLink.setPick(null)}>닫기</button></section>
  const pos = new Map(s.nodes.map((n) => [n.id, { x: 8 + n.col * (W + GX), y: 8 + n.row * (H + GY) }]))
  const width = Math.max(...s.nodes.map((n) => pos.get(n.id)!.x)) + W + 8, height = Math.max(...s.nodes.map((n) => pos.get(n.id)!.y)) + H + 8
  return <section className="music-struct" aria-label="음악 구조(파생 보기)" data-track={s.trackId}>
    <header className="music-struct-head">
      <strong>음악 구조 · {s.trackName}</strong>
      <span className="music-struct-badge" title="작품 그래프 노드가 아니라 음악 데이터에서 읽어 그린 것 — 여기서는 끌거나 잇지 못하고, 모듈을 누르면 음악 편집의 그 자리로 가요">파생 보기 · 읽기 전용</span>
      <small className="muted">{s.rack ? '랙 패치(소리는 랙이 냄)' : '체인'} · {s.nodes[0]?.label}</small>
      <button className="music-struct-close" aria-label="음악 구조 닫기" onClick={() => musicLink.setPick(null)}>닫기</button>
    </header>
    {s.notes.length > 0 && <p className="music-struct-note" role="note">{s.notes.join(' · ')}</p>}
    <div className="music-struct-canvas" style={{ width, height }}>
      <svg className="music-struct-edges" width={width} height={height} aria-hidden="true">
        <defs><marker id="ms-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L8,4 L0,8 z" fill="currentColor" /></marker></defs>
        {s.edges.map((e) => { const a = pos.get(e.from), b = pos.get(e.to); if (!a || !b) return null
          const x1 = a.x + W, y1 = a.y + H / 2, x2 = b.x, y2 = b.y + H / 2
          const back = x2 <= x1, mx = (x1 + x2) / 2
          const d = back ? `M${a.x + W / 2},${a.y + (b.y > a.y ? H : 0)} C${a.x + W / 2},${(a.y + b.y) / 2 + H / 2} ${b.x + W / 2},${(a.y + b.y) / 2 + H / 2} ${b.x + W / 2},${b.y + (b.y > a.y ? 0 : H)}` : `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`
          return <path key={e.id} d={d} data-kind={e.kind} markerEnd="url(#ms-arrow)" />
        })}
      </svg>
      {s.nodes.map((n) => <NodeCard key={n.id} n={n} at={pos.get(n.id)!} />)}
    </div>
    <details className="music-struct-list" open><summary>연결 {s.edges.length}개(글로)</summary>
      <ul aria-label="음악 구조 연결">{s.edges.map((e) => <li key={e.id} data-kind={e.kind}><span className="music-struct-kind">{EDGE_TEXT[e.kind]}</span> {s.nodes.find((n) => n.id === e.from)?.label} → {s.nodes.find((n) => n.id === e.to)?.label}{e.label && e.label !== EDGE_TEXT[e.kind] ? ` · ${e.label}` : ''}</li>)}</ul>
    </details>
  </section>
}

function NodeCard({ n, at }: { n: StructNode; at: { x: number; y: number } }) {
  const style = { left: at.x, top: at.y, width: W, height: H }
  const body = <><strong>{n.label}</strong><small>{n.sub}</small>{n.bypass && <small className="music-struct-bypass">바이패스·쉼</small>}</>
  if (!n.jump) return <div className="music-struct-node" data-kind={n.kind} style={style} role="note" aria-label={`${n.label} — ${n.sub}`}>{body}</div>
  const jump = n.jump
  return <button className="music-struct-node" data-kind={n.kind} data-bypass={n.bypass || undefined} style={style} title={`${n.sub}\n누르면 음악 편집의 이 ${n.kind === 'mixer' ? '믹서' : '모듈'}로 가서 값을 고칠 수 있어요`}
    aria-label={`${n.label} — 음악 편집에서 고치기`} onClick={() => musicLink.requestJump(jump)}>{body}</button>
}
