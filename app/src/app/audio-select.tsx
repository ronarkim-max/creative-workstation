/**
 * PK-08 결과 화면의 "소리 고르기": 방금 실제로 나간 소리(고리 버퍼, 섞기 전 목소리별 탭)를 펼쳐 **이 순간·이 대역**을 끌어 고른다.
 *  - 평소엔 단추 하나만(RESULT-TIMELINE-01 "평소엔 숨김, 필요할 때 나타남") — 누르면 그 순간까지의 소리를 **잡아 둔 채**(CAP-01: 잡은 것 안에서 좁히기)
 *    파형(시간만) · 스펙트로그램(시간 × 주파수, 스펙트럼 브러시)을 보여 준다. 끌면 고름. 숫자 칸으로 샘플·Hz를 정확히 고칠 수도 있음(직접 정밀 편집).
 *  - 답: 누가 그 소리를 냈나(몫·근거 등급·왜) · 겹침/모름 이유 · 갑작스런 변화(샘플) · 끊김 · 결과 시계 대응(잰 것) · 리미터.
 *  - 후보마다: "규칙 열기"(구조 화면의 그 노드) · "이것만 듣기" · "뜯기"(기존 라이브러리 항목 — 그다음 꽂기·조각 작업대 잇기는 기존 그대로).
 * 결과 화면에 붙이는 자리(App.tsx·result-stage.tsx)는 총괄 소유 → docs/working/parallel/requests/PK-08-mount.md.
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import type { Project } from '../model/types.ts'
import type { FmVoice } from './audio-engine.ts'
import type { LibraryItem } from '../loop/library.ts'
import type { AudioWindow } from '../loop/selection-contract.ts'
import { aiEvidence } from './ai-evidence.ts'
import { TAP_HEARD, tapStoreFor, tapStoreOf, audioTearItem, hzAtY, overview, sampleAtX, selectAudio, spectrogram, voiceRule, windowLabel, xAtSample, yAtHz, type AudioSelection } from '../loop/audio-selection.ts'

const EVIDENCE: Record<string, string> = { RUNTIME_OBSERVED: '관찰', SOURCE_VERIFIED: '코드 확인', HYPOTHESIS: '가설(추정)', EXPERIMENT_SUPPORTED: '실험 지지', RECONSTRUCTED: '재구성', UNAVAILABLE: '모름' }
const WIDTH = 720, WAVE_H = 56, SPEC_H = 150, COLS = 240, ROWS = 64

/** TAP-HONEST: 탭(기록기)이 못 켜졌으면 "소리 노드가 이어져 있나요?"라고 엉뚱하게 묻지 않고 그 이유를 말한다 */
const tapFailed = (t: string | undefined) => typeof t === 'string' && t !== 'ready' && t !== 'not-started'

interface Snap { from: number; to: number; pcm: Float32Array; source: string }

export function AudioSelect({ voice, project, revision, onShowNode, onTorn }: {
  voice: FmVoice
  project: Project
  revision: number
  /** 구조 화면에서 그 노드를 열기 */
  onShowNode?: (nodeId: string) => void
  /** 뜯은 항목(라이브러리에 넣기는 부르는 쪽 — 기존 library.add) */
  onTorn?: (item: LibraryItem, notes: string[]) => void
}) {
  const store = useMemo(() => tapStoreOf(voice), [voice])
  useEffect(() => { tapStoreFor(voice) }, [voice])
  useSyncExternalStore(store.subscribe, store.getVersion)
  const audioState = useSyncExternalStore(voice.subscribe, voice.getState)
  const [open, setOpen] = useState(false)
  const [snap, setSnap] = useState<Snap | null>(null)
  const [win, setWin] = useState<AudioWindow | null>(null)
  const [result, setResult] = useState<AudioSelection | null>(null)
  const [message, setMessage] = useState('')

  const take = () => {
    const end = store.latestFrame(), start = store.earliestFrame()
    if (end === null || start === null || !store.sampleRate) { setSnap(null); setMessage(audioState !== 'on' ? '소리를 켜고 흐른 소리만 고를 수 있어요(소리 켜기)' : tapFailed(voice.tapEngine) ? `소리를 기록하지 못하고 있어요 — ${voice.tapEngine}` : '아직 기록된 소리가 없어요 — 결과의 소리 입력에 소리 노드가 이어져 있나요?'); return }
    const heard = store.rings.get(TAP_HEARD)
    let pcm: Float32Array, source: string
    if (heard && heard.end !== null) { pcm = heard.read(start, end).pcm; source = '들린 소리(리미터 뒤)' }
    else { pcm = new Float32Array(end - start); for (const id of store.voiceIds()) { const r = store.rings.get(id)!.read(start, end).pcm; for (let i = 0; i < pcm.length; i++) pcm[i] = pcm[i]! + r[i]! } source = '목소리 합(리미터 앞)' }
    setSnap({ from: start, to: end, pcm, source }); setMessage('')
  }
  const show = () => { const next = !open; setOpen(next); if (next) { take(); setResult(null); setWin(null); aiEvidence.setAudioSelection(null) } }
  const run = (w: AudioWindow) => { setWin(w); const sel = selectAudio(store, w, (id) => voiceRule(project, id)); setResult(sel); aiEvidence.setAudioSelection(sel) } // PK-12: 고른 구간이 AI 증거가 됨(닫아도 남김)

  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [open])

  const hasAudio = store.latestFrame() !== null
  if (audioState === 'unavailable') return null
  return <span className="audio-select" data-testid="audio-select">
    <button aria-pressed={open} onClick={show} disabled={!hasAudio && audioState !== 'on'} title="방금 실제로 나간 소리에서 이 순간·이 대역을 골라 누가 냈는지 보기 · 규칙 열기 · 뜯기 (Esc 닫기)">소리 고르기</button>
    {open && createPortal(<section role="dialog" aria-label="소리 고르기" className="audio-select-panel" style={{ position: 'fixed', zIndex: 60, left: 16, right: 16, bottom: 72, maxHeight: 'calc(100vh - 120px)', overflow: 'auto', margin: '0 auto', maxWidth: WIDTH + 32, background: 'var(--panel, #15171c)', color: 'var(--text, #e8e8e8)', border: '1px solid var(--line, #333)', borderRadius: 8, padding: 12, boxShadow: '0 8px 24px rgba(0,0,0,.4)' }} onContextMenu={(e) => e.stopPropagation()}>
      <header style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
        <strong>소리 고르기</strong>
        {snap && <small className="muted">잡아 둔 {((snap.to - snap.from) / store.sampleRate).toFixed(1)}초 · {snap.source} · 시계 {store.clockId} · 장치 {store.deviceState}</small>}
        <span style={{ flex: 1 }} />
        <button onClick={() => { take(); setResult(null); setWin(null) }} title="지금까지 나간 소리로 다시 잡기">지금으로</button>
        <button onClick={() => setOpen(false)} aria-label="닫기">닫기</button>
      </header>
      {message && <p role="status">{message}</p>}
      {snap && <Picker snap={snap} sampleRate={store.sampleRate} clockId={store.clockId} win={win} result={result} onPick={run} />}
      {snap && <WindowFields key={win ? `${win.startSample}-${win.endSample}-${win.fMin}-${win.fMax}` : 'none'} win={win} snap={snap} sampleRate={store.sampleRate} clockId={store.clockId} onPick={run} />}
      {result && <Answer result={result} project={project} voice={voice} onShowNode={onShowNode} onTear={(id) => {
        const t = audioTearItem(project, revision, store, result, id)
        if ('error' in t) setMessage(t.error); else { onTorn?.(t.item, t.notes); setMessage(`뜯었어요 · ${t.item.name} — 라이브러리에서 다른 소리·물체에 꽂거나, 조각 작업대에서 규칙을 다른 소리의 입력에 이을 수 있어요`) }
      }} />}
    </section>, document.body)}
  </span>
}

/** 파형(시간만 고르기) + 스펙트로그램(시간 × 주파수 고르기). 끌기 = 고르기 */
function Picker({ snap, sampleRate, clockId, win, result, onPick }: { snap: Snap; sampleRate: number; clockId: string; win: AudioWindow | null; result: AudioSelection | null; onPick: (w: AudioWindow) => void }) {
  const wave = useRef<HTMLCanvasElement>(null), spec = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{ kind: 'wave' | 'spec'; x0: number; y0: number; x1: number; y1: number } | null>(null)
  const [, redraw] = useState(0)
  const ov = useMemo(() => overview(snap.pcm, WIDTH), [snap])
  const sg = useMemo(() => spectrogram(snap.pcm, sampleRate, COLS, ROWS), [snap, sampleRate])
  useEffect(() => {
    const w = wave.current?.getContext('2d'), s = spec.current?.getContext('2d')
    if (w) {
      w.clearRect(0, 0, WIDTH, WAVE_H); w.fillStyle = '#7fb6ff'
      for (let x = 0; x < WIDTH; x++) { const lo = (1 - ov.max[x]!) * WAVE_H / 2, hi = (1 - ov.min[x]!) * WAVE_H / 2; w.fillRect(x, lo, 1, Math.max(1, hi - lo)) }
    }
    if (s) {
      const img = s.createImageData(COLS, ROWS)
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const v = Math.max(0, Math.min(1, (sg[r * COLS + c]! + 90) / 90)), i = (r * COLS + c) * 4; img.data[i] = 255 * v; img.data[i + 1] = 180 * v * v; img.data[i + 2] = 90 + 120 * (1 - v); img.data[i + 3] = 255 }
      const tmp = document.createElement('canvas'); tmp.width = COLS; tmp.height = ROWS; tmp.getContext('2d')?.putImageData(img, 0, 0)
      s.imageSmoothingEnabled = false; s.clearRect(0, 0, WIDTH, SPEC_H); s.drawImage(tmp, 0, 0, WIDTH, SPEC_H)
    }
    for (const [ctx, h, isSpec] of [[w, WAVE_H, false], [s, SPEC_H, true]] as const) {
      if (!ctx) continue
      const d = drag.current
      const box = d ? { x0: Math.min(d.x0, d.x1), x1: Math.max(d.x0, d.x1), y0: d.kind === 'spec' && isSpec ? Math.min(d.y0, d.y1) : 0, y1: d.kind === 'spec' && isSpec ? Math.max(d.y0, d.y1) : h }
        : win ? { x0: xAtSample(win.startSample, WIDTH, snap.from, snap.to), x1: xAtSample(win.endSample, WIDTH, snap.from, snap.to), y0: isSpec && win.fMax !== undefined ? yAtHz(win.fMax, h, sampleRate) : 0, y1: isSpec && win.fMin !== undefined ? yAtHz(win.fMin, h, sampleRate) : h } : null
      if (box) { ctx.strokeStyle = '#ffd25a'; ctx.lineWidth = 1.5; ctx.strokeRect(box.x0, box.y0, Math.max(1, box.x1 - box.x0), box.y1 - box.y0); ctx.fillStyle = 'rgba(255,210,90,.12)'; ctx.fillRect(box.x0, box.y0, Math.max(1, box.x1 - box.x0), box.y1 - box.y0) }
      if (result) { ctx.fillStyle = '#ff6b6b'; for (const e of result.events) ctx.fillRect(xAtSample(e.frame, WIDTH, snap.from, snap.to), 0, 1, h) }
    }
  })
  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => { const r = e.currentTarget.getBoundingClientRect(); return { x: ((e.clientX - r.left) / Math.max(1, r.width)) * WIDTH, y: ((e.clientY - r.top) / Math.max(1, r.height)) * (e.currentTarget === spec.current ? SPEC_H : WAVE_H) } }
  const down = (kind: 'wave' | 'spec') => (e: React.PointerEvent<HTMLCanvasElement>) => { const p = pos(e); drag.current = { kind, x0: p.x, y0: p.y, x1: p.x, y1: p.y }; e.currentTarget.setPointerCapture?.(e.pointerId); redraw((n) => n + 1) }
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => { if (!drag.current) return; const p = pos(e); drag.current.x1 = p.x; drag.current.y1 = p.y; redraw((n) => n + 1) }
  const up = () => {
    const d = drag.current; drag.current = null
    if (!d) return
    let a = sampleAtX(Math.min(d.x0, d.x1), WIDTH, snap.from, snap.to), b = sampleAtX(Math.max(d.x0, d.x1), WIDTH, snap.from, snap.to)
    if (b - a < 64) { const c = Math.round((a + b) / 2); a = Math.max(snap.from, c - 1024); b = Math.min(snap.to, c + 1024) } // 클릭 = 그 순간 ±1024샘플
    const band = d.kind === 'spec' && Math.abs(d.y1 - d.y0) > 3 ? { fMin: hzAtY(Math.max(d.y0, d.y1), SPEC_H, sampleRate), fMax: hzAtY(Math.min(d.y0, d.y1), SPEC_H, sampleRate) } : {}
    onPick({ clockId, sampleRate, startSample: a, endSample: b, ...band })
  }
  const style = { width: '100%', display: 'block', cursor: 'crosshair', touchAction: 'none' as const, background: '#0c0d10' }
  return <div style={{ margin: '8px 0' }}>
    <canvas ref={wave} width={WIDTH} height={WAVE_H} style={style} aria-label="파형 — 끌어서 시간 구간 고르기" data-testid="audio-select-wave" onPointerDown={down('wave')} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null }} />
    <canvas ref={spec} width={WIDTH} height={SPEC_H} style={{ ...style, marginTop: 2 }} aria-label="스펙트로그램 — 끌어서 시간 × 주파수 고르기(위 = 높은 소리)" data-testid="audio-select-spectrum" onPointerDown={down('spec')} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null }} />
    <small className="muted">끌면 고름(파형 = 시간만, 스펙트로그램 = 시간 × 주파수) · 클릭 = 그 순간 앞뒤 1024샘플 · 빨간 줄 = 갑작스런 변화</small>
  </div>
}

/** 숫자로 정확히 고치기(샘플·Hz) */
function WindowFields({ win, snap, sampleRate, clockId, onPick }: { win: AudioWindow | null; snap: Snap; sampleRate: number; clockId: string; onPick: (w: AudioWindow) => void }) {
  // 고른 구간이 바뀌면 부모가 key로 새로 그린다(칸 값 = 그 구간)
  const [v, setV] = useState(() => win ? { start: String(win.startSample), end: String(win.endSample), fMin: win.fMin !== undefined ? win.fMin.toFixed(0) : '', fMax: win.fMax !== undefined ? win.fMax.toFixed(0) : '' } : { start: '', end: '', fMin: '', fMax: '' })
  const num = (s: string) => (s.trim() === '' ? undefined : Number(s))
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const a = Math.round(num(v.start) ?? snap.from), b = Math.round(num(v.end) ?? snap.to), lo = num(v.fMin), hi = num(v.fMax)
    if (!Number.isFinite(a) || !Number.isFinite(b) || a >= b) return
    onPick({ clockId, sampleRate, startSample: a, endSample: b, ...(lo !== undefined && Number.isFinite(lo) ? { fMin: lo } : {}), ...(hi !== undefined && Number.isFinite(hi) ? { fMax: hi } : {}) })
  }
  const field = (k: keyof typeof v, label: string) => <label style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>{label}<input aria-label={label} inputMode="numeric" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} style={{ width: 92 }} /></label>
  return <form onSubmit={submit} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
    {field('start', '시작 샘플')}{field('end', '끝 샘플')}{field('fMin', '아래 Hz')}{field('fMax', '위 Hz')}
    <button type="submit">이 구간 고르기</button>
    <small className="muted">기록 {snap.from}–{snap.to} · {sampleRate}Hz</small>
  </form>
}

function Answer({ result, project, voice, onShowNode, onTear }: { result: AudioSelection; project: Project; voice: FmVoice; onShowNode?: (id: string) => void; onTear: (id: string) => void }) {
  const r = result.reply
  return <div aria-label="고른 소리의 원인" data-testid="audio-select-answer" style={{ marginTop: 8 }}>
    <p><strong>{windowLabel(result.window)}</strong>{result.resultTime && <small className="muted"> · 결과 시계 {result.resultTime.from.toFixed(2)}–{result.resultTime.to.toFixed(2)}초(±{(result.resultTime.uncertainty * 1000).toFixed(0)}ms, 잰 대응)</small>}</p>
    {r.unknown && <p role="status" data-testid="audio-select-unknown">모름: {r.unknown}</p>}
    {r.ambiguous && <p role="status" data-testid="audio-select-ambiguous">하나로 못 정함: {r.ambiguous}</p>}
    {r.candidates.length > 0 && <ol style={{ paddingLeft: 18, margin: 0 }}>
      {r.candidates.map((c) => {
        const id = c.nodeId ?? '', exists = !!project.composition.nodes[id], label = project.composition.nodes[id]?.label ?? id
        return <li key={id} data-testid="audio-select-candidate" data-node={id} style={{ marginBottom: 6 }}>
          <strong>{label}</strong> {c.weight !== undefined && <span>{Math.round(c.weight * 100)}%</span>} <small>[{EVIDENCE[c.evidence] ?? c.evidence}]</small>
          <div><small>{c.why}</small></div>
          <span style={{ display: 'inline-flex', gap: 6 }}>
            <button disabled={!exists || !onShowNode} onClick={() => onShowNode?.(id)} title="구조 화면에서 이 소리를 만드는 노드·식·값을 열어 직접 고치기">규칙 열기</button>
            <button aria-pressed={voice.solo === id} disabled={!exists} onClick={() => voice.setSolo(id)} title="이 소리만 들어요(다시 누르면 모두 — 작품은 안 바뀜)">이것만 듣기</button>
            <button disabled={!exists || c.evidence === 'HYPOTHESIS'} onClick={() => onTear(id)} title="이 구간에서 이 소리가 실제로 낸 세기 + 만드는 규칙을 라이브러리로(다른 소리에 꽂기·잇기)">뜯기</button>
          </span>
        </li>
      })}
    </ol>}
    {result.events.length > 0 && <p><small>갑작스런 변화: {result.events.slice(0, 6).map((e) => `${project.composition.nodes[e.voiceId]?.label ?? e.voiceId} @샘플 ${e.frame}(+${e.jumpDb.toFixed(0)}dB)`).join(' · ')}{result.events.length > 6 ? ` 외 ${result.events.length - 6}` : ''}</small></p>}
    {result.gaps.length > 0 && <p><small>끊김: {result.gaps.slice(0, 4).map((g) => `${g.from}–${g.to} ${g.why}`).join(' · ')}</small></p>}
    <p><small className="muted">대역 {result.band.fMin.toFixed(0)}~{result.band.fMax.toFixed(0)}Hz · 주파수 해상도 {result.band.resolutionHz.toFixed(1)}Hz(창 {result.band.windowSize}){result.heard?.lagSamples !== null && result.heard ? ` · 들린 소리는 목소리 합보다 ${result.heard.lagSamples}샘플 늦음(닮음 ${result.heard.correlation?.toFixed(3)})` : ''}{result.notes.length ? ` · ${result.notes.join(' · ')}` : ''}</small></p>
  </div>
}
