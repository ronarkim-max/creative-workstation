// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack-d.test.ts)이 지킴
/**
 * 랙 모듈 구현 — trame(스펙트럼 베틀). 바깥을 가져오지 않음. 근거: 매뉴얼 trame 절 · defs src(추정 표시).
 * 공통 STFT: 한 창 N점(크기 7단: 128·256·512·1024·2048·4096·8192 — 이름은 매뉴얼, 점 수는 wash 8192 말고 추정) · hop = N/overlap(2·4·8) ·
 * Hann 창을 분석·합성 두 번(겹친 합 0.375·overlap으로 나눔 → thru면 입력이 정확히 N프레임 늦게 그대로). 지연 = N프레임(io.latency로도 남김).
 * 고리 r1..r3(0..1) + 고리 cv(10V = 전체)의 뜻(효과마다, 추정):
 *   shift: r1 → −2000..+2000Hz 칸 이동 · rotate: r1 → 칸을 0..N/2 돌림 · mirror: r1 → 거울 주파수 40Hz..8kHz(그 위·아래를 뒤집음) ·
 *   bandpass: r1 → 중심 40Hz..8kHz(지수) · r2 → 폭 1/4옥..6옥 · corrupt: r1 → 칸의 위상을 마구 섞는 비율 · r2 → 세기 흔들림 ·
 *   lofi: r1 → 세기 계단 수(많음 → 적음) · r2 → 칸 묶음(1..16칸을 하나로) · smear: r1 → 세기의 시간 번짐(앞 프레임과 섞는 양) ·
 *   freeze: r1 > 0.5 또는 freeze 게이트 → 세기를 붙들고(붙든 동안 칸마다 더 큰 세기만 받아들임 · 게이트 상승마다 새로) 칸마다 제 주파수로 위상을 돌림.
 * 구현 안 한 7(twist·spread·compress·stretch·scatter·cascade·reverb)은 thru로 지나감.
 */
/* eslint-disable */
// oxlint-disable
export function trameImpl(K: any) {
  return (io: any) => {
    const X = io.ix, NM = 8192, SIZES = [128, 256, 512, 1024, 2048, 4096, 8192], OVL = [2, 4, 8]
    const cosT = new Float64Array(NM), sinT = new Float64Array(NM)
    for (let j = 0; j < NM; j++) { cosT[j] = Math.cos((2 * Math.PI * j) / NM); sinT[j] = Math.sin((2 * Math.PI * j) / NM) }
    const win = new Float64Array(NM)
    const S = [0, 1].map(() => ({ ring: new Float64Array(NM), acc: new Float64Array(NM * 2), re: new Float64Array(NM), im: new Float64Array(NM), mag: new Float64Array(NM / 2 + 1), prev: new Float64Array(NM / 2 + 1), fm: new Float64Array(NM / 2 + 1), fp: new Float64Array(NM / 2 + 1) }))
    const tre = new Float64Array(NM), tim = new Float64Array(NM)
    let N = 0, H = 0, ov = 0, pos = 0, cnt = 0, rd = 0, frozen = false, fzPrev = false, rnd = K.seeded(io.seed)
    const setup = (n: number, o: number) => {
      N = n; ov = o; H = n / o; pos = 0; cnt = 0; rd = 0; frozen = false
      for (let j = 0; j < N; j++) win[j] = 0.5 - 0.5 * Math.cos((2 * Math.PI * j) / N)
      for (const s of S) { s.ring.fill(0); s.acc.fill(0); s.prev.fill(0) }
      io.latency = N
    }
    const fft = (re: any, im: any, inv: boolean) => {
      for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t } }
      for (let len = 2; len <= N; len <<= 1) {
        const step = NM / len, half = len >> 1
        for (let i = 0; i < N; i += len) for (let k = 0; k < half; k++) {
          const c = cosT[k * step], sn = inv ? sinT[k * step] : -sinT[k * step]
          const a = i + k, b = a + half, xr = re[b] * c - im[b] * sn, xi = re[b] * sn + im[b] * c
          re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi
        }
      }
    }
    const frame = (s: any, p: any, r1: number, r2: number, mode: number) => {
      const re = s.re, im = s.im, half = N / 2, binHz = K.SR / N
      for (let j = 0; j < N; j++) { re[j] = s.ring[(pos - N + j + NM * 4) % NM] * win[j]; im[j] = 0 }
      fft(re, im, false)
      if (mode !== 0) {
        for (let k = 0; k <= half; k++) { tre[k] = re[k]; tim[k] = im[k] }
        if (mode === 1 || mode === 2 || mode === 4) {
          for (let k = 0; k <= half; k++) { re[k] = 0; im[k] = 0 }
          for (let k = 1; k < half; k++) {
            let d
            if (mode === 1) d = k + Math.round(((r1 * 2 - 1) * 2000) / binHz)
            else if (mode === 2) d = (k + Math.round(r1 * half)) % half
            else { const fb = (40 * Math.pow(200, r1)) / binHz; d = Math.round(2 * fb - k) }
            if (d > 0 && d < half) { re[d] += tre[k]; im[d] += tim[k] }
          }
        } else if (mode === 5) {
          const c = 40 * Math.pow(200, r1), w = 0.25 * Math.pow(24, r2), lo = c * Math.pow(2, -w / 2), hi = c * Math.pow(2, w / 2)
          for (let k = 0; k <= half; k++) { const f = k * binHz; if (f < lo || f > hi) { re[k] = 0; im[k] = 0 } }
        } else if (mode === 8) {
          for (let k = 1; k < half; k++) {
            if (rnd() < r1) { const m = Math.hypot(re[k], im[k]) * (1 + (rnd() * 2 - 1) * r2), a = rnd() * 2 * Math.PI; re[k] = m * Math.cos(a); im[k] = m * Math.sin(a) }
          }
        } else if (mode === 9) {
          const steps = Math.max(2, Math.round(64 * Math.pow(1 / 32, r1))), grp = 1 + Math.round(r2 * 15)
          let mx = 1e-12; for (let k = 0; k <= half; k++) { s.mag[k] = Math.hypot(re[k], im[k]); if (s.mag[k] > mx) mx = s.mag[k] }
          for (let k = 0; k <= half; k++) {
            const g0 = k - (k % grp), m = Math.round((s.mag[g0] / mx) * steps) / steps * mx, a = Math.atan2(im[k], re[k])
            re[k] = m * Math.cos(a); im[k] = m * Math.sin(a)
          }
        } else if (mode === 13) {
          const a = r1 * 0.97
          for (let k = 0; k <= half; k++) { const m = Math.hypot(re[k], im[k]); s.prev[k] = s.prev[k] * a + m * (1 - a); const ph = Math.atan2(im[k], re[k]); re[k] = s.prev[k] * Math.cos(ph); im[k] = s.prev[k] * Math.sin(ph) }
        } else if (mode === 15) {
          // 붙든 동안 칸마다 더 큰 세기만 받아들임(가장 큰 순간을 붙듦 — 추정) · 새로 붙들 때(게이트 상승·처음)는 지금 프레임에서 다시
          for (let k = 0; k <= half; k++) { const m = Math.hypot(re[k], im[k]); if (!frozen) { s.fm[k] = m; s.fp[k] = Math.atan2(im[k], re[k]) } else if (m > s.fm[k]) s.fm[k] = m }
          for (let k = 0; k <= half; k++) { s.fp[k] += (2 * Math.PI * k * H) / N; re[k] = s.fm[k] * Math.cos(s.fp[k]); im[k] = s.fm[k] * Math.sin(s.fp[k]) }
        }
        for (let k = 1; k < half; k++) { re[N - k] = re[k]; im[N - k] = -im[k] } // 실수 신호 대칭
        im[0] = 0; im[half] = 0
      }
      fft(re, im, true)
      const g = 1 / (N * 0.375 * ov)
      for (let j = 0; j < N; j++) { const w = (rd + j) % (NM * 2); s.acc[w] += re[j] * win[j] * g }
    }
    const cv = (io2: any, k: number) => (io2.con[k] ? io2.ins[k].L[0][0] / 10 : 0) // 블록마다 클로저를 만들지 않음
    return (io2: any, n: number) => {
      const p = io2.p, x = io2.ins[0], out = io2.outs[0]
      const want = SIZES[Math.round(p[X.size])] || 1024, wo = OVL[Math.round(p[X.ovl])] || 4
      if (want !== N || wo !== ov) setup(want, wo)
      const mode = Math.round(p[X.mode]), mix = p[X.mix]
      const r1 = Math.min(1, Math.max(0, p[X.r1] + cv(io2, 1))), r2 = Math.min(1, Math.max(0, p[X.r2] + cv(io2, 2)))
      const fz = io2.con[4] && io2.ins[4].L[0][0] > 1
      out.n = 1; out.st = true
      for (let i = 0; i < n; i++) {
        for (let sd = 0; sd < 2; sd++) {
          const s = S[sd]
          let v = 0; for (let c = 0; c < x.n; c++) v += sd ? x.R[c][i] : x.L[c][i]
          s.ring[pos % NM] = v
          const y = s.acc[rd]; s.acc[rd] = 0
          const dry = s.ring[(pos - N + NM * 4) % NM]
          const o = sd ? out.R[0] : out.L[0]
          o[i] = dry * (1 - mix) + y * mix
        }
        rd = (rd + 1) % (NM * 2); pos++; cnt++
        if (cnt >= H) {
          cnt = 0
          const doFreeze = mode === 15 && (r1 > 0.5 || fz)
          if (fz && !fzPrev) frozen = false // 게이트 상승 = 새로 붙듦
          fzPrev = fz
          for (let sd = 0; sd < 2; sd++) frame(S[sd], p, r1, r2, mode === 15 && !doFreeze ? 0 : mode)
          frozen = doFreeze
        }
      }
    }
  }
}
