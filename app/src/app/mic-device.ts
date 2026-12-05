/**
 * MIC-INPUT-01(2026-11-12) → D3 개정(사용자 2026-12-02 17:26 "Feature·Live·Capture 허용. 모드별 명시적 권한 및 원음 외부 전송 금지" · 명세 D1-D9 D3).
 * 마이크 들어오는 길 하나 — 권한·켜짐은 **런타임만**(작품·실행 취소에 없음 → 다시 열기·Undo가 되살리지 않음). 작품에 남는 것은 모드·연결·Capture 녹음 자산뿐(model/music-mic.ts).
 *
 *  - 켜기(Feature 권한): 사람이 "마이크 켜기"를 누를 때만 `getUserMedia({ audio })`. 분석기 하나(매번 덮어쓰는 버퍼)에서 세기·음높이 **숫자만** 장부(loop/mic-input.ts)로 — 예전 그대로.
 *  - Live(따로 누르는 권한): 같은 장치를 앱 소리 장치(appAudio — 음악 처리기와 같은 AudioContext · 같은 표본 시계)의 **마이크 버스**에만 이음
 *    → 음악 처리기 둘째 입력 → 앱 안 Pd [adc~] 원천 '@mic'. 원음은 메모리 밖으로 나가지 않음(저장·파일·네트워크·다리 없음).
 *  - 모니터링(또 따로 누르는 권한): 허락 전에는 '@mic'이 바로·사이 트랙을 거쳐 닿는 트랙 모두 스피커로 안 감(처리기 graph의 audible — music-graph micFedTracks).
 *    마이크 소스는 스피커(destination)에 직접 잇지 않는다(늘).
 *  - Capture(사람이 누른 녹음만): 처리기가 둘째 입력(DSP 전)을 같은 프레임 시계로 받아 로컬 작품 자산(앱 관리 사본 — 데스크톱 userData/samples · 브라우저 IndexedDB)으로.
 *    녹음 시작 박을 함께 남겨 Pd 원천 '@mic-rec'이 실시간·WAV 같게 다시 냄.
 *  - 끄기: 장치(트랙 stop)·분석 타이머·소스·버스 잇기를 놓고, Live·모니터링 허락을 되돌리고, 값을 지움. 창이 닫히면 놓음.
 *  - 가짜(시험): `?fakeMic=1`이면 `window.cwFakeMic.push(세기, 음높이|null)` · Live 시험은 `cwFakeMic.live(소리 노드)`(가짜 장치를 같은 버스에).
 */
import { detectPitch, micInputs, rms } from '../loop/mic-input.ts'
import { appAudio, type SharedAudio } from './shared-audio.ts'
import { musicTransport } from './music-shared.ts'
import { MusicRecorder, musicRecorder, type Recording } from './music-record.ts'

const HZ = 20 // 초당 분석 횟수
let stream: MediaStream | null = null
let ctx: AudioContext | null = null
let src: AudioNode | null = null
let analyser: AnalyserNode | null = null
let timer: number | undefined
let fakeOn = false
let live = false
let monitor = false
let onClosed: (() => void) | null = null
/** D3-④(사용자 12-03 '코드로'): 장치가 끊겨(빠짐·바뀜·OS가 거둠) 꺼졌으면 그 까닭 — 사람이 다시 켜거나 닫을 때까지 보임 */
let lost: string | null = null
export const MIC_LOST_WHY = '마이크 장치가 끊겼어요(빠짐·바뀜) — 마이크를 껐어요. 다시 켜려면 마이크 켜기'
const subs = new Set<() => void>()
const tell = () => subs.forEach((f) => f())

/** 켜는 중인 요청(권한 창이 떠 있는 동안) — 두 번 눌러도 요청은 하나 */
let pending: Promise<{ ok: true } | { ok: false; reason: string }> | null = null
/** 끄기를 누를 때마다 올라감 — 그 전에 시작한 켜기는 끝나자마자 장치를 놓는다(끈 뒤에 뒤늦게 켜지지 않게) */
let generation = 0
let audio: SharedAudio = appAudio
/** D3 Capture 녹음(처리기 둘째 입력 — DSP 전) */
const capture = new MusicRecorder(musicTransport, 'mic')
/** D3 Q2: 사람이 누른 '녹음 멈추고 남기기'가 아닌 멈춤(마이크 끄기 · Live 닫힘 · 작품 모드 내려감)은 자산으로 만들지 않고 묻는다 — 남기기/버리기(버리면 파일도 안 생김) */
let keeper: ((r: Promise<Recording>) => void) | null = null
/** D3 M2: 따라가는 작품 모드(null = 따라가는 화면 없음 — 시험) */
let workMode: string | undefined | null = null
let ask: { seconds: number; keep(): void; drop(): void } | null = null
function holdCapture() {
  if (!capture.getView().on) return
  const seconds = capture.getView().seconds, p = capture.stop(), k = keeper
  keeper = null
  ask = { seconds, keep: () => { ask = null; k?.(p); tell() }, drop: () => { ask = null; void p.then((r) => { r.L.fill(0); r.R.fill(0) }); tell() } } // 버림: 메모리의 녹음을 0으로 덮고 놓음 — 저장소에는 아무것도 안 씀
}
// '들은 그대로' 녹음(마스터)은 Live 마이크가 스피커로 나가는 동안 막음 — 그 녹음은 마이크 소리를 파일로 남기게 됨(Live = 원음 저장 없음)
export const liveRecordGuard = () => (live && monitor ? 'Live 마이크 소리가 스피커로 나가는 동안은 "들은 그대로" 녹음을 하지 않아요(Live는 원음을 남기지 않음) — 남기려면 마이크 Capture 녹음을 쓰세요' : null)

musicRecorder.guard = liveRecordGuard

let wired: AudioNode | null = null // 지금 마이크 버스에 이어진 소스(없으면 null)
function wireLive() {
  if (wired && (wired !== src || !live)) { try { wired.disconnect(audio.micBus(ctx ?? wired.context as AudioContext)) } catch { /* 이미 끊김 */ } wired = null }
  if (live && src && ctx && !wired) { src.connect(audio.micBus(ctx)); wired = src }
}

export const micDevice = {
  get supported() { return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia },
  get on() { return stream !== null || (fakeOn && src !== null) },
  get fake() { return fakeOn },
  /** D3: Live 길(원음 → 앱 안 Pd '@mic')이 열렸나 · 모니터링 허락 · Capture 녹음 중 */
  get live() { return live },
  get monitor() { return monitor },
  /** 시험·진단: 마이크 버스(음악 처리기 둘째 입력)에 이어졌나 */
  get routed() { return wired !== null },
  get capturing() { return capture.getView().on },
  get captureSeconds() { return capture.getView().seconds },
  /** D3-④: 장치가 끊겨 꺼졌으면 그 까닭(아니면 null) */
  get lost() { return lost },
  dismissLost() { if (lost) { lost = null; tell() } },
  subscribe(f: () => void) { subs.add(f); const u = capture.subscribe(f); return () => { subs.delete(f); u() } },
  /** 시험: 소리 장치를 바꿈 */
  useAudio(a: SharedAudio) { audio = a },
  /** 마이크 켜기(사람이 누를 때 — Feature 권한). 운영체제·실행본이 막으면 이유를 돌려준다 */
  connect(): Promise<{ ok: true } | { ok: false; reason: string }> {
    if (stream) return Promise.resolve({ ok: true })
    if (pending) return pending // 독립 검토 #2: 켜는 중에 또 누르면 같은 요청을 기다린다(장치·타이머가 둘 생기지 않게)
    if (!this.supported) return Promise.resolve({ ok: false, reason: '이 화면은 마이크를 지원하지 않아요' })
    const mine = generation
    const run = async (): Promise<{ ok: true } | { ok: false; reason: string }> => {
      let s: MediaStream | null = null
      try {
        s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false })
        if (mine !== generation) { s.getTracks().forEach((t) => t.stop()); return { ok: false, reason: '켜는 중에 껐어요' } }
        attach(audio.context(), (c) => c.createMediaStreamSource(s!))
        stream = s; lost = null
        // D3-④: 장치가 끊기면(track 'ended' — 사람이 끈 stop()에는 안 옴) 놓고 까닭을 남김(Live·모니터링·녹음은 stop()이 늘 하던 대로 닫고 묻기)
        const gone = () => { if (stream !== s) return; micDevice.stop(); lost = MIC_LOST_WHY; tell() }
        for (const t of s.getTracks()) (t as MediaStreamTrack).addEventListener?.('ended', gone)
        tell()
        return { ok: true }
      } catch (e) {
        // 독립 검토 #2: 장치는 열렸는데 그 뒤(잇기)에서 실패하면 연 장치를 반드시 놓는다
        s?.getTracks().forEach((t) => t.stop()); detach()
        const name = e instanceof Error ? e.name : ''
        return { ok: false, reason: name === 'NotAllowedError' ? '마이크를 쓸 수 없어요 — 운영체제의 마이크 권한(개인 정보 설정)을 확인해 주세요' : name === 'NotFoundError' ? '마이크 장치가 없어요' : `마이크를 켜지 못했어요: ${e instanceof Error ? e.message : String(e)}` }
      }
    }
    pending = run().finally(() => { pending = null })
    return pending
  },
  /** D3 Live 길 열기/닫기(사람이 누를 때만 — 켜진 마이크가 있어야). 닫으면 모니터링 허락도 되돌림 */
  setLive(on: boolean): { ok: true } | { ok: false; reason: string } {
    if (on && !this.on) return { ok: false, reason: '먼저 마이크를 켜세요(권한)' }
    if (on && workMode !== null && workMode !== 'live' && workMode !== 'capture') return { ok: false, reason: '작품의 마이크 모드가 Live·Capture일 때만 Live 길을 열어요' }
    live = on && this.on
    if (!live) { this.setMonitor(false); holdCapture() }
    wireLive(); tell()
    return { ok: true }
  },
  /** D3 모니터링 허락(사람이 누를 때만 — Live가 열려 있어야). 허락 전에는 마이크가 닿는 트랙은 스피커로 안 감 */
  setMonitor(on: boolean): { ok: true } | { ok: false; reason: string } {
    if (on && !live) return { ok: false, reason: '먼저 Live를 여세요' }
    monitor = on && live
    musicTransport.setMicMonitor(monitor); tell()
    return { ok: true }
  },
  /** D3 Capture 녹음 시작(사람이 누를 때만 — Live·재생 중). 끝나면 onDone으로 녹음(DSP 전 · 시작 박) */
  startCapture(onDone: (r: Promise<Recording>) => void): { ok: true } | { ok: false; reason: string } {
    if (!live) return { ok: false, reason: 'Capture는 Live 길이 열린 마이크만 녹음해요 — 먼저 마이크 켜기 → Live' }
    const r = capture.start(onDone) // 재생이 멈춰 끝난 녹음은 예전대로 onDone(남김)
    if (r === 'started') keeper = onDone
    if (r === 'not-playing') return { ok: false, reason: '재생 중에 녹음해요(시작 박을 작품 시계에 맞춤) — 먼저 재생' }
    if (r === 'busy') return { ok: false, reason: '"들은 그대로" 녹음이 처리기 녹음 칸을 쓰는 중이에요 — 그것을 멈춘 뒤' }
    if (r === 'blocked') return { ok: false, reason: capture.blockedWhy }
    return { ok: true }
  },
  stopCapture(): Promise<Recording> { keeper = null; return capture.stop() },
  /** D3 Q2: 묻는 중인 녹음(남기기/버리기) — 없으면 null */
  get captureAsk() { return ask },
  /** D3 M2: 작품의 마이크 모드가 바뀌면(실행 취소·후보 채택·AI 편집 — 단추를 거치지 않아도) 런타임 길을 그 모드에 맞춰 닫는다. 넓히는 쪽(열기)은 하지 않음 */
  followMode(mode: string | undefined | null) {
    workMode = mode
    if (mode !== 'live' && mode !== 'capture') { if (live) this.setLive(false) } else if (mode !== 'capture' && capture.getView().on) { holdCapture(); tell() }
  },
  /** 마이크 끄기: 장치를 놓고 값을 지운다(켜는 중이었다면 그 요청도 끝나는 대로 놓는다) · Live·모니터링 되돌림 · 녹음 중이면 멈춤(받은 데까지는 부르는 쪽이 받음) */
  stop() {
    generation++
    holdCapture()
    live = false; if (monitor) { monitor = false; musicTransport.setMicMonitor(false) }
    stream?.getTracks().forEach((t) => t.stop()); stream = null
    detach()
    micInputs.clear(); tell()
  },
  /** 시험·진단: 지금 메모리에 마이크 소리를 들고 있는 것(분석 버퍼 하나 · 녹음 조각) — 끈 뒤에는 0이어야(D3-T08) */
  held() { return { stream: stream !== null, source: src !== null, analyser: analyser !== null, timer: timer !== undefined, routed: wired !== null, live, monitor, capturing: capture.getView().on, asking: ask !== null } },
}

/** 소스 하나 → 분석기(숫자) · Live면 마이크 버스. 장치를 잃으면(컨텍스트 닫힘) 놓음 */
function attach(c: AudioContext, make: (c: AudioContext) => AudioNode) {
  ctx = c; audio.hold('mic', true)
  const a = c.createAnalyser(), rate = c.sampleRate
  a.fftSize = 2048
  const s = make(c)
  s.connect(a) // 분석기까지만 — 스피커(destination)에는 잇지 않는다(D3-T04 직접 길)
  const buf = new Float32Array(a.fftSize)
  src = s; analyser = a
  timer = window.setInterval(() => {
    a.getFloatTimeDomainData(buf) // 같은 버퍼를 매번 덮어씀 — 소리 표본은 메모리의 이 버퍼 말고 어디에도 두지 않는다
    micInputs.receive('level', rms(buf), fakeOn ? 'fake' : 'device')
    const hz = detectPitch(buf, rate)
    if (hz !== null) micInputs.receive('pitch', hz, fakeOn ? 'fake' : 'device')
  }, 1000 / HZ)
  onClosed = () => { if (c.state === 'closed') micDevice.stop() }
  c.addEventListener?.('statechange', onClosed)
  wireLive()
}
function detach() {
  live = false; wireLive()
  if (timer !== undefined) { window.clearInterval(timer); timer = undefined }
  try { src?.disconnect() } catch { /* 이미 끊김 */ }
  try { analyser?.disconnect() } catch { /* 이미 끊김 */ }
  if (ctx && onClosed) ctx.removeEventListener?.('statechange', onClosed)
  src = null; analyser = null; onClosed = null; ctx = null
  audio.hold('mic', false)
}
// 화면이 닫히거나 떠날 때 장치를 놓는다(독립 검토 #2 — 창을 닫아도 장치가 남지 않게)
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => { if (stream || pending || src) micDevice.stop() })

/** 시험용 가짜 마이크 — `?fakeMic=1`일 때만 */
export function installFakeMic(): void {
  if (typeof window === 'undefined' || !new URLSearchParams(window.location.search).has('fakeMic')) return
  fakeOn = true
  ;(window as unknown as { cwFakeMic: { push(level: number, pitch: number | null): void; stop(): void; live(make: (c: AudioContext) => AudioNode): void } }).cwFakeMic = {
    push(level, pitch) { micInputs.receive('level', level, 'fake'); if (pitch !== null) micInputs.receive('pitch', pitch, 'fake') },
    stop() { micDevice.stop() },
    /** D3 시험: 가짜 소리 장치(예 OscillatorNode)를 진짜 마이크와 같은 자리에(분석기 · Live면 마이크 버스) */
    live(make) { if (src) return; attach(audio.context(), make); tell() },
  }
}
