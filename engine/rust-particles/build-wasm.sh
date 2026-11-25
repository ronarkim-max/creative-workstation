#!/usr/bin/env bash
# RUST-PART-01: wasm 판 짓기 → app/src/loop/rust/cw_particles.wasm (app/src/loop/particles-rs.ts가 ?b64로 싣는다 — 없으면 스위치를 켜도 JS 판).
# 필요: rustup target add wasm32-unknown-unknown  (2026-11-25 이 VM에서는 static.rust-lang.org 내려받기가 프록시 정책 403으로 막힘 — BLOCKED)
set -euo pipefail
cd "$(dirname "$0")"
cargo rustc --release --lib --target wasm32-unknown-unknown --crate-type cdylib
out=../../app/src/loop/rust
mkdir -p "$out"
cp target/wasm32-unknown-unknown/release/cw_particles.wasm "$out/cw_particles.wasm"
ls -l "$out/cw_particles.wasm"
echo "다음: cd app && npx vitest run src/loop/particles-rs.test.ts && node tools/perf/particles-diff.ts --wasm"
