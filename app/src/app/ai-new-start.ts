/**
 * 시작 카드 "AI에게 새 작품 만들게 하기"의 요청 하나(App.tsx beginAINew에서 나눔 — 파일 크기 상한).
 * REF-ATTACH-01(#111): 글만 요청은 예전 글 그대로. 참고 자료가 있으면 그 근거(파일에서 읽은 값·출처, 빠진 자료 이유)를 글에 붙이고 refs도 그대로 실어
 * 계획 갈래(C)가 근거 → 노드·값·연결과 미리보기 '무엇이 어디에'에 쓴다.
 */
import { evidenceDigest, type AnalyzedRef } from '../loop/ref-evidence.ts'

/** request: 사람이 쓴 요청 그대로 — 계획 갈래(C)가 지시("영상 4~10초의 떨림은 리듬에")를 이 글에서 읽음(앞말·근거 글이 섞인 text가 아니라) */
export interface AINewPlan { id: number; text: string; request?: string; refs?: AnalyzedRef[] }

/** 데스크톱 다리가 받는 지시 글 상한(desktop/connections.cjs askLocalAIPlan instruction 2000자) — 넘으면 요청이 거절됨 */
export const AI_INSTRUCTION_MAX = 2000

export const AI_NEW_LEAD = '빈 작품이에요(Result 노드만 있음). 노드 목록에서 골라 실제 소리와 그림(3D 형태·입자)이 나오는 작품을 처음부터 지어 주세요 — 노드를 더하고, 이어서 node-result의 audio·image에 닿게 하고, 필요하면 식으로 법칙을 쓰세요.'

export function aiNewPlan(request: string, refs: readonly AnalyzedRef[] = [], id = Date.now()): AINewPlan {
  const base = `${AI_NEW_LEAD} 요청: ${request}`
  if (!refs.length) return { id, text: base }
  const head = `${base}\n참고 자료는 graph.refs(howToUse대로 uses에 근거 id를 적기 — 숫자는 앱이 넣음). 참고 자료에서 읽은 근거(파일에서 잰 값 · 원본 구조 · 추정을 구분 — 자료 이름은 사진 1·영상 1·프로젝트 1처럼 요청과 같음):\n`
  // 근거 글은 다리 상한 안에서 줄임(자세한 근거는 refs로 — 계획 갈래가 graph 쪽으로 실을 수 있음)
  // 자료마다 같은 몫 — 앞 자료(근거가 많은 영상)가 상한을 다 써서 뒤 자료가 통째로 빠지지 않게
  const room = Math.max(200, AI_INSTRUCTION_MAX - head.length - 20), share = Math.max(120, Math.floor(room / refs.length) - 1)
  const body = refs.map((r) => evidenceDigest([r], share)).join('\n')
  return { id, text: head + (body.length > room ? body.slice(0, room) : body), request, refs: [...refs] }
}
