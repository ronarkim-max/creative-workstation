/**
 * RT-TDR-01 실시간 길 사다리(지금 길 → 안전 길(P43 방식) → 스튜디오 빛)의 **내려가는 규칙** — blend-gl.ts가 씀(GL 없는 순수 상태 · 단위 시험).
 * PC P45: 장 IV에서 문맥을 한 번 잃었는데 스튜디오 빛까지 두 단 내려감 + 머리글엔 "GPU 문맥 잃음(다시 열었음)"만. 까닭(코드로 확인):
 *  Chromium은 GPU 프로세스가 죽어도 **지금 JS 일 안에서는 isContextLost()가 false**(잃음 알림은 새 일로 미뤄 옴) — 그동안 동기 GL 부름
 *  (getShaderParameter · readPixels)은 실패/0을 돌려줌 → 예전 길은 그 장에서 ① 셰이더 못 만듦(기록 빈칸) 또는 빈 화면으로 한 단, ② 다음 길 셰이더도 못 만들어 또 한 단
 *  → 스튜디오 · rt가 null이라 잃음 알림 때 앞 글을 맨 "GPU 문맥 잃음(다시 여는 중)"으로 덮음.
 * 규칙: ① 잃음 한 번 = 그때 길에서 **한 단**(지금 → 안전 · 안전 → 스튜디오 · 스튜디오는 그대로) ② 잃음일 수 있는 실패(빈 화면 · 그리기 예외 ·
 *  기록 없는 셰이더 실패)는 바로 내리지 않고 잠깐(CONFIRM_MS) 뒤 문맥이 멀쩡할 때만 한 단 — 그사이 잃음 알림이 오면 잃음 한 번으로만 셈 ③ 기록 있는 셰이더 실패는 바로 한 단.
 */
import { rtDiag, type RtMode } from './blend-rt-debug.ts'

export const RT_MODE_KO: Record<RtMode, string> = { full: '실시간 길', safe: '안전 길(P43 방식)', studio: '스튜디오 빛' }

export const CONFIRM_MS = 80
const NEXT: Record<RtMode, RtMode> = { full: 'safe', safe: 'studio', studio: 'studio' }
/** 셰이더 실패 글이 진짜 컴파일 기록을 담았나(문맥을 잃으면 기록이 비어 "셰이더 컴파일 실패"만 남음) */
export const sureCompileError = (why: string) => !!why && !/^(셰이더 (컴파일|연결) 실패|GPU 문맥 잃음.*|까닭 모름)$/.test(why.trim())

export interface Ladder {
  readonly mode: RtMode; readonly issue: string | null; readonly lost: boolean; readonly pending: boolean
  /** 실패: sure = 바로 한 단 · 아니면 확인 뒤(then = 내려간 뒤 다시 만들고 그림) */ fail(why: string, sure: boolean, then?: () => void): boolean
  /** 문맥 잃음 알림(scene = 장면 빛 길을 쓰던 중) */ onLost(scene: boolean): void
  onRestored(): void
  /** 내려가지 않는 알림(예 GL 오류 — 그림은 나옴): 까닭 글이 비었을 때만 */ note(t: string): void
  /** 처음부터(시험 설정이 바뀜) */ reset(start: RtMode): void
}
export function createLadder(start: RtMode, env: { isLost(): boolean; later(f: () => void, ms: number): unknown; cancel(h: unknown): void }): Ladder {
  let mode = start, issue: string | null = null, lost = false, timer: unknown = null
  const down = (why: string) => {
    const from = mode; mode = NEXT[mode]
    issue = from === mode ? `${RT_MODE_KO[from]} ${why}` : `${RT_MODE_KO[from]} ${why} → ${RT_MODE_KO[mode]}으로 그림`
    rtDiag.mode = mode; rtDiag.downs.push(issue); if (rtDiag.downs.length > 12) rtDiag.downs.shift()
    console.warn('RT-TDR-01', issue)
  }
  const suffix = () => (rtDiag.lost > 1 ? ` · 문맥 잃음 ${rtDiag.lost}번` : '')
  rtDiag.mode = mode
  return {
    get mode() { return mode }, get issue() { return issue }, get lost() { return lost }, get pending() { return timer !== null },
    fail(why, sure, then) {
      if (lost || timer !== null || mode === 'studio') return false
      if (sure && !env.isLost()) { down(why); return true }
      timer = env.later(() => { timer = null; if (lost || env.isLost()) return; down(why); then?.() }, CONFIRM_MS)
      return false
    },
    onLost(scene) {
      if (lost) return
      lost = true; if (timer !== null) { env.cancel(timer); timer = null }
      rtDiag.lost++; rtDiag.lostMode = mode
      if (scene && mode !== 'studio') down(`그리는 중 GPU 문맥 잃음(다시 여는 중)${suffix()}`)
      else issue = `${mode === 'studio' && scene ? `${RT_MODE_KO.studio} 그리는 중 ` : ''}GPU 문맥 잃음(다시 여는 중)${suffix()}`
    },
    onRestored() { lost = false; rtDiag.restored++; if (issue?.includes('(다시 여는 중)')) issue = issue.replace('(다시 여는 중)', '(다시 열었음)') },
    note(t) { if (!issue) issue = t },
    reset(s) { if (timer !== null) { env.cancel(timer); timer = null } mode = s; issue = null; rtDiag.mode = s },
  }
}
