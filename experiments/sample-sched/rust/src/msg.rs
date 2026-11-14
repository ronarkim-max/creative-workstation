//! 메시지 한 쌍 v1 (`docs/working/EXP_SAMPLE_SCHED_20261114.md`) — 필드 이름은 명세 그대로(camelCase JSON).
//! 이 파일의 형(String 포함)은 **실시간 스레드 밖**(제어 쪽)에서만 만든다/버린다.
use serde::{Deserialize, Serialize};

pub const SCHEMA_VERSION: u32 = 1;
pub const MAX_REQUEST_ID: usize = 64;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Kind {
    Schedule,
    Cancel,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Param {
    ModRatio,
    Index,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum LatePolicy {
    /// TIME-01 기본(SHADOW-LATE-01): 다음 경계로 미룸 — 경계가 없으면 갈 곳이 없어 원본 유지(late-cancelled)
    #[default]
    Defer,
    Cancel,
    Asap,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Change {
    pub param: Param,
    pub value: f64,
}

/// `ScheduleRequest` v1. 취소(`kind: "cancel"`)는 `requestId`만 의미가 있어 나머지는 선택.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScheduleRequest {
    pub v: u32,
    pub kind: Kind,
    pub request_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub graph_version: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub clock_epoch: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub target_frame: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub node_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub change: Option<Change>,
    #[serde(default)]
    pub late: LatePolicy,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub boundary_frames: Option<u64>,
}

impl ScheduleRequest {
    /// 시험·벤치용 편의 생성자(예약).
    #[allow(clippy::too_many_arguments)]
    pub fn schedule(id: &str, graph_version: u64, clock_epoch: u64, target_frame: u64, node_id: &str, param: Param, value: f64, late: LatePolicy, boundary_frames: Option<u64>) -> Self {
        Self { v: SCHEMA_VERSION, kind: Kind::Schedule, request_id: id.into(), graph_version: Some(graph_version), clock_epoch: Some(clock_epoch), target_frame: Some(target_frame), node_id: Some(node_id.into()), change: Some(Change { param, value }), late, boundary_frames }
    }
    pub fn cancel(id: &str) -> Self {
        Self { v: SCHEMA_VERSION, kind: Kind::Cancel, request_id: id.into(), graph_version: None, clock_epoch: None, target_frame: None, node_id: None, change: None, late: LatePolicy::Defer, boundary_frames: None }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Status {
    Applied,
    DeferredApplied,
    Cancelled,
    LateCancelled,
    Duplicate,
    StaleEpoch,
    StaleGraph,
    Rejected,
}

/// `ScheduleResult` v1. `reason`은 "고정코드: 사람이 읽는 말" — 받는 쪽은 앞머리(코드)로 판단한다.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScheduleResult {
    pub v: u32,
    pub request_id: String,
    pub graph_version: u64,
    pub clock_epoch: u64,
    pub status: Status,
    pub target_frame: u64,
    pub actual_frame: Option<u64>,
    pub deferred: u32,
    pub reason: Option<String>,
}

impl ScheduleResult {
    /// 받는 쪽 검사(serde가 못 막는 관계): 적용이면 actualFrame 있음 · 아니면 null · deferred-applied면 미룬 수 ≥ 1 · 판 = 1 (TS checkResult와 같은 규칙)
    pub fn validate(&self) -> Result<(), String> {
        if self.v != SCHEMA_VERSION { return Err(format!("schema-version: {}", self.v)) }
        let applied = matches!(self.status, Status::Applied | Status::DeferredApplied);
        if applied != self.actual_frame.is_some() { return Err("적용했으면 actualFrame이 있고, 적용 안 했으면 null".into()) }
        if self.status == Status::DeferredApplied && self.deferred == 0 { return Err("deferred-applied면 미룬 수 ≥ 1".into()) }
        if self.request_id.is_empty() || self.request_id.len() > MAX_REQUEST_ID { return Err("requestId".into()) }
        Ok(())
    }
    pub fn reason_code(&self) -> Option<&str> {
        self.reason.as_deref().map(|r| r.split(':').next().unwrap_or(r))
    }
}
