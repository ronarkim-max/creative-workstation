#!/usr/bin/env bash
# RUST-PUSH-01: wasm 판 짓기 → app/src/loop/rust/cw_push.wasm (app/src/loop/push-rs.ts가 ?b64로 — 없으면 스위치를 켜도 JS 판)
# 필요: rustup target add wasm32-unknown-unknown (2026-11-25 VM: BLOCKED — RUST_MIGRATION_EXPERIMENTS 12절 PC 실행)
set -euo pipefail
cd "$(dirname "$0")"
cargo rustc --release --lib --target wasm32-unknown-unknown --crate-type cdylib
mkdir -p ../../app/src/loop/rust
cp target/wasm32-unknown-unknown/release/cw_push.wasm ../../app/src/loop/rust/cw_push.wasm
ls -l ../../app/src/loop/rust/cw_push.wasm
