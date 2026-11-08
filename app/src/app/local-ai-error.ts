/** AI-ERR-TEXT(real-app 2026-11-07): Electron이 붙이는 "Error invoking remote method 'cw:…': Error:" 같은 개발용 글을 떼고,
 *  로컬 AI가 꺼져 있는 흔한 경우는 무엇을 하면 되는지 말한다. 원래 글은 뒤에 남겨 둔다(정확한 원인 확인용). */
import { aiName } from './ai-name.ts'

export function localAIError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '')
  const text = raw.replace(/^Error invoking remote method '[^']*':\s*/, '').replace(/^(Error:\s*)+/, '')
  if (/ECONNREFUSED|Local AI unavailable/.test(text)) return `로컬 AI(Ollama)가 켜져 있지 않아 연결하지 못했어요 · Ollama를 켠 뒤 다시 눌러 주세요 (${text})`
  return `${aiName()}: ${text || '응답 실패'}`
}
