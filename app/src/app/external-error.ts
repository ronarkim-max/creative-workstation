/** EXT-ERR-TEXT(real-app 2026-11-12, Windows 실행본): 외부 연결 실패 글에서 Electron이 붙이는
 *  "Error invoking remote method 'cw:…': Error:" 개발용 글을 떼고, 상대가 대답하지 않은 흔한 경우는
 *  무엇을 하면 되는지 말한다. 원래 글은 뒤에 남겨 둔다(정확한 원인 확인용). */
export function externalError(error: unknown, program: string): string {
  const raw = error instanceof Error ? error.message : typeof error === 'string' ? error : ''
  const text = raw.replace(/^Error invoking remote method '[^']*':\s*/, '').replace(/^(Error:\s*)+/, '')
  if (/did not reply|ECONNREFUSED/i.test(text)) return `연결 실패 · ${program}가 대답하지 않았어요 — ${program}에서 전용 수신 예제를 연 뒤 다시 눌러 주세요 (${text})`
  // OSC는 답을 기다리지 않는다 — "send … timed out"은 이 컴퓨터가 보내기를 못 끝낸 것(상대 탓이 아님)
  if (/send .*timed out/i.test(text)) return `연결 실패 · 이 컴퓨터에서 ${program} 쪽으로 보내지 못했어요 (${text})`
  return `연결 실패 · ${text || '응답을 받지 못했습니다.'}`
}
