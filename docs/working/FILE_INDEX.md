# 파일 색인 (CW-001) — 기계가 만든 목록

기준: 커밋 `27acf34` 위의 작업 트리 · git이 따라가는 파일 996개(이 색인 파일 자신은 뺌) · 만든 도구 `app/tools/file-index.ts`(`--check`로 지금 트리와 견줌).

**읽는 법(혼동하지 않게):** "종류"는 도구가 바이트를 읽어 잰 것이다 — text(앞 8KB에 0 바이트 없음) · binary · unread(읽기 오류, 이유를 적음).
**이 색인은 "내용을 누가 검토·검증했다"는 뜻이 아니다.** 검증된 내용은 시험 목록(`app/test-inventory.json`)과 `STATUS_REGISTRY.md`가 따로 말한다. 무시된 파일·빌드 산출물·외부 자료는 여기 없다(미조회).

합계: text 911 · binary 85 · unread 0

| 폴더(둘째 단계까지) | 파일 수 |
|---|---|
| (루트) | 7 |
| .claude/ralph-loop.local.md | 1 |
| .github/workflows | 2 |
| app/.gitignore | 1 |
| app/.oxlintrc.json | 1 |
| app/README.md | 1 |
| app/e2e | 63 |
| app/e2e-electron | 4 |
| app/fixtures | 10 |
| app/index.html | 1 |
| app/package-lock.json | 1 |
| app/package.json | 1 |
| app/playwright.config.ts | 1 |
| app/playwright.packaged.config.ts | 1 |
| app/public | 1 |
| app/pw-cw004.config.ts | 1 |
| app/src | 398 |
| app/test-inventory.json | 1 |
| app/tools | 35 |
| app/tsconfig.app.json | 1 |
| app/tsconfig.json | 1 |
| app/tsconfig.node.json | 1 |
| app/vite.config.ts | 1 |
| desktop/boot-log.cjs | 1 |
| desktop/boot-log.test.cjs | 1 |
| desktop/boot-probe.test.cjs | 1 |
| desktop/bridges.test.cjs | 1 |
| desktop/connections-blender.cjs | 1 |
| desktop/connections-live-max.cjs | 1 |
| desktop/connections-mcp.cjs | 1 |
| desktop/connections-osc.cjs | 1 |
| desktop/connections-picture.cjs | 1 |
| desktop/connections-shared.cjs | 1 |
| desktop/connections-td.cjs | 1 |
| desktop/connections.cjs | 1 |
| desktop/connections.test.cjs | 1 |
| desktop/integrations.test.cjs | 1 |
| desktop/ipc-parity.test.cjs | 1 |
| desktop/library-store.cjs | 1 |
| desktop/library-store.test.cjs | 1 |
| desktop/link-token.cjs | 1 |
| desktop/link-token.test.cjs | 1 |
| desktop/live-soak.cjs | 1 |
| desktop/live-soak.test.cjs | 1 |
| desktop/live-writes.test.cjs | 1 |
| desktop/local-models.test.cjs | 1 |
| desktop/main.cjs | 1 |
| desktop/max.test.cjs | 1 |
| desktop/mcp-build-picture.test.cjs | 1 |
| desktop/mcp-hub.cjs | 1 |
| desktop/mcp-hub.test.cjs | 1 |
| desktop/package-files.test.cjs | 1 |
| desktop/package.json | 1 |
| desktop/picture-health.test.cjs | 1 |
| desktop/preload.cjs | 1 |
| desktop/release-behavior.test.cjs | 1 |
| desktop/release-bundle.test.cjs | 1 |
| desktop/release-evidence.test.cjs | 1 |
| desktop/release-fuses.test.cjs | 1 |
| desktop/route-undo-value.test.cjs | 1 |
| desktop/shell.test.cjs | 1 |
| desktop/source-intake.cjs | 1 |
| desktop/source-intake.test.cjs | 1 |
| desktop/trust.test.cjs | 1 |
| desktop/window-options.test.cjs | 1 |
| docs/ARCHIVE_INDEX.md | 1 |
| docs/archive | 29 |
| docs/guides | 2 |
| docs/research | 3 |
| docs/working | 298 |
| integrations/.gitignore | 1 |
| integrations/README.md | 1 |
| integrations/blender-start.ps1 | 1 |
| integrations/blender_autostart.py | 1 |
| integrations/blender_bridge.py | 1 |
| integrations/creative_workstation.maxpat | 1 |
| integrations/creative_workstation.toe | 1 |
| integrations/install_blender_autostart.py | 1 |
| integrations/live-max | 10 |
| integrations/max_receiver.js | 1 |
| integrations/mcp_hub.py | 1 |
| integrations/td_pick.py | 1 |
| integrations/tests | 10 |
| integrations/touchdesigner_autostart.py | 1 |
| integrations/touchdesigner_refresh_bridge.py | 1 |
| integrations/touchdesigner_setup.py | 1 |
| integrations/tree | 7 |
| prompts/CHATGPT_DESIGN_REVIEW.md | 1 |
| prompts/CLAUDE_EVERY_SESSION.md | 1 |
| prompts/CLAUDE_FIRST_SESSION.md | 1 |
| prompts/CODEX_INDEPENDENT_REVIEW.md | 1 |
| prompts/DESIGN_CHANGE_HANDOFF.md | 1 |
| tools/claude-runner | 31 |
| tools/orca-pipeline | 3 |
| tools/package-mac.sh | 1 |
| tools/package-windows.sh | 1 |
| tools/release | 4 |

| 경로 | 종류 | 바이트 |
|---|---|---|
| `.claude/ralph-loop.local.md` | text | 859 |
| `.gitattributes` | text | 354 |
| `.github/workflows/check.yml` | text | 3287 |
| `.github/workflows/windows.yml` | text | 10400 |
| `.gitignore` | text | 173 |
| `AGENTS.md` | text | 18689 |
| `CLAUDE.md` | text | 3947 |
| `PROTOTYPE.md` | text | 4459 |
| `README_START_HERE.md` | text | 3115 |
| `app/.gitignore` | text | 352 |
| `app/.oxlintrc.json` | text | 245 |
| `app/README.md` | text | 1704 |
| `app/e2e-electron/boot-probe.cjs` | text | 9728 |
| `app/e2e-electron/fault-inject.cjs` | text | 6374 |
| `app/e2e-electron/playwright.electron.config.ts` | text | 338 |
| `app/e2e-electron/smoke.spec.ts` | text | 3468 |
| `app/e2e/adopt.spec.ts` | text | 5553 |
| `app/e2e/ai-loop.spec.ts` | text | 6340 |
| `app/e2e/artwork.spec.ts` | text | 39091 |
| `app/e2e/audio-real.spec.ts` | text | 10205 |
| `app/e2e/audio-select-mounted.spec.ts` | text | 1952 |
| `app/e2e/audio-select.spec.ts` | text | 9352 |
| `app/e2e/bridges.spec.ts` | text | 29315 |
| `app/e2e/causal-recorded.spec.ts` | text | 4895 |
| `app/e2e/cw309-resources.spec.ts` | text | 4900 |
| `app/e2e/cw604-tool-missing.spec.ts` | text | 4571 |
| `app/e2e/dock.spec.ts` | text | 4054 |
| `app/e2e/expr-closure.spec.ts` | text | 4708 |
| `app/e2e/expr-memory.spec.ts` | text | 4713 |
| `app/e2e/expr-picture.spec.ts` | text | 10786 |
| `app/e2e/external-pick.spec.ts` | text | 9834 |
| `app/e2e/fake-live.cjs` | text | 5766 |
| `app/e2e/fit.spec.ts` | text | 4277 |
| `app/e2e/fixtures.ts` | text | 5530 |
| `app/e2e/four-program.spec.ts` | text | 6318 |
| `app/e2e/fragment-state-feedback.spec.ts` | text | 13619 |
| `app/e2e/fragment-state-redo.spec.ts` | text | 12664 |
| `app/e2e/js-box-replay.spec.ts` | text | 16178 |
| `app/e2e/js-box-wav.spec.ts` | text | 7222 |
| `app/e2e/js-box.spec.ts` | text | 5771 |
| `app/e2e/loop-capture.spec.ts` | text | 23345 |
| `app/e2e/loop-external-fragments.spec.ts` | text | 35071 |
| `app/e2e/loop-external-motion.spec.ts` | text | 5171 |
| `app/e2e/loop-external-view.spec.ts` | text | 31824 |
| `app/e2e/loop-helpers.ts` | text | 1954 |
| `app/e2e/loop-library.spec.ts` | text | 16785 |
| `app/e2e/loop-live-links.spec.ts` | text | 27975 |
| `app/e2e/loop-mapping.spec.ts` | text | 21776 |
| `app/e2e/loop-quality.spec.ts` | text | 17005 |
| `app/e2e/loop-routes.spec.ts` | text | 20090 |
| `app/e2e/loop-sound.spec.ts` | text | 9325 |
| `app/e2e/loop-versions.spec.ts` | text | 21724 |
| `app/e2e/maxpat-file.spec.ts` | text | 15299 |
| `app/e2e/mic-permission.spec.ts` | text | 2367 |
| `app/e2e/mic.spec.ts` | text | 4042 |
| `app/e2e/midi.spec.ts` | text | 2816 |
| `app/e2e/node-tools.spec.ts` | text | 18176 |
| `app/e2e/notice-swallow.spec.ts` | text | 13189 |
| `app/e2e/pick-structure-trace.spec.ts` | text | 6572 |
| `app/e2e/pk19-access.spec.ts` | text | 22830 |
| `app/e2e/port-mount.spec.ts` | text | 4469 |
| `app/e2e/port.spec.ts` | text | 4691 |
| `app/e2e/preview.spec.ts` | text | 1580 |
| `app/e2e/principle-taker.spec.ts` | text | 31796 |
| `app/e2e/r0-one-lap.spec.ts` | text | 13648 |
| `app/e2e/real-wav.spec.ts` | text | 9714 |
| `app/e2e/route-undo-value.spec.ts` | text | 7257 |
| `app/e2e/save.ts` | text | 1899 |
| `app/e2e/scene.spec.ts` | text | 4780 |
| `app/e2e/shadow-apply.spec.ts` | text | 3463 |
| `app/e2e/sim.spec.ts` | text | 13837 |
| `app/e2e/skill-reuse.spec.ts` | text | 7824 |
| `app/e2e/smoke.spec.ts` | text | 32956 |
| `app/e2e/state-switch.spec.ts` | text | 6122 |
| `app/e2e/timeline-edit.spec.ts` | text | 7656 |
| `app/e2e/timeline.spec.ts` | text | 4946 |
| `app/e2e/trajectory-mount.spec.ts` | text | 2627 |
| `app/e2e/views.spec.ts` | text | 14063 |
| `app/e2e/wait.ts` | text | 4037 |
| `app/fixtures/ai-loop/pk12-cases.json` | text | 2696 |
| `app/fixtures/benchmarks/A-wind-mapper-fm.v3.json` | text | 7046 |
| `app/fixtures/benchmarks/A.baseline.json` | text | 582 |
| `app/fixtures/benchmarks/B-capture-transplant.v3.json` | text | 7049 |
| `app/fixtures/benchmarks/W1-first-artwork.v3.json` | text | 16204 |
| `app/fixtures/benchmarks/W2-ai-fire-law.v3.json` | text | 17854 |
| `app/fixtures/benchmarks/W3-ai-chaos-voice.v3.json` | text | 19827 |
| `app/fixtures/benchmarks/W4-relation-loop.v3.json` | text | 21165 |
| `app/fixtures/format/with-routes.v2.json` | text | 8629 |
| `app/fixtures/format/with-routes.v3.golden.json` | text | 14734 |
| `app/index.html` | text | 399 |
| `app/package-lock.json` | text | 126650 |
| `app/package.json` | text | 2240 |
| `app/playwright.config.ts` | text | 2541 |
| `app/playwright.packaged.config.ts` | text | 4028 |
| `app/public/favicon.svg` | text | 9522 |
| `app/pw-cw004.config.ts` | text | 503 |
| `app/src/app/App.test.tsx` | text | 5508 |
| `app/src/app/App.tsx` | text | 91656 |
| `app/src/app/StackCheckCanvas.tsx` | text | 1511 |
| `app/src/app/adopt-ui.test.tsx` | text | 6403 |
| `app/src/app/adopt-ui.tsx` | text | 17390 |
| `app/src/app/ai-evidence.ts` | text | 2986 |
| `app/src/app/ai-groups.test.ts` | text | 3947 |
| `app/src/app/ai-groups.ts` | text | 4332 |
| `app/src/app/ai-loop-panel.test.tsx` | text | 5266 |
| `app/src/app/ai-name.test.ts` | text | 970 |
| `app/src/app/ai-name.ts` | text | 996 |
| `app/src/app/ai-routes.ts` | text | 3591 |
| `app/src/app/app-notice.ts` | text | 322 |
| `app/src/app/app-to-td.test.ts` | text | 1163 |
| `app/src/app/app-to-td.ts` | text | 4579 |
| `app/src/app/audio-engine.test.ts` | text | 8792 |
| `app/src/app/audio-engine.ts` | text | 21950 |
| `app/src/app/audio-select.test.tsx` | text | 6582 |
| `app/src/app/audio-select.tsx` | text | 17145 |
| `app/src/app/auto-hide.test.ts` | text | 2580 |
| `app/src/app/auto-hide.ts` | text | 2273 |
| `app/src/app/bench-js.tsx` | text | 6345 |
| `app/src/app/branch-notes.test.ts` | text | 3201 |
| `app/src/app/branch-notes.ts` | text | 5060 |
| `app/src/app/bridges.ts` | text | 5103 |
| `app/src/app/cause-probe.ts` | text | 1002 |
| `app/src/app/command-palette.tsx` | text | 3846 |
| `app/src/app/connections.test.tsx` | text | 6666 |
| `app/src/app/connections.ts` | text | 19155 |
| `app/src/app/context-ai-actions.tsx` | text | 1088 |
| `app/src/app/context-menu.tsx` | text | 3030 |
| `app/src/app/control-bar.tsx` | text | 1440 |
| `app/src/app/cube.ts` | text | 1065 |
| `app/src/app/design.css` | text | 31263 |
| `app/src/app/dock-model.test.ts` | text | 8231 |
| `app/src/app/dock-model.ts` | text | 4294 |
| `app/src/app/dock-workspace.tsx` | text | 4335 |
| `app/src/app/editing.ts` | text | 487 |
| `app/src/app/expr-picture-render.test.ts` | text | 3248 |
| `app/src/app/expr-picture-render.ts` | text | 9174 |
| `app/src/app/external-build-undo.test.ts` | text | 2524 |
| `app/src/app/external-edits.test.ts` | text | 1436 |
| `app/src/app/external-edits.ts` | text | 22563 |
| `app/src/app/external-error.test.ts` | text | 1586 |
| `app/src/app/external-error.ts` | text | 1169 |
| `app/src/app/external-panel.tsx` | text | 15505 |
| `app/src/app/external-picture.tsx` | text | 21287 |
| `app/src/app/external-tx.test.ts` | text | 19327 |
| `app/src/app/external-tx.ts` | text | 23289 |
| `app/src/app/external-undo-unknown.test.ts` | text | 5289 |
| `app/src/app/fit-workspace.tsx` | text | 8388 |
| `app/src/app/form-render.ts` | text | 9764 |
| `app/src/app/four-panel.tsx` | text | 3654 |
| `app/src/app/fragment-bench.test.tsx` | text | 7971 |
| `app/src/app/fragment-bench.tsx` | text | 27926 |
| `app/src/app/fragment-state-feedback.test.ts` | text | 11517 |
| `app/src/app/fragment-state-feedback.ts` | text | 3272 |
| `app/src/app/fragment-state-history.test.ts` | text | 42580 |
| `app/src/app/fragment-state-history.ts` | text | 8729 |
| `app/src/app/free-panel.tsx` | text | 11893 |
| `app/src/app/hint.tsx` | text | 847 |
| `app/src/app/inspector.tsx` | text | 15198 |
| `app/src/app/js-box-client.ts` | text | 21915 |
| `app/src/app/js-box-core.ts` | text | 8281 |
| `app/src/app/js-box-editor.tsx` | text | 4653 |
| `app/src/app/js-box-replay-live.test.ts` | text | 7978 |
| `app/src/app/js-box-worker.ts` | text | 1497 |
| `app/src/app/js-box.test.ts` | text | 27611 |
| `app/src/app/js-box.ts` | text | 2276 |
| `app/src/app/knob-style.ts` | text | 1141 |
| `app/src/app/library-backend.test.ts` | text | 5011 |
| `app/src/app/library-backend.ts` | text | 6424 |
| `app/src/app/library-capture.ts` | text | 7429 |
| `app/src/app/library-hooks.ts` | text | 4465 |
| `app/src/app/library-paste.ts` | text | 7142 |
| `app/src/app/links-doc.ts` | text | 2088 |
| `app/src/app/list-selection.test.ts` | text | 1520 |
| `app/src/app/list-selection.ts` | text | 1694 |
| `app/src/app/local-ai-error.test.ts` | text | 905 |
| `app/src/app/local-ai-error.ts` | text | 806 |
| `app/src/app/loop-ui.tsx` | text | 39344 |
| `app/src/app/manual-data.test.ts` | text | 4396 |
| `app/src/app/manual-data.ts` | text | 14191 |
| `app/src/app/manual-panel.tsx` | text | 2394 |
| `app/src/app/manual-truth.test.ts` | text | 4175 |
| `app/src/app/maxpat-file-taker.tsx` | text | 16372 |
| `app/src/app/medium.ts` | text | 418 |
| `app/src/app/merge-ui.tsx` | text | 11369 |
| `app/src/app/mesh-panel.tsx` | text | 6360 |
| `app/src/app/mesh-runner.test.ts` | text | 8521 |
| `app/src/app/mesh-runner.ts` | text | 18819 |
| `app/src/app/mic-badge.tsx` | text | 835 |
| `app/src/app/mic-device.test.tsx` | text | 4852 |
| `app/src/app/mic-device.ts` | text | 5725 |
| `app/src/app/midi-device.ts` | text | 3135 |
| `app/src/app/node-tools.test.ts` | text | 4103 |
| `app/src/app/node-tools.tsx` | text | 5143 |
| `app/src/app/notice-queue.test.ts` | text | 10747 |
| `app/src/app/notice-queue.ts` | text | 5233 |
| `app/src/app/notice-toast.tsx` | text | 3429 |
| `app/src/app/notices.tsx` | text | 5036 |
| `app/src/app/object-ui.tsx` | text | 26600 |
| `app/src/app/pane-refit.test.ts` | text | 731 |
| `app/src/app/pane-refit.ts` | text | 1704 |
| `app/src/app/panel-icon.tsx` | text | 893 |
| `app/src/app/panel-rect.test.ts` | text | 4527 |
| `app/src/app/panel-rect.ts` | text | 1928 |
| `app/src/app/panels.tsx` | text | 25971 |
| `app/src/app/param-controls.tsx` | text | 6479 |
| `app/src/app/parameter-step.test.ts` | text | 2574 |
| `app/src/app/parameter-step.ts` | text | 1062 |
| `app/src/app/pick-structure-trace.test.tsx` | text | 13275 |
| `app/src/app/pick-tear.test.ts` | text | 2165 |
| `app/src/app/pick-tear.ts` | text | 1196 |
| `app/src/app/picture-mix-ui.tsx` | text | 1904 |
| `app/src/app/picture-names.ts` | text | 213 |
| `app/src/app/picture-note.test.ts` | text | 3669 |
| `app/src/app/preview-quality.test.ts` | text | 1661 |
| `app/src/app/preview-quality.ts` | text | 3389 |
| `app/src/app/preview-ui.tsx` | text | 4481 |
| `app/src/app/principle-taker.tsx` | text | 15138 |
| `app/src/app/recovery-bounds.test.ts` | text | 5441 |
| `app/src/app/recovery-ui.tsx` | text | 8212 |
| `app/src/app/recovery.test.ts` | text | 5341 |
| `app/src/app/recovery.ts` | text | 7517 |
| `app/src/app/render-wav.ts` | text | 5885 |
| `app/src/app/resize-math.test.ts` | text | 3579 |
| `app/src/app/resize-math.ts` | text | 2339 |
| `app/src/app/result-clock.ts` | text | 585 |
| `app/src/app/result-stage.tsx` | text | 39082 |
| `app/src/app/result-tools.tsx` | text | 2362 |
| `app/src/app/route-runner.ts` | text | 12868 |
| `app/src/app/route-ui.tsx` | text | 19672 |
| `app/src/app/route-undo.test.ts` | text | 14159 |
| `app/src/app/route-undo.ts` | text | 16769 |
| `app/src/app/scene-bar.tsx` | text | 7805 |
| `app/src/app/shadow-apply.test.ts` | text | 5382 |
| `app/src/app/shadow-apply.ts` | text | 3803 |
| `app/src/app/skill-tools.tsx` | text | 20439 |
| `app/src/app/sound-ui.tsx` | text | 2999 |
| `app/src/app/sparkline.tsx` | text | 935 |
| `app/src/app/stream-ui.tsx` | text | 2664 |
| `app/src/app/structure-live-takers.tsx` | text | 26228 |
| `app/src/app/structure.tsx` | text | 28809 |
| `app/src/app/td-filmstrip.tsx` | text | 1645 |
| `app/src/app/td-pick-structure-link.test.tsx` | text | 4228 |
| `app/src/app/td-structure-view.tsx` | text | 46975 |
| `app/src/app/theme-crisp.css` | text | 27945 |
| `app/src/app/theme-v2.css` | text | 42321 |
| `app/src/app/toast.test.tsx` | text | 1086 |
| `app/src/app/transport-follow.test.ts` | text | 622 |
| `app/src/app/transport-follow.ts` | text | 2122 |
| `app/src/app/use-external-link.test.tsx` | text | 3593 |
| `app/src/app/use-external-link.ts` | text | 6257 |
| `app/src/app/use-notice-queue.ts` | text | 2573 |
| `app/src/app/version-save.ts` | text | 1582 |
| `app/src/app/version-tree.tsx` | text | 16870 |
| `app/src/app/view-coverage.test.ts` | text | 1245 |
| `app/src/app/view-preferences.test.ts` | text | 10144 |
| `app/src/app/view-preferences.ts` | text | 6063 |
| `app/src/app/view.test.ts` | text | 3692 |
| `app/src/app/view.ts` | text | 3739 |
| `app/src/app/viewport-memory.test.ts` | text | 2031 |
| `app/src/app/viewport-memory.ts` | text | 2614 |
| `app/src/app/work-timeline.tsx` | text | 7035 |
| `app/src/app/workspace.css` | text | 53737 |
| `app/src/index.css` | text | 2961 |
| `app/src/loop/adopt-apply.ts` | text | 7381 |
| `app/src/loop/adopt-compare.ts` | text | 26366 |
| `app/src/loop/adopt-plan.ts` | text | 9855 |
| `app/src/loop/adopt-state.ts` | text | 11448 |
| `app/src/loop/adopt.test.ts` | text | 29212 |
| `app/src/loop/ai-apply-policy.ts` | text | 1953 |
| `app/src/loop/ai-loop.test.ts` | text | 21636 |
| `app/src/loop/ai-new-work.test.ts` | text | 2916 |
| `app/src/loop/ai-observe.ts` | text | 12243 |
| `app/src/loop/ai-plan.ts` | text | 31706 |
| `app/src/loop/artwork.ts` | text | 5089 |
| `app/src/loop/audio-selection.test.ts` | text | 27418 |
| `app/src/loop/audio-selection.ts` | text | 46197 |
| `app/src/loop/benchmarks.test.ts` | text | 8279 |
| `app/src/loop/bindings.ts` | text | 2457 |
| `app/src/loop/blend-source.fixture.json` | text | 31599 |
| `app/src/loop/blend-source.ts` | text | 34028 |
| `app/src/loop/blend-toe-knowledge.test.ts` | text | 17919 |
| `app/src/loop/blend-toe-knowledge.ts` | text | 20770 |
| `app/src/loop/blender-motion.test.ts` | text | 2741 |
| `app/src/loop/blender-motion.ts` | text | 3834 |
| `app/src/loop/blender-pick-panel.test.tsx` | text | 3798 |
| `app/src/loop/blender-pick.fixture.json` | text | 10550 |
| `app/src/loop/blender-pick.test.ts` | text | 9485 |
| `app/src/loop/blender-pick.ts` | text | 20582 |
| `app/src/loop/branch-compare.test.ts` | text | 2835 |
| `app/src/loop/branch-compare.ts` | text | 4737 |
| `app/src/loop/branch.test.ts` | text | 4889 |
| `app/src/loop/branch.ts` | text | 15487 |
| `app/src/loop/capture.ts` | text | 4185 |
| `app/src/loop/causal-external.test.ts` | text | 6417 |
| `app/src/loop/causal-external.ts` | text | 11958 |
| `app/src/loop/causal-intervention.test.ts` | text | 20735 |
| `app/src/loop/causal-intervention.ts` | text | 45627 |
| `app/src/loop/closure.ts` | text | 7687 |
| `app/src/loop/control-graph.test.ts` | text | 8735 |
| `app/src/loop/control-graph.ts` | text | 14633 |
| `app/src/loop/cut.ts` | text | 24163 |
| `app/src/loop/cw1002-limits.test.ts` | text | 7611 |
| `app/src/loop/cw307-units.test.ts` | text | 4019 |
| `app/src/loop/cw309-resources.test.ts` | text | 3699 |
| `app/src/loop/cw601-port.test.ts` | text | 4446 |
| `app/src/loop/cw603-media.test.ts` | text | 4980 |
| `app/src/loop/evidence-observer.test.ts` | text | 2649 |
| `app/src/loop/evidence-observer.ts` | text | 22030 |
| `app/src/loop/executor-contract.test.ts` | text | 10210 |
| `app/src/loop/executor-contract.ts` | text | 12996 |
| `app/src/loop/expr-picture.test.ts` | text | 10081 |
| `app/src/loop/expr-picture.ts` | text | 7328 |
| `app/src/loop/expr-voice.test.ts` | text | 19837 |
| `app/src/loop/expr-voice.ts` | text | 10706 |
| `app/src/loop/external-fragment.test.ts` | text | 19210 |
| `app/src/loop/external-fragment.ts` | text | 23266 |
| `app/src/loop/external-history.test.ts` | text | 3778 |
| `app/src/loop/external-history.ts` | text | 8793 |
| `app/src/loop/external-transaction.test.ts` | text | 5644 |
| `app/src/loop/external-transaction.ts` | text | 10741 |
| `app/src/loop/fast-path.test.ts` | text | 5709 |
| `app/src/loop/fidelity.test.ts` | text | 1487 |
| `app/src/loop/fidelity.ts` | text | 4772 |
| `app/src/loop/fixtures/maxpat/A-irregular.maxpat` | text | 26509 |
| `app/src/loop/fixtures/maxpat/C-saved-before-edit.maxpat` | text | 1525 |
| `app/src/loop/fixtures/maxpat/broken.maxpat` | text | 113 |
| `app/src/loop/fixtures/maxpat/voice.maxpat` | text | 2625 |
| `app/src/loop/fm.test.ts` | text | 2903 |
| `app/src/loop/fm.ts` | text | 4669 |
| `app/src/loop/form3d.test.ts` | text | 8946 |
| `app/src/loop/form3d.ts` | text | 20910 |
| `app/src/loop/four-program.test.ts` | text | 6951 |
| `app/src/loop/four-program.ts` | text | 11397 |
| `app/src/loop/fragment.test.ts` | text | 9255 |
| `app/src/loop/fragment.ts` | text | 9040 |
| `app/src/loop/frame-times.ts` | text | 885 |
| `app/src/loop/gesture-control.ts` | text | 2101 |
| `app/src/loop/groove.test.ts` | text | 8203 |
| `app/src/loop/groove.ts` | text | 9322 |
| `app/src/loop/invent.ts` | text | 2130 |
| `app/src/loop/inverse.test.ts` | text | 3450 |
| `app/src/loop/inverse.ts` | text | 6722 |
| `app/src/loop/js-box-replay.test.ts` | text | 8659 |
| `app/src/loop/js-box.test.ts` | text | 6548 |
| `app/src/loop/js-box.ts` | text | 1153 |
| `app/src/loop/law-variants.ts` | text | 6756 |
| `app/src/loop/library-transfer.test.ts` | text | 4100 |
| `app/src/loop/library.test.ts` | text | 2483 |
| `app/src/loop/library.ts` | text | 24190 |
| `app/src/loop/live-clip.test.ts` | text | 2074 |
| `app/src/loop/live-clip.ts` | text | 4488 |
| `app/src/loop/live-input.test.ts` | text | 4188 |
| `app/src/loop/live-input.ts` | text | 6623 |
| `app/src/loop/loop.test.ts` | text | 7710 |
| `app/src/loop/max-to-expr.test.ts` | text | 4431 |
| `app/src/loop/max-to-expr.ts` | text | 8059 |
| `app/src/loop/maxpat-analyze.test.ts` | text | 12163 |
| `app/src/loop/maxpat-analyze.ts` | text | 34908 |
| `app/src/loop/maxpat-candidates.test.ts` | text | 6495 |
| `app/src/loop/maxpat-candidates.ts` | text | 9076 |
| `app/src/loop/maxpat-capability.test.ts` | text | 19867 |
| `app/src/loop/maxpat-capability.ts` | text | 31519 |
| `app/src/loop/maxpat-rule.test.ts` | text | 10571 |
| `app/src/loop/maxpat-rule.ts` | text | 32181 |
| `app/src/loop/maxpat-source.test.ts` | text | 4938 |
| `app/src/loop/maxpat-source.ts` | text | 13914 |
| `app/src/loop/merge.test.ts` | text | 8228 |
| `app/src/loop/merge.ts` | text | 16211 |
| `app/src/loop/mesh.test.ts` | text | 7548 |
| `app/src/loop/mesh.ts` | text | 17087 |
| `app/src/loop/mic-input.test.ts` | text | 4414 |
| `app/src/loop/mic-input.ts` | text | 8038 |
| `app/src/loop/midi-input.test.ts` | text | 6500 |
| `app/src/loop/midi-input.ts` | text | 9247 |
| `app/src/loop/object.test.ts` | text | 5201 |
| `app/src/loop/object.ts` | text | 11804 |
| `app/src/loop/oscillators.ts` | text | 6846 |
| `app/src/loop/p5-capture.test.ts` | text | 12604 |
| `app/src/loop/p6.test.ts` | text | 10532 |
| `app/src/loop/p7.test.ts` | text | 9328 |
| `app/src/loop/p8.test.ts` | text | 12302 |
| `app/src/loop/particles.test.ts` | text | 6435 |
| `app/src/loop/particles.ts` | text | 14170 |
| `app/src/loop/paste.test.ts` | text | 3380 |
| `app/src/loop/paste.ts` | text | 5378 |
| `app/src/loop/pd02-ai.test.ts` | text | 9346 |
| `app/src/loop/pd03-pick.test.ts` | text | 6806 |
| `app/src/loop/pd04-cut.test.ts` | text | 6053 |
| `app/src/loop/pd05-assemble.test.ts` | text | 4310 |
| `app/src/loop/pd08-relation.test.ts` | text | 8318 |
| `app/src/loop/pd09-branch.test.ts` | text | 7957 |
| `app/src/loop/pd10-tool.test.ts` | text | 7352 |
| `app/src/loop/perf-model.test.ts` | text | 2562 |
| `app/src/loop/picture-mix.test.ts` | text | 1413 |
| `app/src/loop/picture-mix.ts` | text | 2862 |
| `app/src/loop/picture-monitor.test.ts` | text | 2276 |
| `app/src/loop/picture-monitor.ts` | text | 2674 |
| `app/src/loop/plan.test.ts` | text | 13041 |
| `app/src/loop/plan.ts` | text | 18073 |
| `app/src/loop/port-compare.ts` | text | 12165 |
| `app/src/loop/port-hints.ts` | text | 5324 |
| `app/src/loop/port-map.ts` | text | 8321 |
| `app/src/loop/port-plan.ts` | text | 20340 |
| `app/src/loop/port-run.ts` | text | 7113 |
| `app/src/loop/port-state.ts` | text | 7105 |
| `app/src/loop/port.test.ts` | text | 24329 |
| `app/src/loop/preview.test.ts` | text | 5145 |
| `app/src/loop/preview.ts` | text | 2595 |
| `app/src/loop/recording.test.ts` | text | 4040 |
| `app/src/loop/recording.ts` | text | 3692 |
| `app/src/loop/regression-cw209.test.ts` | text | 4733 |
| `app/src/loop/result-selection.test.ts` | text | 4880 |
| `app/src/loop/result-selection.ts` | text | 6181 |
| `app/src/loop/routes.test.ts` | text | 4806 |
| `app/src/loop/routes.ts` | text | 7038 |
| `app/src/loop/scene.test.ts` | text | 6145 |
| `app/src/loop/scene.ts` | text | 6186 |
| `app/src/loop/selection-contract.test.ts` | text | 1883 |
| `app/src/loop/selection-contract.ts` | text | 4569 |
| `app/src/loop/sensor-input.test.ts` | text | 4808 |
| `app/src/loop/sensor-input.ts` | text | 6564 |
| `app/src/loop/shadow.test.ts` | text | 12243 |
| `app/src/loop/shadow.ts` | text | 10953 |
| `app/src/loop/signal.ts` | text | 1897 |
| `app/src/loop/sim-live.ts` | text | 26908 |
| `app/src/loop/skill-apply.ts` | text | 28694 |
| `app/src/loop/skill-evidence.ts` | text | 29326 |
| `app/src/loop/skill-reuse.test.ts` | text | 39832 |
| `app/src/loop/skill-value-name.test.ts` | text | 2313 |
| `app/src/loop/skill.ts` | text | 21990 |
| `app/src/loop/start.test.ts` | text | 10297 |
| `app/src/loop/start.ts` | text | 18160 |
| `app/src/loop/stream.test.ts` | text | 5722 |
| `app/src/loop/stream.ts` | text | 9015 |
| `app/src/loop/support-line.test.ts` | text | 2066 |
| `app/src/loop/td-link.test.ts` | text | 1578 |
| `app/src/loop/td-link.ts` | text | 1495 |
| `app/src/loop/td-pick.fixtures.json` | text | 13259 |
| `app/src/loop/td-pick.test.ts` | text | 10841 |
| `app/src/loop/td-pick.ts` | text | 22435 |
| `app/src/loop/td-structure.test.ts` | text | 11926 |
| `app/src/loop/td-structure.ts` | text | 15795 |
| `app/src/loop/templates.ts` | text | 3820 |
| `app/src/loop/time.test.ts` | text | 5207 |
| `app/src/loop/time.ts` | text | 11934 |
| `app/src/loop/toe-source.fixture.json` | text | 9331 |
| `app/src/loop/toe-source.ts` | text | 18392 |
| `app/src/loop/trace.ts` | text | 3418 |
| `app/src/loop/trajectory-audio.test.ts` | text | 7655 |
| `app/src/loop/trajectory-remap.ts` | text | 4486 |
| `app/src/loop/trajectory.test.ts` | text | 20716 |
| `app/src/loop/trajectory.ts` | text | 63378 |
| `app/src/loop/tree-work.test.ts` | text | 4953 |
| `app/src/loop/tree-work.ts` | text | 7938 |
| `app/src/loop/ucr-slice.test.ts` | text | 7611 |
| `app/src/loop/work-timeline.test.ts` | text | 2704 |
| `app/src/loop/work-timeline.ts` | text | 3799 |
| `app/src/main.tsx` | text | 688 |
| `app/src/model/commands.test.ts` | text | 14866 |
| `app/src/model/commands.ts` | text | 37560 |
| `app/src/model/contract.test.ts` | text | 6806 |
| `app/src/model/execution.test.ts` | text | 19153 |
| `app/src/model/execution.ts` | text | 16100 |
| `app/src/model/expr-compile.test.ts` | text | 6131 |
| `app/src/model/expr-glsl.test.ts` | text | 3496 |
| `app/src/model/expr-glsl.ts` | text | 6438 |
| `app/src/model/expr-memory.test.ts` | text | 14682 |
| `app/src/model/expr-wasm.test.ts` | text | 8693 |
| `app/src/model/expr-wasm.ts` | text | 7723 |
| `app/src/model/expr.ts` | text | 27293 |
| `app/src/model/fixes.test.ts` | text | 2744 |
| `app/src/model/fixes.ts` | text | 3507 |
| `app/src/model/format.test.ts` | text | 4683 |
| `app/src/model/format.ts` | text | 24986 |
| `app/src/model/history.test.ts` | text | 15001 |
| `app/src/model/history.ts` | text | 16916 |
| `app/src/model/js-box.ts` | text | 842 |
| `app/src/model/links.test.ts` | text | 12328 |
| `app/src/model/links.ts` | text | 9594 |
| `app/src/model/model.test.ts` | text | 12374 |
| `app/src/model/relation-ports.ts` | text | 1617 |
| `app/src/model/replay.ts` | text | 3180 |
| `app/src/model/seed.ts` | text | 4637 |
| `app/src/model/session.test.ts` | text | 19241 |
| `app/src/model/session.ts` | text | 19987 |
| `app/src/model/types-contract.test.ts` | text | 6713 |
| `app/src/model/types.ts` | text | 14064 |
| `app/src/model/units.ts` | text | 3362 |
| `app/src/model/validate.ts` | text | 11088 |
| `app/src/test/setup.ts` | text | 531 |
| `app/src/worklets/cw-expr-voice.ts` | text | 12236 |
| `app/src/worklets/cw-tap.ts` | text | 3041 |
| `app/src/worklets/url.test.ts` | text | 683 |
| `app/src/worklets/url.ts` | text | 1114 |
| `app/test-inventory.json` | text | 371208 |
| `app/tools/ai-loop-compare.test.ts` | text | 8008 |
| `app/tools/ai-loop-compare.ts` | text | 12623 |
| `app/tools/arch-budget.json` | text | 794 |
| `app/tools/arch.test.ts` | text | 3126 |
| `app/tools/arch.ts` | text | 9968 |
| `app/tools/bench-baseline.ts` | text | 1310 |
| `app/tools/check-changed.ts` | text | 7054 |
| `app/tools/csp-parity.test.ts` | text | 997 |
| `app/tools/csp.test.ts` | text | 1415 |
| `app/tools/cw.test.ts` | text | 6935 |
| `app/tools/cw.ts` | text | 9610 |
| `app/tools/docs-rules.test.ts` | text | 1633 |
| `app/tools/e2e-impact.ts` | text | 2536 |
| `app/tools/equivalence-ui.test.ts` | text | 5459 |
| `app/tools/equivalence.test.ts` | text | 9633 |
| `app/tools/evidence.test.ts` | text | 3054 |
| `app/tools/evidence.ts` | text | 5501 |
| `app/tools/expr-glsl-gpu-check.ts` | text | 7791 |
| `app/tools/file-index.ts` | text | 4187 |
| `app/tools/inventory-early.ts` | text | 4038 |
| `app/tools/license-texts/react-remove-scroll-bar.txt` | text | 1278 |
| `app/tools/local-ci.ts` | text | 14354 |
| `app/tools/notices.test.ts` | text | 731 |
| `app/tools/notices.ts` | text | 4616 |
| `app/tools/passed.ts` | text | 2662 |
| `app/tools/pd11-shots.ts` | text | 2511 |
| `app/tools/pk19-a11y-action.mjs` | text | 5084 |
| `app/tools/since.ts` | text | 3264 |
| `app/tools/soak.mjs` | text | 4479 |
| `app/tools/source-gate-core.ts` | text | 16915 |
| `app/tools/source-gate-spec.ts` | text | 5464 |
| `app/tools/source-gate.test.ts` | text | 12950 |
| `app/tools/source-gate.ts` | text | 16225 |
| `app/tools/test-inventory.ts` | text | 7367 |
| `app/tools/where.ts` | text | 1277 |
| `app/tsconfig.app.json` | text | 713 |
| `app/tsconfig.json` | text | 119 |
| `app/tsconfig.node.json` | text | 634 |
| `app/vite.config.ts` | text | 3568 |
| `desktop-package.ps1` | text | 3840 |
| `desktop/boot-log.cjs` | text | 2863 |
| `desktop/boot-log.test.cjs` | text | 2127 |
| `desktop/boot-probe.test.cjs` | text | 11366 |
| `desktop/bridges.test.cjs` | text | 27199 |
| `desktop/connections-blender.cjs` | text | 8576 |
| `desktop/connections-live-max.cjs` | text | 18667 |
| `desktop/connections-mcp.cjs` | text | 19156 |
| `desktop/connections-osc.cjs` | text | 14856 |
| `desktop/connections-picture.cjs` | text | 26420 |
| `desktop/connections-shared.cjs` | text | 1378 |
| `desktop/connections-td.cjs` | text | 11992 |
| `desktop/connections.cjs` | text | 28290 |
| `desktop/connections.test.cjs` | text | 52403 |
| `desktop/integrations.test.cjs` | text | 16493 |
| `desktop/ipc-parity.test.cjs` | text | 7691 |
| `desktop/library-store.cjs` | text | 3920 |
| `desktop/library-store.test.cjs` | text | 3868 |
| `desktop/link-token.cjs` | text | 1137 |
| `desktop/link-token.test.cjs` | text | 4305 |
| `desktop/live-soak.cjs` | text | 7418 |
| `desktop/live-soak.test.cjs` | text | 6349 |
| `desktop/live-writes.test.cjs` | text | 27709 |
| `desktop/local-models.test.cjs` | text | 5450 |
| `desktop/main.cjs` | text | 23193 |
| `desktop/max.test.cjs` | text | 5141 |
| `desktop/mcp-build-picture.test.cjs` | text | 4007 |
| `desktop/mcp-hub.cjs` | text | 7367 |
| `desktop/mcp-hub.test.cjs` | text | 4688 |
| `desktop/package-files.test.cjs` | text | 2672 |
| `desktop/package.json` | text | 108 |
| `desktop/picture-health.test.cjs` | text | 12644 |
| `desktop/preload.cjs` | text | 8712 |
| `desktop/release-behavior.test.cjs` | text | 9539 |
| `desktop/release-bundle.test.cjs` | text | 6696 |
| `desktop/release-evidence.test.cjs` | text | 8004 |
| `desktop/release-fuses.test.cjs` | text | 7052 |
| `desktop/route-undo-value.test.cjs` | text | 5887 |
| `desktop/shell.test.cjs` | text | 9603 |
| `desktop/source-intake.cjs` | text | 12690 |
| `desktop/source-intake.test.cjs` | text | 13854 |
| `desktop/trust.test.cjs` | text | 3317 |
| `desktop/window-options.test.cjs` | text | 944 |
| `docs/ARCHIVE_INDEX.md` | text | 4801 |
| `docs/archive/00_새대화_인계안내.md` | text | 52154 |
| `docs/archive/01_프로젝트_연구보고서_전체맥락.md` | text | 93935 |
| `docs/archive/02_프로토타입_설계명세서_협의용.md` | text | 135687 |
| `docs/archive/03_의사결정기록_연대기_채택보류폐기.md` | text | 102930 |
| `docs/archive/04_구현현황_프로토타입범위_검증계획.md` | text | 66020 |
| `docs/archive/05_공식매뉴얼_비교조사_레지스터.md` | text | 39581 |
| `docs/archive/06_비정형_창작조작_공식선례_탐색.md` | text | 13339 |
| `docs/archive/07_세부_파라미터_컨트롤_패턴_카탈로그.md` | text | 16126 |
| `docs/archive/08_AI_스킬_라이브러리_및_AI친화_코드_아키텍처_연구.md` | text | 22804 |
| `docs/archive/09_스킬_제작_테스트_관리_UX_비교연구.md` | text | 13816 |
| `docs/archive/10_실험결과_부분채택_충돌해결_UX_연구.md` | text | 7792 |
| `docs/archive/11_호환성_자율성_보장범위_아키텍처_검증연구.md` | text | 12956 |
| `docs/archive/12_외부도구_대체_AI우선_자체엔진_비상계획.md` | text | 10360 |
| `docs/archive/13_ArtCraft식_AI기반_독립재구현_주전략.md` | text | 10054 |
| `docs/archive/14_오디오_GPU_이벤트_통합그래프_실행모델_공식비교연구.md` | text | 12753 |
| `docs/archive/15_단일작품_통합실행_저지연_아키텍처_재검토.md` | text | 20839 |
| `docs/archive/16_스마트_매체간_연결_단위_시간_변환_UX_연구.md` | text | 9681 |
| `docs/archive/17_다중_파라미터_모듈레이션_자동화_AI수정_합성정책_연구.md` | text | 9075 |
| `docs/archive/18_실시간_AI_인간_동시편집_무중단_적용_아키텍처_연구.md` | text | 9622 |
| `docs/archive/19_변경적용시점_공통시간축_교차매체_동기화_UX_연구.md` | text | 10344 |
| `docs/archive/20_저지연_출력_실측동기화_캘리브레이션_연구.md` | text | 10363 |
| `docs/archive/21_통합그래프_컴파일러_메모리_GPU_CPU_저지연_최적화_공식연구.md` | text | 13336 |
| `docs/archive/22_프로젝트_목적_예술적방향_개발판단기준_리마인드.md` | text | 10152 |
| `docs/archive/23_새로운_창작방식_핵심원리와_작업경험_선언서.md` | text | 13843 |
| `docs/archive/24_현상포착_원리탐구_새표현도구화_창작UX_연구.md` | text | 12036 |
| `docs/archive/25_포착부분_자유해체_변형_재조합_이식_창작시스템_연구.md` | text | 14518 |
| `docs/archive/26_자유포착경계_선택식_의존성컷_다매체_UX_연구.md` | text | 15026 |
| `docs/archive/27_Laya_Jev_비LLM_전문AI_협업_창작_아키텍처_연구.md` | text | 8054 |
| `docs/archive/28_Laya_우선_전문AI_후보_창작모델_포트폴리오.md` | text | 6793 |
| `docs/guides/AI_COLLABORATION_GUIDE.md` | text | 4436 |
| `docs/guides/SETUP_WINDOWS_WSL2.md` | text | 3989 |
| `docs/research/INDEX.md` | text | 731 |
| `docs/research/R-UI001-T01-stack.md` | text | 4758 |
| `docs/research/R-UI001-T03-command-undo.md` | text | 9441 |
| `docs/working/ARCH_T03_MODEL_COMMAND.md` | text | 16577 |
| `docs/working/BASELINE_AND_RESPONSIBILITY_20261114.md` | text | 5913 |
| `docs/working/BENCHMARK_WORKS_CW007.md` | text | 3898 |
| `docs/working/BORROWING_LEDGER.md` | text | 8772 |
| `docs/working/BUGFIX_PLAN_20261106.md` | text | 14996 |
| `docs/working/CONCEPT_MAP.md` | text | 4191 |
| `docs/working/CONNECT001.md` | text | 4505 |
| `docs/working/CONNECTION_STATUS.md` | text | 6577 |
| `docs/working/CONTINUOUS_CREATIVE_DESIGN_CHARTER_20261105.md` | text | 12880 |
| `docs/working/CONTINUOUS_CREATIVE_DESIGN_INDEX_20261105.md` | text | 5492 |
| `docs/working/CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY.md` | text | 15963 |
| `docs/working/CURRENT_STATE.md` | text | 149973 |
| `docs/working/DECISIONS_CURRENT.md` | text | 46496 |
| `docs/working/DECISION_REQUESTS.md` | text | 36744 |
| `docs/working/DESIGN_CLAUDE_20261103.md` | text | 20036 |
| `docs/working/DESIGN_SYSTEM_V1.md` | text | 4448 |
| `docs/working/DESIGN_SYSTEM_V2_PD11.md` | text | 10932 |
| `docs/working/DESKTOP001.md` | text | 1512 |
| `docs/working/DEV_CHECKS.md` | text | 42232 |
| `docs/working/DEV_PROCESS.md` | text | 9116 |
| `docs/working/DOMINO_001_MULTIMODAL_INTENT_GROUNDING_20261105.md` | text | 13540 |
| `docs/working/DOMINO_002_DEMONSTRATION_TO_TOOL_20261105.md` | text | 12610 |
| `docs/working/DOMINO_003_CROSS_MEDIA_SEMANTIC_TRANSFER_20261105.md` | text | 13418 |
| `docs/working/EVIDENCE_PACKET.md` | text | 1980 |
| `docs/working/GAP_UI28_20261103.md` | text | 5194 |
| `docs/working/GITHUB_FULL_AUDIT_20261108.md` | text | 11557 |
| `docs/working/INFRA_PREP_001.md` | text | 4917 |
| `docs/working/ITERATIVE_WHOLE_PRODUCT_DEMO_PLAN_20261109.md` | text | 22958 |
| `docs/working/LIBRARY_STORE_CW204.md` | text | 4345 |
| `docs/working/LIMITS.md` | text | 12100 |
| `docs/working/MORNING_20261104.md` | text | 6026 |
| `docs/working/OPEN_CORPUS_LOG.md` | text | 2894 |
| `docs/working/OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md` | text | 10363 |
| `docs/working/OPEN_ISSUES.md` | text | 5213 |
| `docs/working/OPERATING_HANDOFF.md` | text | 2499 |
| `docs/working/OPUS_DEMO_HANDOFF.md` | text | 3321 |
| `docs/working/ORCA_AUTONOMOUS_DEVELOPMENT_PROTOCOL_20261110.md` | text | 9846 |
| `docs/working/P3_UCR_SLICE_CW300.md` | text | 4552 |
| `docs/working/P4_TIME_LATENCY_CW400.md` | text | 5259 |
| `docs/working/P5_CAPTURE_CLOSURE_CW500.md` | text | 4945 |
| `docs/working/P6_BRANCH_SKILL_CW600.md` | text | 3719 |
| `docs/working/P7_AI_MAKING_CW700.md` | text | 5102 |
| `docs/working/P8_OPEN_RULES_CW800.md` | text | 4803 |
| `docs/working/PD00_PD01_FIRST_ARTWORK.md` | text | 7039 |
| `docs/working/PD02_REAL_AI_MAKING.md` | text | 7869 |
| `docs/working/PD03_RESULT_PICK.md` | text | 3193 |
| `docs/working/PD04_TEAR_DEPENDENCY_CUT.md` | text | 3227 |
| `docs/working/PD05_REASSEMBLE.md` | text | 3114 |
| `docs/working/PD06_ONE_LOOP.md` | text | 3327 |
| `docs/working/PD07_SOUND_LAW.md` | text | 5201 |
| `docs/working/PD08A_LIVE_MAX_BUILD.md` | text | 10637 |
| `docs/working/PD08_RELATION_LINK.md` | text | 4431 |
| `docs/working/PD09_BRANCH_COMPARE.md` | text | 4322 |
| `docs/working/PD10_PERSONAL_TOOLS.md` | text | 2887 |
| `docs/working/PD12_RECORDED_INPUT.md` | text | 9221 |
| `docs/working/PD13_EXT_ROLE_01_RESEARCH.md` | text | 4874 |
| `docs/working/PLAN_20261103.md` | text | 9771 |
| `docs/working/PR8_REVIEW_FOLLOWUP.md` | text | 3769 |
| `docs/working/PROJECT_VISION.md` | text | 3730 |
| `docs/working/PROTOTYPE_REVIEW.md` | text | 2602 |
| `docs/working/R0_DEMO00_INVENTORY_20261111.md` | text | 18340 |
| `docs/working/R4_LOOP_PROGRESS_20261114.md` | text | 14009 |
| `docs/working/R4_PRECHECK_AUDIT_20261112.md` | text | 63152 |
| `docs/working/README.md` | text | 6380 |
| `docs/working/REAL_APP_CHECKLIST.md` | text | 30273 |
| `docs/working/ROADMAP_UI.md` | text | 12167 |
| `docs/working/STATUS_REGISTRY.md` | text | 46517 |
| `docs/working/T03_1_IMPLEMENTATION.md` | text | 3024 |
| `docs/working/TASKS.md` | text | 47226 |
| `docs/working/TRUST_BOUNDARY_CW207.md` | text | 2836 |
| `docs/working/UCR_DESIGN_01.md` | text | 7406 |
| `docs/working/UI003_CLEAN_VIEWS.md` | text | 4214 |
| `docs/working/UI003_CONTEXT_AI.md` | text | 3889 |
| `docs/working/UI003_DOCK_SLOTS.md` | text | 3136 |
| `docs/working/UI003_FIT_RESIZE.md` | text | 3066 |
| `docs/working/UI003_MANUAL_VIEWS.md` | text | 2950 |
| `docs/working/USER_ACTION_QUEUE.md` | text | 23189 |
| `docs/working/USER_REQUIREMENTS_INTERVIEW.md` | text | 12636 |
| `docs/working/UX_V0_SPEC.md` | text | 2929 |
| `docs/working/VISUAL01_A_DESIGN.md` | text | 6722 |
| `docs/working/audit-20261108/AUDIT_PROMPT.md` | text | 3653 |
| `docs/working/audit-20261108/SLICES.md` | text | 13928 |
| `docs/working/audit-20261108/result01.md` | text | 32719 |
| `docs/working/audit-20261108/result02.md` | text | 37057 |
| `docs/working/audit-20261108/result03.md` | text | 29777 |
| `docs/working/audit-20261108/result04.md` | text | 25689 |
| `docs/working/audit-20261108/result05.md` | text | 17789 |
| `docs/working/audit-20261108/result06.md` | text | 17848 |
| `docs/working/audit-20261108/result07.md` | text | 30582 |
| `docs/working/audit-20261108/result08.md` | text | 22612 |
| `docs/working/audit-20261108/result09.md` | text | 33443 |
| `docs/working/audit-20261108/result10.md` | text | 39450 |
| `docs/working/audit-20261108/result11.md` | text | 27443 |
| `docs/working/audit-20261108/result12.md` | text | 35794 |
| `docs/working/audit-20261108/result13.md` | text | 26615 |
| `docs/working/audit-20261108/result14.md` | text | 27835 |
| `docs/working/audit-20261108/result15.md` | text | 23395 |
| `docs/working/audit-20261108/result16.md` | text | 33014 |
| `docs/working/audit-20261108/result17.md` | text | 29025 |
| `docs/working/audit-20261108/result18.md` | text | 28161 |
| `docs/working/audit-20261108/result19.md` | text | 30331 |
| `docs/working/audit-20261108/result20.md` | text | 17714 |
| `docs/working/design-e4/e4_result_1_now.png` | binary | 613524 |
| `docs/working/design-e4/e4_result_2_immersive_active.png` | binary | 630656 |
| `docs/working/design-e4/e4_result_2_immersive_idle.png` | binary | 590778 |
| `docs/working/design-e4/e4_result_3_thin.png` | binary | 607903 |
| `docs/working/design-e4/e4_result_chosen_2_active.png` | binary | 59635 |
| `docs/working/design-e4/e4_result_chosen_2_idle.png` | binary | 28593 |
| `docs/working/design-e4/e4_structure_1_now.png` | binary | 261675 |
| `docs/working/design-e4/e4_structure_2_wide.png` | binary | 260656 |
| `docs/working/design-e4/e4_structure_3_full.png` | binary | 222813 |
| `docs/working/design-e4/e4_structure_chosen_2.png` | binary | 260268 |
| `docs/working/evidence/CW-007-008.json` | text | 2608 |
| `docs/working/evidence/CW-200-209.json` | text | 4747 |
| `docs/working/evidence/CW-300-408.json` | text | 6515 |
| `docs/working/evidence/CW-500-508.json` | text | 4497 |
| `docs/working/evidence/CW-600-707.json` | text | 4484 |
| `docs/working/evidence/CW-800-806-and-rest.json` | text | 6472 |
| `docs/working/evidence/PD-02/answer-1.json` | text | 628 |
| `docs/working/evidence/PD-02/answer-2.json` | text | 726 |
| `docs/working/evidence/PD-02/answer-3.json` | text | 958 |
| `docs/working/evidence/PD-02/app-run.txt` | text | 674 |
| `docs/working/evidence/PD-02/observe-1.txt` | text | 499 |
| `docs/working/evidence/PD-02/observe-2.txt` | text | 518 |
| `docs/working/evidence/PD-02/observe-3.txt` | text | 520 |
| `docs/working/evidence/PD-02/repair-note-1.txt` | text | 478 |
| `docs/working/evidence/PD-02/repair-note-2.txt` | text | 362 |
| `docs/working/evidence/PD-02/request.txt` | text | 643 |
| `docs/working/evidence/PD-02/w2-result.png` | binary | 123052 |
| `docs/working/evidence/PD-02/w2-split.png` | binary | 159814 |
| `docs/working/evidence/PD-06/pd06-1-ai-work.png` | binary | 125183 |
| `docs/working/evidence/PD-06/pd06-2-pick-cut.png` | binary | 203069 |
| `docs/working/evidence/PD-06/pd06-3-bench-assemble.png` | binary | 173101 |
| `docs/working/evidence/PD-06/pd06-4-b-result.png` | binary | 197294 |
| `docs/working/evidence/PD-06/pd06-5-reopened.png` | binary | 141079 |
| `docs/working/evidence/PD-07/answer-1.json` | text | 682 |
| `docs/working/evidence/PD-07/answer-2.json` | text | 572 |
| `docs/working/evidence/PD-07/observe-1.txt` | text | 1644 |
| `docs/working/evidence/PD-07/observe-2.txt` | text | 1681 |
| `docs/working/evidence/PD-07/pd07-w3-sound.png` | binary | 133735 |
| `docs/working/evidence/PD-07/repair-note-1.txt` | text | 1184 |
| `docs/working/evidence/PD-07/request.txt` | text | 618 |
| `docs/working/evidence/PD-08/pd08-w4-result.png` | binary | 121384 |
| `docs/working/evidence/PD-08/pd08-w4-structure.png` | binary | 191741 |
| `docs/working/evidence/PD-11/after-command-1100.png` | binary | 109083 |
| `docs/working/evidence/PD-11/after-command-1440.png` | binary | 139230 |
| `docs/working/evidence/PD-11/after-command-1920.png` | binary | 160598 |
| `docs/working/evidence/PD-11/after-context-menu-1440.png` | binary | 125018 |
| `docs/working/evidence/PD-11/after-inspector-1440.png` | binary | 38078 |
| `docs/working/evidence/PD-11/after-result-1100.png` | binary | 92646 |
| `docs/working/evidence/PD-11/after-result-1440.png` | binary | 119609 |
| `docs/working/evidence/PD-11/after-result-1920.png` | binary | 139002 |
| `docs/working/evidence/PD-11/after-split-1100.png` | binary | 98076 |
| `docs/working/evidence/PD-11/after-split-1440.png` | binary | 116953 |
| `docs/working/evidence/PD-11/after-split-1920.png` | binary | 136664 |
| `docs/working/evidence/PD-11/after-structure-1100.png` | binary | 137868 |
| `docs/working/evidence/PD-11/after-structure-1440.png` | binary | 174097 |
| `docs/working/evidence/PD-11/after-structure-1920.png` | binary | 199509 |
| `docs/working/evidence/PD-11/before-context-menu-1440.png` | binary | 118513 |
| `docs/working/evidence/PD-11/before-inspector-1440.png` | binary | 34104 |
| `docs/working/evidence/PD-11/before-result-1100.png` | binary | 95252 |
| `docs/working/evidence/PD-11/before-result-1440.png` | binary | 114889 |
| `docs/working/evidence/PD-11/before-result-1920.png` | binary | 138101 |
| `docs/working/evidence/PD-11/before-split-1100.png` | binary | 98264 |
| `docs/working/evidence/PD-11/before-split-1440.png` | binary | 114376 |
| `docs/working/evidence/PD-11/before-split-1920.png` | binary | 130835 |
| `docs/working/evidence/PD-11/before-structure-1100.png` | binary | 133369 |
| `docs/working/evidence/PD-11/before-structure-1440.png` | binary | 163473 |
| `docs/working/evidence/PD-11/before-structure-1920.png` | binary | 185175 |
| `docs/working/evidence/PD-11/cmp-inspector.png` | binary | 369351 |
| `docs/working/evidence/PD-11/cmp-structure.png` | binary | 305710 |
| `docs/working/evidence/PD-11/crisp/command-palette-1440x900.png` | binary | 86417 |
| `docs/working/evidence/PD-11/crisp/command-palette-1920x1080.png` | binary | 91943 |
| `docs/working/evidence/PD-11/crisp/command-palette-900x700.png` | binary | 67428 |
| `docs/working/evidence/PD-11/crisp/context-menu-1440x900.png` | binary | 66644 |
| `docs/working/evidence/PD-11/crisp/context-menu-1920x1080.png` | binary | 71459 |
| `docs/working/evidence/PD-11/crisp/context-menu-900x700.png` | binary | 52746 |
| `docs/working/evidence/PD-11/crisp/inspector-1440x900.png` | binary | 161758 |
| `docs/working/evidence/PD-11/crisp/inspector-1920x1080.png` | binary | 184833 |
| `docs/working/evidence/PD-11/crisp/inspector-900x700.png` | binary | 117151 |
| `docs/working/evidence/PD-11/crisp/result-1440x900.png` | binary | 58655 |
| `docs/working/evidence/PD-11/crisp/result-1920x1080.png` | binary | 62936 |
| `docs/working/evidence/PD-11/crisp/result-900x700.png` | binary | 45368 |
| `docs/working/evidence/PD-11/crisp/split-1440x900.png` | binary | 104325 |
| `docs/working/evidence/PD-11/crisp/split-1920x1080.png` | binary | 122072 |
| `docs/working/evidence/PD-11/crisp/split-900x700.png` | binary | 80509 |
| `docs/working/evidence/PD-11/crisp/structure-1440x900.png` | binary | 123618 |
| `docs/working/evidence/PD-11/crisp/structure-1920x1080.png` | binary | 147277 |
| `docs/working/evidence/PD-11/crisp/structure-900x700.png` | binary | 90580 |
| `docs/working/evidence/PD-11/merged/command-palette-1440x900.png` | binary | 90584 |
| `docs/working/evidence/PD-11/merged/command-palette-1920x1080.png` | binary | 100819 |
| `docs/working/evidence/PD-11/merged/command-palette-900x700.png` | binary | 71846 |
| `docs/working/evidence/PD-11/merged/context-menu-1440x900.png` | binary | 77849 |
| `docs/working/evidence/PD-11/merged/context-menu-1920x1080.png` | binary | 82051 |
| `docs/working/evidence/PD-11/merged/context-menu-900x700.png` | binary | 57253 |
| `docs/working/evidence/PD-11/merged/inspector-1440x900.png` | binary | 178404 |
| `docs/working/evidence/PD-11/merged/inspector-1920x1080.png` | binary | 204975 |
| `docs/working/evidence/PD-11/merged/inspector-900x700.png` | binary | 122610 |
| `docs/working/evidence/PD-11/merged/result-1440x900.png` | binary | 67088 |
| `docs/working/evidence/PD-11/merged/result-1920x1080.png` | binary | 70999 |
| `docs/working/evidence/PD-11/merged/result-900x700.png` | binary | 52293 |
| `docs/working/evidence/PD-11/merged/split-1440x900.png` | binary | 121602 |
| `docs/working/evidence/PD-11/merged/split-1920x1080.png` | binary | 140208 |
| `docs/working/evidence/PD-11/merged/split-900x700.png` | binary | 91621 |
| `docs/working/evidence/PD-11/merged/structure-1440x900.png` | binary | 139624 |
| `docs/working/evidence/PD-11/merged/structure-1920x1080.png` | binary | 165737 |
| `docs/working/evidence/PD-11/merged/structure-900x700.png` | binary | 97953 |
| `docs/working/history/CURRENT_STATE_2026-10-31_to_2026-11-04.md` | text | 101693 |
| `docs/working/history/CURRENT_STATE_2026-11-05_to_2026-11-09.md` | text | 87183 |
| `docs/working/history/TASKS_2026-10-31_to_2026-11-05.md` | text | 22195 |
| `docs/working/local-ci/RUNS.md` | text | 2889 |
| `docs/working/orca-handoff-20261111/MODEL-POLICY-20261111.md` | text | 4501 |
| `docs/working/orca-handoff-20261111/OPS-COST-01-CONTRACT.md` | text | 10174 |
| `docs/working/orca-handoff-20261111/OPS-COST-01-REVIEW-1.md` | text | 5471 |
| `docs/working/orca-handoff-20261111/OPS-COST-01-REVIEW-2.md` | text | 4151 |
| `docs/working/orca-handoff-20261111/OPS-COST-01-REVIEW-3-PASS.md` | text | 3475 |
| `docs/working/orca-handoff-20261111/R0-EXTERNAL-PATH-01-CONTRACT.md` | text | 5537 |
| `docs/working/orca-handoff-20261111/R0-PICK-TRACE-01-CONTRACT.md` | text | 5892 |
| `docs/working/orca-handoff-20261111/R0-PICK-TRACE-01-RESUME-20261111.md` | text | 2124 |
| `docs/working/orca-handoff-20261111/R0-SIMREACH-01-CONTRACT.md` | text | 9267 |
| `docs/working/orca-handoff-20261111/R0-SIMREACH-01-REVIEW.md` | text | 5147 |
| `docs/working/orca-handoff-20261111/R0-STATE-FEEDBACK-01-CONTRACT.md` | text | 11079 |
| `docs/working/orca-handoff-20261111/R0-STATE-FEEDBACK-01-FINAL-STOP.md` | text | 3029 |
| `docs/working/orca-handoff-20261111/R0-STATE-FEEDBACK-01-REVIEW-1.md` | text | 4689 |
| `docs/working/orca-handoff-20261111/R0-STATE-FEEDBACK-01-REVIEW-2.md` | text | 3159 |
| `docs/working/orca-handoff-20261111/R0-STATE-FEEDBACK-01-REVIEW-3.md` | text | 2581 |
| `docs/working/orca-handoff-20261111/R0-STATE-REDO-01-CONTRACT.md` | text | 9425 |
| `docs/working/orca-handoff-20261111/R0-STATE-REDO-01-REVIEW-1.md` | text | 2191 |
| `docs/working/orca-handoff-20261111/R0-STATE-REDO-01-REVIEW-2.md` | text | 5629 |
| `docs/working/orca-handoff-20261111/README.md` | text | 4259 |
| `docs/working/orca-handoff-20261111/REQUIREMENTS-INDEX.md` | text | 10321 |
| `docs/working/orca-handoff-20261111/SHA256SUMS.txt` | text | 1684 |
| `docs/working/orca-handoff-20261111/WINDOWS-VERIFY-STRUCTURE-WIRING.md` | text | 3976 |
| `docs/working/parallel/PARALLEL_PLAN_20261109.md` | text | 14518 |
| `docs/working/parallel/requests/PK-01-boot-phases.md` | text | 4675 |
| `docs/working/parallel/requests/PK-02-picture-status.md` | text | 6665 |
| `docs/working/parallel/requests/PK-03-live-max-writes.md` | text | 5382 |
| `docs/working/parallel/requests/PK-06-blender-pick.md` | text | 9904 |
| `docs/working/parallel/requests/PK-07-td-pick-ipc.md` | text | 7932 |
| `docs/working/parallel/requests/PK-08-library-audio.md` | text | 2152 |
| `docs/working/parallel/requests/PK-08-mount.md` | text | 3692 |
| `docs/working/parallel/requests/PK-09-library-trajectory.md` | text | 4043 |
| `docs/working/parallel/requests/PK-09-mount.md` | text | 3059 |
| `docs/working/parallel/requests/PK-09-rng-state.md` | text | 2421 |
| `docs/working/parallel/requests/PK-10-mount.md` | text | 4002 |
| `docs/working/parallel/requests/PK-10-plan-form-reach.md` | text | 3183 |
| `docs/working/parallel/requests/PK-11-mount.md` | text | 4390 |
| `docs/working/parallel/requests/PK-11-state.md` | text | 4959 |
| `docs/working/parallel/requests/PK-12-ai-evidence.md` | text | 4403 |
| `docs/working/parallel/requests/PK-14-causal.md` | text | 8207 |
| `docs/working/parallel/requests/PK-15-maxpat.md` | text | 12544 |
| `docs/working/parallel/requests/PK-16-mac-package.md` | text | 1524 |
| `docs/working/parallel/requests/PK-16-source-analysis.md` | text | 11751 |
| `docs/working/parallel/requests/PK-17-skill.md` | text | 9697 |
| `docs/working/parallel/requests/PK-18-transactions.md` | text | 8517 |
| `docs/working/parallel/requests/PK-19-ui.md` | text | 787 |
| `docs/working/parallel/requests/PK-20-release-guards.md` | text | 4559 |
| `docs/working/parallel/requests/README.md` | text | 450 |
| `docs/working/parallel/requests/ROUTE-UNDO-VALUE.md` | text | 2722 |
| `docs/working/pk-reports/ADR-02-comparison-R3.md` | text | 10837 |
| `docs/working/pk-reports/EXPR-CLOSURE-01.md` | text | 8534 |
| `docs/working/pk-reports/EXPR-MEMORY-01.md` | text | 8821 |
| `docs/working/pk-reports/EXPR-WASM-01.md` | text | 6235 |
| `docs/working/pk-reports/JS-BOX-01.md` | text | 11082 |
| `docs/working/pk-reports/OPS-COST-01.md` | text | 13137 |
| `docs/working/pk-reports/PK-00.md` | text | 7660 |
| `docs/working/pk-reports/PK-01.md` | text | 17548 |
| `docs/working/pk-reports/PK-02.md` | text | 22650 |
| `docs/working/pk-reports/PK-03.md` | text | 30602 |
| `docs/working/pk-reports/PK-04.md` | text | 2964 |
| `docs/working/pk-reports/PK-05.md` | text | 1879 |
| `docs/working/pk-reports/PK-06.md` | text | 18372 |
| `docs/working/pk-reports/PK-07.md` | text | 14617 |
| `docs/working/pk-reports/PK-08.md` | text | 15851 |
| `docs/working/pk-reports/PK-09.md` | text | 21729 |
| `docs/working/pk-reports/PK-10.md` | text | 22758 |
| `docs/working/pk-reports/PK-11.md` | text | 31642 |
| `docs/working/pk-reports/PK-12.md` | text | 8152 |
| `docs/working/pk-reports/PK-14.md` | text | 18510 |
| `docs/working/pk-reports/PK-15.md` | text | 24554 |
| `docs/working/pk-reports/PK-16.md` | text | 37741 |
| `docs/working/pk-reports/PK-17.md` | text | 28859 |
| `docs/working/pk-reports/PK-18.md` | text | 12769 |
| `docs/working/pk-reports/PK-19.md` | text | 5348 |
| `docs/working/pk-reports/PK-20.md` | text | 19813 |
| `docs/working/pk-reports/R0-EXTERNAL-PATH-01.md` | text | 7614 |
| `docs/working/pk-reports/R0-NOTICE-SWALLOW-01.md` | text | 5429 |
| `docs/working/pk-reports/R0-PICK-TRACE-01.md` | text | 15125 |
| `docs/working/pk-reports/R0-SIMREACH-01.md` | text | 18258 |
| `docs/working/pk-reports/R0-STATE-FEEDBACK-01.md` | text | 32074 |
| `docs/working/pk-reports/R0-STATE-REDO-01.md` | text | 47608 |
| `docs/working/pk-reports/ROUTE-UNDO-VALUE.md` | text | 12866 |
| `docs/working/pk-reports/adr02-bench/bench.ts` | text | 14868 |
| `docs/working/pk-reports/adr02-bench/csp-probe.mjs` | text | 1654 |
| `docs/working/reviews/INDEPENDENT_REVIEW_PK00-05_20261109.md` | text | 3015 |
| `docs/working/source-gate/READ_LEDGER.jsonl` | text | 1757 |
| `docs/working/source-gate/packets.json` | text | 5935 |
| `docs/working/source-gate/rejected.json` | text | 5329 |
| `integrations/.gitignore` | text | 103 |
| `integrations/README.md` | text | 23105 |
| `integrations/blender-start.ps1` | text | 451 |
| `integrations/blender_autostart.py` | text | 2805 |
| `integrations/blender_bridge.py` | text | 150253 |
| `integrations/creative_workstation.maxpat` | text | 4423 |
| `integrations/creative_workstation.toe` | binary | 4442 |
| `integrations/install_blender_autostart.py` | text | 1368 |
| `integrations/live-max/CW Bridge.amxd` | binary | 5224 |
| `integrations/live-max/creative_workstation_bridge.maxpat` | text | 6333 |
| `integrations/live-max/creative_workstation_max_mcp.maxpat` | text | 5549 |
| `integrations/live-max/cw_live.js` | text | 31884 |
| `integrations/live-max/cw_max_mcp_node.js` | text | 2144 |
| `integrations/live-max/cw_max_net.js` | text | 6012 |
| `integrations/live-max/cw_max_patch.js` | text | 18003 |
| `integrations/live-max/make_amxd.py` | text | 3403 |
| `integrations/live-max/make_max_mcp_patch.py` | text | 3768 |
| `integrations/live-max/setup_max_mcp.cmd` | text | 876 |
| `integrations/max_receiver.js` | text | 1931 |
| `integrations/mcp_hub.py` | text | 15381 |
| `integrations/td_pick.py` | text | 40798 |
| `integrations/tests/fake_bpy.py` | text | 27184 |
| `integrations/tests/fake_td.py` | text | 19231 |
| `integrations/tests/loopback_peer.py` | text | 5232 |
| `integrations/tests/run.py` | text | 1864 |
| `integrations/tests/test_autostart.py` | text | 8725 |
| `integrations/tests/test_blend_analyze.py` | text | 19683 |
| `integrations/tests/test_blender.py` | text | 85379 |
| `integrations/tests/test_mcp_hub.py` | text | 5684 |
| `integrations/tests/test_toe_analyze.py` | text | 10607 |
| `integrations/tests/test_touchdesigner.py` | text | 55515 |
| `integrations/touchdesigner_autostart.py` | text | 3614 |
| `integrations/touchdesigner_refresh_bridge.py` | text | 2272 |
| `integrations/touchdesigner_setup.py` | text | 68176 |
| `integrations/tree/creative_workstation_tree.maxpat` | text | 32273 |
| `integrations/tree/make_tree_maxpat.py` | text | 11082 |
| `integrations/tree/tree_blender.py` | text | 34119 |
| `integrations/tree/tree_blender_off.py` | text | 1458 |
| `integrations/tree/tree_max_build.json` | text | 33755 |
| `integrations/tree/tree_td.py` | text | 10912 |
| `integrations/tree/tree_td_off.py` | text | 471 |
| `prompts/CHATGPT_DESIGN_REVIEW.md` | text | 756 |
| `prompts/CLAUDE_EVERY_SESSION.md` | text | 557 |
| `prompts/CLAUDE_FIRST_SESSION.md` | text | 2098 |
| `prompts/CODEX_INDEPENDENT_REVIEW.md` | text | 1189 |
| `prompts/DESIGN_CHANGE_HANDOFF.md` | text | 604 |
| `tools/claude-runner/CHECK_STAGE.md` | text | 6446 |
| `tools/claude-runner/ISOLATION.md` | text | 9392 |
| `tools/claude-runner/README.md` | text | 3536 |
| `tools/claude-runner/RESTRICTED_BRIDGE.md` | text | 3462 |
| `tools/claude-runner/TASK_BRIDGE.md` | text | 5164 |
| `tools/claude-runner/isolation.mjs` | text | 9486 |
| `tools/claude-runner/lib.mjs` | text | 8572 |
| `tools/claude-runner/poc/bwrap-poc.sh` | text | 291 |
| `tools/claude-runner/preparation.mjs` | text | 8536 |
| `tools/claude-runner/pro-provider.mjs` | text | 5976 |
| `tools/claude-runner/restricted-bridge.mjs` | text | 3421 |
| `tools/claude-runner/restricted-e2e-once.mjs` | text | 7810 |
| `tools/claude-runner/run.sh` | text | 413 |
| `tools/claude-runner/runner.mjs` | text | 954 |
| `tools/claude-runner/seal-snapshot.mjs` | text | 352 |
| `tools/claude-runner/task-artifact.mjs` | text | 7364 |
| `tools/claude-runner/task-git.mjs` | text | 1776 |
| `tools/claude-runner/task-runner.mjs` | text | 6300 |
| `tools/claude-runner/test/e2e-fake.test.mjs` | text | 8972 |
| `tools/claude-runner/test/fake-claude.mjs` | text | 2354 |
| `tools/claude-runner/test/fake-gh.mjs` | text | 1795 |
| `tools/claude-runner/test/fake-npm.mjs` | text | 286 |
| `tools/claude-runner/test/isolation.test.mjs` | text | 14332 |
| `tools/claude-runner/test/legacy-runner.fixture.mjs` | text | 10159 |
| `tools/claude-runner/test/lib.test.mjs` | text | 4120 |
| `tools/claude-runner/test/preparation.test.mjs` | text | 19290 |
| `tools/claude-runner/test/pro-provider.test.mjs` | text | 3528 |
| `tools/claude-runner/test/restricted-bridge.test.mjs` | text | 4517 |
| `tools/claude-runner/test/task-artifact.test.mjs` | text | 6051 |
| `tools/claude-runner/test/task-git.test.mjs` | text | 3337 |
| `tools/claude-runner/test/task-runner.test.mjs` | text | 6506 |
| `tools/orca-pipeline/cli.mjs` | text | 11609 |
| `tools/orca-pipeline/lib.mjs` | text | 39329 |
| `tools/orca-pipeline/test/pipeline.test.mjs` | text | 31141 |
| `tools/package-mac.sh` | text | 8097 |
| `tools/package-windows.sh` | text | 7502 |
| `tools/release/bundle.cjs` | text | 11157 |
| `tools/release/evidence.cjs` | text | 17395 |
| `tools/release/fuse-behavior.cjs` | text | 14929 |
| `tools/release/fuses.cjs` | text | 12167 |
