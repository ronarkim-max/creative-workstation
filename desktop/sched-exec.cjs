'use strict';
/**
 * EXP-SAMPLE-SCHED-01(실험): Electron 메인 ↔ 오디오 실행기(Rust cw-sched-exec) 중계 — 메시지 v1(예약 요청 / 실행 결과) JSON 한 줄씩.
 * 받는 쪽마다 검사한다: 보내기 전 요청 검사(앱 app/src/loop/sched-msg.ts checkRequest와 같은 규칙 — 같은 견본 파일로 시험) · 받은 결과 검사(checkResult와 같은 규칙).
 * 시계 왕복(clock)으로 실행기의 지금 샘플을 묻고, 그 왕복 시간(IPC 지연)을 잰다 — 앞당겨 보내야 할 여유를 정하는 근거.
 * 아직 main.cjs·preload에 잇지 않음(제품 기본 경로 전환은 비교 뒤 사용자 결정). 실행 파일이 없으면 start가 이유와 함께 실패.
 */
const { spawn } = require('node:child_process');
const fs = require('node:fs');

const STATUSES = ['applied', 'deferred-applied', 'cancelled', 'late-cancelled', 'duplicate', 'stale-epoch', 'stale-graph', 'rejected'];
const isObj = (x) => typeof x === 'object' && x !== null && !Array.isArray(x);
const nat = (x) => typeof x === 'number' && Number.isSafeInteger(x) && x >= 0;
const id = (x) => typeof x === 'string' && x.length > 0 && x.length <= 64;
const extra = (o, keys) => Object.keys(o).filter((k) => !keys.includes(k));

function checkRequest(x) {
  if (!isObj(x)) return 'not-object';
  if (x.v !== 1) return `schema-version: 모르는 판 ${String(x.v)}`;
  if (!id(x.requestId)) return 'requestId';
  if (!nat(x.graphVersion)) return 'graphVersion';
  if (!nat(x.clockEpoch)) return 'clockEpoch';
  if (x.kind === 'cancel') { const b = extra(x, ['v', 'kind', 'requestId', 'graphVersion', 'clockEpoch']); return b.length ? `unknown-field: ${b}` : null; }
  if (x.kind !== 'schedule') return 'kind';
  const b = extra(x, ['v', 'kind', 'requestId', 'graphVersion', 'clockEpoch', 'targetFrame', 'nodeId', 'change', 'late', 'boundaryFrames']); if (b.length) return `unknown-field: ${b}`;
  if (!nat(x.targetFrame)) return 'targetFrame: 0 이상의 정수';
  if (!id(x.nodeId)) return 'nodeId';
  const c = x.change;
  if (!isObj(c) || (c.param !== 'modRatio' && c.param !== 'index') || typeof c.value !== 'number' || !Number.isFinite(c.value) || extra(c, ['param', 'value']).length) return 'change';
  if (!['defer', 'cancel', 'asap'].includes(x.late)) return 'late: defer|cancel|asap 중 하나(TIME-01 — 명시적으로)';
  if (x.boundaryFrames !== undefined && !(nat(x.boundaryFrames) && x.boundaryFrames > 0)) return 'boundaryFrames';
  return null;
}
function checkResult(x) {
  if (!isObj(x)) return 'not-object';
  if (x.v !== 1) return `schema-version: 모르는 판 ${String(x.v)}`;
  const b = extra(x, ['v', 'requestId', 'graphVersion', 'clockEpoch', 'status', 'targetFrame', 'actualFrame', 'deferred', 'reason']); if (b.length) return `unknown-field: ${b}`;
  if (!id(x.requestId) || !nat(x.graphVersion) || !nat(x.clockEpoch) || !nat(x.targetFrame) || !nat(x.deferred)) return 'id·판·세대·목표·미룬 수';
  if (!STATUSES.includes(x.status)) return `status: 모르는 값 ${String(x.status)}`;
  if (!(x.actualFrame === null || nat(x.actualFrame))) return 'actualFrame';
  if (!(x.reason === null || typeof x.reason === 'string')) return 'reason';
  const applied = x.status === 'applied' || x.status === 'deferred-applied';
  if (applied !== (x.actualFrame !== null)) return '적용했으면 actualFrame이 있고, 적용 안 했으면 null';
  if (x.status === 'deferred-applied' && !(x.deferred > 0)) return 'deferred-applied면 미룬 수 ≥ 1';
  return null;
}

/** 실행기 시작. bin = cw-sched-exec 경로. onResult(결과) · onBad(이유, 줄) — 검사를 못 지난 줄은 버리지 않고 알림 */
function startSchedExec(bin, { args = ['--realtime'], onResult = () => {}, onBad = () => {} } = {}) {
  if (!bin || !fs.existsSync(bin)) throw new Error(`실행기 파일이 없어요: ${bin}`);
  const child = spawn(bin, args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  let buf = '', clockWait = [];
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (d) => {
    buf += d; let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line) continue;
      let x; try { x = JSON.parse(line); } catch { onBad('parse', line); continue; }
      if (x && x.kind === 'clock') { const w = clockWait.shift(); if (w) w(x); continue; }
      if (x && x.kind === 'exit') continue;
      const why = checkResult(x); if (why) onBad(why, line); else onResult(x);
    }
  });
  const write = (o) => { child.stdin.write(JSON.stringify(o) + '\n'); };
  return {
    child,
    /** 보내기 전 검사 — 틀리면 보내지 않고 이유 */
    send(req) { const why = checkRequest(req); if (why) return { ok: false, reason: why }; write(req); return { ok: true }; },
    /** 지금 세대·샘플 + 왕복 시간(ms) */
    clock() { const t0 = process.hrtime.bigint(); return new Promise((res) => { clockWait.push((c) => res({ ...c, rttMs: Number(process.hrtime.bigint() - t0) / 1e6 })); write({ kind: 'clock' }); }); },
    restart() { write({ kind: 'restart' }); },
    graph(n) { write({ kind: 'graph', graphVersion: n }); },
    close() { return new Promise((res) => { child.once('exit', (code) => res(code)); child.stdin.end(); setTimeout(() => { try { child.kill(); } catch { /* 이미 끝남 */ } }, 3000).unref(); }); },
  };
}

module.exports = { startSchedExec, checkRequest, checkResult };
