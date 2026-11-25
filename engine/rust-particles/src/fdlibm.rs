//! fdlibm(Sun, 1993 — 자유 이용 허락 문구는 아래) 의 cos·sin·atan2를 옮긴 것 — **네이티브 시험 전용**.
//! V8의 `src/base/ieee754.cc`가 fdlibm을 옮겨 Math.cos·sin·atan2로 쓰므로, 같은 연산을 같은 순서로 하면 비트가 같다(시험: tools/perf/particles-trig-diff.ts).
//! 제품 wasm 판은 이것을 쓰지 않고 JS Math를 가져와 부른다(그래서 V8 판이 바뀌어도 같음).
//! 큰 각도(|x| > 2^19·π/2 ≈ 823550)의 줄이기(__kernel_rem_pio2)는 옮기지 않았다 — 그 범위면 `None`(시험이 그 경우를 따로 알림).
//!
//! ====================================================
//! Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
//! Developed at SunSoft, a Sun Microsystems, Inc. business.
//! Permission to use, copy, modify, and distribute this software is freely granted, provided that this notice is preserved.
//! ====================================================

#[inline] fn hi(x: f64) -> i32 { (x.to_bits() >> 32) as u32 as i32 }
#[inline] fn lo(x: f64) -> u32 { x.to_bits() as u32 }
#[inline] fn from_words(h: u32, l: u32) -> f64 { f64::from_bits(((h as u64) << 32) | l as u64) }

const NPIO2_HW: [i32; 32] = [
    0x3FF921FB, 0x400921FB, 0x4012D97C, 0x401921FB, 0x401F6A7A, 0x4022D97C, 0x4025FDBB, 0x402921FB, 0x402C463A, 0x402F6A7A, 0x4031475C,
    0x4032D97C, 0x40346B9C, 0x4035FDBB, 0x40378FDB, 0x403921FB, 0x403AB41B, 0x403C463A, 0x403DD85A, 0x403F6A7A, 0x40407E4C, 0x4041475C,
    0x4042106C, 0x4042D97C, 0x4043A28C, 0x40446B9C, 0x404534AC, 0x4045FDBB, 0x4046C6CB, 0x40478FDB, 0x404858EB, 0x404921FB,
];
const INVPIO2: f64 = 6.36619772367581382433e-01;
const PIO2_1: f64 = 1.57079632673412561417e+00;
const PIO2_1T: f64 = 6.07710050650619224932e-11;
const PIO2_2: f64 = 6.07710050630396597660e-11;
const PIO2_2T: f64 = 2.02226624879595063154e-21;
const PIO2_3: f64 = 2.02226624871116645580e-21;
const PIO2_3T: f64 = 8.47842766036889956997e-32;

/// __ieee754_rem_pio2 — 큰 각도는 None
fn rem_pio2(x: f64) -> Option<(i32, f64, f64)> {
    let hx = hi(x); let ix = hx & 0x7fffffff;
    if ix <= 0x3fe921fb { return Some((0, x, 0.0)) }
    if ix < 0x4002d97c {
        if hx > 0 {
            let mut z = x - PIO2_1;
            if ix != 0x3ff921fb { let y0 = z - PIO2_1T; return Some((1, y0, (z - y0) - PIO2_1T)) }
            z -= PIO2_2; let y0 = z - PIO2_2T; return Some((1, y0, (z - y0) - PIO2_2T));
        } else {
            let mut z = x + PIO2_1;
            if ix != 0x3ff921fb { let y0 = z + PIO2_1T; return Some((-1, y0, (z - y0) + PIO2_1T)) }
            z += PIO2_2; let y0 = z + PIO2_2T; return Some((-1, y0, (z - y0) + PIO2_2T));
        }
    }
    if ix <= 0x413921fb {
        let t = x.abs();
        let n = (t * INVPIO2 + 0.5) as i32;
        let fnn = n as f64;
        let mut r = t - fnn * PIO2_1;
        let mut w = fnn * PIO2_1T;
        let mut y0;
        if n < 32 && ix != NPIO2_HW[(n - 1) as usize] {
            y0 = r - w;
        } else {
            let j = ix >> 20;
            y0 = r - w;
            let mut i = j - ((hi(y0) >> 20) & 0x7ff);
            if i > 16 {
                let t = r; w = fnn * PIO2_2; r = t - w; w = fnn * PIO2_2T - ((t - r) - w); y0 = r - w;
                i = j - ((hi(y0) >> 20) & 0x7ff);
                if i > 49 { let t = r; w = fnn * PIO2_3; r = t - w; w = fnn * PIO2_3T - ((t - r) - w); y0 = r - w }
            }
        }
        let y1 = (r - y0) - w;
        return Some(if hx < 0 { (-n, -y0, -y1) } else { (n, y0, y1) });
    }
    if ix >= 0x7ff00000 { return Some((0, x - x, x - x)) }
    None
}

const S1: f64 = -1.66666666666666324348e-01;
const S2: f64 = 8.33333333332248946124e-03;
const S3: f64 = -1.98412698298579493134e-04;
const S4: f64 = 2.75573137070700676789e-06;
const S5: f64 = -2.50507602534068634195e-08;
const S6: f64 = 1.58969099521155010221e-10;
fn k_sin(x: f64, y: f64, iy: i32) -> f64 {
    let ix = hi(x) & 0x7fffffff;
    if ix < 0x3e400000 && (x as i32) == 0 { return x }
    let z = x * x; let v = z * x;
    let r = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)));
    if iy == 0 { x + v * (S1 + z * r) } else { x - ((z * (0.5 * y - v * r) - y) - v * S1) }
}
const C1: f64 = 4.16666666666666019037e-02;
const C2: f64 = -1.38888888888741095749e-03;
const C3: f64 = 2.48015872894767294178e-05;
const C4: f64 = -2.75573143513906633035e-07;
const C5: f64 = 2.08757232129817482790e-09;
const C6: f64 = -1.13596475577881948265e-11;
fn k_cos(x: f64, y: f64) -> f64 {
    let ix = hi(x) & 0x7fffffff;
    if ix < 0x3e400000 && (x as i32) == 0 { return 1.0 }
    let z = x * x;
    let r = z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6)))));
    if ix < 0x3FD33333 { return 1.0 - (0.5 * z - (z * r - x * y)) }
    let qx = if ix > 0x3fe90000 { 0.28125 } else { from_words((ix - 0x00200000) as u32, 0) };
    let hz = 0.5 * z - qx; let a = 1.0 - qx;
    a - (hz - (z * r - x * y))
}
pub fn cos(x: f64) -> Option<f64> {
    let ix = hi(x) & 0x7fffffff;
    if ix <= 0x3fe921fb { return Some(k_cos(x, 0.0)) }
    if ix >= 0x7ff00000 { return Some(x - x) }
    let (n, y0, y1) = rem_pio2(x)?;
    Some(match n & 3 { 0 => k_cos(y0, y1), 1 => -k_sin(y0, y1, 1), 2 => -k_cos(y0, y1), _ => k_sin(y0, y1, 1) })
}
pub fn sin(x: f64) -> Option<f64> {
    let ix = hi(x) & 0x7fffffff;
    if ix <= 0x3fe921fb { return Some(k_sin(x, 0.0, 0)) }
    if ix >= 0x7ff00000 { return Some(x - x) }
    let (n, y0, y1) = rem_pio2(x)?;
    Some(match n & 3 { 0 => k_sin(y0, y1, 1), 1 => k_cos(y0, y1), 2 => -k_sin(y0, y1, 1), _ => -k_cos(y0, y1) })
}

const ATANHI: [f64; 4] = [4.63647609000806093515e-01, 7.85398163397448278999e-01, 9.82793723247329054082e-01, 1.57079632679489655800e+00];
const ATANLO: [f64; 4] = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17];
const AT: [f64; 11] = [
    3.33333333333329318027e-01, -1.99999999998764832476e-01, 1.42857142725034663711e-01, -1.11111104054623557880e-01, 9.09088713343650656196e-02,
    -7.69187620504482999495e-02, 6.66107313738753120669e-02, -5.83357013379057348645e-02, 4.97687799461593236017e-02, -3.65315727442169155270e-02,
    1.62858201153657823623e-02,
];
pub fn atan(x0: f64) -> f64 {
    let mut x = x0;
    let hx = hi(x); let ix = hx & 0x7fffffff;
    let id: i32;
    if ix >= 0x44100000 {
        if ix > 0x7ff00000 || (ix == 0x7ff00000 && lo(x) != 0) { return x + x }
        return if hx > 0 { ATANHI[3] + ATANLO[3] } else { -ATANHI[3] - ATANLO[3] };
    }
    if ix < 0x3fdc0000 {
        if ix < 0x3e400000 { return x }
        id = -1;
    } else {
        x = x.abs();
        if ix < 0x3ff30000 {
            if ix < 0x3fe60000 { id = 0; x = (2.0 * x - 1.0) / (2.0 + x) } else { id = 1; x = (x - 1.0) / (x + 1.0) }
        } else if ix < 0x40038000 { id = 2; x = (x - 1.5) / (1.0 + 1.5 * x) } else { id = 3; x = -1.0 / x }
    }
    let z = x * x; let w = z * z;
    let s1 = z * (AT[0] + w * (AT[2] + w * (AT[4] + w * (AT[6] + w * (AT[8] + w * AT[10])))));
    let s2 = w * (AT[1] + w * (AT[3] + w * (AT[5] + w * (AT[7] + w * AT[9]))));
    if id < 0 { return x - x * (s1 + s2) }
    let id = id as usize;
    let z = ATANHI[id] - ((x * (s1 + s2) - ATANLO[id]) - x);
    if hx < 0 { -z } else { z }
}
const TINY: f64 = 1.0e-300;
const PI_O_4: f64 = 7.8539816339744827900E-01;
const PI_O_2: f64 = 1.5707963267948965580E+00;
const PI: f64 = 3.1415926535897931160E+00;
const PI_LO: f64 = 1.2246467991473531772E-16;
pub fn atan2(y: f64, x: f64) -> f64 {
    let (hx, lx) = (hi(x), lo(x)); let ix = hx & 0x7fffffff;
    let (hy, ly) = (hi(y), lo(y)); let iy = hy & 0x7fffffff;
    if x.is_nan() || y.is_nan() { return x + y }
    if ((hx.wrapping_sub(0x3ff00000)) as u32 | lx) == 0 { return atan(y) }
    let m = ((hy >> 31) & 1) | ((hx >> 30) & 2);
    if (iy as u32 | ly) == 0 { return match m { 0 | 1 => y, 2 => PI + TINY, _ => -PI - TINY } }
    if (ix as u32 | lx) == 0 { return if hy < 0 { -PI_O_2 - TINY } else { PI_O_2 + TINY } }
    if ix == 0x7ff00000 {
        if iy == 0x7ff00000 { return match m { 0 => PI_O_4 + TINY, 1 => -PI_O_4 - TINY, 2 => 3.0 * PI_O_4 + TINY, _ => -3.0 * PI_O_4 - TINY } }
        return match m { 0 => 0.0, 1 => -0.0, 2 => PI + TINY, _ => -PI - TINY };
    }
    if iy == 0x7ff00000 { return if hy < 0 { -PI_O_2 - TINY } else { PI_O_2 + TINY } }
    let k = (iy - ix) >> 20;
    let z = if k > 60 { PI_O_2 + 0.5 * PI_LO } else if hx < 0 && k < -60 { 0.0 } else { atan((y / x).abs()) };
    match m { 0 => z, 1 => -z, 2 => PI - (z - PI_LO), _ => (z - PI_LO) - PI }
}

// ───── pow (fdlibm e_pow.c) — form3d의 max(0, dot) ** 6 이 쓰는 것. V8 Math.pow와 비트 비교: tools/perf/pow-diff.ts
#[inline] fn set_lo(x: f64, l: u32) -> f64 { f64::from_bits((x.to_bits() & 0xffff_ffff_0000_0000) | l as u64) }
#[inline] fn set_hi(x: f64, h: u32) -> f64 { f64::from_bits(((h as u64) << 32) | (x.to_bits() & 0xffff_ffff)) }
const BP: [f64; 2] = [1.0, 1.5];
const DP_H: [f64; 2] = [0.0, 5.84962487220764160156e-01];
const DP_L: [f64; 2] = [0.0, 1.35003920212974897128e-08];
const TWO53: f64 = 9007199254740992.0;
const HUGE: f64 = 1.0e300;
const L1: f64 = 5.99999999999994648725e-01;
const L2: f64 = 4.28571428578550184252e-01;
const L3: f64 = 3.33333329818377432918e-01;
const L4: f64 = 2.72728123808534006489e-01;
const L5: f64 = 2.30660745775561754067e-01;
const L6: f64 = 2.06975017800338417784e-01;
const P1: f64 = 1.66666666666666019037e-01;
const P2: f64 = -2.77777777770155933842e-03;
const P3: f64 = 6.61375632143793436117e-05;
const P4: f64 = -1.65339022054652515390e-06;
const P5: f64 = 4.13813679705723846039e-08;
const LG2: f64 = 6.93147180559945286227e-01;
const LG2_H: f64 = 6.93147182464599609375e-01;
const LG2_L: f64 = -1.90465429995776804525e-09;
const OVT: f64 = 8.0085662595372944372e-17;
const CP: f64 = 9.61796693925975554329e-01;
const CP_H: f64 = 9.61796700954437255859e-01;
const CP_L: f64 = -7.02846165095275826516e-09;
const IVLN2: f64 = 1.44269504088896338700e+00;
const IVLN2_H: f64 = 1.44269502162933349609e+00;
const IVLN2_L: f64 = 1.92596299112661746887e-08;

pub fn pow(x: f64, y: f64) -> f64 {
    let (hx, lx) = (hi(x), lo(x)); let (hy, ly) = (hi(y), lo(y));
    let mut ix = hx & 0x7fffffff; let iy = hy & 0x7fffffff;
    if (iy as u32 | ly) == 0 { return 1.0 }
    if ix > 0x7ff00000 || (ix == 0x7ff00000 && lx != 0) || iy > 0x7ff00000 || (iy == 0x7ff00000 && ly != 0) { return x + y }
    let mut yisint = 0i32;
    if hx < 0 {
        if iy >= 0x43400000 { yisint = 2 } else if iy >= 0x3ff00000 {
            let k = (iy >> 20) - 0x3ff;
            if k > 20 { let j = ly >> (52 - k); if (j << (52 - k)) == ly { yisint = 2 - (j & 1) as i32 } }
            else if ly == 0 { let j = iy >> (20 - k); if (j << (20 - k)) == iy { yisint = 2 - (j & 1) } }
        }
    }
    if ly == 0 {
        if iy == 0x7ff00000 {
            if ((ix - 0x3ff00000) as u32 | lx) == 0 { return y - y }
            else if ix >= 0x3ff00000 { return if hy >= 0 { y } else { 0.0 } }
            else { return if hy < 0 { -y } else { 0.0 } }
        }
        if iy == 0x3ff00000 { return if hy < 0 { 1.0 / x } else { x } }
        if hy == 0x40000000 { return x * x }
        if hy == 0x3fe00000 && hx >= 0 { return x.sqrt() }
    }
    let mut ax = x.abs();
    if lx == 0 && (ix == 0x7ff00000 || ix == 0 || ix == 0x3ff00000) {
        let mut z = ax;
        if hy < 0 { z = 1.0 / z }
        if hx < 0 {
            if ((ix - 0x3ff00000) | yisint) == 0 { z = (z - z) / (z - z) } else if yisint == 1 { z = -z }
        }
        return z;
    }
    let mut n: i32 = ((hx as u32) >> 31) as i32; n = if n == 1 { 0 } else { 1 }; // (hx>>31)+1 (산술 이동: 음수면 0, 아니면 1)
    if (n | yisint) == 0 { return (x - x) / (x - x) }
    let mut s = 1.0; if (n | (yisint - 1)) == 0 { s = -1.0 }
    let (t1, t2);
    if iy > 0x41e00000 {
        if iy > 0x43f00000 {
            if ix <= 0x3fefffff { return if hy < 0 { HUGE * HUGE } else { TINY * TINY } }
            if ix >= 0x3ff00000 { return if hy > 0 { HUGE * HUGE } else { TINY * TINY } }
        }
        if ix < 0x3fefffff { return if hy < 0 { s * HUGE * HUGE } else { s * TINY * TINY } }
        if ix > 0x3ff00000 { return if hy > 0 { s * HUGE * HUGE } else { s * TINY * TINY } }
        let t = ax - 1.0;
        let w = (t * t) * (0.5 - t * (0.3333333333333333333333 - t * 0.25));
        let u = IVLN2_H * t; let v = t * IVLN2_L - w * IVLN2;
        let tt1 = set_lo(u + v, 0); t1 = tt1; t2 = v - (tt1 - u);
    } else {
        let mut nn = 0i32;
        if ix < 0x00100000 { ax *= TWO53; nn -= 53; ix = hi(ax) }
        nn += (ix >> 20) - 0x3ff;
        let j = ix & 0x000fffff;
        ix = j | 0x3ff00000;
        let k: usize;
        if j <= 0x3988E { k = 0 } else if j < 0xBB67A { k = 1 } else { k = 0; nn += 1; ix -= 0x00100000 }
        ax = set_hi(ax, ix as u32);
        let u = ax - BP[k]; let v = 1.0 / (ax + BP[k]);
        let ss = u * v; let s_h = set_lo(ss, 0);
        let t_h = from_words((((ix >> 1) | 0x20000000) + 0x00080000 + ((k as i32) << 18)) as u32, 0);
        let t_l = ax - (t_h - BP[k]);
        let s_l = v * ((u - s_h * t_h) - s_h * t_l);
        let mut s2 = ss * ss;
        let mut r = s2 * s2 * (L1 + s2 * (L2 + s2 * (L3 + s2 * (L4 + s2 * (L5 + s2 * L6)))));
        r += s_l * (s_h + ss);
        s2 = s_h * s_h;
        let t_h = set_lo(3.0 + s2 + r, 0);
        let t_l = r - ((t_h - 3.0) - s2);
        let u = s_h * t_h; let v = s_l * t_h + t_l * ss;
        let p_h = set_lo(u + v, 0); let p_l = v - (p_h - u);
        let z_h = CP_H * p_h; let z_l = CP_L * p_h + p_l * CP + DP_L[k];
        let t = nn as f64;
        let tt1 = set_lo(((z_h + z_l) + DP_H[k]) + t, 0);
        t1 = tt1; t2 = z_l - (((tt1 - t) - DP_H[k]) - z_h);
    }
    let y1 = set_lo(y, 0);
    let p_l = (y - y1) * t1 + y * t2;
    let mut p_h = y1 * t1;
    let z = p_l + p_h;
    let j = hi(z); let i = lo(z);
    if j >= 0x40900000 {
        if ((j - 0x40900000) as u32 | i) != 0 { return s * HUGE * HUGE }
        if p_l + OVT > z - p_h { return s * HUGE * HUGE }
    } else if (j & 0x7fffffff) >= 0x4090cc00 {
        if ((j as u32).wrapping_sub(0xc090cc00) | i) != 0 { return s * TINY * TINY }
        if p_l <= z - p_h { return s * TINY * TINY }
    }
    let i = j & 0x7fffffff;
    let mut k = (i >> 20) - 0x3ff;
    let mut n: i32 = 0;
    if i > 0x3fe00000 {
        n = j + (0x00100000 >> (k + 1));
        k = ((n & 0x7fffffff) >> 20) - 0x3ff;
        let t = from_words((n & !(0x000fffff >> k)) as u32, 0);
        n = ((n & 0x000fffff) | 0x00100000) >> (20 - k);
        if j < 0 { n = -n }
        p_h -= t;
    }
    let t = set_lo(p_l + p_h, 0);
    let u = t * LG2_H; let v = (p_l - (t - p_h)) * LG2 + t * LG2_L;
    let mut z = u + v; let w = v - (z - u);
    let t = z * z;
    let t1 = z - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
    let r = (z * t1) / (t1 - 2.0) - (w + z * w);
    z = 1.0 - (r - z);
    let mut jj = hi(z);
    jj = jj.wrapping_add(n << 20);
    if (jj >> 20) <= 0 { z = scalbn(z, n) } else { z = set_hi(z, jj as u32) }
    s * z
}
/// z · 2^n (fdlibm scalbn과 같은 한 번 반올림 — 정상 범위로 먼저 옮긴 뒤 마지막 곱 한 번)
fn scalbn(z: f64, n: i32) -> f64 {
    let mut z = z; let mut n = n;
    while n > 1023 { z *= f64::from_bits(0x7fe0_0000_0000_0000); n -= 1023 }
    while n < -1022 { if n >= -1022 - 53 { break } z *= f64::from_bits(0x0010_0000_0000_0000); n += 1022 }
    if n >= -1022 { z * f64::from_bits(((n + 1023) as u64) << 52) } else { z * f64::from_bits(0x0010_0000_0000_0000) * f64::from_bits(((n + 1022 + 1023) as u64) << 52) }
}
