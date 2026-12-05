//! RUST-FORM-01 (2026-11-25) — `app/src/loop/form3d.ts`의 `SurfaceForm.step`(메시 위 파동: 라플라시안·복원·감쇠 + 바람·숨·입자 누르기, 하위 단계 dt ≤ 1/240)을 Rust로.
//! **뜻의 기준은 JS 판.** 같은 순서·같은 연산(상태 d·v = f32, 계산 = f64, 더하는 순서·하위 단계 수 같음).
//! 메시(pos·이웃 CSR)와 자리 찾기 표(경위도 72×36 → 꼭짓점)는 **JS가 만든 것을 그대로 받는다**(Math.hypot 등 생성 식을 다시 옮기지 않음 — 만드는 것은 상태가 아님).
//! cos·sin·pow는 밖에서(`FormMath`): wasm = JS Math 가져오기(V8과 같음) · 네이티브 시험 = fdlibm 옮긴 판(cos·sin은 V8과 비트 같음, pow는 **약 4.5% 끝자리 다름** — 시험이 따로 다룸).
//! step 안 할당 없음.
#![cfg_attr(not(test), no_std)]
extern crate alloc;
use alloc::vec;
use alloc::vec::Vec;

pub const LON: usize = 72;
pub const LAT: usize = 36;
const PI: f64 = core::f64::consts::PI;

pub trait FormMath { fn cos(&self, x: f64) -> f64; fn sin(&self, x: f64) -> f64; fn pow(&self, x: f64, y: f64) -> f64; }

#[derive(Clone, Copy, Debug)]
pub struct FormSettings { pub tension: f64, pub stiffness: f64, pub damping: f64, pub push_gain: f64, pub swarm_gain: f64, pub spin: f64 }

/// JS Math.max(lo, v) (NaN이면 NaN) · Math.min(hi, v)
#[inline] fn jmax(a: f64, b: f64) -> f64 { if a.is_nan() || b.is_nan() { f64::NAN } else if a > b { a } else if b > a { b } else if a == 0.0 && b == 0.0 { if a.is_sign_positive() { a } else { b } } else { a } }
#[inline] fn jmin(a: f64, b: f64) -> f64 { if a.is_nan() || b.is_nan() { f64::NAN } else if a < b { a } else if b < a { b } else if a == 0.0 && b == 0.0 { if a.is_sign_negative() { a } else { b } } else { a } }
#[inline] fn clamp(v: f64, lo: f64, hi: f64) -> f64 { jmin(hi, jmax(lo, v)) }
#[inline] fn fin(x: f64) -> f64 { if x.is_finite() { x } else { 0.0 } }
#[inline] fn floor(x: f64) -> f64 { cw_particles::floor(x) }
#[inline] fn ceil(x: f64) -> f64 { let f = floor(x); if f == x { x } else if x < 0.0 && f + 1.0 == 0.0 { -0.0 } else { f + 1.0 } }

pub struct Form {
    pub n: usize,
    pub pos: Vec<f32>,
    pub nbr: Vec<i32>,
    pub nbr_start: Vec<i32>,
    pub lookup: Vec<i32>,
    pub wander: [f64; 4],
    pub d: Vec<f32>,
    pub v: Vec<f32>,
    pub t: f64,
    pub angle: f64,
    pub non_finite: u32,
    press: Vec<f32>,
    /// 입자 자리(바깥이 채움 — wasm에서는 JS가 이 칸에 복사) · 최대 max_field개
    pub fx: Vec<f32>,
    pub fy: Vec<f32>,
}

impl Form {
    pub fn new(n: usize, nbr_len: usize, max_field: usize) -> Form {
        Form { n, pos: vec![0f32; n * 3], nbr: vec![0i32; nbr_len], nbr_start: vec![0i32; n + 1], lookup: vec![0i32; LON * LAT], wander: [0.0; 4],
            d: vec![0f32; n], v: vec![0f32; n], t: 0.0, angle: 0.0, non_finite: 0, press: vec![0f32; n], fx: vec![0f32; max_field], fy: vec![0f32; max_field] }
    }
    /// JS pushDir(t)
    #[inline]
    fn push_dir<M: FormMath>(&self, m: &M, t: f64) -> (f64, f64, f64) {
        let [p0, q0, wp, wq] = self.wander;
        let lon = p0 + t * wp * 6.283; let lat = m.sin(q0 + t * wq * 6.283) * 1.1; let c = m.cos(lat);
        (c * m.cos(lon), m.sin(lat), c * m.sin(lon))
    }
    /// JS step(dt, s, { push, pulse, twist, field }). field_count = 0이면 field 없음(JS null과 같음 — 0개 field도 누르기 없음으로 같음)
    #[allow(clippy::too_many_arguments)]
    pub fn step<M: FormMath>(&mut self, m: &M, dt: f64, s: &FormSettings, push: f64, pulse: f64, twist: f64, field: Option<usize>) {
        if !(dt > 0.0) || !dt.is_finite() { return }
        let push = clamp(fin(push), -4.0, 4.0); let pulse = clamp(fin(pulse), -4.0, 4.0); let twist = clamp(fin(twist), -4.0, 4.0);
        let n = self.n;
        for p in self.press.iter_mut() { *p = 0.0 }
        if let Some(count) = field { if s.swarm_gain > 0.0 {
            let k = s.swarm_gain * 2400.0 / jmax(1.0, count as f64);
            for i in 0..count {
                let (x, y) = (self.fx[i] as f64, self.fy[i] as f64);
                let a = jmin((LON - 1) as f64, floor(((x % 1.0) + 1.0) % 1.0 * LON as f64));
                let b = jmin((LAT - 1) as f64, floor(((y % 1.0) + 1.0) % 1.0 * LAT as f64));
                let idx = self.lookup[(a * LAT as f64 + b) as usize] as usize;
                self.press[idx] = (self.press[idx] as f64 + k) as f32;
            }
        } }
        let steps = jmax(1.0, ceil(dt * 240.0)); let h = dt / steps;
        let mut bad = 0u32;
        let mut st = 0.0;
        while st < steps {
            let (px, py, pz) = self.push_dir(m, self.t);
            for i in 0..n {
                let (a0, a1) = (self.nbr_start[i] as usize, self.nbr_start[i + 1] as usize);
                let mut lap = 0f64; for k in a0..a1 { lap += self.d[self.nbr[k] as usize] as f64 }
                let di = self.d[i] as f64;
                lap = lap / (a1 - a0) as f64 - di;
                let dot = self.pos[i * 3] as f64 * px + self.pos[i * 3 + 1] as f64 * py + self.pos[i * 3 + 2] as f64 * pz;
                let m0 = jmax(0.0, dot); let w6 = if m0 == 0.0 { 0.0 } else { m.pow(m0, 6.0) };
                let drive = s.push_gain * push * w6 * 6.0 + pulse * 0.8 - self.press[i] as f64 * 0.12;
                let mut acc = s.tension * lap * 60.0 - s.stiffness * di * 4.0 - s.damping * self.v[i] as f64 * 2.0 + drive;
                if !acc.is_finite() { acc = 0.0; bad += 1 }
                let mut vi = self.v[i] as f64 + acc * h; if !vi.is_finite() { vi = 0.0; bad += 1 }
                self.v[i] = clamp(vi, -20.0, 20.0) as f32;
            }
            for i in 0..n { let mut di = self.d[i] as f64 + self.v[i] as f64 * h; if !di.is_finite() { di = 0.0; bad += 1 } self.d[i] = clamp(di, -0.6, 0.6) as f32 }
            self.t += h;
            st += 1.0;
        }
        self.non_finite = bad;
        self.angle += (s.spin + twist * 0.25) * dt * PI * 2.0;
    }
}
