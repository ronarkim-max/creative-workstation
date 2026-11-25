//! RUST-PUSH-01 (2026-11-25) — `app/src/loop/push-field.ts`의 `stepPushCpu`(GPU WGSL과 같은 순서의 f32 계산)를 Rust f32로.
//! JS는 f64 연산 뒤 `Math.fround`로 f32를 흉내 낸다. f32 두 수의 +,−,×,÷,√를 f64로 한 뒤 f32로 반올림하면 f32로 바로 한 것과 같다
//! (f64 가수 53비트 ≥ 2·24+2 — 이중 반올림이 생기지 않음) → 이 판은 f32 연산 그대로 써도 비트가 같아야 한다(차등 시험이 확인).
//! 초월함수 없음(√만). step 안 할당 없음.
// wasm은 std로 짓는다: 안정판 Rust에서 no_std의 f32 √는 core::arch::wasm32::f32_sqrt(불안정 기능 wasm_numeric_instr)뿐이라
// PC rustc 1.100 stable에서 wasm 짓기가 막힘(Q-RUST-1, 11-26). std의 f32::sqrt는 wasm에서 f32.sqrt 명령 하나(IEEE 정확 반올림) — 뜻 같음.
#![cfg_attr(not(any(test, target_arch = "wasm32")), no_std)]

/// JS Math.max/min (NaN이면 NaN · ±0 규칙)
#[inline] fn jmax(a: f32, b: f32) -> f32 { if a.is_nan() || b.is_nan() { f32::NAN } else if a > b { a } else if b > a { b } else if a.is_sign_positive() { a } else { b } }
#[inline] fn jmin(a: f32, b: f32) -> f32 { if a.is_nan() || b.is_nan() { f32::NAN } else if a < b { a } else if b < a { b } else if a.is_sign_negative() { a } else { b } }

/// c = [cx, cy, cz, radius, strength, k, dt, bound] (pushConstants). 돌린 입자 수와 반경 안 수를 돌려줌
pub fn step(pos: &mut [f32], vel: &mut [f32], count: usize, c: &[f32; 8], limit: usize) -> (usize, u32) {
    let [cx, cy, cz, radius, strength, k, dt, b] = *c;
    let n = count.min(limit);
    if !(dt > 0.0) { return (0, 0) }
    let mut inside = 0u32;
    for i in 0..n {
        let o = 4 * i;
        let (dx, dy, dz) = (pos[o] - cx, pos[o + 1] - cy, pos[o + 2] - cz);
        let dist = sqrt((dx * dx + dy * dy) + dz * dz);
        let (mut ax, mut ay, mut az) = (0f32, 0f32, 0f32);
        if dist < radius {
            inside += 1;
            if dist > 0.0 { let q = 1.0 - dist / radius; let inv = (strength * q) * q / dist; ax = dx * inv; ay = dy * inv; az = dz * inv }
        }
        for (a, acc) in [ax, ay, az].into_iter().enumerate() {
            let mut v = (vel[o + a] + acc * dt) * k; let mut p = pos[o + a] + v * dt;
            if p > b { p = 2.0 * b - p; v = -v } else if p < -b { p = -2.0 * b - p; v = -v }
            pos[o + a] = jmin(b, jmax(-b, p)); vel[o + a] = v;
        }
    }
    (n, inside)
}
#[inline]
fn sqrt(x: f32) -> f32 {
    #[cfg(target_arch = "wasm32")] { x.sqrt() } // f32.sqrt(std)
    #[cfg(not(target_arch = "wasm32"))] { // 네이티브: SSE sqrtss(IEEE 정확 반올림)
        unsafe { core::arch::x86_64::_mm_cvtss_f32(core::arch::x86_64::_mm_sqrt_ss(core::arch::x86_64::_mm_set_ss(x))) }
    }
}

// ───────────── 입구(C ABI) — 인스턴스 하나에 작업 칸 하나(최대 입자 수만큼 init에서 한 번 잡음 · 그 뒤 메모리 안 커짐). JS 쪽: app/src/loop/push-rs.ts
// 공통 ABI(RUST_INTEGRATION_ARCHITECTURE_20261125.md §1.2): abi_version · init → 1/0 · 문자열 없음 · 패닉 = 트랩(JS가 그 단계를 JS 판으로 다시 — 상태는 JS 배열이 주인이라 잃지 않음)
pub const ABI_VERSION: u32 = 1;
pub const MAX_COUNT: u32 = 1_000_000;
extern crate alloc;
pub mod abi {
    use alloc::vec;
    use alloc::vec::Vec;
    struct Buf { pos: Vec<f32>, vel: Vec<f32>, c: [f32; 8], max: usize, inside: u32 }
    static mut B: Option<Buf> = None;
    #[allow(static_mut_refs)]
    fn b() -> &'static mut Buf { unsafe { B.as_mut().expect("init 먼저") } }
    #[allow(static_mut_refs)]
    pub fn init(max_count: u32) -> i32 { if max_count > super::MAX_COUNT { return 0 } let m = max_count as usize; unsafe { B = Some(Buf { pos: vec![0f32; 4 * m], vel: vec![0f32; 4 * m], c: [0.0; 8], max: m, inside: 0 }) } 1 }
    pub fn ptr_pos() -> *mut f32 { b().pos.as_mut_ptr() }
    pub fn ptr_vel() -> *mut f32 { b().vel.as_mut_ptr() }
    pub fn ptr_c() -> *mut f32 { b().c.as_mut_ptr() }
    /// 바깥이 pos·vel(처음 count개)·c를 채운 뒤. 돌린 수(ran). count > max면 0(JS가 JS 판으로)
    pub fn step(count: u32, limit: u32) -> u32 {
        let x = b(); let count = count as usize; if count > x.max { return u32::MAX }
        let c = x.c; let (ran, inside) = super::step(&mut x.pos, &mut x.vel, count, &c, limit as usize); x.inside = inside; ran as u32
    }
    pub fn inside() -> u32 { b().inside }
}
#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    #[no_mangle] pub extern "C" fn abi_version() -> u32 { ABI_VERSION }
    #[no_mangle] pub extern "C" fn init(max_count: u32) -> i32 { abi::init(max_count) }
    #[no_mangle] pub extern "C" fn ptr_pos() -> *mut f32 { abi::ptr_pos() }
    #[no_mangle] pub extern "C" fn ptr_vel() -> *mut f32 { abi::ptr_vel() }
    #[no_mangle] pub extern "C" fn ptr_c() -> *mut f32 { abi::ptr_c() }
    #[no_mangle] pub extern "C" fn step(count: u32, limit: u32) -> u32 { abi::step(count, limit) }
    #[no_mangle] pub extern "C" fn inside() -> u32 { abi::inside() }
    #[global_allocator]
    static ALLOC: Bump = Bump;
    struct Bump;
    static mut TOP: usize = 0;
    unsafe impl core::alloc::GlobalAlloc for Bump {
        unsafe fn alloc(&self, l: core::alloc::Layout) -> *mut u8 {
            extern "C" { static __heap_base: u8; }
            if TOP == 0 { TOP = &__heap_base as *const u8 as usize }
            let start = (TOP + l.align() - 1) & !(l.align() - 1); let end = start + l.size();
            let have = core::arch::wasm32::memory_size(0) * 65536;
            if end > have { let pages = (end - have).div_ceil(65536); if core::arch::wasm32::memory_grow(0, pages) == usize::MAX { return core::ptr::null_mut() } }
            TOP = end; start as *mut u8
        }
        unsafe fn dealloc(&self, _p: *mut u8, _l: core::alloc::Layout) {}
    }
    // 패닉: std + profile panic = "abort" → 트랩(전과 같음 · JS가 그 단계를 JS 판으로 다시)
}
