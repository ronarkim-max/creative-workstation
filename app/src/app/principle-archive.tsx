/**
 * ARCHIVE-RESTORE-01(사용자 결정 2026-11-16 14:5x · 요청표 28 "보관 칸으로 옮기고 되살리기"): 원리 기록 보관 칸.
 * 원리 기록이 가득 차 비킨 것이 여기 있음(지우지 않음). 도구 자리 안의 작은 칸(새 패널 아님 — 도구 휴지통과 같은 모양).
 * 되살리기: 가득이면 도구가 쓰지 않는 가장 오래된 것과 맞바꿈(알림). 영구 삭제: 사람이 한 번 더 확인할 때만.
 * 라이브러리는 작품 실행 취소 밖(작품과 따로 저장) — 대신 옮기기·되살리기가 서로 되돌림이고, 지우는 것만 확인을 받음.
 */
import { useState } from 'react'
import type { useLibrary } from './library-hooks.ts'
import { deleteArchivedPrinciple, MAX_ARCHIVED_PRINCIPLES, restorePrinciple } from '../loop/library.ts'

export function PrincipleArchive({ library, onNotice, onError }: { library: ReturnType<typeof useLibrary>; onNotice: (m: string) => void; onError: (m: string) => void }) {
  const [open, setOpen] = useState(false), [confirm, setConfirm] = useState<string | null>(null)
  const archive = library.state.principleArchive ?? []
  if (!archive.length) return null
  const restore = (id: string) => {
    const r = restorePrinciple(library.state, id)
    if (r.state === library.state) { onError(r.note); return }
    library.commit(r.state); onNotice(r.note)
  }
  const drop = (id: string, claim: string) => { library.commit(deleteArchivedPrinciple(library.state, id)); setConfirm(null); onNotice(`완전히 지웠어요 · ${claim.slice(0, 60)}`) }
  return <>
    <button aria-expanded={open} onClick={() => setOpen((x) => !x)} title={`원리 기록이 가득 차 비킨 것(지우지 않음 · 되살릴 수 있음) · 보관 칸 최대 ${MAX_ARCHIVED_PRINCIPLES}개 — 저절로 지우지 않음`}>원리 보관 {archive.length}</button>
    {open && <ul aria-label="원리 보관 칸">{[...archive].reverse().map((k) => <li key={k.principleId}>
      {k.claim.slice(0, 80)} <small className="muted">· {new Date(k.archivedAt).toLocaleString()}에 옮김{k.linkedSkillRevisions?.length ? ` · 도구 판 ${k.linkedSkillRevisions.length}` : ''}</small>
      <button onClick={() => restore(k.principleId)}>되살리기</button>
      {confirm === k.principleId
        ? <><span role="alert">정말 지울까요? 되돌릴 수 없어요</span><button onClick={() => drop(k.principleId, k.claim)}>정말 지우기</button><button onClick={() => setConfirm(null)}>그만두기</button></>
        : <button onClick={() => setConfirm(k.principleId)}>완전히 지우기</button>}
    </li>)}</ul>}
  </>
}
