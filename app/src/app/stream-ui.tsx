import { useSyncExternalStore } from 'react'
import { SIGNAL_CHANNELS, SIGNAL_ORDER, type MotionStreamer, type StreamStatus } from '../loop/stream.ts'

/** UI-REDESIGN-01: 보이는 이름은 짧게(전체 이름은 접근 이름·툴팁). MOCK는 배지로 남김(정직한 표시) */
const SHORT: Record<string, { name: string }> = {
  motion: { name: 'Motion' }, wind: { name: 'Wind' }, particles: { name: 'Particles' }, fm: { name: 'FM' },
  hesitate: { name: 'Hesitate' }, sound: { name: 'Sound' }, swarm: { name: 'Swarm' }, surface: { name: 'Surface' },
}

function describe(s: StreamStatus): string {
  switch (s.state) {
    case 'unavailable': return '독립 실행 프로그램에서만 보낼 수 있어요 (지금은 브라우저 시험)'
    case 'off': return s.sent ? `멈춤 · ${s.sent}번 보냄` : 'TD에서 /cw_probe를 먼저 여세요'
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
    <button aria-pressed={on} disabled={!streamer.available} aria-label={on ? 'TouchDesigner로 보내기 멈추기' : 'TouchDesigner로 계속 보내기'} title="고른 값을 같은 PC의 TouchDesigner로 계속 보내요 · OSC · 127.0.0.1:7401"
      onClick={() => (on ? streamer.stop() : streamer.start())}>{on ? '■ 멈추기' : '▶ 보내기'}</button>
    <small role="status" aria-live="off" aria-label="내보내기 상태">{describe(status)}</small>
    {streamer.multi && <ChannelPicker streamer={streamer} />}
  </div>
}

/** 3단계: 무엇을 보낼지 고르기. 채널마다 TD /cw_probe 안의 같은 이름 CHOP으로 들어간다(설치 스크립트가 만듦). */
function ChannelPicker({ streamer }: { streamer: MotionStreamer }) {
  const channels = useSyncExternalStore(streamer.subscribe, streamer.getChannels)
  // STREAM-FOLD-01: 고르기 칸은 접어 둠 — 펼친 채로 결과 화면 왼쪽을 덮어 3D 장면의 물체를 누를 수 없었음(TRACE-01 진짜 종단에서 드러남)
  return <details className="stream-pick"><summary title="TouchDesigner로 보낼 값 고르기">보낼 값 · {channels.map((c) => SHORT[c]?.name ?? c).join(', ')}</summary><fieldset className="stream-channels" aria-label="TouchDesigner로 보낼 것">
    <legend>보낼 값</legend>
    {SIGNAL_ORDER.map((c) => <label key={c} className="stream-chip" title={`${SIGNAL_CHANNELS[c].label} · ${SIGNAL_CHANNELS[c].address}`}>
      <input type="checkbox" aria-label={`${SIGNAL_CHANNELS[c].label} ${SIGNAL_CHANNELS[c].address}`} checked={channels.includes(c)} disabled={channels.length === 1 && channels[0] === c}
        onChange={(e) => streamer.setChannels(e.target.checked ? [...channels, c] : channels.filter((x) => x !== c))} />
      {SHORT[c]?.name ?? SIGNAL_CHANNELS[c].label}
    </label>)}
  </fieldset></details>
}
