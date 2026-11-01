#!/usr/bin/env node
// Claude 로컬 러너 — GitHub Issue(라벨) → claude -p → npm run check → push(별도 브랜치) → PR.
// 사용: node runner.mjs --dry-run | --once        (상시 서비스 아님, 수동 기동·종료)
// 단일 인스턴스는 run.sh(flock)가 보장한다. 설계·한계: README.md
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import {
  ALLOWED_TOOLS, CONFIG, branchName, buildPrompt, childEnv, forbiddenChanges,
  forbiddenEnvPresent, ineligibleReason, isSafeBranch, parseStatusZ, pathProblems, entryPaths, prBody, riskyChanges,
} from '../lib.mjs';
// Historical regression fixture only; hard-require the bundled fakes.
import { fileURLToPath } from 'node:url';
for (const [key, file] of [['RUNNER_GH_BIN', 'fake-gh.mjs'], ['RUNNER_CLAUDE_BIN', 'fake-claude.mjs'], ['RUNNER_NPM_BIN', 'fake-npm.mjs']]) {
  if (process.env[key] !== fileURLToPath(new URL(file, import.meta.url))) throw new Error('FIXTURE_ONLY');
}

const GH = process.env.RUNNER_GH_BIN ?? 'gh';
const CLAUDE = process.env.RUNNER_CLAUDE_BIN ?? 'claude';
const HOME_DIR = process.env.RUNNER_HOME ?? join(homedir(), '.claude-runner');
const REPO_ROOT = process.env.RUNNER_REPO_ROOT ?? execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const TIMEOUT_MS = Number(process.env.RUNNER_TIMEOUT_MS ?? 20 * 60 * 1000);
const NPM = process.env.RUNNER_NPM_BIN ?? 'npm';
const MAX_TURNS = process.env.RUNNER_MAX_TURNS ?? '25';
const CHECK_CMD = (process.env.RUNNER_CHECK_CMD ?? 'npm run check').split(' ');
const args = new Set(process.argv.slice(2));

const log = (m) => console.log(`[runner ${new Date().toISOString()}] ${m}`);
const gh = (a, input) => execFileSync(GH, a, { encoding: 'utf8', input, maxBuffer: 20e6 });
const ghJson = (path) => JSON.parse(gh(['api', '--paginate', path]));
const git = (cwd, a) => execFileSync('git', a, { cwd, encoding: 'utf8', maxBuffer: 20e6 }).trimEnd();

function setLabels(n, add = [], remove = []) {
  for (const l of add) gh(['api', '-X', 'POST', `repos/${CONFIG.repo}/issues/${n}/labels`, '-f', `labels[]=${l}`]);
  for (const l of remove) {
    try { gh(['api', '-X', 'DELETE', `repos/${CONFIG.repo}/issues/${n}/labels/${encodeURIComponent(l)}`]); } catch { /* 이미 없음 */ }
  }
}
function comment(n, body) {
  gh(['api', `repos/${CONFIG.repo}/issues/${n}/comments`, '-f', `body=${body}`]);
}

function preflight({ real }) {
  const bad = forbiddenEnvPresent(process.env);
  if (bad.length) throw new Error(`금지 환경변수 설정됨(값은 출력하지 않음): ${bad.join(', ')}`);
  if (existsSync(join(HOME_DIR, 'PAUSE'))) throw new Error(`킬 스위치 파일 존재: ${join(HOME_DIR, 'PAUSE')}`);
  if (real && !existsSync(join(HOME_DIR, 'CREDITS_OFF_CONFIRMED'))) {
    throw new Error('사용자가 Usage credits 꺼짐을 확인하지 않음: ~/.claude-runner/CREDITS_OFF_CONFIRMED 없음 → 실제 실행 거부');
  }
  const st = git(REPO_ROOT, ['status', '--porcelain']);
  void st; // 메인 작업 트리는 건드리지 않으므로 더러워도 허용
}

function findCandidates() {
  const issues = ghJson(`repos/${CONFIG.repo}/issues?state=open&labels=${CONFIG.triggerLabel}&per_page=50`);
  const out = [];
  for (const issue of issues) {
    const events = ghJson(`repos/${CONFIG.repo}/issues/${issue.number}/events?per_page=100`);
    const reason = ineligibleReason(issue, events);
    if (reason) log(`#${issue.number} 건너뜀: ${reason}`);
    else out.push(issue);
  }
  return out;
}

function run(cmd, cmdArgs, opts) {
  return spawnSync(cmd, cmdArgs, { encoding: 'utf8', maxBuffer: 50e6, ...opts });
}

/**
 * 검증(npm ci / npm run check) 실행 **전/후** 공통 게이트. 거부 사유(문자열) 또는 null.
 * - NUL 구분(-z)으로 공백/개행/비ASCII 경로를 안전하게 파싱, 이름 변경은 원본 경로도 검사
 * - .gitignore 대상 파일(!!)은 새 worktree에서 존재할 수 없으므로 pre 단계에서 숨은 파일로 간주해 거부
 * - symlink·경로 탈출·금지 경로(삭제/이름 변경 포함)·고위험(매니페스트/lockfile/.npmrc/설정) 변경 거부
 */
function gateWorktree(work, { allowIgnored = false } = {}) {
  const raw = git(work, ['status', '--porcelain=v1', '-z', '--untracked-files=all', '--ignored=matching']);
  let entries = parseStatusZ(raw);
  const ignored = entries.filter((e) => e.xy === '!!');
  entries = entries.filter((e) => e.xy !== '!!');
  if (ignored.length && !allowIgnored) return { reason: `git이 무시하는 숨은 파일 생성 감지: ${ignored.map((e) => e.path).slice(0, 5).join(', ')}` };
  const paths = entryPaths(entries);
  if (!paths.length) return { reason: '변경 사항 없음(요청 모호/거부 가능)', paths, entries };
  for (const p of paths) {
    const prob = pathProblems(p);
    if (prob) return { reason: `비정상 경로(${prob}): ${JSON.stringify(p)}`, paths, entries };
    try { if (lstatSync(join(work, p)).isSymbolicLink()) return { reason: `symlink 변경 거부: ${p}`, paths, entries }; } catch { /* 삭제된 경로 */ }
  }
  const bad = forbiddenChanges(paths);
  if (bad.length) return { reason: `금지 경로 변경 감지: ${bad.join(', ')}`, paths, entries };
  const risky = riskyChanges(paths);
  if (risky.length) return { reason: `고위험 변경 보류(사람 검토 필요, 검증 미실행): ${risky.map((r) => `${r.path} [${r.reason}]`).join('; ')}`, paths, entries };
  return { reason: null, paths, entries };
}

function processIssue(issue) {
  const n = issue.number;
  const branch = branchName(n);
  if (!isSafeBranch(branch)) throw new Error(`안전하지 않은 브랜치명: ${branch}`);
  const work = join(HOME_DIR, 'work', `issue-${n}-${branch.split('-').pop()}`);
  mkdirSync(join(HOME_DIR, 'work'), { recursive: true });

  // 선점: 라벨 교체(이슈당 1회 시도 — 실패해도 ready 라벨을 되살리지 않음)
  setLabels(n, [CONFIG.labels.running], [CONFIG.triggerLabel]);
  log(`#${n} 시작 → ${branch}`);

  const fail = (why, detail = '') => {
    log(`#${n} 실패: ${why}`);
    setLabels(n, [CONFIG.labels.failed], [CONFIG.labels.running]);
    comment(n, `🤖 러너 실패(자동 재시도 없음): ${why}\n\n${detail ? '```\n' + String(detail).slice(-1500) + '\n```\n' : ''}재시도하려면 사람이 원인을 확인하고 \`${CONFIG.labels.failed}\`를 제거한 뒤 \`${CONFIG.triggerLabel}\`를 다시 붙이세요.`);
  };

  try {
    git(REPO_ROOT, ['fetch', 'origin', 'main']);
    git(REPO_ROOT, ['worktree', 'add', '-b', branch, work, 'origin/main']);

    const claudeArgs = [
      '-p', buildPrompt(issue),
      '--max-turns', MAX_TURNS,
      '--allowedTools', ALLOWED_TOOLS.join(','),
      '--output-format', 'text',
    ];
    const r = run(CLAUDE, claudeArgs, { cwd: work, env: childEnv(process.env), timeout: TIMEOUT_MS, killSignal: 'SIGKILL' });
    if (r.error) return fail(`claude 실행 오류/타임아웃: ${r.error.message}`);
    if (r.status !== 0) return fail(`claude 종료 코드 ${r.status}`, r.stderr || r.stdout);
    const claudeSummary = r.stdout.trim();

    // 검증(= 에이전트가 쓴 코드를 실행) 이전에 변경 종류를 먼저 검사한다.
    const pre = gateWorktree(work);
    if (pre.reason) return fail(pre.reason, pre.reason.startsWith('변경 사항 없음') ? claudeSummary : '');

    // 테스트는 러너가 직접 실행(에이전트의 자기 보고를 믿지 않음)
    const app = join(work, 'app');
    let checkSummary;
    if (existsSync(join(app, 'package.json'))) {
      const inst = run(NPM, ['ci', '--ignore-scripts'], { cwd: app, env: childEnv(process.env), timeout: TIMEOUT_MS });
      if (inst.status !== 0) return fail('npm ci 실패', inst.stderr || inst.stdout);
      const chk = run(CHECK_CMD[0], CHECK_CMD.slice(1), { cwd: app, env: childEnv(process.env), timeout: TIMEOUT_MS });
      const tail = ((chk.stdout ?? '') + (chk.stderr ?? '')).trim().split('\n').slice(-15).join('\n');
      checkSummary = `\`${CHECK_CMD.join(' ')}\` 종료 코드 **${chk.status}**\n\n\`\`\`\n${tail}\n\`\`\``;
      if (chk.status !== 0) return fail(`${CHECK_CMD.join(' ')} 실패(PR 생성 안 함)`, tail);
    } else {
      return fail('app/package.json 없음 — 검증 불가');
    }

    // 검증 중 파일이 바뀌었는지 재검사(검증 산출물인 무시 파일은 허용, 그 외 동일 게이트)
    const post = gateWorktree(work, { allowIgnored: true });
    if (post.reason) return fail(`검증 후 ${post.reason}`);
    const after = post.paths;
    git(work, ['add', '--', ...after]);
    const msg = `chore: 이슈 #${n} 자동 작업 (claude-runner)\n\nRefs #${n}\n\nCo-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`;
    git(work, ['commit', '-m', msg]);

    // main 푸시 방지: 명시적 refspec, 안전한 브랜치명만
    git(work, ['push', 'origin', `refs/heads/${branch}:refs/heads/${branch}`]);
    const url = gh(['pr', 'create', '--repo', CONFIG.repo, '--base', 'main', '--head', branch,
      '--title', `[auto] #${n} ${issue.title}`.slice(0, 120), '--body', prBody({ issue, checkSummary, claudeSummary })]).trim();
    setLabels(n, [CONFIG.labels.prOpened], [CONFIG.labels.running]);
    comment(n, `🤖 PR 생성: ${url}\n검증: ${CHECK_CMD.join(' ')} 통과(러너 직접 실행). **병합은 사람이 합니다.**`);
    log(`#${n} PR 생성: ${url}`);
  } catch (e) {
    fail('러너 내부 오류', e.message);
  }
}

function main() {
  const dry = args.has('--dry-run');
  if (!dry && !args.has('--once')) {
    console.error('사용: node runner.mjs --dry-run | --once');
    process.exit(2);
  }
  preflight({ real: !dry });
  const cands = findCandidates();
  log(`후보 ${cands.length}개: ${cands.map((i) => '#' + i.number).join(', ') || '없음'}`);
  if (dry) return;
  // 한 번에 하나만 처리 (동시 실행 없음)
  if (cands[0]) processIssue(cands[0]);
}

try { main(); } catch (e) { console.error(`[runner] 중단: ${e.message}`); process.exit(1); }
