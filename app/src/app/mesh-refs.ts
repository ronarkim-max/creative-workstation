/**
 * D8-CKPT-LIFE(사용자 승인 12-03 21:52): 메시 체크포인트 정리가 "이 화면이 가진 것 중 어느 체크포인트를 가리키는가"를 묻는 길.
 * 화면이 가진 것 = 지금 열린 작품(문서 + 실행 취소·다시 하기 기록의 앞뒤 문서) · 실험·저장 판(갈래)들의 기록 · 이 컴퓨터 저장소(localStorage — 자동 저장·복구 기록).
 * 새 데이터 관리 체계 없음: 있는 것(문서 저장소·버전·localStorage)을 읽기만. 체크포인트는 `ckpt` 값으로 찾음(글 속 JSON — 자동 저장 기록 등 — 도).
 * complete = 출처가 하나라도 등록돼 있고 읽다가 실패하지 않음 — 아니면 데스크톱이 아무것도 옮기지·지우지 않음(모르면 보존).
 */
let sources: (() => unknown[])[] = []
/** App이 한 번 등록(작품 저장소·실험·버전) — 되돌리는 함수 */
export function registerMeshRefSource(f: () => unknown[]): () => void { sources = [...sources, f]; return () => { sources = sources.filter((x) => x !== f) } }

const NAME = /^[A-Za-z0-9._-]{1,80}$/
/**
 * 2차 검토: 데스크톱이 장부도 보류 표식도 못 썼을 때(held:false — 디스크 가득 등) 그 저장의 체크포인트를 이 컴퓨터 저장소에 남김 → 다시 켜도 참조
 * (아래 collectMeshRefs가 localStorage를 다 읽음) · 그 뒤 HOLD_RECENT_MS 동안은 정리 자체를 멈춤(complete 아님). 앱은 이 기록을 지우지 않음(체크포인트 이름은 늘 참조).
 */
export const MESH_HOLD_KEY = 'cw.meshHold.v1'
export const HOLD_RECENT_MS = 30 * 24 * 60 * 60 * 1000
export function keepMeshHold(ckpts: readonly string[], storage: Pick<Storage, 'getItem' | 'setItem'> | null = (() => { try { return globalThis.localStorage ?? null } catch { return null } })(), now = Date.now()) {
  if (!storage) return
  let old: { at?: number; refs?: { ckpt: string }[] } = {}
  try { old = JSON.parse(storage.getItem(MESH_HOLD_KEY) ?? '{}') ?? {} } catch { old = {} }
  const refs = [...new Set([...(Array.isArray(old.refs) ? old.refs : []).map((r) => r?.ckpt).filter((x): x is string => typeof x === 'string'), ...ckpts.filter((x) => NAME.test(x))])].map((ckpt) => ({ ckpt }))
  try { storage.setItem(MESH_HOLD_KEY, JSON.stringify({ at: now, refs, why: '앱 데이터 폴더에 메시 기록 장부를 못 써서 남긴 참조 — 지우지 마세요' })) } catch { /* 저장소도 못 씀 — 남길 곳이 없음 */ }
}
const IN_TEXT = /ckpt\\*"\s*:\s*\\*"([A-Za-z0-9._-]{1,80})/g
type StoreLike = { getSnapshot(): { document: unknown }; getHistory(): { past: readonly unknown[]; future: readonly unknown[] } }
const isStore = (v: object): v is StoreLike => typeof (v as StoreLike).getSnapshot === 'function' && typeof (v as StoreLike).getHistory === 'function'

/** 값 안의 모든 체크포인트 이름(문서 저장소는 지금 문서 + 기록 앞뒤 전부 · 글은 그 안의 "ckpt":"…" ) */
export function meshRefsOf(roots: readonly unknown[], out = new Set<string>()): Set<string> {
  const seen = new WeakSet<object>(), stack: unknown[] = [...roots]
  while (stack.length) {
    const v = stack.pop()
    if (typeof v === 'string') { if (v.includes('ckpt')) for (const m of v.matchAll(IN_TEXT)) out.add(m[1]!); continue }
    if (!v || typeof v !== 'object' || seen.has(v)) continue
    seen.add(v)
    if (isStore(v)) { const h = v.getHistory(); stack.push(v.getSnapshot().document, ...h.past, ...h.future); continue }
    if (v instanceof Map) { for (const [k, x] of v) stack.push(k, x); continue }
    if (v instanceof Set) { for (const x of v) stack.push(x); continue }
    if (ArrayBuffer.isView(v)) continue
    for (const [k, x] of Object.entries(v)) { if (k === 'ckpt' && typeof x === 'string' && NAME.test(x)) out.add(x); else stack.push(x) }
  }
  return out
}
/** 지금 화면이 가리키는 모든 체크포인트 + 다 읽었는가 */
export function collectMeshRefs(storage: Pick<Storage, 'length' | 'key' | 'getItem'> | null = (() => { try { return globalThis.localStorage ?? null } catch { return null } })(), now = Date.now()): { refs: string[]; complete: boolean } {
  if (!sources.length || !storage) return { refs: [], complete: false } // 출처를 모르거나 이 컴퓨터 저장소를 못 읽으면 = 모름
  try {
    const hold = storage.getItem(MESH_HOLD_KEY)
    if (hold) { const at = Number((JSON.parse(hold) as { at?: unknown }).at); if (!Number.isFinite(at) || now - at < HOLD_RECENT_MS) return { refs: [], complete: false } } // 최근 앱 데이터 폴더 쓰기 실패 = 정리 멈춤
    const out = new Set<string>()
    for (const f of sources) meshRefsOf(f(), out)
    for (let i = 0; i < storage.length; i++) { const k = storage.key(i); const v = k === null ? null : storage.getItem(k); if (v) meshRefsOf([v], out) }
    return { refs: [...out].sort(), complete: true }
  } catch { return { refs: [], complete: false } }
}
