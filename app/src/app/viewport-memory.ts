/**
 * CW-904(보기별 독립 시점·확대 — Issue #45): 구조 화면의 위치·확대를 **보기마다(구조 / 나란히) 작품마다** 이 컴퓨터에 기억해, 앱을 다시 열어도 그대로.
 * 작품 파일에는 넣지 않는다(작품의 뜻이 아니라 보는 자리) → 문서 기록·실행 취소와 무관. 믿지 않는 입력으로 읽고(숫자·범위 확인), 작품 24개까지만 남긴다(오래된 것부터 버림).
 * ASSUMPTION: 저장 자리 = localStorage(묶인 앱은 그 앱의 저장소) · 작품을 가르는 열쇠 = 작품 id.
 */
export interface Viewport { x: number; y: number; zoom: number }
export const VIEWPORT_KEY = 'cw.viewports.v1'
const MAX_WORKS = 24, MAX_VIEWS = 8
const ok = (v: unknown): v is Viewport => { const o = v as Viewport | null; return !!o && typeof o === 'object' && [o.x, o.y, o.zoom].every((n) => typeof n === 'number' && Number.isFinite(n)) && Math.abs(o.x) < 1e7 && Math.abs(o.y) < 1e7 && o.zoom >= 0.05 && o.zoom <= 10 }
type Stored = { v: 1; works: [string, [string, Viewport][]][] }
function read(): Stored['works'] {
  try {
    const raw = globalThis.localStorage?.getItem(VIEWPORT_KEY); if (!raw || raw.length > 200_000) return []
    const j = JSON.parse(raw) as Partial<Stored>
    if (j?.v !== 1 || !Array.isArray(j.works)) return []
    return j.works.filter((w): w is [string, [string, Viewport][]] => Array.isArray(w) && typeof w[0] === 'string' && w[0].length <= 200 && Array.isArray(w[1]))
      .map(([id, views]) => [id, views.filter((x) => Array.isArray(x) && typeof x[0] === 'string' && x[0].length <= 40 && ok(x[1])).slice(0, MAX_VIEWS).map(([k, p]) => [k, { x: p.x, y: p.y, zoom: p.zoom }] as [string, Viewport])] as [string, [string, Viewport][]]).slice(0, MAX_WORKS)
  } catch { return [] }
}
/** 그 작품의 보기별 화면(없으면 빈 Map) */
export function loadViewports(workId: string): Map<string, Viewport> { return new Map(read().find(([id]) => id === workId)?.[1] ?? []) }
/** 그 작품의 보기별 화면을 남긴다(가장 최근 작품이 앞). 저장소를 못 쓰면 조용히 넘어감(기억만 안 됨). */
export function saveViewports(workId: string, views: ReadonlyMap<string, Viewport>): void {
  try {
    const mine: [string, Viewport][] = [...views].filter(([, p]) => ok(p)).slice(0, MAX_VIEWS)
    const works = [[workId, mine] as [string, [string, Viewport][]], ...read().filter(([id]) => id !== workId)].slice(0, MAX_WORKS)
    globalThis.localStorage?.setItem(VIEWPORT_KEY, JSON.stringify({ v: 1, works } satisfies Stored))
  } catch { /* 저장소 없음·가득 참 */ }
}
