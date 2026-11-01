# Credential-free check stage — 2026-11-01

Status: IMPLEMENTED + locally TESTED on Node 22.22.1 / WSL2 / bubblewrap 0.11.1.
Scope approved in Work after the Issue #7 handoff: check isolation, snapshot validation,
cancellation, output protection and fake-agent testing. Not approval for real Claude,
credentials, proxy installation, sudo, polling, service registration, publication or merge.

## Entry point and compatibility change

`run.sh --check-only APP_DIR SNAPSHOT_DIR [PAUSE_FILE]`

This checks a manually prepared app directory. The wrapper retains `flock` single-instance
locking. Direct `node runner.mjs` is intended for tests; use the wrapper operationally.
Default pause file: `~/.claude-runner/PAUSE`; explicit fourth argument overrides it.
Ctrl-C/SIGTERM, PAUSE sampled every 100 ms, 20-minute timeout and an 8 MiB output limit
terminate the bwrap process group. PID namespace teardown also kills detached descendants.
The returned result is emitted only after child pipes close. One monotonic deadline covers
preparation and execution. Preparation uses async filesystem steps and <=64 KiB content chunks,
checking abort/PAUSE/deadline across directories/files/chunks and immediately before spawn.
Execution receives only the remaining timeout. Operator sealing and post-stop cleanup remain
synchronous; individual OS operations/cleanup are not a hard wall-clock cancellation guarantee.

The old `--once` and `--dry-run` entry points are disabled, not silently redirected.
No production code imports `test/legacy-runner.fixture.mjs`. That guarded fixture preserves
the original 50 regression tests against the old policy logic; it is NOT evidence that the
new runner supports Issue -> Claude -> push -> PR. Real agent integration remains blocked.
The new runner cannot call Claude, gh, git push, install dependencies or publish raw output.

## Snapshot contract

Operator supplies a separate, trusted directory with `package.json`, `package-lock.json`,
`node_modules/`, optionally `browsers/` (Playwright cache). Only use previously reviewed
dependencies and lockfiles. `node seal-snapshot.mjs SNAPSHOT_DIR` seals existing content;
it never installs anything and refuses to overwrite an existing seal.
Sealing creates empty cache mount points if absent: `.tmp`, `.vite`, `.vite-temp`.
The seal binds package+lock hashes and recursively hashes names, modes, file content and
links. Symlinks escaping the dependency/cache tree are rejected. This is an integrity check,
not a signature or security audit of dependencies, nor proof of installation provenance.

Snapshot and source cannot contain each other. Manifests must match the seal. Missing or
modified snapshots fail closed; no `npm ci`, download or unconfined fallback exists.
The supplied snapshot is a trusted operator input, never a path selected by an issue/agent.
Do not modify source or snapshot concurrently. Another hostile process under the same host
UID can race validation/mounting or replace the seal: this stage does not isolate that actor.

## Execution boundary

- Copy source into a private temporary directory; reject links, hardlinks, special files and
  `.env*` files. Exclude Git metadata, node_modules and known generated artifact directories.
- Mount only that disposable app copy writable, `/usr` and snapshot packages/browser cache
  read-only. The three fixed tool-cache subdirectories are disposable tmpfs overlays, not
  package write permissions. No change is copied back to source, staged, committed or pushed.
- New user/PID/network/IPC/UTS namespaces, dropped capabilities, new session, empty environment,
  fresh HOME and /tmp. No home credentials, SSH agent, host sockets or Git metadata mounted.
- Network namespace has only loopback; no resolver or host network. Run fixed
  `/usr/bin/npm run check`; npm offline config is defense in depth, not the network boundary.
- Discard stdout/stderr content in memory as it arrives; retain only a byte counter. Public
  results contain fixed reason codes and numeric exit status, never exception/child text.
- Delete only the newly created private temporary tree after close. Cleanup failure returns
  `CLEANUP_FAILED`. Persistent user runtimes/caches are never deleted.

## Verification and limits

`node --test tools/claude-runner/test/*.test.mjs`

New tests use real bwrap and mock inputs, including numeric IPv4/IPv6 attempts, a controlled
host loopback TCP listener, functional sandbox loopback, distinct host PID/network namespaces,
read-only packages/system files, hidden credentials/env/Git metadata, snapshot corruption,
missing bwrap/nonzero startup, output flood, PAUSE/abort/timeout and detached descendant death.
The fake agent is a local script, not Claude or any model. The PoC wrapper now invokes these
same production-path tests instead of keeping a weaker duplicate sandbox configuration.

Latest local result after Issue #9: 112/112 passed = 31 preparation + 31 production-boundary tests + 50 historical policy
regressions. These counts are intentionally separated; the 50 are not new-runner E2E coverage.
Earlier checkpoints were 71/71 and then 73/73 after manifest validation fixes. See
`docs/working/PR8_REVIEW_FOLLOWUP.md` for the 81/81 checkpoint and
`docs/working/INFRA_PREP_001.md` for preparation cancellation evidence/authorship.

Existing app: isolated `npm run check` passed: TypeScript, oxlint, Vitest 18/18, build,
Playwright 1/1. Existing dependencies and browser caches were copied locally; no install or
download. Initial failure was read-only TypeScript cache, fixed with the cache overlays.
UI code unchanged, so no new visual verification was performed.

Not complete autonomous runner security: real Claude credential mounting/refresh, full-process
egress proxy, GitHub pause labels, automated artifact review/publication and polling remain
unimplemented. Local PAUSE is implemented; there is intentionally no GitHub polling here.
No cgroup CPU/RAM/process/disk quota or seccomp policy is provided; host resource exhaustion
and kernel vulnerabilities remain outside this assurance. Do not run unattended hostile workloads.

Sources reused: Issue #5, #7 and prior ISOLATION.md. Node 22 child-process documentation
confirms detached POSIX process groups and that killing a parent alone does not kill children:
https://nodejs.org/docs/latest-v22.x/api/child_process.html
Bubblewrap boundary/terminal guidance: https://github.com/containers/bubblewrap#limitations
