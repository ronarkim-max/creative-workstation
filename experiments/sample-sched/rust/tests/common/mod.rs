#![allow(dead_code)]
use cw_sched::*;

pub const SR: f64 = 48000.0;
pub const P0: FmParams = FmParams { carrier: 220.0, mod_ratio: 1.0, index: 2.0 };
pub const NODE: &str = "fm1";

/// 처리기를 블록 단위로 돌리는 시험용 틀. 요청은 process 호출 사이에 넣으므로 "닿은 첫 샘플" = 다음 블록 시작 = 지금 frame.
pub struct Sim {
    pub ctl: SchedControl,
    pub proc_: Processor,
    pub rd: ResultReader,
    pub block: usize,
    pub out: Vec<f32>,
    pub results: Vec<ScheduleResult>,
}

impl Sim {
    pub fn new(block: usize) -> Self {
        let (ctl, proc_, rd, _clock) = Scheduler::new(SR, &[(NODE, P0)]);
        Self { ctl, proc_, rd, block, out: Vec::new(), results: Vec::new() }
    }
    /// frames 만큼 block 크기로(마지막은 남는 만큼) 그림.
    pub fn render(&mut self, frames: usize) {
        let mut left = frames;
        let mut buf = vec![0f32; self.block];
        while left > 0 {
            let n = left.min(self.block);
            self.proc_.process(&mut buf[..n]);
            self.out.extend_from_slice(&buf[..n]);
            left -= n;
        }
        self.results.extend(self.rd.poll());
        assert_eq!(self.proc_.result_overflow, 0, "결과가 버려지면 안 됨");
    }
    /// 바로 거절이면 results에도 넣는다(받는 쪽은 한 요청에 결과 하나).
    pub fn submit(&mut self, r: ScheduleRequest) {
        if let Some(x) = self.ctl.submit(&r) { self.results.push(x) }
    }
    pub fn result(&self, id: &str) -> &ScheduleResult {
        let all: Vec<_> = self.results.iter().filter(|r| r.request_id == id).collect();
        assert_eq!(all.len(), 1, "id {id}의 결과는 정확히 하나여야 함: {all:?}");
        all[0]
    }
    pub fn results_for(&self, id: &str) -> Vec<&ScheduleResult> { self.results.iter().filter(|r| r.request_id == id).collect() }
}

pub fn sched(id: &str, target: u64, param: Param, value: f64) -> ScheduleRequest {
    ScheduleRequest::schedule(id, 0, 0, target, NODE, param, value, LatePolicy::Defer, None)
}

/// 기준 렌더 — **구성상** 바뀌는 샘플이 정해진 것: 한 샘플씩 그리며 frame == 적용 샘플이 되는 순간 값을 바꾼다
/// (그 앞은 옛 값 렌더와 같고, 그 샘플부터 새 값으로 이어 그린 것과 같다). 처리기와 같은 산술(목소리 1개, 이득 1).
pub fn reference(changes: &[(u64, Param, f64)], total: usize) -> Vec<f32> {
    let mut v = FmVoice::new(SR, P0);
    let mut out = Vec::with_capacity(total);
    for i in 0..total as u64 {
        for c in changes.iter().filter(|c| c.0 == i) {
            match c.1 { Param::ModRatio => v.set_mod_ratio(c.2), Param::Index => v.set_index(c.2) }
        }
        let mut x = 0f32;
        x += (v.next_sample() * 1.0) as f32;
        out.push(x);
    }
    out
}

/// 비트 단위로 같음(부동소수 근사 아님).
pub fn assert_same(a: &[f32], b: &[f32], what: &str) {
    assert_eq!(a.len(), b.len(), "{what}: 길이");
    if let Some(i) = (0..a.len()).find(|&i| a[i].to_bits() != b[i].to_bits()) {
        panic!("{what}: 샘플 {i}에서 다름 ({} vs {})", a[i], b[i]);
    }
}

pub fn first_diff(a: &[f32], b: &[f32]) -> Option<usize> { (0..a.len().min(b.len())).find(|&i| a[i].to_bits() != b[i].to_bits()) }
