/**
 * CMO-CAND(사용자 2026-11-26 06:0x "코드로" — 앱 안 Pd 쓰기·recipe·music을 Code Mode 후보로, 기존 app.work.apply 후보 구조를 넓힘 · 권한·검사 그대로):
 * Code Mode 후보에 작품 단계 말 말고도 **시작 조각(recipe) · 시퀀서 연산(music) · 앱 안 Pd 트랙 패치 글**을 함께 두고, 미리 보기·채택을
 * 같은 작품 명령 한 칸으로 만든다. 새 엔진·새 Undo 없음 — 직접 길과 같은 함수만 부른다:
 *  - recipe → recipeSteps(ai-recipes.ts — 직접 길 app_recipe와 같은 단계) → planFromAI(같은 검사)
 *  - music  → applyMusicOps(ai-music-ops.ts — 직접 길 app_music·사람 편집과 같은 편집 함수) → music.set
 *  - Pd     → 데스크톱이 patch-control 거래(pd-app-tx.cjs appPdTx — 직접 길 pd_apply와 같은 사전 검사·전후 비교)로 **후보 글**을 만들어 오고,
 *             여기서는 pdProblems(직접 길 'set'과 같은 검사) + 그 트랙 지금 글 = 시작 글(CAS — 사람이 그새 고쳤으면 덮지 않음) → 같은 music.set에.
 * Pd 트랙 패치는 작품 문서(music) 안이라 셋 다 작품 명령 하나(실행 취소 한 칸)에 들어간다.
 */
import type { Project } from '../model/types.ts'
import type { Op } from '../model/commands.ts'
import type { MusicSection } from '../model/music.ts'
import { addTrack } from '../model/music-edit.ts'
import { newPd, pdProblems } from '../model/music-pd.ts'
import { aiPdApply, aiPdText } from './pd-ai-source.ts'
import type { PdStore } from '../model/pd-defs.ts'
import { worldLoop } from '../model/world-loop.ts'
import { applyMusicOps } from '../loop/ai-music-ops.ts'
import { ARR_MAX_TICK, arrangementEnd, barBeat, setLoopRegion } from '../model/music-arrange.ts'
import type { ArrLoop } from '../model/music.ts'
const sameLoopRegion = (a: ArrLoop | undefined, b: ArrLoop | undefined) => !!a && !!b && a.from === b.from && a.to === b.to
import { recipeSteps, type RecipeParams } from '../loop/ai-recipes.ts'
import { newMusicId } from './music-id.ts'

type NewId = (prefix: string) => string

/**
 * 시퀀서 연산 → 작품 명령(music.set · 되풀이 구간이 타임라인에 살면 음악 쪽으로 옮김 — STIME-01 · world-loop.ts). 틀리면 throw(아무것도 안 바뀜).
 * 직접 길(ai-live-work answerWork 'music')과 Code Mode 후보가 같은 함수.
 */
export function musicTxOps(d: Project, ops: readonly unknown[], base: MusicSection | undefined = d.music, newId: NewId = newMusicId): { ops: Op[]; music: MusicSection; summary: string; alias: Record<string, string> } {
  const loopOp = ops.some((o) => (o as { op?: unknown } | null)?.op === 'loop'), lift = loopOp && !!d.timeline?.loop && !!base
  const made = applyMusicOps(lift ? { ...base!, loop: worldLoop(d)! } : base, ops, newId)
  // SONG-LOOP-01: 편곡(클립)이 이번에 처음 생기고 되풀이 구간이 어디에도 없으면 곡 끝에서 처음으로 되풀이 —
  // 그러지 않으면 재생이 곡 끝을 지나가며 클립 트랙만 멎고(편곡 안 한 트랙은 계속) "베이스가 안 나와요"가 됨(P77 PC). 같은 한 칸 · 사람이 구간을 고치면 그대로.
  let music = made.music, summary = made.summary
  // 검토 반영: AI가 같은 부름에서 구간을 다뤘으면(op 'loop' — 끔 포함) 손대지 않음 · 앞 부름이 만든 '곡 전체' 구간(0–옛 끝)이면 새 끝으로 늘림(뒤 클립이 잘려 들리지 않게) · 한도 밖이면 안 넣음
  const was = base ?? d.music, end = arrangementEnd(music), oldEnd = was ? arrangementEnd(was) : null
  const autoBefore = !!was?.loop && was.loop.from === 0 && oldEnd !== null && was.loop.to === oldEnd && sameLoopRegion(music.loop, was.loop)
  const fresh = !was?.tracks.some((t) => t.arr !== undefined) && !music.loop
  if (!loopOp && !d.timeline?.loop && end !== null && end > 0 && end <= ARR_MAX_TICK && (fresh || (autoBefore && end !== oldEnd))) { music = setLoopRegion(music, { from: 0, to: end }); summary += ` · 곡 1.1–${barBeat(end)} 되풀이` }
  const out: Op[] = [{ type: 'music.set', args: { music } }, ...(lift ? [{ type: 'timeline.set', args: { timeline: { ...d.timeline!, loop: null } } } as Op] : [])]
  return { ops: out, music, summary, alias: made.alias }
}

/** Pd 트랙 하나 더하기(앱 안 Pd 다리 ensureTrack과 같은 꼴: 'Pd · AI' 이름 · bass 틀 위 pd 패치) — 순수 함수 */
export function addPdTrack(m: MusicSection | undefined, patch: string, newId: NewId = newMusicId): { music: MusicSection; trackId: string } {
  const made = addTrack(m, 'bass', newId, 'Pd · AI'), id = made.trackId
  return { music: { ...made.music, tracks: made.music.tracks.map((t) => (t.id === id ? { ...t, pd: newPd(patch) } : t)) }, trackId: id }
}

export interface CmPd { patch: string; expect: string; track: string | null }

/** Pd 후보 글을 음악 절에 — 검사(pdProblems) · CAS(그 트랙 지금 글 = expect) · 트랙이 없었으면 새 트랙(같은 한 칸). 틀리면 이유 글 */
export function withPdCandidate(m: MusicSection, pd: CmPd): { music: MusicSection; track: string } | { error: string } {
  if (typeof pd.patch !== 'string' || typeof pd.expect !== 'string') return { error: 'pd: patch·expect(글)' }
  const src = pd.track ? m.tracks.find((x) => x.id === pd.track && x.pd)?.pd as PdStore | undefined : undefined
  if (src?.source !== undefined) { // D1 검토 E6: 정본 트랙 — 후보 글 = 맨 위 평평한 글(또는 .pd 전체) → 정본 편집 연산(같은 한 칸)
    if (aiPdText(src) !== pd.expect) return { error: 'stale: 사람이 그새 Pd 패치를 고쳤어요 — 덮지 않음(다시 읽고 다시)' }
    const a = aiPdApply(src, pd.expect, pd.patch)
    if (!a.ok) return { error: `Pd 후보: ${a.why}` }
    return { music: { ...m, tracks: m.tracks.map((x) => (x.id === pd.track ? { ...x, pd: a.store as NonNullable<typeof x.pd> } : x)) }, track: pd.track! }
  }
  const probs = pdProblems({ patch: pd.patch }, 'pd')
  if (probs.length) return { error: `Pd 후보: ${probs.slice(0, 3).join(' · ')}` }
  if (pd.track) {
    const t = m.tracks.find((x) => x.id === pd.track && x.pd)
    if (!t) return { error: 'stale: Pd 트랙이 없어졌어요 — 덮지 않음' }
    if (t.pd!.patch !== pd.expect) return { error: 'stale: 사람이 그새 Pd 패치를 고쳤어요 — 덮지 않음(다시 읽고 다시)' }
    return { music: { ...m, tracks: m.tracks.map((x) => (x.id === t.id ? { ...x, pd: { ...x.pd, patch: pd.patch } } : x)) }, track: t.id }
  }
  if (m.tracks.some((x) => x.pd)) return { error: 'stale: 그새 Pd 트랙이 생겼어요 — 덮지 않음(다시 읽고 다시)' }
  if (pd.expect !== '') return { error: 'pd: 트랙이 없을 때 expect는 빈 글' }
  const r = addPdTrack(m, pd.patch)
  return { music: r.music, track: r.trackId }
}

const AS = /^[A-Za-z0-9_-]{1,20}$/
/**
 * 후보 단계 중 { recipe: { name, params?, as? } }를 같은 단계 말로 펼침. as가 있으면 그 조각의 별명 앞에 붙임(`${as}-law` — 두 번 넣어도 안 겹치게).
 * 돌려줌: 펼친 단계 + 조각마다 만든 별명(AI·사람이 다음 단계에서 "$별명"으로 부름) | 이유 글
 */
export function expandRecipes(steps: readonly unknown[]): { steps: unknown[]; aliases: string[] } | { error: string } {
  const out: unknown[] = [], aliases: string[] = []
  for (const [k, s] of steps.entries()) {
    const r = s && typeof s === 'object' ? (s as { recipe?: unknown }).recipe : undefined
    if (r === undefined) { out.push(s); continue }
    if (!r || typeof r !== 'object') return { error: `${k + 1}번째: recipe는 { name, params?, as? }` }
    const { name, params, as } = r as { name?: unknown; params?: unknown; as?: unknown }
    if (as !== undefined && (typeof as !== 'string' || !AS.test(as))) return { error: `${k + 1}번째: recipe.as는 영문·숫자 1~20자` }
    const p: RecipeParams = {}
    if (params && typeof params === 'object') for (const key of ['law', 'voice', 'picture'] as const) { const v = (params as Record<string, unknown>)[key]; if (typeof v === 'string' && v.trim()) p[key] = v.slice(0, 2000) }
    const st = recipeSteps(String(name ?? ''), p)
    if (!st) return { error: `${k + 1}번째: 모르는 시작 조각 ${JSON.stringify(name)}` }
    const pre = typeof as === 'string' ? `${as}-` : ''
    const ren = (v: unknown): unknown => (typeof v === 'string' && v.startsWith('$') ? `$${pre}${v.slice(1)}` : v)
    for (const x of st) {
      const o = x as Record<string, unknown>
      if (typeof o.as === 'string') { aliases.push(`$${pre}${o.as}`); out.push({ ...o, as: `${pre}${o.as}` }) }
      else if (o.connect && typeof o.connect === 'object') { const c = o.connect as { from: unknown; to: unknown }; out.push({ ...o, connect: { ...c, from: ren(c.from), to: ren(c.to) } }) }
      else out.push(o)
    }
  }
  return { steps: out, aliases }
}
