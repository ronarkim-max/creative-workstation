// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack-d.test.ts)이 지킴
/**
 * 랙 모듈 구현 — crible(필터뱅크 보코더 · 조성 체). 바깥을 가져오지 않음. 근거: 매뉴얼 crible 절 · defs src.
 * 대역 k: 분석 필터(입력) → 엔벨로프(attack/release 공통) → 세기 e_k. 캐리어 필터(같은 주파수 × 2^formant) 출력 × g_k.
 * g_k = (e_k · sens / c_k)^depth (c_k = 캐리어 같은 대역 세기) — depth 0이면 1(평평한 필터뱅크: 분석 세기와 무관), 1 보코더(캐리어 대역을 분석 대역 세기로), 2 제곱.
 * gate: 대역 세기가 문턱(dB, 10V = 0dB) 아래로 12dB까지 선형으로 닫힘. 대역 필터 = 2차 SVF 대역통과(Q = 중심/대역폭, width 반음 · ring이 4배까지 좁힘).
 * 대역 배치는 값이 바뀔 때만 다시 셈(구간 머리). 추정: 캐리어 세기로 나눠 맞추는 식 · 비 상한 16 · depth 0의 출력 이득 1/√(대역 수) · tone 캐리어 = 뿌리 음 C2 근처 톱니(가운데 C 두 옥 아래).
 */
/* eslint-disable */
// oxlint-disable
export function cribleImpl(K: any) {
  return (io: any) => {
    const X = io.ix, MB = 64
    const SC = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], [0, 2, 3, 5, 7, 8, 10], [0, 2, 4, 5, 7, 9, 11], [0, 2, 4, 7, 9], [0, 2, 3, 5, 7, 8, 11], [0, 7]]
    const fq = new Float64Array(MB), ga = new Float64Array(MB), gc = new Float64Array(MB), kk = new Float64Array(MB)
    const za = new Float64Array(MB * 4), zc = new Float64Array(MB * 4), en = new Float64Array(MB * 2), ce = new Float64Array(MB * 2)
    let nb = 0, tph = 0
    const last = new Float64Array(12).fill(NaN)
    let noise = io.seed | 1
    const layout = (p: any, keyV: number, wcv: number, fcv: number) => {
      const cur0 = p[X.bands], cur1 = p[X.place], cur2 = p[X.lo], cur3 = p[X.hi], cur4 = p[X.width], cur5 = p[X.ring], cur6 = p[X.formant], cur7 = p[X.root], cur8 = p[X.scale]
      if (last[0] === cur0 && last[1] === cur1 && last[2] === cur2 && last[3] === cur3 && last[4] === cur4 && last[5] === cur5 && last[6] === cur6 && last[7] === cur7 && last[8] === cur8 && last[9] === keyV && last[10] === wcv && last[11] === fcv) return
      last[0] = cur0; last[1] = cur1; last[2] = cur2; last[3] = cur3; last[4] = cur4; last[5] = cur5; last[6] = cur6; last[7] = cur7; last[8] = cur8; last[9] = keyV; last[10] = wcv; last[11] = fcv
      const want = Math.round(p[X.bands]), lo = p[X.lo], hi = Math.max(lo * 1.01, p[X.hi])
      const fs = fsBuf; let fn = 0 // 미리 만든 칸(MB개 — 쓰는 것은 앞 nb = min(MB, 개수)개뿐이라 MB에서 멈춰도 같음)
      if (p[X.place] < 0.5) { for (let k = 0; k < want && fn < MB; k++) fs[fn++] = want === 1 ? Math.sqrt(lo * hi) : lo * Math.pow(hi / lo, k / (want - 1)) }
      else {
        const sc = SC[Math.round(p[X.scale])] || SC[0], root = Math.round(p[X.root]) + keyV * 12
        for (let m = 0; m < 140 && fn < want && fn < MB; m++) { const f = 440 * Math.pow(2, (m - 69) / 12); const pc = (((m - root) % 12) + 12) % 12; if (f >= lo && f <= hi && sc.indexOf(Math.round(pc) % 12) >= 0) fs[fn++] = f }
      }
      nb = Math.min(MB, fn)
      const w = Math.min(4, Math.max(0.25, p[X.width] + wcv)) / (1 + 3 * p[X.ring]), fo = Math.pow(2, Math.max(-2, Math.min(2, p[X.formant] + fcv)))
      const bwr = Math.pow(2, w / 24) - Math.pow(2, -w / 24), Q = 1 / bwr
      for (let k = 0; k < nb; k++) {
        fq[k] = fs[k]; kk[k] = 1 / Q
        ga[k] = Math.tan(Math.PI * Math.min(fs[k], K.SR * 0.45) / K.SR)
        gc[k] = Math.tan(Math.PI * Math.min(fs[k] * fo, K.SR * 0.45) / K.SR)
      }
    }
    const fsBuf = new Float64Array(MB)
    const bp = (z: any, zi: number, g: number, k: number, x: number) => {
      const a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2
      let s1 = z[zi], s2 = z[zi + 1]
      const v3 = x - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3
      z[zi] = 2 * v1 - s1; z[zi + 1] = 2 * v2 - s2
      return v1 * k // 단위 이득 대역통과
    }
    return (io2: any, n: number) => {
      const p = io2.p, x = io2.ins[0], car = io2.ins[1], out = io2.outs[0]
      const keyV = io2.con[2] ? io2.ins[2].L[0][0] : 0, wcv = io2.con[3] ? io2.ins[3].L[0][0] / 10 * 3.75 : 0, fcv = io2.con[5] ? io2.ins[5].L[0][0] / 10 * 2 : 0
      layout(p, keyV, wcv, fcv)
      out.n = 1; out.st = true
      const cm = Math.round(p[X.car]), depth = p[X.depth], sens = Math.pow(10, p[X.sens] / 20), gate = p[X.gate], unv = p[X.unv]
      const mix = Math.min(1, Math.max(0, p[X.mix] + (io2.con[4] ? io2.ins[4].L[0][0] / 10 : 0)))
      const kA = 1 - Math.exp(-1 / Math.max(1, p[X.atk] / 1000 * K.SR)), kR = 1 - Math.exp(-1 / Math.max(1, p[X.rel] / 1000 * K.SR))
      const toneF = 440 * Math.pow(2, (Math.round(p[X.root]) + keyV * 12 + 36 - 69) / 12)
      const norm = 1 / Math.sqrt(Math.max(1, nb))
      for (let i = 0; i < n; i++) {
        let xl = 0, xr = 0; for (let c = 0; c < x.n; c++) { xl += x.L[c][i]; xr += x.R[c][i] }
        let cl = xl, cr = xr
        if (cm === 1) { cl = 0; cr = 0; for (let c = 0; c < car.n; c++) { cl += car.L[c][i]; cr += car.R[c][i] } }
        else if (cm === 2) { tph += toneF / K.SR; tph -= Math.floor(tph); cl = cr = (2 * tph - 1 - K.blep(tph, toneF / K.SR)) * 5 }
        if (unv > 0) { noise ^= noise << 13; noise ^= noise >>> 17; noise ^= noise << 5; const w = ((noise >>> 0) / 4294967296 * 2 - 1) * 5 * unv; cl += w; cr += w }
        let yl = 0, yr = 0
        for (let k = 0; k < nb; k++) {
          for (let s = 0; s < 2; s++) {
            const a = bp(za, (k * 2 + s) * 2, ga[k], kk[k], s ? xr : xl)
            const ei = k * 2 + s, lv = Math.abs(a) * sens
            en[ei] += (lv - en[ei]) * (lv > en[ei] ? kA : kR)
            const cbr = bp(zc, (k * 2 + s) * 2, gc[k], kk[k], s ? cr : cl), cl2 = Math.abs(cbr)
            ce[ei] += (cl2 - ce[ei]) * (cl2 > ce[ei] ? kA : kR)
            // 세기 비(분석 대역 / 캐리어 대역)^depth: 0 = 1(평평) · 1 = 캐리어 대역을 분석 대역 세기로 맞춤 · 2 = 제곱(과장)
            let g = depth === 0 ? 1 : Math.pow(Math.min(16, en[ei] / Math.max(ce[ei], 1e-3)), depth)
            if (gate > -59.5) { const db = 20 * Math.log10(Math.max(1e-9, en[ei] / 10)); g *= Math.min(1, Math.max(0, (db - (gate - 12)) / 12)) }
            const cb = cbr * g
            if (s) yr += cb; else yl += cb
          }
        }
        if (depth === 0) { yl *= norm; yr *= norm }
        out.L[0][i] = xl * (1 - mix) + yl * mix; out.R[0][i] = xr * (1 - mix) + yr * mix
      }
    }
  }
}
