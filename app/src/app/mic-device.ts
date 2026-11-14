/**
 * MIC-INPUT-01: 마이크 들어오는 길 — loop/mic-input.ts의 장부(micInputs.receive)로 **숫자만** 보낸다.
 *  - 진짜 마이크: `getUserMedia({ audio })` — **사람이 "마이크 켜기"를 누를 때만** 요청한다(자동으로 열지 않음). 끄면 장치를 놓고(트랙 stop) 값을 지운다.
 *  - 원본 소리: 스피커로 내보내지 않고(destination에 잇지 않음), 녹음하지 않고(MediaRecorder 없음), 파일·네트워크·다리(IPC)로 보내지 않는다.
 *    **메모리 안에서만** 분석한다 — 분석 버퍼 하나(매번 덮어씀)에서 세기·음높이 숫자 둘을 뽑아 장부에 넣는 것이 전부다.
 *  - 마이크는 화면(구조·결과)을 오가도 켜져 있다(작품을 움직이는 입력이라서) — 그래서 켜져 있는 동안 어느 화면에서나 보이는 표시(MicBadge)와 끄기 단추를 둔다. 창이 닫히면 놓는다.
 *  - 가짜(시험): 주소에 `?fakeMic=1`이 있을 때만 `window.cwFakeMic.push(세기, 음높이|null)`가 생긴다. 'fake'로 표시되어 노드 이름에 "가짜 마이크(시험)".
 */
import { detectPitch, micInputs, rms } from '../loop/mic-input.ts'

const HZ = 20 // 초당 분석 횟수
let stream: MediaStream | null = null
let ctx: AudioContext | null = null
let timer: number | undefined
let fakeOn = false
const subs = new Set<() => void>()
const tell = () => subs.forEach((f) => f())

/** 켜는 중인 요청(권한 창이 떠 있는 동안) — 두 번 눌러도 요청은 하나 */
let pending: Promise<{ ok: true } | { ok: false; reason: string }> | null = null
/** 끄기를 누를 때마다 올라감 — 그 전에 시작한 켜기는 끝나자마자 장치를 놓는다(끈 뒤에 뒤늦게 켜지지 않게) */
let generation = 0

export const micDevice = {
  get supported() { return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia },
  get on() { return stream !== null },
  get fake() { return fakeOn },
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
  /** 마이크 켜기(사람이 누를 때). 운영체제·실행본이 막으면 이유를 돌려준다 */
  connect(): Promise<{ ok: true } | { ok: false; reason: string }> {
    if (stream) return Promise.resolve({ ok: true })
    if (pending) return pending // 독립 검토 #2: 켜는 중에 또 누르면 같은 요청을 기다린다(장치·타이머가 둘 생기지 않게)
    if (!this.supported) return Promise.resolve({ ok: false, reason: '이 화면은 마이크를 지원하지 않아요' })
    const mine = generation
    const run = async (): Promise<{ ok: true } | { ok: false; reason: string }> => {
      let s: MediaStream | null = null, c: AudioContext | null = null
      try {
        s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false })
        if (mine !== generation) { s.getTracks().forEach((t) => t.stop()); return { ok: false, reason: '켜는 중에 껐어요' } }
        c = new AudioContext()
        const analyser = c.createAnalyser(), rate = c.sampleRate
        analyser.fftSize = 2048
        c.createMediaStreamSource(s).connect(analyser) // 분석기까지만 — 스피커(destination)에는 잇지 않는다
        const buf = new Float32Array(analyser.fftSize)
        stream = s; ctx = c
        timer = window.setInterval(() => {
          analyser.getFloatTimeDomainData(buf) // 같은 버퍼를 매번 덮어씀 — 소리 표본은 메모리의 이 버퍼 말고 어디에도 두지 않는다
          micInputs.receive('level', rms(buf), 'device')
          const hz = detectPitch(buf, rate)
          if (hz !== null) micInputs.receive('pitch', hz, 'device')
        }, 1000 / HZ)
        tell()
        return { ok: true }
      } catch (e) {
        // 독립 검토 #2: 장치는 열렸는데 그 뒤(AudioContext·잇기)에서 실패하면 연 장치를 반드시 놓는다
        s?.getTracks().forEach((t) => t.stop())
        void c?.close().catch(() => undefined)
        const name = e instanceof Error ? e.name : ''
        return { ok: false, reason: name === 'NotAllowedError' ? '마이크를 쓸 수 없어요 — 운영체제의 마이크 권한(개인 정보 설정)을 확인해 주세요' : name === 'NotFoundError' ? '마이크 장치가 없어요' : `마이크를 켜지 못했어요: ${e instanceof Error ? e.message : String(e)}` }
      }
    }
    pending = run().finally(() => { pending = null })
    return pending
  },
  /** 마이크 끄기: 장치를 놓고 값을 지운다(켜는 중이었다면 그 요청도 끝나는 대로 놓는다) */
  stop() {
    generation++
    if (timer !== undefined) { window.clearInterval(timer); timer = undefined }
    stream?.getTracks().forEach((t) => t.stop()); stream = null
    void ctx?.close().catch(() => undefined); ctx = null
    micInputs.clear(); tell()
  },
}
// 화면이 닫히거나 떠날 때 장치를 놓는다(독립 검토 #2 — 창을 닫아도 장치가 남지 않게)
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => { if (stream || pending) micDevice.stop() })

/** 시험용 가짜 마이크 — `?fakeMic=1`일 때만 */
export function installFakeMic(): void {
  if (typeof window === 'undefined' || !new URLSearchParams(window.location.search).has('fakeMic')) return
  fakeOn = true
  ;(window as unknown as { cwFakeMic: { push(level: number, pitch: number | null): void; stop(): void } }).cwFakeMic = {
    push(level, pitch) { micInputs.receive('level', level, 'fake'); if (pitch !== null) micInputs.receive('pitch', pitch, 'fake') },
    stop() { micInputs.clear() },
  }
}
