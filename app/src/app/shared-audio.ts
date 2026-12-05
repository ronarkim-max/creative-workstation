/**
 * RUE P1.5(RUE-05 "AudioContext·오디오 엔진을 통합하고 공통 표본 시계"): 앱이 스피커로 내는 소리 장치 = **AudioContext 하나**.
 * 그래프 소리(FmVoice · audio-engine.ts)와 음악(MusicTransport · music-transport.ts)이 같은 컨텍스트를 쓴다
 *   → 두 엔진의 'audio' 시계(currentTime·표본 번호)가 같은 시계(전에는 서로 다른 AudioContext라 짝 관측 없이는 맞출 수 없었음).
 * 규칙:
 *  - 만드는 때: 처음 쓰는 엔진이 부를 때(사람의 켜기·재생 뒤 — 자동 재생 규칙 그대로). 닫히면 다음에 새로 만듦(세대 +1).
 *  - 쉬게 하기(suspend)는 **아무 엔진도 쓰지 않을 때만**(hold) — 그래프 소리를 꺼도 재생 중인 음악은 멈추지 않음(전에는 각자 장치라 문제없던 것).
 *  - 닫기(장치 바꾸기·잃음)는 둘에게 함께: 각 엔진은 statechange 'closed'를 addEventListener로 듣는다(서로의 onstatechange를 덮지 않게).
 *  - 앱 그래프 소리 버스(bus): FmVoice 섞기(음량 앞)를 음악 처리기 입력에 잇는 한 갈래 — Pd [adc~] 원천 '@app'(RUE P1-io에서 미룬 길).
 *    소리를 스피커로 한 번 더 내지 않음(처리기는 입력을 Pd가 [dac~]로 내보낼 때만 씀).
 * 시험·WAV(OfflineAudioContext)는 엔진에 직접 컨텍스트를 넘겨 이 공용 길을 쓰지 않는다(예전 그대로).
 * D3: 마이크(mic-device)도 이 장치 하나 — 분석기와 마이크 버스(micBus → 음악 처리기 둘째 입력)가 같은 표본 시계.
 * 범위 밖: COOP/COEP·로드 방식·SAB/wasm threads(RUE-09 별도 승인) · 버전 비교 듣기(version-tree abCtx).
 */
export interface SharedAudio {
  /** 지금 컨텍스트(없거나 닫혔으면 새로) */
  context(): AudioContext
  /** 닫히지 않은 지금 컨텍스트(없으면 null — 만들지 않음) */
  current(): AudioContext | null
  /** 몇 번째 컨텍스트인가(새로 만들 때마다 +1 · 아직 없으면 0) */
  readonly generation: number
  /** 이 엔진이 소리를 쓰는 중(on) / 안 씀 */
  hold(who: string, on: boolean): void
  /** who 말고 다른 엔진이 쓰는 중인가 — true면 suspend하지 않음 */
  othersHold(who: string): boolean
  /** 앱 그래프 소리 버스(그 컨텍스트에 하나) */
  bus(ctx: BaseAudioContext): GainNode
  /** D3: 마이크 실시간 버스(그 컨텍스트에 하나) — 음악 처리기 둘째 입력에만 이어짐(스피커에는 잇지 않음) · Pd 원천 '@mic' */
  micBus(ctx: BaseAudioContext): GainNode
  /** BAND-LINK-01: 스피커로 나가는 소리 전체를 재는 분석기(그 컨텍스트에 하나 — 두 엔진의 리미터 뒤가 이어짐 · 소리 길은 그대로) */
  meter(ctx: BaseAudioContext): AnalyserNode
  /** 장치를 닫음(둘 다 잃음 — 다음 사용 때 새 세대) */
  close(): Promise<void>
}

export function sharedAudio(make: () => AudioContext = () => new AudioContext({ latencyHint: 'interactive' })): SharedAudio {
  let ctx: AudioContext | null = null, bus: GainNode | null = null, mic: GainNode | null = null, meter: AnalyserNode | null = null, gen = 0
  const held = new Set<string>()
  const live = () => (ctx && ctx.state !== 'closed' ? ctx : null)
  return {
    context() { const c = live(); if (c) return c; ctx = make(); bus = null; mic = null; meter = null; held.clear(); gen++; return ctx },
    current: live,
    get generation() { return gen },
    hold(who, on) { if (on) held.add(who); else held.delete(who) },
    othersHold(who) { for (const h of held) if (h !== who) return true; return false },
    bus(c) { if (!bus || bus.context !== c) bus = c.createGain(); return bus },
    micBus(c) { if (!mic || mic.context !== c) mic = c.createGain(); return mic },
    meter(c) { if (!meter || meter.context !== c) { meter = c.createAnalyser(); meter.fftSize = 2048; meter.smoothingTimeConstant = 0.6 } return meter },
    async close() { const c = ctx; ctx = null; bus = null; mic = null; meter = null; held.clear(); if (c && c.state !== 'closed') await c.close().catch(() => undefined) },
  }
}

/** 앱 하나에 하나(App의 FmVoice · music-shared의 musicTransport가 씀) */
export const appAudio = sharedAudio()
