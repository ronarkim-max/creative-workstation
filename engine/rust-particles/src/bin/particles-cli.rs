//! RUST-PART-01 네이티브 시험·측정 입구(제품 길 아님 — 제품은 wasm).
//!   particles-cli run <n> <seed> <steps> <dt> <speed> <coupling> <noise> <attract> <lag> <radius> <force-mode>
//!       → stdout: a·x·y(f32 LE 바이트) + t·last_speed(f64 LE). force-mode: 숫자 하나(고정) 또는 "cycle17"(JS 지문 시험과 같은 (i%17)/8)
//!   (run·bench는 fdlibm 판 삼각함수 — V8과 같은 식. 환경 변수 CW_TRIG=std면 glibc)
//!   particles-cli trig <fd|std>  ← stdin: f64 LE 쌍(y, x) 여러 개 → stdout: 쌍마다 cos(y)·sin(y)·atan2(y,x) f64 LE (V8 Math와 비트 비교용)
//!   particles-cli pow  ← stdin: f64 LE 쌍(x, y) → fdlibm pow (V8 Math.pow와 비트 비교: tools/perf/pow-diff.ts)
//!   particles-cli bench <n> <steps> <attract> <lag> <radius> <reps> → 한 단계 ms 표본(줄마다 하나)
use cw_particles::{Settings, Sim, Trig};
use std::io::{Read, Write};
use std::time::Instant;

/// 이 기계의 C 라이브러리(glibc) 삼각함수 — V8과 같은지는 trig 모드로 잰다
struct StdTrig;
impl Trig for StdTrig {
    #[inline] fn cos(&self, x: f64) -> f64 { x.cos() }
    #[inline] fn sin(&self, x: f64) -> f64 { x.sin() }
    #[inline] fn atan2(&self, y: f64, x: f64) -> f64 { y.atan2(x) }
}

/// fdlibm 옮긴 판(V8과 같은 식) — 큰 각도는 옮기지 않아 멈춤(알림)
struct FdTrig;
impl Trig for FdTrig {
    #[inline] fn cos(&self, x: f64) -> f64 { cw_particles::fdlibm::cos(x).expect("큰 각도(>823550) — rem_pio2 큰 길은 옮기지 않음") }
    #[inline] fn sin(&self, x: f64) -> f64 { cw_particles::fdlibm::sin(x).expect("큰 각도(>823550) — rem_pio2 큰 길은 옮기지 않음") }
    #[inline] fn atan2(&self, y: f64, x: f64) -> f64 { cw_particles::fdlibm::atan2(y, x) }
}

fn num(a: &[String], i: usize) -> f64 { a[i].parse::<f64>().unwrap_or_else(|_| panic!("숫자 아님: {}", a[i])) }

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let mut out = std::io::stdout().lock();
    match a.get(1).map(|s| s.as_str()) {
        Some("run") => {
            let (n, seed, steps, dt) = (num(&a, 2) as usize, num(&a, 3), num(&a, 4) as usize, num(&a, 5));
            let s = Settings { speed: num(&a, 6), coupling: num(&a, 7), noise: num(&a, 8), attract: num(&a, 9), lag: num(&a, 10), radius: num(&a, 11) };
            let cycle = a[12] == "cycle17";
            let fixed = if cycle { 0.0 } else { num(&a, 12) };
            let mut sim = Sim::new(n, seed);
            let std_trig = std::env::var("CW_TRIG").as_deref() == Ok("std");
            for i in 0..steps { let f = if cycle { (i % 17) as f64 / 8.0 } else { fixed }; if std_trig { sim.step(&StdTrig, dt, &s, f) } else { sim.step(&FdTrig, dt, &s, f) } }
            let mut buf = Vec::with_capacity(n * 12 + 16);
            for v in [&sim.a, &sim.x, &sim.y] { for f in v.iter() { buf.extend_from_slice(&f.to_le_bytes()) } }
            buf.extend_from_slice(&sim.t.to_le_bytes()); buf.extend_from_slice(&sim.last_speed.to_le_bytes());
            out.write_all(&buf).unwrap();
        }
        Some("trig") => {
            let mut inp = Vec::new(); std::io::stdin().read_to_end(&mut inp).unwrap();
            let mut buf = Vec::with_capacity(inp.len() / 16 * 24);
            let fd = a.get(2).map(|s| s.as_str()) != Some("std");
            for c in inp.chunks_exact(16) {
                let y = f64::from_le_bytes(c[0..8].try_into().unwrap()); let x = f64::from_le_bytes(c[8..16].try_into().unwrap());
                let v = if fd { [cw_particles::fdlibm::cos(y).unwrap_or(f64::NAN), cw_particles::fdlibm::sin(y).unwrap_or(f64::NAN), FdTrig.atan2(y, x)] } else { [StdTrig.cos(y), StdTrig.sin(y), StdTrig.atan2(y, x)] };
                for v in v { buf.extend_from_slice(&v.to_le_bytes()) }
            }
            out.write_all(&buf).unwrap();
        }
        Some("pow") => { // stdin: f64 LE 쌍(x, y) → fdlibm pow(x, y) f64 LE
            let mut inp = Vec::new(); std::io::stdin().read_to_end(&mut inp).unwrap();
            let mut buf = Vec::with_capacity(inp.len() / 2);
            for c in inp.chunks_exact(16) { let x = f64::from_le_bytes(c[0..8].try_into().unwrap()); let y = f64::from_le_bytes(c[8..16].try_into().unwrap()); buf.extend_from_slice(&cw_particles::fdlibm::pow(x, y).to_le_bytes()) }
            out.write_all(&buf).unwrap();
        }
        Some("bench") => {
            let (n, steps) = (num(&a, 2) as usize, num(&a, 3) as usize);
            let s = Settings { speed: 1.0, coupling: 0.3, noise: 0.4, attract: num(&a, 4), lag: num(&a, 5), radius: num(&a, 6) };
            let reps = num(&a, 7) as usize;
            let mut sim = Sim::new(n, 11.0);
            let std_trig = std::env::var("CW_TRIG").as_deref() == Ok("std");
            let one = |sim: &mut Sim| if std_trig { sim.step(&StdTrig, 1.0 / 60.0, &s, 0.5) } else { sim.step(&FdTrig, 1.0 / 60.0, &s, 0.5) };
            for _ in 0..steps { one(&mut sim) } // 데우기
            let mut ts = Vec::with_capacity(reps);
            for _ in 0..reps { let t0 = Instant::now(); one(&mut sim); ts.push(t0.elapsed().as_secs_f64() * 1000.0) }
            for t in ts { writeln!(out, "{}", t).unwrap() }
        }
        _ => { eprintln!("쓰임: particles-cli run|trig|bench …"); std::process::exit(2) }
    }
}
