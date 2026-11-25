'use strict';
/**
 * PD-MCP-PORT-01 Code Mode(가이드 7절): AI가 작은 JS 스크립트를 보내면 격리된 문맥(node:vm)에서 돌려 **연산 목록**을 만들고,
 * 그 목록을 MCP 도구와 같은 백엔드(patch-control.cjs runTx)에 한 번에 넘긴다. 객체 100개·연결 100개 = 도구 부름 1번. 결과는 요약만.
 * 스크립트가 쓰는 것(엔진 중립): obj(text, x?, y?, {canvas,id}) · msg(text, …) · floatatom(x?, y?) · comment(text, …) → id(글)
 *   connect(a, outlet, b, inlet) · disconnect(…) · del(ref) · move(ref, x, y) · edit(ref, text) · send(receiver, ...atoms) · dsp(on)
 *   graph(읽기 전용 지금 구조 사본) · range(n) · Math.
 * 격리(ASSUMPTION PD-CODE-ISO): 두 겹. (1) node:vm 새 문맥 — require·process·import·타이머 없음, 시간 제한(기본 2초), 연산 2만 개 상한.
 *   (2) opsFromCodeIsolated: 그 vm을 **따로 프로세스**(node --permission: 파일 쓰기·읽기(이 파일만 읽기)·자식 프로세스·worker 막힘,
 *   메모리 128MB, 시간 넘으면 죽임)에서 돌린다. vm만으로는 보안 경계가 아니라서(호스트 함수로 탈출 가능) 바깥 프로세스가 경계다.
 *   남은 틈: Node 22 권한 모델은 네트워크를 막지 않는다 — 스크립트는 사용자의 구독 AI(Claude Code·Codex)가 쓴 것만 받는다(한계 문서).
 *   결과는 연산 목록(데이터)뿐이고 엔진에 닿는 것은 사전 검사를 거친 연산뿐.
 */
const vm = require('node:vm');

function opsFromCode(code, ctx = {}) {
  if (typeof code !== 'string' || code.length > 200000) return { error: 'code(글, 20만 자까지)' };
  const ops = []; let n = 0; const LIMIT = ctx.maxOps ?? 20000;
  const push = (op) => { if (ops.length >= LIMIT) throw new Error(`연산 ${LIMIT}개 넘음`); ops.push(op); };
  const mk = (kind) => (text, x, y, o = {}) => {
    const id = o.id ?? `c${n++}`;
    push({ op: 'create', kind, ...(kind === 'floatatom' ? {} : { text: String(text) }), ...(Number.isInteger(x) ? { x } : {}), ...(Number.isInteger(y) ? { y } : {}), ...(o.canvas ? { canvas: o.canvas } : {}), id });
    return id;
  };
  const opt = (o) => (o && o.canvas ? { canvas: o.canvas } : {});
  const api = {
    obj: mk('obj'), msg: mk('msg'), comment: mk('text'),
    floatatom: (x, y, o = {}) => mk('floatatom')('', x, y, o),
    connect: (a, outlet, b, inlet, o) => push({ op: 'connect', from: a, outlet: outlet ?? 0, to: b, inlet: inlet ?? 0, ...opt(o) }),
    disconnect: (a, outlet, b, inlet, o) => push({ op: 'disconnect', from: a, outlet: outlet ?? 0, to: b, inlet: inlet ?? 0, ...opt(o) }),
    del: (ref, o) => push({ op: 'delete', ref, ...opt(o) }),
    move: (ref, x, y, o) => push({ op: 'move', ref, x, y, ...opt(o) }),
    edit: (ref, text, o) => push({ op: 'edit', ref, text: String(text), ...opt(o) }),
    send: (receiver, ...atoms) => push({ op: 'send', receiver, atoms }),
    dsp: (on) => push({ op: 'dsp', on: !!on }),
    range: (k) => Array.from({ length: Math.max(0, Math.min(100000, k | 0)) }, (_, i) => i),
    graph: JSON.parse(JSON.stringify(ctx.graph ?? null)),
  };
  const sandbox = vm.createContext({ ...api }, { codeGeneration: { strings: false, wasm: false } });
  try {
    new vm.Script(`"use strict";(function(){${code}\n})()`, { filename: 'pd-code-mode.js' }).runInContext(sandbox, { timeout: ctx.timeoutMs ?? 2000 });
  } catch (e) { return { error: `스크립트: ${String(e && e.message || e).slice(0, 300)}`, ops: ops.length }; }
  return { ops };
}

/** 따로 프로세스에서(위 (2)). 돌려줌 Promise<{ops}|{error}> */
function opsFromCodeIsolated(code, ctx = {}) {
  const { spawn } = require('node:child_process');
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['--permission', `--allow-fs-read=${__filename}`, '--max-old-space-size=128', __filename, '--run'], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } }); // 앱(Electron) 안에서 부르면 Electron이 Node로 돎
    let out = ''; let err = '';
    const kill = setTimeout(() => { child.kill('SIGKILL'); }, (ctx.timeoutMs ?? 2000) + 3000);
    child.stdout.on('data', (d) => { out += d; if (out.length > 64e6) child.kill('SIGKILL'); });
    child.stderr.on('data', (d) => { err += d; });
    child.on('close', (codeNo) => { clearTimeout(kill); try { resolve(JSON.parse(out)); } catch { resolve({ error: `격리 실행 실패(${codeNo}) ${err.slice(0, 200)}` }); } });
    child.stdin.end(JSON.stringify({ code, graph: ctx.graph ?? null, timeoutMs: ctx.timeoutMs, maxOps: ctx.maxOps }));
  });
}

if (require.main === module && process.argv[2] === '--run') {
  let inp = ''; process.stdin.on('data', (d) => { inp += d; }); process.stdin.on('end', () => {
    let r; try { const q = JSON.parse(inp); r = opsFromCode(q.code, q); } catch (e) { r = { error: String(e.message || e) }; }
    process.stdout.write(JSON.stringify(r));
  });
}

module.exports = { opsFromCode, opsFromCodeIsolated };
