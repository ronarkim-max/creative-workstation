/**
 * RUE P1-io Pd 소리 입력·다채널(Pd 구조 칸 안): [adc~ 1..]마다 작품의 어느 트랙 소리를 받을지 · [dac~] 채널 수.
 * 작품 글에 남는다(MusicPd.ins · outs → 실행 취소 한 칸). 소리 길은 worklets/music-pd-io.ts(지연 정확히 64표본 · 실시간 = WAV).
 * ASSUMPTION PD-IO-UI: 원천 = 트랙 채널(L·R = 그 트랙 효과 줄 뒤 · 음량 앞, Pd 트랙은 [dac~ 3..]도) · 앱 그래프 소리(P1.5) · 마이크 Live·녹음(D3 — 모드가 Live·Capture일 때).
 */
import type { MusicTrack } from '../model/music.ts'
import { PD_APP_SOURCE, PD_IO_MAX, type MusicPd, type PdInput } from '../model/music-pd.ts'
import type { MusicApi } from './music-shared.ts'
import { PD_MIC_REC, PD_MIC_SOURCE } from '../model/music-mic.ts'
import { MicMode } from './mic-mode.tsx'

const chName = (c: number) => (c === 0 ? 'L' : c === 1 ? 'R' : `Pd ${c + 1}`)
/** 그 트랙이 내는 채널 수(Pd 트랙은 [dac~] 수, 나머지는 L·R) */
const chansOf = (t: MusicTrack) => (t.pd ? Math.max(2, t.pd.outs ?? 2) : 2)

export function PdIoBox({ api, track: t }: { api: MusicApi; track: MusicTrack & { pd: MusicPd } }) {
  const tracks = api.music.tracks
  const ins = t.pd.ins ?? [], outs = t.pd.outs ?? 2
  const set = (next: { ins?: PdInput[]; outs?: number }, what: string) => api.apply((m) => ({ ...m, tracks: m.tracks.map((x) => {
    if (x.id !== t.id || !x.pd) return x
    const pd: MusicPd = { ...x.pd, ...next }
    if (!pd.ins?.length) delete pd.ins
    if (pd.outs === undefined || pd.outs === 2) delete pd.outs
    return { ...x, pd }
  }) }), `${what} · ${t.name}`)
  const app = [0, 1].map((c) => ({ v: `${PD_APP_SOURCE}\u0000${c}`, label: `앱 그래프 소리 ${c ? 'R' : 'L'}(실시간만 — WAV는 조용)` })) // RUE P1.5: 같은 소리 장치가 된 뒤의 길
  const mic = api.music.mic?.mode === 'live' || api.music.mic?.mode === 'capture' ? [0, 1].map((c) => ({ v: `${PD_MIC_SOURCE}\u0000${c}`, label: `마이크 Live ${c ? 'R' : 'L'}(권한·Live일 때만 — 저장 없음 · WAV는 조용)` })) : [] // D3
  const micRec = api.music.mic?.rec ? [0, 1].map((c) => ({ v: `${PD_MIC_REC}\u0000${c}`, label: `마이크 녹음 ${c ? 'R' : 'L'}(Capture 자산 — 실시간 = WAV)` })) : []
  const opts = [...app, ...mic, ...micRec, ...tracks.flatMap((s) => Array.from({ length: chansOf(s) }, (_, c) => ({ v: `${s.id}\u0000${c}`, label: `${s.id === t.id ? '이 트랙' : s.name} ${chName(c)}` })))]
  return <div role="group" aria-label={`${t.name} Pd 소리 입력·출력`} className="pd-io">
    <p className="muted">소리 입력([adc~]) — 받은 소리는 <b>정확히 64표본</b>(Pd 블록 하나) 뒤 Pd에 닿아요 · 트랙 L·R는 그 트랙 효과 줄 뒤·음량 앞 · 마이크는 아래 모드에서(Live·Capture — 원음은 이 앱 Pd로만)</p>
    <MicMode api={api} />
    {ins.map((x, i) => {
      const isApp = x.track === PD_APP_SOURCE || x.track === PD_MIC_SOURCE || x.track === PD_MIC_REC, src = tracks.find((s) => s.id === x.track)
      return <div key={i}>
        <label>[adc~ {i + 1}] <select aria-label={`adc~ ${i + 1} 원천`} value={`${x.track}\u0000${x.ch}`} onChange={(e) => { const [track, ch] = e.target.value.split('\u0000'); set({ ins: ins.map((y, j) => (j === i ? { track: track!, ch: Number(ch) } : y)) }, `Pd 입력 ${i + 1}`) }}>
          {!src && !isApp && <option value={`${x.track}\u0000${x.ch}`}>(없는 트랙 — 조용함)</option>}
          {((src && x.ch >= chansOf(src)) || (isApp && x.ch > 1)) && <option value={`${x.track}\u0000${x.ch}`}>{src ? src.name : x.track === PD_APP_SOURCE ? '앱 그래프 소리' : '마이크'} {chName(x.ch)}(그 트랙에 없는 채널 — 조용함)</option>}
          {opts.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}
        </select></label>
        <button aria-label={`adc~ ${i + 1} 빼기`} onClick={() => set({ ins: ins.filter((_, j) => j !== i) }, `Pd 입력 ${i + 1} 뺌`)}>빼기</button>
      </div>
    })}
    <button disabled={ins.length >= PD_IO_MAX || !opts.length} onClick={() => set({ ins: [...ins, { track: tracks.find((s) => s.id !== t.id)?.id ?? t.id, ch: ins.length % 2 }] }, `Pd 입력 ${ins.length + 1} 더함`)}>입력 더하기</button>
    <label> · 출력 [dac~] 채널 <input aria-label={`${t.name} Pd 출력 채널 수`} type="number" min={2} max={PD_IO_MAX} value={outs}
      onChange={(e) => { const n = Math.round(Number(e.target.value)); if (Number.isInteger(n) && n >= 2 && n <= PD_IO_MAX && n !== outs) set({ outs: n }, `Pd 출력 ${n}채널`) }} /></label>
    {outs > 2 && <span className="muted"> — 1·2는 이 트랙 소리, 3..{outs}는 다른 Pd 트랙의 입력 원천으로만(믹서로 가지 않음)</span>}
  </div>
}
