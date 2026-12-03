/**
 * RUE P3 · 검토 3차 3: 섬 정책(고정 묶기 islandFix · 나누기 islandCut · 하위 패치 자동 허용 islandAutoSub)은 맨 위 상자 번호로 가리킨다 —
 * 상자를 지우면 Pd 번호가 당겨져 같은 번호가 다른 상자가 됨. 그래서 Pd 글이 바뀌는 작품 명령(music.set) 안에서 번호를 같이 당겨 고친다(같은 칸 · 실행 취소 한 칸).
 * 지운 상자를 가리킨 정책은 풀고 알림(onPolicyNote — 화면이 보임 · 작품에는 안 둠). 상자를 옮기기(자리만)·글 고치기는 번호가 그대로라 손대지 않음.
 * 번호 대응: topIdMap(내용으로 맞춤 · 확신 없으면 대응 없음 → 그 정책은 풀고 알림).
 */
import type { MusicPd } from './music-pd.ts'
import { parsePd } from './pd-record.ts'

type Listener = (trackId: string, text: string) => void
const listeners = new Set<Listener>()
export const onPolicyNote = (f: Listener) => { listeners.add(f); return () => { listeners.delete(f) } }

/**
 * 앞 글 → 뒤 글 맨 위 상자 번호 대응(검토 4차 3 — 내용으로 맞춤, 확신 없는 상자는 대응 없음 = 그 정책은 풀고 알림):
 *  ① 머리말·글·자리가 모두 같은 상자로 최장 공통 부분열(차례 유지) ② 남은 것 중 머리말·글이 같은 것이 앞·뒤 모두 하나뿐이면(자리만 옮김) 맞춤
 *  ③ 남은 것 중 같은 번호·같은 자리면(글만 고침) 맞춤. 상자가 너무 많아 비교가 크면(400만 칸 넘음) 모두 대응 없음. 못 읽으면 null.
 */
export function topIdMap(before: MusicPd, after: MusicPd): Map<string, string> | null {
  try {
    const rows = (pd: MusicPd) => parsePd(pd.source ?? pd.patch, pd.use ?? {}).nodes.filter((n) => n.canvasId === '').map((n) => ({ t: `${n.head} ${n.text}`, p: `${n.x} ${n.y}` }))
    const A = rows(before), B = rows(after), m = new Map<string, string>()
    const n = A.length, k = B.length
    if ((n + 1) * (k + 1) > 4_000_000) return m
    const L = new Uint16Array((n + 1) * (k + 1)), at = (i: number, j: number) => i * (k + 1) + j
    for (let i = n - 1; i >= 0; i--) for (let j = k - 1; j >= 0; j--) L[at(i, j)] = A[i]!.t === B[j]!.t && A[i]!.p === B[j]!.p ? L[at(i + 1, j + 1)]! + 1 : Math.max(L[at(i + 1, j)]!, L[at(i, j + 1)]!)
    const usedA = new Set<number>(), usedB = new Set<number>()
    for (let i = 0, j = 0; i < n && j < k;) {
      if (A[i]!.t === B[j]!.t && A[i]!.p === B[j]!.p) { m.set(String(i), String(j)); usedA.add(i); usedB.add(j); i++; j++ }
      else if (L[at(i + 1, j)]! >= L[at(i, j + 1)]!) i++; else j++
    }
    const restA = A.map((_, i) => i).filter((i) => !usedA.has(i)), restB = B.map((_, j) => j).filter((j) => !usedB.has(j))
    for (const i of restA) { // ② 자리만 옮김: 그 글이 남은 것 중 앞·뒤 하나씩뿐
      const sa = restA.filter((x) => !usedA.has(x) && A[x]!.t === A[i]!.t), sb = restB.filter((y) => !usedB.has(y) && B[y]!.t === A[i]!.t)
      if (sa.length === 1 && sb.length === 1) { m.set(String(i), String(sb[0])); usedA.add(i); usedB.add(sb[0]!) }
    }
    for (const i of restA) if (!usedA.has(i) && i < k && !usedB.has(i) && A[i]!.p === B[i]!.p) { m.set(String(i), String(i)); usedA.add(i); usedB.add(i) } // ③ 글만 고침
    return m
  } catch { return null }
}

/** 바뀐 트랙마다 정책 번호를 당겨 고친 트랙 목록(바뀐 것이 없으면 같은 배열) */
export function remapPolicies<T extends { id: string; pd?: MusicPd }>(before: readonly T[] | undefined, next: readonly T[]): T[] {
  const old = new Map((before ?? []).map((t) => [t.id, t.pd]))
  let changed = false
  const out = next.map((t) => {
    const o = old.get(t.id), pd = t.pd
    if (!pd || !o || (!pd.islandFix && !pd.islandCut && !pd.islandAutoSub)) return t
    if ((o.source ?? o.patch) === (pd.source ?? pd.patch)) return t
    const m = topIdMap(o, pd)
    if (!m) return t
    let same = true
    for (const [a, b] of m) if (a !== b) { same = false; break }
    const all = [...(pd.islandFix ?? []).flat(), ...(pd.islandCut ?? []).flat(), ...Object.keys(pd.islandAutoSub ?? {}).map((k) => k.split('/')[0]!)]
    if (same && all.every((id) => m.has(id))) return t
    const lost: string[] = []
    const fix = (pd.islandFix ?? []).flatMap((g, k) => { const r = g.map((id) => m.get(id)); if (r.some((x) => x === undefined)) { lost.push(`고정 묶음 ${k + 1}(${g.map((x) => `#${x}`).join(' ')})`); return [] } return [r as string[]] })
    const cut = (pd.islandCut ?? []).flatMap((g) => { const r = g.map((id) => m.get(id)); if (r.some((x) => x === undefined)) { lost.push(`분할 경계 #${g[0]} | #${g[1]}`); return [] } return [r as string[]] })
    const sub: Record<string, boolean> = {}
    for (const [k, v] of Object.entries(pd.islandAutoSub ?? {})) { const [h, ...rest] = k.split('/'), n = m.get(h!); if (n === undefined) lost.push(`하위 패치 #${k} 자동 설정`); else sub[[n, ...rest].join('/')] = v }
    const np: MusicPd = { ...pd }
    if (fix.length) np.islandFix = fix; else delete np.islandFix
    if (cut.length) np.islandCut = cut; else delete np.islandCut
    if (Object.keys(sub).length) np.islandAutoSub = sub; else delete np.islandAutoSub
    if (lost.length) { const text = `지웠거나 어느 상자인지 확신할 수 없어 섬 정책을 풀었어요: ${lost.join(' · ')} — 나머지는 번호를 맞춰 그대로`; for (const f of listeners) f(t.id, text) }
    changed = true
    return { ...t, pd: np }
  })
  return changed ? out : (next as T[])
}
