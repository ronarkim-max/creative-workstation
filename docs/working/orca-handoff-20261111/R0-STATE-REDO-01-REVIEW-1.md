# Independent first-submission review

VERDICT FAIL. Fixed criterion SR03 is unmet. Original frozen contract SHA256634277BCFBA9BF5AA3DC1EE5DDC6E492854C764AD96EE1E2E4951981B77849FC applies. No criteria added. Automatic correction1/3 authorized after persisting this finding. Other criteria remain pending comprehensive verification after correction.

Codex inspected helper/App/Skill diff and ran four focused unit files. All65 tests passed, including16 new helper tests. That coverage omits switching while the source insertion still has pending state.

SR03 evidence. With real createDocumentStore, simExampleProject, node.add and edge.connect transaction, add inserted-sim and connect coherence to FM. Prepare actual SimLive ledger and register chosen compatible snapshot through createFragmentStateHistory.insert. Before first application, create storeB from storeA's document so IDs match. Keep BOTH stores and call setActive(B). pendingState still has1 entry. Step actual SimLive using B document. stateResults becomes [{nodeId:'inserted-sim',ok:true}] and destination x becomes captured0.12300000339746475. Diagnostic exit1. This applies A-owned queued state into retained B. setActive currently changes only active variable, and keep retains A so no withdrawal occurs. The existing store-switch test consumes A's pending state before switching and misses this case.

Required correction only for SR03. Scope queued state to its owning active document across retained-store switches as already required by SR03. Preserve A's chosen unconsumed insertion state when appropriate on return and prevent unrelated B from consuming it. Cover retained A/B with matching node IDs, switch before first application, frameB, returnA, undo-before-application and discarded-store cleanup through real product helper/SimLive tests. Reuse existing STATE-SWITCH behavior and original payload ownership. All other frozen SR conditions and regression checks continue to apply.

Implementation counter0, correction_count1/3. No commit yet. Product baseline77ca303 remains. New ideas are deferred. Known supplementary skill/notices failures remain recorded for later independent regression classification.
