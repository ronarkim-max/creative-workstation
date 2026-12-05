import { useState, useSyncExternalStore, type ReactNode } from 'react'
import { appNotice } from './app-notice.ts'
import { versionChanges, versionTree, type Version, type VersionTreeNode } from '../loop/branch.ts'
import { adoptableChanges, structureStores, structureValueDiff, tdVersionsStore, tdViewStore, type StructureSource, type TdStructure } from '../loop/td-structure.ts'
import { AFFECTS_TEXT, compareVersions, type Comparison } from '../loop/branch-compare.ts'
import { offlineJsBox, jsRenderNote } from './js-box.ts'
import { renderWork } from './render-wav.ts'
import { mediumOf } from './medium.ts'
import type { Project } from '../model/types.ts'
import { canRemoveCopy, describeResult, editExternalValue, externalHistory, removeCopy } from './external-edits.ts'
import { runGrouped } from './undo-group.ts'
import { branchNotes } from './branch-notes.ts'

/**
 * 버전 나무(BRANCH-01 "버전 나무·목록, 평소 숨김"): 원래 작품을 뿌리로, "여기서부터 다시"·실험으로 갈라진 버전을 가지로 그린다.
 * 각 가지에 어디서 갈라졌는지(잡은 순간 시각)와 갈라진 뒤 바뀐 것(값·노드)을 보이고, 누르면 그 버전으로 간다.
 * 버전은 작품 파일에는 들어가지 않고, 이 컴퓨터에 자동 저장돼 다시 켜서 "이어서 하기"하면 되살아난다(Q-03 확장).
 */
/** PD-09: 버전 나란히 재기 — 같은 시계로 처음부터 다시 돌린 실제 출력(점수·순위 없음). 누르면 계산(무거울 수 있어 자동으로 안 함) */
function Spark({ values, lo, hi }: { values: number[] | null; lo: number; hi: number }) {
  if (!values) return <span className="muted">실행 안 됨</span>
  const w = 120, h = 28, span = hi - lo || 1
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${((i / Math.max(1, values.length - 1)) * w).toFixed(1)},${(h - ((v - lo) / span) * h).toFixed(1)}`).join(' ')
  return <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true" className="branch-spark"><path d={d} fill="none" stroke="currentColor" strokeWidth={1.2} /></svg>
}
/** PD-09 소리 A/B(DL-062 매체별 집중 비교): 그 버전의 소리를 화면과 같은 소리 엔진으로 처음부터 그려 들려줌 — 하나씩(다른 것을 누르면 멈추고 바꿈) */
let abCtx: AudioContext | null = null, abSrc: AudioBufferSourceNode | null = null
/** 방금 그린 소리의 사실(시험·확인용 — 화면 글과 같은 출처) */
let lastRender = ''
async function playVersion(doc: Project, seconds: number, onEnd: () => void): Promise<string> {
  abCtx ??= new AudioContext(); void abCtx.resume() // 누른 순간(사용자 동작)에 소리 장치를 깨움 — 그리는 동안 기다리면 브라우저가 막음
  const r = await renderWork(doc, seconds, undefined, offlineJsBox())
  if (!r) return '이 버전에는 소리 노드가 이어져 있지 않아요'
  lastRender = `zc=${r.zc.toFixed(1)};peak=${r.peak.toFixed(3)};js=${r.js ? `${r.js.used.length}/${r.js.blocked.length}/${r.js.failed.length}` : '-'}`
  abSrc?.stop()
  const buf = abCtx.createBuffer(1, r.pcm.length, r.sampleRate); buf.copyToChannel(r.pcm as Float32Array<ArrayBuffer>, 0)
  const src = abCtx.createBufferSource(), g = abCtx.createGain(); g.gain.value = 0.3
  src.buffer = buf; src.connect(g).connect(abCtx.destination); src.onended = () => { if (abSrc === src) { abSrc = null; onEnd() } }
  abSrc = src; src.start()
  return `재생 중(${r.seconds}초 · 최대 ${r.peak.toFixed(2)}${jsRenderNote(r.js)})`
}
export function BranchCompare({ original, versions, onMerge }: { original: Project; versions: readonly Version[]; onMerge?: (v: Version) => void }) {
  const [c, setC] = useState<Comparison | null>(null), [playing, setPlaying] = useState<string | null>(null), [abNote, setAbNote] = useState('')
  const docOf = (id: string) => id === 'original' ? original : versions.find((v) => v.id === id)?.experiment.store.getCommittedState().document
  const listen = (id: string) => { const d = docOf(id); if (!d) return; if (playing === id) { abSrc?.stop(); setPlaying(null); return } setPlaying(id); setAbNote('그리는 중…'); void playVersion(d, 6, () => setPlaying(null)).then(setAbNote, (e: unknown) => { setPlaying(null); setAbNote(`못 그렸어요: ${e instanceof Error ? e.message : String(e)}`) }) }
  const run = () => setC(compareVersions({ name: '원래 작품', document: original }, versions.map((v) => ({ id: v.id, name: v.name, base: v.experiment.base.document, document: v.experiment.store.getCommittedState().document })), 6))
  return <section className="branch-compare" aria-label="버전 나란히 재기">
    <button onClick={run}>{c ? '다시 재기' : '버전 나란히 재기(같은 시계로)'}</button>
    {c && <>
      <p className="muted">{c.note} · {c.seconds}초 · 소리 듣기는 같은 소리 엔진으로 처음 6초를 그려 들려줌(하나씩 번갈아){abNote && <> · <span role="status" data-render={lastRender}>{abNote}</span></>}</p>
      <div className="branch-compare-scroll"><table>
        <thead><tr><th>출력</th>{c.columns.map((col) => { const v = versions.find((x) => x.id === col.id); return <th key={col.id} data-executable={col.executable}>
          <strong>{col.name}</strong>
          <small>{col.id === 'original' ? '기준' : `값 ${col.changes.params} · 노드 ${col.changes.nodes} · 연결 ${col.changes.edges}${col.changes.other ? ` · 기타 ${col.changes.other}` : ''}`}</small>
          {col.affects && <small data-testid="compare-affects" data-affects={col.affects}>{AFFECTS_TEXT[col.affects]}</small>}
          {!col.executable && <small role="note" title={col.blocked.join('\n')}>실행 안 됨 — {col.blocked.slice(0, 2).join(' / ')} · 구조에서 그 연결을 고치면 다시 재요(버전은 그대로 남음)</small>}
          {col.executable && <button aria-pressed={playing === col.id} onClick={() => listen(col.id)} aria-label={`소리 듣기: ${col.name}`}>{playing === col.id ? '멈춤' : '소리 듣기'}</button>}
          {v && onMerge && <button onClick={() => onMerge(v)} aria-label={`이 버전에서 고른 것만 원래로: ${col.name}`}>고른 것만 원래로</button>}
        </th> })}</tr></thead>
        <tbody>{c.rows.map((r) => { const all = r.series.flatMap((s) => s ?? []), lo = Math.min(...all), hi = Math.max(...all); const n = original.composition.nodes[r.key.split('|')[0]!] ?? versions.map((v) => v.experiment.store.getCommittedState().document.composition.nodes[r.key.split('|')[0]!]).find(Boolean); return <tr key={r.key} data-medium={n ? mediumOf(n) : undefined}>
          <th scope="row">{r.label}<br /><small>{r.what}</small></th>
          {r.series.map((s, i) => <td key={i} data-differs={r.differs[i] || undefined}><Spark values={s} lo={lo} hi={hi} />{s && <small>{Math.min(...s).toFixed(3)}~{Math.max(...s).toFixed(3)}{i > 0 ? (r.differs[i] ? ' · 원래와 다름' : ' · 원래와 같음') : ''}</small>}</td>)}
        </tr> })}</tbody>
      </table></div>
    </>}
  </section>
}

export function VersionTree({ versions, currentId, onChoose, onClose, onMerge, onStar, side = false, original }: { versions: readonly Version[]; currentId: string | null; onChoose: (v: Version | null) => void; onClose: () => void; onMerge?: (v: Version) => void; /** KEEP-STARRED-01 후보에 별표(남기기) 켜고 끄기 */ onStar?: (v: Version) => void; side?: boolean; /** PD-09 나란히 재기 기준 */ original?: Project }) {
  // 버전 안의 작품이 바뀌면 바뀐 수를 다시 센다
  useSyncExternalStore((f) => { const offs = versions.map((v) => v.experiment.store.subscribe(f)); return () => offs.forEach((o) => o()) }, () => versions.map((v) => v.experiment.store.getCommittedState().revision).join(','))
  const { roots, unknown } = versionTree(versions)
  const row = (n: VersionTreeNode, depth: number): ReactNode => {
    const v = n.version, c = versionChanges(v), current = v.id === currentId
    const what = [c.params ? `값 ${c.params}개` : '', c.added ? `노드 +${c.added}` : '', c.removed ? `노드 −${c.removed}` : '', c.edges ? `연결 ${c.edges > 0 ? "+" : ""}${c.edges}` : ''].filter(Boolean).join(' · ') || '아직 안 바꿈'
    return <li key={v.id} style={{ ['--depth' as string]: depth }}>
      <button className="version-node" aria-current={current || undefined} onClick={() => onChoose(v)} title={v.name}>
        <strong>{v.name}</strong>
        <small>{v.sourceId ? `잡은 순간 ${v.startT.toFixed(1)}초부터` : '실험'} · {what}</small>
        {v.fidelity && <small className="fidelity" data-level={v.fidelity.level} title={v.fidelity.lines.join('\n')}>{v.fidelity.short}</small>}
      </button>
      {onMerge && <button className="version-merge" onClick={() => onMerge(v)} aria-label={`원래 작품으로 합치기: ${v.name}`}>원래로 합치기</button>}
      {v.candidate && onStar && <button className="version-star" aria-pressed={!!v.starred} onClick={() => onStar(v)} aria-label={`별표 — 남기기: ${v.name}`} title={v.starred ? '별표: 앱을 꺼도 남아요(누르면 해제)' : '후보예요 — 별표를 안 하면 앱을 끌 때 사라져요'}>{v.starred ? '★ 남김' : '☆ 남기기'}</button>}
      {n.children.length > 0 && <ul>{n.children.map((k) => row(k, depth + 1))}</ul>}
    </li>
  }
  return <section className="version-tree" aria-label="버전 나무" data-side={side || undefined}>
    <header><strong>버전 나무</strong><small className="muted">누르면 그 버전으로 · 원래 작품은 그대로</small><button onClick={onClose} aria-label="버전 나무 닫기">닫기</button></header>
    {original && versions.length > 0 && <BranchCompare original={original} versions={versions} onMerge={onMerge} />}
    <ul className="version-tree-root">
      <li><button className="version-node root" aria-current={currentId === null || undefined} onClick={() => onChoose(null)}><strong>원래 작품 · 우리 구조</strong><small>뿌리</small></button>
        {roots.length > 0 && <ul>{roots.map((n) => row(n, 1))}</ul>}
      </li>
    </ul>
    {(['td', 'blender'] as const).map((src) => <ExternalCopies key={src} source={src} />)}
    {unknown.length > 0 && <><p className="muted">어느 버전에서 잡았는지 모르는 것(이전 실행에서 잡았거나 갈라진 버전이 없어짐):</p><ul className="version-tree-root">{unknown.map((n) => row(n, 0))}</ul></>}
  </section>
}

const PROGRAM: Record<StructureSource, string> = { td: 'TouchDesigner', blender: 'Blender', ableton: 'Ableton', max: 'Max' }
/**
 * 외부 프로그램 쪽 "여기서부터 다시" 복사본(TD 우리 /cw_versions · Blender 우리 CW_Versions)을 같은 나무에:
 * 그 프로그램의 원래 작품을 뿌리로, 복사본을 가지로. 복사본마다 고른 순간 시각과 "지금 원래와 다른 값" 수.
 * TD 복사본은 눌러서 결과 화면에서 번갈아 보기, Blender 복사본은 Blender 화면에서 원래 옆에 나란히 있음(앱에서 바꿔 보기 없음).
 */
function ExternalCopies({ source }: { source: StructureSource }) {
  const all = useSyncExternalStore(tdVersionsStore.subscribe, tdVersionsStore.get)
  const snap = useSyncExternalStore(structureStores[source].subscribe, structureStores[source].get)
  const viewing = useSyncExternalStore(tdViewStore.subscribe, tdViewStore.get)
  useSyncExternalStore(branchNotes.subscribe, branchNotes.get)
  const copies = all.filter((v) => v.source === source)
  if (!copies.length) return null
  const canView = source === 'td' && !!window.creativeConnections?.tdView
  const moments = structureStores[source].moments()
  // TIMELINE-EDIT-01: 값을 바꿔 만든 복사본은 그 순간 값이 아니라 복사본이 실제로 받은 값(메모의 구조)과 비교 — 기록이 밀려나도 남음
  const madeOf = (v: { id: string; momentAt: number }) => branchNotes.of(v.id)?.structure ?? moments.find((x) => x.at === v.momentAt)?.structure
  const diff = (v: { id: string; momentAt: number }) => { const m = madeOf(v); return m && snap ? structureValueDiff(m, snap.structure) : null }
  return <ul className="version-tree-root" aria-label={`${PROGRAM[source]} 버전`}>
    <li><button className="version-node root" aria-current={(source === 'td' && canView ? viewing === null : true) || undefined} disabled={!canView} onClick={() => tdViewStore.set(null)}><strong>{PROGRAM[source]} 원래 작품</strong><small>{source === 'td' ? '결과 화면에 원래 결과' : 'Blender 장면의 원래 물체'}</small></button>
      <ul>{copies.map((v) => { const d = diff(v), note = branchNotes.of(v.id); return <li key={v.id}>
        <button className="version-node" aria-current={(source === 'td' && viewing === v.root) || undefined} disabled={!canView} onClick={() => tdViewStore.set(v.root)} title={source === 'td' ? '결과 화면에서 이 복사본 보기' : 'Blender에서 원래 옆에 나란히 있어요'}>
          <strong>{new Date(v.momentAt).toLocaleTimeString()}부터 다시 · 복사본</strong>
          <small>{source === 'td' ? '우리 /cw_versions 안' : 'Blender CW_Versions · 원래 옆'} · {d === null ? '그 순간 기록이 밀려나 비교 못 함' : d === 0 ? '지금 원래와 같은 값' : `지금 원래와 다른 값 ${d}개`}</small>
          {note && <small className="version-note">메모: {note.text}</small>}
        </button>
        <RemoveCopy id={v.id} />
        {snap && d !== null && d > 0 && <AdoptCopy source={source} moment={madeOf(v)!} now={snap.structure} />}
        </li> })}</ul>
    </li>
  </ul>
}

const fmt = (v: number | boolean) => (typeof v === 'boolean' ? (v ? '켜짐' : '꺼짐') : Math.abs(v) >= 100 ? v.toFixed(1) : String(Math.round(v * 1000) / 1000))
/**
 * EXT-ADOPT-Q(사용자 승인 2026-11-05: 값만): 복사본을 만든 순간의 값 중 고른 것만 원래 OP·물체로.
 * 값 바꾸기(A3)와 같은 길 — 바꾸기 전 값 기록, 그 프로그램이 적용했다고 답해야 기록, 그사이 바뀌었으면 거절(expect), 앱 실행 취소로 하나씩 되돌림.
 * 고정 값만(식은 잠금), 단계·물체 더하기·빼기는 하지 않는다.
 */
function AdoptCopy({ source, moment, now }: { source: StructureSource; moment: TdStructure; now: TdStructure }) {
  const [open, setOpen] = useState(false), [skip, setSkip] = useState<string[]>([]), [busy, setBusy] = useState(false), [note, setNote] = useState('')
  const bridge = window.creativeConnections, canSet = source === 'td' ? !!bridge?.tdSet : !!bridge?.blenderSet
  const items = adoptableChanges(moment, now), key = (i: (typeof items)[number]) => `${i.path}\u0000${i.par}`
  if (!canSet || !items.length) return null
  const chosen = items.filter((i) => !skip.includes(key(i)))
  const apply = async () => {
    setBusy(true)
    const lines: string[] = []
    // UNDO-GROUP-01: 여러 값은 묶음 하나 — 하나라도 안 되면 앞서 바꾼 값까지 원래대로, 되면 실행 취소 한 번에 모두
    if (chosen.length > 1) lines.push((await runGrouped(null, { label: `복사본 값 ${chosen.length}개 원래로`, sets: chosen.map((i) => ({ source, path: i.path, par: i.par, before: i.now, after: i.moment, label: `${i.opName} · ${i.label}` })) })).text)
    else for (const i of chosen) lines.push(describeResult(source, await editExternalValue(source, { path: i.path, par: i.par, label: `${i.opName} · ${i.label}`, before: i.now, after: i.moment }), `${i.opName} · ${i.label} → ${fmt(i.moment)}`))
    setBusy(false); setNote(lines.join(' / ')); setSkip([])
  }
  if (!open) return <button className="version-adopt-open" onClick={() => setOpen(true)}>원래로 가져오기…</button>
  return <div className="version-adopt" role="group" aria-label="복사본 값을 원래로 가져오기">
    <p className="muted">복사본을 만든 순간의 값 → 지금 원래 {PROGRAM[source]}. 고정 값만 · 여러 값은 실행 취소 한 번에 함께</p>
    <ul>{items.map((i) => <li key={key(i)}><label><input type="checkbox" checked={!skip.includes(key(i))} onChange={(e) => setSkip(e.target.checked ? skip.filter((k) => k !== key(i)) : [...skip, key(i)])} /> {i.opName} · {i.label} <small className="muted">지금 {fmt(i.now)} → {fmt(i.moment)}</small></label></li>)}</ul>
    <button className="primary" disabled={busy || !chosen.length} onClick={() => { void apply() }}>고른 값 원래로 ({chosen.length}개)</button> <button onClick={() => setOpen(false)}>닫기</button>
    {note && <p role="status" className="muted">{note}</p>}
  </div>
}

/** COPY-DELETE: 복사본 지우기(실행 취소로 되살림). 되살릴 기록이 없으면 단추를 막고 이유를 말한다. */
function RemoveCopy({ id }: { id: string }) {
  useSyncExternalStore(externalHistory.subscribe, externalHistory.getVersion)
  const [note, setNote] = useState('')
  const ok = canRemoveCopy(id)
  return <div className="version-remove">
    <button disabled={!ok} title={ok ? '복사본 지우기 · 실행 취소로 되살림' : '이번 실행에서 만든 복사본만 앱에서 지울 수 있어요(되살릴 기록이 있어야 해서)'} onClick={() => { void removeCopy(id).then((n) => { setNote(n); appNotice(n) }) }}>복사본 지우기</button>
    {note && <small className="muted" aria-live="polite">{note}</small>}
  </div>
}
