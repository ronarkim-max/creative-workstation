//! 행동마다 시험 하나: 결과(status·actualFrame)와 **그린 샘플**(기준 렌더와 비트 단위 비교)을 함께 확인한다.
mod common;
use common::*;
use cw_sched::*;

const BLOCKS: [usize; 4] = [128, 64, 480, 37];

/// 정시: 블록 경계(앞·위·뒤)·블록 한가운데·0번 샘플. 여러 블록 크기.
#[test]
fn on_time_applies_exactly_at_target_sample_once() {
    for &b in &BLOCKS {
        let b64 = b as u64;
        for target in [0, b64, 3 * b64 - 1, 3 * b64, 3 * b64 + 1, 5 * b64 + b64 / 2, 7 * b64 + 13 % b64] {
            let total = (target as usize) + 3 * b + 50;
            let mut s = Sim::new(b);
            s.submit(sched("r", target, Param::ModRatio, 2.5));
            s.render(total);
            let r = s.result("r");
            assert_eq!(r.status, Status::Applied, "b={b} t={target}");
            assert_eq!(r.actual_frame, Some(target));
            assert_eq!(r.target_frame, target);
            assert_eq!(r.deferred, 0);
            assert_eq!(r.reason, None);
            let want = reference(&[(target, Param::ModRatio, 2.5)], total);
            assert_same(&s.out, &want, &format!("b={b} t={target}"));
            // 목표 앞은 옛 값 렌더와 같고, 바로 그 샘플에서 처음 달라진다(= 한 번, 그 샘플)
            let old = reference(&[], total);
            assert_eq!(first_diff(&s.out, &old), Some(target as usize), "b={b} t={target}: 처음 달라지는 샘플");
            // 감도: 한 샘플 앞/뒤에 적용한 렌더와는 다르다(시험이 샘플 단위 차이를 실제로 잡는다)
            assert!(first_diff(&s.out, &reference(&[(target + 1, Param::ModRatio, 2.5)], total)).is_some());
            if target > 0 { assert!(first_diff(&s.out, &reference(&[(target - 1, Param::ModRatio, 2.5)], total)).is_some()) }
        }
    }
}

#[test]
fn index_param_and_several_changes_in_one_block_in_order() {
    for &b in &BLOCKS {
        let mut s = Sim::new(b);
        // 같은 샘플 두 개(보낸 순서대로 적용), 이웃 샘플, 다른 param
        s.submit(sched("a", 200, Param::Index, 5.0));
        s.submit(sched("b", 201, Param::ModRatio, 0.5));
        s.submit(sched("c", 300, Param::Index, 1.0));
        s.submit(sched("d", 300, Param::Index, 7.0));
        s.render(1000);
        for (id, f) in [("a", 200), ("b", 201), ("c", 300), ("d", 300)] {
            assert_eq!(s.result(id).status, Status::Applied);
            assert_eq!(s.result(id).actual_frame, Some(f));
        }
        let want = reference(&[(200, Param::Index, 5.0), (201, Param::ModRatio, 0.5), (300, Param::Index, 1.0), (300, Param::Index, 7.0)], 1000);
        assert_same(&s.out, &want, &format!("b={b}"));
        assert_eq!(s.proc_.voice_params(0).index, 7.0);
    }
}

#[test]
fn fm_voice_matches_independent_formula() {
    // depth = index × modFreq, modFreq = carrier × modRatio (앱 audio-engine.ts와 같은 뜻) — 직접 쓴 공식과 비교(오차 1e-9)
    let p = FmParams { carrier: 330.0, mod_ratio: 1.5, index: 3.0 };
    let mut v = FmVoice::new(SR, p);
    assert_eq!(v.mod_freq(), 495.0);
    assert_eq!(v.depth(), 1485.0);
    let (mut pc, mut pm) = (0.0f64, 0.0f64);
    for n in 0..2000 {
        pm += 495.0 / SR;
        let inst = 330.0 + 1485.0 * (std::f64::consts::TAU * pm).sin();
        pc += inst / SR;
        let want = (std::f64::consts::TAU * pc).sin();
        assert!((v.next_sample() - want).abs() < 1e-9, "n={n}");
    }
}

#[test]
fn duplicate_request_id_is_not_executed_twice() {
    let mut s = Sim::new(64);
    s.submit(sched("dup", 500, Param::ModRatio, 2.0));
    s.submit(sched("dup", 600, Param::ModRatio, 9.0)); // 기다리는 동안 같은 id
    s.render(700);
    s.submit(sched("dup", 900, Param::ModRatio, 4.0)); // 적용된 뒤 같은 id
    s.render(500);
    let rs = s.results_for("dup");
    assert_eq!(rs.len(), 3);
    let applied: Vec<_> = rs.iter().filter(|r| r.status == Status::Applied).collect();
    assert_eq!(applied.len(), 1);
    assert_eq!(applied[0].actual_frame, Some(500));
    let dups: Vec<_> = rs.iter().filter(|r| r.status == Status::Duplicate).collect();
    assert_eq!(dups.len(), 2);
    assert!(dups.iter().all(|r| r.actual_frame.is_none() && r.reason_code() == Some("duplicate")));
    assert_same(&s.out, &reference(&[(500, Param::ModRatio, 2.0)], 1200), "한 번만");
}

/// 최근 id는 RECENT_IDS(256)개만 기억: 그만큼 다른 요청이 끝난 뒤 같은 id는 새 요청으로 받아들여진다(상태를 정직하게 시험).
/// 기다리는 중인 id는 고리와 상관없이 늘 duplicate.
#[test]
fn recent_id_window_overflow_behaviour() {
    let mut s = Sim::new(128);
    s.submit(sched("old", 10, Param::Index, 3.0));
    s.render(128);
    for i in 0..(RECENT_IDS - 1) { s.submit(sched(&format!("x{i}"), 0, Param::Index, 3.0)); } // 늦음+경계 없음 → late-cancelled(기록됨)
    s.render(128);
    s.submit(sched("old", 1000, Param::Index, 4.0)); // 아직 고리 안 — duplicate
    s.render(128);
    assert_eq!(s.results_for("old").last().unwrap().status, Status::Duplicate);
    s.submit(sched("y", 0, Param::Index, 3.0)); // 하나 더 → "old"가 밀려남
    s.render(128);
    s.submit(sched("old", 1000, Param::Index, 4.0));
    s.render(1024);
    let last = *s.results_for("old").last().unwrap();
    assert_eq!(last.status, Status::Applied, "밀려난 id는 새 요청으로 봄(문서화된 한계)");
    assert_eq!(last.actual_frame, Some(1000));
}

#[test]
fn late_defer_goes_to_first_boundary_after_arrival_with_count() {
    for &b in &BLOCKS {
        let mut s = Sim::new(b);
        s.render(1000);
        let arrival = s.proc_.frame();
        let (target, bf) = (500u64, 300u64);
        s.submit(ScheduleRequest::schedule("d", 0, 0, target, NODE, Param::ModRatio, 3.0, LatePolicy::Defer, Some(bf)));
        s.render(1500);
        let r = s.result("d");
        let k = (arrival - target).div_ceil(bf);
        let at = target + k * bf;
        assert!(at >= arrival && at - bf < arrival, "첫 경계");
        assert_eq!(r.status, Status::DeferredApplied);
        assert_eq!(r.target_frame, target, "원래 목표를 남김");
        assert_eq!(r.actual_frame, Some(at));
        assert_eq!(r.deferred as u64, k);
        assert_eq!(r.reason_code(), Some("late"));
        assert_same(&s.out, &reference(&[(at, Param::ModRatio, 3.0)], 2500), &format!("b={b}"));
    }
}

#[test]
fn late_defer_landing_exactly_on_arrival_boundary() {
    let mut s = Sim::new(100);
    s.render(800); // 닿은 샘플 800 = 200 + 2·300
    s.submit(ScheduleRequest::schedule("d", 0, 0, 200, NODE, Param::Index, 6.0, LatePolicy::Defer, Some(300)));
    s.render(400);
    let r = s.result("d");
    assert_eq!((r.status, r.actual_frame, r.deferred), (Status::DeferredApplied, Some(800), 2));
    assert_same(&s.out, &reference(&[(800, Param::Index, 6.0)], 1200), "경계=도착");
}

#[test]
fn late_defer_without_boundary_keeps_original() {
    let mut s = Sim::new(37);
    s.render(370);
    s.submit(sched("d", 100, Param::ModRatio, 3.0));
    s.render(500);
    let r = s.result("d");
    assert_eq!(r.status, Status::LateCancelled);
    assert_eq!(r.actual_frame, None);
    assert!(r.reason.as_deref().unwrap().starts_with("late: 도착 370 > 목표 100"), "{:?}", r.reason);
    assert_same(&s.out, &reference(&[], 870), "원본 유지");
}

#[test]
fn late_cancel_policy_keeps_original() {
    let mut s = Sim::new(480);
    s.render(960);
    s.submit(ScheduleRequest::schedule("c", 0, 0, 959, NODE, Param::ModRatio, 3.0, LatePolicy::Cancel, Some(480)));
    s.render(960);
    let r = s.result("c");
    assert_eq!((r.status, r.actual_frame), (Status::LateCancelled, None));
    assert_eq!(r.reason.as_deref(), Some("late: 도착 960 > 목표 959"));
    assert_same(&s.out, &reference(&[], 1920), "원본 유지");
}

#[test]
fn late_asap_applies_at_first_possible_sample() {
    for &b in &BLOCKS {
        let mut s = Sim::new(b);
        s.render(1000);
        let arrival = s.proc_.frame();
        s.submit(ScheduleRequest::schedule("a", 0, 0, 10, NODE, Param::ModRatio, 3.0, LatePolicy::Asap, Some(300)));
        s.render(500);
        let r = s.result("a");
        assert_eq!(r.status, Status::Applied);
        assert_eq!(r.actual_frame, Some(arrival));
        assert!(r.actual_frame.unwrap() > r.target_frame);
        assert_eq!(r.reason_code(), Some("late"));
        assert_same(&s.out, &reference(&[(arrival, Param::ModRatio, 3.0)], 1500), &format!("b={b}"));
    }
}

#[test]
fn target_equal_to_arrival_is_on_time() {
    let mut s = Sim::new(128);
    s.render(256);
    s.submit(ScheduleRequest::schedule("e", 0, 0, 256, NODE, Param::ModRatio, 3.0, LatePolicy::Cancel, None));
    s.render(256);
    let r = s.result("e");
    assert_eq!((r.status, r.actual_frame, r.reason.clone()), (Status::Applied, Some(256), None));
    assert_same(&s.out, &reference(&[(256, Param::ModRatio, 3.0)], 512), "정시");
}

#[test]
fn cancel_before_apply_and_after_apply() {
    let mut s = Sim::new(64);
    s.submit(sched("k", 300, Param::ModRatio, 3.0));
    s.submit(sched("m", 200, Param::Index, 4.0));
    s.render(100);
    s.submit(ScheduleRequest::cancel("k"));
    s.render(300);
    s.submit(ScheduleRequest::cancel("m"));
    s.submit(ScheduleRequest::cancel("nobody"));
    s.render(100);
    let k = s.result("k");
    assert_eq!((k.status, k.actual_frame, k.target_frame), (Status::Cancelled, None, 300));
    let m = s.results_for("m");
    assert_eq!(m.len(), 2);
    assert_eq!((m[0].status, m[0].actual_frame), (Status::Applied, Some(200)));
    assert_eq!(m[1].status, Status::Rejected);
    assert_eq!(m[1].reason_code(), Some("already-applied"));
    assert_eq!(s.result("nobody").reason_code(), Some("unknown-request"));
    // 소리: k는 한 번도 안 들어감, m은 200에서 한 번
    assert_same(&s.out, &reference(&[(200, Param::Index, 4.0)], 500), "취소");
    // 이미 취소한 것을 또 취소 → not-pending(첫 결과 그대로)
    s.submit(ScheduleRequest::cancel("k"));
    s.render(64);
    assert_eq!(s.results_for("k").last().unwrap().reason_code(), Some("not-pending"));
}

#[test]
fn cancel_a_deferred_request() {
    let mut s = Sim::new(128);
    s.render(512);
    s.submit(ScheduleRequest::schedule("d", 0, 0, 100, NODE, Param::ModRatio, 3.0, LatePolicy::Defer, Some(1000)));
    s.render(128);
    s.submit(ScheduleRequest::cancel("d"));
    s.render(1024);
    let r = s.result("d");
    assert_eq!((r.status, r.deferred, r.actual_frame), (Status::Cancelled, 1, None));
    assert_same(&s.out, &reference(&[], 512 + 128 + 1024), "원본 유지");
}

#[test]
fn device_restart_invalidates_pending_and_old_epoch() {
    let mut s = Sim::new(128);
    s.submit(sched("p1", 5000, Param::ModRatio, 3.0));
    s.submit(ScheduleRequest::schedule("p2", 0, 0, 6000, NODE, Param::Index, 3.0, LatePolicy::Asap, None));
    s.render(1000);
    assert!(s.ctl.restart_device());
    s.render(128); // 재시작은 다음 블록 시작에 처리 → 그 블록이 새 세대 0..128
    assert_eq!((s.proc_.epoch(), s.proc_.frame()), (1, 128));
    for id in ["p1", "p2"] {
        let r = s.result(id);
        assert_eq!((r.status, r.actual_frame, r.clock_epoch), (Status::StaleEpoch, None, 0));
        assert_eq!(r.reason_code(), Some("stale-epoch"));
    }
    s.submit(ScheduleRequest::schedule("old", 0, 0, 500, NODE, Param::ModRatio, 9.0, LatePolicy::Asap, None));
    s.submit(ScheduleRequest::schedule("new", 0, 1, 500, NODE, Param::ModRatio, 2.0, LatePolicy::Defer, None));
    s.submit(ScheduleRequest::schedule("future", 0, 2, 500, NODE, Param::ModRatio, 9.0, LatePolicy::Defer, None));
    s.render(1000);
    assert_eq!(s.result("old").status, Status::StaleEpoch);
    assert_eq!(s.result("future").status, Status::Rejected);
    assert_eq!(s.result("future").reason_code(), Some("future-epoch"));
    let n = s.result("new");
    assert_eq!((n.status, n.actual_frame, n.clock_epoch), (Status::Applied, Some(500), 1));
    // 소리는 이어진다(목소리 상태는 재시작으로 지우지 않음) — 새 세대 500 = 흐름의 1000+500 샘플
    assert_same(&s.out, &reference(&[(1500, Param::ModRatio, 2.0)], 2128), "재시작");
}

#[test]
fn stale_graph_version_is_refused_and_pending_invalidated_on_bump() {
    let mut s = Sim::new(64);
    assert!(s.ctl.set_graph_version(5));
    s.render(64);
    s.submit(ScheduleRequest::schedule("g4", 4, 0, 300, NODE, Param::ModRatio, 3.0, LatePolicy::Defer, None));
    s.submit(ScheduleRequest::schedule("g5", 5, 0, 400, NODE, Param::ModRatio, 3.0, LatePolicy::Defer, None));
    s.submit(ScheduleRequest::schedule("g5b", 5, 0, 200, NODE, Param::Index, 4.0, LatePolicy::Defer, None));
    s.render(256); // 프레임 320: g5b(200) 적용됨, g5(400) 기다림
    s.ctl.set_graph_version(6);
    s.render(256);
    assert_eq!(s.result("g4").status, Status::StaleGraph);
    assert_eq!(s.result("g4").reason.as_deref(), Some("stale-graph: 요청 판 4 < 지금 5"));
    assert_eq!(s.result("g5b").actual_frame, Some(200));
    let g5 = s.result("g5");
    assert_eq!((g5.status, g5.actual_frame), (Status::StaleGraph, None), "준비한 뒤 작품이 바뀜 — 덮어쓰지 않음");
    assert_same(&s.out, &reference(&[(200, Param::Index, 4.0)], 576), "판");
    assert_eq!(s.proc_.graph_version(), 6);
}

#[test]
fn unknown_schema_version_is_rejected() {
    let mut s = Sim::new(64);
    let mut r = sched("v2", 100, Param::ModRatio, 3.0);
    r.v = 2;
    s.submit(r);
    let j = s.ctl.submit_json(r#"{"v":2,"kind":"schedule","requestId":"v2j","somethingNew":{"x":1}}"#).unwrap();
    s.results.push(j);
    s.render(300);
    for id in ["v2", "v2j"] {
        assert_eq!(s.result(id).status, Status::Rejected);
        assert_eq!(s.result(id).reason_code(), Some("schema-version"));
    }
    assert_same(&s.out, &reference(&[], 300), "안 바뀜");
}

#[test]
fn non_finite_value_is_rejected() {
    let mut s = Sim::new(64);
    s.submit(sched("nan", 100, Param::ModRatio, f64::NAN));
    s.submit(sched("inf", 100, Param::Index, f64::INFINITY));
    // JSON에는 NaN이 없다 — 범위 밖 수는 JSON 단계에서 거절돼야 함
    // (JSON 자체를 못 읽으므로 requestId도 못 꺼냄 — 결과의 requestId는 "" — REPORT의 한계)
    let j = s.ctl.submit_json(r#"{"v":1,"kind":"schedule","requestId":"big","graphVersion":0,"clockEpoch":0,"targetFrame":100,"nodeId":"fm1","change":{"param":"index","value":1e999},"late":"defer"}"#).unwrap();
    assert_eq!((j.status, j.reason_code()), (Status::Rejected, Some("parse")));
    s.render(300);
    assert_eq!(s.result("nan").reason_code(), Some("non-finite"));
    assert_eq!(s.result("inf").reason_code(), Some("non-finite"));
    assert_same(&s.out, &reference(&[], 300), "안 바뀜");
}

#[test]
fn pending_slots_full_is_explicit_reject_and_others_still_apply() {
    let mut s = Sim::new(128);
    for i in 0..(PENDING_SLOTS + 3) { s.submit(sched(&format!("s{i}"), 1000 + i as u64, Param::Index, 2.0 + i as f64)); }
    s.render(2000);
    assert_eq!(s.results.len(), PENDING_SLOTS + 3, "요청마다 결과 하나 — 조용히 버리지 않음");
    let mut changes = Vec::new();
    for i in 0..(PENDING_SLOTS + 3) {
        let r = s.result(&format!("s{i}"));
        if i < PENDING_SLOTS {
            assert_eq!(r.actual_frame, Some(1000 + i as u64));
            changes.push((1000 + i as u64, Param::Index, 2.0 + i as f64));
        } else {
            assert_eq!(r.status, Status::Rejected);
            assert_eq!(r.reason_code(), Some("slots-full"));
        }
    }
    assert_same(&s.out, &reference(&changes, 2000), "64개 적용");
}

#[test]
fn command_queue_full_and_backpressure_never_drop_results() {
    let mut s = Sim::new(128);
    let n = 400;
    for i in 0..n { s.submit(sched(&format!("q{i}"), 50_000, Param::Index, 2.0)); }
    s.render(128 * 20);
    assert_eq!(s.proc_.pending_count(), PENDING_SLOTS, "64개는 아직 기다림(목표 50000)");
    s.render(50_000);
    assert_eq!(s.results.len(), n, "요청 {n}개 → 결과 {n}개");
    assert_eq!(s.results.iter().filter(|r| r.status == Status::Applied && r.actual_frame == Some(50_000)).count(), PENDING_SLOTS);
    let qf = s.results.iter().filter(|r| r.reason_code() == Some("queue-full")).count();
    let sf = s.results.iter().filter(|r| r.reason_code() == Some("slots-full")).count();
    assert_eq!(qf, n - control_queue());
    assert_eq!(sf, control_queue() - PENDING_SLOTS);
    assert_eq!(s.proc_.pending_count(), 0);
}
fn control_queue() -> usize { cw_sched::control::COMMAND_QUEUE }

#[test]
fn wire_field_names_match_spec() {
    let r = ScheduleRequest::schedule("id1", 3, 1, 48000, "fm1", Param::ModRatio, 2.0, LatePolicy::Defer, Some(24000));
    let j: serde_json::Value = serde_json::to_value(&r).unwrap();
    let mut keys: Vec<_> = j.as_object().unwrap().keys().cloned().collect();
    keys.sort();
    assert_eq!(keys, ["boundaryFrames", "change", "clockEpoch", "graphVersion", "kind", "late", "nodeId", "requestId", "targetFrame", "v"]);
    assert_eq!(j["change"]["param"], "modRatio");
    assert_eq!(j["kind"], "schedule");
    assert_eq!(j["late"], "defer");
    let res = ScheduleResult { v: 1, request_id: "x".into(), graph_version: 0, clock_epoch: 0, status: Status::DeferredApplied, target_frame: 1, actual_frame: None, deferred: 0, reason: None };
    let j = serde_json::to_value(&res).unwrap();
    let mut keys: Vec<_> = j.as_object().unwrap().keys().cloned().collect();
    keys.sort();
    assert_eq!(keys, ["actualFrame", "clockEpoch", "deferred", "graphVersion", "reason", "requestId", "status", "targetFrame", "v"]);
    assert!(j["actualFrame"].is_null() && j["reason"].is_null());
    for (s, w) in [(Status::Applied, "applied"), (Status::DeferredApplied, "deferred-applied"), (Status::Cancelled, "cancelled"), (Status::LateCancelled, "late-cancelled"), (Status::Duplicate, "duplicate"), (Status::StaleEpoch, "stale-epoch"), (Status::StaleGraph, "stale-graph"), (Status::Rejected, "rejected")] {
        assert_eq!(serde_json::to_value(s).unwrap(), w);
    }
    // 취소는 requestId만으로 읽힘 · late 기본 = defer
    let c: ScheduleRequest = serde_json::from_str(r#"{"v":1,"kind":"cancel","requestId":"id1"}"#).unwrap();
    assert_eq!((c.kind, c.late), (Kind::Cancel, LatePolicy::Defer));
}
