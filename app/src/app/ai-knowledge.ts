/** AI-EXT-01: 요청과 관련된 라이브러리 기록(원리·도구 — 판 다름·반례·등록 전 표시 그대로)만 짧게 AI 문맥에. 모델 호출 0 · 라이브러리는 읽기만 */
import { knowledgeLine } from '../loop/knowledge-search.ts'
import { libraryNow } from './library-hooks.ts'
export const knowledgeFor = (request: string): string => { const l = libraryNow(); return l ? knowledgeLine(request, { records: l.principles ?? [], skills: l.skills ?? [] }) : '' }
