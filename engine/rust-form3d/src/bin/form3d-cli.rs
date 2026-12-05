//! RUST-FORM-01 네이티브 시험·측정 입구(제품 길 아님). stdin 한 덩어리(LE):
//!   u32 n · u32 nbr_len · u32 steps · u32 max_field · u32 mode(0 = run, 1 = bench: 같은 입력을 steps번 반복하고 단계 ms를 줄마다)
//!   f32 pos[n*3] · i32 nbr[nbr_len] · i32 nbr_start[n+1] · i32 lookup[72*36] · f64 wander[4]
//!   단계마다: f64 dt · f64 tension · stiffness · damping · push_gain · swarm_gain · spin · push · pulse · twist · i32 field_count(−1 = 없음) · f32 x[count] · f32 y[count]
//!     (bench는 단계 하나만 주고 그것을 steps번)
//! 나오는 것(run): f32 d[n] · f32 v[n] · f64 t · f64 angle · u32 non_finite
//! 삼각함수 = fdlibm 옮긴 판(V8과 비트 같음) · pow = fdlibm 옮긴 판(V8과 끝자리가 다를 수 있음 — 바람(push)이 0이면 값에 안 닿음)
use cw_form3d::{Form, FormMath, FormSettings, LAT, LON};
use std::io::{Read, Write};
use std::time::Instant;
struct Fd;
impl FormMath for Fd {
    fn cos(&self, x: f64) -> f64 { cw_particles::fdlibm::cos(x).expect("큰 각도") }
    fn sin(&self, x: f64) -> f64 { cw_particles::fdlibm::sin(x).expect("큰 각도") }
    fn pow(&self, x: f64, y: f64) -> f64 { cw_particles::fdlibm::pow(x, y) }
}
struct R { b: Vec<u8>, p: usize }
impl R {
    fn u32(&mut self) -> u32 { let v = u32::from_le_bytes(self.b[self.p..self.p + 4].try_into().unwrap()); self.p += 4; v }
    fn i32(&mut self) -> i32 { self.u32() as i32 }
    fn f32(&mut self) -> f32 { f32::from_bits(self.u32()) }
    fn f64(&mut self) -> f64 { let v = f64::from_le_bytes(self.b[self.p..self.p + 8].try_into().unwrap()); self.p += 8; v }
}
fn main() {
    let mut b = Vec::new(); std::io::stdin().read_to_end(&mut b).unwrap();
    let mut r = R { b, p: 0 };
    let (n, nl, steps, maxf, mode) = (r.u32() as usize, r.u32() as usize, r.u32() as usize, r.u32() as usize, r.u32());
    let mut f = Form::new(n, nl, maxf);
    for x in f.pos.iter_mut() { *x = r.f32() } for x in f.nbr.iter_mut() { *x = r.i32() } for x in f.nbr_start.iter_mut() { *x = r.i32() }
    for x in f.lookup.iter_mut().take(LON * LAT) { *x = r.i32() } for w in f.wander.iter_mut() { *w = r.f64() }
    let one = |f: &mut Form, r: &mut R| -> (f64, FormSettings, f64, f64, f64, Option<usize>) {
        let dt = r.f64(); let s = FormSettings { tension: r.f64(), stiffness: r.f64(), damping: r.f64(), push_gain: r.f64(), swarm_gain: r.f64(), spin: r.f64() };
        let (push, pulse, twist) = (r.f64(), r.f64(), r.f64()); let c = r.i32();
        let field = if c < 0 { None } else { let c = c as usize; for i in 0..c { f.fx[i] = r.f32() } for i in 0..c { f.fy[i] = r.f32() } Some(c) };
        (dt, s, push, pulse, twist, field)
    };
    let mut out = std::io::stdout().lock();
    if mode == 1 {
        let (dt, s, push, pulse, twist, field) = one(&mut f, &mut r);
        let mut ts = Vec::with_capacity(steps);
        for _ in 0..steps { let t0 = Instant::now(); f.step(&Fd, dt, &s, push, pulse, twist, field); ts.push(t0.elapsed().as_secs_f64() * 1000.0) }
        for t in ts { writeln!(out, "{}", t).unwrap() }
        return;
    }
    for _ in 0..steps { let (dt, s, push, pulse, twist, field) = one(&mut f, &mut r); f.step(&Fd, dt, &s, push, pulse, twist, field) }
    let mut o = Vec::new();
    for x in &f.d { o.extend_from_slice(&x.to_le_bytes()) } for x in &f.v { o.extend_from_slice(&x.to_le_bytes()) }
    o.extend_from_slice(&f.t.to_le_bytes()); o.extend_from_slice(&f.angle.to_le_bytes()); o.extend_from_slice(&f.non_finite.to_le_bytes());
    out.write_all(&o).unwrap();
}
