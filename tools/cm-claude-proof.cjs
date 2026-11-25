#!/usr/bin/env node
'use strict';
/**
 * CODE-MODE-HYBRID-01 CM-02 증명: **사람의 구독 Claude Code CLI**(로그인된 `claude`)가 앱의 'cw' MCP 서버(진짜 프록시·진짜 다리)에서
 * cm_execute를 한 번 불러, 격리 worker 안 프로그램이 tools.call('blender.get_scene_info')로 (가짜) 앱 안 Blender를 읽는지 본다.
 * 앱 인자 그대로(--strict-mcp-config · --allowedTools = 이 부름의 도구만 · Bash/Write/Web 막음). 출력만 --output-format json(usage 보려고).
 * 등급: 실모델 · 실 MCP 프록시 · 가짜 Blender(실 bpy 아님). 종량제 API 키(ANTHROPIC_API_KEY 등)가 env에 있으면 멈춤 — 구독만.
 * 쓰는 법(저장소 맨 위에서): node tools/cm-claude-proof.cjs     · 한 번만 부름(자동 재시도 없음)
 */
const cp = require('node:child_process');
const path = require('node:path');
const root = path.join(__dirname, '..');
const { createAiMcp } = require(path.join(root, 'desktop', 'ai-mcp.cjs'));
const { claudeArgs } = require(path.join(root, 'desktop', 'ai-mcp-cli.cjs'));

const paid = ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'CLAUDE_API_KEY'].filter((k) => process.env[k]);
if (paid.length) { console.error(`종량제 키가 env에 있어요(${paid.join(',')}) — 구독 CLI만 쓰려고 멈춤`); process.exit(2); }

const car = { status: () => ({ kind: 'embedded', state: 'ready', opened: 'probe.blend' }), internal: async (r) => (r.action === 'log' ? { ok: true, entries: [] } : r.action === 'command' ? { ok: true, answer: { status: 'success', result: { name: 'Scene', object_count: 3, objects: [{ name: 'Cube' }, { name: 'Light' }, { name: 'Camera' }] } } } : { ok: true, listening: true }) };
(async () => {
  const m = createAiMcp({ car, node: () => ({ command: process.execPath }), codeMode: true });
  const p = await m.prepare({ apps: ['blender'] });
  const args = claudeArgs(p).map((a) => (a === 'text' ? 'json' : a));
  const prompt = 'Call the MCP tool mcp__cw__cm_execute exactly once. Its code argument must be: const s = await tools.call("blender.get_scene_info", {}); return s.data.objects.map((o) => o.name); Then reply with only the returned list.';
  const t0 = Date.now();
  // 비동기로(spawnSync면 이 프로세스의 MCP 다리가 멈춰 답을 못 함)
  const r = await new Promise((res) => {
    const ch = cp.spawn(process.env.CW_CLI_CLAUDE || 'claude', args, { shell: process.platform === 'win32' });
    let stdout = '', stderr = '';
    const kill = setTimeout(() => ch.kill('SIGKILL'), 240000);
    ch.stdout.on('data', (d) => { stdout += d; }); ch.stderr.on('data', (d) => { stderr += d; });
    ch.on('close', (status) => { clearTimeout(kill); res({ status, stdout, stderr }); });
    ch.stdin.end(prompt);
  });
  const run = m._run();
  let out; try { out = JSON.parse(r.stdout); } catch { out = { raw: String(r.stdout || '').slice(0, 600), err: String(r.stderr || '').slice(0, 600) }; }
  const calls = run.calls.map((c) => ({ name: c.name, route: c.route, ok: c.ok }));
  console.log(JSON.stringify({ exit: r.status, ms: Date.now() - t0, offered: p.tools, result: out.result, is_error: out.is_error, num_turns: out.num_turns, usage: out.usage ? { input: out.usage.input_tokens, output: out.usage.output_tokens, cache_read: out.usage.cache_read_input_tokens, cache_create: out.usage.cache_creation_input_tokens } : 'unknown', calls, raw: out.raw, err: out.err }, null, 1));
  const pass = calls.some((c) => c.name === 'cm_execute' && c.ok) && calls.some((c) => c.name === 'blender_get_scene_info' && c.ok);
  console.log(pass ? 'PASS: 구독 CLI → cm_execute → worker → tools.call → 같은 call()' : 'NOT PASS (위 calls·result를 보세요)');
  await p.finish();
  process.exit(pass ? 0 : 1);
})();
