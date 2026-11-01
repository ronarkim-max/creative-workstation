# Restricted one-shot bridge — Issue #10

Status: reviewed coordination code + mock tests; live outcome is recorded separately in GitHub.
Scope: the explicitly approved Issue #11 document-only experiment, not a general/unattended runner.

`restricted-bridge.mjs` treats the GitHub issue and model output as untrusted data. It permits exactly
`docs/research/runner-check-only-e2e.md` containing `Restricted check-only bridge smoke test.` plus LF.
Unknown keys/paths/content, oversize or invalid JSON, invalid issue author/repo/state, failed checks,
stops and already claimed attempts prevent publication. It has no provider/credential/GitHub/shell
implementation by itself. Callbacks are trusted Work coordination, never selected by the issue.

`restricted-e2e-once.mjs` is an explicit driver for Issue #11 only. Default invocation is refused.
Its approved arguments specify the issue evidence, existing snapshot, durable state directory and
exact clean baseline SHA. The driver:
1. Verifies existing claude.ai/firstParty/Pro auth and the earlier credits-OFF confirmation marker.
   It does not read/copy/mount credential files or verify account billing settings independently.
2. Claims an exclusive durable attempt file before one provider invocation. Restarting with that
   state cannot retry the model. Work also invokes it under a nonblocking flock for this live trial.
3. Uses the existing CLI with safe-mode, all tools disabled, strict MCP config, no session persistence,
   max one turn, dontAsk, a 120s hard process-group timeout, local PAUSE and bounded output. The explicit
   transient setting disables autoContinueAtUsageLimit; it does not alter persistent settings.
   Only HOME/PATH/LANG/DISABLE_AUTOUPDATER are passed. No API-auth environment is inherited.
4. Validates model JSON before creating a new worktree/branch/document. The exact base must be clean;
   the target document must not exist. No hooks/fsmonitor/GPG signing run in trusted Git commands.
5. Runs current bwrap check with the existing trusted dependency/browser snapshot; no install.
6. Rechecks stop state, exact one-file/one-line diff and content before pushing only
   `codex/one-shot-e2e-issue-11`. Verifies remote main before/after. No force/main push or merge.
7. Returns fixed structured evidence. Work uses the connected GitHub tools to create one Draft PR,
   then independently reads its actual diff/head. Raw provider/check output is not published.

The state path is trusted operator configuration. Do not change it to evade the one-attempt guard.
This file does not approve reruns or any other issue. Provider failure has no orchestration retry.
CLI-internal transport retry behavior is not independently audited; the observed successful result
must show one turn, and CLI list-price estimates are not account billing evidence.

Remaining boundaries: the trusted CLI itself can access its original host authentication and network.
Disabling model tools is not OS isolation of the entire CLI. General agent tools, credential mounts,
egress proxy, polling, services, arbitrary code task support and merges remain outside this experiment.
The earlier `--once` remains disabled. A successful document smoke test is not complete unattended
development automation.

Implemented/reviewed by Work (coordination/validation); document authored by Claude in the live trial
only if actually observed. Mock tests use injected providers/publishers and no credentials/network.
