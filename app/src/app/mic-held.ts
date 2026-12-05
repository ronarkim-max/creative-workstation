import { useEffect, useMemo, useSyncExternalStore } from 'react'
import type { MusicSection } from '../model/music.ts'
import { micHeldTracks } from '../loop/music-graph.ts'
import { micDevice } from './mic-device.ts'
/** D3: 모니터링 문이 막은 트랙(엔진과 같은 규칙 — micHeldTracks) — 트랙 미터가 '모니터링 꺼짐'으로 0과 구별 */
export function useMicHeld(music: MusicSection): Set<string> {
  const monitor = useSyncExternalStore(micDevice.subscribe, () => micDevice.monitor)
  return useMemo(() => micHeldTracks(music, monitor), [music, monitor])
}

/** D3 M2: 작품의 마이크 모드를 늘 따라감(앱 맨 위에서 — 음악 화면이 닫혀 있어도). 모드가 Live·Capture가 아니면 Live 길·모니터링을 닫음(엔진도 '@mic'을 0으로) */
export function useMicModeGuard(music: MusicSection | undefined) {
  const mode = music?.mic?.mode
  useEffect(() => { micDevice.followMode(mode) }, [mode])
}
