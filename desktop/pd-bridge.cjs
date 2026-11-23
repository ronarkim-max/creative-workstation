'use strict';
/**
 * PD-LITE-01 — 앱 안 Pure Data로 가는 FUDI 다리(사용자 11-19 22:13 "퓨어 데이터에 MCP도 있거든. MCP도 다운로드를 하고, 그렇게 해서 AI가 퓨어 데이터를 자유자재로 조정할 수 있게").
 *
 * 설치한 Pd MCP(jfboisvenue/pd-mcp-server, MIT)는 FUDI를 TCP로 Pd의 [netreceive 3000](mcp_host.pd)에 보낸다.
 * 앱 안 Pd(libpd wasm, 음악 처리기 안)에는 소켓이 없으므로 이 다리가 127.0.0.1:3000에서 그 말을 받아 화면(renderer)으로 넘기고,
 * 화면이 Pd 트랙의 패치(작품 문서 — 실행 취소 한 칸)와 소리 처리기에 같이 반영한다. 그래서 같은 MCP 서버를 고치지 않고 앱 안 Pd를 짓는다.
 *
 * 정책(믿지 않는 입력):
 *  - 127.0.0.1에서만 듣고, **AI 부름 동안만** 연다(open/close — AI-MCP-01 prepare/finish). 늘 열어 두지 않음(ASSUMPTION PD-BRIDGE-WINDOW).
 *  - 받는 문장 앞 낱말: obj·msg·floatatom·symbolatom·listbox·text·connect·disconnect·clear·coords + mcp_host.pd의 __dsp·__send. 그 밖은 버리고 센다.
 *  - ASCII 글만, 문장 하나 4000자·한 연결 1 MiB까지. 앱 안 Pd는 파일·소켓·프로그램을 못 쓰는 wasm 안이라 상자를 만들어도 앱 밖에 닿지 않는다.
 *  - 쓰는 곳 = Pd 트랙의 pd-canvas 하나(own). 사람 패치는 이 다리로 안 옴.
 */
const net = require('node:net');

const PORT = 3000;
const HEADS = new Set(['obj', 'msg', 'floatatom', 'symbolatom', 'listbox', 'text', 'connect', 'disconnect', 'clear', 'coords', '__dsp', '__send']);
const MAX_STATEMENT = 4000;
const MAX_CONN = 1 << 20;

/** 탈출하지 않은 ';'에서 문장을 끊음. 돌려줌: { done: 끝난 문장들, rest: 남은 글 } */
function splitFudi(text) {
  const done = []; let cur = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\' && i + 1 < text.length) { cur += c + text[i + 1]; i++; continue; }
    if (c === '\\') { cur += c; continue; } // 끝의 홀로 남은 역슬래시는 다음 조각과 이어질 수 있음
    if (c === ';') { const s = cur.trim(); if (s) done.push(s); cur = ''; continue; }
    cur += c;
  }
  return { done, rest: cur };
}
/** 문장 하나 검사 → 이유(괜찮으면 '') */
function statementProblem(s) {
  if (s.length > MAX_STATEMENT) return 'too long';
  if (/[^\x09\x0a\x0d\x20-\x7e]/.test(s)) return 'ASCII only'; // oxlint-disable-line no-control-regex
  const head = s.split(/\s+/)[0];
  if (!HEADS.has(head)) return `head ${head.slice(0, 20)} not allowed`;
  if ((head === 'connect' || head === 'disconnect') && !/^(dis)?connect \d{1,5} \d{1,3} \d{1,5} \d{1,3}$/.test(s.replace(/\s+/g, ' '))) return 'connect a outlet b inlet';
  if (head === '__send' && !/^__send [A-Za-z0-9_.~-]{1,64}( |$)/.test(s)) return '__send <receiver> …';
  return '';
}

/**
 * @param {object} o
 * @param {(batch: {statements: string[], source: string}) => void} o.deliver  화면으로 넘기기(Pd 트랙에 반영)
 * @param {number} [o.port]
 */
function createPdBridge({ deliver, port = PORT, net: netMod = net } = {}) {
  let server = null, opening = null, stats = { accepted: 0, rejected: 0, connections: 0, lastReject: '' };
  const socks = new Set();

  function accept(statements, source) {
    const ok = [];
    for (const s of statements) { const why = statementProblem(s); if (why) { stats.rejected++; stats.lastReject = why; } else ok.push(s.replace(/\s+/g, ' ')); }
    if (ok.length) { stats.accepted += ok.length; deliver({ statements: ok, source }); }
    return ok.length;
  }

  function onConn(sock) {
    const ra = sock.remoteAddress || '';
    if (!/^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(ra)) { sock.destroy(); return; }
    stats.connections++; socks.add(sock);
    let buf = '', total = 0;
    sock.setEncoding('latin1'); // 바이트 그대로(ASCII 밖은 검사에서 걸림)
    sock.on('data', (d) => {
      total += d.length;
      if (total > MAX_CONN) { stats.rejected++; stats.lastReject = 'connection over 1 MiB'; sock.destroy(); return; }
      const r = splitFudi(buf + d); buf = r.rest;
      if (buf.length > MAX_STATEMENT) { stats.rejected++; stats.lastReject = 'statement without ;'; buf = ''; }
      if (r.done.length) accept(r.done, 'pd-mcp');
    });
    sock.on('close', () => socks.delete(sock));
    sock.on('error', () => socks.delete(sock));
  }

  /** 듣기 시작(이미 열렸으면 그대로). 돌려줌: { ok, port, detail? } — 포트가 바쁘면(예: 진짜 Pd가 mcp_host.pd를 열어 둠) ok false */
  function open() {
    if (server) return Promise.resolve({ ok: true, port });
    if (opening) return opening;
    opening = new Promise((res) => {
      const s = netMod.createServer(onConn);
      s.once('error', (e) => { opening = null; res({ ok: false, port, detail: e.code === 'EADDRINUSE' ? `127.0.0.1:${port}을 다른 프로그램이 쓰고 있어요(진짜 Pd의 mcp_host.pd가 열려 있으면 닫아 주세요)` : e.message }); });
      s.listen(port, '127.0.0.1', () => { server = s; opening = null; res({ ok: true, port }); });
    });
    return opening;
  }
  function close() {
    for (const k of socks) k.destroy();
    socks.clear();
    if (!server) return Promise.resolve();
    const s = server; server = null;
    return new Promise((res) => s.close(() => res()));
  }
  /** 앱이 직접 만든 FUDI(직접 길 — 설치한 MCP를 못 쓸 때) */
  function inject(text, source = 'app') {
    const r = splitFudi(text.endsWith(';') ? text : `${text};`);
    return accept(r.done, source);
  }
  return { open, close, inject, isOpen: () => !!server, stats: () => ({ ...stats, open: !!server, port }) };
}

module.exports = { createPdBridge, splitFudi, statementProblem, PD_BRIDGE_PORT: PORT };
