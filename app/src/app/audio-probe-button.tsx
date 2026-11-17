import { useEffect, useState } from 'react'
import { runAudioProbe, runHotplugWatch } from './audio-probe-run.ts'
import { musicTransport } from './music-shared.ts'

/**
 * AUDIO-KIT-01: 실기기 시험 기록(CW_DEVICE_LOG)이 켜진 실행본에서만 보이는 '오디오 장치 측정' — 보통 실행에서는 안 보임(창작 화면에 시험 단추를 늘리지 않음).
 * 순서·판정은 docs/working/AUDIO_KIT_20261117.md · tools/audio-verdict.ts.
 */
export function AudioProbeButton() {
  const b = window.creativeConnections
  const [on, setOn] = useState(false)
  const [busy, setBusy] = useState(false)
  const [text, setText] = useState('')
  const [minutes, setMinutes] = useState(10)
  useEffect(() => { let live = true; void b?.deviceNote?.({ ping: true }).then((r) => { if (live) setOn(!!r?.logged) }, () => undefined); return () => { live = false } }, [b])
  if (!on || !b?.deviceNote) return null
  const io = { transport: musicTransport, note: (x: object) => b.deviceNote!(x), status: setText }
  const go = async (f: () => Promise<string>) => { setBusy(true); try { setText(await f()) } finally { setBusy(false) } }
  return <div className="control-row device-probe" role="group" aria-label="오디오 장치 측정">
    <span>실기기 시험(CW_DEVICE_LOG)</span>
    <label>재생 분 <input type="number" min={0.1} step={0.1} value={minutes} onChange={(e) => setMinutes(Math.max(0.1, Number(e.target.value) || 0.1))} aria-label="측정 재생 시간(분)" style={{ width: '4em' }} /></label>
    <button disabled={busy} onClick={() => void go(async () => { const r = await runAudioProbe(io, { playMinutes: minutes }); return r.ok ? `오디오 장치 측정 끝 · ${r.phases.join('·')}` : `오디오 장치 측정 실패: ${r.failed}` })}
      title="예시 음악을 실제 오디오 장치로 재생하며 지연 보고값·시계 짝·놓침·메모리·적용 샘플·부하·폭주를 재고 시험 기록에 남겨요(사용자 작품은 바꾸지 않음)">오디오 장치 측정</button>
    <button disabled={busy} onClick={() => void go(async () => { const r = await runHotplugWatch(io, 60); return `뽑기·다시 꽂기 기록 끝 · 바뀜 ${r.changes}번` })}
      title="60초 동안 장치를 뽑았다가 다시 꽂으면 장치 수·소리 상태 바뀜을 기록해요(장치 이름은 남기지 않음)">뽑기·다시 꽂기 기다림(60초)</button>
    {text && <span className="muted" role="status" aria-label="오디오 장치 측정 진행">{text}</span>}
  </div>
}
