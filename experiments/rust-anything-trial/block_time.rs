#[test]
fn block_time() {
    let mut m = master_api_rs::port::Master::new(48000.0);
    m.set(true, 0.8, 0.2, true, -1.0, 0.1);
    let blocks = 11250; let mut sink = 0.0; let mut ts = Vec::with_capacity(blocks);
    let mut i = 0u64;
    for _ in 0..blocks { let t = std::time::Instant::now();
        for _ in 0..128 { let x = 1.3 * ((i as f64) * 0.05).sin() + 0.2 * ((i as f64) * 1.7).sin(); m.step(x, -x * 0.5); sink += m.out_l; i += 1; }
        ts.push(t.elapsed().as_nanos() as f64); }
    ts.sort_by(|a, b| a.partial_cmp(b).unwrap());
    let mean: f64 = ts.iter().sum::<f64>() / blocks as f64;
    println!("RUST block128 mean {:.0}ns p50 {:.0} p99 {:.0} sink {}", mean, ts[blocks/2], ts[blocks*99/100], sink);
}
