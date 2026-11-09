import { appNotice } from './app-notice.ts'
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import type { LayerStyle } from '../loop/picture-mix.ts'
import { PictureMonitor } from '../loop/picture-monitor.ts'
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
  listen?: (decoded: (bmp: ImageBitmap, receivedAt: number) => void, failed: () => void, busy: () => boolean) => () => void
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
    ? `${name}이(가) 붙으려 했지만 연결 비밀 값을 보내지 않아 받지 않았어요 — ${name} 쪽 시작 스크립트가 옛것이에요. 새 실행본의 integrations로 시작 파일을 다시 설치해 주세요`
    : `${name} 포트로 비밀 값이 틀린 연결이 와서 받지 않았어요(지금 연결은 그대로) — 다른 프로그램일 수 있어요`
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
const pictureNotes = new Map<PictureKey, string | null>()
const noteListeners = new Set<() => void>()
const setPictureNote = (key: PictureKey, text: string | null) => { pictureNotes.set(key, text); noteListeners.forEach((f) => f()) }
const subscribeNotes = (f: () => void) => { noteListeners.add(f); return () => { noteListeners.delete(f) } }

function sourceFor(key: PictureKey): Source {
  const b = window.creativeConnections
  if (key === 'td') return {
    key, port: 7421, start: b?.startTdPicture, stop: b?.stopTdPicture,
    listen: b?.onTdFrame ? (decoded, failed, busy) => b.onTdFrame!((jpeg) => {
      if (busy()) return
      const at = performance.now()
      createImageBitmap(new Blob([new Uint8Array(jpeg)], { type: 'image/jpeg' })).then((bmp) => decoded(bmp, at), failed)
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
      const offState = b?.onTdPictureState?.((state) => { if (state === 'connected') { send(); sendQuality() } else noticeRefused('TouchDesigner', state) })
      return () => { offStructure?.(); offThumb?.(); offView(); offQuality(); offState?.() }
    },
  }
  return {
    key, port: 7422, start: b?.startBlenderPicture, stop: b?.stopBlenderPicture,
    listen: b?.onBlenderFrame ? (decoded, failed, busy) => b.onBlenderFrame!((frame) => {
      if (busy()) return
      const at = performance.now()
      const { width, height, rgba } = frame
      if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || rgba.byteLength !== width * height * 4) { failed(); return }
      // Blender(GPU)는 아래 줄부터 보내므로 뒤집어서 바로 세운다.
      createImageBitmap(new ImageData(new Uint8ClampedArray(rgba), width, height), { imageOrientation: 'flipY' }).then((bmp) => decoded(bmp, at), failed)
    }) : undefined,
    extra: () => {
      const off = b?.onBlenderStructure?.((structure) => structureStores.blender.set(structure))
      const offState = b?.onBlenderPictureState?.((state) => {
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
  const [status, setStatus] = useState<Status>(source.start && source.listen ? 'starting' : 'unavailable')
  const [fps, setFps] = useState(0)
  // Q-23: 버린 장(초당)·깨진 장(누적)·앱 안 지연 p95(ms)
  const [load, setLoad] = useState<{ dropped: number; bad: number; p95: number | null }>({ dropped: 0, bad: 0, p95: null })
  const [error, setError] = useState('')
  const report = useRef(onShowing)
  useEffect(() => { report.current = onShowing }, [onShowing])

  useEffect(() => {
    if (!source.start || !source.listen || !source.stop) return
    let alive = true, decoding = false
    const monitor = new PictureMonitor()
    const draw = (bmp: ImageBitmap) => {
      const el = canvas.current; if (!el) return
      const r = el.getBoundingClientRect(), dpr = window.devicePixelRatio || 1
      const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr))
      if (el.width !== w || el.height !== h) { el.width = w; el.height = h }
      const ctx = el.getContext('2d'); if (!ctx) return
      // 겹치기의 위 층이면 비율이 달라 생기는 빈 테두리를 투명하게(곱하기 등에서 아래 화면이 까맣게 되지 않게)
      if (clearEdges.current) ctx.clearRect(0, 0, w, h); else { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h) }
      const s = Math.min(w / bmp.width, h / bmp.height), dw = bmp.width * s, dh = bmp.height * s // 비율 유지, 잘라내지 않음
      ctx.drawImage(bmp, (w - dw) / 2, (h - dh) / 2, dw, dh)
      el.dataset.frameSize = `${bmp.width}x${bmp.height}`
    }
    const off = source.listen(
      (bmp, at) => { decoding = false; if (alive) { draw(bmp); monitor.frame(at) } bmp.close() },
      () => { decoding = false; monitor.failed() },
      () => { if (decoding) { monitor.dropped(); return true } decoding = true; return false },
    )
    const offExtra = source.extra?.()
    source.start()
      .then(() => { if (alive) setStatus('waiting') })
      .catch((e: unknown) => { if (alive) { setStatus('failed'); setError(e instanceof Error ? e.message : '알 수 없는 오류') } })
    let wasShowing = false
    const timer = window.setInterval(() => {
      const showing = monitor.showing()
      setFps(monitor.fps())
      const lat = monitor.latency()
      setLoad({ dropped: monitor.droppedPerSecond(), bad: monitor.badFrames(), p95: lat ? lat.p95 : null })
      setStatus((s) => (s === 'failed' || s === 'starting' ? s : showing ? 'showing' : 'waiting'))
      if (showing !== wasShowing) { wasShowing = showing; report.current?.(which, showing) }
    }, 250)
    return () => {
      alive = false; off(); offExtra?.(); window.clearInterval(timer)
      if (wasShowing) report.current?.(which, false)
      void source.stop?.()
    }
  }, [source, which])

  const viewing = useSyncExternalStore(tdViewStore.subscribe, tdViewStore.get)
  const version = useSyncExternalStore(tdVersionsStore.subscribe, tdVersionsStore.get).find((v) => v.root === viewing)
  const stage = which === 'td' && viewing ? (version ? ` · ${new Date(version.momentAt).toLocaleTimeString()} 복사본 보는 중` : ` · ${viewing.split('/').pop()} 단계 보는 중`) : ''
  const note = useSyncExternalStore(subscribeNotes, () => pictureNotes.get(which) ?? null)
  const showing = status === 'showing'
  // Blender는 기다리는 중·없음일 때 조용히(TD 상태 한 줄만 보이도록), 보이거나 실패할 때만 알린다.
  // PK-02: 짓기 중·그림이 안 올 때의 이유는 조용히 두지 않는다
  const quiet = which === 'blender' && !note && (status === 'unavailable' || status === 'waiting' || status === 'starting')
  return <>
    <canvas ref={canvas} className="td-picture" hidden={!(showing && front)} data-testid={`${which}-picture`} data-fps={fps} data-dropped={load.dropped} data-latency-p95={load.p95 === null ? '' : load.p95.toFixed(1)} data-blend={layer.blend} role="img" aria-label={`${name} 실제 화면`}
      style={{ zIndex: layer.z, mixBlendMode: layer.blend as CSSProperties['mixBlendMode'], opacity: layer.opacity, background: layer.clearEdges ? 'transparent' : undefined }} />
    {/* Q-21: 숫자(초당 장수)는 4번/초 바뀌므로 읽어 주지 않고(aria-live off), 상태가 바뀔 때만 따로 알린다 */}
    <span className="sr-only" role="status">{status === 'showing' ? `${name} 실제 화면 보이는 중` : status === 'failed' ? `${name} 화면을 받을 수 없어요` : ''}</span>
    {!quiet && <small className={`td-picture-status ext-${which}`} role="status" aria-live="off" aria-label={`${name} 화면 상태`} data-status={status}>
      {status === 'showing' && `${name} 실제 화면${stage} · 초당 ${fps}장${load.dropped ? ` · 풀기가 늦어 버림 초당 ${load.dropped}장` : ''}${load.bad ? ` · 깨진 장 ${load.bad}` : ''}${load.p95 !== null && load.p95 > 50 ? ` · 앱 안 지연 ${Math.round(load.p95)}ms` : ''}${front ? '' : ' · 뒤에 있음'}`}
      {note && status !== 'showing' && <span className="picture-note" data-testid={`${which}-picture-note`}>{note} · </span>}
      {status === 'waiting' && `${name} 화면 기다리는 중(127.0.0.1:${source.port}) · 지금 보이는 건 ${own}`}
      {status === 'starting' && `${name} 화면 받기 준비 중…`}
      {status === 'failed' && `${name} 화면을 받을 수 없어요 · ${error}`}
      {status === 'unavailable' && `${own} 화면 · ${name} 실제 화면은 독립 실행 프로그램에서 보여요`}
    </small>}
  </>
}
