/**
 * D3 마이크 모드(명세 D3 2절 "공통 입력 노드에서 모드 선택 · 기본 OFF") — 기존 Pd 소리 입력 칸(pd-io-box) 안의 한 줄(새 패널 없음).
 * 작품에 남는 것: 모드(Feature/Live/Capture)·Capture 녹음 자산 — 실행 취소 한 칸. 남지 않는 것(런타임 권한): 마이크 켜기 · Live 길 · 모니터링 · 녹음 중.
 * 모드를 바꿔도(실행 취소로 돌아와도) 권한은 켜지지 않는다 — 사람이 단추를 눌러야.
 */
import { useState, useSyncExternalStore } from 'react'
import { micDevice } from './mic-device.ts'
import type { MusicApi } from './music-shared.ts'
import type { MicMode } from '../model/music-mic.ts'
import { dropCapture, keepCapture } from './mic-capture.ts'
import { isDroppedSample, sampleStore } from './music-sample-store.ts'

const snap = () => `${micDevice.on}|${micDevice.live}|${micDevice.monitor}|${micDevice.capturing}|${micDevice.captureSeconds}`
const MODE_LABEL: Record<MicMode, string> = { feature: 'Feature — 세기·음높이 숫자만', live: 'Live — 원음을 이 앱 Pd로(저장 없음)', capture: 'Capture — Live + 내가 누른 녹음만 로컬 자산' }

export function MicMode({ api }: { api: MusicApi }) {
  useSyncExternalStore(micDevice.subscribe, snap)
  useSyncExternalStore(sampleStore.subscribe, sampleStore.version)
  const mode = api.music.mic?.mode, rec = api.music.mic?.rec
  const recAsset = rec ? api.music.assets.find((a) => a.id === rec.asset) : undefined, recGone = !!recAsset?.file && isDroppedSample(recAsset.file.sha256)
  const [askDrop, setAskDrop] = useState(false)
  const setMode = (m: MicMode | 'off') => {
    if (m !== 'live' && m !== 'capture') micDevice.setLive(false) // 모드를 내리면 길·모니터링도 닫음(권한을 넓히는 쪽은 늘 단추로만)
    api.apply((x) => { if (m === 'off') { if (!x.mic) return x; if (!x.mic.rec) { const { mic: _m, ...rest } = x; return rest } return { ...x, mic: { ...x.mic, mode: 'feature' } } } return { ...x, mic: { channels: 2, ...x.mic, mode: m } } }, `마이크 모드 ${m}`)
  }
  const say = (r: { ok: true } | { ok: false; reason: string }) => { if (!r.ok) api.notify(r.reason) }
  const capture = () => {
    if (micDevice.capturing) { void micDevice.stopCapture().then((r) => keepCapture(api, r)).then((t) => api.notify(t)); return }
    say(micDevice.startCapture((p) => { void p.then((r) => keepCapture(api, r)).then((t) => api.notify(t)) }))
  }
  return <div role="group" aria-label="마이크 입력 모드" className="mic-mode">
    <label>마이크 <select aria-label="마이크 모드" value={mode ?? 'off'} onChange={(e) => setMode(e.target.value as MicMode | 'off')}>
      <option value="off">끔(기본)</option>{(['feature', 'live', 'capture'] as MicMode[]).map((m) => <option key={m} value={m}>{MODE_LABEL[m]}</option>)}
    </select></label>
    {mode && <>
      {' '}<button onClick={() => { if (micDevice.on) micDevice.stop(); else void micDevice.connect().then(say) }} disabled={!micDevice.supported && !micDevice.fake} aria-pressed={micDevice.on}>{micDevice.on ? '마이크 끄기' : '마이크 켜기(권한)'}</button>
      {(mode === 'live' || mode === 'capture') && <>
        {' '}<button aria-pressed={micDevice.live} disabled={!micDevice.on} onClick={() => say(micDevice.setLive(!micDevice.live))} title="원음을 이 앱 안 Pd [adc~](원천 '마이크 Live')로만 — 저장·전송 없음">{micDevice.live ? 'Live 닫기' : 'Live 열기(원음 → 앱 Pd)'}</button>
        {' '}<button aria-pressed={micDevice.monitor} disabled={!micDevice.live} onClick={() => say(micDevice.setMonitor(!micDevice.monitor))} title="허락 전에는 마이크가 닿는 트랙(바로·사이 트랙을 거쳐)이 스피커로 나가지 않아요">{micDevice.monitor ? '모니터링 거두기' : '모니터링 허락(스피커로)'}</button>
      </>}
      {mode === 'capture' && <>{' '}<button aria-pressed={micDevice.capturing} disabled={!micDevice.live} onClick={capture}>{micDevice.capturing ? `녹음 멈추고 남기기 ${micDevice.captureSeconds.toFixed(1)}초` : '● 마이크 녹음(로컬 자산)'}</button></>}
      {rec && recAsset && !recGone && <>{' '}<button onClick={() => setAskDrop(true)} disabled={micDevice.capturing}>녹음 지우기</button></>}
      {askDrop && rec && <span role="alertdialog" aria-label="마이크 녹음 지우기" className="mic-drop-ask"> 이 녹음(마이크 원음)을 앱 데이터에서도 지워요 — 되돌릴 수 없고, 옛 판·자동 저장을 열어도 되살아나지 않아요.{' '}
        <button onClick={() => { setAskDrop(false); void dropCapture(api, rec.asset).then((t) => api.notify(t)) }}>지우기</button>{' '}<button onClick={() => setAskDrop(false)}>취소</button></span>}
      <span className="muted" role="status" aria-label="마이크 상태"> · {!micDevice.on ? '꺼짐(작품을 열거나 실행 취소해도 켜지지 않아요)' : micDevice.live ? `Live 열림${micDevice.monitor ? ' · 모니터링 허락됨' : ' · 스피커로는 안 나감'}` : '켜짐 — 숫자만'}{rec ? (recGone ? ' · 지운 녹음(소리 없음 — 되살리지 않음)' : ` · 녹음 자산 ${(rec.frames / rec.sampleRate).toFixed(1)}초(시작 ${rec.beat0.toFixed(2)}박)`) : ''}</span>
    </>}
  </div>
}
