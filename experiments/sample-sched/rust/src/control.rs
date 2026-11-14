//! 제어 쪽(실시간 스레드 밖): JSON/구조 검사 → 고정 크기 명령으로 바꿔 SPSC에 넣음 · 결과를 다시 `ScheduleResult`로.
//! 여기서 거절하는 것(실시간 쪽 상태가 필요 없는 것): 모르는 판(`schema-version`) · 유한하지 않은 값(`non-finite`) ·
//! 빠진 필드(`missing-field`) · id 너무 김(`request-id-too-long`) · 모르는 노드(`unknown-node`) · 입력 고리 참(`queue-full`) · JSON 오류(`parse`).
//! 이 거절들은 최근 id 기록에 남지 않는다(실시간 쪽에 닿지 않았으므로) — 같은 id로 고쳐 다시 보내도 duplicate가 아니다.
use crate::engine::{ClockView, Processor, RtCommand, RtId, RtReason, RtResult, RtSchedule};
use crate::fm::FmParams;
use crate::msg::*;
use rtrb::{Consumer, Producer, RingBuffer};
use std::sync::atomic::Ordering;
use std::sync::Arc;

pub const COMMAND_QUEUE: usize = 256;
/// 결과 고리 — 역압 규칙 때문에 기다리는 자리(64)보다 넉넉하면 된다
pub const RESULT_QUEUE: usize = 1024;

pub struct Scheduler;

impl Scheduler {
    /// `nodes` = (노드 id, 처음 값). 반환: 제어 쪽 · 실시간 처리기 · 결과 읽는 쪽 · 시계.
    pub fn new(sample_rate: f64, nodes: &[(&str, FmParams)]) -> (SchedControl, Processor, ResultReader, Arc<ClockView>) {
        let (ctx, crx) = RingBuffer::<RtCommand>::new(COMMAND_QUEUE);
        let (rtx, rrx) = RingBuffer::<RtResult>::new(RESULT_QUEUE);
        let clock = Arc::new(ClockView::default());
        let params: Vec<FmParams> = nodes.iter().map(|n| n.1).collect();
        let proc_ = Processor::new(sample_rate, &params, crx, rtx, clock.clone());
        let control = SchedControl { tx: ctx, nodes: nodes.iter().map(|n| n.0.to_string()).collect() };
        (control, proc_, ResultReader { rx: rrx }, clock)
    }
}

pub struct SchedControl {
    tx: Producer<RtCommand>,
    nodes: Vec<String>,
}

fn reject(req_id: &str, gv: Option<u64>, ep: Option<u64>, tf: Option<u64>, reason: String) -> ScheduleResult {
    ScheduleResult { v: SCHEMA_VERSION, request_id: req_id.to_string(), graph_version: gv.unwrap_or(0), clock_epoch: ep.unwrap_or(0), status: Status::Rejected, target_frame: tf.unwrap_or(0), actual_frame: None, deferred: 0, reason: Some(reason) }
}

impl SchedControl {
    /// 예약/취소를 보냄. `Some(결과)` = 여기서 바로 거절(실시간 쪽에 안 감). `None` = 보냄(결과는 ResultReader로 옴).
    pub fn submit(&mut self, r: &ScheduleRequest) -> Option<ScheduleResult> {
        let rej = |reason: String| Some(reject(&r.request_id, r.graph_version, r.clock_epoch, r.target_frame, reason));
        if r.v != SCHEMA_VERSION { return rej(format!("schema-version: v={} 모름(아는 판 {})", r.v, SCHEMA_VERSION)) }
        let Some(id) = RtId::new(&r.request_id) else { return rej(format!("request-id-too-long: {}바이트 > {}", r.request_id.len(), MAX_REQUEST_ID)) };
        let cmd = match r.kind {
            Kind::Cancel => RtCommand::Cancel(id),
            Kind::Schedule => {
                let (Some(gv), Some(ep), Some(tf), Some(node), Some(ch)) = (r.graph_version, r.clock_epoch, r.target_frame, r.node_id.as_deref(), r.change) else {
                    return rej("missing-field: 예약에는 graphVersion·clockEpoch·targetFrame·nodeId·change가 필요".into());
                };
                if !ch.value.is_finite() { return rej(format!("non-finite: {:?} 값 {}", ch.param, ch.value)) }
                if r.boundary_frames == Some(0) { return rej("bad-boundary: boundaryFrames는 0보다 커야 함".into()) }
                let Some(voice) = self.nodes.iter().position(|n| n == node) else { return rej(format!("unknown-node: {node}")) };
                RtCommand::Schedule(RtSchedule { id, graph_version: gv, clock_epoch: ep, target_frame: tf, voice: voice as u16, param: ch.param, value: ch.value, late: r.late, boundary_frames: r.boundary_frames.unwrap_or(0) })
            }
        };
        match self.tx.push(cmd) { Ok(()) => None, Err(_) => rej(format!("queue-full: 입력 고리 {}칸이 다 참", COMMAND_QUEUE)) }
    }

    /// JSON 한 줄(예약/취소)을 받아 submit. JSON 자체가 틀리면 `parse` 거절.
    pub fn submit_json(&mut self, line: &str) -> Option<ScheduleResult> {
        let val: serde_json::Value = match serde_json::from_str(line) { Ok(v) => v, Err(e) => return Some(reject("", None, None, None, format!("parse: {e}"))) };
        let id = val.get("requestId").and_then(|x| x.as_str()).unwrap_or("").to_string();
        let v = val.get("v").and_then(|x| x.as_u64());
        if v != Some(SCHEMA_VERSION as u64) { return Some(reject(&id, None, None, None, format!("schema-version: v={} 모름(아는 판 {})", val.get("v").map(|x| x.to_string()).unwrap_or("없음".into()), SCHEMA_VERSION))) }
        // 같은 견본 시험(fixtures/bad-req-missing-late)이 찾음: serde 기본값으로 late가 빠져도 defer로 받던 것 — TIME-01은 늦음 정책을 명시적으로(빠지면 거절)
        if val.get("kind").and_then(|x| x.as_str()) == Some("schedule") && val.get("late").is_none() { return Some(reject(&id, None, None, None, "missing-field: late(defer|cancel|asap) — TIME-01 늦음 정책은 명시적으로".into())) }
        match serde_json::from_value::<ScheduleRequest>(val) { Ok(r) => self.submit(&r), Err(e) => Some(reject(&id, None, None, None, format!("parse: {e}"))) }
    }

    pub fn restart_device(&mut self) -> bool { self.tx.push(RtCommand::Restart).is_ok() }
    pub fn set_graph_version(&mut self, g: u64) -> bool { self.tx.push(RtCommand::SetGraphVersion(g)).is_ok() }
}

pub struct ResultReader {
    rx: Consumer<RtResult>,
}

impl ResultReader {
    pub fn poll(&mut self) -> Vec<ScheduleResult> {
        let mut out = Vec::new();
        while let Ok(r) = self.rx.pop() { out.push(to_result(&r)) }
        out
    }
}

pub fn to_result(r: &RtResult) -> ScheduleResult {
    let t = r.target_frame;
    let reason = match r.reason {
        RtReason::None => None,
        RtReason::Late { arrival } => Some(format!("late: 도착 {arrival} > 목표 {t}")),
        RtReason::LateNoBoundary { arrival } => Some(format!("late: 도착 {arrival} > 목표 {t} · boundaryFrames 없음 — 미룰 곳이 없어 원본 유지")),
        RtReason::LateDeferred { arrival } => Some(format!("late: 도착 {arrival} > 목표 {t} · {}경계 미룸", r.deferred)),
        RtReason::AlreadyApplied => Some("already-applied: 이미 적용됨 — 되돌리기는 새 예약".into()),
        RtReason::NotPending(s) => Some(format!("not-pending: 이미 끝남({})", serde_json::to_string(&s).unwrap_or_default().trim_matches('"'))),
        RtReason::UnknownRequest => Some("unknown-request: 이 id의 예약을 모름(또는 최근 기록에서 밀려남)".into()),
        RtReason::SlotsFull => Some(format!("slots-full: 기다리는 자리 {}개가 다 참", crate::engine::PENDING_SLOTS)),
        RtReason::StaleEpoch { current } => Some(format!("stale-epoch: 요청 세대 {} < 지금 {current}", r.clock_epoch)),
        RtReason::FutureEpoch { current } => Some(format!("future-epoch: 요청 세대 {} > 지금 {current}", r.clock_epoch)),
        RtReason::StaleGraph { current } => Some(format!("stale-graph: 요청 판 {} < 지금 {current}", r.graph_version)),
        RtReason::Duplicate => Some("duplicate: 같은 requestId가 이미 옴 — 실행 안 함, 첫 요청 그대로".into()),
        RtReason::Restarted => Some(format!("stale-epoch: 장치 재시작 — 세대 {} 예약 무효", r.clock_epoch)),
    };
    ScheduleResult { v: SCHEMA_VERSION, request_id: r.id.as_str().to_string(), graph_version: r.graph_version, clock_epoch: r.clock_epoch, status: r.status, target_frame: t, actual_frame: r.actual_frame, deferred: r.deferred, reason }
}

/// 시계 읽기(다른 스레드).
pub fn clock_now(c: &ClockView) -> (u64, u64) { (c.epoch.load(Ordering::Acquire), c.frame.load(Ordering::Acquire)) }
