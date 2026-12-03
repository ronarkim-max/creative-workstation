// @ts-nocheck
/**
 * 마스터 출력 단계(MUSIC-PRO 5 — 마스터 정직화). **바깥을 가져오지 않는 함수 하나** — 처리기(cw-music)는 이 글을 그대로 싣고,
 * WAV 내보내기·시험은 그대로 부른다(music-dsp와 같은 규칙). musicDsp(sr, epoch, makeRack, makeMaster, makeDrive)가 받아 쓴다.
 *
 * 순서: (마스터 음량 뒤) ① 클립 질감(선택) → ② 룩어헤드 트루피크 리미터(선택) → 출력 → ③ 계량(늘 — 소리를 바꾸지 않음).
 *  ① 클립: |x| ≤ at 그대로, 넘으면 at + w·tanh((|x|−at)/w), w = 1−at(1.0으로 부드럽게 접힘). at = 0.8이 예전 엔진의 "부드러운 한계"와 비트까지 같다.
 *     이것은 **리미터가 아니라 클리퍼**다(파형을 바꿈) — 그래서 이름 붙은 선택 단계로 둔다.
 *  ② 리미터(피드포워드, 룩어헤드): 검출 = 표본값과 4배 다상 보간한 사이 값의 최대(트루피크 추정) → 필요 이득 t = min(1, 천장/피크)
 *     → 창 W(= 룩어헤드 표본 수) 최소 유지 → 놓기(한 극, release초) → 길이 B = W − T + 1 상자 평균 → 오디오를 L = W − 1 표본 늦춰 곱함.
 *     상자 평균이 유지 창 안에 들어가므로, 피크에 닿는 보간 탭(T개) 표본이 모두 그 피크의 필요 이득 이하로 곱해진다(설계 근거는 아래 주석).
 *     지연 L은 실시간·WAV가 같은 함수라 같다. 리미터를 끄면 지연 0·연산 없음(비트 그대로).
 *     〔추론〕 이 설계(최소 유지 + 상자 평균)는 1차 자료로 확인한 리미터 설계가 아니다 — 조사 보고서 5번은 "리미터 설계 1차 자료 미확인". 시험으로 성질(천장·지연)만 확인.
 *  ③ 계량: ITU-R BS.1770 방식 K-가중(2단 바이쿼드) 평균 제곱 → 100 ms 조각 30개 고리 → 순간(400 ms)·단기(3 s) LUFS, 출력 트루피크(4배 보간).
 *     통합 LUFS(게이트)는 loop/loudness.ts(내보내기 뒤 전체 신호)에서 — 같은 계수·같은 보간 필터를 이 함수에서 꺼내 씀(한 곳).
 *
 * 계수 출처(정직): BS.1770-5 PDF 본문은 이번 조사에서 열지 못했다(보고서 5번·149줄). K-가중 계수는 널리 쓰이는 48 kHz 값과
 * 그 값을 다른 표본율로 다시 만드는 해석식(libebur128 등 공개 구현에 쓰이는 f0·Q·이득)을 **기억으로** 옮긴 것이고,
 * 두 경로가 48 kHz에서 1e-6 안으로 맞는지를 시험이 확인한다(서로 독립인 두 기억이 일치 — 원문 대조는 아님 → 계량값은 "근사" 표시).
 * 트루피크 보간 필터는 직접 설계: 4배 · 위상당 12탭(전체 48) 카이저 창 sinc(β = 7, 차단 = 원래 나이퀴스트의 0.9배), 위상마다 직류 이득 1로 정규화.
 * BS.1770 부록의 예시 필터(48탭 4위상)와 같은 꼴이지만 계수는 같지 않다.
 */
// oxlint-disable-next-line max-lines-per-function
export function masterDsp(sampleRate) {
  const SR = sampleRate
  // ---------------------------------------------------------------- K-가중 계수
  function kWeight(sr) {
    // 1단: 고역 셸프(약 +4 dB, 약 1.7 kHz) · 2단: 고역통과(약 38 Hz). f0·Q·G는 공개 구현에 쓰이는 값(기억 — 위 출처 주석).
    const f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196
    let K = Math.tan((Math.PI * f0) / sr)
    const Vh = Math.pow(10, G / 20), Vb = Math.pow(Vh, 0.4996667741545416)
    let a0 = 1 + K / Q + K * K
    const s = [(Vh + (Vb * K) / Q + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q + K * K) / a0, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0]
    const f1 = 38.13547087602444, Q1 = 0.5003270373238773
    K = Math.tan((Math.PI * f1) / sr); a0 = 1 + K / Q1 + K * K
    const h = [1, -2, 1, (2 * (K * K - 1)) / a0, (1 - K / Q1 + K * K) / a0]
    return { shelf: s, hp: h } // [b0, b1, b2, a1, a2]
  }
  // ---------------------------------------------------------------- 트루피크 4배 보간 필터(위상 1·2·3 — 위상 0은 표본 자신)
  const OS = 4, T = 12
  function besselI0(x) { let s = 1, t = 1; for (let k = 1; k < 40; k++) { t *= (x / (2 * k)) * (x / (2 * k)); s += t } return s }
  function tpFir() {
    const beta = 7, cut = 0.9, ph = []
    for (let p = 1; p < OS; p++) {
      const c = new Float64Array(T)
      let sum = 0
      for (let j = 0; j < T; j++) {
        // 탭 j는 입력 x[c − T/2 + 1 + j] — 보간 위치 c + p/4 로부터의 거리 d
        const d = j - (T / 2 - 1) - p / OS
        const x = Math.PI * d * cut
        const sinc = d === 0 ? 1 : Math.sin(x) / x
        const pos = (d + T / 2) / T // 0..1 창 위치(가운데 0.5)
        const r = 2 * pos - 1
        const w = Math.abs(r) >= 1 ? 0 : besselI0(beta * Math.sqrt(1 - r * r)) / besselI0(beta)
        c[j] = sinc * w; sum += c[j]
      }
      for (let j = 0; j < T; j++) c[j] /= sum
      ph.push(c)
    }
    return { os: OS, taps: T, phases: ph, latency: T / 2 } // latency: 새 표본에서 보간 구간까지 거리(표본) — 보고용
  }
  const K = kWeight(SR), FIR = tpFir()
  const P1 = FIR.phases[0], P2 = FIR.phases[1], P3 = FIR.phases[2]

  // ---------------------------------------------------------------- 설정
  let clipOn = false, clipAt = 0.8, clipW = 0.2
  let limOn = false, ceil = Math.pow(10, -1 / 20), relC = Math.exp(-1 / (0.1 * SR))
  const W = Math.max(T + 4, Math.round(0.0015 * SR)), B = W - T + 1, LAT = W - 1
  const stats = { clipped: 0, limited: 0 }

  // 검출용 입력 고리(T) · 오디오 지연선(LAT) · 최소 유지 덱(W) · 놓기 · 상자 평균(B)
  // 고리는 2배 길이(같은 값을 w와 w+T에 씀) — 읽을 때 나머지 연산 없이 이어진 T칸
  const hL = new Float64Array(2 * T), hR = new Float64Array(2 * T); let hw = 0
  const dL = new Float32Array(LAT), dR = new Float32Array(LAT); let dw = 0
  const dqV = new Float64Array(W + 1), dqI = new Float64Array(W + 1); let dqH = 0, dqN = 0
  // 표본마다 바뀌는 실수 상태는 닫힘 변수(let)가 아니라 Float64Array 칸에(검토 P3-2: 닫힘 안 실수 let은 대입마다 V8 수 상자를 새로 만들어
  // 평상시 블록마다 ~10 KB 할당 — 코드 배치에 따라 최적화가 달라져 시험이 흔들렸음). 값은 float64 그대로라 비트까지 같음.
  // 0 rel(놓기) · 1 bsum(상자 합) · 2 grMin · 3 acc(계량 합) · 4 tpMax · 5 tpAll · 6 ti(표본 번호 — 6시간 넘어도 수 상자 없게)
  const S = new Float64Array(7); S[0] = 1; S[1] = B; S[2] = 1
  const box = new Float64Array(B); let bw = 0
  for (let i = 0; i < B; i++) box[i] = 1

  // ---------------------------------------------------------------- 계량(출력 뒤)
  const kz = new Float64Array(8) // 채널별 셸프 z1 z2 · 고역 z1 z2
  const BLK = Math.round(SR / 10)
  const ring = new Float64Array(30); let rn = 0, rw = 0, accN = 0
  const mL = new Float64Array(2 * T), mR = new Float64Array(2 * T); let mw = 0

  function set(cfg) {
    clipOn = !!(cfg && cfg.clipOn); clipAt = cfg && cfg.clipAt > 0 ? cfg.clipAt : 0.8; clipW = cfg && cfg.clipW > 0 ? cfg.clipW : 0.2
    const was = limOn
    limOn = !!(cfg && cfg.limOn)
    ceil = Math.pow(10, (cfg && Number.isFinite(cfg.ceiling) ? cfg.ceiling : -1) / 20)
    relC = Math.exp(-1 / (Math.max(0.005, cfg && cfg.release > 0 ? cfg.release : 0.1) * SR))
    if (limOn && !was) reset()
  }
  function reset() {
    hL.fill(0); hR.fill(0); hw = 0; dL.fill(0); dR.fill(0); dw = 0; dqH = 0; dqN = 0; S[0] = 1; box.fill(1); bw = 0; S[1] = B
  }
  /**
   * 표본마다(float64 그대로 — 예전 한계와 비트까지 같게): 클립 → 리미터 → 계량. inL·inR[i] → outL·outR[i](Float32Array면 그 칸에 맞춰 반올림).
   * 검토 P3-2: 소리 길에서 실수를 주고받는 작은 함수(옛 biq·interpMax·clip·meter·step)를 부르면, V8이 그 부름을 인라인하지 않을 때마다
   * 인자·돌림값이 수 상자(HeapNumber)로 할당됨(평상시 블록마다 ~10 KB · 인라인 여부가 코드 배치에 따라 바뀌어 할당 시험이 흔들림).
   * 그래서 한 고리 안에 풀어 쓰고, 표본마다 바뀌는 실수 상태는 S 칸에 둔다(닫힘 let 실수도 대입마다 수 상자).
   */
  function run(inL, inR, from, to, outL, outR) {
    const hp = K.hp, sh = K.shelf
    for (let i = from; i < to; i++) {
      let l = inL[i], r = inR[i]
      if (clipOn) {
        const al = Math.abs(l); if (al > clipAt) { stats.clipped++; l = Math.sign(l) * (clipAt + clipW * Math.tanh((al - clipAt) / clipW)) }
        const ar = Math.abs(r); if (ar > clipAt) { stats.clipped++; r = Math.sign(r) * (clipAt + clipW * Math.tanh((ar - clipAt) / clipW)) }
      }
      if (limOn) {
        hL[hw] = l; hL[hw + T] = l; hR[hw] = r; hR[hw + T] = r; hw = (hw + 1) % T
        // 피크: 보간 구간 양 끝 표본 + 사이 세 값(두 채널)
        const c0 = (hw + T / 2 - 1) % T, c1 = (hw + T / 2) % T
        let p = Math.max(Math.abs(hL[c0]), Math.abs(hL[c1]), Math.abs(hR[c0]), Math.abs(hR[c1]))
        let a1 = 0, b1 = 0, d1 = 0, a2 = 0, b2 = 0, d2 = 0
        for (let j = 0; j < T; j++) { const x = hL[hw + j], y = hR[hw + j]; a1 += P1[j] * x; b1 += P2[j] * x; d1 += P3[j] * x; a2 += P1[j] * y; b2 += P2[j] * y; d2 += P3[j] * y }
        a1 = Math.abs(a1); b1 = Math.abs(b1); d1 = Math.abs(d1); a2 = Math.abs(a2); b2 = Math.abs(b2); d2 = Math.abs(d2)
        const il = a1 > b1 ? (a1 > d1 ? a1 : d1) : b1 > d1 ? b1 : d1, ir = a2 > b2 ? (a2 > d2 ? a2 : d2) : b2 > d2 ? b2 : d2
        if (il > p) p = il; if (ir > p) p = ir
        const t = p > ceil ? ceil / p : 1
        // 최소 유지(창 W): 단조 덱
        while (dqN > 0 && dqV[(dqH + dqN - 1) % (W + 1)] >= t) dqN--
        dqV[(dqH + dqN) % (W + 1)] = t; dqI[(dqH + dqN) % (W + 1)] = S[6]; dqN++
        while (dqI[dqH] <= S[6] - W) { dqH = (dqH + 1) % (W + 1); dqN-- }
        const hmin = dqV[dqH]
        S[6]++
        // 놓기(오를 때만 느리게): rel ≤ hmin 이 늘 성립
        const rel = S[0]; S[0] = hmin < rel ? hmin : hmin + (rel - hmin) * relC
        // 상자 평균(B)
        S[1] += S[0] - box[bw]; box[bw] = S[0]; bw = (bw + 1) % B
        if (bw === 0) { let q = 0; for (let j = 0; j < B; j++) q += box[j]; S[1] = q } // 합의 떠돎 바로잡기
        const g = S[1] / B
        if (g < S[2]) S[2] = g
        if (g < 0.99999) stats.limited++
        // 오디오 지연(L = W − 1)
        const ol = dL[dw], or = dR[dw]
        dL[dw] = l; dR[dw] = r; dw = (dw + 1) % LAT
        l = ol * g; r = or * g
      }
      outL[i] = l; outR[i] = r
      // 계량(출력 뒤 · float32로 맞춘 값): K-가중 두 단(셸프 → 고역) 채널마다 — biq(c, x, z, o)를 풀어 씀
      const fl = Math.fround(l), fr = Math.fround(r)
      let y = sh[0] * fl + kz[0]; kz[0] = sh[1] * fl - sh[3] * y + kz[1]; kz[1] = sh[2] * fl - sh[4] * y
      const kl = hp[0] * y + kz[2]; kz[2] = hp[1] * y - hp[3] * kl + kz[3]; kz[3] = hp[2] * y - hp[4] * kl
      y = sh[0] * fr + kz[4]; kz[4] = sh[1] * fr - sh[3] * y + kz[5]; kz[5] = sh[2] * fr - sh[4] * y
      const kr = hp[0] * y + kz[6]; kz[6] = hp[1] * y - hp[3] * kr + kz[7]; kz[7] = hp[2] * y - hp[4] * kr
      S[3] += kl * kl + kr * kr; accN++
      if (accN >= BLK) { ring[rw] = S[3] / accN; rw = (rw + 1) % 30; if (rn < 30) rn++; S[3] = 0; accN = 0 }
      mL[mw] = fl; mL[mw + T] = fl; mR[mw] = fr; mR[mw + T] = fr; mw = (mw + 1) % T
      let p = Math.abs(fl) > Math.abs(fr) ? Math.abs(fl) : Math.abs(fr)
      let a1 = 0, b1 = 0, d1 = 0, a2 = 0, b2 = 0, d2 = 0
      for (let j = 0; j < T; j++) { const x = mL[mw + j], z = mR[mw + j]; a1 += P1[j] * x; b1 += P2[j] * x; d1 += P3[j] * x; a2 += P1[j] * z; b2 += P2[j] * z; d2 += P3[j] * z }
      a1 = Math.abs(a1); b1 = Math.abs(b1); d1 = Math.abs(d1); a2 = Math.abs(a2); b2 = Math.abs(b2); d2 = Math.abs(d2)
      const il = a1 > b1 ? (a1 > d1 ? a1 : d1) : b1 > d1 ? b1 : d1, ir = a2 > b2 ? (a2 > d2 ? a2 : d2) : b2 > d2 ? b2 : d2
      if (il > p) p = il; if (ir > p) p = ir
      if (p > S[4]) S[4] = p
      if (p > S[5]) S[5] = p
    }
  }
  /** 표본 하나(시험·도구용 — 소리 길은 run 블록): 결과는 io.l·io.r */
  const io = { l: 0, r: 0 }, oneL = new Float64Array(1), oneR = new Float64Array(1)
  function step(l, r) { oneL[0] = l; oneR[0] = r; run(oneL, oneR, 0, 1, oneL, oneR); io.l = oneL[0]; io.r = oneR[0] }
  /** 블록(제자리, 시험·도구용) */
  function process(L, R, n) { for (let i = 0; i < n; i++) { step(L[i], R[i]); L[i] = io.l; R[i] = io.r } }
  const lufs = (ms) => (ms > 0 ? -0.691 + 10 * Math.log10(ms) : -Infinity)
  function mean(k) { if (rn < k) return -Infinity; let s = 0; for (let j = 1; j <= k; j++) s += ring[(rw - j + 30) % 30]; return lufs(s / k) }
  /** 보고용(보고 사이 최대 트루피크·최소 이득은 읽으면 다시 셈) */
  function read() {
    const r = { lufsM: mean(4), lufsS: mean(30), tpDb: S[4] > 0 ? 20 * Math.log10(S[4]) : -Infinity, grDb: 20 * Math.log10(S[2]), latency: limOn ? LAT : 0, clipped: stats.clipped, limited: stats.limited }
    S[4] = 0; S[2] = 1
    return r
  }
  return { set, step, run, io, process, read, reset, get latency() { return limOn ? LAT : 0 }, get truePeakAll() { return +S[5] }, k: K, fir: FIR, window: W, box: B, lookahead: LAT }
}
