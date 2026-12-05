/**
 * BAND-LINK-01 화면(음악 탭 · Outputs 아래): 앱이 스피커로 내는 소리의 크기·저음·중음·고음을 막대로 보이고,
 * 그 값을 어느 프로그램(TD·Max·Pd)으로 보낼지 고른다(작품에 저장 · 실행 취소 한 칸). 앱 안 Blender는 3D 잇기에서 '소리 · 대역'을 고름.
 * 받는 이름을 그대로 보임(정직하게: 받았는지는 모름 — UDP · 섞인 소리 전체를 잼).
 */
import { useSyncExternalStore } from 'react'
import './music-bands-panel.css'
import { BAND_LABELS, BAND_NAMES, bandAddress, bandPdName, bandTdName } from '../loop/sound-bands.ts'
import { BAND_APPS, type BandApp } from '../model/music-bands.ts'
import { soundBands } from './sound-bands-run.ts'
import type { MusicApi } from './music-shared.ts'

const APP: Record<BandApp, string> = { touchdesigner: 'TouchDesigner', max: 'Max', pd: 'Pure Data(앱 안)' }

export function BandsPanel({ api }: { api: MusicApi }) {
  const v = useSyncExternalStore(soundBands.subscribe, soundBands.values, soundBands.values)
  const live = soundBands.active()
  const to = api.music.bands?.to ?? []
  const toggle = (a: BandApp, on: boolean) => {
    const next = BAND_APPS.filter((x) => (x === a ? on : to.includes(x)))
    api.apply((m) => { const { bands: _old, ...rest } = m; void _old; return next.length ? { ...rest, bands: { to: next } } : rest }, `소리 크기·대역 → ${APP[a]} ${on ? '켬' : '끔'}`)
  }
  return <section className="seq-bands" aria-label="소리 크기·대역 보내기">
    <h4>소리 크기·대역 <span className="muted" role="status">{live ? '재는 중(앱이 내는 소리 전체)' : '소리가 꺼져 있어요 — 켜거나 재생하면 움직여요'}</span></h4>
    <div className="band-meters">{BAND_NAMES.map((n) => <label key={n} className="band-meter" title={`TD op('/cw_probe/${bandTdName(n)}') · OSC ${bandAddress(n)} · Pd [r ${bandPdName(n)}] · 3D 잇기 '소리 · ${BAND_LABELS[n]}'`}>
      <span>{BAND_LABELS[n]}</span><meter aria-label={`${BAND_LABELS[n]} 값`} min={0} max={1} value={v[n]} /><code>{v[n].toFixed(2)}</code>
    </label>)}</div>
    <div className="band-to" role="group" aria-label="보낼 프로그램">{BAND_APPS.map((a) => <label key={a}><input type="checkbox" checked={to.includes(a)} onChange={(e) => toggle(a, e.target.checked)} /> {APP[a]}</label>)}
      <span className="muted">특정 대역이 커지면 그 값이 커져요 — 받는 쪽: OSC /cw/band/level·low·mid·high(0..1) · Pd [r cw_band_…]{to.length ? ` · 보냄 TD ${soundBands.sent.touchdesigner} · Max ${soundBands.sent.max} · Pd ${soundBands.sent.pd}` : ''}</span></div>
  </section>
}
