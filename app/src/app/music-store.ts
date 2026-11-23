/** 음악 편집이 쓰는 지금 문서 저장소(MUSIC-V1): App이 렌더할 때 알려 줌(원본/실험 전환·파일 열기에서 바뀜). 같은 값이면 아무 일도 없음 */
import type { DocumentStore } from '../model/history.ts'

let current: DocumentStore | null = null
const listeners = new Set<() => void>()
export function setMusicStore(s: DocumentStore): void { if (current !== s) { current = s; queueMicrotask(() => { for (const f of listeners) f() }) } }
export const subscribeMusicStore = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }
export const musicStoreNow = (): DocumentStore | null => current
