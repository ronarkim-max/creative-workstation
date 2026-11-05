import { useSyncExternalStore, type ReactNode } from 'react'
import { versionChanges, versionTree, type Version, type VersionTreeNode } from '../loop/branch.ts'
import { structureStores, structureValueDiff, tdVersionsStore, tdViewStore, type StructureSource } from '../loop/td-structure.ts'

/**
 * 버전 나무(BRANCH-01 "버전 나무·목록, 평소 숨김"): 원래 작품을 뿌리로, "여기서부터 다시"·실험으로 갈라진 버전을 가지로 그린다.
 * 각 가지에 어디서 갈라졌는지(잡은 순간 시각)와 갈라진 뒤 바뀐 것(값·노드)을 보이고, 누르면 그 버전으로 간다.
 * 버전은 지금 실행 동안만 있다(작품 파일에 저장되지 않음 — 기존 그대로).
 */
export function VersionTree({ versions, currentId, onChoose, onClose, onMerge, side = false }: { versions: readonly Version[]; currentId: string | null; onChoose: (v: Version | null) => void; onClose: () => void; onMerge?: (v: Version) => void; side?: boolean }) {
  // 버전 안의 작품이 바뀌면 바뀐 수를 다시 센다
  useSyncExternalStore((f) => { const offs = versions.map((v) => v.experiment.store.subscribe(f)); return () => offs.forEach((o) => o()) }, () => versions.map((v) => v.experiment.store.getCommittedState().revision).join(','))
  const { roots, unknown } = versionTree(versions)
  const row = (n: VersionTreeNode, depth: number): ReactNode => {
    const v = n.version, c = versionChanges(v), current = v.id === currentId
    const what = [c.params ? `값 ${c.params}개` : '', c.added ? `노드 +${c.added}` : '', c.removed ? `노드 −${c.removed}` : ''].filter(Boolean).join(' · ') || '아직 안 바꿈'
    return <li key={v.id} style={{ ['--depth' as string]: depth }}>
      <button className="version-node" aria-current={current || undefined} onClick={() => onChoose(v)} title={v.name}>
        <strong>{v.name}</strong>
        <small>{v.sourceId ? `잡은 순간 ${v.startT.toFixed(1)}초부터` : '실험'} · {what}</small>
        {v.fidelity && <small className="fidelity" data-level={v.fidelity.level} title={v.fidelity.lines.join('\n')}>{v.fidelity.short}</small>}
      </button>
      {onMerge && <button className="version-merge" onClick={() => onMerge(v)} aria-label={`원래 작품으로 합치기: ${v.name}`}>원래로 합치기</button>}
      {n.children.length > 0 && <ul>{n.children.map((k) => row(k, depth + 1))}</ul>}
    </li>
  }
  return <section className="version-tree" aria-label="버전 나무" data-side={side || undefined}>
    <header><strong>버전 나무</strong><small className="muted">누르면 그 버전으로 · 원래 작품은 그대로</small><button onClick={onClose} aria-label="버전 나무 닫기">닫기</button></header>
    <ul className="version-tree-root">
      <li><button className="version-node root" aria-current={currentId === null || undefined} onClick={() => onChoose(null)}><strong>원래 작품 · 우리 구조</strong><small>뿌리</small></button>
        {roots.length > 0 && <ul>{roots.map((n) => row(n, 1))}</ul>}
      </li>
    </ul>
    {(['td', 'blender'] as const).map((src) => <ExternalCopies key={src} source={src} />)}
    {unknown.length > 0 && <><p className="muted">어느 버전에서 잡았는지 모르는 것(이전 실행에서 잡았거나 갈라진 버전이 없어짐):</p><ul className="version-tree-root">{unknown.map((n) => row(n, 0))}</ul></>}
  </section>
}

const PROGRAM: Record<StructureSource, string> = { td: 'TouchDesigner', blender: 'Blender' }
/**
 * 외부 프로그램 쪽 "여기서부터 다시" 복사본(TD 우리 /cw_versions · Blender 우리 CW_Versions)을 같은 나무에:
 * 그 프로그램의 원래 작품을 뿌리로, 복사본을 가지로. 복사본마다 고른 순간 시각과 "지금 원래와 다른 값" 수.
 * TD 복사본은 눌러서 결과 화면에서 번갈아 보기, Blender 복사본은 Blender 화면에서 원래 옆에 나란히 있음(앱에서 바꿔 보기 없음).
 */
function ExternalCopies({ source }: { source: StructureSource }) {
  const all = useSyncExternalStore(tdVersionsStore.subscribe, tdVersionsStore.get)
  const snap = useSyncExternalStore(structureStores[source].subscribe, structureStores[source].get)
  const viewing = useSyncExternalStore(tdViewStore.subscribe, tdViewStore.get)
  const copies = all.filter((v) => v.source === source)
  if (!copies.length) return null
  const canView = source === 'td' && !!window.creativeConnections?.tdView
  const moments = structureStores[source].moments()
  const diff = (at: number) => { const m = moments.find((x) => x.at === at); return m && snap ? structureValueDiff(m.structure, snap.structure) : null }
  return <ul className="version-tree-root" aria-label={`${PROGRAM[source]} 버전`}>
    <li><button className="version-node root" aria-current={(source === 'td' && canView ? viewing === null : true) || undefined} disabled={!canView} onClick={() => tdViewStore.set(null)}><strong>{PROGRAM[source]} 원래 작품</strong><small>{source === 'td' ? '결과 화면에 원래 결과' : 'Blender 장면의 원래 물체'}</small></button>
      <ul>{copies.map((v) => { const d = diff(v.momentAt); return <li key={v.id}>
        <button className="version-node" aria-current={(source === 'td' && viewing === v.root) || undefined} disabled={!canView} onClick={() => tdViewStore.set(v.root)} title={source === 'td' ? '결과 화면에서 이 복사본 보기' : 'Blender에서 원래 옆에 나란히 있어요'}>
          <strong>{new Date(v.momentAt).toLocaleTimeString()}부터 다시 · 복사본</strong>
          <small>{source === 'td' ? '우리 /cw_versions 안' : 'Blender CW_Versions · 원래 옆'} · {d === null ? '그 순간 기록이 밀려나 비교 못 함' : d === 0 ? '지금 원래와 같은 값' : `지금 원래와 다른 값 ${d}개`}</small>
        </button></li> })}</ul>
    </li>
  </ul>
}
