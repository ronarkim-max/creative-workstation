import { OLD_TD_TEXT, TD_PASTE_LINE } from './td-paste-line.ts'
import { pictureChip } from './picture-chip.ts'
import { externalBlender } from '../loop/external-blender.ts'
import { appNotice } from './app-notice.ts'
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import type { LayerStyle } from '../loop/picture-mix.ts'
import { PictureMonitor } from '../loop/picture-monitor.ts'
import { frameMeta, type FrameMeta } from '../loop/blender-pick.ts'
import { structureStores, tdQualityStore, tdStructureStore, tdThumbStore, tdVersionsStore, tdViewStore } from '../loop/td-structure.ts'
import { PICTURE_NAMES, type PictureKey } from './picture-names.ts'
import './connections.ts'

type Status = 'unavailable' | 'starting' | 'waiting' | 'showing' | 'failed'

interface Source {
  key: PictureKey
  port: number
  start?: () => Promise<unknown>
  stop?: () => Promise<unknown>
  /** 프레임마다 decoded(그림)을, 풀 수 없으면 failed()를 부른다. 구독 해제 함수를 돌려준다. */
  listen?: (decoded: (bmp: ImageBitmap, receivedAt: number, frameId: number, meta?: FrameMeta) => void, failed: () => void, busy: () => boolean) => () => void
  /** 그림 말고 같이 받는 것(TD 구조·단계별 그림). */
  extra?: () => () => void
}

/** PORT-TOKEN-Q: 비밀 값 없이 붙으려던 연결을 막았을 때 한 번 알린다(같은 이유는 30초에 한 번) */
const refusedAt = new Map<string, number>()
export function refusedText(name: string, state: string): string | null {
  if (!state.startsWith('refused:')) return null
  const why = state.slice(8)
  if (why.startsWith('malformed')) return `${name}에서 온 메시지 모양이 틀려 그 연결을 끊었어요(${why}) — 다시 붙으면 이어져요`
  return why === 'old-script' || why === 'no-hello'
    ? (name === 'TouchDesigner' ? OLD_TD_TEXT : `${name} 다리 옛것 — Renat Table.exe 옆 BUILD-INFO.txt의 ${name} 줄을 Python 콘솔에 한 번 붙여 넣기`)
    : `${name} 포트로 비밀 값이 틀린 연결이 와서 받지 않았어요(지금 연결은 그대로) — Renat Table이 두 개(다른 폴더·다른 실행본) 켜져 있으면 값이 엇갈려요. 하나만 남기고 ${name}을(를) 다시 켜면 이어져요. 그래도 안 되면 다른 프로그램이 붙으려는 것일 수 있어요`
}
const noticeRefused = (name: string, state: string) => {
  const text = refusedText(name, state), now = Date.now()
  if (!text || now - (refusedAt.get(name + state) ?? 0) < 30_000) return
  refusedAt.set(name + state, now); appNotice(text)
}

/** PK-02: 짓기 중·뒤 그림 상태 한 줄(뭉뚱그린 '연결됨' 대신). null = 알릴 것 없음 */
export function pictureNoteText(name: string, state: string): string | null {
  if (state === 'picture:building') return `${name}에서 짓는 중 — 끝나면 새 장면의 그림이 들어와요`
  if (state === 'picture:recovering') return `${name} 짓기는 끝났는데 새 그림이 안 와서 그림을 다시 시작하는 중…`
  if (state.startsWith('picture:no-frames:')) return `${name} 그림이 안 와요 · ${state.slice('picture:no-frames:'.length)}`
  return null
}
/** 짓기 결과에 붙일 그림 한 줄 */
export function buildPictureText(p: { state: string; framesBefore: number; framesAfter: number; reason?: string } | undefined): string {
  if (!p) return ''
  if (p.state === 'ready') return ` · 새 그림 들어옴(장 ${p.framesBefore}→${p.framesAfter})`
  if (p.state === 'recovered') return ' · 새 그림이 안 와서 그림을 다시 시작했고 돌아왔어요'
  return ` · 새 그림이 안 와요: ${p.reason ?? p.state}`
}
/**
 * PK-02 §16.1-4: 프로그램 실행 · 다리 연결 · 새 장 도착 · 앱 표시를 따로(한 '연결됨' 배지로 뭉개지 않음).
 * 앱이 직접 아는 것만 '예/아니오'로, 모르는 것은 '모름'으로 — 연결이 없을 때 프로그램이 꺼졌는지 다리만 멈췄는지는 앱이 구별할 수 없다.
 * '새 장'은 Blender/TD가 만든 장이 앱에 **도착**한 것(만들었지만 못 온 장은 그 프로그램에 물어봐야 앎 — 그림 상태 묻기).
 */
export type StageState = 'yes' | 'no' | 'unknown'
export interface PictureStage { key: 'program' | 'bridge' | 'frames' | 'shown'; label: string; state: StageState; detail: string }
export interface LinkFacts {
  /** 다리(TCP)가 지금 이어져 있나 — 데스크톱의 'connected'/'waiting' 알림 */
  connected: boolean
  /** 이 연결에서 앱에 도착한 장 수(연결이 바뀌면 0부터) */
  received: number
  /** 마지막 장이 도착한 뒤 지난 ms(없으면 null) */
  sinceLastMs: number | null
  /** 앱이 실제로 그리고 있나(PictureMonitor) · 초당 그린 장 · 풀지 못한 장 · 다른 화면 뒤에 있나 */
  showing: boolean
  fps: number
  bad: number
  behind: boolean
}
export function pictureStages(name: string, f: LinkFacts): PictureStage[] {
  const secs = (ms: number) => `${(ms / 1000).toFixed(1)}초`
  const fresh = f.sinceLastMs !== null && f.sinceLastMs <= 1500
  return [
    f.connected
      ? { key: 'program', label: `${name} 실행`, state: 'yes', detail: '다리가 이어져 있어 실행 중임을 앎' }
      : { key: 'program', label: `${name} 실행`, state: 'unknown', detail: `모름 — 연결이 없으면 ${name}이(가) 꺼졌는지 다리 스크립트만 멈췄는지 앱이 구별하지 못해요` },
    f.connected
      ? { key: 'bridge', label: '다리 연결', state: 'yes', detail: '연결됨' }
      : { key: 'bridge', label: '다리 연결', state: 'no', detail: '연결 안 됨 — 기다리는 중' },
    !f.connected && f.received === 0
      ? { key: 'frames', label: '새 장', state: 'unknown', detail: '연결이 없어 알 수 없음' }
      : f.received === 0
        ? { key: 'frames', label: '새 장', state: 'no', detail: '연결됐지만 아직 한 장도 안 옴' }
        : fresh
          ? { key: 'frames', label: '새 장', state: 'yes', detail: `이 연결에서 ${f.received}장 도착 · 마지막 ${secs(f.sinceLastMs!)} 전` }
          : { key: 'frames', label: '새 장', state: 'no', detail: `${f.received}장 도착한 뒤 ${secs(f.sinceLastMs ?? 0)}째 새 장 없음` },
    f.showing
      ? { key: 'shown', label: '앱 표시', state: 'yes', detail: `초당 ${f.fps}장 그리는 중${f.behind ? ' · 다른 화면 뒤에 있음' : ''}` }
      : { key: 'shown', label: '앱 표시', state: 'no', detail: f.bad && fresh ? `도착했지만 그림으로 풀지 못함(깨진 장 ${f.bad})` : '안 보임' },
  ]
}
/** 비율 유지·잘라내지 않는 맞춤(contain): canvas(기기 px) 안에서 그림이 그려지는 영역. css = CSS px로(dpr로 나눔, 소수 둘째 자리) — PK-05 FrameManifest.view */
export function containView(canvasW: number, canvasH: number, frameW: number, frameH: number, dpr = 1) {
  const s = Math.min(canvasW / frameW, canvasH / frameH), w = frameW * s, h = frameH * s, x = (canvasW - w) / 2, y = (canvasH - h) / 2
  const css = (v: number) => Math.round((v / dpr) * 100) / 100
  return { device: { x, y, w, h }, css: { x: css(x), y: css(y), w: css(w), h: css(h) } }
}
const STAGE_MARK: Record<StageState, string> = { yes: '예', no: '아니오', unknown: '모름' }
/** 데스크톱 쪽 연결 알림·도착한 장 수(그림 받기와 상태 알림이 서로 다른 구독이라 여기서 모은다) */
const links = new Map<PictureKey, { connected: boolean; session: number; received: number; lastAt: number | null }>()
const linkOf = (key: PictureKey) => { let l = links.get(key); if (!l) { l = { connected: false, session: 0, received: 0, lastAt: null }; links.set(key, l) } return l }
const linkState = (key: PictureKey, state: string) => {
  const l = linkOf(key)
  if (state === 'connected') { l.connected = true; l.session += 1; l.received = 0; l.lastAt = null } else if (state === 'waiting') l.connected = false
}
/** 한 장 도착: 이 연결에서 몇 번째 장인가(PK-05 FrameManifest.frameId — 앱이 받은 순서, 새 연결이면 0에서 다시 세어 첫 장이 1) */
const linkFrame = (key: PictureKey) => { const l = linkOf(key); l.received += 1; l.lastAt = performance.now(); return l.received }
/** 데스크톱이 그림 상태 묻기를 제공하면(요청 PK-02-picture-status-ipc) 정확한 이유를 묻는다. 없으면 undefined — 화면은 네 상태까지만. */
type AskPictureStatus = () => Promise<{ reason?: string } | undefined>
const askStatusOf = (key: PictureKey): AskPictureStatus | undefined => key === 'blender'
  ? (window.creativeConnections as unknown as { blenderPictureStatus?: AskPictureStatus } | undefined)?.blenderPictureStatus
  : undefined

const pictureNotes = new Map<PictureKey, string | null>()
const noteListeners = new Set<() => void>()
const setPictureNote = (key: PictureKey, text: string | null) => { pictureNotes.set(key, text); noteListeners.forEach((f) => f()) }
export const subscribeNotes = (f: () => void) => { noteListeners.add(f); return () => { noteListeners.delete(f) } }

export const pictureNoteOf = (key: PictureKey) => pictureNotes.get(key) ?? null

function sourceFor(key: PictureKey): Source {
  const b = window.creativeConnections
  if (key === 'td') return {
    key, port: 7421, start: b?.startTdPicture, stop: b?.stopTdPicture,
    listen: b?.onTdFrame ? (decoded, failed, busy) => b.onTdFrame!((jpeg) => {
      const id = linkFrame('td')
      if (busy()) return
      const at = performance.now()
      createImageBitmap(new Blob([new Uint8Array(jpeg)], { type: 'image/jpeg' })).then((bmp) => decoded(bmp, at, id), failed)
    }) : undefined,
    extra: () => {
      const offStructure = b?.onTdStructure?.((structure) => {
        tdStructureStore.set(structure)
        const viewing = tdViewStore.get() // 보던 단계가 구조에서 사라졌으면 원래 결과로
        if (viewing && !structure.ops.some((o) => o.path === viewing && o.family === 'TOP') && !tdVersionsStore.get().some((v) => v.root === viewing)) tdViewStore.set(null)
      })
      const offThumb = b?.onTdThumb?.((t) => tdThumbStore.set(t.path, t.jpeg))
      const send = () => { void b?.tdView?.({ path: tdViewStore.get() }).catch(() => undefined) }
      const sendQuality = () => { void b?.tdQuality?.({ level: tdQualityStore.get() }).catch(() => undefined) }
      const offView = tdViewStore.subscribe(send)
      const offQuality = tdQualityStore.subscribe(sendQuality)
      // TD가 (다시) 연결되면 앱이 원하는 단계·품질을 다시 알려 준다(TD는 마지막 값을 들고 있을 수 있음).
      const offState = b?.onTdPictureState?.((state) => { linkState('td', state); if (state === 'connected') { setPictureNote('td', null); send(); sendQuality() } else {
        const reason = refusedText('TouchDesigner', state)
        if (reason && !linkOf('td').connected) setPictureNote('td', reason)
        noticeRefused('TouchDesigner', state)
      } })
      return () => { offStructure?.(); offThumb?.(); offView(); offQuality(); offState?.() }
    },
  }
  return {
    key, port: 7422, start: b?.startBlenderPicture, stop: b?.stopBlenderPicture,
    listen: b?.onBlenderFrame ? (decoded, failed, busy) => b.onBlenderFrame!((frame) => {
      const id = linkFrame('blender'), meta = frameMeta(frame)
      if (busy()) return
      const at = performance.now()
      const { width, height, rgba } = frame
      if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || rgba.byteLength !== width * height * 4) { failed(); return }
      // Blender(GPU)는 아래 줄부터 보내므로 뒤집어서 바로 세운다.
      createImageBitmap(new ImageData(new Uint8ClampedArray(rgba), width, height), { imageOrientation: 'flipY' }).then((bmp) => decoded(bmp, at, id, meta), failed)
    }) : undefined,
    extra: () => {
      const off = b?.onBlenderStructure?.((structure) => structureStores.blender.set(structure))
      const offState = b?.onBlenderPictureState?.((state) => {
        linkState('blender', state)
        if (state.startsWith('picture:')) setPictureNote('blender', pictureNoteText('Blender', state))
        else noticeRefused('Blender', state)
      })
      return () => { off?.(); offState?.() }
    },
  }
}

/**
 * 외부 프로그램이 실제로 그린 화면을 결과 화면에 띄운다 (VISUAL-01, 2026-11-04). TouchDesigner(JPEG, 7421)와
 * Blender(압축 없는 RGBA, 7422)가 같은 모양을 쓴다.
 *
 * 독립 실행 프로그램이면 켜질 때 바로 기다린다(ASSUMPTION AUTO-PIC: 따로 켜는 단계 없음, 루프백만).
 * 프레임이 오는 동안 이 그림이 MOCK을 덮고(front일 때), 끊기면(1.5초) 다시 기다린다. 그림 풀기가 앞 장보다
 * 늦으면 새 장은 버린다(쌓지 않음).
 */
export function ExternalPictureLayer({ which, layer, onShowing, own = '임시 MOCK' }: { which: PictureKey; layer: LayerStyle; onShowing?: (key: PictureKey, showing: boolean) => void; /** 외부 화면이 없을 때 지금 보이는 앱 그림이 무엇인가(PD-01: 실제 3D·입자 계산이면 MOCK이라고 하지 않음) */ own?: string }) {
  const front = layer.visible
  const clearEdges = useRef(layer.clearEdges)
  useEffect(() => { clearEdges.current = layer.clearEdges }, [layer.clearEdges])
  const [source] = useState(() => sourceFor(which))
  const name = PICTURE_NAMES[which]
  const canvas = useRef<HTMLCanvasElement>(null)
  const [rawStatus, setStatus] = useState<Status>(source.start && source.listen ? 'starting' : 'unavailable')
  const [fps, setFps] = useState(0)
  // Q-23: 버린 장(초당)·깨진 장(누적)·앱 안 지연 p95(ms)
  const [load, setLoad] = useState<{ dropped: number; bad: number; p95: number | null }>({ dropped: 0, bad: 0, p95: null })
  const [error, setError] = useState('')
  const [stages, setStages] = useState<PictureStage[]>([])
  const [everLinked, setEverLinked] = useState(false) // 한 번이라도 이어졌으면 끊긴 뒤에도 네 상태를 보인다(그냥 조용해지지 않음)
  const frontRef = useRef(front)
  useEffect(() => { frontRef.current = front }, [front])
  const report = useRef(onShowing)
  useEffect(() => { report.current = onShowing }, [onShowing])

  // BLEND-ALL-01(사용자 11-18 22:07): 따로 설치한 Blender의 그림 다리는 기본 꺼짐 — 켰을 때만 듣는다(이미 켜진 Blender에 붙는 것 포함)
  const outsideOn = useSyncExternalStore(externalBlender.subscribe, externalBlender.get)
  const listening = which !== 'blender' || outsideOn
  const status: Status = listening ? rawStatus : 'unavailable'
  useEffect(() => {
    if (!listening) return
    if (!source.start || !source.listen || !source.stop) return
    let alive = true, decoding = false
    const monitor = new PictureMonitor()
    const draw = (bmp: ImageBitmap, receivedAt: number, frameId: number, meta?: FrameMeta) => {
      const el = canvas.current; if (!el) return
      const r = el.getBoundingClientRect(), dpr = window.devicePixelRatio || 1
      const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr))
      if (el.width !== w || el.height !== h) { el.width = w; el.height = h }
      const ctx = el.getContext('2d'); if (!ctx) return
      // 겹치기의 위 층이면 비율이 달라 생기는 빈 테두리를 투명하게(곱하기 등에서 아래 화면이 까맣게 되지 않게)
      if (clearEdges.current) ctx.clearRect(0, 0, w, h); else { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h) }
      const fit = containView(w, h, bmp.width, bmp.height, dpr) // 비율 유지, 잘라내지 않음
      ctx.drawImage(bmp, fit.device.x, fit.device.y, fit.device.w, fit.device.h)
      el.dataset.frameSize = `${bmp.width}x${bmp.height}`
      // PK-05 FrameManifest(selection-contract.ts): 이 장의 번호(그 연결에서 앱이 받은 순서) · 받은 시각 · canvas 안 실제 그림 영역(CSS px, 빈 테두리 제외)
      el.dataset.frameId = String(frameId)
      el.dataset.frameSession = String(linkOf(which).session)
      el.dataset.frameAt = String(Math.round(receivedAt))
      el.dataset.frameView = [fit.css.x, fit.css.y, fit.css.w, fit.css.h].join(',')
      // PK-06: 다리 장 번호(고르기용) — 없으면 지워 둔다(옛 장 번호로 묻지 않게)
      if (meta) { el.dataset.frameBridgeId = String(meta.bridgeId); el.dataset.frameDesktopSession = String(meta.session) } else { delete el.dataset.frameBridgeId; delete el.dataset.frameDesktopSession }
    }
    const off = source.listen(
      (bmp, at, id, meta) => { decoding = false; if (alive) { draw(bmp, at, id, meta); monitor.frame(at) } bmp.close() },
      () => { decoding = false; monitor.failed() },
      () => { if (decoding) { monitor.dropped(); return true } decoding = true; return false },
    )
    const offExtra = source.extra?.()
    let retry: number | undefined
    const start = () => {
      void source.start!().then(() => {
        if (alive) { setError(''); setStatus('waiting') }
      }, (e: unknown) => {
        if (!alive) return
        const occupied = String(e).includes('EADDRINUSE')
        setError(occupied ? `포트 ${source.port}을 다른 프로그램이 쓰고 있어요. 자리가 나면 자동으로 다시 연결해요.` : `포트 ${source.port}을 열 수 없어요. 그림 받기 권한을 확인해 주세요.`)
        setStatus('failed')
        if (occupied) retry = window.setTimeout(start, 2000)
      })
    }
    start()
    let wasShowing = false, stuckSince: number | null = null, asked = false
    const ask = askStatusOf(which)
    const timer = window.setInterval(() => {
      const showing = monitor.showing()
      const l = linkOf(which), t = performance.now()
      if (l.session > 0) setEverLinked(true)
      setStages(pictureStages(name, { connected: l.connected, received: l.received, sinceLastMs: l.lastAt === null ? null : t - l.lastAt, showing, fps: monitor.fps(), bad: monitor.badFrames(), behind: !frontRef.current }))
      // 이어져 있는데 3초 넘게 안 보이면 한 번 정확한 이유를 묻는다(데스크톱이 묻기를 제공할 때만; 보이면 다시 물을 수 있게)
      stuckSince = l.connected && !showing ? (stuckSince ?? t) : null
      if (stuckSince === null) asked = false
      else if (ask && !asked && t - stuckSince > 3000) {
        asked = true
        void ask().then((r) => { if (alive && r?.reason && !monitor.showing()) setPictureNote(which, `${name} 그림이 안 와요 · ${r.reason}`) }, () => undefined)
      }
      if (showing && pictureNotes.get(which)?.startsWith(`${name} 그림이 안 와요`)) setPictureNote(which, null)
      setFps(monitor.fps())
      const lat = monitor.latency()
      setLoad({ dropped: monitor.droppedPerSecond(), bad: monitor.badFrames(), p95: lat ? lat.p95 : null })
      setStatus((s) => (s === 'failed' || s === 'starting' ? s : showing ? 'showing' : 'waiting'))
      if (showing !== wasShowing) { wasShowing = showing; report.current?.(which, showing) }
    }, 250)
    return () => {
      alive = false; window.clearTimeout(retry); off(); offExtra?.(); window.clearInterval(timer)
      if (wasShowing) report.current?.(which, false)
      void source.stop?.()
    }
  }, [source, which, name, listening])

  const viewing = useSyncExternalStore(tdViewStore.subscribe, tdViewStore.get)
  const version = useSyncExternalStore(tdVersionsStore.subscribe, tdVersionsStore.get).find((v) => v.root === viewing)
  const stage = which === 'td' && viewing ? (version ? ` · ${new Date(version.momentAt).toLocaleTimeString()} 복사본 보는 중` : ` · ${viewing.split('/').pop()} 단계 보는 중`) : ''
  const note = useSyncExternalStore(subscribeNotes, () => pictureNotes.get(which) ?? null)
  const showing = status === 'showing'
  const [open, setOpen] = useState(false)
  // Blender는 기다리는 중·없음일 때 조용히(TD 상태 한 줄만 보이도록), 보이거나 실패할 때만 알린다.
  // PK-02: 짓기 중·그림이 안 올 때의 이유는 조용히 두지 않는다
  // PK-02 §16.1-4: 이어져 있는데 안 보이면(연결만 됐고 장이 없거나 멈춤) 조용히 두지 않는다 — 네 상태를 따로 보인다
  const linked = stages.some((x) => x.key === 'bridge' && x.state === 'yes')
  const quiet = which === 'blender' && !note && !linked && !everLinked && (status === 'unavailable' || status === 'waiting' || status === 'starting')
  const showStages = !showing && (linked || everLinked || !!note) && stages.length > 0
  return <>
    <canvas ref={canvas} className="td-picture" hidden={!(showing && front)} data-testid={`${which}-picture`} data-fps={fps} data-dropped={load.dropped} data-latency-p95={load.p95 === null ? '' : load.p95.toFixed(1)} data-blend={layer.blend} role="img" aria-label={`${name} 실제 화면`}
      style={{ zIndex: layer.z, mixBlendMode: layer.blend as CSSProperties['mixBlendMode'], opacity: layer.opacity, background: layer.clearEdges ? 'transparent' : undefined }} />
    {/* Q-21: 숫자(초당 장수)는 4번/초 바뀌므로 읽어 주지 않고(aria-live off), 상태가 바뀔 때만 따로 알린다 */}
    <span className="sr-only" role="status">{status === 'showing' ? `${name} 실제 화면 보이는 중` : status === 'failed' ? `${name} 화면을 받을 수 없어요` : ''}</span>
    {!quiet && <small className={`td-picture-status ext-${which}`} role="status" aria-live="off" aria-label={`${name} 화면 상태`} data-status={status}>
      {status === 'showing' && `${name} 실제 화면${stage} · 초당 ${fps}장${load.dropped ? ` · 풀기가 늦어 버림 초당 ${load.dropped}장` : ''}${load.bad ? ` · 깨진 장 ${load.bad}` : ''}${load.p95 !== null && load.p95 > 50 ? ` · 앱 안 지연 ${Math.round(load.p95)}ms` : ''}${front ? '' : ' · 뒤에 있음'}`}
      {/* 11-19 PC: 안 보일 때는 짧은 칩 한 개 — 누르면 자세한 이유(지우지 않음) */}
      {!showing && <><button type="button" className="mini picture-chip" data-testid={`${which}-picture-chip`} aria-expanded={open} title="자세히" onClick={() => setOpen((o) => !o)}>{pictureChip(which === 'td' ? 'TD' : name, status, note)}</button>
        {note === OLD_TD_TEXT && <> <button type="button" className="mini" data-testid="td-paste-copy" title={TD_PASTE_LINE} onClick={() => { void navigator.clipboard?.writeText(TD_PASTE_LINE).then(() => appNotice('줄 복사됨 — TD Textport에 붙여 넣기'), () => appNotice('복사 못 함 — BUILD-INFO.txt의 TD 줄을 쓰세요')) }}>줄 복사</button></>}
        <span className="picture-detail" data-testid={`${which}-picture-detail`} hidden={!open}>
      {note && <span className="picture-note" data-testid={`${which}-picture-note`}>{note} · </span>}
      {showStages && <span className="picture-stages" data-testid={`${which}-picture-stages`}>
        {stages.map((x) => <span key={x.key} data-stage={x.key} data-state={x.state} title={x.detail}>{x.label} {STAGE_MARK[x.state]}{x.state !== 'yes' ? `(${x.detail})` : ''} · </span>)}
      </span>}
      {status === 'waiting' && `${name} 화면 기다리는 중(127.0.0.1:${source.port}) · 지금 보이는 건 ${own}`}
      {status === 'starting' && `${name} 화면 받기 준비 중…`}
      {status === 'failed' && `${name} 화면을 받을 수 없어요 · ${error}`}
      {status === 'unavailable' && `${own} 화면 · ${name} 실제 화면은 독립 실행 프로그램에서 보여요`}
        </span></>}
    </small>}
  </>
}
