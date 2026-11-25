/** AI-EXT-01: 요청과 관련된 라이브러리 기록(원리·도구 — 판 다름·미확인·적용 조건·반례·등록 전 표시 그대로)만 짧게 AI 문맥에. 모델 호출 0 · 라이브러리는 읽기만 */
import { knowledgeLine, type KnowEnv } from '../loop/knowledge-search.ts'
import type { SourceApp } from '../loop/blend-toe-knowledge.ts'
import { libraryNow } from './library-hooks.ts'

/**
 * 지금 이 실행에서 **실제로 관측한** 프로그램 판(검토 항목 6 · 11-26). 관측한 곳만 적는다 — 추측해서 채우지 않음(없으면 기록 검색이 '지금 판 미확인'으로 표시).
 * 지금 관측하는 곳: 내장 Blender 상태(blend-example.ts — 데스크톱 관리자가 알려 준 blenderVersion). Max·TD 판은 앱이 아직 관측하지 않음 → 늘 미확인.
 */
const observed: Partial<Record<SourceApp, string>> = {}
export function noteObservedVersion(app: SourceApp, version: string | null | undefined): void {
  if (version) observed[app] = version; else delete observed[app]
}
export const observedEnv = (): KnowEnv => ({ appVersions: { ...observed } })

export const knowledgeFor = (request: string, env: KnowEnv = observedEnv()): string => {
  const l = libraryNow(); return l ? knowledgeLine(request, { records: l.principles ?? [], skills: l.skills ?? [] }, env) : ''
}
