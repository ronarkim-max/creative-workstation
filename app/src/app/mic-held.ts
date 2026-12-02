import { useMemo, useSyncExternalStore } from 'react'
import type { MusicSection } from '../model/music.ts'
import { micHeldTracks } from '../loop/music-graph.ts'
import { micDevice } from './mic-device.ts'
/** D3: 모니터링 문이 막은 트랙(엔진과 같은 규칙 — micHeldTracks) — 트랙 미터가 '모니터링 꺼짐'으로 0과 구별 */
export function useMicHeld(music: MusicSection): Set<string> {
  const monitor = useSyncExternalStore(micDevice.subscribe, () => micDevice.monitor)
  return useMemo(() => micHeldTracks(music, monitor), [music, monitor])
}
