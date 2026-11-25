//! RUST-PART-01 (2026-11-25) — `app/src/loop/particles.ts`의 `ParticleSim`(Vicsek 국소 정렬 + lag·radius·attract, CW-801)을 Rust로 옮긴 것.
//!
//! **뜻의 기준은 여전히 JS 판**이다. 이 판은 같은 순서·같은 연산으로 계산해 비트까지 같은 상태를 내는 것을 목표로 한다:
//! - 상태 배열 x·y·a는 f32(JS Float32Array), 중간 계산은 f64(JS number) — 더하는 순서(칸 순서 ox→oy, 칸 안은 입자 번호 순)까지 같게.
//! - 난수는 `signal.ts seededRandom`(mulberry32)과 같은 정수 연산. 뽑는 순서도 같다(생성 3n, 단계마다 n).
//! - 삼각함수(cos·sin·atan2)는 **밖에서 받는다**(`Trig`): wasm에서는 JS `Math`를 가져와 부르므로 V8과 비트가 같고,
//!   네이티브 시험에서는 어느 구현이 V8과 같은지 따로 잰다(`tests/`, `docs/working/RUST_MIGRATION_EXPERIMENTS_20261125.md`).
//! - `step` 안에서는 할당하지 않는다(칸 나누기는 미리 잡은 CSR 배열). 할당은 `Sim::new` 한 번뿐 — wasm 메모리가 그 뒤로 커지지 않아 JS 보기(view)가 떨어지지 않는다.
//!
//! JS 판과 다른 점(의도): 위치가 NaN이면 JS는 칸 번호가 NaN이 되어 예외로 멈추고, 이 판은 0번 칸으로 넣는다(설정이 simSettings에서 잘려 들어오므로 닿지 않는 길).

#![cfg_attr(not(test), no_std)]
extern crate alloc;
// fdlibm 옮긴 판은 네이티브 시험 전용(std의 sqrt를 씀) — wasm에는 넣지 않음(제품 wasm은 JS Math를 가져옴)
#[cfg(not(target_arch = "wasm32"))]
extern crate std;
#[cfg(not(target_arch = "wasm32"))]
pub mod fdlibm;
use alloc::vec;
use alloc::vec::Vec;

pub const GRID: usize = 12;
const CELLS: usize = GRID * GRID;
const TAU: f64 = core::f64::consts::PI * 2.0;
const PI: f64 = core::f64::consts::PI;
pub const MAX_LAG: usize = 8;

/// 삼각함수 공급자. JS와 비트가 같아야 하므로 구현을 고정하지 않는다.
pub trait Trig {
    fn cos(&self, x: f64) -> f64;
    fn sin(&self, x: f64) -> f64;
    fn atan2(&self, y: f64, x: f64) -> f64;
}

/// `signal.ts seededRandom` 과 같은 mulberry32 (u32 산술 = JS `>>> 0`·`Math.imul`)
#[derive(Clone, Copy, Debug)]
pub struct Mulberry32 { a: u32 }
impl Mulberry32 {
    /// JS: `(Math.floor(seed) >>> 0) || 1`
    pub fn new(seed: f64) -> Self {
        let f = libm_floor(seed);
        let a = to_uint32(f);
        Mulberry32 { a: if a == 0 { 1 } else { a } }
    }
    #[inline]
    pub fn next(&mut self) -> f64 {
        self.a = self.a.wrapping_add(0x6d2b_79f5);
        let mut t = self.a;
        t = (t ^ (t >> 15)).wrapping_mul(t | 1);
        t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
        ((t ^ (t >> 14)) as f64) / 4_294_967_296.0
    }
}

/// ECMAScript ToUint32 (유한 정수 값에 대해) — NaN·±∞ → 0
fn to_uint32(f: f64) -> u32 {
    if !f.is_finite() { return 0 }
    let m = f % 4_294_967_296.0;
    let m = if m < 0.0 { m + 4_294_967_296.0 } else { m };
    m as u32
}
#[inline]
fn libm_floor(x: f64) -> f64 { floor(x) }

/// f64 floor — 정확한 연산(어느 구현이든 같은 값). no_std라 직접.
#[inline]
pub fn floor(x: f64) -> f64 {
    if !x.is_finite() || x.abs() >= 4_503_599_627_370_496.0 { return x } // 2^52 이상은 이미 정수
    let t = x as i64 as f64; // 0 쪽으로 자름(|x| < 2^52라 정확)
    if t > x { t - 1.0 } else if t == 0.0 && x.is_sign_negative() { -0.0 } else { t }
}

/// JS `Math.round`: 가장 가까운 정수, 반은 +∞ 쪽. (|x| < 2^52에서 x − floor(x)는 정확)
#[inline]
pub fn js_round(x: f64) -> f64 {
    if !x.is_finite() || x.abs() >= 4_503_599_627_370_496.0 { return x }
    let r = floor(x);
    let v = if x - r >= 0.5 { r + 1.0 } else { r };
    // JS: −0.5 ≤ x < 0 이면 −0
    if v == 0.0 && x < 0.0 { -0.0 } else { v }
}

/// JS `d - Math.round(d)` (감싼 거리). 위치가 [0,1]이라 d ∈ [−1, 1]: round(d)는 −1(d < −0.5) · 0(−0.5 ≤ d < 0.5, 음수 쪽은 −0) · 1(d ≥ 0.5).
/// d − (−0) = d − 0 = d, d − (−1) = d + 1 이 IEEE에서 같은 연산이라 값이 비트까지 같다. 범위 밖이면 일반 규칙.
#[inline]
fn wrap_delta(d: f64) -> f64 {
    if d >= 0.5 { if d <= 1.0 { d - 1.0 } else { d - js_round(d) } } else if d < -0.5 { if d >= -1.0 { d + 1.0 } else { d - js_round(d) } } else { d }
}

/// JS `Math.floor(v) % GRID` 를 칸 번호로 (v = f32 위치 × GRID, f64). NaN → 0(위 머리말)
#[inline]
fn cell_of(p: f32) -> usize {
    let v = floor(p as f64 * GRID as f64);
    if !v.is_finite() { return 0 }
    let m = v % GRID as f64; // JS %: 피제수 부호(위치가 음수일 일은 없지만 같은 뜻으로)
    let m = if m < 0.0 { m + GRID as f64 } else { m };
    m as usize % GRID
}

#[derive(Clone, Copy, Debug)]
pub struct Settings { pub speed: f64, pub coupling: f64, pub noise: f64, pub attract: f64, pub lag: f64, pub radius: f64 }

pub struct Sim {
    pub count: usize,
    pub seed: f64,
    pub x: Vec<f32>,
    pub y: Vec<f32>,
    pub a: Vec<f32>,
    pub t: f64,
    pub last_speed: f64,
    rand: Mulberry32,
    // 미리 잡은 작업 칸(step 안 할당 없음)
    next: Vec<f32>,
    cs: Vec<f64>,
    sn: Vec<f64>,
    cell_start: Vec<u32>, // CELLS + 1
    cell_fill: Vec<u32>,  // CELLS
    cell_list: Vec<u32>,  // count
    cell_idx: Vec<u32>,   // count — 입자의 칸
    // lag 고리: 칸 MAX_LAG+1개 × count. past_start·past_len = JS의 past 배열(앞 = 가장 오래된 것)
    past: Vec<f32>,
    past_start: usize,
    past_len: usize,
}

impl Sim {
    /// JS 생성자와 같은 순서로 x·y·a를 뽑는다(입자마다 x, y, a). count는 JS와 같이 바깥에서 잘라 들어온 정수.
    pub fn new(count: usize, seed: f64) -> Sim {
        let mut rand = Mulberry32::new(seed * 7919.0 + 1.0);
        let (mut x, mut y, mut a) = (vec![0f32; count], vec![0f32; count], vec![0f32; count]);
        for i in 0..count { x[i] = rand.next() as f32; y[i] = rand.next() as f32; a[i] = (rand.next() * TAU) as f32 }
        Sim {
            count, seed, x, y, a, t: 0.0, last_speed: 0.0, rand,
            next: vec![0f32; count], cs: vec![0f64; count], sn: vec![0f64; count],
            cell_start: vec![0u32; CELLS + 1], cell_fill: vec![0u32; CELLS], cell_list: vec![0u32; count], cell_idx: vec![0u32; count],
            past: vec![0f32; count * (MAX_LAG + 1)], past_start: 0, past_len: 0,
        }
    }

    #[inline]
    fn past_slot(&self, k: usize) -> usize { (self.past_start + k) % (MAX_LAG + 1) }

    /// JS `step(dt, s, force)` 그대로. dt가 양의 유한수가 아니면 아무것도 안 함.
    pub fn step<T: Trig>(&mut self, trig: &T, dt: f64, s: &Settings, force: f64) {
        if !(dt > 0.0) || !dt.is_finite() { return }
        let f = if force.is_finite() { force.min(4.0).max(0.0) } else { 0.0 };
        let n = self.count;
        // 칸 나누기(CSR) — JS buckets[c].push(i)와 같은 순서(칸 안은 i 오름차순)
        for c in 0..CELLS { self.cell_fill[c] = 0 }
        for i in 0..n {
            let c = cell_of(self.x[i]) * GRID + cell_of(self.y[i]);
            self.cell_idx[i] = c as u32; self.cell_fill[c] += 1;
        }
        let mut acc = 0u32;
        for c in 0..CELLS { self.cell_start[c] = acc; acc += self.cell_fill[c]; self.cell_fill[c] = self.cell_start[c] }
        self.cell_start[CELLS] = acc;
        for i in 0..n { let c = self.cell_idx[i] as usize; self.cell_list[self.cell_fill[c] as usize] = i as u32; self.cell_fill[c] += 1 }

        // lag·radius·attract — JS: Math.max(0, Math.min(8, Math.round(...)))
        // NaN은 JS처럼: lag NaN → 지난 방향 안 씀(0과 같음) · radius NaN → 이웃 고리가 한 번도 안 돎(빈 범위)
        let lag = js_round(s.lag); let lag = if lag.is_nan() { 0usize } else { lag.min(8.0).max(0.0) as usize };
        let r = js_round(s.radius); let r = if r.is_nan() { -1i32 } else { r.min(3.0).max(1.0) as i32 };
        let attract = s.attract;
        if lag > 0 {
            // past.push(Float32Array.from(a)) ; while (past.length > lag + 1) past.shift()
            if self.past_len == MAX_LAG + 1 { self.past_start = (self.past_start + 1) % (MAX_LAG + 1); self.past_len -= 1 }
            let slot = self.past_slot(self.past_len);
            self.past[slot * n..slot * n + n].copy_from_slice(&self.a);
            self.past_len += 1;
            while self.past_len > lag + 1 { self.past_start = (self.past_start + 1) % (MAX_LAG + 1); self.past_len -= 1 }
        } else if self.past_len > 0 { self.past_len = 0; self.past_start = 0 }
        {
            let seen: &[f32] = if lag > 0 { let s0 = self.past_slot(0); &self.past[s0 * n..s0 * n + n] } else { &self.a };
            for i in 0..n { let v = seen[i] as f64; self.cs[i] = trig.cos(v); self.sn[i] = trig.sin(v) }
        }
        let g = GRID as i32;
        // 칸 감기 표: JS ((c + o + GRID*4) % GRID)와 같은 값 — 나눗셈을 입자·칸마다 하지 않게(값·순서 같음)
        let mut wrap = [0usize; GRID + 6];
        for (k, w) in wrap.iter_mut().enumerate() { *w = ((k as i32 - 3 + g * 4) % g) as usize }
        for i in 0..n {
            let xi = self.x[i] as f64; let yi = self.y[i] as f64; let ai = self.a[i] as f64;
            let c = self.cell_idx[i] as i32; let (cx, cy) = (c / g, c % g);
            let (mut sx, mut sy, mut px, mut py, mut m) = (0f64, 0f64, 0f64, 0f64, 0u32);
            for ox in -r..=r { for oy in -r..=r {
                let cell = wrap[(cx + ox + 3) as usize] * GRID + wrap[(cy + oy + 3) as usize];
                let (b0, b1) = (self.cell_start[cell] as usize, self.cell_start[cell + 1] as usize);
                for &jj in &self.cell_list[b0..b1] {
                    let j = jj as usize;
                    sx += self.cs[j]; sy += self.sn[j];
                    if attract != 0.0 && j != i {
                        let dx = self.x[j] as f64 - xi; let dy = self.y[j] as f64 - yi;
                        px += wrap_delta(dx); py += wrap_delta(dy); m += 1;
                    }
                }
            } }
            let mean = trig.atan2(sy, sx);
            let mut d = mean - ai; d = trig.atan2(trig.sin(d), trig.cos(d));
            let mut turn = s.coupling * d;
            if attract != 0.0 && m > 0 {
                let mut dc = trig.atan2(py, px) - ai; dc = trig.atan2(trig.sin(dc), trig.cos(dc)); turn += attract * dc;
            }
            self.next[i] = (ai + turn + s.noise * (self.rand.next() - 0.5) * PI) as f32;
        }
        let v = s.speed * (0.15 + 0.6 * f) * 0.12;
        self.last_speed = v;
        for i in 0..n {
            self.a[i] = self.next[i];
            let ai = self.a[i] as f64;
            self.x[i] = ((((self.x[i] as f64 + trig.cos(ai) * v * dt) % 1.0) + 1.0) % 1.0) as f32;
            self.y[i] = ((((self.y[i] as f64 + trig.sin(ai) * v * dt) % 1.0) + 1.0) % 1.0) as f32;
        }
        self.t += dt;
    }
}

// ───────────── 입구(C ABI) — 한 인스턴스에 시뮬레이션 하나. JS 쪽: app/src/loop/particles-rs.ts
// 공통 ABI(RUST_INTEGRATION_ARCHITECTURE_20261125.md §1.2)와 맞춤: abi_version · init → 1/0 · 문자열 없음 · init 뒤 메모리 안 커짐 · 패닉 = 트랩.
// 상태 다루기(`abi`)는 모든 대상에서 컴파일·시험된다(네이티브 cargo test) — wasm에만 있는 것은 가져오기·할당기·패닉 처리뿐.
pub const ABI_VERSION: u32 = 1;
/// 한 번에 다룰 수 있는 가장 큰 입자 수(JS simSettings 상한 2000의 여유)
pub const MAX_COUNT: u32 = 100_000;
pub mod abi {
    use super::*;
    static mut SIM: Option<Sim> = None;
    #[allow(static_mut_refs)]
    fn sim() -> &'static mut Sim { unsafe { SIM.as_mut().expect("init 먼저") } }
    /// 1 = 됨 · 0 = 입자 수가 범위 밖(JS가 JS 판으로 물러남)
    #[allow(static_mut_refs)]
    pub fn init(count: u32, seed: f64) -> i32 { if count > MAX_COUNT { return 0 } unsafe { SIM = Some(Sim::new(count as usize, seed)) } 1 }
    pub fn ptr_x() -> *const f32 { sim().x.as_ptr() }
    pub fn ptr_y() -> *const f32 { sim().y.as_ptr() }
    pub fn ptr_a() -> *const f32 { sim().a.as_ptr() }
    pub fn get_t() -> f64 { sim().t }
    pub fn set_t(v: f64) { sim().t = v }
    pub fn get_last_speed() -> f64 { sim().last_speed }
    pub fn set_last_speed(v: f64) { sim().last_speed = v }
    #[allow(clippy::too_many_arguments)]
    pub fn step<T: Trig>(trig: &T, dt: f64, speed: f64, coupling: f64, noise: f64, attract: f64, lag: f64, radius: f64, force: f64) {
        sim().step(trig, dt, &Settings { speed, coupling, noise, attract, lag, radius }, force)
    }
    /// 시험용: 지금 시뮬레이션(네이티브 시험이 x·y·a를 읽음)
    #[allow(static_mut_refs)]
    pub fn current() -> Option<&'static Sim> { unsafe { SIM.as_ref() } }
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    // 가져오기 이름은 libm 기호(cos 등)와 부딪히지 않게 j… — JS 쪽: { m: { jcos: Math.cos, jsin: Math.sin, jatan2: Math.atan2 } }
    #[link(wasm_import_module = "m")]
    extern "C" {
        fn jcos(x: f64) -> f64;
        fn jsin(x: f64) -> f64;
        fn jatan2(y: f64, x: f64) -> f64;
    }
    struct JsTrig;
    impl Trig for JsTrig {
        #[inline] fn cos(&self, x: f64) -> f64 { unsafe { jcos(x) } }
        #[inline] fn sin(&self, x: f64) -> f64 { unsafe { jsin(x) } }
        #[inline] fn atan2(&self, y: f64, x: f64) -> f64 { unsafe { jatan2(y, x) } }
    }
    #[no_mangle] pub extern "C" fn abi_version() -> u32 { ABI_VERSION }
    #[no_mangle] pub extern "C" fn init(count: u32, seed: f64) -> i32 { abi::init(count, seed) }
    #[no_mangle] pub extern "C" fn ptr_x() -> *const f32 { abi::ptr_x() }
    #[no_mangle] pub extern "C" fn ptr_y() -> *const f32 { abi::ptr_y() }
    #[no_mangle] pub extern "C" fn ptr_a() -> *const f32 { abi::ptr_a() }
    #[no_mangle] pub extern "C" fn get_t() -> f64 { abi::get_t() }
    #[no_mangle] pub extern "C" fn set_t(v: f64) { abi::set_t(v) }
    #[no_mangle] pub extern "C" fn get_last_speed() -> f64 { abi::get_last_speed() }
    #[no_mangle] pub extern "C" fn set_last_speed(v: f64) { abi::set_last_speed(v) }
    #[no_mangle]
    pub extern "C" fn step(dt: f64, speed: f64, coupling: f64, noise: f64, attract: f64, lag: f64, radius: f64, force: f64) {
        abi::step(&JsTrig, dt, speed, coupling, noise, attract, lag, radius, force)
    }
    #[global_allocator]
    static ALLOC: Bump = Bump;
    /// 할당은 init 한 번뿐이라 가장 단순한 늘리기만 하는 할당기(해제는 인스턴스째 버림)
    struct Bump;
    static mut TOP: usize = 0;
    unsafe impl core::alloc::GlobalAlloc for Bump {
        unsafe fn alloc(&self, l: core::alloc::Layout) -> *mut u8 {
            extern "C" { static __heap_base: u8; }
            if TOP == 0 { TOP = &__heap_base as *const u8 as usize }
            let start = (TOP + l.align() - 1) & !(l.align() - 1);
            let end = start + l.size();
            let have = core::arch::wasm32::memory_size(0) * 65536;
            if end > have { let pages = (end - have).div_ceil(65536); if core::arch::wasm32::memory_grow(0, pages) == usize::MAX { return core::ptr::null_mut() } }
            TOP = end; start as *mut u8
        }
        unsafe fn dealloc(&self, _p: *mut u8, _l: core::alloc::Layout) {}
    }
    #[panic_handler]
    fn panic(_: &core::panic::PanicInfo) -> ! { core::arch::wasm32::unreachable() }
}
