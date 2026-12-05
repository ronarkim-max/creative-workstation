import { useSyncExternalStore } from 'react'
import type { DocumentStore } from '../model/history.ts'
import { transaction } from './editing.ts'
import { tdBackState, tdBackValues } from './td-back-run.ts'
import { PD_PREFIX, TD_BACK_PORT, tdBackNodeFor } from '../loop/td-back.ts'

const fmt = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(1) : v.toFixed(3))

/**
 * TD-BACK-01 '외부 연결' 판 안의 한 줄 묶음(새 패널 아님): TD가 계산해 보내는 이름 붙은 값의 목록과 지금 값·지켜본 범위.
 * '받기 노드로' = 작품 구조에 TD 받기 노드 하나(MESH-01과 같은 노드 — 법칙 식·Max/Blender/Live 보내기로 잇기, 실행 취소 한 칸, 저장됨).
 */
export function TdBackSection({ store }: { store: DocumentStore }) {
  useSyncExternalStore(tdBackState.subscribe, tdBackState.version)
  useSyncExternalStore(tdBackValues.subscribe, tdBackValues.version)
  const doc = useSyncExternalStore(store.subscribe, store.getSnapshot).document
  const st = tdBackState.get()
  const names = tdBackValues.names()
  const add = (name: string) => {
    const r = tdBackNodeFor(doc, name, tdBackValues.get(name), Date.now().toString(36))
    if ('existing' in r) return
    const y = 60 + doc.composition.nodeOrder.length * 30
    store.dispatch(transaction([{ type: 'node.add', args: { node: r.node, position: { x: 40, y } } }], `TD 값 받기: ${name}`))
  }
  return <section className="control-row td-back" aria-label="TD가 계산해 보내는 값" data-testid="td-back">
    <strong>TD가 계산해 보내는 값</strong>
    <span className="muted">TD → 앱 · 127.0.0.1:{st.port ?? TD_BACK_PORT} · OSC /cw/td/&lt;이름&gt;</span>
    <button aria-pressed={st.wanted} onClick={() => tdBackState.want(!st.wanted)}>{st.wanted ? '받기 끄기' : '받기 켜기'}</button>
    <span data-testid="td-back-status" role="status">{st.error ? `못 엶: ${st.error}` : st.listening ? '받는 중' : '꺼짐'}</span>
    {names.length > 0 ? <ul aria-label="받은 TD 값">{names.map((name) => {
      const v = tdBackValues.get(name)!, have = 'existing' in tdBackNodeFor(doc, name, v, '')
      return <li key={name} data-name={name}><b>{name}</b> <span>{fmt(v.value)}</span> <small className="muted">지켜본 범위 {fmt(v.min)}..{fmt(v.max)}</small>
        {' '}{have ? <small>구조에 받기 노드 있음</small> : <button onClick={() => add(name)}>받기 노드로</button>}</li>
    })}</ul> : st.listening && <p className="muted">아직 받은 값이 없어요 — TD에서 /cw/td/&lt;이름&gt;으로 보내면 여기 떠요(Tidewell 빌드 글의 frame DAT가 보냄).</p>}
    <p className="muted">앱 안 Pd 트랙은 [r {PD_PREFIX}&lt;이름&gt;]으로 바로 받아요. 받기 노드는 우리 구조에서 법칙 식을 거쳐 Max·Blender·Live 보내기로 이어요.</p>
  </section>
}
