# Work-supervised development bridge (Issue #13)

User approval: “Sonnet 기본으로 Issue #13 제한적 운영 승인”. This permits active Work
coordination of already approved project goals, not unattended/background execution.
Work reads GitHub #7, project instructions and the concrete task issue. Work prepares
the trusted manifest and issue snapshot directly; the user does not relay prompts.

## Boundaries
- Sonnet 5.5 (`claude-sonnet-5-5`), existing claude.ai/firstParty/Pro login only.
- All model tools disabled, safe mode, strict MCP, one turn per call. No credential
  reading/copy/mount by the coordinator. The trusted CLI still uses its existing host
  authentication and network. This is NOT isolation of the entire Claude CLI.
- At most 3 calls per Task, each at most 300 seconds. Exclusive durable call files
  reserve a full 300 seconds before each call (maximum 900 seconds, including failures).
  The runner does not automatically retry. Provider error creates a durable STOP.
- The state root is trusted operator configuration; never reset/move it to bypass a
  call budget or STOP. A crashed active.lock must be investigated, not auto-deleted.
- CLI internal transport retries and account billing are not independently audited.
  The credits-OFF marker is historical user confirmation, not a live billing check.
- Only explicit ordinary source/test/research files; no commands from issue or model.
  Source contents remain untrusted until inspected. Generated app execution occurs
  only in the existing network-disabled bwrap check using the existing sealed snapshot.
- No installs, sudo, permission/Secrets changes, API metering/credits ON, services,
  egress proxy/firewall, main push, force push or merge. Product decision approvals are tracked separately in DECISION_REQUESTS.md (T03 five choices approved 2026-11-01).

## Trusted manifest
Exact object keys: version=1, taskId=`issue-N-slug`, issueNumber=N, baseSha (40 hex),
branch=`codex/issue-N-slug`, files, maxTotalBytes, check=`npm run check`.
Each file has path, beforeSha256 (null for new, exact SHA256 for existing), maxBytes.
Limits: 1..10 files, 64 KiB/file, 256 KiB total. Create/modify only; no rename/delete.
Paths are deliberately lowercase ASCII with no whitespace, dot components or hidden
segments. This conservative first implementation cannot edit camelCase filenames;
that is a declared restriction, not permission to rename existing files.
Allowed roots: app/src (ts/tsx/js/jsx/css), app/e2e (ts/tsx), docs/research (md).
Configurations, dependencies, hooks, secrets, archived decisions and agent instructions
remain protected even if accidentally included in a manifest. Work writes operational
documentation separately under its explicit approval, never through a generated patch.

## Running an approved Task
From the trusted clean bridge checkout on Linux:

```
node tools/claude-runner/task-runner.mjs --prepare MANIFEST ISSUE_JSON SNAPSHOT STATE_ROOT
```

The coordinator checks the exact checkout SHA and issue identity, binds immutable task
state to the manifest, reads only allowed source context, calls Pro once, validates the
complete proposal, creates a fresh detached worktree, checks paths/base/content/diff,
runs isolated npm run check, then writes prepared.json. Successful preparation is
immutable and cannot call the provider again. Failed validation/check can be explicitly
revised by Work within the same task's remaining call budget, never by an automatic loop.

Work reviews the actual files and diff against the issue acceptance criteria. Only then:

```
node tools/claude-runner/task-runner.mjs --publish-reviewed MANIFEST ISSUE_JSON SNAPSHOT STATE_ROOT
```

This verifies the saved successful check and exact unchanged proposal, commits on the
manifest's codex branch, verifies the commit parent/files/content, pushes that new branch
without force, and compares remote main before/after. Work creates a Draft PR through
the GitHub connector and independently checks its actual diff/head/draft state. A push
success followed by network/recording failure is an ambiguous external side effect;
inspect GitHub before recovery, never blindly rerun. main comparisons observe concurrent
changes; they cannot stop an unrelated actor from changing main.

## Trust and remaining limits
Work's manifest, base repo/configuration, state files, Git/Claude binaries, dependency
snapshot, kernel and local user are trusted. This does not protect against a malicious
same-UID process racing filesystem operations or tampering with prepared/check records.
Checks operate on a copied app and do not publish their mutations. Whole-worktree git
status, ignored-path rejection and exact committed blobs supplement file allowlists.
Some synchronous trusted Git/filesystem operations are bounded separately, not instantly
interruptible by PAUSE. Checks and provider have cancellation; PAUSE is checked between
publication stages. GitHub label-based mid-run cancellation is not implemented.
No recurring wakeups, polling or service is registered. Active Work coordination is
the supported completion scope; always-on unattended issue processing is separate.
