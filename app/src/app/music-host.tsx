/**
 * 음악 편집 열기(MUSIC-V1). App.tsx를 키우지 않으려고 따로 띄운다(main.tsx — 정적 가져오기: 배포본 file://에서 조각 파일 주소 문제 없게): 앱은 지금 문서 저장소만 알려 준다(setMusicStore).
 * 음악 편집은 같은 작품·같은 실행 취소를 쓴다(작품 파일의 music 칸). 단추 "음악"(또는 Alt+4)으로 열고 Esc·닫기로 닫는다.
 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { MusicEditor } from './music-editor.tsx'
import { musicStoreNow, subscribeMusicStore } from './music-store.ts'
import { attachPdBridge } from './pd-bridge.ts'


export function MusicHost() {
  const store = useSyncExternalStore(subscribeMusicStore, musicStoreNow)
  const [open, setOpen] = useState(() => { try { return new URLSearchParams(window.location.search).get('music') === '1' } catch { return false } })
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return
      if (e.key === '4') { e.preventDefault(); setOpen((o) => !o) } else if (e.key === '1' || e.key === '2' || e.key === '3') setOpen(false) // UX-R5-01: 다른 보기로 가면 음악 보기를 닫음
    }
    // UX-R5-01: 음악은 보기 전환(결과·구조·나란히·음악)의 하나 — 위 막대의 다른 보기를 누르면 음악 보기를 닫음
    const c = (e: MouseEvent) => { if (e.target instanceof Element && e.target.closest('nav[aria-label="보기 방식"] button')) setOpen(false) }
    window.addEventListener('keydown', k); document.addEventListener('click', c, true)
    return () => { window.removeEventListener('keydown', k); document.removeEventListener('click', c, true) }
  }, [])
  useEffect(() => attachPdBridge(), []) // PD-LITE-01: 설치한 Pd MCP·AI가 앱 안 Pd 트랙을 짓는 길(데스크톱에서만)
  const slot = useMusicSlot()
  if (!store) return null
  const button = <button className={`music-open${slot ? ' in-bar' : ''}`} aria-pressed={slot ? open : undefined} onClick={() => setOpen(true)} title="음악 편집 열기 · Alt+4" aria-keyshortcuts="Alt+4">음악</button>
  return <>
    {slot ? createPortal(button, slot) : !open && button /* UX-R5-01: 위 막대 안에서는 열려 있어도 보임(고른 보기 표시) */}
    {open && <MusicEditor store={store} onClose={() => setOpen(false)} />}
  </>
}

/**
 * MUSIC-OPEN-INBAR(2026-11-18, 사용자 "코드로 해결" — PC 실측 CW-906·PK-19): 떠 있는 "음악" 단추가 구조·나란히 보기에서 오른쪽 아래 칸의 조작을 덮었다
 * (실측 947×939: "Max로 전송" ← button.music-open). 알림(NOTICE-INLINE)과 같은 길: 아래 설명 줄이 보일 때는 그 줄 안 자기 자리에 들어가고,
 * 설명 줄이 없거나 숨었을 때(시작 화면 · 결과만 보는 중)는 예전처럼 오른쪽 아래에 뜬다 — 그때는 덮을 칸이 없다(실측 결과 화면 0).
 */
function useMusicSlot(): HTMLElement | null {
  const find = () => { const s = document.querySelector<HTMLElement>('[data-music-slot]'), w = s?.closest('.workstation'); return s && w && w.getAttribute('data-chrome') !== 'off' && s.offsetParent !== null ? s : null }
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  useEffect(() => {
    let live = true
    queueMicrotask(() => { if (live) setSlot(find()) }) // 첫 그리기 때는 작업 화면이 아직 문서에 없음 → 붙은 뒤 한 번
    const w = document.querySelector('.workstation'); if (!w) return () => { live = false }
    const o = new MutationObserver(() => setSlot(find())); o.observe(w, { attributes: true, attributeFilter: ['data-chrome', 'data-started', 'data-view'], childList: true /* 설명 줄이 새로 붙거나 떨어질 때(바로 아래 자식만 봄) */ })
    return () => { live = false; o.disconnect() }
  }, [])
  return slot && slot.isConnected ? slot : null // 자리가 문서에서 떨어졌으면 떠 있는 단추로(단추가 사라지지 않게)
}
