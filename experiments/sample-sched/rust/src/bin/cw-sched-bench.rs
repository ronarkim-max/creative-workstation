//! cw-sched-bench — FM 목소리 1개(바꾸는 것) + 부하 FM 목소리 N개, 48000Hz, 블록 128,
//! 120BPM 매 박마다 modRatio 변경, 30초 분량. 블록당 process 시간(평균/p50/p99/최대 ns),
//! actualFrame − targetFrame, 정확히 한 번 적용 수, 그린 샘플 = 기준 렌더(비트 단위)를 잰다.
//! 늦음 장면: 보내는 때를 난수로 흔들어 일부가 목표 뒤에 닿게 하고 정책(defer/cancel/asap)별 상태 수를 센다.
//! 사용: cargo run --release --bin cw-sched-bench -- [--n 0,16,64] [--seconds 30] [--out-dir ../bench]
//! 정직: 클라우드 컨테이너(공유 CPU)에서 잰 것 — 실제 오디오 장치·xrun 측정 아님.
use cw_sched::*;
use serde_json::json;
use std::collections::BTreeMap;
use std::time::Instant;

const SR: f64 = 48000.0;
const BLOCK: usize = 128;
const BEAT: u64 = 24000; // 120 BPM
const TARGET: &str = "fm-target";

fn voices(n: usize) -> Vec<(String, FmParams)> {
    let mut v = vec![(TARGET.to_string(), FmParams { carrier: 220.0, mod_ratio: 1.0, index: 2.0 })];
    for i in 0..n { v.push((format!("load{i}"), FmParams { carrier: 110.0 + 7.0 * i as f64, mod_ratio: 1.0 + 0.25 * (i % 4) as f64, index: 1.5 })) }
    v
}
fn ratio_for(k: u64) -> f64 { [1.0, 2.0, 1.5, 3.0][(k % 4) as usize] }

/// 기준 렌더(구성상): 한 샘플씩, 바뀌는 샘플에서 값을 바꾸고 처리기와 같은 산술로 섞음.
fn reference(vs: &[(String, FmParams)], changes: &BTreeMap<u64, Vec<f64>>, total: usize) -> Vec<f32> {
    let mut fv: Vec<FmVoice> = vs.iter().map(|v| FmVoice::new(SR, v.1)).collect();
    let g = 1.0 / (vs.len() as f64).sqrt();
    let mut out = vec![0f32; total];
    // 목소리별로(처리기와 같은 덧셈 순서: 샘플마다 0 + v0 + v1 + …)
    for (vi, v) in fv.iter_mut().enumerate() {
        for (i, o) in out.iter_mut().enumerate() {
            if vi == 0 { if let Some(cs) = changes.get(&(i as u64)) { for c in cs { v.set_mod_ratio(*c) } } }
            *o += (v.next_sample() * g) as f32;
        }
    }
    out
}

struct Xorshift(u64);
impl Xorshift { fn next(&mut self) -> u64 { let mut x = self.0; x ^= x << 13; x ^= x >> 7; x ^= x << 17; self.0 = x; x } }

struct Run { ns: Vec<u64>, results: Vec<ScheduleResult>, out: Vec<f32>, sends: Vec<(u64, ScheduleRequest)>, overflow: u64 }

/// sends: (보낼 흐름 샘플, 요청) — 그 샘플 이상인 첫 블록 시작 전에 넣는다.
fn run(vs: &[(String, FmParams)], mut sends: Vec<(u64, ScheduleRequest)>, total: usize) -> Run {
    let nodes: Vec<(&str, FmParams)> = vs.iter().map(|v| (v.0.as_str(), v.1)).collect();
    let (mut ctl, mut p, mut rd, _c) = Scheduler::new(SR, &nodes);
    sends.sort_by_key(|s| s.0);
    let mut ns = Vec::with_capacity(total / BLOCK + 1);
    let mut out = Vec::with_capacity(total);
    let mut results = Vec::new();
    let mut buf = [0f32; BLOCK];
    let mut si = 0;
    let mut frame = 0u64;
    while (frame as usize) < total {
        while si < sends.len() && sends[si].0 <= frame { if let Some(r) = ctl.submit(&sends[si].1) { results.push(r) } si += 1 }
        let n = BLOCK.min(total - frame as usize);
        let t0 = Instant::now();
        p.process(&mut buf[..n]);
        ns.push(t0.elapsed().as_nanos() as u64);
        out.extend_from_slice(&buf[..n]);
        frame += n as u64;
        results.extend(rd.poll());
    }
    Run { ns, results, out, sends, overflow: p.result_overflow }
}

fn stats(ns: &[u64]) -> serde_json::Value {
    let mut s = ns.to_vec();
    s.sort_unstable();
    let pct = |q: f64| s[((s.len() as f64 - 1.0) * q).round() as usize];
    json!({"blocks": s.len(), "meanNs": s.iter().sum::<u64>() / s.len() as u64, "p50Ns": pct(0.5), "p99Ns": pct(0.99), "p999Ns": pct(0.999), "maxNs": s[s.len() - 1],
           "blockBudgetNs": (BLOCK as f64 / SR * 1e9) as u64, "overBudgetBlocks": s.iter().filter(|&&x| x as f64 > BLOCK as f64 / SR * 1e9).count()})
}

fn on_time(n: usize, seconds: f64) -> serde_json::Value {
    let vs = voices(n);
    let total = (SR * seconds) as usize;
    let beats = total as u64 / BEAT + if total as u64 % BEAT == 0 { 0 } else { 1 };
    let mut sends = Vec::new();
    let mut changes: BTreeMap<u64, Vec<f64>> = BTreeMap::new();
    for k in 0..beats {
        let t = k * BEAT;
        sends.push((t.saturating_sub(BEAT / 2), ScheduleRequest::schedule(&format!("beat{k}"), 0, 0, t, TARGET, Param::ModRatio, ratio_for(k), LatePolicy::Defer, Some(BEAT))));
        changes.entry(t).or_default().push(ratio_for(k));
    }
    let r = run(&vs, sends, total);
    let mut per_id: BTreeMap<&str, usize> = BTreeMap::new();
    for x in &r.results { if matches!(x.status, Status::Applied | Status::DeferredApplied) { *per_id.entry(&x.request_id).or_default() += 1 } }
    let offsets: Vec<i64> = r.results.iter().filter_map(|x| x.actual_frame.map(|a| a as i64 - x.target_frame as i64)).collect();
    let refr = reference(&vs, &changes, total);
    let mismatch = (0..total).find(|&i| refr[i].to_bits() != r.out[i].to_bits());
    json!({
        "scheduled": beats, "results": r.results.len(),
        "appliedExactlyOnce": per_id.values().filter(|&&c| c == 1).count(), "appliedMoreThanOnce": per_id.values().filter(|&&c| c > 1).count(),
        "statusCounts": count_status(&r.results),
        "offsetFrames": {"min": offsets.iter().min(), "max": offsets.iter().max(), "nonZero": offsets.iter().filter(|&&o| o != 0).count()},
        "samplesMatchReference": mismatch.is_none(), "firstMismatchSample": mismatch,
        "resultOverflow": r.overflow,
        "process": stats(&r.ns),
    })
}

fn count_status(rs: &[ScheduleResult]) -> BTreeMap<String, usize> {
    let mut m = BTreeMap::new();
    for x in rs { *m.entry(serde_json::to_value(x.status).unwrap().as_str().unwrap().to_string()).or_insert(0) += 1 }
    m
}

/// 보내는 때 = 목표 − 6000 + 난수(0..12000) 샘플 → 약 절반이 목표 뒤에 닿음. 결과를 독립 계산한 기대값과 맞춰 봄.
fn late(n: usize, seconds: f64, policy: LatePolicy) -> serde_json::Value {
    let vs = voices(n);
    let total = (SR * seconds) as usize;
    let beats = total as u64 / BEAT;
    let mut rng = Xorshift(0x9E37_79B9_7F4A_7C15);
    let mut sends = Vec::new();
    for k in 1..beats {
        let t = k * BEAT;
        let send = t - 6000 + rng.next() % 12000;
        sends.push((send, ScheduleRequest::schedule(&format!("beat{k}"), 0, 0, t, TARGET, Param::ModRatio, ratio_for(k), policy, Some(BEAT))));
    }
    let r = run(&vs, sends, total);
    // 기대(처리기와 따로 계산): 닿는 샘플 = 보낸 샘플 이상인 첫 블록 시작
    let mut mismatches = 0;
    let mut late_arrivals = 0;
    for (send, q) in &r.sends {
        let arrival = send.div_ceil(BLOCK as u64) * BLOCK as u64;
        let t = q.target_frame.unwrap();
        let want: (Status, Option<u64>) = if arrival <= t { (Status::Applied, Some(t)) } else {
            late_arrivals += 1;
            match policy {
                LatePolicy::Asap => (Status::Applied, Some(arrival)),
                LatePolicy::Cancel => (Status::LateCancelled, None),
                LatePolicy::Defer => { let k = (arrival - t).div_ceil(BEAT); let at = t + k * BEAT; if (at as usize) < total { (Status::DeferredApplied, Some(at)) } else { (Status::DeferredApplied, None) } }
            }
        };
        // 30초 끝을 넘겨 미뤄진 것은 끝까지 기다리는 중(결과 없음)일 수 있음 — want.1 None + DeferredApplied 표시
        if want == (Status::DeferredApplied, None) { continue }
        let got: Vec<_> = r.results.iter().filter(|x| x.request_id == q.request_id).collect();
        if got.len() != 1 || (got[0].status, got[0].actual_frame) != want { mismatches += 1 }
    }
    json!({"policy": serde_json::to_value(policy).unwrap(), "boundaryFrames": BEAT, "sent": r.sends.len(), "lateArrivals": late_arrivals,
           "statusCounts": count_status(&r.results), "mismatchVsIndependentExpectation": mismatches, "resultOverflow": r.overflow, "process": stats(&r.ns)})
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let get = |k: &str| args.iter().position(|a| a == k).and_then(|i| args.get(i + 1)).cloned();
    let ns: Vec<usize> = get("--n").unwrap_or("0,16,64".into()).split(',').map(|s| s.parse().unwrap()).collect();
    let seconds: f64 = get("--seconds").map(|s| s.parse().unwrap()).unwrap_or(30.0);
    let out_dir = get("--out-dir").unwrap_or(concat!(env!("CARGO_MANIFEST_DIR"), "/../bench").into());
    let cpu = std::fs::read_to_string("/proc/cpuinfo").ok().and_then(|c| c.lines().find(|l| l.starts_with("model name")).map(|l| l.split(':').nth(1).unwrap_or("").trim().to_string()));
    let load = || std::fs::read_to_string("/proc/loadavg").ok().map(|s| s.trim().to_string());
    for n in ns {
        let load_before = load();
        let on = on_time(n, seconds);
        let lates = [late(n, seconds, LatePolicy::Defer), late(n, seconds, LatePolicy::Cancel), late(n, seconds, LatePolicy::Asap)];
        let j = json!({
            "experiment": "EXP-SAMPLE-SCHED-01", "engine": "rust cw_sched (cw-sched-bench, --release)",
            "machine": {"cpu": cpu, "threads": std::thread::available_parallelism().map(|x| x.get()).ok(), "note": "클라우드 컨테이너(공유 CPU, 다른 작업과 함께) — 실제 오디오 장치·xrun 측정 아님. 시간은 같은 스레드에서 process() 앞뒤 Instant. 실시간 우선순위·코어 고정 없음 → max/p99는 다른 프로세스에 밀린 시간이 섞임.", "loadavgBefore": load_before, "loadavgAfter": load()},
            "sampleRate": SR, "block": BLOCK, "bpm": 120, "beatFrames": BEAT, "seconds": seconds,
            "voices": {"target": 1, "load": n, "total": n + 1},
            "change": "modRatio every beat (1.0, 2.0, 1.5, 3.0 반복)",
            "onTime": on,
            "late": lates,
        });
        let path = format!("{out_dir}/rust-N{n}.json");
        std::fs::write(&path, serde_json::to_string_pretty(&j).unwrap() + "\n").unwrap();
        let ot = &j["onTime"];
        println!("N={n}: mean {}ns p99 {}ns max {}ns (예산 {}ns) · 적용 한 번 {}/{} · 어긋남 {} · 샘플=기준 {} → {path}",
            ot["process"]["meanNs"], ot["process"]["p99Ns"], ot["process"]["maxNs"], ot["process"]["blockBudgetNs"], ot["appliedExactlyOnce"], ot["scheduled"], ot["offsetFrames"]["nonZero"], ot["samplesMatchReference"]);
        for l in j["late"].as_array().unwrap() { println!("   late {}: 늦게 닿음 {}/{} · {} · 기대와 다름 {}", l["policy"], l["lateArrivals"], l["sent"], l["statusCounts"], l["mismatchVsIndependentExpectation"]) }
    }
}
