// 구조 화면 Max 탭의 "Max 파일의 원리"(MAXPAT-FILE-ENTRY-01 — PK-15 요청 4절의 화면 입구). 분석은 loop/maxpat-*.ts(있던 것), 여기는 입구와 보여 주기만.
import { useRef, useState } from 'react'
import type { DocumentStore } from '../model/history.ts'
import { applyPrinciple, type Evidence, type KnowledgeRecord } from '../loop/blend-toe-knowledge.ts'
import { intakeMaxpat } from '../loop/maxpat-capability.ts'
import { factsByGrade } from '../loop/maxpat-capability.ts'
import type { MaxpatAnalysis } from '../loop/maxpat-analyze.ts'
import { chainRecord, genOps, genRecord, maxpatCandidates, type ChainMode, type MaxpatCandidate, type MaxpatCandidates } from '../loop/maxpat-candidates.ts'
import { MAXPAT_MAX_CHARS } from '../loop/maxpat-source.ts'
import { PrincipleMapPanel } from './principle-map-panel.tsx'
import { MaxFeedbackMoves } from './max-feedback-moves.tsx'
import { MaxIsolatePicker } from './principle-isolate-picker.tsx'
import { mapOfMaxpat } from '../loop/principle-map.ts'

const GRADE_TEXT: Record<Evidence, string> = { SOURCE_VERIFIED: '파일에 적힘', RUNTIME_OBSERVED: '실행 중 관찰', EXPERIMENT_SUPPORTED: '실험으로 뒷받침', RECONSTRUCTED: '우리가 짜 맞춤', HYPOTHESIS: '가설', UNAVAILABLE: '모름' }
const PICK_TEXT: Record<string, string> = { cancelled: '고르기를 취소했어요', rejected: '그 파일로는 사본을 만들지 않아요', missing: '파일을 못 찾아요', failed: '사본을 못 만들었어요', 'copy-mismatch': '사본 지문이 원본과 달라요', 'original-changed': '복사하는 사이 원본이 바뀌었어요', 'copy-changed': '사본이 기록 뒤 바뀌었어요 — 새 사본을 만들어 주세요', 'unknown-id': '그 사본 기록이 없어요', error: '데스크톱 오류' }
const short = (sha: string) => `${sha.slice(0, 12)}…`
const shortExpr = (e: string, max = 140) => e.length <= max ? e : `${e.slice(0, max)}… (전체 ${e.length}자)`
const num = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 1 ? v.toFixed(2) : v.toPrecision(2))

/**
 * "Max 파일" 탭을 여는 신호. 외부 구조가 하나도 없을 때는 구조 화면에 탭 줄이 없다(기존 배치 그대로) — 사람이 이 신호를 낸 뒤에만 탭이 생긴다.
 * 입구: 명령 검색 "Max 파일에서 원리 읽기" · 외부 연결 패널의 같은 이름 단추. 외부 구조가 하나라도 있으면 탭 줄에 늘 보인다.
 */
let maxFileN = 0
const maxFileListeners = new Set<() => void>()
export const maxFileTab = {
  get: () => maxFileN,
  open() { maxFileN++; maxFileListeners.forEach((f) => f()) },
  subscribe(f: () => void) { maxFileListeners.add(f); return () => { maxFileListeners.delete(f) } },
}

interface Read {
  analysis: MaxpatAnalysis; found: MaxpatCandidates
  /** 어디서 읽었나: 'copy' = 데스크톱이 원본 옆에 만든 분석 사본(디스크 바이트 지문 있음) · 'picked' = 이 창에서 고른 파일의 글(읽기만 — 디스크 지문 없음) */
  via: 'copy' | 'picked'; where: string; diskSha: string | null; neighbors: string[]
  /** 읽은 글(ISOLATE-01 원리 하나만 잘라 낸 새 파일을 지을 때 씀 — 원본 파일은 건드리지 않음) */
  text: string
}

/**
 * 사람이 준 .maxpat 파일에서 생성 관계를 읽어(읽기만) 원리 후보로 보이고, [작품에 넣기] = 기존 식 노드/식 소리 한 거래(실행 취소 한 칸).
 * 넣은 원리 기록은 TD·Blender 원리와 같은 길(onPrinciple → 라이브러리 · "도구 → 방금 한 것 → 도구로 저장")로 다른 작품에 다시 쓴다.
 *  · 실행본(데스크톱 다리 있음): 운영체제 열기 창에서 원본을 고르면 원본 옆에 사본을 만들고 **그 사본을** 읽는다(원본은 읽기만 · 앱이 Max에서 열지 않음 — PK16-Q1·Q2).
 *  · 브라우저 모형(다리 없음): 이 창에서 파일을 고르면 그 글을 읽기만 한다(사본·디스크 지문 없음 — 그렇다고 표시).
 * 정직: "같음"은 우리 Max 뜻 모형과 견준 것(재구성) — 실제 Max에서 잰 값이 아니다. Max가 켜져 있을 필요도 없고 Max에 아무것도 보내지 않는다.
 * 이번 범위 밖(화면이 말함): 조각을 라이브러리에 담기 · 새 Max 패치로 내보내기 · 열린 패치와 저장본 비교 · 원본 고치기(꺼 둠).
 */
export function MaxpatFileTaker({ store, onPrinciple }: { store: DocumentStore; onPrinciple?: (rec: KnowledgeRecord) => void }) {
  const c = window.creativeConnections
  const desktop = !!c?.sourceIntakePick && !!c?.sourceIntakeReadMaxpat
  const [read, setRead] = useState<Read | null>(null), [note, setNote] = useState(''), [busy, setBusy] = useState(false)
  const [mode, setMode] = useState<Record<string, ChainMode>>({}), [genState, setGenState] = useState<Record<string, 'captured' | 'fresh'>>({})
  const input = useRef<HTMLInputElement>(null)

  const show = (text: string, name: string, bundle: Record<string, string>, via: Read['via'], where: string, diskSha: string | null): MaxpatAnalysis | null => {
    const r = intakeMaxpat(text, name, bundle)
    if (!r.ok) { setRead(null); setNote(`못 읽었어요: ${r.error}`); return null }
    setRead({ analysis: r.analysis, found: maxpatCandidates(r.analysis), via, where, diskSha, neighbors: Object.keys(bundle), text }); setNote('')
    return r.analysis
  }
  /** 실행본: 원본 고르기 → 원본 옆 사본 → 그 사본 읽기 → 없다는 이웃 파일(추상화·poly~ 목소리·gen)을 이름으로 한 번 더 */
  const pick = async () => {
    setBusy(true); setNote('')
    try {
      const p = await c!.sourceIntakePick!({ app: 'max' })
      if (p.status !== 'ok' || !p.record?.id) { setNote(`${PICK_TEXT[p.status] ?? p.status}${p.detail ? ` · ${p.detail}` : ''}`); return }
      const id = p.record.id, where = `사본 ${p.record.copyPath} · 원본 ${p.record.originalPath} 그대로`
      const first = await c!.sourceIntakeReadMaxpat!({ id })
      if (first.status !== 'read' || typeof first.text !== 'string') { setNote(`못 읽었어요: ${PICK_TEXT[first.status] ?? first.status}${first.detail ? ` · ${first.detail}` : ''}`); return }
      const a = show(first.text, first.name ?? 'patch.maxpat', {}, 'copy', where, first.sha256Bytes ?? null)
      const want = a ? [...new Set(a.deps.filter((d) => d.status === 'missing').map((d) => d.name))] : []
      if (!want.length) return
      const again = await c!.sourceIntakeReadMaxpat!({ id, want })
      if (again.status === 'read' && typeof again.text === 'string' && again.bundle && Object.keys(again.bundle).length) show(again.text, again.name ?? 'patch.maxpat', again.bundle, 'copy', where, again.sha256Bytes ?? null)
    } catch (e) { setNote(`못 읽었어요: ${e instanceof Error ? e.message : String(e)}`) } finally { setBusy(false) }
  }
  /** 브라우저 모형: 고른 파일들의 글을 읽기만(첫 .maxpat이 본체 · 나머지는 이웃 파일) */
  const pickHere = async (files: FileList | null) => {
    const list = [...(files ?? [])]; if (!list.length) return
    setBusy(true); setNote('')
    try {
      const main = list.find((f) => /\.(maxpat|maxhelp)$/i.test(f.name)) ?? list[0]!
      if (main.size > MAXPAT_MAX_CHARS) { setRead(null); setNote(`못 읽었어요: ${main.name}이 너무 커요(${Math.round(MAXPAT_MAX_CHARS / 1e6)} MB까지)`); return }
      const bundle: Record<string, string> = {}
      for (const f of list) if (f !== main && f.size <= 1_000_000) bundle[f.name] = await f.text()
      show(await main.text(), main.name, bundle, 'picked', `${main.name}(이 창에서 고름 — 읽기만)`, null)
    } catch (e) { setNote(`못 읽었어요: ${e instanceof Error ? e.message : String(e)}`) } finally { setBusy(false); if (input.current) input.current.value = '' }
  }
  const put = (x: MaxpatCandidate) => {
    if (!read) return
    const now = Date.now(), nodeId = `node-maxpat-${now.toString(36)}`
    let rec: KnowledgeRecord, res: ReturnType<DocumentStore['dispatch']>
    if (x.kind === 'maxpat-chain') {
      rec = chainRecord(read.analysis, x, mode[x.id] ?? 'exact', now, read.diskSha)
      const tx = applyPrinciple(rec, { nodeId })
      if ('error' in tx) { setNote(`못 넣었어요: ${tx.error}`); return }
      res = store.dispatch(tx)
    } else {
      const g = genRecord(read.analysis, x, genState[x.id] ?? 'captured', now, read.diskSha); rec = g.rec
      const ops = genOps(store.getCommittedState().document, x, g.gen, nodeId, rec.principleId)
      if ('error' in ops) { setNote(`못 넣었어요: ${ops.error}`); return }
      res = store.dispatch({ id: `principle-${nodeId}`, label: `원리 들여오기: ${rec.claim}`.slice(0, 120), origin: 'user', ops })
    }
    if (res.ok) onPrinciple?.(rec)
    setNote(res.ok ? `작품에 넣었어요(원본 파일은 그대로 · 실행 취소 한 번이면 빠짐 · 출처 지문 ${short(rec.sourceArtifactHash ?? '')}${read.diskSha ? '' : '(읽은 글의 지문)'}): ${shortExpr(rec.mathOrAlgorithm?.source ?? '')} — ${x.kind === 'gen' ? '결과 소리에 이어졌어요' : '식 노드로 들어갔어요(구조에서 원하는 입력에 이으세요)'} · 도구로 남기려면 "도구 → 방금 한 것 → 도구로 저장"` : `못 넣었어요: ${res.error.message}`)
  }
  const a = read?.analysis, facts = a ? factsByGrade(a) : null
  const missing = a ? a.deps.filter((d) => d.status === 'missing') : []
  const scripts = a ? a.code.filter((k) => k.lang === 'script-file').length : 0
  return <section className="live-clip" aria-label="Max 파일의 원리" data-testid="maxpat-file-taker">
    <strong>Max 파일의 원리</strong>
    {desktop
      ? <button disabled={busy} onClick={() => { void pick() }} title="운영체제 열기 창에서 원본 .maxpat을 고르면 같은 폴더에 새 이름의 사본을 만들고 그 사본을 읽어요. 원본은 읽기만 — 덮지도 바꾸지도 않고, Max에서 열지도 않아요.">{busy ? '읽는 중…' : read ? '다른 Max 파일 읽기' : 'Max 파일 고르기 → 옆에 분석 사본 만들고 읽기'}</button>
      : <label className="file-control" title="고른 파일의 글을 읽기만 해요(파일은 그대로). 추상화·poly~ 목소리 같은 이웃 파일을 함께 고르면 같이 읽어요.">{busy ? '읽는 중…' : read ? '다른 Max 파일 읽기' : 'Max 파일(.maxpat) 읽기(읽기만)'}<input ref={input} type="file" accept=".maxpat,.maxhelp,.gendsp,.js,.json,.txt" multiple aria-label="Max 파일 읽기" hidden onChange={(e) => { void pickHere(e.target.files) }} /></label>}
    <small className="muted">파일에서 읽어요 — Max가 켜져 있을 필요 없고 Max에 아무것도 보내지 않아요 · {desktop ? '원본 옆에 사본을 만들어 그 사본을 읽어요' : '이 실행본에는 분석 사본 만들기가 없어 고른 파일의 글을 읽기만 해요(디스크 지문 없음)'}</small>
    {note && <p role="status" data-testid="maxpat-note">{note}</p>}
    {read && a && facts && <>
      <PrincipleMapPanel map={mapOfMaxpat(a)} />
      <MaxIsolatePicker analysis={a} text={read.text} />
      <MaxFeedbackMoves analysis={a} store={store} />
      <p className="muted" data-testid="maxpat-where">읽은 곳: {read.where} · {a.source.appversion ? `Max ${a.source.appversion.major}.${a.source.appversion.minor}.${a.source.appversion.revision}로 저장` : 'Max 판 모름'} · 상자 {read.found.total}개 · {read.diskSha ? `원본 지문 ${short(read.diskSha)}(디스크)` : `읽은 글의 지문 ${short(a.source.sha256)}`}{read.neighbors.length ? ` · 같이 읽은 이웃 파일 ${read.neighbors.join(', ')}` : ''}</p>
      {read.found.scanned < read.found.total && <p role="status">상자가 많아 앞 {read.found.scanned}개만 살폈어요({read.found.total}개 중).</p>}
      {a.source.issues.length > 0 && <p role="status" data-testid="maxpat-issues">읽으면서 이상했던 곳 {a.source.issues.length}곳: {a.source.issues.slice(0, 3).join(' / ')}</p>}
      {missing.length > 0 && <p className="muted" data-testid="maxpat-missing">같이 받지 않은 파일 {missing.length}개(그 안은 모름): {missing.slice(0, 6).map((d) => d.name).join(', ')}</p>}
      {scripts > 0 && <p className="muted">이 패치에는 스크립트 파일 {scripts}개가 걸려 있어요 — 여기서는 실행하지 않아요(이름만 봄).</p>}
      {read.found.cands.length === 0 && <p role="status">옮길 수 있는 원리를 찾지 못했어요 — 아래 "옮기지 않은 곳"에 이유가 있어요.</p>}
      <ul className="principle-list" data-testid="maxpat-candidates">{read.found.cands.map((x) => x.kind === 'maxpat-chain'
        ? <li key={x.id} data-kind="maxpat-chain" data-target={x.target} data-same={x.cmp.same} data-mode={mode[x.id] ?? 'exact'}>
          <span>{x.rule.input.label}({x.rule.input.int ? '정수' : '실수'}) → {x.rule.steps.map((s) => s.text).join(' → ')}</span>
          <small className="muted"> · 사슬은 {GRADE_TEXT.SOURCE_VERIFIED} · 옮긴 식은 {GRADE_TEXT.RECONSTRUCTED} · {x.cmp.says}</small>
          <code title={x.rule.source.length > 140 ? x.rule.source : undefined}>{shortExpr((mode[x.id] ?? 'exact') === 'float' && x.float ? x.float.rule.source : x.rule.source)}</code>
          {x.float && <label title="Max의 정수 계산을 그대로 옮기지 않고 실수로 부드럽게 — 원본과 달라지는 변형(차이는 숨기지 않음)"><input type="checkbox" checked={(mode[x.id] ?? 'exact') === 'float'} onChange={(e) => setMode({ ...mode, [x.id]: e.target.checked ? 'float' : 'exact' })} /> 실수로 계산하는 변형으로 넣기({x.float.cmp.same}/{x.float.cmp.n} 같음{x.float.cmp.counterexamples[0] ? ` · 예: 입력 ${num(x.float.cmp.counterexamples[0].input)}에서 Max 뜻 ${num(x.float.cmp.counterexamples[0].max)} · 변형 ${num(x.float.cmp.counterexamples[0].ours)}` : ''})</label>}
          {x.rule.notes.length > 0 && <small className="muted"> 주의: {x.rule.notes.join(' / ')}</small>}
          {x.contributions.length > 0 && <details><summary>상자 하나씩 빼 보면(우리 Max 뜻 모형 위 — 원인 하나를 정하지 않음)</summary><ul>{x.contributions.map((k) => <li key={k.path}>{k.text} 빼면 출력이 평균 {num(k.meanAbsChange)} · 최대 {num(k.maxAbsChange)} 바뀜</li>)}</ul></details>}
          <button onClick={() => put(x)} aria-label={`${x.rule.steps.map((s) => s.text).join(' → ')} — 작품에 넣기`}>작품에 넣기</button>
        </li>
        : <li key={x.id} data-kind="gen" data-target={x.target}>
          <span>{x.text} — 샘플마다 도는 목소리{x.captured.histories.length ? `(기억 ${x.captured.histories.join('·')})` : ''}</span>
          <small className="muted"> · codebox 글은 {GRADE_TEXT.SOURCE_VERIFIED} · 옮긴 식 소리는 {GRADE_TEXT[x.captured.grade]} · 실제 Max 소리와의 비교는 아직</small>
          <code title={x.captured.source}>{shortExpr((genState[x.id] ?? 'captured') === 'fresh' && x.fresh ? x.fresh.source : x.captured.source)}</code>
          {x.fresh && <label title="gen~ 상자에 저장된 @Param 값 대신 코드에 적힌 기본값으로"><input type="checkbox" checked={(genState[x.id] ?? 'captured') === 'fresh'} onChange={(e) => setGenState({ ...genState, [x.id]: e.target.checked ? 'fresh' : 'captured' })} /> 저장된 값 대신 코드 기본값으로</label>}
          {x.captured.notes.length > 0 && <small className="muted"> 주의: {x.captured.notes.join(' / ')}</small>}
          <button onClick={() => put(x)} aria-label={`${x.text} — 식 소리로 작품에 넣기`}>식 소리로 작품에 넣기</button>
        </li>)}</ul>
      {read.found.more > 0 && <p className="muted">후보가 {read.found.more}개 더 있어요(긴 사슬부터 {read.found.cands.length}개만 보임).</p>}
      <details data-testid="maxpat-refused"><summary>옮기지 않은 곳과 이유({read.found.refused.length})</summary><ul>{read.found.refused.slice(0, 40).map((r) => <li key={r.at}><code>{r.at}</code> {r.why}</li>)}</ul></details>
      <details data-testid="maxpat-facts"><summary>이 파일에서 안 것 — 파일에 적힘 {facts.SOURCE_VERIFIED.length} · 우리가 짜 맞춤 {facts.RECONSTRUCTED.length} · 가설 {facts.HYPOTHESIS.length} · 모름 {facts.UNAVAILABLE.length}</summary>
        <ul>{(['SOURCE_VERIFIED', 'RECONSTRUCTED', 'HYPOTHESIS', 'UNAVAILABLE'] as const).flatMap((g) => facts[g].slice(0, 12).map((f, i) => <li key={`${g}-${i}`}><small className="muted">{GRADE_TEXT[g]}</small> <code>{f.at}</code> {f.says}</li>))}</ul></details>
      <small className="muted">아직 여기서 못 하는 것: 조각을 라이브러리에 담기 · 새 Max 패치로 내보내기 · 열린 패치와 저장본 비교 · 원본 고치기(꺼 둠).</small>
    </>}
  </section>
}
