//! 실행기(cw-sched-exec)를 따로 띄워 JSON 줄로 주고받는 왕복 시험 — Electron ↔ 실행기 IPC의 대역.
use serde_json::Value;
use std::io::{BufRead, BufReader, Write};
use std::process::{Command, Stdio};
use std::sync::mpsc;
use std::time::{Duration, Instant};

struct Exec {
    child: std::process::Child,
    stdin: Option<std::process::ChildStdin>,
    lines: mpsc::Receiver<Value>,
    seen: Vec<Value>,
}
impl Exec {
    fn spawn(args: &[&str]) -> Self {
        let mut child = Command::new(env!("CARGO_BIN_EXE_cw-sched-exec")).args(args).stdin(Stdio::piped()).stdout(Stdio::piped()).spawn().unwrap();
        let stdin = child.stdin.take();
        let out = child.stdout.take().unwrap();
        let (tx, rx) = mpsc::channel();
        std::thread::spawn(move || for l in BufReader::new(out).lines().map_while(Result::ok) { let _ = tx.send(serde_json::from_str::<Value>(&l).unwrap()); });
        Self { child, stdin, lines: rx, seen: Vec::new() }
    }
    fn send(&mut self, v: Value) { let s = self.stdin.as_mut().unwrap(); writeln!(s, "{v}").unwrap(); s.flush().unwrap(); }
    /// pred에 맞는 줄이 올 때까지(최대 10초)
    fn wait(&mut self, pred: impl Fn(&Value) -> bool) -> Value {
        if let Some(v) = self.seen.iter().find(|v| pred(v)) { return v.clone() }
        let end = Instant::now() + Duration::from_secs(10);
        loop {
            let v = self.lines.recv_timeout(end.saturating_duration_since(Instant::now())).expect("실행기 응답 시간 넘김");
            self.seen.push(v.clone());
            if pred(&v) { return v }
        }
    }
    fn result(&mut self, id: &str) -> Value { let id = id.to_string(); self.wait(move |v| v["requestId"] == id.as_str()) }
    fn finish(mut self) -> Vec<Value> {
        drop(self.stdin.take());
        self.wait(|v| v["kind"] == "exit");
        assert!(self.child.wait().unwrap().success());
        while let Ok(v) = self.lines.try_recv() { self.seen.push(v) }
        self.seen
    }
}

fn req(id: &str, epoch: u64, target: u64, late: &str, boundary: Option<u64>) -> Value {
    let mut v = serde_json::json!({"v":1,"kind":"schedule","requestId":id,"graphVersion":0,"clockEpoch":epoch,"targetFrame":target,"nodeId":"fm1","change":{"param":"modRatio","value":2.0},"late":late});
    if let Some(b) = boundary { v["boundaryFrames"] = b.into() }
    v
}

#[test]
fn fast_mode_round_trip_late_restart() {
    let mut e = Exec::spawn(&[]);
    e.send(req("r1", 0, 1000, "defer", None));
    e.send(serde_json::json!({"kind":"advance","frames":2000}));
    e.send(req("r2", 0, 500, "asap", None)); // 닿은 샘플 2000(블록 128: 15블록 + 80)
    e.send(req("r3", 0, 500, "defer", Some(24000)));
    e.send(serde_json::json!({"kind":"advance","frames":128}));
    e.send(serde_json::json!({"kind":"restart"}));
    e.send(serde_json::json!({"kind":"advance","frames":128}));
    e.send(req("r4", 0, 100, "asap", None));
    e.send(req("r5", 1, 1000, "defer", None));
    e.send(serde_json::json!({"v":7,"kind":"schedule","requestId":"r6"}));
    e.send(serde_json::json!({"kind":"advance","frames":2000})); // 빠른 모드는 허락된 만큼만 그림
    e.send(serde_json::json!({"kind":"clock"}));
    let r1 = e.result("r1");
    assert_eq!((r1["status"].as_str(), r1["actualFrame"].as_u64()), (Some("applied"), Some(1000)));
    let r2 = e.result("r2");
    assert_eq!((r2["status"].as_str(), r2["actualFrame"].as_u64()), (Some("applied"), Some(2000)));
    assert!(r2["reason"].as_str().unwrap().starts_with("late: 도착 2000 > 목표 500"));
    let r3 = e.result("r3");
    assert_eq!((r3["status"].as_str(), r3["actualFrame"].as_u64(), r3["deferred"].as_u64()), (Some("stale-epoch"), None, Some(1)), "미뤄 기다리던 것도 재시작으로 무효");
    assert_eq!(e.result("r4")["status"], "stale-epoch");
    let r5 = e.result("r5");
    assert_eq!((r5["status"].as_str(), r5["actualFrame"].as_u64(), r5["clockEpoch"].as_u64()), (Some("applied"), Some(1000), Some(1)));
    assert!(e.result("r6")["reason"].as_str().unwrap().starts_with("schema-version"));
    let c = e.wait(|v| v["kind"] == "clock");
    assert_eq!(c["clockEpoch"], 1);
    let all = e.finish();
    let exit = all.iter().find(|v| v["kind"] == "exit").unwrap();
    assert_eq!(exit["resultOverflow"], 0);
    assert_eq!(exit["pending"], 0);
    // 요청 하나에 결과 하나
    for id in ["r1", "r2", "r3", "r4", "r5", "r6"] { assert_eq!(all.iter().filter(|v| v["requestId"] == id).count(), 1, "{id}") }
}

/// 실시간 모드: 벽시계에 맞춰 도는 오디오 스레드에 정시 예약(200ms 앞)과 이미 지난 목표(늦음)를 보냄.
#[test]
fn realtime_mode_on_time_and_late_arrival() {
    let mut e = Exec::spawn(&["--realtime"]);
    std::thread::sleep(Duration::from_millis(100));
    e.send(serde_json::json!({"kind":"clock"}));
    let c = e.wait(|v| v["kind"] == "clock");
    let now = c["frame"].as_u64().unwrap();
    assert!(now > 0, "시계가 흐름");
    let target = now + 9600; // 200ms 뒤
    e.send(req("ontime", 0, target, "defer", None));
    e.send(req("late-defer", 0, 0, "defer", Some(4800)));
    e.send(req("late-cancel", 0, 0, "cancel", None));
    e.send(req("late-asap", 0, 0, "asap", None));
    let r = e.result("ontime");
    assert_eq!((r["status"].as_str(), r["actualFrame"].as_u64()), (Some("applied"), Some(target)));
    let d = e.result("late-defer");
    assert_eq!(d["status"], "deferred-applied");
    let (af, k) = (d["actualFrame"].as_u64().unwrap(), d["deferred"].as_u64().unwrap());
    assert_eq!(af, k * 4800, "목표 0 + k·경계");
    assert!(af >= now, "닿은 뒤 첫 경계");
    assert!(d["reason"].as_str().unwrap().starts_with("late"));
    assert_eq!(e.result("late-cancel")["status"], "late-cancelled");
    let a = e.result("late-asap");
    assert_eq!(a["status"], "applied");
    assert!(a["actualFrame"].as_u64().unwrap() >= now && a["actualFrame"].as_u64().unwrap() % 128 == 0, "닿은 블록 시작");
    let all = e.finish();
    assert_eq!(all.iter().find(|v| v["kind"] == "exit").unwrap()["resultOverflow"], 0);
}
