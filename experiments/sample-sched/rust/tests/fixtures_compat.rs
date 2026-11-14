//! 메시지 v1 호환: TS 쪽(app/tools/sched-msg.test.ts)과 **같은 견본 파일**(experiments/sample-sched/contract/fixtures)로 Rust 형을 시험한다.
//! 좋은 견본은 serde로 읽고 다시 쓰면 같은 JSON 값(null도 빠뜨리지 않음 · 상태 글자 그대로) · 틀린 견본은 모두 거절(serde 또는 검사).
use cw_sched::control::Scheduler;
use cw_sched::fm::FmParams;
use cw_sched::msg::{ScheduleRequest, ScheduleResult};
use std::fs;
use std::path::PathBuf;

/// JSON 값 같음(수는 값으로 — Rust는 f64 0을 "0.0"으로 쓰고 견본은 "0": 글자는 다르지만 JSON의 같은 수, JS JSON.parse도 같은 값)
fn same(a: &serde_json::Value, b: &serde_json::Value) -> bool {
    use serde_json::Value::*;
    match (a, b) {
        (Number(x), Number(y)) => x.as_f64() == y.as_f64(),
        (Object(x), Object(y)) => x.len() == y.len() && x.iter().all(|(k, v)| y.get(k).is_some_and(|w| same(v, w))),
        (Array(x), Array(y)) => x.len() == y.len() && x.iter().zip(y).all(|(v, w)| same(v, w)),
        _ => a == b,
    }
}
fn dir() -> PathBuf { PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../contract/fixtures") }
fn files(prefix: &str) -> Vec<(String, String)> {
    let mut v: Vec<_> = fs::read_dir(dir()).unwrap().filter_map(|e| { let n = e.ok()?.file_name().into_string().ok()?; (n.starts_with(prefix) && n.ends_with(".json")).then_some(n) }).map(|n| { let t = fs::read_to_string(dir().join(&n)).unwrap(); (n, t) }).collect();
    v.sort(); v
}

#[test]
fn good_requests_round_trip() {
    let fx = files("req-"); assert!(fx.len() >= 3);
    for (n, t) in fx {
        let want: serde_json::Value = serde_json::from_str(&t).unwrap();
        let r: ScheduleRequest = serde_json::from_str(&t).unwrap_or_else(|e| panic!("{n}: {e}"));
        let got = serde_json::to_value(&r).unwrap();
        // 취소에는 late가 없음 — Rust 형은 late를 늘 쓰므로(기본 defer) 그 키 하나만 빼고 견줌(뜻이 없는 키 · 아래 기록)
        let mut got = got; if want.get("late").is_none() { got.as_object_mut().unwrap().remove("late"); }
        assert!(same(&got, &want), "{n}: {got} != {want}");
    }
}

#[test]
fn good_results_round_trip_and_validate() {
    let fx = files("res-"); assert!(fx.len() >= 8);
    for (n, t) in fx {
        let want: serde_json::Value = serde_json::from_str(&t).unwrap();
        let r: ScheduleResult = serde_json::from_str(&t).unwrap_or_else(|e| panic!("{n}: {e}"));
        r.validate().unwrap_or_else(|e| panic!("{n}: {e}"));
        let got = serde_json::to_value(&r).unwrap(); assert!(same(&got, &want), "{n}: {got} != {want}");
    }
}

#[test]
fn bad_fixtures_rejected() {
    let fx = files("bad-"); assert!(fx.len() >= 7);
    let (mut ctl, _p, _r, _c) = Scheduler::new(48000.0, &[("n", FmParams { carrier: 220.0, mod_ratio: 1.0, index: 2.0 })]);
    for (n, t) in fx {
        if n.starts_with("bad-req-") {
            let res = ctl.submit_json(&t).unwrap_or_else(|| panic!("{n}: 거절돼야 하는데 실시간 쪽으로 감"));
            assert_eq!(serde_json::to_value(res.status).unwrap(), "rejected", "{n}");
        } else {
            let ok = serde_json::from_str::<ScheduleResult>(&t).ok().map(|r| r.validate().is_ok()).unwrap_or(false);
            assert!(!ok, "{n}: 거절돼야 함");
        }
    }
}
