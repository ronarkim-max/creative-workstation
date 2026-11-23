'use strict';
/**
 * AI-MCP-01 — Claude Code가 띄우는 MCP 서버 'cw'(표준 입출력, 한 줄에 JSON-RPC 하나).
 * 스스로는 아무것도 하지 않고, 앱(desktop/ai-mcp.cjs)이 그 부름 하나를 위해 연 127.0.0.1 다리로 묻는다 — 도구 목록·정책·진짜 실행은 앱이.
 * 다리 주소와 일회용 비밀은 앱이 쓴 MCP 설정 파일의 env(CW_AI_MCP_PORT·CW_AI_MCP_TOKEN)로만 온다.
 */
const net = require('node:net');

const PORT = Number(process.env.CW_AI_MCP_PORT), TOKEN = process.env.CW_AI_MCP_TOKEN || '';
let sock = null, buf = '', nextId = 1;
const waiting = new Map();

function bridge() {
  if (sock) return sock;
  sock = net.connect({ host: '127.0.0.1', port: PORT });
  sock.setEncoding('utf8');
  sock.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      let m; try { m = JSON.parse(line); } catch { continue; }
      const w = waiting.get(m.id); if (w) { waiting.delete(m.id); w(m); }
    }
  });
  const fail = () => { sock = null; for (const [id, w] of waiting) { waiting.delete(id); w({ error: '앱과의 연결이 끊겼어요' }); } };
  sock.on('error', fail); sock.on('close', fail);
  return sock;
}
function ask(body) {
  return new Promise((resolve) => { const id = nextId++; waiting.set(id, resolve); bridge().write(JSON.stringify({ ...body, id, token: TOKEN }) + '\n'); });
}
function send(obj) { process.stdout.write(JSON.stringify(obj) + '\n'); }

async function onMessage(msg) {
  const { id, method, params } = msg;
  if (id === undefined || id === null) return; // notifications (initialized, cancelled)
  if (method === 'initialize') return send({ jsonrpc: '2.0', id, result: { protocolVersion: (params && params.protocolVersion) || '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'renat-table', version: '1' } } });
  if (method === 'ping') return send({ jsonrpc: '2.0', id, result: {} });
  if (method === 'tools/list') {
    const r = await ask({ op: 'list' });
    if (r.error) return send({ jsonrpc: '2.0', id, error: { code: -32000, message: r.error } });
    return send({ jsonrpc: '2.0', id, result: { tools: r.tools } });
  }
  if (method === 'tools/call') {
    const r = await ask({ op: 'call', name: params && params.name, args: (params && params.arguments) || {} });
    if (r.error) return send({ jsonrpc: '2.0', id, error: { code: -32000, message: r.error } });
    return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: String(r.text ?? '') }], isError: !!r.isError } });
  }
  send({ jsonrpc: '2.0', id, error: { code: -32601, message: `no method ${method}` } });
}

let inbuf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => {
  inbuf += d;
  let i;
  while ((i = inbuf.indexOf('\n')) >= 0) {
    const line = inbuf.slice(0, i).trim(); inbuf = inbuf.slice(i + 1);
    if (!line) continue;
    let msg; try { msg = JSON.parse(line); } catch { continue; }
    onMessage(msg).catch((e) => send({ jsonrpc: '2.0', id: msg.id, error: { code: -32000, message: e.message } }));
  }
});
process.stdin.on('end', () => process.exit(0));
