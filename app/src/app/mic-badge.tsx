import { useSyncExternalStore } from 'react'
import { micDevice } from './mic-device.ts'

/**
 * MIC-INPUT-01 · 독립 검토(Codex 2026-11-12) #2: 마이크가 켜져 있으면 **어느 화면에서나** 보이는 표시와 끄기 단추.
 * 마이크는 작품을 움직이는 입력이라 화면을 옮겨도 켜져 있다 — 켜진 줄 모르는 채로 두지 않는다.
 */
export function MicBadge() {
  const on = useSyncExternalStore(micDevice.subscribe, () => micDevice.on)
  if (!on) return null
  return <span className="mic-badge" role="status" data-testid="mic-badge" title="마이크가 켜져 있어요 — 소리는 파일로 저장하거나 전송하지 않고, 메모리에서 세기·음높이 숫자만 뽑아 써요">
    ● 마이크 켜짐 <button onClick={() => micDevice.stop()}>끄기</button>
  </span>
}
