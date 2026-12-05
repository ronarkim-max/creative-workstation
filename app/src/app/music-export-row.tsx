/**
 * FX-06 음악 내보내기 줄(음악 편집 ⋯ 칸 안 — 새 패널 없음): WAV(섞은 것 + 이벤트 로그) · 스템(들리는 트랙마다 WAV — ZIP 하나로 내려받기 한 번) · 형식 · 진행·취소.
 * 계산은 일꾼 스레드(music-export.ts — 같은 renderMusic, 결과 비트 같음). 예전 exportWav(music-editor.tsx)의 파일 이름·이벤트 로그·알림 글은 그대로.
 */
import { micLiveIn, micToRecorded } from '../loop/music-live-inputs.ts'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Circle, Download, Square, X } from 'lucide-react'
import { WAV_FORMATS } from '../loop/music-wav.ts'
import { fmtDb } from '../loop/loudness.ts'
import type { MusicRenderOptions } from '../loop/music-render.ts'
import type { PlayMusic } from '../loop/music-player.ts'
import { audibleTracks } from '../loop/music-stem.ts'
import { ExportCancelled, encodeRecorded, exportMusic, type ExportProgress, type ExportRun } from './music-export.ts'
import { musicRecorder, type Recording } from './music-record.ts'

export interface ExportSpec { music: PlayMusic; opts: Omit<MusicRenderOptions, 'files' | 'pdSends'>; what: string; name: string
  /** FX-12: 실시간에만 소리를 바꾸는 연결(loop/music-live-inputs.ts) — 오프라인 내보내기에는 빠짐을 알림 */
  live?: string[] }
export interface MusicExportState { busy: { kind: 'wav' | 'stems'; p: ExportProgress | null } | null; start: (kind: 'wav' | 'stems', spec: ExportSpec) => void; cancel: () => void }

export function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
/** 파일 이름에 못 쓰는 글자(Windows·Chrome — 예: 예제 이름의 ':')는 '_'로 — 그대로 두면 브라우저가 이름을 버리고 'download'로 받음 */
export const fileSafe = (s: string) => s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim().slice(0, 120) || '음악'
/** FX-12: 오프라인 내보내기는 같은 작품을 다시 계산 — 실시간 연결 값은 안 들어감(정직하게) */
const liveNote = (spec: ExportSpec) => (spec.live?.length ? ` · ⚠ 실시간 연결 값(${spec.live.join(' · ')})은 빠진 소리예요 — 들은 그대로는 ● 녹음` : '')
const pct = (p: ExportProgress | null) => (p && p.total ? Math.floor(((p.job + p.done / p.total) / p.jobs) * 100) : 0)

export function useMusicExport(notify: (s: string) => void, wavFormat: string): MusicExportState {
  const [busy, setBusy] = useState<MusicExportState['busy']>(null)
  const run = useRef<ExportRun | null>(null), live = useRef(true)
  useEffect(() => { live.current = true; return () => { live.current = false; run.current?.cancel() } }, []) // 화면을 닫으면 내보내기도 멈춤(스레드 끝냄)
  const start = (kind: 'wav' | 'stems', spec: ExportSpec) => {
    if (run.current) return
    const fmt = WAV_FORMATS.find((f) => f.id === wavFormat) ?? WAV_FORMATS[0]!
    const stems = kind === 'stems' ? audibleTracks(spec.music) : []
    if (kind === 'stems' && !stems.length) { notify('들리는 트랙이 없어요(뮤트·솔로를 확인하세요)'); return }
    setBusy({ kind, p: null })
    spec = { ...spec, name: fileSafe(spec.name) }
    const stemNames = Object.fromEntries(spec.music.tracks.map((t) => [t.id, t.name]))
    const r = exportMusic(spec.music, spec.opts, { mix: kind === 'wav', stems, encode: { format: fmt.format, name: spec.name, stemNames }, onProgress: (p) => { if (live.current) setBusy({ kind, p }) } })
    run.current = r
    // 내려받기 전에 알림: 실시간 연결 값이 빠짐 · 스레드가 없으면 마지막 파일 쓰기 동안 취소·진행이 멈춤(검토 2차)
    { const pre = [...(spec.live?.length ? [`⚠ 실시간 연결 값(${spec.live.join(' · ')})이 없는 소리로 그려요(같은 작품을 다시 계산) — 들은 그대로 남기려면 재생 중 ● 녹음`] : []), ...(r.where === 'main' ? ['스레드 없이 화면 줄에서 그려요 — 마지막 파일 쓰기 동안은 취소·진행이 멈춰요'] : [])]; if (pre.length) notify(pre.join(' · ')) }
    r.promise.then(({ out }) => {
      if (!live.current) return // 화면을 닫은 뒤 늦게 끝난 결과는 내려받지 않음(닫을 때 취소함)
      if (!out) throw new Error('파일을 못 만들었어요')
      for (const f of out.files) download(new Blob([f.bytes as unknown as BlobPart], { type: f.name.endsWith('.wav') ? 'audio/wav' : f.name.endsWith('.zip') ? 'application/zip' : 'application/json' }), f.name)
      const x = out.summary
      if (kind === 'wav') notify(`WAV 내보냄 · ${fmt.label} · ${spec.what} ${x.seconds.toFixed(2)}초 · 음 ${x.notes}개 · 통합 ${fmtDb(x.lufs)} LUFS · 트루피크 ${fmtDb(x.truePeakDb)} dBTP(근사)${x.clipped ? ` · 클립 ${x.clipped}` : ''}${x.wavClipped ? ` · 넘친 샘플 ${x.wavClipped}` : ''}${x.missing ? ` · 없는 샘플 ${x.missing}개(소리 없음)` : ''}${r.where === 'main' ? ' · 화면 줄에서 그림(스레드 없음)' : ''}${liveNote(spec)}`)
      else notify(`스템 ${x.count}개 내보냄(ZIP 하나) · ${fmt.label} · ${spec.what} — 트랙마다 그 트랙만 솔로(센드 리턴·마스터 포함 · 리미터가 따로 걸려 스템의 합은 섞은 것과 조금 다를 수 있음)${liveNote(spec)}`)
    }).catch((e: unknown) => { if (live.current) notify(e instanceof ExportCancelled ? '내보내기를 취소했어요 — 파일을 만들지 않았어요' : `내보내기 실패: ${e instanceof Error ? e.message : String(e)}`) }) // 성공 처리 안에서 던진 것도 여기로(검토 11-26)
      .finally(() => { run.current = null; if (live.current) setBusy(null) })
  }
  return { busy, start, cancel: () => run.current?.cancel() }
}

/** 진행 표시 + 취소(⋯ 칸이 닫혀도 보이게 음악 막대에) */
export function ExportBusy({ x }: { x: MusicExportState }) {
  if (!x.busy) return null
  const n = pct(x.busy.p)
  return <span className="music-export-busy" role="status" aria-label="내보내기 진행">{x.busy.kind === 'stems' ? '스템' : 'WAV'} {x.busy.p?.phase === 'write' ? `파일 쓰는 중${x.busy.p.where === 'main' ? '(화면 줄 — 끝날 때까지 취소 안 됨)' : ''}` : `내보내는 중 ${n}%`}{x.busy.p && x.busy.p.jobs > 1 ? ` (${x.busy.p.job + 1}/${x.busy.p.jobs})` : ''}
    <progress max={100} value={n} aria-label="내보내기 진행률" /><button className="music-mini" aria-label="내보내기 취소" title="내보내기 취소" onClick={x.cancel}><X aria-hidden="true" size={12} /></button></span>
}

export function ExportButtons({ x, spec, disabled }: { x: MusicExportState; spec: () => ExportSpec; disabled: boolean }) {
  // D3-T06: 기록 안 된 마이크 Live 입력이 있으면 내보내기 전에 고름 — 녹음 자산으로(있으면) · 명시적 무음 · 취소
  const [ask, setAsk] = useState<'wav' | 'stems' | null>(null)
  const go = (k: 'wav' | 'stems') => { const s = spec(); if (micLiveIn(s.music)) setAsk(k); else x.start(k, s) }
  const pick = (how: 'rec' | 'silent') => { const k = ask!, s = spec(); setAsk(null); const m = how === 'rec' ? micToRecorded(s.music) : s.music; if (m) x.start(k, { ...s, music: m, ...(how === 'rec' ? { live: s.live?.filter((l) => !l.startsWith('마이크 Live')) ?? [] } : {}) }) }
  return <>
    <button onClick={() => go('wav')} disabled={disabled || !!x.busy} aria-label="WAV 내보내기"><Download aria-hidden="true" size={13} strokeWidth={1.7} /> WAV</button>
    <button onClick={() => go('stems')} disabled={disabled || !!x.busy} aria-label="스템 내보내기" title="들리는 트랙마다 WAV 하나를 ZIP 하나로(그 트랙만 솔로 — 같은 엔진·같은 마스터)">Stems</button>
    {ask && <span role="alertdialog" aria-label="마이크 입력 내보내기" className="music-warn">마이크 Live 입력은 기록되지 않아 WAV에서 다시 낼 수 없어요 —{' '}
      <button disabled={!micToRecorded(spec().music)} onClick={() => pick('rec')} title="작품은 그대로 · 이 내보내기만 Pd 입력 '마이크 Live'를 Capture 녹음 자산으로">녹음 자산으로{micToRecorded(spec().music) ? '' : '(녹음 없음)'}</button>
      <button onClick={() => pick('silent')}>무음으로 내보내기</button>
      <button onClick={() => setAsk(null)}>취소</button></span>}
  </>
}

/**
 * FX-12 들은 그대로 녹음(내보내기 줄의 한 단추 — 새 패널 없음): 재생 중 누르면 처리기 마스터 출력을 녹음, 다시 누르거나 재생을 멈추면 WAV로.
 */
export function useMusicRecord(notify: (s: string) => void, wavFormat: string, name: () => string) {
  const view = useSyncExternalStore(musicRecorder.subscribe, musicRecorder.getView)
  const save = (p: Promise<Recording>) => {
    const fmt = WAV_FORMATS.find((f) => f.id === wavFormat) ?? WAV_FORMATS[0]!
    void p.then(async (r) => {
      if (!r.L.length) { notify('녹음한 소리가 없어요'); return }
      const secs = r.L.length / r.sampleRate, dropped = r.dropped
      const out = await encodeRecorded(r.L, r.R, r.sampleRate, { format: fmt.format, name: fileSafe(name()), stemNames: {} })
      for (const f of out.files) download(new Blob([f.bytes as unknown as BlobPart], { type: 'audio/wav' }), f.name)
      notify(`녹음 WAV 내보냄(들은 그대로 — 처리기 마스터 출력, 실시간 연결 값 포함 · 듣기 볼륨 앞) · ${fmt.label} · ${secs.toFixed(2)}초 · 통합 ${fmtDb(out.summary.lufs)} LUFS · 트루피크 ${fmtDb(out.summary.truePeakDb)} dBTP(근사)${dropped > 0 ? ` · ⚠ 화면이 늦어 ${dropped}프레임을 못 받았어요(그 자리는 빠짐)` : ''}${r.ended === 'timeout' ? ' · ⚠ 처리기 끝 알림이 없어 받은 데까지(못 받은 프레임 수는 모름)' : ''}${out.summary.wavClipped ? ` · 넘친 샘플 ${out.summary.wavClipped}` : ''}`)
    }).catch((e: unknown) => notify(`녹음을 못 남겼어요(인코딩 실패): ${e instanceof Error ? e.message : String(e)}`))
  }
  return {
    on: view.on, seconds: view.seconds,
    toggle: () => {
      if (view.on) { save(musicRecorder.stop()); return }
      const r = musicRecorder.start(save)
      if (r === 'not-playing') notify('재생 중에 녹음해요 — 먼저 재생을 누르세요(녹음은 이 작품이 내는 소리 그대로)')
      else if (r === 'blocked') notify(musicRecorder.blockedWhy)
      else if (r === 'busy') notify('다른 녹음(마이크 Capture)이 처리기 녹음 칸을 쓰는 중이에요 — 그것을 멈춘 뒤 다시')
    },
  }
}
export function RecordButton({ rec }: { rec: ReturnType<typeof useMusicRecord> }) {
  return <button onClick={rec.toggle} aria-pressed={rec.on} aria-label={rec.on ? '녹음 멈추고 저장' : '들은 그대로 녹음'} title="재생 중 이 작품이 실제로 낸 소리(실시간 연결 값 포함)를 그대로 WAV로 — WAV 단추는 같은 작품을 다시 계산(연결 값 없음)">{rec.on ? <><Square aria-hidden="true" size={11} fill="currentColor" /> 녹음 {rec.seconds.toFixed(1)}초</> : <><Circle aria-hidden="true" size={11} fill="currentColor" /> 녹음</>}</button>
}
