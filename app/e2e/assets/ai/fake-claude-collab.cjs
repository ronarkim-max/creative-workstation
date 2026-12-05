#!/usr/bin/env node
'use strict';
/**
 * DEMO-03(e2e/demos-real.spec.ts)용 가짜 Claude Code CLI — 진짜 Claude가 아님(등급: 모델 답만 가짜).
 * 앱이 표준 입력으로 준 요청({"instruction", "parameters"[]})에서 받은 대상만 골라 값 제안 하나를 낸다(앱이 받지 않은 대상은 검사가 거절하므로 받은 것만):
 * Coupling → 0.9(입자가 모임) · Noise → 0.05(덜 흩어짐). 나머지 앱·검사·채택·실행 취소는 진짜.
 * 12-04(D6 부분 채택): 구조 제안 요청({"instruction", "graph"} — AI 칸 '구조 제안 받기')에는 식 소리 둘(노드 추가 + 결과 소리에 잇기 × 2)을 낸다.
 *   잇기는 그 노드 추가에 기대므로, 사람이 잇기만 고르면 앱이 '같이 고르기'를 묻고 · 남은 후보는 나중에 다시 열어 채택한다(앱이 판단 — 여기는 답만).
 */
const fs = require('node:fs');
let input = '';
process.stdin.on('data', (d) => { input += d; });
process.stdin.on('end', () => {
  const at = input.indexOf('{"instruction"');
  let params = [], req = null;
  try { req = JSON.parse(input.slice(at, input.lastIndexOf('}') + 1)); params = req.parameters || []; } catch { /* 아래에서 빈 답 */ }
  if (req && req.graph) {
    const steps = [
      { add: 'expr-voice', as: 'shine', label: '반짝임(식 소리)', code: '0.04 * sin(2 * pi * 880 * t) * (0.5 + 0.5 * sin(2 * pi * 0.5 * t))' },
      { connect: { from: '$shine.out', to: 'node-result.audio' } },
      { add: 'expr-voice', as: 'floor', label: '낮은 바닥(식 소리)', code: '0.06 * sin(2 * pi * 55 * t)' },
      { connect: { from: '$floor.out', to: 'node-result.audio' } },
    ];
    if (process.env.CW_FAKE_CLI_LOG) fs.appendFileSync(process.env.CW_FAKE_CLI_LOG, `${JSON.stringify({ plan: steps.length, feedback: !!req.problemsWithYourLastAnswer })}\n`);
    process.stdout.write(JSON.stringify({ summary: '입자 소리 위에 반짝임과 낮은 바닥 두 겹(가짜 답 — 시험)', steps }));
    return;
  }
  const want = { coupling: 0.9, noise: 0.05 };
  const changes = params.filter((p) => p.paramId in want).map((p) => ({ nodeId: p.nodeId, paramId: p.paramId, value: Math.min(p.max, Math.max(p.min, want[p.paramId])) }));
  if (process.env.CW_FAKE_CLI_LOG) fs.appendFileSync(process.env.CW_FAKE_CLI_LOG, `${JSON.stringify({ offered: params.map((p) => `${p.nodeId}/${p.paramId}`), changes })}\n`);
  process.stdout.write(JSON.stringify({ summary: '입자를 모으고 덜 흩어지게(가짜 답 — 시험)', changes }));
});
