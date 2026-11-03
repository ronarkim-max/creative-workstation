import { useSyncExternalStore } from 'react'
import type { MotionStreamer, StreamStatus } from '../loop/stream.ts'

function describe(s: StreamStatus): string {
  switch (s.state) {
    case 'unavailable': return '독립 실행 프로그램에서만 보낼 수 있어요 (지금은 브라우저 시험)'
    case 'off': return s.sent ? `멈춤 · 지금까지 ${s.sent}번 보냄` : 'TouchDesigner의 /cw_probe 수신 예제를 먼저 열어 두세요'
    case 'sending': return `보내는 중 · ${s.sent}번${s.last === null ? '' : ` · 지금 ${s.last.toFixed(2)}`}${s.capped ? ' · 너무 큰 값은 16으로 자름' : ''} · 받았는지는 확인 못 해요`
    case 'failed': return `보내지 못해 멈췄어요 · ${s.error}`
  }
}

/**
 * 꽂은 움직임을 TouchDesigner로 실시간 내보내기. 켜고 끄기만 있다(UX-SIMPLE-01).
 * 보내는 값은 첫 3D 물체의 속도 배율(1 = 원래 속도). 결과 화면이 보이는 동안만 보낸다.
 */
export function MotionStreamControl({ streamer }: { streamer: MotionStreamer }) {
  const status = useSyncExternalStore(streamer.subscribe, streamer.getStatus)
  const on = status.state === 'sending'
  return <div className={`stream-control ${status.state}`}>
    <button aria-pressed={on} disabled={!streamer.available} title="꽂은 움직임(첫 3D 물체의 속도 배율)을 같은 PC의 TouchDesigner로 계속 보내요 · OSC /cw/motion · 127.0.0.1:7401"
      onClick={() => (on ? streamer.stop() : streamer.start())}>{on ? 'TouchDesigner로 보내기 멈추기' : 'TouchDesigner로 계속 보내기'}</button>
    <small role="status" aria-label="내보내기 상태">{describe(status)}</small>
  </div>
}
