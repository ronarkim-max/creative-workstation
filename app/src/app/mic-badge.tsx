import { useMemo, useSyncExternalStore } from 'react'
import type { MusicSection } from '../model/music.ts'
import { micHeldTracks } from '../loop/music-graph.ts'
import { micDevice } from './mic-device.ts'

/**
 * MIC-INPUT-01 · 독립 검토(Codex 2026-11-12) #2: 마이크가 켜져 있으면 **어느 화면에서나** 보이는 표시와 끄기 단추.
 * 마이크는 작품을 움직이는 입력이라 화면을 옮겨도 켜져 있다 — 켜진 줄 모르는 채로 두지 않는다.
 */
export function MicBadge() {
  useSyncExternalStore(micDevice.subscribe, () => `${micDevice.on}|${micDevice.live}|${micDevice.monitor}|${micDevice.capturing}`)
  if (!micDevice.on) return null
  return <span className="mic-badge" role="status" data-testid="mic-badge" title="마이크가 켜져 있어요 — 원음은 전송하지 않아요. Feature는 숫자만, Live는 이 앱 Pd로만(저장 없음), Capture는 누른 녹음만 로컬 작품 자산">
    ● 마이크 켜짐{micDevice.live ? ` · Live${micDevice.monitor ? '(스피커로)' : '(스피커로 안 나감)'}` : ''}{micDevice.capturing ? ' · 녹음 중' : ''} <button onClick={() => micDevice.stop()}>끄기</button>
  </span>
}

/** D3: 모니터링 문이 막은 트랙(엔진과 같은 규칙 — micHeldTracks) — 트랙 미터가 '모니터링 꺼짐'으로 0과 구별 */
export function useMicHeld(music: MusicSection): Set<string> {
  const monitor = useSyncExternalStore(micDevice.subscribe, () => micDevice.monitor)
  return useMemo(() => micHeldTracks(music, monitor), [music, monitor])
}
