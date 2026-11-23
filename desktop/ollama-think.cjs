'use strict';
// 생각하는 모델(gpt-oss · deepseek-r1 · qwen3 생각판)은 Ollama가 먼저 "생각"을 내는데, 그것도 num_predict 예산을 써서
// 답(JSON)이 비는 일이 실제로 있었음(11-16 사용자 PC gpt-oss:20b — not-json 연속). 생각 정도를 낮추고(gpt-oss는 low,
// 나머지는 끔) 생각할 몫을 더 줌. 생각 글은 쓰지 않고 버림(답만 검사). 다른 모델은 그대로.
function thinkingOptions(model, numPredict) {
  const m = String(model || '').toLowerCase();
  if (/gpt-oss/.test(m)) return { think: 'low', options: { temperature: 0, num_predict: numPredict * 4 } };
  if (/deepseek-r1|qwen3(?!.*instruct)/.test(m)) return { think: false, options: { temperature: 0, num_predict: numPredict } };
  return { options: { temperature: 0, num_predict: numPredict } };
}
module.exports = { thinkingOptions };
