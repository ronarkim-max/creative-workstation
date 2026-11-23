// 구조 화면 TD·Blender 탭의 "이 파일의 원리"(PK-16) — td-structure-view.tsx에서 옮김(STRUCT-WIRING-02, 동작 그대로)
import { useEffect, useState } from 'react'
import { motionCandidates } from '../loop/blender-motion.ts'
import { structureStores } from '../loop/td-structure.ts'
import type { DocumentStore } from '../model/history.ts'
import { blendBoundary, blendCandidates, parseBlendReply, type Boundary } from '../loop/blend-source.ts'
import { filterFidelity, parseToeReply, toeBoundary, toeCandidates, toeOpenPath } from '../loop/toe-source.ts'
import { applyPrinciple, checkIntake, cleanIntakes, findIntake, intakeSha, recordOf, type Evidence, type Fidelity, type IntakeRecord, type IntakeStatus, type IntakeVerdict, type KnowledgeRecord, type PrincipleCandidate, type SourceMeta } from '../loop/blend-toe-knowledge.ts'

const GRADE_TEXT: Record<Evidence, string> = { SOURCE_VERIFIED: '원본 구조에서 확인', RUNTIME_OBSERVED: '실행 중 관찰', EXPERIMENT_SUPPORTED: '실험으로 뒷받침', RECONSTRUCTED: '재구성(우리가 옮김)', HYPOTHESIS: '가설', UNAVAILABLE: '읽을 수 없음' }
const TRANSLATION_TEXT: Record<PrincipleCandidate['translation'], string> = { exact: '정확히 옮김', approximate: '근사로 옮김', none: '못 옮김' }
const ASK_STATUS: Record<string, string> = { 'not-connected': '연결이 없어요(다리 스크립트가 켜져 있는지 확인)', unknown: '답이 없었어요 — 설치된 다리가 옛것이거나 처리 중 멈춤', rejected: '다리가 거절했어요' }
const UNKNOWN_CODE: Record<string, string> = { scene: '열린 장면이 없어요', 'no-depsgraph': '평가된 장면을 못 읽어요', 'no-root': '그 자리(root)가 없어요', protected: '보호된(개인) COMP — 안을 보지 않아요', 'bad-request': '잘못된 요청', 'bad-shape': '답 모양이 맞지 않아요(다리 판이 다를 수 있음)' }

const INTAKE_TEXT: Record<IntakeStatus, string> = {
  'copy-verified': '분석 사본이 맞아요', 'original-open': '원본이 열려 있어요 — 사본을 여세요', 'unknown-origin': '앱이 만든 사본이 아니에요(원본을 몰라요)',
  'copy-mismatch': '사본이 원본과 달라요(복사 잘못)', 'original-changed': '원본이 바뀌었어요', 'copy-changed': '사본이 만든 뒤 저장돼 바뀌었어요', 'copy-unsaved-edits': '사본에 저장 안 한 변경이 있어요',
}
const PICK_TEXT: Record<string, string> = { cancelled: '고르기를 취소했어요', rejected: '그 파일로는 사본을 만들지 않아요', missing: '파일을 못 찾아요', failed: '사본을 못 만들었어요', 'copy-mismatch': '사본 지문이 원본과 달라요', 'original-changed': '복사하는 사이 원본이 바뀌었어요', error: '데스크톱 오류' }
const short = (sha: string) => `${sha.slice(0, 12)}…`
/** EXPR-SHORT(실제 Blender 2026-11-12): 표본 24개짜리 움직임 식은 화면을 덮는다 — 앞부분만 보이고 전체는 마우스를 올리면(title) */
const shortExpr = (e: string, max = 140) => e.length <= max ? e : `${e.slice(0, max)}… (전체 ${e.length}자)`

/**
 * PK-16 (EPL-01, 요청 PK-16-source-analysis (b)(d)): "이 파일의 원리". 사람이 **열어 둔** Blender 장면·TD 네트워크의 실제 생성 구조를
 * 읽기만 해서(쓰기 0 — 다리가 쿡·펄스·프레임 바꾸기를 하지 않음) 원리 후보마다 무엇을 계산하나·근거 등급·정확/근사·주의·같이 보이지만 원인 아닌 것을 보이고,
 * [작품에 넣기] = 기존 식 노드 한 트랜잭션(실행 취소 한 칸, 원본 그대로). 도구로 남기기는 기존 "도구 → 방금 한 것 → 도구로 저장"(새 저장 길 없음).
 * (b) 분석 사본(사용자 PK16-Q1·Q2 2026-11-09 13:59): 사람이 운영체제 열기 창에서 원본을 고르면 데스크톱이 원본 옆에 새 이름 사본(원본은 읽기만·덮지 않음).
 * 앱은 Blender·TD에서 파일을 열지 않는다 — 사본 경로를 보여 주고 사람이 연다. 읽은 뒤 열린 파일이 그 사본임을 데스크톱이 **디스크 지문으로** 다시 재서
 * 맞을 때만 원리 기록에 원본 지문(sourceArtifactHash)을 붙인다(경로만 맞음·저장 안 한 변경·원본이 바뀜이면 null — 지어내지 않음).
 */
export function PrincipleTaker({ source, store, onPrinciple }: { source: 'td' | 'blender'; store: DocumentStore; /** 요청 PK-17 (3): 넣은 원리 기록을 라이브러리에 남김(도구 카드가 출처·등급을 옮김) */ onPrinciple?: (rec: KnowledgeRecord) => void }) {
  const c = window.creativeConnections
  const can = source === 'td' ? !!c?.tdAnalyze : !!c?.blenderAnalyze
  const app = source === 'td' ? 'touchdesigner' : 'blender'
  const appName = source === 'td' ? 'TouchDesigner' : 'Blender'
  const [read, setRead] = useState<{ cands: PrincipleCandidate[]; boundary: Boundary; meta: SourceMeta; fid: Record<string, Fidelity | null>; where: string; intake: { record: IntakeRecord | null; verdict: IntakeVerdict } | null } | null>(null)
  const [note, setNote] = useState(''), [busy, setBusy] = useState(false)
  const [intakes, setIntakes] = useState<IntakeRecord[]>([]), [intakeNote, setIntakeNote] = useState(''), [picking, setPicking] = useState(false)
  const canIntake = !!c?.sourceIntakePick
  const loadIntakes = async (): Promise<IntakeRecord[]> => {
    if (!c?.sourceIntakeList) return []
    try { const r = await c.sourceIntakeList(); const xs = r.status === 'ok' ? cleanIntakes(r.intakes) : []; setIntakes(xs); return xs } catch { return [] }
  }
  useEffect(() => { // 처음 한 번 기록만 읽음(파일을 만들지 않음)
    let live = true
    c?.sourceIntakeList?.().then((r) => { if (live && r.status === 'ok') setIntakes(cleanIntakes(r.intakes)) }, () => undefined)
    return () => { live = false }
  }, [c])
  if (!can) return null
  // 열라고 안내하는 것은 온전한 사본만(복사 중 원본이 바뀜·지문 다름 기록은 안내하지 않음 — 그 이유는 고를 때 이미 말함)
  const latest = intakes.filter((r) => (!r.app || r.app === app) && r.originalUnchanged !== false && r.copySha256 === r.originalSha256).sort((a, b) => b.copiedAt - a.copiedAt)[0] ?? null
  const pick = async () => {
    setPicking(true); setIntakeNote('')
    try {
      const r = await c!.sourceIntakePick!({ app }) // 열기 창에 이 프로그램 파일만(경로는 사람이 고름)
      if (r.status !== 'ok') { setIntakeNote(`${PICK_TEXT[r.status] ?? r.status}${r.detail ? ` · ${r.detail}` : ''}`); if (r.record) await loadIntakes(); return }
      await loadIntakes()
      setIntakeNote(`사본을 만들었어요(원본은 그대로 · 원본 지문 ${short(r.record!.originalSha256)} = 사본 지문). 이제 ${appName}에서 아래 사본을 직접 여세요.`)
    } catch (e) { setIntakeNote(`못 만들었어요: ${e instanceof Error ? e.message : String(e)}`) } finally { setPicking(false) }
  }
  /** 열린 파일이 앱이 만든 사본인지: 기록에서 찾고 → 데스크톱이 그 파일만 다시 잼(기록에 없는 경로는 데스크톱이 읽지 않음) */
  const verify = async (openPath: string | null, unsaved: boolean): Promise<{ record: IntakeRecord | null; verdict: IntakeVerdict } | null> => {
    if (!c?.sourceIntakeList) return null
    const record = findIntake(await loadIntakes(), openPath, app)
    if (!record || !openPath) return { record: null, verdict: checkIntake(null, openPath ?? '') }
    let originalShaNow: string | null = null, openSha: string | null = null, extra = ''
    if (record.id && c.sourceIntakeCheck) {
      try {
        const r = await c.sourceIntakeCheck({ id: record.id, openPath })
        if (r.status === 'ok') { originalShaNow = r.originalShaNow ?? null; openSha = r.matches === 'copy' ? r.openSha256 ?? null : null }
        else extra = `데스크톱이 다시 재지 못함: ${r.status}${r.detail ? ` · ${r.detail}` : ''}`
      } catch (e) { extra = `데스크톱이 다시 재지 못함: ${e instanceof Error ? e.message : String(e)}` }
    }
    const verdict = checkIntake(record, openPath, originalShaNow, openSha, { unsaved })
    return { record, verdict: extra ? { ...verdict, notes: [...verdict.notes, extra] } : verdict }
  }
  const ask = async () => {
    setBusy(true); setNote('')
    try {
      const r = source === 'td' ? await c!.tdAnalyze!({}) : await c!.blenderAnalyze!({})
      if (r.status !== 'applied' || r.data === undefined) { setNote(`못 읽었어요: ${ASK_STATUS[r.status] ?? r.status}${r.detail ? ` · ${r.detail}` : ''}`); return }
      if (source === 'blender') {
        const p = parseBlendReply(r.data)
        if (!p.ok) { setNote(`못 읽었어요: ${UNKNOWN_CODE[p.unknown] ?? p.unknown}`); return }
        const a = p.analysis, intake = await verify(a.file.path || null, a.file.dirty)
        setRead({ cands: [...blendCandidates(a), ...motionCandidates(structureStores.blender.get()?.structure)] /* TEAR-SEPARATE-01: 움직임 단계(키프레임)도 후보로 — 움직임만 */, boundary: blendBoundary(a), meta: { app: 'blender', appVersion: a.app.version, adapter: a.adapter, file: a.file.path, sha256: intake ? intakeSha(intake.record, intake.verdict) : null }, fid: {}, where: `${a.file.path || '(저장 안 한 파일)'} · 장면 ${a.scene.name} · 프레임 ${a.scene.frame}`, intake })
      } else {
        const p = parseToeReply(r.data)
        if (!p.ok) { setNote(`못 읽었어요: ${UNKNOWN_CODE[p.unknown] ?? p.unknown}`); return }
        // ASSUMPTION A-PK16-TD-DIRTY: TD 답에는 "저장 안 한 변경" 표시가 없음 → 디스크 지문만 봄(화면이 그렇다고 말함)
        const a = p.analysis, cands = toeCandidates(a), open = toeOpenPath(a), intake = await verify(open, false)
        setRead({ cands, boundary: toeBoundary(a), meta: { app: 'touchdesigner', appVersion: null, adapter: a.adapter, file: open ?? a.folder, sha256: intake ? intakeSha(intake.record, intake.verdict) : null }, fid: Object.fromEntries(cands.filter((x) => x.kind === 'filter').map((x) => [x.id, filterFidelity(a, x)])), where: `${a.root}${open ? ` · ${open}` : a.folder ? ` · ${a.folder}` : ''}`, intake })
      }
    } catch (e) { setNote(`못 물었어요: ${e instanceof Error ? e.message : String(e)}`) } finally { setBusy(false) }
  }
  const put = (cand: PrincipleCandidate) => {
    if (!read) return
    const rec = recordOf(cand, read.meta, Date.now(), read.fid[cand.id] ?? null)
    const tx = applyPrinciple(rec, { nodeId: `node-principle-${Date.now().toString(36)}` })
    if ('error' in tx) { setNote(`못 넣었어요: ${tx.error}`); return }
    const res = store.dispatch(tx)
    if (res.ok) onPrinciple?.(rec)
    setNote(res.ok ? `작품에 넣었어요(원본은 그대로 · 실행 취소 한 번이면 빠짐 · ${rec.sourceArtifactHash ? `원본 지문 ${short(rec.sourceArtifactHash)}` : '원본 지문 없음'}): ${shortExpr(rec.mathOrAlgorithm?.source ?? '')} — 도구로 남기려면 "도구 → 방금 한 것 → 도구로 저장"` : `못 넣었어요: ${res.error.message}`)
  }
  const list = (title: string, xs: string[]) => xs.length > 0 && <li><strong>{title}</strong><ul>{xs.map((x) => <li key={x}>{x}</li>)}</ul></li>
  return <section className="live-clip" aria-label="이 파일의 원리" data-testid="principle-taker">
    <strong>이 파일의 원리</strong>
    {canIntake && <div data-testid="source-intake">
      <button disabled={picking} onClick={() => { void pick() }} title="운영체제 열기 창에서 원본 .blend/.toe를 고르면 같은 폴더에 새 이름의 사본을 만들어요. 원본은 읽기만 — 덮지도 바꾸지도 않아요.">{picking ? '사본 만드는 중…' : '원본 고르기 → 옆에 분석 사본 만들기'}</button>
      {latest && <p className="muted" data-testid="source-intake-copy">이 사본을 {appName}에서 직접 여세요(앱은 열지 않아요 — 작업 중인 장면이 닫히지 않게): <code>{latest.copyPath}</code> · 원본 <code>{latest.originalPath}</code> 그대로 · 원본 지문 {short(latest.originalSha256)}</p>}
      {intakeNote && <p role="status" data-testid="source-intake-note">{intakeNote}</p>}
    </div>}
    <button disabled={busy} onClick={() => { void ask() }} title="지금 열려 있는 파일의 실제 생성 구조를 읽기만 해요(그 프로그램에서 아무것도 바꾸지 않음)">{busy ? '읽는 중…' : read ? '다시 읽기' : `${source === 'td' ? 'TD 네트워크' : 'Blender 장면'}에서 원리 읽기(읽기만)`}</button>
    <small className="muted">지금 열어 둔 것을 읽어요 · {canIntake ? '앱이 만든 사본이면 읽은 뒤 지문으로 확인해 원본 지문을 붙여요' : '이 실행본에는 분석 사본 만들기가 없어요 · 원본 지문 없음'}</small>
    {/* PRINCIPLE-NOTE-TOP(실제 TD 11-12): "작품에 넣었어요"·못 읽은 이유가 긴 후보 목록 아래(칸 안 스크롤 밖)에 있어 안 보였다 — 단추 바로 아래로 */}
    {note && <p role="status">{note}</p>}
    {read && <>
      <p className="muted" data-testid="principle-where">읽은 곳: {read.where}</p>
      {read.intake && <p className="muted" data-testid="principle-intake" data-status={read.intake.verdict.status} data-fingerprint={read.intake.verdict.fingerprint ? 'yes' : 'no'}>
        사본 확인: {INTAKE_TEXT[read.intake.verdict.status]} · {read.meta.sha256 ? `원본 지문 ${short(read.meta.sha256)} 붙임` : '원본 지문 없음(붙이지 않음)'} · {read.intake.verdict.notes.slice(1).join(' / ')}</p>}
      {read.cands.length === 0 && <p role="status">옮길 수 있는 원리를 찾지 못했어요 — 아래 경계에 못 읽은 것이 있어요.</p>}
      <ul className="principle-list">{read.cands.map((x) => { const f = read.fid[x.id]; return <li key={x.id} data-kind={x.kind} data-translation={x.translation} data-grade={x.grade}>
        <span>{x.claim}</span> <small className="muted">· {GRADE_TEXT[x.grade]} · {TRANSLATION_TEXT[x.translation]}{f ? ` · 실제 출력과 잰 상대 오차 ${Math.round(f.rel * 1000) / 1000}(${f.n}개)` : ''}</small>
        {x.expr ? <code title={x.expr.length > 140 ? x.expr : undefined}>{shortExpr(x.expr)}</code> : <small className="muted"> 못 옮긴 이유: {x.stops ?? '—'}</small>}
        {x.notes.length > 0 && <small className="muted"> 주의: {x.notes.join(' / ')}</small>}
        {x.alternatives.length > 0 && <small className="muted" data-testid="principle-alternatives"> 같이 보이지만 원인이라 하지 않음: {x.alternatives.join(' / ')}</small>}
        <button disabled={!x.expr} onClick={() => put(x)} aria-label={`${x.claim} — 작품에 넣기`}>작품에 넣기</button>
      </li> })}</ul>
      <details><summary>경계 — 다른 곳에서 돌리려면 필요한 것 · 못 읽은 것</summary><ul>{list('상태', read.boundary.state)}{list('효과', read.boundary.effects)}{list('자원', read.boundary.resources)}{list('못 읽음', read.boundary.unavailable)}</ul></details>
    </>}
  </section>
}
