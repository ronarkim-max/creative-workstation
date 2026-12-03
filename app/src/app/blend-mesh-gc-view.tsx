/**
 * D8-CKPT-LIFE(사용자 승인 12-03 21:52): 내장 Blender 칸의 '메시 기록 정리' — 안 쓰는 메시 체크포인트 수·크기 · 확인 후 격리(7일 동안 되돌릴 수 있음) ·
 * 격리 중 · 기한 지난 것만 영구 삭제(한 번 더 확인) · 자동 정리(기본 끔 — 켜면 앱을 열 때 격리 + 기한 지난 것 지움, 같은 검사).
 * 판단·파일 일은 모두 데스크톱(desktop/blend-mesh-gc.cjs). 화면은 자기가 가진 참조(mesh-refs.ts)만 보내고, 모르면(complete 아님) 데스크톱이 아무것도 안 함.
 */
import { useEffect, useState } from 'react'
import { collectMeshRefs } from './mesh-refs.ts'

import type { MeshGcReply } from './blend-mesh-gc-types.ts'
export type { MeshGcReply }
type Bridge = { blendMeshGc?: (a: unknown) => Promise<MeshGcReply> }
const bridge = (): Bridge | undefined => (globalThis as unknown as { creativeConnections?: Bridge }).creativeConnections
export const AUTO_KEY = 'cw.meshGcAuto.v1'
export const sizeText = (b: number) => (b >= 1 << 30 ? `${(b / (1 << 30)).toFixed(1)} GB` : b >= 1 << 20 ? `${(b / (1 << 20)).toFixed(1)} MB` : b >= 1024 ? `${(b / 1024).toFixed(1)} KB` : `${b} B`)
const day = (t: number) => new Date(t).toLocaleDateString()

/** 정리 한 번(자동 정리 · 시험): 상태 → 대상 격리 → 기한 지난 것 지움. 모르면 아무것도 안 함 */
export async function autoClean(b: Bridge | undefined = bridge()): Promise<string> {
  const gc = b?.blendMeshGc; if (!gc) return 'off'
  const r = collectMeshRefs(); if (!r.complete) return 'unknown'
  const s = await gc({ action: 'status', ...r }); if (s.status !== 'ok') return s.status
  if (s.candidates.count) await gc({ action: 'quarantine', ...collectMeshRefs(), files: s.candidates.files.map(({ name, stamp }) => ({ name, stamp })) })
  if (s.expired.count) await gc({ action: 'purge', ...collectMeshRefs() })
  return 'done'
}
let autoRan = false
/** 앱을 열고 내장 Blender 칸이 처음 보일 때 한 번(켠 사람만) */
export function useMeshGcAuto() {
  useEffect(() => { if (autoRan) return; let on = false; try { on = localStorage.getItem(AUTO_KEY) === '1' } catch { /* 없음 */ } if (!on) return; autoRan = true; void autoClean() }, [])
}

export function MeshGcPanel() {
  const gc = bridge()?.blendMeshGc
  const [open, setOpen] = useState(false)
  const [s, setS] = useState<MeshGcReply | null>(null)
  const [ask, setAsk] = useState<'quarantine' | 'purge' | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [auto, setAuto] = useState(() => { try { return localStorage.getItem(AUTO_KEY) === '1' } catch { return false } })
  const look = async () => { if (!gc) return; const r = collectMeshRefs(); setS(r.complete ? await gc({ action: 'status', ...r }) : { status: 'unknown', why: '화면이 열린 작품·기록의 참조를 다 모으지 못했어요 — 모르면 보존해요' }) }
  useEffect(() => { if (open) void look() }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!gc) return null
  const act = async (a: 'quarantine' | 'purge' | 'restore') => {
    setAsk(null)
    const r = a === 'restore' ? await gc({ action: 'restore', batch: 'all' }) : a === 'purge' ? await gc({ action: 'purge', ...collectMeshRefs() })
      : await gc({ action: 'quarantine', ...collectMeshRefs(), files: s && s.status === 'ok' ? s.candidates.files.map(({ name, stamp }) => ({ name, stamp })) : [] })
    setMsg(r.status === 'quarantined' ? `${r.moved}개 격리 · ${sizeText(r.bytes)}${r.skipped ? ` · ${r.skipped}개는 검사 뒤 바뀌었거나 다시 쓰여서 그대로 둠` : ''}`
      : r.status === 'restored' ? `${r.restored}개 되돌림${r.conflicts ? ` · ${r.conflicts}개는 같은 이름이 이미 있어 격리에 그대로` : ''}`
        : r.status === 'purged' ? `${r.deleted}개 영구 삭제 · ${sizeText(r.bytes)}${r.restored ? ` · ${r.restored}개는 그사이 다시 쓰여서 되돌림` : ''}` : `안 했어요 — ${'why' in r ? r.why : r.status}`)
    await look()
  }
  const ok = s && s.status === 'ok' ? s : null
  return <div className="blend-mesh-gc" role="group" aria-label="메시 기록 정리" data-testid="blend-mesh-gc" data-status={s?.status ?? ''}>
    <button aria-expanded={open} onClick={() => { setOpen(!open); setAsk(null); setMsg(null) }} title="편집 모드의 위상 연산이 남긴 메시 체크포인트 중 어디에서도 안 쓰는 것을 찾아 정리(격리 → 7일 뒤 삭제)">메시 기록 정리</button>
    {open && s && !ok && 'why' in s && <span role="status" data-testid="blend-mesh-gc-why">정리하지 않아요 — {s.why}</span>}
    {open && ok && <>
      <span role="status" data-testid="blend-mesh-gc-count" data-count={ok.candidates.count} data-bytes={ok.candidates.bytes}
        title={`보존: 쓰는 것 ${ok.kept.referenced} · 정리 기능 전 파일 ${ok.kept.old} · 방금 쓰인 것 ${ok.kept.recent} · 파일 아님 ${ok.kept.odd}`}>안 쓰는 메시 기록 {ok.candidates.count}개 · {sizeText(ok.candidates.bytes)}</span>
      {ask !== 'quarantine' && <button disabled={!ok.candidates.count} onClick={() => setAsk('quarantine')}>확인 후 격리…</button>}
      {ask === 'quarantine' && <><span>{ok.candidates.count}개를 격리할까요? {Math.round(ok.graceMs / 86_400_000)}일 동안 되돌릴 수 있고 그 뒤에만 지울 수 있어요</span>
        <button onClick={() => void act('quarantine')}>격리</button><button onClick={() => setAsk(null)}>그만</button></>}
      <span data-testid="blend-mesh-gc-quarantine" data-count={ok.quarantine.count}>격리 중 {ok.quarantine.count}개 · {sizeText(ok.quarantine.bytes)}{ok.quarantine.batches[0] ? ` · 가장 이른 삭제 가능 ${day(ok.quarantine.batches[0].purgeAt)}` : ''}</span>
      <button disabled={!ok.quarantine.count} onClick={() => void act('restore')}>모두 되돌리기</button>
      {ask !== 'purge' && <button disabled={!ok.expired.count} onClick={() => setAsk('purge')} data-testid="blend-mesh-gc-purge">기한 지난 {ok.expired.count}개 지우기…</button>}
      {ask === 'purge' && <><span>{ok.expired.count}개({sizeText(ok.expired.bytes)})를 영구 삭제할까요? 되돌릴 수 없어요(지우기 직전 다시 확인해 쓰이면 되돌림)</span>
        <button onClick={() => void act('purge')}>영구 삭제</button><button onClick={() => setAsk(null)}>그만</button></>}
      <label title="켜면 앱을 열 때마다 같은 검사로 격리하고 기한 지난 것만 지워요"><input type="checkbox" checked={auto} onChange={(e) => { setAuto(e.target.checked); try { localStorage.setItem(AUTO_KEY, e.target.checked ? '1' : '0') } catch { /* 없음 */ } }} />자동 정리(기본 끔)</label>
    </>}
    {open && msg && <span role="status" data-testid="blend-mesh-gc-msg">{msg}</span>}
  </div>
}
