import test from 'node:test';
import assert from 'node:assert/strict';
import { entryPaths, normalizePath, parseStatusZ, pathProblems, riskyChanges, branchName, childEnv, forbiddenChanges, forbiddenEnvPresent, ineligibleReason, isSafeBranch } from '../lib.mjs';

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

test('status -z 파싱: 공백·개행 경로, 이름 변경 원본 포함', () => {
  const e = parseStatusZ('R  new name.md\0old\nname.md\0?? a b.md\0 D gone.md\0');
  assert.deepEqual(entryPaths(e), ['new name.md', 'old\nname.md', 'a b.md', 'gone.md']);
});
test('경로 정규화·탈출 탐지', () => {
  assert.equal(normalizePath('./a//b/../c'), 'a/c');
  for (const p of ['../x', 'a/../../x', '/etc/passwd']) assert.ok(pathProblems(p), p);
  assert.equal(pathProblems('app/src/a.ts'), null);
});
test('금지 경로: 대소문자·./·.. 우회 차단', () => {
  assert.deepEqual(forbiddenChanges(['Docs/Archive/x', './docs/archive/y', 'docs/a/../archive/z', 'app/src/ok.ts']), ['Docs/Archive/x', './docs/archive/y', 'docs/a/../archive/z']);
});
test('고위험 변경 탐지와 일반 소스 비차단', () => {
  const risky = riskyChanges(['app/package.json', 'x/package-lock.json', 'app/.npmrc', 'app/vitest.config.ts', 'app/tsconfig.app.json', 'app/.oxlintrc.json', '.husky/pre-commit']).map((r) => r.path);
  assert.equal(risky.length, 7);
  assert.deepEqual(riskyChanges(['app/src/App.tsx', 'app/src/model/a.test.ts', 'app/e2e/smoke.spec.ts', 'docs/x.md', 'app/public/a.svg']), []);
});
