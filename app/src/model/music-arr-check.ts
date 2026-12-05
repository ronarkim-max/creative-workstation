/** ARRANGE-01 편곡 칸 검사(model/music.ts musicProblems가 부름 — music.ts를 가져오지 않음: 순환 없음). 뜻·규칙은 model/music-arrange.ts 머리말 */
export const ARR_MAX_CLIPS = 1024
/** 클립 최소 길이(1/16음표) */
export const ARR_MIN_LEN = 240
/** 시간줄 끝 한계(약 26만 마디 — 정수 틱이 안전한 범위 안) */
export const ARR_MAX_TICK = 4_000_000_000

// ---------------------------------------------------------------- 검사
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isInt = (v: unknown): v is number => Number.isInteger(v)
const unknownKeys = (o: Record<string, unknown>, allowed: readonly string[], at: string, out: string[]) => { for (const k of Object.keys(o)) if (!allowed.includes(k)) out.push(`${at}: 모르는 칸 ${JSON.stringify(k).slice(0, 40)}`) }

/**
 * 트랙의 arr 칸 검사. claim = 작품 안 ID 겹침 검사(음악 검사와 같은 집합) · checkStep = 스텝 하나 검사(음악 검사의 것 — 클립 안 스텝도 같은 규칙·락 확인)
 * · checkMidi = MIDI 클립 검사(seqtypes의 것).
 */
export function arrProblems(lim: { maxSteps: number; divs: readonly string[] }, t: Record<string, unknown>, at: string, claim: (id: unknown, at: string) => void, checkStep: (s: unknown, at: string) => void, checkMidi: (c: unknown, at: string) => string[]): string[] {
  const out: string[] = []
  if (t.arr === undefined) return out
  if (!Array.isArray(t.arr) || t.arr.length > ARR_MAX_CLIPS) return [`${at}.arr: 클립 ${ARR_MAX_CLIPS}개까지`]
  const spans: [number, number][] = []
  t.arr.forEach((c: unknown, i: number) => {
    const cat = `${at}.arr[${i}]`
    if (!isRec(c)) { out.push(`${cat}: 객체가 아님`); return }
    unknownKeys(c, ['id', 'start', 'length', 'loop', 'from', 'name', 'steps', 'midi'], cat, out); claim(c.id, cat)
    const okStart = isInt(c.start) && c.start >= 0 && c.start <= ARR_MAX_TICK, okLen = isInt(c.length) && c.length >= ARR_MIN_LEN && c.length <= ARR_MAX_TICK
    if (!okStart) out.push(`${cat}.start: 0 이상 정수 틱`)
    if (!okLen) out.push(`${cat}.length: ${ARR_MIN_LEN} 이상 정수 틱`)
    if (okStart && okLen) spans.push([c.start as number, (c.start as number) + (c.length as number)])
    if (typeof c.loop !== 'boolean') out.push(`${cat}.loop: true/false`)
    if (c.from !== undefined && (!isInt(c.from) || c.from < 0 || c.from > ARR_MAX_TICK)) out.push(`${cat}.from: 0 이상 정수 틱`)
    if (c.name !== undefined && (typeof c.name !== 'string' || c.name.length > 80)) out.push(`${cat}.name: 80자까지`)
    if (c.steps !== undefined && c.midi !== undefined) out.push(`${cat}: steps와 midi는 하나만`)
    if (c.steps !== undefined) {
      const s = c.steps
      if (!isRec(s)) out.push(`${cat}.steps: 객체가 아님`)
      else {
        unknownKeys(s, ['length', 'div', 'steps'], `${cat}.steps`, out)
        if (!isInt(s.length) || s.length < 1 || s.length > lim.maxSteps) out.push(`${cat}.steps.length: 1..${lim.maxSteps}`)
        if (!lim.divs.includes(s.div as string)) out.push(`${cat}.steps.div: ${lim.divs.join(' ')}`)
        if (!Array.isArray(s.steps) || s.steps.length > lim.maxSteps) out.push(`${cat}.steps.steps: 최대 ${lim.maxSteps}칸`)
        else { if (isInt(s.length) && s.steps.length < s.length) out.push(`${cat}.steps.steps: 길이(${s.length})보다 짧음`); s.steps.forEach((x: unknown, j: number) => checkStep(x, `${cat}.steps.steps[${j}]`)) }
      }
    }
    if (c.midi !== undefined) out.push(...checkMidi(c.midi, `${cat}.midi`))
  })
  spans.sort((a, b) => a[0] - b[0])
  for (let i = 1; i < spans.length; i++) if (spans[i]![0] < spans[i - 1]![1]) { out.push(`${at}.arr: 클립이 겹침(${spans[i]![0]}틱)`); break }
  return out
}
export function loopProblems(v: unknown): string[] {
  if (v === undefined) return []
  if (!isRec(v) || Object.keys(v).sort().join() !== 'from,to' || !isInt(v.from) || !isInt(v.to) || v.from < 0 || v.to > ARR_MAX_TICK || v.to - v.from < ARR_MIN_LEN) return [`music.loop: from·to 정수 틱, 길이 ${ARR_MIN_LEN} 이상`]
  return []
}

