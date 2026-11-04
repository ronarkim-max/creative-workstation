import { useSyncExternalStore, type ReactNode } from 'react'
import { versionChanges, versionTree, type Version, type VersionTreeNode } from '../loop/branch.ts'

/**
 * 버전 나무(BRANCH-01 "버전 나무·목록, 평소 숨김"): 원래 작품을 뿌리로, "여기서부터 다시"·실험으로 갈라진 버전을 가지로 그린다.
 * 각 가지에 어디서 갈라졌는지(잡은 순간 시각)와 갈라진 뒤 바뀐 것(값·노드)을 보이고, 누르면 그 버전으로 간다.
 * 버전은 지금 실행 동안만 있다(작품 파일에 저장되지 않음 — 기존 그대로).
 */
export function VersionTree({ versions, currentId, onChoose, onClose }: { versions: readonly Version[]; currentId: string | null; onChoose: (v: Version | null) => void; onClose: () => void }) {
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
      </button>
      {n.children.length > 0 && <ul>{n.children.map((k) => row(k, depth + 1))}</ul>}
    </li>
  }
  return <section className="version-tree" aria-label="버전 나무">
    <header><strong>버전 나무</strong><small className="muted">누르면 그 버전으로 · 원래 작품은 그대로</small><button onClick={onClose} aria-label="버전 나무 닫기">닫기</button></header>
    <ul className="version-tree-root">
      <li><button className="version-node root" aria-current={currentId === null || undefined} onClick={() => onChoose(null)}><strong>원래 작품</strong><small>뿌리</small></button>
        {roots.length > 0 && <ul>{roots.map((n) => row(n, 1))}</ul>}
      </li>
    </ul>
    {unknown.length > 0 && <><p className="muted">어느 버전에서 잡았는지 모르는 것(이전 실행에서 잡았거나 갈라진 버전이 없어짐):</p><ul className="version-tree-root">{unknown.map((n) => row(n, 0))}</ul></>}
  </section>
}
