/**
 * 음악 편집 열기(MUSIC-V1). App.tsx를 키우지 않으려고 따로 띄운다(main.tsx — 정적 가져오기: 배포본 file://에서 조각 파일 주소 문제 없게): 앱은 지금 문서 저장소만 알려 준다(setMusicStore).
 * 음악 편집은 같은 작품·같은 실행 취소를 쓴다(작품 파일의 music 칸). 단추 "음악"(또는 Alt+4)으로 열고 Esc·닫기로 닫는다.
 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import { MusicEditor } from './music-editor.tsx'
import { musicStoreNow, subscribeMusicStore } from './music-store.ts'


export function MusicHost() {
  const store = useSyncExternalStore(subscribeMusicStore, musicStoreNow)
  const [open, setOpen] = useState(() => { try { return new URLSearchParams(window.location.search).get('music') === '1' } catch { return false } })
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.altKey && !e.ctrlKey && !e.metaKey && e.key === '4') { e.preventDefault(); setOpen((o) => !o) } }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])
  if (!store) return null
  return <>
    {!open && <button className="music-open" onClick={() => setOpen(true)} title="음악 편집 열기 · Alt+4" aria-keyshortcuts="Alt+4">음악</button>}
    {open && <MusicEditor store={store} onClose={() => setOpen(false)} />}
  </>
}
