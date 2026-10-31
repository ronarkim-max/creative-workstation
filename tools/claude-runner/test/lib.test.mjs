import test from 'node:test';
import assert from 'node:assert/strict';
import { branchName, childEnv, forbiddenChanges, forbiddenEnvPresent, ineligibleReason, isSafeBranch } from '../lib.mjs';

const ev = (actor = 'ronarkim-max') => [{ event: 'labeled', label: { name: 'ready-for-claude' }, actor: { login: actor } }];
const issue = (o = {}) => ({ number: 5, state: 'open', user: { login: 'ronarkim-max' }, labels: [{ name: 'ready-for-claude' }], ...o });

test('정상 이슈는 통과', () => assert.equal(ineligibleReason(issue(), ev()), null));
test('타인 작성 이슈 거부', () => assert.match(ineligibleReason(issue({ user: { login: 'x' } }), ev()), /작성자/));
test('타인이 부착한 라벨 거부', () => assert.match(ineligibleReason(issue(), ev('x')), /부착자/));
test('라벨 이벤트 없으면 거부', () => assert.match(ineligibleReason(issue(), []), /검증 불가/));
test('닫힌 이슈 거부', () => assert.match(ineligibleReason(issue({ state: 'closed' }), ev()), /열린/));
test('PR 거부', () => assert.match(ineligibleReason(issue({ pull_request: {} }), ev()), /PR/));
test('이슈 #1·#2 제외', () => { for (const n of [1, 2]) assert.match(ineligibleReason(issue({ number: n }), ev()), /제외/); });
for (const l of ['claude-running', 'claude-failed', 'claude-paused', 'claude-pr-opened'])
  test(`상태 라벨 ${l} 있으면 거부`, () => assert.match(ineligibleReason(issue({ labels: [{ name: 'ready-for-claude' }, { name: l }] }), ev()), /라벨/));
test('트리거 라벨 없으면 거부', () => assert.match(ineligibleReason(issue({ labels: [] }), ev()), /트리거/));

test('금지 환경변수 탐지', () => {
  assert.deepEqual(forbiddenEnvPresent({ ANTHROPIC_API_KEY: 'k' }), ['ANTHROPIC_API_KEY']);
  assert.deepEqual(forbiddenEnvPresent({ CLAUDE_CODE_OAUTH_TOKEN: 't', PATH: '/x' }), ['CLAUDE_CODE_OAUTH_TOKEN']);
  assert.deepEqual(forbiddenEnvPresent({ PATH: '/x' }), []);
});
test('자식 환경에 비밀/API 변수 전달 안 함', () => {
  const e = childEnv({ PATH: '/x', HOME: '/h', ANTHROPIC_API_KEY: 'k', GH_TOKEN: 't', GITHUB_TOKEN: 't' });
  assert.deepEqual(Object.keys(e).sort(), ['CI', 'HOME', 'PATH']);
});
test('금지 경로', () => {
  assert.deepEqual(forbiddenChanges(['docs/a.md', 'docs/archive/x.md', '.github/workflows/a.yml', 'tools/claude-runner/lib.mjs', 'app/.env', 'docs/working/DECISION_REQUESTS.md']),
    ['docs/archive/x.md', '.github/workflows/a.yml', 'tools/claude-runner/lib.mjs', 'app/.env', 'docs/working/DECISION_REQUESTS.md']);
});
test('브랜치명 안전성', () => {
  const b = branchName(7, new Date('2026-10-31T01:02:03Z'));
  assert.equal(b, 'claude/issue-7-20261031-010203');
  assert.ok(isSafeBranch(b));
  for (const bad of ['main', 'claude/issue-7', 'refs/heads/main', 'claude/issue-7-x;rm']) assert.ok(!isSafeBranch(bad), bad);
});
