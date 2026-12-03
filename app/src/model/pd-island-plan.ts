/**
 * RUE P3 · 명세 D2(Adaptive Graph Partitioning) **적용** 단계 — 사용자 2026-12-03 "명세상 막힌 것은 적용해".
 * 제안 우선 + 명시적 채택: 기본은 적용 안 함. 사람이 '적용(검증 뒤)'을 누를 때만 작품 상태(MusicPd.plan)에 실행 계획을 둔다(작품 명령 한 칸 — 실행 취소 = 원래 'track').
 * 논리 창작 그래프(.pd 정본 source · patch)는 바이트 그대로 — 계획은 실행만 나눈다(섬마다 엔진 하나, worklets/pd-islands.ts).
 *
 * 저장하는 것(명세 3절): 정책(policy 'suggest' — 자동 적용 없음) · 채택 섬(맨 위 상자 nodeId) · 섬마다 실행 글(정본에서 **이끌어 낸** 것 — patch처럼
 * 저장 때 다시 만들어 같아야 함, pd-defs pdStoreProblems) · 엔진 판(wasm sha256 + 섬 커널 판) · 검증 지문(fp) · 무엇을 비교했나(check).
 * 임시 계측(짓기 ms·DSP 정렬 ms)은 작품에 두지 않음 — 화면 상태(pd-island-box)만.
 * 편집 뒤: 같은 작품 명령 안에서 다시 검증(setPdPlanVerifier — 앱이 wasm으로 등록) → 맞으면 새 섬·지문, 아니면/못 하면 `stale`(이유) → 실행은 원래 track.
 * 이 파일은 소리 처리기 모듈 그래프에 든다(music-graph → islandTexts): 글 나누기·검증은 여기서 하지 않고(무거운 pd-record는 pd-island-split.ts),
 * 처리기는 지문(빠른 해시)만 맞춰 본다.
 */
import type { MusicPd } from './music-pd.ts'
import { pdDefsPrelude } from './pd-defs-run.ts'

/** 이 계획 꼴의 판 */
export const PD_ISLAND_PLAN_V = 1
/** 섬 실행을 검증한 엔진 = 앱 안 Pd wasm(sha256 — tools/pd-islands.test.ts가 파일과 맞춤) + 섬 커널 판(worklets/pd-islands.ts). 바뀌면 다시 검증 */
export const PD_WASM_SHA256 = 'd2d03bfb2e9208ad58bb12a5e729c41caa745c2cd5611c904cebbe33a92f1b3f'
export const PD_ISLAND_KERNEL_V = 1
export const PD_ENGINE_ID = `pd-lite@${PD_WASM_SHA256.slice(0, 16)}+isl${PD_ISLAND_KERNEL_V}`

/** 검증에서 비교한 것(요약 — 무엇을 실측했나. 시간·메모리 같은 계측은 저장하지 않음) */
export interface PdIslandCheck {
  /** 오프라인 차등 렌더 프레임 수(같은 초기 상태 · 같은 입력 · 같은 음/메시지 순서) */
  frames: number
  /** 비교한 출력 채널 수(L·R + [dac~ 3..]) · 비교한 Pd 인쇄 줄 수 · [s cw_out_…] 값 묶음 수 · 보낸 음·메시지 수 · 소리 입력([adc~])을 넣었나 */
  channels: number; lines: number; outs: number; inputs: number; audioIn: boolean
}
export interface PdIslandPlan {
  v: 1
  /** 제안 우선(D2 기본) — 선택적 자동 분할은 이번 범위 밖(ASSUMPTION P3-AUTO) */
  policy: 'suggest'
  /** 채택한 섬: 맨 위 상자 nodeId 묶음(주석 상자는 첫 섬) — stale이면 마지막으로 검증한 것 */
  islands: string[][]
  /** 섬마다 실행 글(정의 머리글 뺀 것 — 정본에서 이끌어 냄). stale이면 없음 */
  texts?: string[]
  /** 엔진 판(PD_ENGINE_ID) */
  engine: string
  /** 검증 지문 = fastFp(판·엔진·트랙 엔진 글·섬 글·입출력) — 처리기가 맞춰 봄. stale이면 없음 */
  fp?: string
  check?: PdIslandCheck
  /** 편집 뒤 검증하지 못함/실패 — 이유(실행은 원래 track) */
  stale?: string
  /** 자동 섬 나누기가 넣은 계획이면 그 기록(사용자 12-03 21:52): 원인 · 바뀌기 전 섬(없으면 원래 track) · 시각(ms) */
  auto?: { cause: string; prev: string[][] | null; at: number }
}

/** 빠른 지문(암호용 아님 — 검증한 글과 지금 글이 같은가만 · 처리기에서도 싸게): cyrb53 두 씨앗 → 26자리 16진 */
export function fastFp(s: string): string {
  const one = (seed: number) => {
    let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677) }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0')
  }
  return one(1) + one(0x9e3779b9)
}
/** 트랙 엔진 글(정의 머리글 + patch)과 섬 글로 지문 — 정의 판·입출력이 바뀌어도 달라짐 */
export function planFp(pd: Pick<MusicPd, 'patch' | 'source' | 'defs' | 'use' | 'ins' | 'outs'>, texts: readonly string[], engine = PD_ENGINE_ID): string {
  const pre = pd.source !== undefined ? pdDefsPrelude(pd) : ''
  return fastFp(JSON.stringify([PD_ISLAND_PLAN_V, engine, pre, pd.patch, texts, pd.ins ?? [], pd.outs ?? 2]))
}

/** 실행 쪽(music-graph · 처리기 안에서도): 채택 계획이 지금 글로 검증된 그대로면 섬마다 엔진 글, 아니면 null(원래 track) + 이유 */
export function islandRun(pd: Pick<MusicPd, 'patch' | 'source' | 'defs' | 'use' | 'ins' | 'outs' | 'plan' | 'islandFix'>): { texts: string[] | null; why: string } {
  const p = pd.plan
  if (!p) return { texts: null, why: '' }
  if (p.stale) return { texts: null, why: `원래 계획(track)으로 돎 — ${p.stale}` }
  if (!fixHeld(p.islands, pd.islandFix)) return { texts: null, why: '원래 계획(track)으로 돎 — 고정한 섬 경계와 계획이 달라요 · 다시 검증' }
  if (p.engine !== PD_ENGINE_ID) return { texts: null, why: `원래 계획(track)으로 돎 — 검증한 엔진 판(${p.engine})과 지금 엔진(${PD_ENGINE_ID})이 달라요 · 다시 검증` }
  if (!p.texts || p.texts.length < 2 || !p.fp || planFp(pd, p.texts) !== p.fp) return { texts: null, why: '원래 계획(track)으로 돎 — 검증 지문이 지금 글과 달라요 · 다시 검증' }
  const pre = pd.source !== undefined ? pdDefsPrelude(pd) : ''
  return { texts: p.texts.map((t) => pre + t), why: '' }
}

/** 모양 검사(music-pd pdProblems가 부름 — 이끌어 낸 글이 맞는지는 pd-defs pdStoreProblems가 정본으로 다시 만들어 대조) */
export function planShapeProblems(p: unknown, at: string): string[] {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return [`${at}: 객체가 아님`]
  const q = p as Record<string, unknown>, out: string[] = []
  for (const k of Object.keys(q)) if (!['v', 'policy', 'islands', 'texts', 'engine', 'fp', 'check', 'stale', 'auto'].includes(k)) out.push(`${at}.${k}: 모르는 칸`)
  if (q.v !== PD_ISLAND_PLAN_V) out.push(`${at}.v: ${PD_ISLAND_PLAN_V}`)
  if (q.policy !== 'suggest') out.push(`${at}.policy: 'suggest'(제안 우선 — 자동 적용 없음)`)
  const isl = q.islands
  if (!Array.isArray(isl) || isl.length < 2 || isl.length > 64 || !isl.every((g) => Array.isArray(g) && g.length > 0 && g.every((x) => typeof x === 'string' && /^\d{1,5}$/.test(x)))) out.push(`${at}.islands: 섬 2..64개 · 섬마다 맨 위 상자 번호 하나 이상`)
  if (typeof q.engine !== 'string' || q.engine.length > 80) out.push(`${at}.engine: 엔진 판 글`)
  if (q.stale !== undefined) {
    if (typeof q.stale !== 'string' || q.stale.length > 400) out.push(`${at}.stale: 이유 글`)
    if (q.texts !== undefined || q.fp !== undefined) out.push(`${at}: stale이면 texts·fp 없음`)
  } else {
    if (!Array.isArray(q.texts) || !Array.isArray(isl) || q.texts.length !== isl.length || !q.texts.every((t) => typeof t === 'string')) out.push(`${at}.texts: 섬마다 실행 글 하나`)
    if (typeof q.fp !== 'string' || !/^[0-9a-f]{28}$/.test(q.fp)) out.push(`${at}.fp: 지문(16진 28자)`)
  }
  if (q.auto !== undefined) {
    const a = q.auto as Record<string, unknown> | null
    if (!a || typeof a !== 'object' || typeof a.cause !== 'string' || a.cause.length > 400 || !Number.isFinite(a.at) || !(a.prev === null || (Array.isArray(a.prev) && a.prev.length <= 64 && a.prev.every((g) => Array.isArray(g) && g.every((x) => typeof x === 'string' && /^\d{1,5}$/.test(x)))))) out.push(`${at}.auto: cause·prev·at`)
  }
  if (q.check !== undefined) {
    const c = q.check as Record<string, unknown> | null
    if (!c || typeof c !== 'object' || !['frames', 'channels', 'lines', 'outs', 'inputs'].every((k) => Number.isInteger(c[k]) && (c[k] as number) >= 0) || typeof c.audioIn !== 'boolean') out.push(`${at}.check: frames·channels·lines·outs·inputs·audioIn`)
  }
  return out
}

/** 섬 경계 고정 모양: 묶음 64개까지 · 묶음마다 맨 위 상자 번호 2..512개 */
export function fixShapeProblems(f: unknown, at: string): string[] {
  if (!Array.isArray(f) || f.length > 64 || !f.every((g) => Array.isArray(g) && g.length >= 2 && g.length <= 512 && g.every((x) => typeof x === 'string' && /^\d{1,5}$/.test(x)))) return [`${at}: 묶음 64개까지 · 묶음마다 맨 위 상자 번호 2개 이상`]
  return []
}
/** 계획이 고정 경계를 지키나: 묶음마다 상자가 모두 한 섬에(없는 번호가 있으면 못 지킴) */
export function fixHeld(islands: readonly (readonly string[])[], fix: readonly (readonly string[])[] | undefined): boolean {
  if (!fix?.length) return true
  const where = new Map<string, number>()
  islands.forEach((g, k) => g.forEach((id) => where.set(id, k)))
  return fix.every((g) => { const k = where.get(g[0]!); return k !== undefined && g.every((id) => where.get(id) === k) })
}

/** 편집 뒤 다시 검증하는 손잡이(앱이 wasm을 들고 등록 — 없으면 stale) */
export type PdPlanVerifier = (pd: MusicPd, trackId: string) => { ok: true; plan: PdIslandPlan } | { ok: false; why: string }
let verifier: PdPlanVerifier | null = null
export function setPdPlanVerifier(v: PdPlanVerifier | null) { verifier = v }
export const pdPlanVerifier = () => verifier

/**
 * 편집 뒤에도 같은 나눔인가(검토 P3-4 — 다른 나눔은 사람이 다시 적용): 섬 수가 같고, 옛 섬마다 상자가 모두 새 섬 하나에 들어가며(덧붙인 상자는 됨),
 * 옛 상자 번호가 모두 남아 있어야 함(지우면 번호가 당겨져 같은 번호가 다른 상자 — 다른 나눔으로 봄).
 */
export function samePartition(old: readonly (readonly string[])[], now: readonly (readonly string[])[]): boolean {
  if (old.length !== now.length) return false
  const where = new Map<string, number>()
  now.forEach((g, k) => g.forEach((id) => where.set(id, k)))
  const used = new Set<number>()
  for (const g of old) {
    const k = where.get(g[0]!)
    if (k === undefined || used.has(k) || !g.every((id) => where.get(id) === k)) return false
    used.add(k)
  }
  return true
}

/**
 * 작품 명령(music.set) 안에서: 계획이 있는 트랙의 Pd가 바뀌어 지문이 지금 글과 다르면 —
 *  같은 나눔이면 다시 검증해 새 지문(같은 명령 안 · 실행 취소 한 칸), 나눔이 바뀌었거나·엔진 판이 바뀌었거나·검증할 엔진이 없거나(wasm 안 실림 = 판정 불가)·
 *  검증이 다르면 stale(이유) → 실행은 원래 track. 다른 나눔을 사람 확인 없이 채택하지 않는다(D2-T05) — '다시 검증'(다시 적용)은 사람이.
 */
export function refreshPdPlans<T extends { id: string; pd?: MusicPd }>(tracks: readonly T[]): T[] {
  let changed = false
  const out = tracks.map((t) => {
    const p = t.pd?.plan
    if (!t.pd || !p || p.stale) return t
    const held = fixHeld(p.islands, t.pd.islandFix)
    if (held && p.texts && p.fp && p.engine === PD_ENGINE_ID && planFp(t.pd, p.texts) === p.fp) return t
    const stale = (why: string): PdIslandPlan => ({ v: 1, policy: 'suggest', islands: p.islands, engine: p.engine, stale: why.slice(0, 400) })
    let plan: PdIslandPlan
    if (!held) plan = stale('고정한 섬 경계가 바뀜 — 다시 적용은 사람이')
    else if (p.engine !== PD_ENGINE_ID) plan = stale(`엔진 판이 바뀜(${p.engine} → ${PD_ENGINE_ID}) — 다시 적용은 사람이`)
    else if (!verifier) plan = stale('편집 뒤 다시 검증할 엔진이 없어요(판정 불가) — 다시 적용은 사람이')
    else {
      const v = verifier(t.pd, t.id)
      plan = !v.ok ? stale(`편집 뒤 다시 검증 못 함: ${v.why}`) : samePartition(p.islands, v.plan.islands) ? v.plan : stale(`나눔이 바뀜(섬 ${p.islands.length}개 → ${v.plan.islands.length}개 또는 섬 구성) — 다시 적용은 사람이`)
    }
    changed = true
    return { ...t, pd: { ...t.pd, plan } }
  })
  return changed ? out : (tracks as T[])
}
