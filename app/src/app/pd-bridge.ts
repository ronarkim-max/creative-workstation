/**
 * PD-LITE-01 화면 쪽 Pd 다리: 데스크톱의 FUDI 다리(127.0.0.1:3000 — 설치한 Pd MCP가 말을 거는 곳, AI 부름 동안만)가 받은 문장을
 * 작품의 Pd 트랙 패치에 넣는다(작품 명령 'music.set' = 실행 취소 한 칸). 소리 처리기는 문서가 바뀌면 같은 패치를 받아 이어 짓는다(pd-kernel build:
 * 앞 패치에 이어 붙인 글이면 그 나머지만 보내 소리가 끊기지 않음). AI MCP가 묻는 mark·graph·revert와 거래용 patch·probe·set에도 답한다.
 *
 * 문장 처리:
 *  - obj·msg·floatatom·…·connect·disconnect·clear → 패치 글에 그대로 이어 붙임(같은 글을 다시 돌리면 같은 캔버스 — Pd 만들기는 결정적).
 *    clear가 오거나 글이 PD_PATCH_COMPACT자를 넘으면 앱 안 Pd에 실제로 돌려 본 구조(pde_graph)로 정본 글을 다시 씀(graphToFudi).
 *  - __send <이름> <원자…> → 소리 처리기의 그 트랙 Pd [r 이름]에 바로(작품 글에는 안 남김 — 실시간 값). 수 하나는 예전 길(pdSend),
 *    그 밖 — 원자 없음 = bang · symbol·list(수와 글 섞임)·anything — 은 RUE P1-msg 길(pdSendAtoms, 뜻은 Pd `; 이름 원자…`와 같음).
 *    예전 PD-SEND-NUM(수만)을 풂(11-26 RUE-13). 버리는 것: `$`로 시작하는 낱말(펼칠 인자 없음)·원자 32개 넘음·ASCII 밖.
 *  - __dsp → 앱 안 Pd 트랙은 늘 DSP가 켜져 있어 버림(트랙 끔은 음소거로).
 * 어느 트랙: AI 부름 시작(mark) 때 정한 트랙, 아니면 Pd가 있는 첫 트랙, 없으면 첫 문장이 올 때 새 'Pd · AI' 트랙을 만든다(실행 취소 한 칸).
 * 표시(mark)만으로는 작품을 바꾸지 않는다(11-19 PC: 빈 트랙이 남던 것).
 */
import { transaction } from './editing.ts'
import { addPdTrack } from './cm-candidates.ts'
import type { MusicSection, MusicTrack } from '../model/music.ts'
import { musicOrEmpty } from '../model/timeline.ts'
import { graphToFudi, newPd, pdProblems, PD_PATCH_MAX, type PdGraph } from '../model/music-pd.ts'
import { pdEngine } from '../worklets/pd-kernel.ts'
import { loadPd } from './pd-wasm-load.ts'
import { musicTransport } from './music-shared.ts'
import { musicStoreNow } from './music-store.ts'
import { pdSendAtoms } from './pd-msg-send.ts'
import { aiPdApply, aiPdProbeText, aiPdText } from './pd-ai-source.ts'
import type { PdStore } from '../model/pd-defs.ts'
import { PD_MSG_ARGS, okWord, type PdAtom } from '../worklets/pd-msg.ts'

export const PD_PATCH_COMPACT = 48000
const NUM = /^-?\d+(\.\d+)?(e-?\d+)?$/
/** Pd가 수로 읽는 꼴(binbuf_text: +1 · .5 · 1e+3 — 그 밖은 글) */
const PD_NUM = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i

/** 패치 글을 앱 안 Pd(메인 스레드의 새 인스턴스)에 돌려 구조를 읽음 — 소리 처리기와 같은 wasm */
export async function probeGraph(patch: string): Promise<PdGraph | null> {
  const mod = await loadPd()
  if (!mod) return null
  const e = pdEngine(mod, 48000)
  if (!e.ok) return null
  e.fudi(patch)
  const g = e.graph()
  return g ? (JSON.parse(g) as PdGraph) : null
}

export type PdLiveSend = { name: string; v: number } | { name: string; atoms: PdAtom[] }
/** `__send` 뒤 낱말 → 원자(수 · 글 — FUDI 탈출 `\,` `\;` `\$` 는 그 글자로). 못 받으면 null */
function liveAtoms(w: string[]): PdAtom[] | null {
  if (w.length > PD_MSG_ARGS) return null
  const out: PdAtom[] = []
  for (const x of w) {
    if (PD_NUM.test(x)) { const v = Number(x); if (!Number.isFinite(v)) return null; out.push(v); continue } // +1e999 같은 무한은 버림(검토 1차 6)
    if (x.startsWith('$')) return null // [r]에 보내는 메시지에는 펼칠 인자가 없음(Pd도 0 또는 오류)
    const s = x.replace(/\\(.)/g, '$1')
    if (!okWord(s)) return null
    out.push(s)
  }
  return out
}
/** 받은 문장들 → 새 패치 글(+ 실시간으로 보낼 값). 정본 다시 쓰기가 필요하면 probe로. */
export async function nextPatch(patch: string, statements: string[]): Promise<{ patch: string; sends: PdLiveSend[]; dropped: number }> {
  const sends: PdLiveSend[] = []; let dropped = 0; const keep: string[] = []
  for (const s of statements) {
    const w = s.split(/\s+/)
    if (w[0] === '__send') {
      if (w.length === 3 && NUM.test(w[2]!) && okWord(w[1]) && Number.isFinite(Number(w[2]))) { sends.push({ name: w[1]!, v: Number(w[2]) }); continue } // 예전 수 길(이름 검사 · 유한 수 — 검토 1차 6)
      const a = w.length >= 2 && okWord(w[1]) ? liveAtoms(w.slice(2).filter((x) => x !== '')) : null
      if (a) sends.push({ name: w[1]!, atoms: a }); else dropped++
      continue
    }
    if (w[0] === '__dsp') continue
    keep.push(`${s};`)
  }
  let next = keep.length ? `${patch}${patch && !patch.endsWith('\n') ? '\n' : ''}${keep.join('\n')}\n` : patch
  if (keep.some((k) => /^clear\b/.test(k)) || next.length > PD_PATCH_COMPACT) { const g = await probeGraph(next); if (g) next = graphToFudi(g) }
  return { patch: next, sends, dropped }
}

let target: string | null = null
/** AI 부름 표시: 그때의 Pd 트랙(없으면 null)과 패치 · created = 표시 뒤 문장이 와서 새로 만든 트랙(되돌리면 트랙째 뺌) */
const marks = new Map<number, { track: string | null; patch: string | null; pd?: PdStore; created?: string }>() // pd = 그때 저장 꼴 전체(D1 정본 트랙도 그대로 되돌림)
let markSeq = 0

function pdTrack(m: MusicSection): MusicTrack | null {
  return (target ? m.tracks.find((t) => t.id === target && t.pd) : null) ?? m.tracks.find((t) => t.pd) ?? null
}
function setTrackPatch(m: MusicSection, id: string, patch: string | null): MusicSection {
  return { ...m, tracks: m.tracks.map((t) => { if (t.id !== id) return t; if (patch === null) { const { pd: _p, ...rest } = t; return rest } return { ...t, pd: t.pd ? { ...t.pd, patch } : newPd(patch) } }) /* RUE P1-io: 입력·출력 설정(ins·outs)은 그대로 */ }
}
/** D1: 트랙 저장 꼴 통째로(정본 트랙 — 입력·출력 설정도 그 안에) */
function setTrackPd(m: MusicSection, id: string, pd: PdStore): MusicSection {
  return { ...m, tracks: m.tracks.map((t) => (t.id === id ? { ...t, pd: pd as NonNullable<MusicTrack['pd']> } : t)) }
}
function commit(next: MusicSection, label: string): string | null {
  const store = musicStoreNow()
  if (!store) return '작품이 열려 있지 않아요'
  if (store.getSnapshot().gesture) return '다른 편집(끌기) 중이에요'
  const r = store.dispatch(transaction([{ type: 'music.set', args: { music: next } }], label))
  return r.ok ? null : r.error.message
}
/** Pd 트랙을 정함(없으면 새로 만듦 — 한 칸). 돌려줌: { music, track } */
function ensureTrack(): { music: MusicSection; track: MusicTrack } | { error: string } {
  const store = musicStoreNow()
  if (!store) return { error: '작품이 열려 있지 않아요' }
  const m = musicOrEmpty(store.getSnapshot().document)
  const have = pdTrack(m)
  if (have) { target = have.id; return { music: m, track: have } }
  const { music: next, trackId: id } = addPdTrack(m, '') // CMO-CAND: Code Mode 후보 채택과 같은 함수
  const err = commit(next, 'Pd 트랙 만들기(AI)')
  if (err) return { error: err }
  target = id
  for (const mk of marks.values()) if (mk.track === null && !mk.created) mk.created = id
  return { music: next, track: next.tracks.find((t) => t.id === id)! }
}

/** FUDI 문장 묶음을 받아 Pd 트랙에(밖에서 부름 — 시험도). 돌려줌: 이유(괜찮으면 null) */
export async function applyFudi(statements: string[], source: string): Promise<string | null> {
  const got = ensureTrack()
  if ('error' in got) return got.error
  const pd0 = got.track.pd as PdStore | undefined, view = pd0 ? aiPdText(pd0) : ''
  const { patch, sends, dropped } = await nextPatch(view, statements)
  let unsent = 0
  for (const s of sends) if (!('v' in s ? musicTransport.pdSend(got.track.id, s.name, s.v, 'hand') : pdSendAtoms(got.track.id, s.name, s.atoms, { from: 'hand' }))) unsent++
  const why = [dropped ? `받을 수 없는 __send ${dropped}개는 버렸어요(이름 · $ 인자 · 무한 수 · 원자 ${PD_MSG_ARGS}개 넘음 · ASCII 밖)` : '', unsent ? `__send ${unsent}개는 소리 처리기가 없어 못 보냈어요(재생·소리 켠 뒤 다시)` : ''].filter(Boolean).join(' · ')
  if (patch === view) return why || null
  if (patch.length > PD_PATCH_MAX) return `Pd 패치가 ${PD_PATCH_MAX}자를 넘어요`
  const probs = pdProblems({ patch }, 'pd')
  if (probs.length) return probs.join(' · ')
  const store = musicStoreNow()!
  const m = musicOrEmpty(store.getSnapshot().document)
  if (pd0?.source !== undefined) { const a = aiPdApply(pd0, view, patch); if (!a.ok) return a.why; return commit(setTrackPd(m, got.track.id, a.store), `Pd 정본 · ${source === 'pd-mcp' ? 'Pd MCP' : 'AI'} · ${statements.length}문장`) ?? (why || null) }
  return commit(setTrackPatch(m, got.track.id, patch), `Pd · ${source === 'pd-mcp' ? 'Pd MCP' : 'AI'} · ${statements.length}문장`) ?? (why || null) // 패치는 넣었어도 못 보낸 실시간 값은 알림
}

/** AI MCP의 질문에 답 */
export async function answerAsk(q: { op: string; mark?: number; patch?: unknown; expect?: unknown; label?: unknown }): Promise<Record<string, unknown>> {
  if (q.op === 'mark') {
    // 11-19 PC: 표시만 하는데 빈 'Pd · AI' 트랙을 만들어(따로 한 칸) 문장이 안 와도 트랙이 남았고, 카드의 실행 취소 뒤에도 남았음
    // → 표시는 작품을 바꾸지 않음. 트랙은 실제 문장이 올 때(applyFudi) 처음 만든다.
    const store = musicStoreNow()
    if (!store) return { ok: false, error: '작품이 열려 있지 않아요' }
    const before = pdTrack(musicOrEmpty(store.getSnapshot().document))
    if (before) target = before.id
    const id = ++markSeq
    marks.set(id, { track: before ? before.id : null, patch: before ? before.pd!.patch : null, ...(before ? { pd: structuredClone(before.pd!) as PdStore } : {}) })
    const g = before ? await probeGraph(before.pd!.patch) : null
    return { ok: true, mark: id, track: before ? before.id : null, objects: g ? g.objects.length : 0 }
  }
  if (q.op === 'graph') {
    const store = musicStoreNow()
    const t = store ? pdTrack(musicOrEmpty(store.getSnapshot().document)) : null
    if (!t) return { ok: false, error: 'Pd 트랙이 없어요' }
    const g = await probeGraph(t.pd!.patch)
    return g ? { ok: true, graph: JSON.stringify({ track: t.id, name: t.name, ...g }) } : { ok: false, error: '앱 안 Pd를 못 켰어요' }
  }
  // PD-INTEG: 공통 조작 계층 거래(desktop/pd-app-tx.cjs) — 지금 글 읽기 · 글을 앱 안 Pd에 돌려 본 구조 · 끝난 글을 한 번에(실행 취소 한 칸, CAS)
  if (q.op === 'patch') {
    const store = musicStoreNow()
    if (!store) return { ok: false, error: '작품이 열려 있지 않아요' }
    const t = pdTrack(musicOrEmpty(store.getSnapshot().document))
    return { ok: true, track: t ? t.id : null, patch: t ? aiPdText(t.pd! as PdStore) : '', ...(t?.pd?.source !== undefined ? { view: 'pd-root' } : {}) } // D1: 정본 트랙은 맨 위 캔버스를 평평한 글로
  }
  if (q.op === 'probe') {
    if (typeof q.patch !== 'string' || q.patch.length > PD_PATCH_MAX) return { ok: false, error: 'patch(글)' }
    const st = musicStoreNow(), cur = st ? pdTrack(musicOrEmpty(st.getSnapshot().document)) : null
    const g = await probeGraph(aiPdProbeText(cur?.pd as PdStore | undefined, q.patch))
    return g ? { ok: true, graph: JSON.stringify(g) } : { ok: false, error: '앱 안 Pd를 못 켰어요' }
  }
  if (q.op === 'set') {
    if (typeof q.patch !== 'string' || typeof q.expect !== 'string') return { ok: false, error: 'patch·expect(글)' }
    const store = musicStoreNow()
    if (!store) return { ok: false, error: '작품이 열려 있지 않아요' }
    const now = pdTrack(musicOrEmpty(store.getSnapshot().document))
    if ((now ? aiPdText(now.pd! as PdStore) : '') !== q.expect) return { ok: false, error: '사람이 그새 Pd 패치를 고쳤어요(덮지 않음) — 다시 읽고 다시 하세요' }
    const probs = pdProblems({ patch: q.patch }, 'pd')
    if (probs.length) return { ok: false, error: probs.slice(0, 3).join(' · ') }
    const got = ensureTrack()
    if ('error' in got) return { ok: false, error: got.error }
    const m = musicOrEmpty(store.getSnapshot().document)
    const label = typeof q.label === 'string' ? q.label.slice(0, 80) : 'Pd · AI 거래'
    const pdNow = got.track.pd as PdStore | undefined
    if (pdNow?.source !== undefined) { const a = aiPdApply(pdNow, q.expect, q.patch); if (!a.ok) return { ok: false, error: a.why }; const e2 = commit(setTrackPd(m, got.track.id, a.store), label); return e2 ? { ok: false, error: e2 } : { ok: true, track: got.track.id } }
    const err = commit(setTrackPatch(m, got.track.id, q.patch), label)
    return err ? { ok: false, error: err } : { ok: true, track: got.track.id }
  }
  if (q.op === 'revert') {
    const mk = typeof q.mark === 'number' ? marks.get(q.mark) : undefined
    if (!mk) return { ok: false, error: '그 표시가 없어요' }
    const store = musicStoreNow()
    if (!store) return { ok: false, error: '작품이 열려 있지 않아요' }
    const m = musicOrEmpty(store.getSnapshot().document)
    if (mk.track === null) {
      // 표시 때 Pd 트랙이 없었음: 그 뒤 만든 트랙이 있으면 트랙째 뺌(없으면 되돌릴 것 없음)
      if (!mk.created || !m.tracks.some((t) => t.id === mk.created)) return { ok: true }
      const err = commit({ ...m, tracks: m.tracks.filter((t) => t.id !== mk.created) }, 'Pd · AI 부름 전으로(트랙 뺌)')
      return err ? { ok: false, error: err } : { ok: true }
    }
    if (!m.tracks.some((t) => t.id === mk.track)) return { ok: false, error: 'Pd 트랙이 없어졌어요' }
    const err = commit(mk.pd ? setTrackPd(m, mk.track, mk.pd) : setTrackPatch(m, mk.track, mk.patch ?? ''), 'Pd · AI 부름 전으로')
    return err ? { ok: false, error: err } : { ok: true }
  }
  return { ok: false, error: `모르는 질문: ${q.op}` }
}

/** 데스크톱 다리에 붙음(창 하나에 한 번). 떼는 함수를 돌려줌. 데스크톱이 아니면 아무것도 안 함. */
export function attachPdBridge(): () => void {
  const c = typeof window !== 'undefined' ? window.creativeConnections : undefined
  if (!c?.onPdFudi || !c.onPdAsk || !c.pdAnswer) return () => {}
  let chain = Promise.resolve() // 문장은 온 차례대로(앞 것이 문서에 들어간 뒤 다음)
  const offF = c.onPdFudi((b) => { chain = chain.then(() => applyFudi(b.statements, b.source).then((why) => { if (why) console.warn(`Pd: ${why}`) }), () => undefined) })
  const offA = c.onPdAsk((q) => { chain = chain.then(async () => { let a: Record<string, unknown>; try { a = await answerAsk(q) } catch (e) { a = { ok: false, error: e instanceof Error ? e.message : String(e) } } await c.pdAnswer!({ id: q.id, ...(a as { ok: boolean }) }) }) })
  return () => { offF(); offA() }
}
