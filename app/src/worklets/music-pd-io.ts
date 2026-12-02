/**
 * RUE P1-io(Pd 통합 엔진 계획 §8 — Pd 오디오 입력·다채널): 음악 엔진(music-dsp) 안에서 트랙 소리를 Pd [adc~]로 모으고, Pd [dac~] 3번 채널부터를 둘 칸.
 * music-dsp.ts는 크기 상한 때문에 몇 줄만 부른다(graph → plan · 칸이 커질 때 size · 트랙마다 x · 구간 끝 capture).
 *
 * 원천 채널(트랙 순번 t · 채널 c): c 0 = 그 트랙 L · 1 = R(**효과 줄 지난 뒤 · 음량·팬 앞** — 믹서가 읽는 그 칸) · c 2.. = Pd 트랙의 [dac~ 3..](효과 줄을 지나지 않음).
 * 모으는 때: 구간(span)마다 **모든 트랙이 다 그린 뒤** 한 번 — 그래서 트랙 차례·고리(A ↔ B)·자기 되먹임과 무관하게 같은 값.
 * 칸 자리 = 절대 프레임 % 64. 입력이 있는 Pd 트랙은 블록을 절대 64 격자에 맞춰 그리고(pd-kernel process), 블록 B를 그릴 때 [B − 64, B)에 모은 입력을 쓴다
 *   → 입력 표본 f는 출력 f + 64에 나옴(지연 정확히 64표본 = Pd 블록 하나). 구간은 조절 격자(32)를 넘지 않으므로 64 경계는 늘 구간 처음 — 그 앞 프레임은 모두 모여 있다.
 * 처리기 블록 크기(128·256·WAV 4096)와 무관 → 실시간 = WAV(같은 커널). 소리 스레드에서 할당 없음(칸은 plan·size에서만 — 작품·블록 크기가 바뀔 때).
 * RUE P1.5: 원천 t = −2 = 앱 그래프 소리(FmVoice 섞기 · 음량 앞) — 공용 AudioContext 하나가 된 뒤 처리기 입력으로 옴(app()). 실시간에만 있다(WAV·시험은 0 — 재현 불가 입력, 화면에 알림).
 * D3: 원천 t = −3 = 마이크 실시간(처리기 둘째 입력 — 공용 AudioContext의 마이크 버스 · 권한·Live일 때만 이어짐, WAV·시험은 0) ·
 *     t = −4 = Capture 녹음 자산(작품 자산 PCM — 박 자리로 읽음: 표본 = (박 − 녹음 시작 박)·60/bpm·SR → 실시간 = WAV 같은 계산).
 */
// oxlint-disable no-explicit-any
const BLOCK = 64
/** getSample: 작품 자산 PCM(music-dsp samples — 없으면 null) */
export function pdIo(getSample: (id: string) => { ch: Float32Array[]; len: number } | null = () => null, beatAt: (frame: number) => number = () => 0, beatStep: () => number = () => 0) {
  let len = 128
  /** Pd 트랙 상태(rack) → [dac~ 3..] 칸(트랙 L/R와 같은 자리·길이) */
  const xs = new Map<any, Float32Array[]>()
  const isPd = (r: any) => !!r && r.engine === 'pd'
  /** RUE P1.5: 이 처리기 호출의 입력(앱 그래프 소리 — 같은 AudioContext의 FmVoice 섞기). 트랙 L/R와 같은 자리(o+i). 없으면 null → 0(WAV·시험 · 입력이 안 이어짐) */
  let appL: Float32Array | null = null, appR: Float32Array | null = null, micL: Float32Array | null = null, micR: Float32Array | null = null
  const alloc = (r: any) => { const k = (r.nout | 0) - 2, a: Float32Array[] = []; for (let c = 0; c < k; c++) a.push(new Float32Array(len)); return a }
  return {
    /** 작품이 바뀜(graph — 메시지 처리, 그리기 밖): 출력이 2보다 많은 Pd 트랙마다 칸. n = 지금 블록 칸 길이 */
    plan(tracks: { rack: any }[], n: number) {
      len = n; const old = new Map(xs); xs.clear()
      for (const t of tracks) if (isPd(t.rack) && t.rack.nout > 2) { const a = old.get(t.rack); xs.set(t.rack, a && a.length === t.rack.nout - 2 && a[0]!.length === len ? a : alloc(t.rack)) }
    },
    /** RUE P1.5: 처리기가 process 처음에 부름(cw-music — 플랫폼이 준 입력 배열 그대로, 복사 없음 · 할당 없음) */
    app(L: Float32Array | null, R: Float32Array | null) { appL = L; appR = R ?? L },
    /** D3: 처리기 둘째 입력(마이크 실시간 — 권한·Live일 때만 이어짐) */
    mic(L: Float32Array | null, R: Float32Array | null) { micL = L; micR = R ?? L },
    /** 블록 칸이 커짐(music-dsp ensure) */
    size(n: number) { len = n; for (const r of xs.keys()) xs.set(r, alloc(r)) },
    /** 그 트랙 Pd의 [dac~ 3..] 칸(없으면 null) — 할당 없음 */
    x(r: any): Float32Array[] | null { return isPd(r) ? xs.get(r) ?? null : null },
    /** 구간 [o, o+n)(절대 프레임 f0부터)을 모든 트랙이 다 그린 뒤: 입력이 있는 Pd 트랙마다 원천 채널을 입력 블록 칸(절대 프레임 % 64)에. 원천이 없으면 0 */
    capture(tracks: { rack: any; L: Float32Array; R: Float32Array }[], o: number, n: number, f0: number) {
      for (const t of tracks) {
        const r = t.rack
        if (!isPd(r) || !r.nin) continue
        const nin = r.nin, inb = r.inb as Float32Array
        for (let k = 0; k < nin; k++) {
          const s = r.ins[k], st = s && s.t >= 0 ? tracks[s.t] : undefined
          if (s && s.t === -4) { // D3 Capture 녹음 자산: 박 자리로(실시간 = WAV)
            const rc = r.rec, smp = rc ? getSample(rc.id) : null, ch = smp ? smp.ch[Math.min(s.c, smp.ch.length - 1)] : null
            const dBeat = rc ? beatStep() : 0, at0 = rc && dBeat > 0 ? Math.round((beatAt(f0) - rc.beat0) / dBeat) : 0 // 녹음 시작 박부터 지금 템포로 흐른 프레임(ASSUMPTION D3-REC-TEMPO: 녹음 뒤 템포가 바뀌면 자리가 그 템포를 따름)
            for (let i = 0; i < n; i++) { const j = at0 + i; inb[((f0 + i) % BLOCK) * nin + k] = ch && j >= 0 && j < smp!.len ? ch[j]! : 0 }
            continue
          }
          const buf = s && s.t === -2 ? (s.c === 1 ? appR : s.c === 0 ? appL : null) : s && s.t === -3 ? (s.c === 1 ? micR : s.c === 0 ? micL : null) : !st ? null : s.c === 0 ? st.L : s.c === 1 ? st.R : (xs.get(st.rack)?.[s.c - 2] ?? null) // t −2 = 앱 그래프 소리(P1.5) · −3 = 마이크 실시간(D3)
          for (let i = 0; i < n; i++) inb[((f0 + i) % BLOCK) * nin + k] = buf && o + i < buf.length ? buf[o + i]! : 0
        }
      }
    },
  }
}
