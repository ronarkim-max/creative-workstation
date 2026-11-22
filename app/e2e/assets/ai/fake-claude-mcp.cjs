#!/usr/bin/env node
'use strict';
/**
 * AI-BLEND-KEEP-01 진짜 종단용 가짜 Claude Code CLI(e2e/ai-blend-keep-real.spec.ts) — 진짜 Claude가 아님(등급: 모델 답만 가짜).
 * 앱이 붙여 준 MCP 설정(--mcp-config)의 서버('cw' — 앱의 진짜 MCP 프록시)를 진짜로 띄워 MCP(JSON-RPC)로 blender_execute_code를 한 번 부른다 →
 * 앱의 진짜 MCP 정책 → 진짜 bpy 사이드카가 장면에 'AI_Tower'(정육면체 메시)를 짓는다. 그다음 검사를 통과하는 작은 답 하나를 표준 출력으로.
 * 같은 물체가 이미 있으면 다시 짓지 않음(고쳐 묻기·동시 부름에서 여러 번 불려도 하나).
 * PK-02·PK-18(pk02-pk18-real.spec.ts): CW_FAKE_MCP_CODE_FILE이 있으면 그 파일(JSON 문자열 배열)을 부를 때마다 다시 읽어 차례로 blender_execute_code
 * 한 번씩(시험이 짓기마다 다른 장면 코드를 줌) · 없으면 위 CODE 하나. 진짜 Claude가 아님은 그대로.
 */
const fs = require('node:fs');
const { spawn } = require('node:child_process');

const ANSWER = { summary: '숨 쉬는 탑', steps: [{ add: 'audio', as: 'hum', label: 'e2e 낮은 숨' }, { connect: { from: '$hum.out', to: 'node-result.audio' } }], intent: [{ part: '낮은 숨', by: ['$hum'], behaves: 'changes' }] };
const CODE = [
  'import bpy, bmesh',
  "if 'AI_Tower' not in bpy.data.objects:",
  "    me = bpy.data.meshes.new('AI_Tower')",
  '    bm = bmesh.new()',
  '    bmesh.ops.create_cube(bm, size=1.0)',
  '    bm.to_mesh(me)',
  '    bm.free()',
  "    ob = bpy.data.objects.new('AI_Tower', me)",
  '    bpy.context.scene.collection.objects.link(ob)',
  '    ob.location = (0.0, 0.0, 1.5)',
  '    ob.scale = (0.6, 0.6, 3.0)',
  "print('tower', len(bpy.context.scene.objects))",
].join('\n');

const argv = process.argv.slice(2), at = argv.indexOf('--mcp-config');
let input = '';
process.stdin.on('data', (d) => { input += d; });
process.stdin.on('end', () => { void main(); });

async function main() {
  const log = process.env.CW_FAKE_CLI_LOG;
  const note = (x) => { if (log) fs.appendFileSync(log, `${JSON.stringify(x)}\n`); };
  if (at < 0) { note({ mcp: false }); return done(); }
  const cfg = JSON.parse(fs.readFileSync(argv[at + 1], 'utf8')).mcpServers.cw;
  const child = spawn(cfg.command, cfg.args, { env: { ...process.env, ...cfg.env }, stdio: ['pipe', 'pipe', 'inherit'] });
  let buf = '', next = 1; const wait = new Map();
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); const w = wait.get(m.id); if (w) { wait.delete(m.id); w(m); } } });
  const rpc = (method, params) => new Promise((res) => { const id = next++; wait.set(id, res); child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`); });
  await rpc('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'fake-claude', version: '0' } });
  const list = await rpc('tools/list', {});
  const names = (list.result?.tools ?? []).map((t) => t.name);
  note({ tools: names });
  const file = process.env.CW_FAKE_MCP_CODE_FILE
  const codes = file && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [CODE]
  if (names.includes('blender_execute_code')) for (const code of codes) note({ call: await rpc('tools/call', { name: 'blender_execute_code', arguments: { code } }) });
  child.stdin.end();
  done();
}
function done() { process.stdout.write(JSON.stringify(ANSWER)); }
