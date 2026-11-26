'use strict';
/**
 * 검토2 FX-03④(Codex 11-26): AI에게 돌려주는 도구 답 글을 `String(x).slice(0, 100000)`로 자르면 JSON이 깨지고 잘렸다는 표시도 없다.
 * clipText: 상한 안이면 그대로. 넘으면
 *  - JSON이면(객체·배열·글·숫자) → 온전한 JSON {...extra, truncated:{chars, limit, note}, head:"<앞부분 글>"} — extra = 소비자가 쓰는 칸(runId 등)을 맨 위에 따로
 *  - 글이면 → 앞부분 + 끝에 "[잘림: …]" 한 줄
 * 어느 쪽이든 결과 길이 ≤ limit. 뒤는 지어내지 말고 범위를 좁혀(artifact handle·focus·목록 일부) 다시 읽으라고 적음.
 */
const LIMIT = 100000;
/** 검토3 P2: 이보다 작은 상한은 받지 않음(안내 글·남길 칸이 늘 들어갈 자리) */
const CLIP_MIN = 1000;
/** 줄인 답에도 맨 위에 따로 남길 칸(runId·status 같은 것) — 글은 300자, 묶음은 1,500자까지 · 넘으면 그 칸은 omitted 표시 */
function keepTop(extra) {
  const out = {};
  for (const [k, v] of Object.entries(extra || {})) {
    if (v === undefined) continue;
    if (v === null || typeof v === 'number' || typeof v === 'boolean') out[k] = v;
    else if (typeof v === 'string') out[k] = v.length <= 300 ? v : `${v.slice(0, 300)}…(${v.length}자)`;
    else { const t = JSON.stringify(v); out[k] = t.length <= 1500 ? v : { omitted: { chars: t.length, note: '커서 뺌' } }; }
  }
  return out;
}
/**
 * clipText(text, limit, extra): 상한 안이면 그대로. 넘으면 — JSON(객체·배열·글·숫자 무엇이든 JSON.parse가 되면)은 온전한 JSON
 * {...extra(맨 위에 따로), truncated, head} · 그 밖 글은 앞부분 + "[잘림]". 결과 ≤ limit(limit ≥ CLIP_MIN).
 */
function clipText(x, limit = LIMIT, extra = null) {
  if (!(limit >= CLIP_MIN)) throw new RangeError(`clipText 상한 ${limit}자는 CLIP_MIN(${CLIP_MIN}자)보다 작아요 — 받지 않음`);
  const text = typeof x === 'string' ? x : String(x ?? '');
  if (text.length <= limit) return text;
  let json = false;
  try { JSON.parse(text); json = true; } catch { json = false; }
  const note = `답이 커서(${text.length}자 > ${limit}자) 앞부분만 실었어요 — 뒤는 지어내지 말고 범위를 좁혀(artifact handle·focus·일부만) 다시 읽어 주세요`;
  if (json) {
    // 검토4 P2: 남길 칸은 **직렬화 길이**로 limit/2 안에서만(긴 키·이스케이프 포함) — 못 넣은 칸은 수와(들어가는 만큼의) 이름으로 표시
    const all = keepTop(extra), half = Math.floor(limit / 2);
    let top = {};
    const skipped = [];
    for (const [k, v] of Object.entries(all)) { if (JSON.stringify({ ...top, [k]: v }).length + 120 > half) skipped.push(k); else top[k] = v; }
    if (skipped.length) {
      const keys = [];
      for (const k of skipped) if (JSON.stringify({ ...top, keepOmitted: { count: skipped.length, keys: [...keys, k], note: '남길 칸이 커서 뺌' } }).length <= half) keys.push(k);
      top = { ...top, keepOmitted: { count: skipped.length, keys, note: '남길 칸이 커서 뺌' } };
    }
    const trunc = { chars: text.length, limit, note: `${note} · head는 원래 JSON 글의 앞부분(그 자체로는 JSON이 아님)` };
    let k = Math.max(0, limit - 600 - JSON.stringify(top).length);
    for (;;) {
      const out = JSON.stringify({ ...top, truncated: trunc, head: text.slice(0, k) });
      if (out.length <= limit) return out;
      if (k <= 0) { const o = JSON.stringify({ ...top, truncated: { chars: text.length, limit, note } }); return o.length <= limit ? o : JSON.stringify({ truncated: { chars: text.length, limit, note: '답이 커서 싣지 못했어요 — 지어내지 마세요' } }); }
      k = Math.floor(k * Math.min(0.98, limit / out.length));
    }
  }
  const tail = `\n…[잘림: ${note}]`;
  return text.slice(0, Math.max(0, limit - tail.length)) + tail;
}
module.exports = { clipText, LIMIT, CLIP_MIN };
