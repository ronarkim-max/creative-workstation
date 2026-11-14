//! 실시간(오디오) 쪽 처리기. `Processor::process`는 할당·잠금을 하지 않는다:
//! - 입력: rtrb SPSC(대기 없는·잠금 없는 고리) 에서 `RtCommand`(Copy, 힙 없음)를 꺼냄
//! - 기다리는 예약: 고정 크기 배열(`PENDING_SLOTS`) — 다 차면 명시적 거절(`slots-full`), 조용히 버리지 않음
//! - 최근 id: 고정 크기 고리(`RECENT_IDS`) — 넘치면 가장 오래된 것부터 잊음(그보다 오래된 같은 id는 새 요청으로 봄; REPORT 참고)
//! - 결과: rtrb SPSC로 `RtResult`(Copy) 내보냄. **역압**: 결과 고리 빈칸 ≥ 기다리는 수 + 1 일 때만 새 명령을 꺼낸다 →
//!   적용·무효 결과를 낼 자리가 늘 있어 결과가 버려지지 않는다(대신 입력 고리가 차면 제어 쪽이 `queue-full`로 거절).
use crate::fm::{FmParams, FmVoice};
use crate::msg::{LatePolicy, Param, Status, MAX_REQUEST_ID};
use rtrb::{Consumer, Producer};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;

pub const PENDING_SLOTS: usize = 64;
pub const RECENT_IDS: usize = 256;

/// 고정 길이 요청 id(힙 없음).
#[derive(Clone, Copy, PartialEq, Eq)]
pub struct RtId {
    len: u8,
    bytes: [u8; MAX_REQUEST_ID],
}
impl RtId {
    pub fn new(s: &str) -> Option<Self> {
        let b = s.as_bytes();
        if b.len() > MAX_REQUEST_ID { return None }
        let mut bytes = [0u8; MAX_REQUEST_ID];
        bytes[..b.len()].copy_from_slice(b);
        Some(Self { len: b.len() as u8, bytes })
    }
    pub fn as_str(&self) -> &str { std::str::from_utf8(&self.bytes[..self.len as usize]).unwrap_or("") }
}
impl std::fmt::Debug for RtId {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result { write!(f, "{:?}", self.as_str()) }
}

#[derive(Debug, Clone, Copy)]
pub struct RtSchedule {
    pub id: RtId,
    pub graph_version: u64,
    pub clock_epoch: u64,
    pub target_frame: u64,
    pub voice: u16,
    pub param: Param,
    pub value: f64,
    pub late: LatePolicy,
    /// 0 = 없음
    pub boundary_frames: u64,
}

#[derive(Debug, Clone, Copy)]
pub enum RtCommand {
    Schedule(RtSchedule),
    Cancel(RtId),
    /// 장치 재시작(세대 +1, 샘플 0, 기다리던 예약 전부 stale-epoch)
    Restart,
    /// 작품 판이 올라감 — 그보다 오래된 판으로 준비한 기다리는 예약은 stale-graph
    SetGraphVersion(u64),
}

/// 실시간 쪽 까닭(숫자만 — 문자열은 제어 쪽에서 만든다).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RtReason {
    None,
    /// asap·cancel 늦음: 닿은 첫 샘플 > 목표
    Late { arrival: u64 },
    /// defer인데 경계가 없음
    LateNoBoundary { arrival: u64 },
    /// defer로 k 경계 미룸
    LateDeferred { arrival: u64 },
    AlreadyApplied,
    NotPending(Status),
    UnknownRequest,
    SlotsFull,
    StaleEpoch { current: u64 },
    FutureEpoch { current: u64 },
    StaleGraph { current: u64 },
    Duplicate,
    Restarted,
}

#[derive(Debug, Clone, Copy)]
pub struct RtResult {
    pub id: RtId,
    pub graph_version: u64,
    pub clock_epoch: u64,
    pub status: Status,
    pub target_frame: u64,
    pub actual_frame: Option<u64>,
    pub deferred: u32,
    pub reason: RtReason,
}

#[derive(Clone, Copy)]
struct Pending {
    req: RtSchedule,
    /// 실제로 적용할 샘플(정시면 = target, defer면 경계, asap면 닿은 샘플)
    at: u64,
    deferred: u32,
    reason: RtReason,
    seq: u64,
}

#[derive(Clone, Copy)]
struct Recent {
    id: RtId,
    status: Status,
}

/// 다른 스레드가 읽는 시계(원자값 — 잠금 없음).
#[derive(Debug, Default)]
pub struct ClockView {
    pub frame: AtomicU64,
    pub epoch: AtomicU64,
    pub pending: AtomicU64,
}

pub struct Processor {
    voices: Vec<FmVoice>, // 만들 때 한 번 할당; process 중에는 크기 안 바뀜
    gain: f64,
    pending: [Option<Pending>; PENDING_SLOTS],
    pending_count: usize,
    recent: [Option<Recent>; RECENT_IDS],
    recent_next: usize,
    frame: u64,
    epoch: u64,
    graph_version: u64,
    seq: u64,
    rx: Consumer<RtCommand>,
    tx: Producer<RtResult>,
    clock: Arc<ClockView>,
    /// 진단: 정책상 일어나면 안 되는 일(결과 자리 없음)의 수 — 늘 0이어야 함
    pub result_overflow: u64,
}

impl Processor {
    pub(crate) fn new(sample_rate: f64, voices: &[FmParams], rx: Consumer<RtCommand>, tx: Producer<RtResult>, clock: Arc<ClockView>) -> Self {
        let n = voices.len().max(1);
        Self {
            voices: voices.iter().map(|p| FmVoice::new(sample_rate, *p)).collect(),
            gain: 1.0 / (n as f64).sqrt(), // 앱과 같은 뜻: 여러 목소리는 1/√n
            pending: [None; PENDING_SLOTS],
            pending_count: 0,
            recent: [None; RECENT_IDS],
            recent_next: 0,
            frame: 0,
            epoch: 0,
            graph_version: 0,
            seq: 0,
            rx,
            tx,
            clock,
            result_overflow: 0,
        }
    }

    pub fn frame(&self) -> u64 { self.frame }
    pub fn epoch(&self) -> u64 { self.epoch }
    pub fn graph_version(&self) -> u64 { self.graph_version }
    pub fn pending_count(&self) -> usize { self.pending_count }
    pub fn voice_params(&self, i: usize) -> FmParams { self.voices[i].params() }
    /// 기다리는 예약도, 아직 안 꺼낸 명령도 없음(실행기의 끝내기 판단용)
    pub fn idle(&self) -> bool { self.pending_count == 0 && self.rx.is_empty() }

    /// 한 블록(길이 자유). 블록 시작에 명령을 꺼내고, 적용 샘플에서 블록을 쪼개 **그 샘플부터** 새 값.
    pub fn process(&mut self, out: &mut [f32]) {
        self.drain();
        let start = self.frame;
        let end = start + out.len() as u64;
        let mut pos = 0usize;
        while let Some(slot) = self.next_due(end) {
            let p = self.pending[slot].unwrap();
            let at = (p.at - start) as usize;
            self.render(&mut out[pos..at]);
            pos = at;
            self.apply(slot);
        }
        self.render(&mut out[pos..]);
        self.frame = end;
        self.clock.frame.store(self.frame, Ordering::Release);
        self.clock.pending.store(self.pending_count as u64, Ordering::Release);
    }

    fn render(&mut self, seg: &mut [f32]) {
        for s in seg.iter_mut() { *s = 0.0 }
        let g = self.gain;
        for v in self.voices.iter_mut() {
            for s in seg.iter_mut() { *s += (v.next_sample() * g) as f32 }
        }
    }

    fn next_due(&self, end: u64) -> Option<usize> {
        let mut best: Option<(u64, u64, usize)> = None;
        for (i, p) in self.pending.iter().enumerate() {
            if let Some(p) = p {
                if p.at < end && best.map_or(true, |(a, s, _)| (p.at, p.seq) < (a, s)) { best = Some((p.at, p.seq, i)) }
            }
        }
        best.map(|b| b.2)
    }

    fn apply(&mut self, slot: usize) {
        let p = self.pending[slot].take().unwrap();
        self.pending_count -= 1;
        let v = &mut self.voices[p.req.voice as usize];
        match p.req.param { Param::ModRatio => v.set_mod_ratio(p.req.value), Param::Index => v.set_index(p.req.value) }
        let status = if p.deferred > 0 { Status::DeferredApplied } else { Status::Applied };
        self.emit(p.req, status, Some(p.at), p.deferred, p.reason);
    }

    fn drain(&mut self) {
        // 역압: 결과 자리 ≥ 기다리는 수 + 1(이 명령의 결과) + 1(재시작이 무효로 만드는 것 대비 여유는 기다리는 수에 포함)
        while self.tx.slots() > self.pending_count {
            let Ok(cmd) = self.rx.pop() else { break };
            match cmd {
                RtCommand::Schedule(r) => self.on_schedule(r),
                RtCommand::Cancel(id) => self.on_cancel(id),
                RtCommand::Restart => self.on_restart(),
                RtCommand::SetGraphVersion(g) => self.on_graph(g),
            }
        }
    }

    fn find_pending(&self, id: &RtId) -> Option<usize> { self.pending.iter().position(|p| p.as_ref().is_some_and(|p| p.req.id == *id)) }
    fn find_recent(&self, id: &RtId) -> Option<Status> { self.recent.iter().flatten().find(|r| r.id == *id).map(|r| r.status) }

    fn on_schedule(&mut self, r: RtSchedule) {
        if self.find_pending(&r.id).is_some() || self.find_recent(&r.id).is_some() {
            // 같은 id 두 번째: 실행 안 함, 첫 요청(결과)은 그대로. 최근 id 기록도 바꾸지 않는다.
            self.send(r, Status::Duplicate, None, 0, RtReason::Duplicate);
            return;
        }
        if r.clock_epoch < self.epoch { return self.emit(r, Status::StaleEpoch, None, 0, RtReason::StaleEpoch { current: self.epoch }) }
        if r.clock_epoch > self.epoch { return self.emit(r, Status::Rejected, None, 0, RtReason::FutureEpoch { current: self.epoch }) }
        if r.graph_version < self.graph_version { return self.emit(r, Status::StaleGraph, None, 0, RtReason::StaleGraph { current: self.graph_version }) }
        let arrival = self.frame; // 닿은 순간의 첫 샘플(블록 시작)
        let (at, deferred, reason) = if r.target_frame >= arrival {
            (r.target_frame, 0, RtReason::None)
        } else {
            match r.late {
                LatePolicy::Asap => (arrival, 0, RtReason::Late { arrival }),
                LatePolicy::Cancel => return self.emit(r, Status::LateCancelled, None, 0, RtReason::Late { arrival }),
                LatePolicy::Defer if r.boundary_frames == 0 => return self.emit(r, Status::LateCancelled, None, 0, RtReason::LateNoBoundary { arrival }),
                LatePolicy::Defer => {
                    let b = r.boundary_frames;
                    let k = (arrival - r.target_frame).div_ceil(b); // 목표 + k·b ≥ 닿은 샘플인 가장 작은 k(≥1)
                    (r.target_frame + k * b, k.min(u32::MAX as u64) as u32, RtReason::LateDeferred { arrival })
                }
            }
        };
        let Some(slot) = self.pending.iter().position(|p| p.is_none()) else {
            return self.emit(r, Status::Rejected, None, 0, RtReason::SlotsFull);
        };
        self.seq += 1;
        self.pending[slot] = Some(Pending { req: r, at, deferred, reason, seq: self.seq });
        self.pending_count += 1;
    }

    fn on_cancel(&mut self, id: RtId) {
        if let Some(slot) = self.find_pending(&id) {
            let p = self.pending[slot].take().unwrap();
            self.pending_count -= 1;
            return self.emit(p.req, Status::Cancelled, None, p.deferred, RtReason::None);
        }
        let blank = RtSchedule { id, graph_version: self.graph_version, clock_epoch: self.epoch, target_frame: 0, voice: 0, param: Param::ModRatio, value: 0.0, late: LatePolicy::Defer, boundary_frames: 0 };
        let reason = match self.find_recent(&id) {
            Some(Status::Applied) | Some(Status::DeferredApplied) => RtReason::AlreadyApplied,
            Some(s) => RtReason::NotPending(s),
            None => RtReason::UnknownRequest,
        };
        // 취소 실패는 원래 요청의 기록을 바꾸지 않는다(send — 최근 id 고리에 넣지 않음)
        self.send(blank, Status::Rejected, None, 0, reason);
    }

    fn on_restart(&mut self) {
        let old = self.epoch;
        self.epoch += 1;
        self.frame = 0;
        for slot in 0..PENDING_SLOTS {
            if let Some(p) = self.pending[slot].take() {
                self.pending_count -= 1;
                // 조용히 새 세대 번호로 옮기지 않음 — 샘플 번호의 뜻이 바뀌었으므로
                self.emit(p.req, Status::StaleEpoch, None, p.deferred, RtReason::Restarted);
            }
        }
        debug_assert!(old < self.epoch);
        self.clock.epoch.store(self.epoch, Ordering::Release);
        self.clock.frame.store(0, Ordering::Release);
    }

    fn on_graph(&mut self, g: u64) {
        if g <= self.graph_version { return }
        self.graph_version = g;
        for slot in 0..PENDING_SLOTS {
            if self.pending[slot].is_some_and(|p| p.req.graph_version < g) {
                let p = self.pending[slot].take().unwrap();
                self.pending_count -= 1;
                self.emit(p.req, Status::StaleGraph, None, p.deferred, RtReason::StaleGraph { current: g });
            }
        }
    }

    /// 결과를 내고 최근 id 고리에 최종 상태를 남김.
    fn emit(&mut self, r: RtSchedule, status: Status, actual: Option<u64>, deferred: u32, reason: RtReason) {
        self.recent[self.recent_next] = Some(Recent { id: r.id, status });
        self.recent_next = (self.recent_next + 1) % RECENT_IDS;
        self.send(r, status, actual, deferred, reason);
    }

    fn send(&mut self, r: RtSchedule, status: Status, actual: Option<u64>, deferred: u32, reason: RtReason) {
        let res = RtResult { id: r.id, graph_version: r.graph_version, clock_epoch: r.clock_epoch, status, target_frame: r.target_frame, actual_frame: actual, deferred, reason };
        if self.tx.push(res).is_err() { self.result_overflow += 1 } // 역압 때문에 일어나지 않아야 함(시험에서 0 확인)
    }
}
