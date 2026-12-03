/**
 * D1 abstraction·clone 정의(명세 D1 3절): 외부 원본은 **읽기 전용** — 작품 사본과 SHA-256을 기록하고, 정의 수정 = 새 판, 참조 교체는 명시적.
 *
 * 저장 꼴(작품 music.tracks[].pd):
 *   source?: string                 — 손실 없는 .pd 정본(pd-record.ts). 있으면 patch는 그 실행 글(pdRuntime)이어야 한다(정본 하나).
 *   defs?:   PdDef[]                — 정의 판들(이름·판·글·sha256·원본 경로와 원본 sha256)
 *   use?:    { [이름]: 판 }          — 이 트랙이 쓰는 판(abstraction·clone이 가리키는 정의). 바꾸면 = 참조 교체(명시적 한 칸)
 * ASSUMPTION D1-PIN-TRACK: 판 고정은 트랙(패치) 단위 — Pd도 한 패치 안 같은 이름은 같은 파일. 복제 하나만 다른 구조가 필요하면 새 이름 정의(명시적 분기).
 */
import { parsePd, pdRuntime, PD_RUNTIME_V } from './pd-record.ts'
import { pdRuntimeV1, PD_V1_RESERVED } from './pd-runtime-v1.ts'
import { pdEngineText } from './pd-defs-run.ts'
import { splitIslands } from './pd-island-split.ts'
import { planFp, type PdIslandPlan } from './pd-island-plan.ts'
import type { PdDefRec } from './music-pd.ts'

/** 정의 한 판(꼴은 music-pd.ts PdDefRec — 소리 처리기 모듈 그래프에 이 파일을 넣지 않으려고) */
export type PdDef = PdDefRec
export interface PdStore { patch: string; source?: string; defs?: PdDef[]; use?: Record<string, number>
  /** RUE P3 D2: 채택한 섬 실행 계획(pd-island-plan.ts) */ plan?: PdIslandPlan
  /** 실행 글 판(pd-record PD_RUNTIME_V). 없으면 판 1(12-02 첫 판). 지금 판이 아니면 patch는 그 판이 만든 글 그대로 두고(뜻 그대로) 화면이 '새 판으로 다시 만들기'를 알림 */
  rt?: number }

export const PD_DEFS_MAX = 32
/** 처리기(pd-kernel accept)가 받는 글 길이 상한(256 KiB 미만) — 정의 머리글 포함 */
export const PD_ENGINE_TEXT_MAX = 256 * 1024
export const PD_SOURCE_MAX = 256000
const NAME = /^[A-Za-z_][\w.-]{0,63}$/

// ------------------------------------------------------------------ SHA-256 (동기 · 순수 — 브라우저·Node 같은 답)
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2])
export function sha256Hex(input: string | Uint8Array): string {
  const msg = typeof input === 'string' ? new TextEncoder().encode(input) : input
  const len = msg.length, total = ((len + 9 + 63) >> 6) << 6, buf = new Uint8Array(total)
  buf.set(msg); buf[len] = 0x80
  const dv = new DataView(buf.buffer)
  dv.setUint32(total - 8, Math.floor(len / 0x20000000)); dv.setUint32(total - 4, (len << 3) >>> 0)
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]), w = new Uint32Array(64)
  const r = (x: number, n: number) => (x >>> n) | (x << (32 - n))
  for (let o = 0; o < total; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4)
    for (let i = 16; i < 64; i++) { const a = w[i - 15]!, b = w[i - 2]!; w[i] = (w[i - 16]! + (r(a, 7) ^ r(a, 18) ^ (a >>> 3)) + w[i - 7]! + (r(b, 17) ^ r(b, 19) ^ (b >>> 10))) >>> 0 }
    let [a, b, c, d, e, f, g, hh] = h as unknown as number[]
    for (let i = 0; i < 64; i++) {
      const t1 = (hh! + (r(e!, 6) ^ r(e!, 11) ^ r(e!, 25)) + ((e! & f!) ^ (~e! & g!)) + K[i]! + w[i]!) >>> 0
      const t2 = ((r(a!, 2) ^ r(a!, 13) ^ r(a!, 22)) + ((a! & b!) ^ (a! & c!) ^ (b! & c!))) >>> 0
      hh = g; g = f; f = e; e = (d! + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0
    }
    h[0] = (h[0]! + a!) >>> 0; h[1] = (h[1]! + b!) >>> 0; h[2] = (h[2]! + c!) >>> 0; h[3] = (h[3]! + d!) >>> 0
    h[4] = (h[4]! + e!) >>> 0; h[5] = (h[5]! + f!) >>> 0; h[6] = (h[6]! + g!) >>> 0; h[7] = (h[7]! + hh!) >>> 0
  }
  return [...h].map((x) => x.toString(16).padStart(8, '0')).join('')
}

// ------------------------------------------------------------------ 정의 다루기(순수 — 새 값을 돌려줌, 넣기는 music.set 한 칸)

/** 외부 원본을 들임: 원본 글은 받기만(읽기 전용) — 작품 사본 판 1 + 원본 sha. 같은 이름이 이미 있으면 거절(교체는 명시적으로 새 판·참조 교체) */
export function importDef(defs: readonly PdDef[], name: string, originalText: string, path: string): { ok: true; defs: PdDef[]; def: PdDef } | { ok: false; why: string } {
  if (!NAME.test(name)) return { ok: false, why: '정의 이름: 글자로 시작, 64자까지' }
  if (defs.some((d) => d.name === name)) return { ok: false, why: `정의 ${name}가 이미 있어요 — 새 판으로 고치거나 다른 이름으로` }
  if (defs.length >= PD_DEFS_MAX) return { ok: false, why: `정의는 ${PD_DEFS_MAX}개까지` }
  const bad = parsePd(originalText).problems
  if (bad.length) return { ok: false, why: `정의 ${name}: ${bad[0]} — 닫히지 않은 #N canvas가 있으면 본 패치 상자까지 깨져서 받지 않아요` }
  const sha = sha256Hex(originalText)
  const def: PdDef = { name, version: 1, text: originalText, sha256: sha, origin: { path, sha256: sha } }
  return { ok: true, defs: [...defs, def], def }
}

/** 정의 수정 = 새 판(옛 판은 그대로 남음 · 쓰는 판(use)은 바꾸지 않음 — 교체는 swapDef로 따로) */
export function editDef(defs: readonly PdDef[], name: string, fromVersion: number, text: string): { ok: true; defs: PdDef[]; def: PdDef } | { ok: false; why: string } {
  const base = defs.find((d) => d.name === name && d.version === fromVersion)
  if (!base) return { ok: false, why: `정의 ${name}@${fromVersion}가 없어요` }
  if (text === base.text) return { ok: false, why: '바뀐 것이 없어요' }
  if (defs.length >= PD_DEFS_MAX) return { ok: false, why: `정의는 ${PD_DEFS_MAX}개까지` }
  const bad = parsePd(text).problems
  if (bad.length) return { ok: false, why: `정의 ${name}: ${bad[0]} — 새 판으로 받지 않아요` }
  const version = Math.max(...defs.filter((d) => d.name === name).map((d) => d.version)) + 1
  const def: PdDef = { name, version, text, sha256: sha256Hex(text), from: fromVersion, ...(base.origin ? { origin: base.origin } : {}) }
  return { ok: true, defs: [...defs, def], def }
}

/** 참조 교체(명시적): 이 트랙이 쓰는 판을 바꿈 */
export function swapDef(store: PdStore, name: string, version: number): { ok: true; store: PdStore } | { ok: false; why: string } {
  if (!store.defs?.some((d) => d.name === name && d.version === version)) return { ok: false, why: `정의 ${name}@${version}가 없어요` }
  if (store.use?.[name] === version) return { ok: false, why: '이미 그 판을 써요' }
  return withSource({ ...store, use: { ...store.use, [name]: version } }, store.source ?? '')
}

/** 정본 글을 바꾼 새 저장 꼴 — patch는 늘 정본의 실행 글(정본 하나) */
export function withSource(store: PdStore, source: string): { ok: true; store: PdStore } | { ok: false; why: string } {
  const bad = parsePd(source).problems
  if (bad.length) return { ok: false, why: bad.slice(0, 2).join(' · ') }
  const rt = pdRuntime(source, store.use ?? {})
  return { ok: true, store: { ...store, source, patch: rt.text, rt: PD_RUNTIME_V } }
}

/** 저장 꼴 검사(pdProblems가 부름): source가 있으면 patch = 그 실행 글 · defs 모양 · sha 맞음 · use가 있는 판을 가리킴 */
export function pdStoreProblems(c: PdStore, at: string): string[] {
  const out: string[] = []
  if (c.source !== undefined) {
    if (typeof c.source !== 'string') return [`${at}.source: 글이 아님`]
    if (c.source.length > PD_SOURCE_MAX) out.push(`${at}.source: ${PD_SOURCE_MAX}자까지`)
    // oxlint-disable-next-line no-control-regex -- 탭·줄바꿈 밖 제어 문자만 막음(.pd 주석의 UTF-8은 원문 보존)
    if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(c.source)) out.push(`${at}.source: 제어 문자`)
    const p = parsePd(c.source).problems
    if (p.length) out.push(`${at}.source: ${p[0]}`)
    else if (c.rt !== undefined && !(Number.isInteger(c.rt) && c.rt >= 1 && c.rt <= PD_RUNTIME_V)) out.push(`${at}.rt: 1..${PD_RUNTIME_V} 정수`)
    // 어느 판이든 patch = **그 판의 생성기**가 정본에서 만든 글(정본 하나). 옛 판(rt 없음·1)은 판 1 생성기(pd-runtime-v1.ts — 바꾸지 않고 남김)로 대조:
    // 대조 없이 받으면 `__send pd-host …`로 숨은 host 캔버스에 지울 수 없는 상자를 지을 수 있었음(2차 검토 N1). 열린 옛 판 작품은 pdRuntimeStale이 새 판으로 다시 만들기를 알림(E2).
    else if ((c.rt ?? 1) === PD_RUNTIME_V) { if (pdRuntime(c.source, c.use ?? {}).text !== c.patch) out.push(`${at}.patch: source의 실행 글과 달라요(정본 하나 — source를 고치면 patch는 그 실행 글)`) }
    else {
      const sub = parsePd(c.source, c.use ?? {}).canvases.find((q) => q.kind === 'subpatch' && PD_V1_RESERVED.has(q.name))
      if (sub) out.push(`${at}.source: 하위 패치 이름 [pd ${sub.name}]은 옛 실행 글 판 1에서 앱 안 Pd의 숨은 캔버스(pd-${sub.name})에 묶여요 — 지금 판(rt ${PD_RUNTIME_V})으로 다시 만들기`)
      else if (pdRuntimeV1(c.source, c.use ?? {}).text !== c.patch) out.push(`${at}.patch: 옛 실행 글 판 1이 source에서 만드는 글과 달라요(정본 하나 — 판 1 작품도 patch를 따로 고칠 수 없음 · 지금 판(rt ${PD_RUNTIME_V})으로 다시 만들기)`)
    }
  }
  if (c.defs !== undefined) {
    if (!Array.isArray(c.defs) || c.defs.length > PD_DEFS_MAX) return [...out, `${at}.defs: ${PD_DEFS_MAX}개까지의 목록`]
    const seen = new Set<string>()
    c.defs.forEach((d, i) => {
      const w = `${at}.defs[${i}]`
      if (!d || typeof d !== 'object' || !NAME.test(d.name ?? '') || !Number.isInteger(d.version) || d.version < 1 || typeof d.text !== 'string' || d.text.length > PD_SOURCE_MAX) { out.push(`${w}: name·version·text`); return }
      if (seen.has(`${d.name}@${d.version}`)) out.push(`${w}: 같은 판이 둘`)
      seen.add(`${d.name}@${d.version}`)
      { const q = parsePd(d.text).problems; if (q.length) out.push(`${w}.text: ${q[0]} (정의 글을 읽지 못함 — 닫히지 않은 #N canvas는 본 패치까지 깨요)`) }
      if (d.sha256 !== sha256Hex(d.text)) out.push(`${w}.sha256: 글과 맞지 않음`)
      if (d.origin !== undefined && !(typeof d.origin.path === 'string' && d.origin.path.length <= 400 && /^[0-9a-f]{64}$/.test(d.origin.sha256 ?? ''))) out.push(`${w}.origin: path·sha256`)
    })
  }
  if (c.use !== undefined) {
    if (!c.use || typeof c.use !== 'object' || Array.isArray(c.use)) out.push(`${at}.use: 이름 → 판`)
    else for (const [k, v] of Object.entries(c.use)) if (!c.defs?.some((d) => d.name === k && d.version === v)) out.push(`${at}.use.${k}: 없는 판 ${String(v)}`)
  }
  // RUE P3 D2: 섬 계획의 실행 글도 정본에서 이끌어 낸 것과 같아야 함(정본 하나 — 손으로 고친 글을 엔진에 넣지 않음) · 지문도 맞아야
  const plan = (c as { plan?: PdIslandPlan }).plan
  // 지문이 지금 글과 안 맞는 계획은 실행에 안 쓰임(islandRun → 원래 track) — 편집 중인 글(작품 명령이 같은 칸에서 다시 검증하거나 stale로 바꿈)이라 여기서 막지 않음
  if (!out.length && plan && Array.isArray(plan.texts) && Array.isArray(plan.islands) && typeof plan.engine === 'string' && plan.fp === planFp(c, plan.texts, plan.engine)) {
    const s = splitIslands(c, plan.islands)
    if (!s.ok) out.push(`${at}.plan: 섬 글을 정본에서 다시 만들지 못함 — ${s.why}`)
    else if (s.texts.length !== plan.texts.length || s.texts.some((t, i) => t !== plan.texts![i])) out.push(`${at}.plan.texts: 정본에서 이끌어 낸 섬 글과 달라요(정본 하나 — 지문이 맞는 섬 글만 엔진에 감)`)
  }
  // RUE P2 검토 P2-4: 앱 안 Pd가 받는 글 = 정의 머리글(hex라 2배) + 실행 글 — 처리기 입구(256 KiB 미만)를 넘으면 지금 이유를 말함("supported"인데 못 도는 일 없게)
  if (!out.length && c.source !== undefined && Object.keys(c.use ?? {}).length) {
    const n = pdEngineText(c).length
    if (n >= PD_ENGINE_TEXT_MAX) out.push(`${at}: 정의 머리글을 더한 엔진 글이 ${n}자 — 처리기 입구는 ${PD_ENGINE_TEXT_MAX}자 미만(정의 글은 16진 2배로 감 · 쓰는 정의를 줄이거나 나누세요)`)
  }
  return out
}

/**
 * D1 원본 보호: 평평한 글(patch)만 아는 옛 길(AI·MCP·다리 `{ patch }`)이 .pd 정본(source)이 있는 트랙을 덮어 하위 패치·주석·좌표가
 * 몰래 사라지지 않게. 글이 같으면 정본을 그대로 이어 붙이고(잃는 것 없음), 다르면 거절(이유 — 강제 없음).
 */
export function keepPdSource<T extends { id: string; pd?: PdStore }>(before: readonly T[] | undefined, next: readonly T[]): { tracks: T[] } | { problem: string } {
  const old = new Map((before ?? []).map((t) => [t.id, t.pd]))
  const out: T[] = []
  for (const t of next) {
    const o = old.get(t.id)
    if (!t.pd || !o?.source || t.pd.source !== undefined) { out.push(t); continue }
    if (t.pd.patch !== o.patch) return { problem: `트랙 ${t.id}에는 .pd 정본(하위 패치·주석·좌표)이 있어요 — 평평한 글로 덮으면 그것이 사라져요. Pd 구조 칸에서 정본 글로 고치세요` }
    out.push({ ...t, pd: { ...t.pd, source: o.source, ...(o.defs ? { defs: o.defs } : {}), ...(o.use ? { use: o.use } : {}) } })
  }
  return { tracks: out }
}

/** 옛 판 실행 글인가 — 그렇다면 새 판으로 다시 만든 글과 무엇이 다른지(화면 알림 · 다시 만들기는 사람이 한 칸으로) */
export function pdRuntimeStale(c: PdStore): { from: number; to: number; next: PdStore } | null {
  if (c.source === undefined || (c.rt ?? 1) === PD_RUNTIME_V) return null
  const w = withSource(c, c.source)
  return w.ok ? { from: c.rt ?? 1, to: PD_RUNTIME_V, next: w.store } : null
}
/** 작품 음악 절 전체의 D1 저장 꼴 검사(timeline·format·validate가 부름 — music.ts는 소리 처리기 모듈 그래프라 거기서 부르지 않음) */
export function musicPdProblems(music: unknown): string[] {
  const tracks = (music as { tracks?: unknown } | null)?.tracks
  if (!Array.isArray(tracks)) return []
  return tracks.flatMap((t, i) => { const pd = (t as { pd?: unknown } | null)?.pd; return pd && typeof pd === 'object' && typeof (pd as PdStore).patch === 'string' ? pdStoreProblems(pd as PdStore, `music.tracks[${i}].pd`) : [] })
}
