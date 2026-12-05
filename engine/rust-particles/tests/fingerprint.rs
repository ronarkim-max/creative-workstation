//! RUST-PART-01: JS 시험 `app/src/loop/perf-model.test.ts`의 CW-408 고정 지문(JS 판이 비트까지 이 값)을 Rust 판도 내는가.
//! 조건·지문 글은 그 시험과 같다 — 이 값이 바뀌면 둘 중 하나의 뜻이 바뀐 것.
use cw_particles::{fdlibm, js_round, floor, Mulberry32, Settings, Sim, Trig};
struct Fd;
impl Trig for Fd {
    fn cos(&self, x: f64) -> f64 { fdlibm::cos(x).unwrap() }
    fn sin(&self, x: f64) -> f64 { fdlibm::sin(x).unwrap() }
    fn atan2(&self, y: f64, x: f64) -> f64 { fdlibm::atan2(y, x) }
}
fn fnv(v: &[f32]) -> String {
    let mut h: u32 = 0x811c9dc5;
    for f in v { for b in f.to_le_bytes() { h = (h ^ b as u32).wrapping_mul(0x01000193) } }
    format!("{:x}", h)
}
const FINGERPRINT: [&str; 3] = ["b5e789d51aa59f038e51eaa", "6545e25b7342835af25e4c73", "9bd71f2cba04f4f729c473bc"];

#[test]
fn cw408_fingerprint_matches_js() {
    let mut out = Vec::new();
    for n in [10usize, 300, 2000] {
        let mut s = Sim::new(n, 3.0);
        let st = Settings { speed: 1.3, coupling: 0.2, noise: 0.4, attract: 0.0, lag: 0.0, radius: 1.0 };
        for i in 0..300 { s.step(&Fd, 1.0 / 60.0, &st, (i % 17) as f64 / 8.0) }
        out.push(format!("{}{}{}", fnv(&s.a), fnv(&s.x), fnv(&s.y)));
    }
    assert_eq!(out, FINGERPRINT);
}

#[test]
fn mulberry32_matches_js_first_values() {
    // JS: seededRandom(1)() 처음 셋 — node -e로 뽑은 값(아래 주석의 명령)
    // node -e "import('./app/src/loop/signal.ts').then(m=>{const r=m.seededRandom(1);console.log(r(),r(),r())})"
    let mut r = Mulberry32::new(1.0);
    let got = [r.next(), r.next(), r.next()];
    assert_eq!(got, [0.6270739405881613, 0.002735721180215478, 0.5274470399599522]);
}

#[test]
fn js_round_and_floor_rules() {
    for (x, want) in [(0.5, 1.0), (-0.5, -0.0), (1.5, 2.0), (-1.5, -1.0), (0.49999999999999994, 0.0), (-0.49999999999999994, -0.0), (2.5, 3.0), (-2.5, -2.0)] {
        let r = js_round(x); assert!(r == want && r.is_sign_negative() == want.is_sign_negative(), "round({x}) = {r}, 바람 {want}");
    }
    for (x, want) in [(-0.0f64, -0.0f64), (-0.5, -1.0), (0.999, 0.0), (-1.0, -1.0), (3.7, 3.0)] { let f = floor(x); assert!(f == want && f.is_sign_negative() == want.is_sign_negative(), "floor({x}) = {f}") }
}

#[test]
fn step_ignores_bad_dt_and_sanitizes_force() {
    let mut s = Sim::new(50, 9.0);
    let st = Settings { speed: 1.0, coupling: 0.5, noise: 0.3, attract: 0.0, lag: 0.0, radius: 1.0 };
    let (x0, t0) = (s.x.clone(), s.t);
    for dt in [0.0, -1.0, f64::NAN, f64::INFINITY] { s.step(&Fd, dt, &st, 1.0) }
    assert_eq!(s.x, x0); assert_eq!(s.t, t0);
    let mut a = Sim::new(50, 9.0); let mut b = Sim::new(50, 9.0);
    a.step(&Fd, 0.1, &st, f64::NAN); b.step(&Fd, 0.1, &st, 0.0);
    assert_eq!(a.x, b.x);
    let mut c = Sim::new(50, 9.0); let mut d = Sim::new(50, 9.0);
    c.step(&Fd, 0.1, &st, 99.0); d.step(&Fd, 0.1, &st, 4.0);
    assert_eq!(c.x, d.x);
}

#[test]
fn positions_stay_in_unit_square_for_long_runs() {
    let mut s = Sim::new(500, 5.0);
    let st = Settings { speed: 5.0, coupling: 1.0, noise: 1.0, attract: -1.0, lag: 8.0, radius: 3.0 };
    for i in 0..3000 { s.step(&Fd, 0.5, &st, (i % 9) as f64); }
    assert!(s.x.iter().chain(s.y.iter()).all(|v| (0.0..=1.0).contains(v)), "위치는 [0,1] 안(f32 반올림으로 1.0까지)");
    assert!(s.a.iter().all(|v| v.is_finite()));
}

#[test]
fn abi_layer_same_as_sim_and_rejects_huge_count() {
    use cw_particles::abi;
    assert_eq!(abi::init(cw_particles::MAX_COUNT + 1, 1.0), 0);
    assert_eq!(abi::init(300, 3.0), 1);
    let mut s = Sim::new(300, 3.0);
    let st = Settings { speed: 1.3, coupling: 0.2, noise: 0.4, attract: 0.3, lag: 2.0, radius: 2.0 };
    for i in 0..50 { let f = (i % 17) as f64 / 8.0; abi::step(&Fd, 1.0 / 60.0, 1.3, 0.2, 0.4, 0.3, 2.0, 2.0, f); s.step(&Fd, 1.0 / 60.0, &st, f) }
    let c = abi::current().unwrap();
    assert_eq!(c.x, s.x); assert_eq!(c.a, s.a); assert_eq!(abi::get_t(), s.t); assert_eq!(abi::get_last_speed(), s.last_speed);
    assert_eq!(abi::ptr_x(), c.x.as_ptr());
    abi::set_t(9.0); assert_eq!(abi::get_t(), 9.0);
}
