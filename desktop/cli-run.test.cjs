'use strict';
// AI-DEEP-01 · AI-ATTACH-01: Claude 인자 — 보통 부름은 그대로 · 깊게는 --effort max · 첨부는 작업 폴더에 갇힌 읽기 도구만
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { claudeArgsFor, DEEP_NOTE } = require('./cli-run.cjs');
const { claudeArgs } = require('./ai-mcp-cli.cjs');

test('보통 부름은 지금 인자 그대로', () => {
  assert.deepEqual(claudeArgsFor(claudeArgs, null, {}), ['-p', '--output-format', 'text', '--permission-mode', 'plan']);
  assert.deepEqual(claudeArgsFor(claudeArgs, null, undefined), claudeArgs(null));
});
test('깊게: 가장 깊은 생각 · 셸·쓰기·웹은 여전히 막힘', () => {
  const mcp = { config: 'c.json', allowed: ['mcp__cw__a'] };
  const a = claudeArgsFor(claudeArgs, mcp, { deep: true });
  assert.equal(a[a.indexOf('--effort') + 1], 'max');
  assert.ok(a[a.indexOf('--disallowedTools') + 1].split(',').includes('Bash'));
  assert.ok(!a.includes('--tools'));
  assert.match(DEEP_NOTE, /Check: read back/);
});
test('첨부: --restricted(파일 도구는 작업 폴더 안만) + Read·Glob·Grep만 · MCP 허락 목록에 더함', () => {
  const mcp = { config: 'c.json', allowed: ['mcp__cw__a'] };
  const a = claudeArgsFor(claudeArgs, mcp, { attach: { stage: () => '' } });
  assert.ok(a.includes('--restricted'));
  assert.equal(a[a.indexOf('--tools') + 1], 'Read,Glob,Grep');
  assert.deepEqual(a[a.indexOf('--allowedTools') + 1].split(','), ['mcp__cw__a', 'Read', 'Glob', 'Grep']);
  const b = claudeArgsFor(claudeArgs, null, { attach: { stage: () => '' } });
  assert.equal(b[b.indexOf('--permission-mode') + 1], 'plan'); assert.equal(b[b.indexOf('--allowedTools') + 1], 'Read,Glob,Grep');
});
