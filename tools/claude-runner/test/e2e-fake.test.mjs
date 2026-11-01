// 가짜 gh/claude + 로컬 bare 원격으로 러너 전체 흐름을 검증(실제 GitHub·Claude 호출 없음).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
// Historical 199befd coverage; production isolation is tested separately.
const runner = join(here, 'legacy-runner.fixture.mjs');
const sh = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8' }).trim();

function setup({ mode = 'ok', labeler = 'ronarkim-max', author = 'ronarkim-max', number = 5, credits = true, extraEnv = {}, check = 'true' } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'runner-'));
  const bare = join(root, 'origin.git'); sh(root, 'init', '--bare', '-b', 'main', bare);
  const repo = join(root, 'repo'); sh(root, 'clone', bare, repo);
  sh(repo, 'config', 'user.email', 't@example.test'); sh(repo, 'config', 'user.name', 'test');
  mkdirSync(join(repo, 'app'));
  writeFileSync(join(repo, 'app/package.json'), '{"name":"x","version":"1.0.0","lockfileVersion":3}');
  writeFileSync(join(repo, 'app/package-lock.json'), '{"name":"x","version":"1.0.0","lockfileVersion":3,"requires":true,"packages":{"":{"name":"x","version":"1.0.0"}}}');
  writeFileSync(join(repo, 'README.md'), 'r\n');
  writeFileSync(join(repo, '.gitignore'), 'ignored/\nnode_modules/\n');
  mkdirSync(join(repo, 'docs/archive'), { recursive: true });
  writeFileSync(join(repo, 'docs/archive/old.md'), 'old\n');
  sh(repo, 'add', '.'); sh(repo, 'commit', '-m', 'init'); sh(repo, 'push', 'origin', 'main');
  const state = join(root, 'state.json');
  writeFileSync(state, JSON.stringify({
    calls: [], prs: [], comments: [],
    issues: [{ number, title: '시험 작업', body: '문서 한 줄 추가', state: 'open', user: { login: author }, labels: [{ name: 'ready-for-claude' }] }],
    events: { [number]: [{ event: 'labeled', label: { name: 'ready-for-claude' }, actor: { login: labeler } }] },
  }));
  writeFileSync(join(root, 'fake-mode'), mode);
  const home = join(root, 'home'); mkdirSync(home);
  if (credits) writeFileSync(join(home, 'CREDITS_OFF_CONFIRMED'), '');
  const npmLog = join(root, 'npm.log');
  const env = { PATH: process.env.PATH, HOME: root, RUNNER_HOME: home, RUNNER_REPO_ROOT: repo, FAKE_STATE: state,
    RUNNER_GH_BIN: join(here, 'fake-gh.mjs'), RUNNER_CLAUDE_BIN: join(here, 'fake-claude.mjs'),
    FAKE_CLAUDE_MODE: mode, RUNNER_CHECK_CMD: check, RUNNER_NPM_BIN: join(here, 'fake-npm.mjs'), RUNNER_TIMEOUT_MS: '8000', ...extraEnv };
  const go = (...a) => spawnSync('node', [runner, ...a], { env, encoding: 'utf8' });
  const st = () => JSON.parse(readFileSync(state, 'utf8'));
  const npmCalls = () => (existsSync(npmLog) ? readFileSync(npmLog, 'utf8').trim().split('\n').filter(Boolean) : []);
  return { go, st, bare, repo, home, npmCalls };
}
const names = (s) => s.issues[0].labels.map((l) => l.name);

test('정상: 라벨→실행→검사→브랜치 push→PR→라벨 전환, main 불변', () => {
  const t = setup(); const mainBefore = sh(t.bare, 'rev-parse', 'main');
  const r = t.go('--once'); assert.equal(r.status, 0, r.stdout + r.stderr);
  const s = t.st();
  assert.equal(s.prs.length, 1); assert.match(s.prs[0].head, /^claude\/issue-5-/); assert.equal(s.prs[0].base, 'main');
  assert.match(s.prs[0].body, /종료 코드 \*\*0\*\*/);
  assert.deepEqual(names(s), ['claude-pr-opened']);
  assert.equal(sh(t.bare, 'rev-parse', 'main'), mainBefore, 'main이 바뀌면 안 됨');
  assert.match(sh(t.bare, 'branch', '--list', 'claude/*'), /claude\/issue-5-/);
});
test('dry-run은 아무것도 바꾸지 않음', () => {
  const t = setup({ credits: false }); const r = t.go('--dry-run'); assert.equal(r.status, 0, r.stderr);
  const s = t.st(); assert.deepEqual(names(s), ['ready-for-claude']); assert.equal(s.prs.length, 0);
  assert.ok(s.calls.every((c) => c.startsWith('GET')), s.calls.join('|'));
});
test('Usage credits 확인 파일 없으면 실제 실행 거부', () => {
  const t = setup({ credits: false }); const r = t.go('--once'); assert.notEqual(r.status, 0);
  assert.match(r.stderr, /CREDITS_OFF_CONFIRMED/); assert.equal(t.st().calls.length, 0);
});
test('ANTHROPIC_API_KEY 설정 시 중단(값 출력 없음)', () => {
  const t = setup({ extraEnv: { ANTHROPIC_API_KEY: 'sk-secret-123' } }); const r = t.go('--once');
  assert.notEqual(r.status, 0); assert.match(r.stderr, /ANTHROPIC_API_KEY/); assert.ok(!(r.stdout + r.stderr).includes('sk-secret-123'));
  assert.equal(t.st().calls.length, 0);
});
test('PAUSE 파일이 있으면 중단', () => {
  const t = setup(); writeFileSync(join(t.home, 'PAUSE'), ''); const r = t.go('--once');
  assert.notEqual(r.status, 0); assert.equal(t.st().calls.length, 0);
});
test('타인이 붙인 라벨은 무시', () => {
  const t = setup({ labeler: 'stranger' }); t.go('--once'); const s = t.st();
  assert.equal(s.prs.length, 0); assert.deepEqual(names(s), ['ready-for-claude']);
  assert.ok(!s.calls.some((c) => c.startsWith('POST')));
});
test('claude 실패 → claude-failed, PR 없음, 자동 재시도 없음', () => {
  const t = setup({ mode: 'fail' }); t.go('--once'); let s = t.st();
  assert.deepEqual(names(s), ['claude-failed']); assert.equal(s.prs.length, 0);
  t.go('--once'); s = t.st(); assert.equal(s.comments.length, 1, '두 번째 실행에서 재처리하면 안 됨');
});
test('변경 없음 → 실패 처리', () => {
  const t = setup({ mode: 'nochange' }); t.go('--once'); assert.deepEqual(names(t.st()), ['claude-failed']);
});
test('금지 경로(docs/archive) 변경 → 실패, push 없음', () => {
  const t = setup({ mode: 'forbidden' }); t.go('--once'); const s = t.st();
  assert.deepEqual(names(s), ['claude-failed']); assert.equal(s.prs.length, 0);
  assert.equal(sh(t.bare, 'branch', '--list', 'claude/*'), '');
});
test('검사 실패 → PR 없음, push 없음', () => {
  const t = setup({ check: 'false' }); t.go('--once'); const s = t.st();
  assert.deepEqual(names(s), ['claude-failed']); assert.equal(s.prs.length, 0);
  assert.equal(sh(t.bare, 'branch', '--list', 'claude/*'), '');
});
test('타임아웃 → 실패 처리', () => {
  const t = setup({ mode: 'hang', extraEnv: { RUNNER_TIMEOUT_MS: '1500' } }); t.go('--once');
  assert.deepEqual(names(t.st()), ['claude-failed']);
});
test('이슈 #1은 라벨이 있어도 처리 안 함', () => {
  const t = setup({ number: 1 }); t.go('--once'); const s = t.st(); assert.equal(s.prs.length, 0);
  assert.ok(!s.calls.some((c) => c.startsWith('POST')));
});

// ---- Issue #5: 검증(npm ci / npm run check) 이전 신뢰 경계 ----
test('정상 변경은 npm ci --ignore-scripts로 설치 후 통과(과차단 없음)', () => {
  for (const mode of ['ok', 'ok-app-src']) {
    const t = setup({ mode }); t.go('--once'); const s = t.st();
    assert.equal(s.prs.length, 1, mode); assert.deepEqual(t.npmCalls(), ['ci --ignore-scripts'], mode);
  }
});

const BLOCKED = {
  'pkg-script': /package\.json/, lockfile: /package-lock\.json/, npmrc: /\.npmrc/, 'nested-pkg': /package\.json/,
  'vite-config': /vite\.config\.ts/, husky: /\.husky/, 'case-npmrc': /\.NPMRC/,
  'delete-archive': /금지 경로/, 'rename-into-archive': /금지 경로/, 'rename-out-of-archive': /금지 경로.*docs\/archive\/old\.md/,
  'case-archive': /금지 경로/, 'dotslash-runner': /금지 경로/, 'space-path': /금지 경로/,
  symlink: /symlink/, 'symlink-rel': /symlink/, 'ignored-file': /숨은 파일/,
};
for (const [mode, why] of Object.entries(BLOCKED)) {
  test(`위험 변경 [${mode}] → npm 호출 없이 거부, main 불변, PR/push 없음, 재시도 없음`, () => {
    const t = setup({ mode }); const mainBefore = sh(t.bare, 'rev-parse', 'main');
    t.go('--once'); let s = t.st();
    assert.deepEqual(t.npmCalls(), [], 'npm이 호출되면 안 됨(검증 이전 차단)');
    assert.deepEqual(names(s), ['claude-failed']); assert.equal(s.prs.length, 0);
    assert.match(s.comments[0].body, why);
    assert.equal(sh(t.bare, 'rev-parse', 'main'), mainBefore);
    assert.equal(sh(t.bare, 'branch', '--list', 'claude/*'), '', 'push 금지');
    t.go('--once'); s = t.st();
    assert.equal(s.comments.length, 1, '자동 재시도 금지'); assert.deepEqual(t.npmCalls(), []);
  });
}
test('검증 중 package.json이 바뀌면(사후 게이트) PR/push 없음', () => {
  const t = setup({ check: 'sh -c echo>package.json;true' }); // 가짜 npm은 변경 못 하므로 CHECK_CMD로 시뮬레이션
  t.go('--once'); const s = t.st();
  assert.equal(s.prs.length, 0); assert.deepEqual(names(s), ['claude-failed']); assert.match(s.comments[0].body, /검증 후/);
  assert.equal(sh(t.bare, 'branch', '--list', 'claude/*'), '');
});
