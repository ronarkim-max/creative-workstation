/**
 * LIB-PROJECTS-01(사용자 2026-12-04 15:38 "라이브러리에서 프로젝트 선택할 수 있게 하자. 프로젝트 선택할 수 있는 거에다가 일단 예시작품 5개 넣어놓고"):
 * 라이브러리 맨 위 '프로젝트' — 앱에 든 예시 작품을 골라 바로 연다(데스크톱 example-works.cjs · 3D 장면까지 한 번에).
 * 여는 길은 작품 파일 열기와 같음(App.openProject → 검사 · 저장 안 한 작업은 직전 작업으로 · 실행 취소). 데스크톱이 아니면(다리 없음) 칸을 안 그림.
 */
import { useEffect, useState } from 'react'
import './library-projects.css'

export type ProjectItem = { id: string; name: string; about: string }

export function LibraryProjects({ onOpen }: { onOpen: (id: string) => void }) {
  const b = typeof window !== 'undefined' ? window.creativeConnections : undefined
  const [items, setItems] = useState<ProjectItem[] | null>(null), [why, setWhy] = useState('')
  useEffect(() => {
    if (!b?.exampleList) return
    let live = true
    b.exampleList().then((r) => { if (live) setItems(r.items) }, (e: unknown) => { if (live) setWhy(e instanceof Error ? e.message : String(e)) })
    return () => { live = false }
  }, [b])
  if (!b?.exampleList) return null
  return <section className="library-projects" aria-label="프로젝트">
    <h3>프로젝트 <span className="muted">예시 작품 · 고르면 그 작품이 열려요(3D 장면 포함)</span></h3>
    {why && <p className="muted" role="status">예시 작품 목록을 못 읽었어요 · {why}</p>}
    {items && !items.length && <p className="muted">이 실행본에는 예시 작품이 없어요</p>}
    <ul>{(items ?? []).map((x) => <li key={x.id}>
      <button className="library-project" onClick={() => onOpen(x.id)} title={`${x.about} — 지금 작품은 저장 안 한 것이 있으면 '직전 작업'으로 남아요`}><b>{x.name}</b><span className="muted">{x.about}</span></button>
    </li>)}</ul>
  </section>
}
