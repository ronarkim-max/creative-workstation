import { useEffect, useState } from 'react'
import type { DocumentStore } from '../model/history.ts'
import { serializeProject } from '../model/format.ts'
import { bulkLibrary, frameProbe, quotaProbe, screenProbe, searchTimes } from './win-probe.ts'

/**
 * WIN-KIT-01 (2026-11-17): Windows 실행본 실측 단추 — 시험 기록(CW_DEVICE_LOG)이 켜진 실행본에서만 보임(보통 실행에서는 숨김 — SIMPLE-INTERACTION).
 * 재고 시험 기록에 남기기만 함(작품·라이브러리는 바꾸지 않음 · 저장소 부족 흉내는 끝나면 쓰레기 글을 지움 · 대량 저장은 따로 만든 시험 저장소에).
 * 순서·판정: docs/working/WIN_KIT_20261117.md · app/tools/win-verdict.ts
 */
export function WinProbePanel({ store }: { store: DocumentStore }) {
  const b = window.creativeConnections
  const [on, setOn] = useState(false)
  const [text, setText] = useState('')
  useEffect(() => { let live = true; void b?.deviceNote?.({ ping: true }).then((r) => { if (live) setOn(!!r?.logged) }, () => undefined); return () => { live = false } }, [b])
  if (!on || !b?.deviceNote) return null
  const note = (x: object) => b.deviceNote!(x)
  const run = (label: string, f: () => Promise<string>) => async () => { setText(`${label} 재는 중…`); try { setText(await f()) } catch (e) { setText(`${label} 실패: ${e instanceof Error ? e.message : String(e)}`) } }
  /** 누른 뒤 3초 기다렸다 잼 — 그사이 Alt+1(결과)·Alt+2(구조)·Alt+3(나란히)로 잴 화면으로 바꿀 수 있게(이 단추는 구조 화면에 있음) */
  const later = () => new Promise((r) => setTimeout(r, 3000))
  const view = () => document.querySelector('.workstation')?.getAttribute('data-view') ?? '?'
  return <div className="control-row device-probe" aria-label="Windows 실측">
    <span>Windows 실측(CW_DEVICE_LOG)</span>
    <button onClick={run('화면 점검', async () => { await later(); const r = screenProbe(view()); await note(r); return `화면 ${r.screenW}×${r.screenH} · 배율 ${r.dpr} · 창 ${r.innerW}×${r.innerH} · 닿을 수 없음/가려짐 ${r.problems} · 그림 배율 맞음 ${r.canvasScale ?? '-'}` })} title="3초 뒤(그사이 Alt+1~3으로 화면을 바꿀 수 있음) 지금 창 크기·화면 배율에서 조작이 닿는지·결과 그림 화소가 배율을 따르는지 재요">화면 점검</button>
    <button onClick={run('프레임 10초', async () => { await later(); const r = { ...(await frameProbe(10)), view: view() }; await note(r); return `프레임 ${r.frames}장 · p95 ${r.p95}ms · 끊김 ${r.drops}(${Math.round(r.dropRatio * 100)}%) · GPU ${r.gpu ?? '?'}` })} title="3초 뒤(Alt+1로 결과 화면으로) 프레임 간격을 10초 동안 재요(CW-405)">프레임 10초</button>
    <button onClick={run('저장소 부족 흉내', async () => { const r = quotaProbe(localStorage, store.getSnapshot().document); await note(r); return `가득 ${r.full ? '참' : '안 참'}(${r.filledMB}MB) · 경고 ${r.warning ?? '없음'} · 원래 자동 저장 그대로 ${r.originalIntact}` })} title="이 시험 프로필 저장소를 꽉 채운 뒤 자동 저장이 정직하게 알리는지 보고 쓰레기를 지워요(CW-203)">저장소 부족 흉내</button>
    {b.winKitBulk && <button onClick={run('대량 저장·검색', async () => {
      const lib = JSON.stringify(bulkLibrary(serializeProject(store.getSnapshot().document)))
      const w = await b.winKitBulk!(lib)
      if (w.status !== 'measured' || !w.json) { await note({ kind: 'bulk-search', status: w.status }); return `대량 저장 안 함: ${w.detail ?? w.message ?? w.status}` }
      const s = searchTimes(w.json)
      await note({ kind: 'bulk-search', status: w.status, writeMs: w.writeMs, readMs: w.readMs, bytes: w.bytes, ...s })
      return `${s.items}개 · 쓰기 ${w.writeMs}ms · 읽기 ${w.readMs}ms · 검사 ${s.parseMs}ms · 검색 최대 ${s.searchMax}ms · 못 읽음 ${s.dropped}`
    })} title="라이브러리 최대 개수를 따로 만든 시험 저장소에 쓰고 읽고 검색하는 시간을 재요(CW-204)">대량 저장·검색</button>}
    {text && <span className="muted" role="status" aria-label="Windows 실측 결과">{text}</span>}
  </div>
}
