/**
 * D1 검토 E6(명세 00 구현 계약 "사람 · AI · MCP · Code Mode 동일한 구조 편집"): 평평한 FUDI 글만 아는 AI·MCP·다리·Code Mode 길이
 * .pd 정본 트랙도 고치게 한다. 도구에게는 정본 맨 위 캔버스를 평평한 글로 보이고(pdRootView), 돌려받은 글의 차이를 D1 변경 연산으로 정본에(pdApplyRootFlat).
 * 정본이 없는 트랙은 예전 그대로(패치 글 = 정본). 하위 캔버스 안 편집은 Pd 구조 칸·정본 글(.pd)로 — 도구가 .pd 글 전체를 주면 정본 교체(명시적).
 */
import { parsePd, pdApplyRootFlat, pdRootView } from '../model/pd-record.ts'
import { withSource, type PdStore } from '../model/pd-defs.ts'

/** 도구가 읽을 글 */
export const aiPdText = (pd: PdStore): string => (pd.source !== undefined ? pdRootView(pd.source, pd.use ?? {}) : pd.patch)
/** 도구가 돌려준 글 → 새 저장 꼴(view = 도구가 읽은 글). .pd 파일 꼴이면 정본 바꾸기 */
export function aiPdApply(pd: PdStore, view: string, next: string): { ok: true; store: PdStore } | { ok: false; why: string } {
  if (pd.source === undefined) return { ok: true, store: { ...pd, patch: next } }
  if (parsePd(next).file) return withSource(pd, next)
  const r = pdApplyRootFlat(pd.source, view, next, pd.use ?? {})
  return r.ok ? withSource(pd, r.text) : { ok: false, why: `Pd 정본: ${r.why}` }
}
/** 도구가 구조를 물을 글(정본 트랙이면 그 차이를 정본에 넣어 본 실행 글 — 하위 패치 입출구까지 진짜) */
export function aiPdProbeText(pd: PdStore | undefined, text: string): string {
  if (!pd || pd.source === undefined) return text
  const view = aiPdText(pd)
  if (text === view) return pd.patch
  const r = aiPdApply(pd, view, text)
  return r.ok ? r.store.patch : text
}
