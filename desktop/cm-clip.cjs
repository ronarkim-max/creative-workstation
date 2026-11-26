'use strict';
/**
 * 검토2 FX-03④(Codex 11-26): AI에게 돌려주는 도구 답 글을 `String(x).slice(0, 100000)`로 자르면 JSON이 깨지고 잘렸다는 표시도 없다.
 * clipText: 상한 안이면 그대로. 넘으면
 *  - JSON이면 → 온전한 JSON {truncated:{chars, limit, note}, head:"<앞부분 글>"} (head는 원래 글의 앞부분 — 그 자체는 JSON이 아닐 수 있음을 note에 적음)
 *  - 글이면 → 앞부분 + 끝에 "[잘림: …]" 한 줄
 * 어느 쪽이든 결과 길이 ≤ limit. 뒤는 지어내지 말고 범위를 좁혀(artifact handle·focus·목록 일부) 다시 읽으라고 적음.
 */
const LIMIT = 100000;
function clipText(x, limit = LIMIT) {
  const text = typeof x === 'string' ? x : String(x ?? '');
  if (text.length <= limit) return text;
  let json = false;
  const t0 = text.trimStart()[0];
  if (t0 === '{' || t0 === '[') { try { JSON.parse(text); json = true; } catch { json = false; } }
  const note = `답이 커서(${text.length.toLocaleString('en')}자 > ${limit.toLocaleString('en')}자) 앞부분만 실었어요 — 뒤는 지어내지 말고 범위를 좁혀(artifact handle·focus·일부만) 다시 읽어 주세요`;
  if (json) {
    let k = limit - 600;
    for (;;) {
      const out = JSON.stringify({ truncated: { chars: text.length, limit, note: `${note} · head는 원래 JSON 글의 앞부분(그 자체로는 JSON이 아님)` }, head: text.slice(0, k) });
      if (out.length <= limit || k <= 0) return out.length <= limit ? out : JSON.stringify({ truncated: { chars: text.length, limit, note } });
      k = Math.floor(k * Math.min(0.98, limit / out.length));
    }
  }
  const tail = `\n…[잘림: ${note}]`;
  return text.slice(0, Math.max(0, limit - tail.length)) + tail;
}
module.exports = { clipText, LIMIT };
