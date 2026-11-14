/**
 * PD-12 GAP-024 가벼운 미리보기(인터뷰 원문 94줄: "가벼운 미리보기: 무엇을 고품질로, 무엇을 가볍게 볼지 그때그때 설정. 예: 영상 고칠 땐 영상이 고품질,
 * 음악 고칠 땐 음악이 고품질. (공연·전시·내보내기는 원래 품질)" · 91줄: "작품 품질은 낮추지 않으면서 작업은 가볍게").
 *
 * 결과 화면 바퀴가 읽는 문서에만 상한을 씌운다 — **작품 파일·실행 취소·소리 내보내기(WAV)·다시 돌리기 시험은 원래 값 그대로**.
 *  - 3D 가볍게: 3D 형태 detail(1..5)을 3까지(꼭짓점 수가 단계마다 4배)
 *  - 입자 가볍게: 입자 개수를 1/3로(최소 60)
 *  - 소리는 늘 원래 품질(이미 가벼움 — 가볍게 할 이유가 없음)
 * 정직: 가볍게 보는 동안 결과의 값(입자 정렬도·표면 출렁임)도 조금 달라질 수 있다 → 상태 글로 늘 보여 주고, 그 사이 잡은 것은 가벼운 값이라고 알린다.
 * 이 컴퓨터에만 기억(작품마다가 아님 — 작업 환경 설정).
 */
import type { Project } from '../model/types.ts'
import { isSimNode } from '../loop/particles.ts'
import { isFormNode } from '../loop/form3d.ts'

export interface PreviewQuality { d3: 'full' | 'light'; particles: 'full' | 'light' }
const KEY = 'cw.preview.v1'
let current: PreviewQuality = (() => { try { const v = JSON.parse(window.localStorage.getItem(KEY) ?? '{}') as Partial<PreviewQuality>; return { d3: v.d3 === 'light' ? 'light' : 'full', particles: v.particles === 'light' ? 'light' : 'full' } } catch { return { d3: 'full', particles: 'full' } } })()
const subs = new Set<() => void>()
export const previewQuality = {
  get: () => current,
  set(next: PreviewQuality) { current = next; try { window.localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* 저장 못 해도 이번 실행은 그대로 */ } subs.forEach((f) => f()) },
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
  /** 가볍게 보는 중인가(상태 글·잡기 알림용) */
  light: () => current.d3 === 'light' || current.particles === 'light',
  label(): string { const parts = [current.d3 === 'light' ? '3D' : '', current.particles === 'light' ? '입자' : ''].filter(Boolean); return parts.length ? `가벼운 미리보기: ${parts.join('·')} — 작품·내보내기는 원래 품질` : '' },
}

/** 결과 화면용 문서(상한 씌움). 바뀐 것이 없으면 같은 문서를 돌려준다 */
export function previewProject(p: Project, q: PreviewQuality = current): Project {
  if (q.d3 === 'full' && q.particles === 'full') return p
  let nodes: Project['composition']['nodes'] | null = null
  for (const id of p.composition.nodeOrder) {
    const n = p.composition.nodes[id]!
    const cap = q.d3 === 'light' && isFormNode(n) ? { id: 'detail', f: (v: number) => Math.min(v, 3) }
      : q.particles === 'light' && isSimNode(n) ? { id: 'count', f: (v: number) => Math.max(Math.min(v, 60), Math.round(v / 3)) } : null
    if (!cap) continue
    const q0 = n.params.find((x) => x.id === cap.id)
    if (!q0 || cap.f(q0.base) === q0.base) continue
    nodes ??= { ...p.composition.nodes }
    nodes[id] = { ...n, params: n.params.map((x) => (x.id === cap.id ? { ...x, base: cap.f(x.base) } : x)) }
  }
  return nodes ? { ...p, composition: { ...p.composition, nodes } } : p
}
