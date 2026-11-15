/**
 * 음악 편집 열기(MUSIC-V1). App.tsx를 키우지 않으려고 따로 띄운다(main.tsx — 정적 가져오기: 배포본 file://에서 조각 파일 주소 문제 없게): 앱은 지금 문서 저장소만 알려 준다(setMusicStore).
 * 음악 편집은 같은 작품·같은 실행 취소를 쓴다(작품 파일의 music 칸). 단추 "음악"(또는 Alt+4)으로 열고 Esc·닫기로 닫는다.
 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import { MusicEditor } from './music-editor.tsx'
import { musicStoreNow, subscribeMusicStore } from './music-store.ts'
import { musicLink, useMusicPick } from './music-structure-link.ts'


export function MusicHost() {
  const store = useSyncExternalStore(subscribeMusicStore, musicStoreNow)
  const [open, setOpen] = useState(() => { try { return new URLSearchParams(window.location.search).get('music') === '1' } catch { return false } })
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.altKey && !e.ctrlKey && !e.metaKey && e.key === '4') { e.preventDefault(); setOpen((o) => !o) } }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])
  // MUSIC-STRUCT-01: 구조 보기에서 음악 모듈을 누르면 음악 편집을 열어 그 자리로(편집기가 jump를 받아 초점)
  const pick = useMusicPick()
  useEffect(() => musicLink.subscribe(() => { if (musicLink.jump) setOpen(true) }), [])
  const toStructure = () => {
    setOpen(false)
    // 앱의 보기 단축키와 같은 길(Alt+2 = 구조 보기) — App.tsx를 키우지 않음. 작품을 시작하기 전이면 앱이 결과 보기에 머묾(단축키와 같음)
    requestAnimationFrame(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: '2', code: 'Digit2', altKey: true, bubbles: true })))
  }
  if (!store) return null
  return <>
    {!open && <button className="music-open" onClick={() => setOpen(true)} title="음악 편집 열기 · Alt+4" aria-keyshortcuts="Alt+4">음악</button>}
    {open && <MusicEditor store={store} onClose={() => setOpen(false)} />}
    {open && pick && <button className="music-to-structure" onClick={toStructure} title="고른 스텝의 트랙 — 모듈과 연결을 작품 구조 보기에서 읽기 전용으로(음악 편집은 닫히고, 구조에서 모듈을 누르면 다시 이 자리로)">구조 보기에서 보기</button>}
  </>
}
