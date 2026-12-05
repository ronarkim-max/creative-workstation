//! RUST-PUSH-01 네이티브 시험·측정 입구. stdin(LE): u32 n · u32 steps · u32 limit · u32 mode(0 run · 1 bench) · f32 pos[4n] · f32 vel[4n] · 단계마다 f32 c[8](bench는 하나)
//! run 나옴: f32 pos[4n] · f32 vel[4n] · u32 inside[steps] · u32 ran[steps]   bench 나옴: 단계 ms 줄마다
use std::io::{Read, Write};
use std::time::Instant;
fn main() {
    let mut b = Vec::new(); std::io::stdin().read_to_end(&mut b).unwrap();
    let mut p = 0usize;
    let mut u = || { let v = u32::from_le_bytes(b[p..p + 4].try_into().unwrap()); p += 4; v };
    let (n, steps, limit, mode) = (u() as usize, u() as usize, u() as usize, u());
    let mut pos: Vec<f32> = (0..4 * n).map(|_| f32::from_bits(u())).collect();
    let mut vel: Vec<f32> = (0..4 * n).map(|_| f32::from_bits(u())).collect();
    let mut out = std::io::stdout().lock();
    if mode == 1 {
        let c: [f32; 8] = core::array::from_fn(|_| f32::from_bits(u()));
        let mut ts = Vec::with_capacity(steps);
        for _ in 0..steps { let t0 = Instant::now(); cw_push::step(&mut pos, &mut vel, n, &c, limit); ts.push(t0.elapsed().as_secs_f64() * 1000.0) }
        for t in ts { writeln!(out, "{}", t).unwrap() }
        return;
    }
    let (mut ins, mut ran) = (Vec::new(), Vec::new());
    for _ in 0..steps { let c: [f32; 8] = core::array::from_fn(|_| f32::from_bits(u())); let (r, i) = cw_push::step(&mut pos, &mut vel, n, &c, limit); ins.push(i); ran.push(r as u32) }
    let mut o = Vec::new();
    for x in pos.iter().chain(vel.iter()) { o.extend_from_slice(&x.to_le_bytes()) }
    for x in ins.iter().chain(ran.iter()) { o.extend_from_slice(&x.to_le_bytes()) }
    out.write_all(&o).unwrap();
}
