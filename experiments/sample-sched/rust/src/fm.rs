//! 앱 FM 목소리(`app/src/app/audio-engine.ts` chain/update)와 같은 구조:
//! 운반파 osc ← (변조기 osc → depth 이득) 을 운반파 주파수에 더함. depth = index × modFreq, modFreq = carrier × modRatio.
//! 차이(정직): 앱은 Web Audio OscillatorNode(파형표) + setTargetAtTime(30ms 서서히)이고, 여기는 위상 누적 sin + **계단** 변경
//! (명세: "서서히 아님 — 바뀌는 순간이 뜻"). 소리 값이 앱과 비트 단위로 같다고 주장하지 않는다 — 같은 뜻(변조 관계)만.
use std::f64::consts::TAU;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct FmParams {
    pub carrier: f64,
    pub mod_ratio: f64,
    pub index: f64,
}

#[derive(Debug, Clone)]
pub struct FmVoice {
    params: FmParams,
    inv_sr: f64,
    /// 위상(주기 단위, [0,1))
    car_phase: f64,
    mod_phase: f64,
}

impl FmVoice {
    pub fn new(sample_rate: f64, params: FmParams) -> Self {
        Self { params, inv_sr: 1.0 / sample_rate, car_phase: 0.0, mod_phase: 0.0 }
    }
    pub fn params(&self) -> FmParams { self.params }
    pub fn mod_freq(&self) -> f64 { self.params.carrier * self.params.mod_ratio }
    pub fn depth(&self) -> f64 { self.params.index * self.mod_freq() }
    pub fn set_mod_ratio(&mut self, v: f64) { self.params.mod_ratio = v }
    pub fn set_index(&mut self, v: f64) { self.params.index = v }

    /// 한 샘플. 위상은 이어진다(값을 바꿔도 위상 점프 없음 — 변조 관계만 그 샘플부터 바뀜).
    /// 위상을 먼저 올리고 그 위상의 sin을 낸다 → 샘플 n에서 바꾼 값은 **샘플 n의 출력부터** 들린다(한 샘플 늦게가 아님).
    #[inline]
    pub fn next_sample(&mut self) -> f64 {
        let mod_freq = self.params.carrier * self.params.mod_ratio;
        let depth = self.params.index * mod_freq;
        self.mod_phase += mod_freq * self.inv_sr;
        self.mod_phase -= self.mod_phase.floor();
        let m = (TAU * self.mod_phase).sin();
        self.car_phase += (self.params.carrier + depth * m) * self.inv_sr;
        self.car_phase -= self.car_phase.floor();
        (TAU * self.car_phase).sin()
    }
}
