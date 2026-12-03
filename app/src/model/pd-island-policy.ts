/**
 * RUE P3 · 검토 3차 3: 섬 정책(고정 묶기 islandFix · 나누기 islandCut · 하위 패치 자동 허용 islandAutoSub)은 맨 위 상자 번호로 가리킨다 —
 * 상자를 지우면 Pd 번호가 당겨져 같은 번호가 다른 상자가 됨. 그래서 Pd 글이 바뀌는 작품 명령(music.set) 안에서 번호를 같이 당겨 고친다(같은 칸 · 실행 취소 한 칸).
 * 지운 상자를 가리킨 정책은 풀고 알림(onPolicyNote — 화면이 보임 · 작품에는 안 둠). 상자를 옮기기(자리만)·글 고치기는 번호가 그대로라 손대지 않음.
 * 번호 대응: 맨 위 상자(머리말 + 글) 차례 비교 — 수가 같거나 늘면(새 상자는 끝에 붙음) 그대로, 줄면 앞에서부터 맞추며 안 맞는 것을 지운 것으로(줄어든 수만큼만).
 */
import type { MusicPd } from './music-pd.ts'
import { parsePd } from './pd-record.ts'

type Listener = (trackId: string, text: string) => void
const listeners = new Set<Listener>()
export const onPolicyNote = (f: Listener) => { listeners.add(f); return () => { listeners.delete(f) } }

/** 앞 글 → 뒤 글 맨 위 상자 번호 대응(지운 것은 없음) · 못 읽으면 null */
export function topIdMap(before: MusicPd, after: MusicPd): Map<string, string> | null {
  try {
    const key = (pd: MusicPd) => parsePd(pd.source ?? pd.patch, pd.use ?? {}).nodes.filter((n) => n.canvasId === '').map((n) => `${n.head} ${n.text}`)
    const A = key(before), B = key(after), m = new Map<string, string>()
    if (B.length >= A.length) { A.forEach((_, i) => m.set(String(i), String(i))); return m }
    let i = 0, j = 0, drop = A.length - B.length
    while (i < A.length && j < B.length) {
      if (A[i] === B[j] || drop === 0 || A[i + 1] !== B[j]) { m.set(String(i), String(j)); i++; j++ } else { i++; drop-- } // 안 맞고 다음 것이 맞으면 이것을 지운 것으로
    }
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
    if (lost.length) { const text = `상자를 지워 그 상자를 가리킨 섬 정책을 풀었어요: ${lost.join(' · ')} — 나머지는 번호를 당겨 그대로`; for (const f of listeners) f(t.id, text) }
    changed = true
    return { ...t, pd: np }
  })
  return changed ? out : (next as T[])
}
