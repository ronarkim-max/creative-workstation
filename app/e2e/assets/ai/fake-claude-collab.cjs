#!/usr/bin/env node
'use strict';
/**
 * DEMO-03(e2e/demos-real.spec.ts)용 가짜 Claude Code CLI — 진짜 Claude가 아님(등급: 모델 답만 가짜).
 * 앱이 표준 입력으로 준 요청({"instruction", "parameters"[]})에서 받은 대상만 골라 값 제안 하나를 낸다(앱이 받지 않은 대상은 검사가 거절하므로 받은 것만):
 * Coupling → 0.9(입자가 모임) · Noise → 0.05(덜 흩어짐). 나머지 앱·검사·채택·실행 취소는 진짜.
 */
const fs = require('node:fs');
let input = '';
process.stdin.on('data', (d) => { input += d; });
process.stdin.on('end', () => {
  const at = input.indexOf('{"instruction"');
  let params = [];
  try { params = JSON.parse(input.slice(at, input.lastIndexOf('}') + 1)).parameters; } catch { /* 아래에서 빈 답 */ }
  const want = { coupling: 0.9, noise: 0.05 };
  const changes = params.filter((p) => p.paramId in want).map((p) => ({ nodeId: p.nodeId, paramId: p.paramId, value: Math.min(p.max, Math.max(p.min, want[p.paramId])) }));
  if (process.env.CW_FAKE_CLI_LOG) fs.appendFileSync(process.env.CW_FAKE_CLI_LOG, `${JSON.stringify({ offered: params.map((p) => `${p.nodeId}/${p.paramId}`), changes })}\n`);
  process.stdout.write(JSON.stringify({ summary: '입자를 모으고 덜 흩어지게(가짜 답 — 시험)', changes }));
});
