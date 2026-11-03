import { useEffect, useRef, useState } from 'react'
import { PictureMonitor } from '../loop/picture-monitor.ts'
import { tdStructureStore, tdThumbStore } from '../loop/td-structure.ts'
import './connections.ts'

type Status = 'unavailable' | 'starting' | 'waiting' | 'showing' | 'failed'

/**
 * TouchDesigner가 실제로 그린 화면을 결과 화면에 띄운다 (VISUAL-01, 2026-11-04).
 *
 * 독립 실행 프로그램이면 켜질 때 바로 127.0.0.1:7421에서 TD 화면을 기다린다(ASSUMPTION: 자동 시작 —
 * 사용자 목표가 "결과 화면 = 외부 프로그램이 만든 결과"라서 따로 켜는 단계를 두지 않음, 루프백만).
 * 프레임이 오는 동안에는 이 그림이 MOCK을 덮고, 끊기면(1.5초) 다시 기다리는 상태로 돌아간다.
 * 그림 풀기가 앞 장보다 늦으면 새 장은 버린다(쌓지 않음).
 */
export function TdPictureLayer({ onShowing }: { onShowing?: (showing: boolean) => void }) {
  const bridge = window.creativeConnections
  const canvas = useRef<HTMLCanvasElement>(null)
  const [status, setStatus] = useState<Status>(bridge?.startTdPicture && bridge.onTdFrame ? 'starting' : 'unavailable')
  const [fps, setFps] = useState(0)
  const [error, setError] = useState('')
  const report = useRef(onShowing)
  useEffect(() => { report.current = onShowing }, [onShowing])

  useEffect(() => {
    if (!bridge?.startTdPicture || !bridge.onTdFrame || !bridge.stopTdPicture) return
    let alive = true, decoding = false
    const monitor = new PictureMonitor()
    const draw = (bmp: ImageBitmap) => {
      const el = canvas.current; if (!el) return
      const r = el.getBoundingClientRect(), dpr = window.devicePixelRatio || 1
      const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr))
      if (el.width !== w || el.height !== h) { el.width = w; el.height = h }
      const ctx = el.getContext('2d'); if (!ctx) return
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h)
      const s = Math.min(w / bmp.width, h / bmp.height), dw = bmp.width * s, dh = bmp.height * s // 비율 유지, 잘라내지 않음
      ctx.drawImage(bmp, (w - dw) / 2, (h - dh) / 2, dw, dh)
      el.dataset.frameSize = `${bmp.width}x${bmp.height}`
    }
    const off = bridge.onTdFrame((jpeg) => {
      if (decoding) return
      decoding = true
      createImageBitmap(new Blob([new Uint8Array(jpeg)], { type: 'image/jpeg' }))
        .then((bmp) => { if (alive) { draw(bmp); monitor.frame() } bmp.close() })
        .catch(() => monitor.failed())
        .finally(() => { decoding = false })
    })
    const offState = bridge.onTdPictureState?.(() => undefined)
    const offStructure = bridge.onTdStructure?.((structure) => tdStructureStore.set(structure))
    const offThumb = bridge.onTdThumb?.((t) => tdThumbStore.set(t.path, t.jpeg))
    bridge.startTdPicture()
      .then(() => { if (alive) setStatus('waiting') })
      .catch((e: unknown) => { if (alive) { setStatus('failed'); setError(e instanceof Error ? e.message : '알 수 없는 오류') } })
    let wasShowing = false
    const timer = window.setInterval(() => {
      const showing = monitor.showing()
      setFps(monitor.fps())
      setStatus((s) => (s === 'failed' || s === 'starting' ? s : showing ? 'showing' : 'waiting'))
      if (showing !== wasShowing) { wasShowing = showing; report.current?.(showing) }
    }, 250)
    return () => {
      alive = false; off(); offState?.(); offStructure?.(); offThumb?.(); window.clearInterval(timer)
      if (wasShowing) report.current?.(false)
      void bridge.stopTdPicture?.()
    }
  }, [bridge])

  const showing = status === 'showing'
  return <>
    <canvas ref={canvas} className="td-picture" hidden={!showing} data-testid="td-picture" data-fps={fps} role="img" aria-label="TouchDesigner 실제 화면" />
    <small className="td-picture-status" role="status" aria-label="외부 화면 상태" data-status={status}>
      {status === 'showing' && `TouchDesigner 실제 화면 · 초당 ${fps}장`}
      {status === 'waiting' && 'TouchDesigner 화면 기다리는 중(127.0.0.1:7421) · 지금 보이는 건 임시 MOCK'}
      {status === 'starting' && 'TouchDesigner 화면 받기 준비 중…'}
      {status === 'failed' && `TouchDesigner 화면을 받을 수 없어요 · ${error}`}
      {status === 'unavailable' && '임시 MOCK 화면 · TouchDesigner 실제 화면은 독립 실행 프로그램에서 보여요'}
    </small>
  </>
}
