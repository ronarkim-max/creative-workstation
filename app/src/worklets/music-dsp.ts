/**
 * 음악 소리 엔진(MUSIC-V1). **바깥을 가져오지 않는 함수 하나** — 실시간 처리기(cw-music, AudioWorklet)는 이 함수의 글(toString)을 그대로 싣고,
 * WAV 내보내기·시험(Node)은 이 함수를 그대로 부른다 → 듣는 소리와 내보내는 소리가 같은 코드.
 *
 * 입력:
 *  - graph(g): 트랙·모듈·믹서(app/music-graph.ts가 작품에서 만든 숫자 표). 바꾸면 같은 트랙·같은 모듈 ID의 상태(보이스·지연선)는 이어 씀.
 *  - events(list): 목표 프레임이 붙은 이벤트(off 0 · unlock 1 · lock 2 · on 3). 같은 프레임은 이 순서로, 그다음 넣은 순서.
 *    프레임이 지난 on은 내지 않고 놓침(missed)으로 센다 — 한꺼번에 몰아 치지 않음. 지난 off·unlock·lock은 바로 적용(걸린 음이 남지 않게).
 *  - cancel(groups): 아직 안 한 셀 묶음 취소(편집 경계 — 이미 시작한 음의 끄기는 남김). stop(): 큐 비움 · 모든 음 10ms 안에 놓음 · 락 풀기.
 * 블록 안에서 이벤트 프레임마다 나누어 그림(샘플 정확). 조절 신호(LFO·엔벨로프·S&H·팔로워)는 절대 프레임 32칸 격자(SUB)마다 — 서브블록 rate,
 *   블록 크기(128·256·이상한 값)와 무관하게 같은 프레임에서 갱신(MUSIC-PRO 4 · VST3 ProcessDataSlicer 방식).
 * 값의 층(CLAP PARAM_VALUE + PARAM_MOD 원칙): 목표 = 락 ?? 기본값(base) · 들리는 값 eff = 목표(짧은 램프) + 조절 합(modSum).
 *   조절은 기본값을 덮지 않음 → 조절을 빼면 eff = 기본값 정확. 목표가 바뀌면(그래프 교체·락 켬/끔·정지) 정규화 눈금에서 한 극 램프(τ 5ms) —
 *   램프는 바뀐 프레임에서 바로 시작(샘플 정확), 수렴하면 근사 없이 목표 값 그대로. 고르는 값·정수 값은 즉시.
 *   음이 시작하는 프레임에는 그 트랙의 모든 값이 목표로 바로 맞춰짐(트리그 락 = 즉시, Elektron p-lock) — 음 시작에 읽는 값(샘플 시작 등)이 정확.
 * 실시간 안전: process 안에서 배열·객체를 새로 만들지 않는다(보고 묶음만 report()에서). 보이스·지연선은 graph()에서 미리 만든다.
 * 출력 단계(MUSIC-PRO 5): makeMaster(master-dsp.ts의 masterDsp)를 주면 마스터 음량 뒤 ① 클립 질감(선택) ② 룩어헤드 트루피크 리미터(선택) ③ 계량(LUFS·트루피크)을 지남 —
 *  설정은 graph(g).masterCfg. 주지 않으면(옛 호출) 예전처럼 늘 부드러운 한계(0.8부터 1.0으로 접힘 — 리미터가 아니라 클리퍼). 넘친 샘플 수를 보고.
 *  앱 듣기 보호(볼륨 상한·리미터)는 실시간 길에서 따로 지난다.
 */
// oxlint-disable-next-line max-lines-per-function
// oxlint-disable-next-line no-explicit-any
// oxlint-disable-next-line no-explicit-any
export function musicDsp(sampleRate: number, epoch: number, makeRack?: ((sr: number) => any) | null, makeMaster?: ((sr: number) => any) | null, makeDrive?: () => any) {
  const RK = makeRack ? makeRack(sampleRate) : null
  const MS = makeMaster ? makeMaster(sampleRate) : null
  // 드라이브 커널(ADAA·반대역 오버샘플링 — drive-dsp.ts의 driveDsp). 랙처럼 밖에서 넘겨받음(이 함수는 바깥을 가져오지 않음).
  // 실시간(cw-music)·WAV(renderMusic) 두 길은 반드시 넘김(시험이 확인). 넘기지 않고 부르면(일부 단위 시험) 드라이브는 예전 식(ADAA 끔·1×)으로만 돎.
  const DR = makeDrive ? makeDrive() : null
  const SR = sampleRate, TAU = Math.PI * 2, PPQ = 3840
  /** 조절 신호(LFO·엔벨로프·S&H·팔로워)·믹서 덩어리 길이(프레임) — 절대 프레임 격자. 처리기 블록과 무관(MUSIC-PRO 1) */
  const MOD_GRID = 32 // = SUB(항목 4 램프 격자)와 같은 값
  const QCAP = 8192
  const SUB = 32, RAMP_T = 0.005 // 조절 격자(프레임) · 값 램프 시간 상수(초)
  /** 박자 나눔(LFO 동기·딜레이 박자) — 블록마다 배열을 새로 만들지 않게 한 번만 */
  const DIVS = [4, 2, 1, 0.5, 0.25, 0.125, 2 / 3, 1 / 3, 1 / 6, 1.5, 0.75]
  /** 리버브 초기 반사 탭(초) */
  const REV_TAPS = [0.0043, 0.0215, 0.0225, 0.0268, 0.0270, 0.0298, 0.0458, 0.0485, 0.0572, 0.0587, 0.0595, 0.0612, 0.0707, 0.0708, 0.0726, 0.0741, 0.0753, 0.0797]
  // ------------------------------------------------------------ 큐(고정 크기 · 프레임 순)
  type Ev = { f: number; k: number; tr: number; id: number; g: number; p: number; v: number; m: number; pi: number; val: number; own: number; rnd: number; seq: number }
  const q: Ev[] = []
  let seq = 0, frame = 0
  const stats = { missed: 0, late: 0, overflow: 0, stale: 0, clipped: 0, applied: 0 }
  const LOG_MAX = 4096
  // 적용·놓침 기록: 미리 만든 칸에 쓰고(오디오 스레드에서 배열을 키우지 않음) report()에서만 보통 배열로 옮김
  const appliedBuf = new Float64Array(LOG_MAX * 3 + 3), missedBuf = new Float64Array(LOG_MAX + 3)
  let appliedN = 0, missedN = 0
  const ord = (a: Ev, b: Ev) => a.f - b.f || a.k - b.k || a.seq - b.seq

  // ------------------------------------------------------------ 작은 도구
  const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x)
  const mtof = (p: number) => 440 * Math.pow(2, (p - 69) / 12)
  const dbToLin = (db: number) => Math.pow(10, db / 20)
  const toUnit = (v: number, lo: number, hi: number, log: number) => (hi === lo ? 0 : log && lo > 0 ? Math.log(v / lo) / Math.log(hi / lo) : (v - lo) / (hi - lo))
  const fromUnit = (u: number, lo: number, hi: number, log: number) => { const x = clamp(u, 0, 1); return log && lo > 0 ? lo * Math.pow(hi / lo, x) : lo + x * (hi - lo) }
  const blep = (t: number, dt: number) => { if (t < dt) { const x = t / dt; return x + x - x * x - 1 } if (t > 1 - dt) { const x = (t - 1) / dt; return x * x + x + x + 1 } return 0 }
  // 4차 B-spline PolyBLEP·BLAMP(4샘플 폭 — 불연속 앞뒤 2샘플). 식: 3차(4차 = 차수+1) B-spline B(x)를 적분한 띠 제한 계단 − 이상 계단의 잔차.
  // B(x) = 2/3 − x² + |x|³/2 (|x|<1), (2−|x|)³/6 (1≤|x|<2). 잔차 R(x) = ∫B − H(x)는 홀함수, R(−x) = g(x) (x∈[0,2)):
  // g(x) = 1/2 − 2x/3 + x³/3 − x⁴/8 (x<1), (2−x)⁴/24. 이를 한 번 더 적분한 BLAMP 잔차 Q(x)는 짝함수:
  // h(x) = 7/30 − x/2 + x²/3 − x⁴/12 + x⁵/40 (x<1), (2−x)⁵/120. 근거: Välimäki·Pekonen·Nam, JASA 131(1) 2012(B-spline PolyBLEP NI=4) ·
  // Esqueda·Välimäki·Bilbao, DAFx 2016(BLAMP). 식은 직접 유도 — 개발 때 수치로 검산(g′ = −B, h′ = −g, x=1에서 g=1/24·h=1/120로 이어짐, x=2에서 0). 출력 성질은 loop/music-osc-aa.test.ts.
  // blep4는 예전 blep와 같은 부호·배율(= 2R: 톱니의 −2 계단을 빼는 꼴)이라 그대로 바꿔 끼움.
  const g4 = (x: number) => (x < 1 ? 0.5 - (2 * x) / 3 + (x * x * x) / 3 - (x * x * x * x) / 8 : ((2 - x) * (2 - x) * (2 - x) * (2 - x)) / 24)
  const h4 = (x: number) => { if (x < 1) { const x2 = x * x; return 7 / 30 - x / 2 + x2 / 3 - (x2 * x2) / 12 + (x2 * x2 * x) / 40 } const u = 2 - x; return (u * u * u * u * u) / 120 }
  const blep4 = (t: number, dt: number) => { let r = 0; const w = dt + dt; if (t < w) r -= 2 * g4(t / dt); if (t > 1 - w) r += 2 * g4((1 - t) / dt); return r }
  const blamp4 = (t: number, dt: number) => { let r = 0; const w = dt + dt; if (t < w) r += h4(t / dt); if (t > 1 - w) r += h4((1 - t) / dt); return r }
  let rngState = 0x9e3779b9
  const rng = () => { rngState ^= rngState << 13; rngState ^= rngState >>> 17; rngState ^= rngState << 5; return ((rngState >>> 0) / 4294967296) * 2 - 1 }

  // ------------------------------------------------------------ 엔벨로프(ADSR — 지금 값에서 다시 오름)
  type Env = { stage: number; v: number; t: number }
  const envNew = (): Env => ({ stage: 0, v: 0, t: 0 })
  /** stage 0 꺼짐 · 1 어택 · 2 디케이 · 3 서스테인 · 4 릴리즈 · 5 빠른 놓기(훔치기·정지) */
  const envStep = (e: Env, a: number, d: number, s: number, r: number): number => {
    switch (e.stage) {
      case 1: e.v += 1 / Math.max(1, a * SR); if (e.v >= 1) { e.v = 1; e.stage = 2 } break
      case 2: e.v = s + (e.v - s) * Math.exp(-1 / Math.max(1, d * SR * 0.3)); if (Math.abs(e.v - s) < 1e-4) { e.v = s; e.stage = 3 } break
      case 3: e.v = s; break
      case 4: e.v *= Math.exp(-1 / Math.max(1, r * SR * 0.3)); if (e.v < 1e-5) { e.v = 0; e.stage = 0 } break
      case 5: e.v -= 1 / (0.005 * SR); if (e.v <= 0) { e.v = 0; e.stage = 0 } break
    }
    return e.v
  }

  // ------------------------------------------------------------ 샘플(불변 PCM)
  type Smp = { rate: number; ch: Float32Array[]; len: number }
  const samples = new Map<string, Smp>()

  // ------------------------------------------------------------ 모듈 상태
  type Mod = {
    id: string; type: string; bypass: boolean; base: number[]; lo: number[]; hi: number[]; log: number[]; en: number[]; names: string[]
    eff: number[]; lock: number[]; lockOwn: number[]; modSum: number[]; it: number[]; smU: number[]; ramp: number[]; tgt: number[]; sample: string; targets: { mi: number; pi: number; amount: number }[]; source: number
    voices: any[]; st: any; out: number; outPrev: number
  }
  type Track = { id: string; slot: number; mods: Mod[]; inst: Mod | null; rack: any; gain: number; gainCur: number; pan: number; send: number; audible: boolean; L: Float32Array; R: Float32Array; peak: number; peakPrev: number; pkGrid: number; held: number }
  let tracks: Track[] = [], ret: Mod[] = [], retLevel = 1, master = 1, bpm = 120, seg = { tick: 0, frame: 0 }
  let busL = new Float32Array(128), busR = new Float32Array(128), sendL = new Float32Array(128), sendR = new Float32Array(128), tmpL = new Float32Array(128), bypL = new Float32Array(128), bypR = new Float32Array(128)
  let bufferGrows = 0
  /** 내부 블록 버퍼를 n 이상으로(커질 때만 새로 — 그 횟수를 셈). 처리기는 시작할 때 renderQuantumSize로 미리 부름 */
  const ensure = (n: number) => { if (busL.length < n) { bufferGrows++; busL = new Float32Array(n); busR = new Float32Array(n); sendL = new Float32Array(n); sendR = new Float32Array(n); tmpL = new Float32Array(n); bypL = new Float32Array(n); bypR = new Float32Array(n); for (const t of tracks) { t.L = new Float32Array(n); t.R = new Float32Array(n) } } }
  const P = (m: Mod, name: string) => { const i = m.names.indexOf(name); return i < 0 ? 0 : m.eff[i]! }

  function newVoice(type: string) {
    return { on: false, id: -1, pitch: 60, vel: 1, age: 0, env: envNew(), env2: envNew(), pc: 0, pm: 0, fb: 0, fb2: 0, t: 0, pos: 0, inc: 0, rev: false, a: 0, b: 0, noise: 0x1234567, phases: type === 'supersaw' ? new Float64Array(8) : null, gate: false, gain: 1, choke: 0 }
  }
  function fxState(type: string) {
    if (type === 'filter') return { l1: 0, l2: 0, r1: 0, r2: 0 }
    if (type === 'vca') return { g: 1 }
    if (type === 'drive') return DR ? DR.make() : {}
    if (type === 'delay') { const n = Math.ceil(SR * 2.1) + 4; return { bl: new Float32Array(n), br: new Float32Array(n), w: 0, cur: -1, prev: -1, x: 1, lpL: 0, lpR: 0 } }
    if (type === 'reverb') {
      const lens = [1031, 1327, 1523, 1733, 1951, 2179, 2393, 2617].map((x) => Math.round((x * SR) / 44100))
      return { pre: new Float32Array(Math.ceil(SR * 0.21) + 2), pw: 0, lines: lens.map((n) => new Float32Array(n)), lens, idx: new Int32Array(8), lp: new Float64Array(8), er: new Float32Array(Math.ceil(SR * 0.09) + 2), ew: 0, gains: new Float64Array(8), tapOff: Int32Array.from(REV_TAPS, (t) => Math.round(t * SR)) }
    }
    if (type === 'lfo') return { ph: 0, val: 0, sm: 0 }
    if (type === 'env') return { e: envNew(), gates: 0, sm: 0 }
    if (type === 'sh') return { val: 0, sm: 0 }
    if (type === 'follower') return { env: 0, val: 0 }
    return {}
  }

  // ------------------------------------------------------------ 그래프
  function buildMod(src: any, old: Map<string, Mod>): Mod {
    const prev = old.get(src.id)
    const same = prev && prev.type === src.type
    const m: Mod = {
      id: src.id, type: src.type, bypass: !!src.bypass, base: src.p.slice(), lo: src.lo, hi: src.hi, log: src.log, en: src.en, names: src.names,
      eff: src.p.slice(), lock: same ? prev!.lock : src.p.map(() => NaN), lockOwn: same ? prev!.lockOwn : src.p.map(() => -1), modSum: src.p.map(() => 0),
      it: src.it || src.en, smU: [], ramp: [], tgt: [],
      sample: src.sample || '', targets: src.targets || [], source: src.source ?? -1,
      voices: same ? prev!.voices : [], st: same ? prev!.st : fxState(src.type), out: same ? prev!.out : 0, outPrev: same ? prev!.outPrev : 0,
    }
    if (m.lock.length !== m.base.length) { m.lock = m.base.map(() => NaN); m.lockOwn = m.base.map(() => -1) }
    if (same && prev!.smU.length === m.base.length) {
      // 이어 쓰는 모듈: 들리던 값·조절 합·램프 상태를 이어받음 → 새 기본값으로는 램프(계단 없음)
      m.smU = prev!.smU; m.ramp = prev!.ramp; m.tgt = prev!.tgt; m.eff = prev!.eff.slice(); m.modSum = prev!.modSum.slice()
    } else snap(m)
    if (src.role === 'inst') {
      const want = Math.round(src.p[src.names.indexOf('voices')] ?? 8)
      while (m.voices.length < want) m.voices.push(newVoice(src.type))
      if (m.voices.length > want) { for (let i = want; i < m.voices.length; i++) m.voices[i].on = false; m.voices.length = want }
    }
    return m
  }
  function graph(g: any) {
    const old = new Map<string, Mod>(), oldT = new Map<string, Track>()
    for (const t of tracks) { oldT.set(t.id, t); for (const m of t.mods) old.set(m.id, m) }
    for (const m of ret) old.set(m.id, m)
    const n = busL.length
    tracks = g.tracks.map((t: any, slot: number) => {
      const p = oldT.get(t.id)
      const mods = t.chain.map((x: any) => buildMod(x, old))
      const tr: Track = { id: t.id, slot, mods, inst: null, rack: t.rack && RK ? RK.build(t.rack, p ? p.rack : null, (id: string) => samples.get(id) ?? null) : null, gain: t.gain, gainCur: p ? p.gainCur : t.audible ? t.gain : 0, pan: t.pan, send: t.send, audible: !!t.audible, L: p ? p.L : new Float32Array(n), R: p ? p.R : new Float32Array(n), peak: 0, peakPrev: p ? p.peakPrev : 0, pkGrid: p ? p.pkGrid : 0, held: p ? p.held : 0 }
      tr.inst = mods.find((m: Mod, i: number) => t.chain[i].role === 'inst' && !m.bypass) ?? null
      // 바이패스된 음원 · 들리지 않게 된 트랙: 걸린 음을 놓음
      for (const m of mods) if ((m.bypass || !tr.audible) && m.voices.length) for (const v of m.voices) if (v.on) v.env.stage = 5
      return tr
    })
    ret = g.ret.chain.map((x: any) => buildMod(x, old)); retLevel = g.ret.level; master = g.master; bpm = g.bpm
    for (const t of tracks) for (const m of t.mods) { smooth(m, 0); computeEff(m) } // 고르는 값·정수는 바로 · 연속 값은 램프 시작(아직 움직이지 않음)
    for (const m of ret) { smooth(m, 0); computeEff(m) }
    if (MS) MS.set(g.masterCfg ?? { clipOn: true, clipAt: 0.8, clipW: 0.2, limOn: false })
    if (g.seg) seg = g.seg
    // 지워진 트랙 슬롯을 가리키던 이벤트는 버림(트랙 ID → 새 슬롯)
    const slotOf = new Map<string, number>(tracks.map((t) => [t.id, t.slot]))
    const remap: number[] = (g.prevIds || []).map((id: string) => slotOf.get(id) ?? -1)
    if (g.prevIds) { let w = 0; for (let i = 0; i < q.length; i++) { const e = q[i]!; const s = remap[e.tr] ?? -1; if (s >= 0) { e.tr = s; q[w++] = e } } q.length = w }
  }

  // ------------------------------------------------------------ 이벤트
  function events(list: any[]) {
    for (const x of list) {
      if (q.length >= QCAP) { stats.overflow++; continue }
      const e: Ev = { f: x.f, k: x.k, tr: x.tr, id: x.id ?? -1, g: x.g ?? -1, p: x.p ?? 60, v: x.v ?? 1, m: x.m ?? -1, pi: x.pi ?? -1, val: x.val ?? 0, own: x.own ?? -1, rnd: x.rnd ?? 0, seq: seq++ }
      let lo = 0, hi = q.length
      while (lo < hi) { const mid = (lo + hi) >> 1; if (ord(q[mid]!, e) <= 0) lo = mid + 1; else hi = mid }
      q.splice(lo, 0, e)
    }
  }
  function cancel(groups: number[]) {
    const set = new Set(groups)
    let w = 0
    for (let i = 0; i < q.length; i++) { const e = q[i]!; if (set.has(e.g) && (e.k === 3 || e.k === 2)) continue; q[w++] = e }
    q.length = w
  }
  function stop() {
    q.length = 0
    for (const t of tracks) {
      for (const m of t.mods) {
        for (const v of m.voices) if (v.on) v.env.stage = 5
        for (let i = 0; i < m.lock.length; i++) { m.lock[i] = NaN; m.lockOwn[i] = -1 }
        if (m.type === 'env') { m.st.gates = 0; m.st.e.stage = m.st.e.v > 0 ? 4 : 0 }
      }
      if (t.rack) RK.stop(t.rack)
      t.held = 0
    }
  }

  function noteOn(t: Track, e: Ev, at: number) {
    for (const m of t.mods) { snap(m); computeEff(m) } // 트리그 = 그 프레임의 목표 값 그대로(락 포함)
    // 엔벨로프·S&H·LFO 다시: 이 트랙의 조절 모듈
    for (const m of t.mods) {
      if (m.bypass) continue
      if (m.type === 'env') { m.st.e.stage = 1; m.st.gates++ }
      else if (m.type === 'sh') { if (P(m, 'mode') < 0.5) m.st.val = P(m, 'lo') + e.rnd * (P(m, 'hi') - P(m, 'lo')); else { let l: Mod | null = null; for (let j = 0; j < t.mods.length; j++) if (t.mods[j]!.type === 'lfo') { l = t.mods[j]!; break } m.st.val = l ? l.out : 0 } }
      else if (m.type === 'lfo' && P(m, 'reset') > 0.5) m.st.ph = P(m, 'phase')
    }
    t.held++
    if (t.rack) { if (t.audible) RK.noteOn(t.rack, e.id, e.p, e.v); return }
    const inst = t.inst
    if (!inst || !t.audible) return
    if (inst.type === 'sampler') {
      const ch = Math.round(P(inst, 'choke'))
      if (ch > 0) for (const tt of tracks) if (tt.inst && tt.inst.type === 'sampler') for (const v of tt.inst.voices) if (v.on && v.choke === ch) v.env.stage = 5
    }
    // 보이스 고르기: 빈 것 → 릴리즈 중 가장 오래된 것 → 가장 오래된 것(짧게 놓고 새로)
    let pick = null, best = -1
    for (const v of inst.voices) if (!v.on) { pick = v; break }
    if (!pick) for (const v of inst.voices) if (v.env.stage >= 4 && v.age > best) { pick = v; best = v.age }
    if (!pick) for (const v of inst.voices) if (v.age > best) { pick = v; best = v.age }
    if (!pick) return
    const v = pick
    v.on = true; v.id = e.id; v.pitch = e.p; v.vel = e.v; v.age = 0; v.t = 0; v.gate = true
    v.gain = 1 - P(inst, 'velSens') * (1 - e.v)
    v.env.stage = 1; if (v.env.v > 0.2) v.env.v *= 0.5 // 훔친 보이스: 이어 오르되 튀지 않게 반만
    v.env2.stage = 1; v.env2.v = 0
    v.noise = ((e.id * 2654435761) >>> 0) || 1
    if (inst.type === 'fm' || inst.type === 'fmperc') { v.pc = 0; v.pm = 0; v.fb = 0; v.fb2 = 0 }
    if (inst.type === 'supersaw') for (let i = 0; i < 8; i++) v.phases[i] = (((e.id + 1) * (i + 1) * 0.618034) % 1)
    if (inst.type === 'sampler') {
      const s = samples.get(inst.sample)
      v.choke = Math.round(P(inst, 'choke'))
      if (!s) { v.on = false; return }
      let a = clamp(P(inst, 'start'), 0, 1), b = clamp(P(inst, 'end'), 0, 1)
      if (b <= a) { v.on = false; return } // 뒤집힌 범위: 소리 없음(화면에 표시)
      const N = Math.max(1, Math.round(P(inst, 'slices'))), k = clamp(Math.round(P(inst, 'slice')), 0, N - 1)
      const w = (b - a) / N; a = a + k * w; b = a + w
      v.a = Math.floor(a * s.len); v.b = Math.max(v.a + 1, Math.floor(b * s.len))
      v.rev = P(inst, 'reverse') > 0.5
      v.pos = v.rev ? v.b - 1 : v.a
      v.inc = (s.rate / SR) * Math.pow(2, P(inst, 'pitch') / 12) * P(inst, 'speed')
      v.env.stage = 3; v.env.v = 1
    }
    void at
  }
  function noteOff(t: Track, id: number) {
    t.held = Math.max(0, t.held - 1)
    for (const m of t.mods) if (m.type === 'env' && !m.bypass) { m.st.gates = Math.max(0, m.st.gates - 1); if (m.st.gates === 0 && P(m, 'mode') > 0.5) m.st.e.stage = 4 }
    if (t.rack) { RK.noteOff(t.rack, id); return }
    const inst = t.inst
    if (!inst) return
    for (const v of inst.voices) if (v.on && v.id === id && v.gate) {
      v.gate = false
      if (inst.type === 'sampler') { if (P(inst, 'mode') > 0.5) v.env.stage = 4 } // 원샷: 끄기가 소리를 자르지 않음
      else if (inst.type !== 'fmperc') v.env.stage = 4
    }
  }
  function applyLock(t: Track, e: Ev, on: boolean) {
    const m = t.mods[e.m]
    if (!m || e.pi < 0 || e.pi >= m.lock.length) return
    if (on) { m.lock[e.pi] = e.val; m.lockOwn[e.pi] = e.own }
    else if (m.lockOwn[e.pi] === e.own) { m.lock[e.pi] = NaN; m.lockOwn[e.pi] = -1 } // 주인이 아니면 놓지 않음(새 락이 이김)
    smooth(m, spanLeft) // 램프가 이 프레임에서 시작
    computeEff(m)
  }
  /** 목표 = 락이 있으면 락, 없으면 기본값 */
  function target(m: Mod, i: number) { return Number.isNaN(m.lock[i]!) ? m.base[i]! : m.lock[i]! }
  /** 목표 값으로 바로(램프 없음) */
  function snap(m: Mod) {
    for (let i = 0; i < m.base.length; i++) { const t = target(m, i); m.tgt[i] = t; m.ramp[i] = 0; m.smU[i] = toUnit(t, m.lo[i]!, m.hi[i]!, m.log[i]!) }
  }
  /** 목표를 향해 len 프레임만큼 한 극 램프(정규화 눈금) · 고르는 값·정수는 즉시 · 충분히 가까우면 목표 그대로(근사 없음) */
  function smooth(m: Mod, len: number) {
    const k = Math.exp(-len / (RAMP_T * SR))
    let live = false
    for (let i = 0; i < m.base.length; i++) {
      const t = target(m, i)
      if (m.it[i]) { m.tgt[i] = t; m.ramp[i] = 0; continue }
      if (t !== m.tgt[i]) { m.tgt[i] = t; m.ramp[i] = 1 } // smU는 지금 들리는 값에서 출발
      if (!m.ramp[i]) continue
      const tu = toUnit(t, m.lo[i]!, m.hi[i]!, m.log[i]!)
      const u = tu + (m.smU[i]! - tu) * k
      if (Math.abs(u - tu) < 1e-6) { m.smU[i] = tu; m.ramp[i] = 0 } else { m.smU[i] = u; live = true }
    }
    return live
  }
  function computeEff(m: Mod) {
    for (let i = 0; i < m.base.length; i++) {
      if (m.ramp[i]) { // 램프 중: 정규화 눈금에서 목표(램프) + 조절
        const u = m.en[i] ? m.smU[i]! : m.smU[i]! + m.modSum[i]!
        m.eff[i] = clamp(fromUnit(u, m.lo[i]!, m.hi[i]!, m.log[i]!), m.lo[i]!, m.hi[i]!)
        continue
      }
      let v = target(m, i)
      if (m.modSum[i] !== 0 && !m.en[i]) v = fromUnit(toUnit(v, m.lo[i]!, m.hi[i]!, m.log[i]!) + m.modSum[i]!, m.lo[i]!, m.hi[i]!, m.log[i]!)
      m.eff[i] = clamp(v, m.lo[i]!, m.hi[i]!)
    }
  }
  function apply(e: Ev, late: boolean) {
    const t = tracks[e.tr]
    if (!t) return
    if (e.k === 3) {
      if (late) { stats.missed++; if (missedN < LOG_MAX) { missedBuf[missedN++] = e.id; missedBuf[missedN++] = e.f; missedBuf[missedN++] = frame } return }
      noteOn(t, e, frame)
      stats.applied++; if (appliedN < LOG_MAX * 3) { appliedBuf[appliedN++] = e.id; appliedBuf[appliedN++] = e.f; appliedBuf[appliedN++] = curFrame }
    } else if (e.k === 0) noteOff(t, e.id)
    else if (e.k === 2) applyLock(t, e, true)
    else if (e.k === 1) applyLock(t, e, false)
    if (late && e.k !== 3) stats.late++
  }
  let curFrame = 0, spanLeft = SUB // spanLeft: 지금 프레임에서 조절 격자 칸 끝까지(락 램프 길이)

  // ------------------------------------------------------------ 조절 신호(서브블록마다 · 절대 프레임 격자)
  /** at = 이 조각이 시작하는 절대 프레임 · n = 조각 길이(다음 격자까지) */
  function modBlock(at: number, n: number) {
    const beat = seg.tick / PPQ + ((at - seg.frame) * bpm) / (60 * SR)
    for (const t of tracks) for (const m of t.mods) for (let i = 0; i < m.modSum.length; i++) m.modSum[i] = 0
    for (const t of tracks) {
      for (const m of t.mods) {
        if (m.type !== 'lfo' && m.type !== 'env' && m.type !== 'sh' && m.type !== 'follower') continue
        let val = 0
        if (!m.bypass) {
          const slewT = m.names.includes('slew') ? P(m, 'slew') : 0
          if (m.type === 'lfo') {
            let ph: number
            if (P(m, 'sync') > 0.5) ph = beat / DIVS[Math.round(P(m, 'rate'))]! + P(m, 'phase')
            else { m.st.ph += (P(m, 'hz') * n) / SR; ph = m.st.ph + P(m, 'phase') }
            ph -= Math.floor(ph)
            const sh = Math.round(P(m, 'shape'))
            let bi = sh === 0 ? Math.sin(TAU * ph) : sh === 1 ? 1 - 4 * Math.abs(ph - 0.5) : sh === 2 ? (ph < 0.5 ? 1 : -1) : 2 * ph - 1
            val = P(m, 'polar') > 0.5 ? bi : (bi + 1) / 2
            void bi
          } else if (m.type === 'env') {
            const a = P(m, 'attack'), d = P(m, 'decay'), s = P(m, 'mode') > 0.5 ? P(m, 'sustain') : 0, r = P(m, 'release')
            for (let k = 0; k < n; k++) { val = envStep(m.st.e, a, d, s, r); if (m.st.e.stage === 3 && P(m, 'mode') < 0.5) m.st.e.stage = 4 }
          } else if (m.type === 'sh') val = m.st.val
          else if (m.type === 'follower') {
            const src = tracks[m.source]
            const x = src ? clamp(src.peakPrev * P(m, 'gain'), 0, 1) : 0
            const blockT = n / SR
            const c = x > m.st.env ? 1 - Math.exp(-blockT / Math.max(1e-4, P(m, 'attack'))) : 1 - Math.exp(-blockT / Math.max(1e-4, P(m, 'release')))
            m.st.env += (x - m.st.env) * c
            val = P(m, 'mode') > 0.5 ? (m.st.env > P(m, 'threshold') ? 1 : 0) : m.st.env
          }
          if (slewT > 0) { const c = 1 - Math.exp(-(n / SR) / slewT); m.st.sm += (val - m.st.sm) * c; val = m.st.sm } else if (m.st) m.st.sm = val
        }
        m.outPrev = m.out; m.out = val
        for (const tg of m.targets) { const dst = t.mods[tg.mi]; if (dst && tg.pi >= 0 && tg.pi < dst.modSum.length) dst.modSum[tg.pi] = dst.modSum[tg.pi]! + tg.amount * val }
      }
    }
    for (const t of tracks) for (const m of t.mods) { smooth(m, n); computeEff(m) }
    for (const m of ret) { smooth(m, n); computeEff(m) }
  }

  // ------------------------------------------------------------ 음원
  function renderInst(m: Mod, L: Float32Array, R: Float32Array, o: number, n: number) {
    const gain = P(m, 'gain')
    if (m.type === 'fm') {
      const ratio = P(m, 'ratio'), off = P(m, 'offsetHz'), idx = P(m, 'index'), idec = P(m, 'idxDecay'), isus = P(m, 'idxSustain'), fbk = P(m, 'feedback'), ks = P(m, 'kscale')
      const a = P(m, 'attack'), d = P(m, 'decay'), s = P(m, 'sustain'), r = P(m, 'release'), ik = Math.exp(-1 / Math.max(1, idec * SR))
      for (const v of m.voices) {
        if (!v.on) continue
        const f0 = mtof(v.pitch), fm = f0 * ratio + off
        // 높은 음 지수 줄이기(kscale, 0 = 끔): C4(261.63Hz) 위에서 지수 × (C4/f0)^kscale — DX7류 키 스케일링을 본뜬 〔추론〕 식(원 곡선 아님)
        const kI = ks > 0 && f0 > 261.6255653 ? Math.pow(261.6255653 / f0, ks) : 1
        for (let i = o; i < o + n; i++) {
          const env = envStep(v.env, a, d, s, r)
          if (v.env.stage === 0) { v.on = false; break }
          v.t = isus + (v.t === 0 && v.age === 0 ? 1 - isus : v.t - isus) * ik; v.age++
          const I = idx * v.t * kI
          // 변조기 자기 피드백(위상 변조): 직전 두 출력 평균 × fb·π — DX7 역공학의 'anti-hunting'(한 표본만 쓰면 fb가 클 때 표본마다 부호가 뒤집히는 주기 2 사냥).
          // 배율: (y[n−1]+y[n−2])/2 라서 느린 신호에서는 예전 식(fb·π·y[n−1])과 같은 세기. 운반파는 주파수 변조(아래 v.pc).
          const mod = Math.sin(TAU * v.pm + fbk * Math.PI * 0.5 * (v.fb + v.fb2)); v.fb2 = v.fb; v.fb = mod
          v.pm += fm / SR; if (v.pm >= 1) v.pm -= Math.floor(v.pm)
          v.pc += (f0 + mod * I * fm) / SR; v.pc -= Math.floor(v.pc)
          const y = Math.sin(TAU * v.pc) * env * v.gain * gain
          L[i] = L[i]! + y; R[i] = R[i]! + y
        }
      }
    } else if (m.type === 'fmperc') {
      const ratio = P(m, 'ratio'), idx = P(m, 'index'), ad = P(m, 'ampDecay'), id = P(m, 'idxDecay'), drop = P(m, 'drop'), dt = P(m, 'dropTime'), nz = P(m, 'noise'), nd = P(m, 'noiseDecay')
      const ka = Math.exp(-1 / (ad * SR)), ki = Math.exp(-1 / (id * SR)), kd = Math.exp(-1 / (dt * SR)), kn = Math.exp(-1 / (nd * SR))
      for (const v of m.voices) {
        if (!v.on) continue
        if (v.age === 0) { v.a = 1; v.b = 1; v.t = 1; v.pos = 1 } // a 진폭 · b 지수 · t 드롭 · pos 노이즈
        const f0 = mtof(v.pitch)
        for (let i = o; i < o + n; i++) {
          if (v.env.stage === 5) { v.a -= 1 / (0.005 * SR); if (v.a <= 0) { v.on = false; break } }
          const atk = Math.min(1, v.age / (0.001 * SR)); v.age++
          const f = f0 * Math.pow(2, (drop * v.t) / 12), fmod = f * ratio
          const mod = Math.sin(TAU * v.pm); v.pm += fmod / SR; v.pm -= Math.floor(v.pm)
          v.pc += (f + mod * idx * v.b * fmod) / SR; v.pc -= Math.floor(v.pc)
          v.noise ^= v.noise << 13; v.noise ^= v.noise >>> 17; v.noise ^= v.noise << 5
          const nzv = ((v.noise >>> 0) / 4294967296) * 2 - 1
          const y = (Math.sin(TAU * v.pc) * (1 - nz * 0.5) + nzv * nz * v.pos) * v.a * atk * v.gain * gain
          v.a *= v.env.stage === 5 ? 1 : ka; v.b *= ki; v.t *= kd; v.pos *= kn
          if (v.a < 1e-5) { v.on = false; break }
          L[i] = L[i]! + y; R[i] = R[i]! + y
        }
      }
    } else if (m.type === 'osc' || m.type === 'supersaw') {
      const a = P(m, 'attack'), d = P(m, 'decay'), s = P(m, 'sustain'), r = P(m, 'release')
      const sup = m.type === 'supersaw'
      const wave = sup ? 2 : Math.round(P(m, 'wave')), pw = sup ? 0.5 : P(m, 'pw'), tune = sup ? 0 : P(m, 'tune') + P(m, 'fine') / 100
      const count = sup ? Math.round(P(m, 'count')) : 1, det = sup ? P(m, 'detune') : 0, width = sup ? P(m, 'width') : 0, norm = 1 / Math.sqrt(count)
      // 'aa': 0 = 예전 2차 PolyBLEP(삼각은 보정 없음) · 1 = 4차 B-spline BLEP + 삼각 꼭짓점 BLAMP. 값이 없는 그래프(손으로 만든)는 0 = 예전
      const aa = Math.round(P(m, 'aa'))
      for (const v of m.voices) {
        if (!v.on) continue
        const f0 = mtof(v.pitch + tune)
        for (let i = o; i < o + n; i++) {
          const env = envStep(v.env, a, d, s, r)
          if (v.env.stage === 0) { v.on = false; break }
          let yl = 0, yr = 0
          for (let k = 0; k < count; k++) {
            const spread = count > 1 ? k / (count - 1) - 0.5 : 0
            const f = f0 * Math.pow(2, (spread * 2 * det) / 1200), dt = f / SR
            let ph = sup ? v.phases[k] : v.pc
            let y: number
            if (wave === 0) y = Math.sin(TAU * ph)
            else if (aa) {
              // 삼각: 0에서 기울기 +8/주기, 0.5에서 −8/주기 → 샘플당 ±8·dt만큼 BLAMP. 상태 없음(적분 표류 없음)
              if (wave === 1) { const t2 = ph + 0.5 - Math.floor(ph + 0.5); y = 1 - 4 * Math.abs(ph - 0.5) + 8 * dt * (blamp4(ph, dt) - blamp4(t2, dt)) }
              else if (wave === 2) y = 2 * ph - 1 - blep4(ph, dt)
              else { y = (ph < pw ? 1 : -1) + blep4(ph, dt) - blep4((ph - pw + 1) % 1, dt) } // 두 모서리 각자(오름 +2 · 내림 −2)
            }
            else if (wave === 1) y = 1 - 4 * Math.abs(ph - 0.5)
            else if (wave === 2) y = 2 * ph - 1 - blep(ph, dt)
            else { y = (ph < pw ? 1 : -1) + blep(ph, dt) - blep((ph - pw + 1) % 1, dt) }
            ph += dt; ph -= Math.floor(ph)
            if (sup) v.phases[k] = ph; else v.pc = ph
            const pan = spread * width
            yl += y * (1 - pan); yr += y * (1 + pan)
          }
          const g = env * v.gain * gain * norm
          L[i] = L[i]! + yl * g; R[i] = R[i]! + yr * g
        }
      }
    } else if (m.type === 'sampler') {
      const s = samples.get(m.sample)
      if (!s) return
      const fadeN = Math.round((P(m, 'fade') / 1000) * SR), rel = P(m, 'release'), pan = P(m, 'pan')
      const gl = Math.min(1, 1 - pan), gr = Math.min(1, 1 + pan), c0 = s.ch[0]!, c1 = s.ch[1] ?? s.ch[0]!
      for (const v of m.voices) {
        if (!v.on) continue
        for (let i = o; i < o + n; i++) {
          const env = envStep(v.env, 0.001, 1, 1, rel)
          if (v.env.stage === 0 || v.pos < v.a || v.pos >= v.b) { v.on = false; break }
          const i0 = Math.floor(v.pos), fr = v.pos - i0, i1 = Math.min(s.len - 1, i0 + 1)
          const xl = c0[i0]! + (c0[i1]! - c0[i0]!) * fr, xr = c1[i0]! + (c1[i1]! - c1[i0]!) * fr
          // 경계 페이드(선택한 구간의 앞·뒤 — 원본 PCM은 그대로)
          const fromStart = v.rev ? v.b - v.pos : v.pos - v.a, toEnd = v.rev ? v.pos - v.a : v.b - v.pos
          const edge = fadeN > 0 ? Math.min(1, (fromStart + 1) / fadeN, toEnd / fadeN) : 1
          const g = env * edge * v.gain * gain
          L[i] = L[i]! + xl * g * gl; R[i] = R[i]! + xr * g * gr
          v.pos += v.rev ? -v.inc : v.inc
        }
      }
    }
  }

  // ------------------------------------------------------------ 소리 효과(제자리)
  function renderFx(m: Mod, L: Float32Array, R: Float32Array, o: number, n: number) {
    const st = m.st
    if (m.type === 'filter') {
      const mode = Math.round(P(m, 'mode')), fc = clamp(P(m, 'cutoff'), 10, SR * 0.49), Q = P(m, 'q')
      const g = Math.tan((Math.PI * fc) / SR), k = 1 / Q, a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2
      for (let i = o; i < o + n; i++) {
        for (let c = 0; c < 2; c++) {
          const x = c ? R[i]! : L[i]!
          const s1 = c ? st.r1 : st.l1, s2 = c ? st.r2 : st.l2
          const v3 = x - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3
          const n1 = 2 * v1 - s1, n2 = 2 * v2 - s2
          if (c) { st.r1 = n1; st.r2 = n2 } else { st.l1 = n1; st.l2 = n2 }
          const y = mode === 0 ? v2 : mode === 1 ? x - k * v1 - v2 : v1
          if (c) R[i] = y; else L[i] = y
        }
      }
    } else if (m.type === 'vca') {
      const lvl = P(m, 'level'), sl = P(m, 'slew'), c = sl > 0 ? 1 - Math.exp(-1 / (sl * SR)) : 1
      for (let i = o; i < o + n; i++) { st.g += (lvl - st.g) * c; L[i] = L[i]! * st.g; R[i] = R[i]! * st.g }
    } else if (m.type === 'drive') {
      const pre = dbToLin(P(m, 'drive')), hard = P(m, 'mode') > 0.5, mix = P(m, 'mix'), out = dbToLin(P(m, 'out'))
      const aa = P(m, 'aa') > 0.5, os = Math.round(P(m, 'os'))
      if (!DR || (!aa && os === 0)) {
        // 예전 방식(ADAA 끔 · 1×) — 바뀌기 전 식 그대로(비트 같음)
        for (let i = o; i < o + n; i++) {
          const l = L[i]! * pre, r = R[i]! * pre
          const yl = hard ? clamp(l, -1, 1) : Math.tanh(l), yr = hard ? clamp(r, -1, 1) : Math.tanh(r)
          L[i] = (L[i]! * (1 - mix) + yl * mix) * out; R[i] = (R[i]! * (1 - mix) + yr * mix) * out
        }
      } else DR.process(st, L, R, o, n, pre, hard, mix, out, aa, os)
    } else if (m.type === 'delay') {
      const secs = P(m, 'useMs') > 0.5 ? P(m, 'ms') / 1000 : (DIVS[Math.round(P(m, 'rate'))]! * 60) / bpm
      const want = clamp(Math.round(secs * SR), 1, st.bl.length - 2)
      if (st.cur < 0) { st.cur = want; st.prev = want; st.x = 1 }
      if (want !== st.cur && st.x >= 1) { st.prev = st.cur; st.cur = want; st.x = 0 } // 시간 바꿈: 50ms 크로스페이드
      const fb = P(m, 'feedback'), mix = P(m, 'mix'), pp = P(m, 'pingpong') > 0.5, lc = 1 - Math.exp((-TAU * P(m, 'tone')) / SR), N = st.bl.length, xs = 1 / (0.05 * SR)
      for (let i = o; i < o + n; i++) {
        const w = st.x, dl = st.bl[(st.w - st.cur + N) % N]! * w + st.bl[(st.w - st.prev + N) % N]! * (1 - w), dr = st.br[(st.w - st.cur + N) % N]! * w + st.br[(st.w - st.prev + N) % N]! * (1 - w)
        if (st.x < 1) st.x = Math.min(1, st.x + xs)
        st.lpL += (dl - st.lpL) * lc; st.lpR += (dr - st.lpR) * lc
        const inL = L[i]!, inR = R[i]!
        if (pp) { st.bl[st.w] = (inL + inR) * 0.5 + st.lpR * fb; st.br[st.w] = st.lpL * fb }
        else { st.bl[st.w] = inL + st.lpL * fb; st.br[st.w] = inR + st.lpR * fb }
        st.w = (st.w + 1) % N
        L[i] = inL * (1 - mix) + dl * mix; R[i] = inR * (1 - mix) + dr * mix
      }
    } else if (m.type === 'reverb') {
      const pd = Math.round(P(m, 'predelay') * SR), dec = P(m, 'decay'), damp = P(m, 'damping'), mix = P(m, 'mix'), PN = st.pre.length, EN = st.er.length
      const gains = st.gains, taps = st.tapOff // 미리 만든 칸(그래프 때) — 감쇠 이득은 값이 바뀔 수 있어 블록마다 다시 셈
      for (let k = 0; k < 8; k++) gains[k] = Math.pow(10, (-3 * st.lens[k]) / (dec * SR))
      for (let i = o; i < o + n; i++) {
        const x = (L[i]! + R[i]!) * 0.5
        st.pre[st.pw] = x; const px = st.pre[(st.pw - pd + PN) % PN]!; st.pw = (st.pw + 1) % PN
        st.er[st.ew] = px; let el = 0, er = 0
        for (let k = 0; k < taps.length; k++) { const s = st.er[(st.ew - taps[k]! + EN) % EN]! * (0.85 - k * 0.035); if (k & 1) er += s; else el += s }
        st.ew = (st.ew + 1) % EN
        let sum = 0
        const outs = tmpL // 8개만 씀(블록 버퍼를 잠깐 빌림 — 블록 길이 ≥ 8)
        for (let k = 0; k < 8; k++) { const line = st.lines[k], y = line[st.idx[k]]!; st.lp[k] = y * (1 - damp) + st.lp[k] * damp; outs[k] = st.lp[k] * gains[k]; sum += outs[k]! }
        const h = (2 / 8) * sum
        let wl = 0, wr = 0
        for (let k = 0; k < 8; k++) { const line = st.lines[k]; line[st.idx[k]] = outs[k]! - h + px * 0.35; st.idx[k] = (st.idx[k] + 1) % st.lens[k]; if (k & 1) wr += outs[k]!; else wl += outs[k]! }
        const wetL = el * 0.3 + wl * 0.5, wetR = er * 0.3 + wr * 0.5
        L[i] = L[i]! * (1 - mix) + wetL * mix; R[i] = R[i]! * (1 - mix) + wetR * mix
      }
    }
  }

  // ------------------------------------------------------------ 그리기
  /** 바이패스한 딜레이·리버브: 새 입력은 넣지 않고(0) 남은 꼬리(wet × mix)만 원래 소리에 더함 */
  function tailOnly(m: Mod, L: Float32Array, R: Float32Array, o: number, n: number) {
    for (let i = o; i < o + n; i++) { bypL[i] = L[i]!; bypR[i] = R[i]!; L[i] = 0; R[i] = 0 }
    renderFx(m, L, R, o, n)
    for (let i = o; i < o + n; i++) { L[i] = L[i]! + bypL[i]!; R[i] = R[i]! + bypR[i]! }
  }
  const rackTr = { beat0: 0, dBeat: 0, bpm: 120, frame0: 0 }
  function renderSpan(o: number, n: number) {
    for (const t of tracks) {
      const L = t.L, R = t.R
      if (t.rack) { const f0 = frame + o, beat0 = seg.tick / PPQ + ((f0 - seg.frame) * bpm) / (60 * SR); rackTr.beat0 = beat0; rackTr.dBeat = bpm / (60 * SR); rackTr.bpm = bpm; rackTr.frame0 = f0; RK.process(t.rack, L, R, o, n, rackTr); continue }
      for (let i = o; i < o + n; i++) { L[i] = 0; R[i] = 0 }
      if (t.inst) renderInst(t.inst, L, R, o, n)
      for (const m of t.mods) {
        if (m.type !== 'filter' && m.type !== 'vca' && m.type !== 'drive' && m.type !== 'delay' && m.type !== 'reverb') continue
        if (!m.bypass) { renderFx(m, L, R, o, n); continue }
        if (m.type === 'delay' || m.type === 'reverb') tailOnly(m, L, R, o, n) // 바이패스: 입력은 그대로 지나고, 이미 들어간 꼬리는 끝까지(뮤트와 다름)
      }
    }
  }
  /**
   * 조절 신호·믹서·리턴·마스터는 **절대 프레임 격자(MOD_GRID)** 덩어리로 돈다(MUSIC-PRO 1): 처리기 블록 크기(64·128·256·renderQuantumSize)나
   * 오프라인 블록이 달라도 같은 프레임에서 같은 계산 → 실시간 = WAV가 비트 같음. 음 켜기·락은 그 안에서 샘플 정확(구간 쪼개기).
   */
  function process(outL: Float32Array, outR: Float32Array, n: number, nowFrame?: number) {
    if (typeof nowFrame === 'number') frame = nowFrame
    ensure(Math.max(n, 8))
    let c = 0
    while (c < n) {
      let ph = (frame + c) % MOD_GRID; if (ph < 0) ph += MOD_GRID
      const k = Math.min(n - c, MOD_GRID - ph)
      chunk(outL, outR, c, k, ph === 0, ph + k === MOD_GRID)
      c += k
    }
    frame += n
  }
  /** gridStart: 이 덩어리가 격자 칸 처음(여기서만 조절 신호를 한 칸만큼 갱신) · gridEnd: 칸 끝(트랙 피크를 팔로워에 넘김) — 처리기 블록 경계로 칸이 쪼개져도 같은 계산 */
  function chunk(outL: Float32Array, outR: Float32Array, c: number, k: number, gridStart: boolean, gridEnd: boolean) {
    const end = c + k
    if (gridStart) modBlock(frame + c, MOD_GRID)
    let o = c, qh = 0
    while (o < end) {
      // 이 덩어리 안에서 다음 이벤트까지 그리기
      let until = end
      spanLeft = MOD_GRID - (((frame + o) % MOD_GRID) + MOD_GRID) % MOD_GRID // 락 램프가 이 프레임부터 칸 끝까지
      while (qh < q.length && q[qh]!.f < frame + o + 1) { const e = q[qh++]!; curFrame = frame + o; apply(e, e.f < frame) }
      if (qh < q.length) { const nf = q[qh]!.f - frame; if (nf < end) until = Math.max(o + 1, nf) }
      renderSpan(o, until - o)
      o = until
    }
    // 꺼낸 이벤트를 한 번에 앞으로 당김(shift를 이벤트마다 하지 않음 — 배열 크기만 줄어듦, 새로 만들지 않음)
    if (qh > 0) { q.copyWithin(0, qh); q.length -= qh; qh = 0 }
    // 믹서 → 센드 → 리턴 → 마스터
    for (let i = c; i < end; i++) { busL[i] = 0; busR[i] = 0; sendL[i] = 0; sendR[i] = 0 }
    for (const t of tracks) {
      const target = t.audible ? t.gain : 0, gl = Math.min(1, 1 - t.pan), gr = Math.min(1, 1 + t.pan), sc = 1 - Math.exp(-1 / (0.005 * SR))
      let pk = gridStart ? 0 : t.pkGrid
      for (let i = c; i < end; i++) {
        t.gainCur += (target - t.gainCur) * sc
        const l = t.L[i]! * t.gainCur * gl, r = t.R[i]! * t.gainCur * gr
        busL[i] = busL[i]! + l; busR[i] = busR[i]! + r
        sendL[i] = sendL[i]! + l * t.send; sendR[i] = sendR[i]! + r * t.send
        const a = Math.abs(l) > Math.abs(r) ? Math.abs(l) : Math.abs(r); if (a > pk) pk = a
      }
      t.pkGrid = pk; if (gridEnd) t.peakPrev = pk; if (pk > t.peak) t.peak = pk
    }
    for (const m of ret) {
      if (!m.bypass) renderFx(m, sendL, sendR, c, k)
      else if (m.type === 'delay' || m.type === 'reverb') tailOnly(m, sendL, sendR, c, k)
    }
    for (let i = c; i < end; i++) {
      let l = (busL[i]! + (ret.length ? sendL[i]! * retLevel : 0)) * master, r = (busR[i]! + (ret.length ? sendR[i]! * retLevel : 0)) * master
      if (!Number.isFinite(l)) l = 0; if (!Number.isFinite(r)) r = 0
      if (MS) { MS.step(l, r); outL[i] = MS.io.l; outR[i] = MS.io.r; continue }
      outL[i] = lim(l); outR[i] = lim(r)
    }
  }
  /** 마스터 뒤 부드러운 한계(0.8부터 1.0으로 접힘) — 넘친 샘플 수를 셈. 샘플마다 클로저를 만들지 않게 밖에 둠 */
  function lim(x: number) { const a = Math.abs(x); if (a <= 0.8) return x; stats.clipped++; return Math.sign(x) * (0.8 + 0.2 * Math.tanh((a - 0.8) / 0.2)) }
  function setSample(id: string, rate: number, ch: Float32Array[]) { const s = { rate, ch, len: ch[0]?.length ?? 0 }; samples.set(id, s); if (RK) for (const t of tracks) if (t.rack) RK.refreshSample(t.rack, id, s) }
  function dropSample(id: string) { samples.delete(id) }
  function report() {
    const r = { kind: 'report', epoch, frame, ...stats, queued: q.length, voices: 0, meters: tracks.map((t) => { const p = t.peak; t.peak = 0; return [t.id, p] }), applied: Array.from(appliedBuf.subarray(0, appliedN)), missedLog: Array.from(missedBuf.subarray(0, missedN)) }
    let voices = 0
    for (const t of tracks) { for (const m of t.mods) for (const v of m.voices) if (v.on) voices++; if (t.rack) voices += RK.active(t.rack) }
    r.voices = voices
    if (probeT >= 0 && tracks[probeT] && tracks[probeT]!.rack) (r as any).probe = RK.readProbe(tracks[probeT]!.rack)
    if (MS) { const m = MS.read(); (r as any).clipped = m.clipped; (r as any).master = m }
    appliedN = 0; missedN = 0
    return r
  }
  let probeT = -1
  function setProbe(trackId: string, p: { m: number; side: number; port: number } | null) { probeT = -1; for (const t of tracks) if (t.rack) RK.setProbe(t.rack, null); const t = tracks.find((x) => x.id === trackId); if (t && t.rack && p) { probeT = t.slot; RK.setProbe(t.rack, p) } }
  function probeOf(trackId: string) { const t = tracks.find((x) => x.id === trackId); return t && t.rack ? RK.readProbe(t.rack) : [] }
  function rackParam(trackId: string, moduleId: string, name: string) { const t = tracks.find((x) => x.id === trackId); return t && t.rack ? RK.paramOf(t.rack, moduleId, name) : NaN }
  function activeVoices(trackId?: string) { let c = 0; for (const t of tracks) if (!trackId || t.id === trackId) { for (const m of t.mods) for (const v of m.voices) if (v.on) c++; if (t.rack) c += RK.active(t.rack) } return c }
  function paramOf(trackId: string, moduleId: string, name: string) { const t = tracks.find((x) => x.id === trackId); const m = t?.mods.find((x) => x.id === moduleId); return m ? P(m, name) : NaN }
  void rng
  function prepare(n: number) { ensure(Math.max(n | 0, 8)) }
  return { graph, events, cancel, stop, process, prepare, get latency() { return MS ? MS.latency : 0 }, get truePeakAll() { return MS ? MS.truePeakAll : 0 }, get bufferGrows() { return bufferGrows }, setSample, dropSample, report, activeVoices, paramOf, setProbe, probeOf, rackParam, epoch, get frame() { return frame }, set frame(f: number) { frame = f } }
}
export type MusicDsp = ReturnType<typeof musicDsp>
