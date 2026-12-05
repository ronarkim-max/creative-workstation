//! The Rust port of `src/master-api.ts` (RustAnything 시험 — app/src/worklets/master-dsp.ts의 클립·리미터·계량을 그대로 옮김).
//! 실시간 커널 꼴: 상태 구조체 `Master`는 `new`에서만 할당하고 `step`은 할당하지 않는다.

#![forbid(unsafe_code)]

use std::f64::consts::PI;

const OS: usize = 4;
const T: usize = 12;

fn k_weight(sr: f64) -> ([f64; 5], [f64; 5]) {
    let f0 = 1681.974450955533_f64;
    let g = 3.999843853973347_f64;
    let q = 0.7071752369554196_f64;
    let mut k = ((PI * f0) / sr).tan();
    let vh = 10f64.powf(g / 20.0);
    let vb = vh.powf(0.4996667741545416);
    let mut a0 = 1.0 + k / q + k * k;
    let s = [
        (vh + (vb * k) / q + k * k) / a0,
        (2.0 * (k * k - vh)) / a0,
        (vh - (vb * k) / q + k * k) / a0,
        (2.0 * (k * k - 1.0)) / a0,
        (1.0 - k / q + k * k) / a0,
    ];
    let f1 = 38.13547087602444_f64;
    let q1 = 0.5003270373238773_f64;
    k = ((PI * f1) / sr).tan();
    a0 = 1.0 + k / q1 + k * k;
    let h = [
        1.0,
        -2.0,
        1.0,
        (2.0 * (k * k - 1.0)) / a0,
        (1.0 - k / q1 + k * k) / a0,
    ];
    (s, h)
}

fn bessel_i0(x: f64) -> f64 {
    let mut s = 1.0;
    let mut t = 1.0;
    for k in 1..40 {
        let kk = (2 * k) as f64;
        t *= (x / kk) * (x / kk);
        s += t;
    }
    s
}

fn tp_fir() -> [[f64; T]; OS - 1] {
    let beta = 7.0;
    let cut = 0.9;
    let mut ph = [[0.0; T]; OS - 1];
    for p in 1..OS {
        let c = &mut ph[p - 1];
        let mut sum = 0.0;
        for (j, cj) in c.iter_mut().enumerate() {
            let d = j as f64 - (T as f64 / 2.0 - 1.0) - p as f64 / OS as f64;
            let x = PI * d * cut;
            let sinc = if d == 0.0 { 1.0 } else { x.sin() / x };
            let pos = (d + T as f64 / 2.0) / T as f64;
            let r = 2.0 * pos - 1.0;
            let w = if r.abs() >= 1.0 {
                0.0
            } else {
                bessel_i0(beta * (1.0 - r * r).sqrt()) / bessel_i0(beta)
            };
            *cj = sinc * w;
            sum += *cj;
        }
        for cj in c.iter_mut() {
            *cj /= sum;
        }
    }
    ph
}

/// JS Math.round(x): 반은 위로(+∞ 쪽).
fn js_round(x: f64) -> f64 {
    (x + 0.5).floor()
}

fn interp_max(fir: &[[f64; T]; OS - 1], h: &[f64], w: usize) -> f64 {
    let (mut a, mut b, mut c) = (0.0, 0.0, 0.0);
    for j in 0..T {
        let x = h[w + j];
        a += fir[0][j] * x;
        b += fir[1][j] * x;
        c += fir[2][j] * x;
    }
    let (a, b, c) = (a.abs(), b.abs(), c.abs());
    if a > b {
        if a > c { a } else { c }
    } else if b > c {
        b
    } else {
        c
    }
}

fn biq(c: &[f64; 5], x: f64, z: &mut [f64; 8], o: usize) -> f64 {
    let y = c[0] * x + z[o];
    z[o] = c[1] * x - c[3] * y + z[o + 1];
    z[o + 1] = c[2] * x - c[4] * y;
    y
}

/// JS `Math.max(a,b,c,d)` 중 NaN 전파를 따라 함.
fn js_max4(a: f64, b: f64, c: f64, d: f64) -> f64 {
    if a.is_nan() || b.is_nan() || c.is_nan() || d.is_nan() {
        return f64::NAN;
    }
    a.max(b).max(c).max(d)
}

fn js_sign(x: f64) -> f64 {
    if x.is_nan() {
        f64::NAN
    } else if x > 0.0 {
        1.0
    } else if x < 0.0 {
        -1.0
    } else {
        x
    }
}

pub struct Master {
    sr: f64,
    shelf: [f64; 5],
    hp: [f64; 5],
    fir: [[f64; T]; OS - 1],
    clip_on: bool,
    clip_at: f64,
    clip_w: f64,
    lim_on: bool,
    ceil: f64,
    rel_c: f64,
    w: usize,
    b: usize,
    lat: usize,
    pub clipped: u64,
    pub limited: u64,
    h_l: Vec<f64>,
    h_r: Vec<f64>,
    hw: usize,
    d_l: Vec<f32>,
    d_r: Vec<f32>,
    dw: usize,
    dq_v: Vec<f64>,
    dq_i: Vec<f64>,
    dq_h: usize,
    dq_n: usize,
    ti: f64,
    rel: f64,
    bx: Vec<f64>,
    bw: usize,
    bsum: f64,
    gr_min: f64,
    kz: [f64; 8],
    blk: f64,
    ring: [f64; 30],
    rn: usize,
    rw: usize,
    acc: f64,
    acc_n: f64,
    m_l: [f64; 2 * T],
    m_r: [f64; 2 * T],
    mw: usize,
    tp_max: f64,
    tp_all: f64,
    pub out_l: f64,
    pub out_r: f64,
}

impl Master {
    pub fn new(sr: f64) -> Master {
        let (shelf, hp) = k_weight(sr);
        let w = (T as f64 + 4.0).max(js_round(0.0015 * sr)) as usize;
        let b = w - T + 1;
        let lat = w - 1;
        Master {
            sr,
            shelf,
            hp,
            fir: tp_fir(),
            clip_on: false,
            clip_at: 0.8,
            clip_w: 0.2,
            lim_on: false,
            ceil: 10f64.powf(-1.0 / 20.0),
            rel_c: (-1.0 / (0.1 * sr)).exp(),
            w,
            b,
            lat,
            clipped: 0,
            limited: 0,
            h_l: vec![0.0; 2 * T],
            h_r: vec![0.0; 2 * T],
            hw: 0,
            d_l: vec![0.0; lat],
            d_r: vec![0.0; lat],
            dw: 0,
            dq_v: vec![0.0; w + 1],
            dq_i: vec![0.0; w + 1],
            dq_h: 0,
            dq_n: 0,
            ti: 0.0,
            rel: 1.0,
            bx: vec![1.0; b],
            bw: 0,
            bsum: b as f64,
            gr_min: 1.0,
            kz: [0.0; 8],
            blk: js_round(sr / 10.0),
            ring: [0.0; 30],
            rn: 0,
            rw: 0,
            acc: 0.0,
            acc_n: 0.0,
            m_l: [0.0; 2 * T],
            m_r: [0.0; 2 * T],
            mw: 0,
            tp_max: 0.0,
            tp_all: 0.0,
            out_l: 0.0,
            out_r: 0.0,
        }
    }

    /// JS `set(cfg)`와 같은 식(기본값·하한 포함).
    pub fn set(
        &mut self,
        clip_on: bool,
        clip_at: f64,
        clip_w: f64,
        lim_on: bool,
        ceiling: f64,
        release: f64,
    ) {
        self.clip_on = clip_on;
        self.clip_at = if clip_at > 0.0 { clip_at } else { 0.8 };
        self.clip_w = if clip_w > 0.0 { clip_w } else { 0.2 };
        let was = self.lim_on;
        self.lim_on = lim_on;
        self.ceil = 10f64.powf((if ceiling.is_finite() { ceiling } else { -1.0 }) / 20.0);
        let rel = if release > 0.0 { release } else { 0.1 };
        self.rel_c = (-1.0 / (0.005f64.max(rel) * self.sr)).exp();
        if self.lim_on && !was {
            self.reset();
        }
    }

    pub fn reset(&mut self) {
        self.h_l.fill(0.0);
        self.h_r.fill(0.0);
        self.hw = 0;
        self.d_l.fill(0.0);
        self.d_r.fill(0.0);
        self.dw = 0;
        self.dq_h = 0;
        self.dq_n = 0;
        self.rel = 1.0;
        self.bx.fill(1.0);
        self.bw = 0;
        self.bsum = self.b as f64;
    }

    fn clip(&mut self, x: f64) -> f64 {
        let a = x.abs();
        if a <= self.clip_at {
            return x;
        }
        self.clipped += 1;
        js_sign(x) * (self.clip_at + self.clip_w * ((a - self.clip_at) / self.clip_w).tanh())
    }

    fn meter(&mut self, l: f64, r: f64) {
        let kl0 = biq(&self.shelf, l, &mut self.kz, 0);
        let kl = biq(&self.hp, kl0, &mut self.kz, 2);
        let kr0 = biq(&self.shelf, r, &mut self.kz, 4);
        let kr = biq(&self.hp, kr0, &mut self.kz, 6);
        self.acc += kl * kl + kr * kr;
        self.acc_n += 1.0;
        if self.acc_n >= self.blk {
            self.ring[self.rw] = self.acc / self.acc_n;
            self.rw = (self.rw + 1) % 30;
            if self.rn < 30 {
                self.rn += 1;
            }
            self.acc = 0.0;
            self.acc_n = 0.0;
        }
        self.m_l[self.mw] = l;
        self.m_l[self.mw + T] = l;
        self.m_r[self.mw] = r;
        self.m_r[self.mw + T] = r;
        self.mw = (self.mw + 1) % T;
        let mut p = if l.abs() > r.abs() { l.abs() } else { r.abs() };
        let il = interp_max(&self.fir, &self.m_l, self.mw);
        let ir = interp_max(&self.fir, &self.m_r, self.mw);
        if il > p {
            p = il;
        }
        if ir > p {
            p = ir;
        }
        if p > self.tp_max {
            self.tp_max = p;
        }
        if p > self.tp_all {
            self.tp_all = p;
        }
    }

    /// 표본 하나: 클립 → 리미터 → 계량. 결과는 out_l·out_r(할당 없음).
    pub fn step(&mut self, mut l: f64, mut r: f64) {
        if self.clip_on {
            l = self.clip(l);
            r = self.clip(r);
        }
        if self.lim_on {
            let hw = self.hw;
            self.h_l[hw] = l;
            self.h_l[hw + T] = l;
            self.h_r[hw] = r;
            self.h_r[hw + T] = r;
            self.hw = (hw + 1) % T;
            let c0 = (self.hw + T / 2 - 1) % T;
            let c1 = (self.hw + T / 2) % T;
            let mut p = js_max4(
                self.h_l[c0].abs(),
                self.h_l[c1].abs(),
                self.h_r[c0].abs(),
                self.h_r[c1].abs(),
            );
            let il = interp_max(&self.fir, &self.h_l, self.hw);
            let ir = interp_max(&self.fir, &self.h_r, self.hw);
            if il > p {
                p = il;
            }
            if ir > p {
                p = ir;
            }
            let t = if p > self.ceil { self.ceil / p } else { 1.0 };
            let wn = self.w + 1;
            while self.dq_n > 0 && self.dq_v[(self.dq_h + self.dq_n - 1) % wn] >= t {
                self.dq_n -= 1;
            }
            self.dq_v[(self.dq_h + self.dq_n) % wn] = t;
            self.dq_i[(self.dq_h + self.dq_n) % wn] = self.ti;
            self.dq_n += 1;
            while self.dq_i[self.dq_h] <= self.ti - self.w as f64 {
                self.dq_h = (self.dq_h + 1) % wn;
                self.dq_n -= 1;
            }
            let hmin = self.dq_v[self.dq_h];
            self.ti += 1.0;
            self.rel = if hmin < self.rel {
                hmin
            } else {
                hmin + (self.rel - hmin) * self.rel_c
            };
            self.bsum += self.rel - self.bx[self.bw];
            self.bx[self.bw] = self.rel;
            self.bw = (self.bw + 1) % self.b;
            if self.bw == 0 {
                let mut s = 0.0;
                for v in &self.bx {
                    s += *v;
                }
                self.bsum = s;
            }
            let g = self.bsum / self.b as f64;
            if g < self.gr_min {
                self.gr_min = g;
            }
            if g < 0.99999 {
                self.limited += 1;
            }
            let ol = self.d_l[self.dw] as f64;
            let or = self.d_r[self.dw] as f64;
            self.d_l[self.dw] = l as f32;
            self.d_r[self.dw] = r as f32;
            self.dw = (self.dw + 1) % self.lat;
            l = ol * g;
            r = or * g;
        }
        self.out_l = l;
        self.out_r = r;
        self.meter((l as f32) as f64, (r as f32) as f64);
    }
}

/// Port of `masterRender` (`src/master-api.ts:3`).
pub fn master_render(
    sample_rate: f64,
    clip_on: bool,
    lim_on: bool,
    ceiling: f64,
    input: Vec<f64>,
) -> Result<Vec<f64>, String> {
    let mut m = Master::new(sample_rate);
    m.set(clip_on, 0.8, 0.2, lim_on, ceiling, 0.1);
    let mut out = Vec::with_capacity(input.len() * 2);
    for x in input {
        let x = if x.is_finite() { x } else { 0.0 };
        m.step(x, -x * 0.5);
        out.push(m.out_l);
        out.push(m.out_r);
    }
    Ok(out)
}

/// Port of `kWeightShelf` (`src/master-api.ts:10`).
pub fn k_weight_shelf(sample_rate: f64) -> Result<Vec<f64>, String> {
    Ok(k_weight(sample_rate).0.to_vec())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn limiter_latency_matches_js_formula() {
        let m = Master::new(48000.0);
        assert_eq!(m.w, 72);
        assert_eq!(m.lat, 71);
    }

    #[test]
    fn limiter_off_clip_off_is_identity() {
        let out = master_render(48000.0, false, false, -1.0, vec![0.25, -1.5, 3.0]).unwrap();
        assert_eq!(out, vec![0.25, -0.125, -1.5, 0.75, 3.0, -1.5]);
    }
}
