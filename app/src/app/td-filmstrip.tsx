import { useSyncExternalStore } from 'react'
import { structureStores, tdThumbStore, tdViewStore } from '../loop/td-structure.ts'

/**
 * 결과 화면의 단계 띠(VISUAL01_A_DESIGN A1, 쓰기 없음): TD 그림을 만드는 체인의 TOP들이 지금 그리는 실제 그림을
 * TD 배치 순서(왼쪽→오른쪽)로 보여 주고, 누르면 그 단계를 결과 화면에 크게(우리 /cw_probe 안 view_src만 바뀜).
 * 픽셀 위를 눌러 OP를 맞히지 않는다 — 그림만으로는 어떤 OP인지 정확히 알 수 없으므로.
 */
export function TdFilmstrip() {
  const snap = useSyncExternalStore(structureStores.td.subscribe, structureStores.td.get)
  useSyncExternalStore(tdThumbStore.subscribe, tdThumbStore.version)
  const viewing = useSyncExternalStore(tdViewStore.subscribe, tdViewStore.get)
  if (!snap || !window.creativeConnections?.tdView) return null
  const root = snap.structure.root
  const tops = snap.structure.ops.filter((o) => o.family === 'TOP').sort((a, b) => a.x - b.x || b.y - a.y).slice(0, 12)
  if (tops.length < 2) return null
  const current = viewing ?? root
  return <nav className="td-filmstrip" aria-label="TouchDesigner 단계 띠">
    {tops.map((o) => {
      const thumb = tdThumbStore.get(o.path)
      return <button key={o.path} aria-pressed={current === o.path} title={`${o.name} · ${o.type}${o.path === root ? ' · 원래 결과' : ''}`}
        onClick={() => tdViewStore.set(o.path === root || current === o.path ? null : o.path)}>
        {thumb ? <img src={thumb} alt="" /> : <span className="td-filmstrip-empty" />}<small>{o.name}</small>
      </button>
    })}
  </nav>
}
