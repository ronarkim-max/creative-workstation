/**
 * EXT-STATE-01 외부 연결 패널 안 한 칸: 작품 파일에 담긴 바깥 앱(TD·Max·Live) 상태 ↔ 지금 그 앱. 새 화면이 아님.
 * 보이기만이 기본 — 사람이 '복원'을 눌러야 우리 몫(앱이 보낸 값·꽂은 조각)을 다시 보낸다. 지은 것은 하나씩 '다시 짓기'.
 */
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { DocumentStore } from '../model/history.ts'
import { EXT_APPS, type ExtApp } from '../model/ext-state.ts'
import { compareExternalApp, restorable, type AppCompare } from '../loop/ext-state.ts'
import { structureStores } from '../loop/td-structure.ts'
import { externalHistory } from './external-edits.ts'
import { bindWork, captureFor, rebuildApp, restoreApp } from './ext-state-run.ts'

const NAME: Record<ExtApp, string> = { td: 'TouchDesigner', max: 'Max', ableton: 'Ableton Live' }
const when = (ms: number) => { const d = new Date(ms); return `${d.getMonth() + 1}-${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
const subscribeAll = (f: () => void) => { const offs = EXT_APPS.map((a) => structureStores[a].subscribe(f)); return () => offs.forEach((o) => o()) }
const structureKey = () => EXT_APPS.map((a) => structureStores[a].get()?.at ?? 0).join('|')

function summary(c: AppCompare): string {
  const n = (s: string) => c.sets.filter((x) => x.status === s).length
  const parts = [`보낸 값 ${c.sets.length}${c.connected && c.sets.length ? `(같음 ${n('same')} · 다름 ${n('differs')} · 없음 ${n('missing')})` : ''}`]
  if (c.plugs.length) parts.push(`꽂은 조각 ${c.plugs.length}${c.connected ? `(빠짐 ${c.plugs.filter((p) => p.status === 'missing').length})` : ''}`)
  if (c.builds.length) parts.push(`지은 것 ${c.builds.length}`)
  if (c.changes) parts.push(`저장 뒤 그 앱에서 바뀐 것 ${c.changes.length}`)
  return parts.join(' · ')
}

export function ExtStateSection({ store }: { store: DocumentStore }) {
  const doc = useSyncExternalStore(store.subscribe, () => store.getSnapshot().document)
  useEffect(() => { bindWork(doc.id) }, [doc.id])
  const sKey = useSyncExternalStore(subscribeAll, structureKey)
  const hv = useSyncExternalStore(externalHistory.subscribe, externalHistory.getVersion)
  const [busy, setBusy] = useState(false), [lines, setLines] = useState<string[]>([])
  const saved = doc.external
  const compares = useMemo(() => EXT_APPS.flatMap((a) => { const s = saved?.apps[a]; return s ? [{ s, c: compareExternalApp(a, s, structureStores[a].get()?.structure ?? null) }] : [] }), [saved, sKey, hv]) // eslint-disable-line react-hooks/exhaustive-deps
  const pending = useMemo(() => captureFor(doc), [doc, sKey, hv]) // eslint-disable-line react-hooks/exhaustive-deps
  const pendingText = pending ? EXT_APPS.flatMap((a) => { const p = pending.apps[a]; if (!p) return []; const bits = [p.sets.length && `보낸 값 ${p.sets.length}`, p.plugs.length && `조각 ${p.plugs.length}`, p.builds.length && `지은 것 ${p.builds.length}`, p.structure ? '구조 사본' : p.structureOmitted && '구조 사본 뺌(너무 큼)'].filter(Boolean); return [`${NAME[a]} ${bits.join(' · ')}`] }).join(' / ') : ''
  if (!compares.length && !pending) return null
  const run = async (f: () => Promise<string[] | string>) => { setBusy(true); try { const r = await f(); setLines(Array.isArray(r) ? r : [r]) } catch (e) { setLines([e instanceof Error ? e.message : String(e)]) } finally { setBusy(false) } }
  return <section className="ext-state" aria-label="작품 파일의 바깥 앱 상태">
    <p><strong>작품 파일의 바깥 앱 상태</strong> <span className="muted">— 앱이 TD·Max·Live에 보낸 값·꽂은 조각·지은 것과 구조 사본만(그 앱의 파일은 덮지 않음)</span></p>
    {pending && <p className="muted" data-testid="ext-state-pending">저장하면 담김: {pendingText}</p>}
    {compares.map(({ s, c }) => <div key={c.app} data-app={c.app}>
      <div className="control-row">
        <span data-testid={`ext-state-${c.app}`}>{NAME[c.app]} · 작품 파일 {when(s.savedAt)} · {summary(c)}{c.connected ? '' : ' · 연결 안 됨 — 이어지면 비교해요'}{s.structureOmitted ? ' · 구조 사본은 너무 커서 안 담김' : ''}</span>
        <button disabled={busy || !c.connected || restorable(c) === 0} title={c.connected ? '우리 몫 중 다른 값·빠진 조각만 다시 보냄 · 그 사이 바뀐 값은 그 앱이 덮지 않음 · 실행 취소로 되돌리기' : '그 앱이 연결되면 눌러요'}
          onClick={() => { void run(() => restoreApp(c)) }}>{`${NAME[c.app]} 복원`}</button>
      </div>
      <details><summary>차이 보기</summary><ul className="ext-state-list">
        {c.sets.map((x) => <li key={`s:${x.item.path}/${x.item.par}`} data-status={x.status}>{x.item.label} · {x.path} {x.item.par}: 작품 파일 {String(x.item.value)}{x.now !== undefined ? ` · 지금 ${String(x.now)}` : ''} · {x.status === 'same' ? '같음' : x.status === 'differs' ? '다름' : x.status === 'missing' ? `없음(${x.why ?? ''})` : '모름'}{x.renamed ? ' · 이름 바뀜(같은 안정 ID)' : ''}</li>)}
        {c.plugs.map((p) => <li key={`p:${p.item.id}`} data-status={p.status}>조각 {p.item.label}: {p.status === 'present' ? '꽂혀 있음' : p.status === 'missing' ? '빠짐' : '모름'}</li>)}
        {c.builds.map((b) => <li key={`b:${b}`}>지은 것 {b} <button disabled={busy || !c.connected || c.app === 'ableton'} onClick={() => { void run(() => rebuildApp(c.app, b)) }}>다시 짓기</button></li>)}
        {(c.changes ?? []).slice(0, 30).map((t, i) => <li key={`c:${i}`} className="muted">저장 뒤 바뀜(보기만): {t}</li>)}
        {(c.changes?.length ?? 0) > 30 && <li className="muted">… {c.changes!.length - 30}개 더</li>}
      </ul></details>
    </div>)}
    {lines.length > 0 && <ul aria-live="polite" data-testid="ext-state-result">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul>}
  </section>
}
