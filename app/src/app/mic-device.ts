/**
 * MIC-INPUT-01: 마이크 들어오는 길 — loop/mic-input.ts의 장부(micInputs.receive)로 **숫자만** 보낸다.
 *  - 진짜 마이크: `getUserMedia({ audio })` — **사람이 "마이크 켜기"를 누를 때만** 요청한다(자동으로 열지 않음). 끄면 장치를 놓고(트랙 stop) 값을 지운다.
 *  - 원본 소리: 스피커로 내보내지 않고(destination에 잇지 않음), 녹음하지 않고(MediaRecorder 없음), 파일·네트워크·다리(IPC)로 보내지 않는다.
 *    분석 버퍼 하나(매번 덮어씀)에서 세기·음높이 숫자 둘을 뽑아 장부에 넣는 것이 전부다.
 *  - 가짜(시험): 주소에 `?fakeMic=1`이 있을 때만 `window.cwFakeMic.push(세기, 음높이|null)`가 생긴다. 'fake'로 표시되어 노드 이름에 "가짜 마이크(시험)".
 */
import { detectPitch, micInputs, rms } from '../loop/mic-input.ts'

const HZ = 20 // 초당 분석 횟수
type Track = { stop(): void }
let stream: { getTracks(): Track[] } | null = null
let ctx: AudioContext | null = null
let timer: number | undefined
let fakeOn = false
const subs = new Set<() => void>()
const tell = () => subs.forEach((f) => f())

export const micDevice = {
  get supported() { return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia },
  get on() { return stream !== null },
  get fake() { return fakeOn },
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
  /** 마이크 켜기(사람이 누를 때). 운영체제·실행본이 막으면 이유를 돌려준다 */
  async connect(): Promise<{ ok: true } | { ok: false; reason: string }> {
    if (stream) return { ok: true }
    if (!this.supported) return { ok: false, reason: '이 화면은 마이크를 지원하지 않아요' }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false })
      const c = new AudioContext(), analyser = c.createAnalyser()
      analyser.fftSize = 2048
      c.createMediaStreamSource(s).connect(analyser) // 분석기까지만 — 스피커(destination)에는 잇지 않는다
      const buf = new Float32Array(analyser.fftSize)
      stream = s; ctx = c
      timer = window.setInterval(() => {
        analyser.getFloatTimeDomainData(buf) // 같은 버퍼를 매번 덮어씀 — 소리 표본은 여기 말고 어디에도 두지 않는다
        micInputs.receive('level', rms(buf), 'device')
        const hz = detectPitch(buf, c.sampleRate)
        if (hz !== null) micInputs.receive('pitch', hz, 'device')
      }, 1000 / HZ)
      tell()
      return { ok: true }
    } catch (e) {
      const name = e instanceof Error ? e.name : ''
      return { ok: false, reason: name === 'NotAllowedError' ? '마이크를 쓸 수 없어요 — 운영체제의 마이크 권한(개인 정보 설정)을 확인해 주세요' : name === 'NotFoundError' ? '마이크 장치가 없어요' : `마이크를 켜지 못했어요: ${e instanceof Error ? e.message : String(e)}` }
    }
  },
  /** 마이크 끄기: 장치를 놓고 값을 지운다 */
  stop() {
    if (timer !== undefined) { window.clearInterval(timer); timer = undefined }
    stream?.getTracks().forEach((t) => t.stop()); stream = null
    void ctx?.close().catch(() => undefined); ctx = null
    micInputs.clear(); tell()
  },
}

/** 시험용 가짜 마이크 — `?fakeMic=1`일 때만 */
export function installFakeMic(): void {
  if (typeof window === 'undefined' || !new URLSearchParams(window.location.search).has('fakeMic')) return
  fakeOn = true
  ;(window as unknown as { cwFakeMic: { push(level: number, pitch: number | null): void; stop(): void } }).cwFakeMic = {
    push(level, pitch) { micInputs.receive('level', level, 'fake'); if (pitch !== null) micInputs.receive('pitch', pitch, 'fake') },
    stop() { micInputs.clear() },
  }
}
