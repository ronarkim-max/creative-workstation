# Latest user model instruction — 2026-11-11

## CURRENT — user adopted cost review at2026-11-11T01:00Z

User: "이렇게 하자. 된거임?" This adopts the Opus-first operating recommendation in MODEL-COST-REVIEW-20261111.md and supersedes the historical all-Fable default below.

- Default Claude implementation/test/documentation worker: Claude Opus5.5 / medium (provider id claude-opus-5-5). Never auto-lower below medium.
- Use Opus5.5 / high for justified difficult cross-module state/history/debugging tasks.
- Reserve Fable5.2 / high for an identified hard problem where ordinary implementation is insufficient; not routine inventory, documentation or browser debugging. No parallel A/B model runs just to benchmark.
- Use a bounded handoff/new worker conversation for a NEW logical contract; preserve source-reading requirements, actual source-read receipts, frozen AC hash, branch/workspace, review evidence and correction counters. Do not silently clear or restart an active task.
- Required original reading BEFORE edits, self-tests and independent verification remain. Reduce repeated context/log dumps and unnecessary reruns, never acceptance quality.
- Keep one Claude writer and Codex coordinator-only role, max3 corrections, existing batch deadline/count, no payment/API/provider fallback/install/push/main merge. Model change never resets limits or grants scope.

Runtime status: last Fable correction worker actually reported stopped, no running tests. Existing uncommitted feedback implementation stays preserved at baseline7801266 plus diff. No agent launch/model-setting UI mutation was performed solely to demonstrate the policy; it would consume usage unnecessarily. Next authorized worker launch must explicitly select Opus5.5/medium via official worker-start --agent claude --model claude-opus-5-5 --effort medium in the SAME existing worktree (no --terminal, since reuse cannot select model). Do not send a development follow-up to the retained Fable worker expecting its model to change. Report actual exposed model after launch. If selection unavailable, stop/report instead of fallback.

Current contract model/effort clauses are execution metadata overridden by this latest user adoption, not altered product acceptance conditions. Frozen R0-STATE-FEEDBACK-01 SHA256 FAE555DD42668A344CA8E4CAA836680DDB6B52A81AE38562613B3243D2BC9A7C stays unchanged; SF01-SF06 unchanged; correction_count1/3 remains. Resumption starts with missing original conformance audit and SF05 count browser evidence. Original deadline2026-11-11T01:08:56Z remains, no automatic extension or new batch. Until actual launch, distinguish configured next-model policy from executed model.

## Historical instruction below — superseded for default model

User: "재개해 그리고 앞으로는 클로드한테 상황 봐서 모델 뭐 쓸지도 정해. 당분간은 새로나온 페이블 5.2를 메인으로 써보자"

Codex now selects Claude worker models based on task. Primary for now: Fable 5.2. Verified installed Orca provider identifier: claude-fable-5-2 (runtime bundle). For first R0 investigation choose high effort for cross-module/source reasoning. Do not silently fall back on failure, enable billing/API, or change global user settings. Record model and reason in every dispatch contract; distinguish requested vs actual model evidence. This current direct instruction supersedes older 'user chooses Opus settings personally' for worker model selection only; all cost/security gates remain.

Orca quota on resume: Claude session 0%, weekly 0%, fableWeekly 0%, status ok, updatedAt 1794348923667. Exactly ONE product task remains authorized, initial implementation attempts 0, corrective count 0/3. No continuous product queue is enabled.

## CURRENT addendum 2026-11-11T02:10Z (OPS-COST-01, latest user direction)
Codex: task selection, contracts, design/failure analysis, important final review. Claude: implementation and all UI/test execution (native-first per user). Default claude-opus-5-5/medium; high for demonstrated cross-module difficulty; Fable 5.2/high only as a deliberate bounded escalation for an identified unsolved hard problem BEFORE the correction cap is exhausted, inside the same 3-cap. After 3 failures the task is exhausted in runtime/state.json and other authorized work continues; Fable must not become a 4th repair. Routine receipts/log collection/check execution are done by tools/orca-pipeline, not model calls. No duplicate stronger-model A/B runs.
