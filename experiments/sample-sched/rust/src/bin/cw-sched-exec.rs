//! cw-sched-exec — Electron ↔ 실행기 IPC의 대역(실험). 표준 입력 JSON 줄 → 표준 출력 JSON 줄.
//!
//! 입력 줄(한 줄에 JSON 하나):
//!   ScheduleRequest v1 (`"kind":"schedule"` | `"cancel"`)            → 결과는 ScheduleResult 한 줄("kind" 없음)
//!   {"kind":"restart"}                 장치 재시작 흉내: 세대 +1, 샘플 0, 기다리던 예약 전부 stale-epoch
//!   {"kind":"graph","graphVersion":N}  처리기의 작품 판을 N으로(더 오래된 판의 기다리는 예약은 stale-graph)
//!   {"kind":"clock"}                   → {"kind":"clock","clockEpoch":E,"frame":F,"streamFrame":S,"pending":P}
//!   {"kind":"advance","frames":N}      (빠른 모드만) N 샘플을 그릴 때까지 기다림 — 늦음을 재현 가능하게 만드는 용도
//! 모드:
//!   기본(빠른 모드): 오디오 스레드는 advance로 허락된 만큼만 최대한 빨리 그린다. 입력 끝(EOF)이면 기다리는 것이 없어질 때까지 그린 뒤 끝.
//!   --realtime : 오디오 스레드가 벽시계에 맞춰 블록마다 그림(장치 흉내). EOF 뒤 기다리는 것이 없으면 끝.
//! 선택: --block 128 --sr 48000 --nodes fm1,fm2 --carrier 220 --ratio 1 --index 2 --max-frames 28800000
//! 끝날 때 {"kind":"exit","streamFrame":S,"pending":P,"resultOverflow":0} 한 줄.
use cw_sched::control::clock_now;
use cw_sched::*;
use std::io::{BufRead, Write};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

fn arg<T: std::str::FromStr>(args: &[String], name: &str, def: T) -> T {
    args.iter().position(|a| a == name).and_then(|i| args.get(i + 1)).and_then(|v| v.parse().ok()).unwrap_or(def)
}

fn println_locked(s: &str) {
    let out = std::io::stdout();
    let mut o = out.lock();
    let _ = writeln!(o, "{s}");
    let _ = o.flush();
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let realtime = args.iter().any(|a| a == "--realtime");
    let block: usize = arg(&args, "--block", 128);
    let sr: f64 = arg(&args, "--sr", 48000.0);
    let max_frames: u64 = arg(&args, "--max-frames", 48000 * 600);
    let nodes_s: String = arg(&args, "--nodes", "fm1".to_string());
    let p0 = FmParams { carrier: arg(&args, "--carrier", 220.0), mod_ratio: arg(&args, "--ratio", 1.0), index: arg(&args, "--index", 2.0) };
    let names: Vec<String> = nodes_s.split(',').map(|s| s.to_string()).collect();
    let nodes: Vec<(&str, FmParams)> = names.iter().map(|n| (n.as_str(), p0)).collect();
    let (mut ctl, mut proc_, mut rd, clock) = Scheduler::new(sr, &nodes);

    let budget = Arc::new(AtomicU64::new(0)); // 빠른 모드: 그려도 되는 흐름 샘플 수
    let rendered = Arc::new(AtomicU64::new(0)); // 흐름 샘플(세대와 무관하게 계속 증가)
    let eof = Arc::new(AtomicBool::new(false));
    let done = Arc::new(AtomicBool::new(false));
    let overflow = Arc::new(AtomicU64::new(0));

    // 오디오 스레드(흉내): Processor를 혼자 가짐. process 안에서는 할당·잠금 없음(tests/rt_alloc.rs).
    let audio = {
        let (budget, rendered, eof, done, overflow) = (budget.clone(), rendered.clone(), eof.clone(), done.clone(), overflow.clone());
        std::thread::Builder::new().name("cw-audio".into()).spawn(move || {
            let mut buf = vec![0f32; block];
            let start = Instant::now();
            loop {
                let s = rendered.load(Ordering::Acquire);
                if s >= max_frames || (eof.load(Ordering::Acquire) && proc_.idle()) { break }
                let n = if realtime {
                    let due = start + Duration::from_secs_f64(s as f64 / sr);
                    let now = Instant::now();
                    if due > now { std::thread::sleep(due - now) }
                    block
                } else {
                    let allowed = if eof.load(Ordering::Acquire) { u64::MAX } else { budget.load(Ordering::Acquire) };
                    if s >= allowed { std::thread::sleep(Duration::from_micros(50)); continue }
                    ((allowed - s) as usize).min(block)
                };
                proc_.process(&mut buf[..n]);
                rendered.store(s + n as u64, Ordering::Release);
            }
            overflow.store(proc_.result_overflow, Ordering::Release);
            done.store(true, Ordering::Release);
        }).expect("audio thread")
    };

    // 결과 쓰는 스레드(실시간 밖): 결과 고리를 비워 JSON 줄로.
    let writer = {
        let done = done.clone();
        std::thread::spawn(move || loop {
            let finished = done.load(Ordering::Acquire);
            for r in rd.poll() { println_locked(&serde_json::to_string(&r).unwrap()) }
            if finished { break }
            std::thread::sleep(Duration::from_micros(500));
        })
    };

    let stdin = std::io::stdin();
    for line in stdin.lock().lines() {
        let Ok(line) = line else { break };
        let line = line.trim();
        if line.is_empty() { continue }
        let kind = serde_json::from_str::<serde_json::Value>(line).ok().and_then(|v| v.get("kind").and_then(|k| k.as_str()).map(|s| s.to_string()).map(|k| (k, v.clone())));
        match kind.as_ref().map(|(k, v)| (k.as_str(), v)) {
            Some(("restart", _)) => { ctl.restart_device(); }
            Some(("graph", v)) => { ctl.set_graph_version(v.get("graphVersion").and_then(|g| g.as_u64()).unwrap_or(0)); }
            Some(("clock", _)) => {
                let (e, f) = clock_now(&clock);
                println_locked(&serde_json::json!({"kind":"clock","clockEpoch":e,"frame":f,"streamFrame":rendered.load(Ordering::Acquire),"pending":clock.pending.load(Ordering::Acquire)}).to_string());
            }
            Some(("advance", v)) if !realtime => {
                let n = v.get("frames").and_then(|g| g.as_u64()).unwrap_or(0);
                let to = budget.fetch_add(n, Ordering::AcqRel) + n;
                while rendered.load(Ordering::Acquire) < to.min(max_frames) && !done.load(Ordering::Acquire) { std::thread::sleep(Duration::from_micros(50)) }
            }
            _ => { if let Some(r) = ctl.submit_json(line) { println_locked(&serde_json::to_string(&r).unwrap()) } }
        }
    }
    eof.store(true, Ordering::Release);
    audio.join().unwrap();
    writer.join().unwrap();
    println_locked(&serde_json::json!({"kind":"exit","streamFrame":rendered.load(Ordering::Acquire),"pending":clock.pending.load(Ordering::Acquire),"resultOverflow":overflow.load(Ordering::Acquire)}).to_string());
}
