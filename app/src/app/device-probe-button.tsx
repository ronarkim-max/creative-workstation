import { useEffect, useState } from 'react'
import { AppToTdRelay } from './app-to-td.ts'
import { runPictureProbe, type ProbeResult } from './device-probe.ts'

/**
 * DEVICE-KIT-01 · CW-105: 실기기 시험 기록(CW_DEVICE_LOG)이 켜진 실행본에서만 보이는 "그림 방향 시험" 단추.
 * 보통 실행에서는 안 보임(창작 화면에 시험 단추를 늘리지 않음 — SIMPLE-INTERACTION).
 */
export function PictureProbeButton() {
  const b = window.creativeConnections
  const [on, setOn] = useState(false)
  const [text, setText] = useState('')
  useEffect(() => { let live = true; void b?.deviceNote?.({ ping: true }).then((r) => { if (live) setOn(!!r?.logged) }, () => undefined); return () => { live = false } }, [b])
  if (!on || !b?.appToTd || !b.onTdFrame) return null
  const run = async () => {
    setText('그림 방향 시험 중…')
    const r = await runPictureProbe({
      send: (x) => b.appToTd!(x),
      hold: (ms) => AppToTdRelay.current?.hold(ms),
      note: (x) => b.deviceNote!(x),
      nextFrame: (afterMs, timeoutMs) => new Promise((resolve) => {
        const from = performance.now() + afterMs
        let off: (() => void) | undefined
        const done = (v: { width: number; height: number; rgba: Uint8ClampedArray } | null) => { off?.(); window.clearTimeout(t); resolve(v) }
        const t = window.setTimeout(() => done(null), afterMs + timeoutMs)
        off = b.onTdFrame!((jpeg) => {
          if (performance.now() < from) return
          createImageBitmap(new Blob([new Uint8Array(jpeg)], { type: 'image/jpeg' })).then((bmp) => {
            const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height
            const ctx = c.getContext('2d', { willReadFrequently: true }); if (!ctx) return done(null)
            ctx.drawImage(bmp, 0, 0); done({ width: c.width, height: c.height, rgba: ctx.getImageData(0, 0, c.width, c.height).data })
          }, () => done(null))
        })
      }),
    })
    setText('failed' in r ? `그림 방향 시험 실패: ${r.failed}` : describe(r))
  }
  return <div className="control-row device-probe" aria-label="실기기 시험"><span>실기기 시험(CW_DEVICE_LOG)</span><button onClick={() => void run()} title="앱 → TD → 앱으로 네 색 무늬를 보내 위아래·좌우·색·투명·크기를 재고 시험 기록에 남겨요(시험 실행본에서만 보임)">그림 방향 시험</button>
    {text && <span className="muted" role="status" aria-label="그림 방향 시험 결과">{text}</span>}</div>
}

function describe(r: ProbeResult): string {
  return `방향 ${r.orientation} · 색 차 ${r.colourError ?? '-'} · 투명 띠 ${r.alphaStripe} · 받은 크기 ${r.received.width}×${r.received.height}(비율 차 ${r.aspectError})`
}
