'use strict';
// SPEED-PAR-01 프로그램별 동시 부름을 짓는 곳(connections.cjs 크기 상한 때문에 따로) · DESIGN-VERIFY-01·02: 부름마다 '앱이 다시 확인' 함수를 줌 —
// TD = 보이는 그림 재기(td-measure.cjs) · Max = 패치 구조 확인(max-verify.cjs).
const verifiers = (hub) => ({
  measure: (checks) => require('./td-measure.cjs').tdMeasure(hub, checks),
  maxCheck: (checks) => require('./max-verify.cjs').maxVerifyDesign(hub, checks),
});
function makeParts({ hub, aiMcpCli, STOPPED_TEXT, attachFor = null, ...cli }) {
  return require('./ai-parallel.cjs').createParts({
    runner: (st) => require('./cli-run.cjs').createCliRun({ ...cli, STOPPED_TEXT, stops: st, aiMcpCli }),
    prepare: (o) => aiMcpCli.prepareParts(o),
    ...verifiers(hub),
    stoppedText: STOPPED_TEXT,
    attachFor, // ONE-AGENT-01: 붙인 파일을 프로그램 담당에게도
    onStart: () => require('./cw-bus-main.cjs').startBus(), // CW-BUS-01
  });
}
module.exports = { makeParts, verifiers };
