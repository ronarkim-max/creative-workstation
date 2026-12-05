'use strict';
/**
 * MAX-AGENT-01 (사용자 11-21 14:48 "어떻게 해서든 작품을 만들 수 있게"): Max MCP가 늘 "McpError: Connection closed"였던 까닭과 고침.
 * 원인(PC 실측 11-21 14:49): Max는 켜져 있었지만 앱이 연 패치가 **다리만 있는** creative_workstation_bridge.maxpat였다 —
 * Max MCP 서버(maxmsp-mcp server.py)는 Max 안 에이전트(node.script cw_max_mcp_node.js · Socket.IO 127.0.0.1:5002)에 붙는데,
 * 그 에이전트는 creative_workstation_max_mcp.maxpat(다리 + 에이전트)에만 있다 → 5002가 닫혀 있음 → server.py가 시작하자마자 끝남.
 * 고침:
 *  - Max를 켤 때 다리 + 에이전트 패치를 연다(app-runner). 에이전트가 쓰는 원본 js 두 개·socket.io(node_modules)는 저장소에 없으므로
 *    (MaxMSP-MCP-Server, MIT) 사람이 깐 maxmsp-mcp\MaxMSP_Agent에서 그 패치 옆(앱 설치 폴더 integrations\live-max)으로 **없을 때만** 복사한다
 *    (setup_max_mcp.cmd가 하던 일 — 업데이트가 integrations를 바꿔 넣으면 지워지므로 켤 때마다 확인).
 *  - MCP를 붙이기 전에 5002가 정말 열렸는지 확인(connections-mcp mcpEnsure) — 닫혀 있으면 죽은 서버를 Claude에게 붙이지 않고 이유를 말한다.
 */
const AGENT_FILES = ['max_mcp.js', 'max_mcp_v8_add_on.js'];
const MCP_PATCH = 'creative_workstation_max_mcp.maxpat';
const AGENT_PORT = 5002;

/** maxmsp-mcp 폴더(사람이 깐 Max MCP 서버) */
function maxmspDir(env = process.env, os = require('node:os'), path = require('node:path')) {
  return env.CW_MAX_MCP_DIR || path.join(os.homedir(), 'Documents', 'Creative-Workstation', 'mcp', 'maxmsp-mcp');
}

/**
 * 에이전트 파일을 패치 옆에 둔다(없거나 크기가 다를 때만 복사 · 사람 파일은 건드리지 않음 — 복사하는 곳은 앱 설치 폴더 안).
 * @returns {{ ok: boolean, copied: string[], why: string }}
 */
function prepareMaxAgent({ liveMax, src, fs = require('node:fs'), path = require('node:path') }) {
  const copied = [];
  try {
    if (!liveMax || !fs.existsSync(path.join(liveMax, MCP_PATCH))) return { ok: false, copied, why: `${MCP_PATCH}가 없어요` };
    const agent = path.join(src, 'MaxMSP_Agent');
    const size = (f) => { try { return fs.statSync(f).size; } catch { return -1; } };
    for (const f of AGENT_FILES) {
      const a = path.join(agent, f), b = path.join(liveMax, f);
      if (size(a) < 0) { if (size(b) < 0) return { ok: false, copied, why: `Max MCP 에이전트 파일이 없어요(${f} — maxmsp-mcp를 깔아 주세요)` }; continue; }
      if (size(a) !== size(b)) { fs.copyFileSync(a, b); copied.push(f); }
    }
    const nmSrc = path.join(agent, 'node_modules'), nmDst = path.join(liveMax, 'node_modules');
    if (!fs.existsSync(path.join(nmDst, 'socket.io'))) {
      if (!fs.existsSync(path.join(nmSrc, 'socket.io'))) return { ok: false, copied, why: 'socket.io(node_modules)가 maxmsp-mcp\\MaxMSP_Agent에 없어요' };
      fs.cpSync(nmSrc, nmDst, { recursive: true });
      copied.push('node_modules');
    }
    return { ok: true, copied, why: '' };
  } catch (e) {
    return { ok: false, copied, why: `에이전트 파일을 옮기지 못했어요: ${e && e.message ? e.message : e}` };
  }
}

/** 127.0.0.1:port가 받는지(ms 안) */
function portOpen(port = AGENT_PORT, ms = 1500, net = require('node:net')) {
  return new Promise((resolve) => {
    const s = net.connect({ host: '127.0.0.1', port });
    const done = (v) => { clearTimeout(t); s.destroy(); resolve(v); };
    const t = setTimeout(() => done(false), ms);
    s.once('connect', () => done(true)); s.once('error', () => done(false));
  });
}

/** 열릴 때까지 기다림(최대 ms) */
async function waitPort(port = AGENT_PORT, ms = 10000, probe = portOpen, sleep = (n) => new Promise((r) => setTimeout(r, n))) {
  const until = Date.now() + ms;
  while (true) {
    if (await probe(port)) return true;
    if (Date.now() >= until) return false;
    await sleep(500);
  }
}

module.exports = { AGENT_FILES, MCP_PATCH, AGENT_PORT, maxmspDir, prepareMaxAgent, portOpen, waitPort };
