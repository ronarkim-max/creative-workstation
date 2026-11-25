//! RUST-PUSH-01: ABI 층이 step과 같은 값 · 범위 밖 거절
#[test]
fn abi_layer_matches_step_and_rejects() {
    use cw_push::abi;
    assert_eq!(abi::init(cw_push::MAX_COUNT + 1), 0);
    assert_eq!(abi::init(100), 1);
    let mut pos: Vec<f32> = (0..400).map(|i| ((i * 37 % 200) as f32 / 100.0) - 1.0).collect(); let mut vel = vec![0f32; 400];
    let c = [0.1f32, 0.0, -0.2, 0.7, 5.0, 0.97, 1.0 / 60.0, 1.0];
    unsafe { std::ptr::copy_nonoverlapping(pos.as_ptr(), abi::ptr_pos(), 400); std::ptr::copy_nonoverlapping(c.as_ptr(), abi::ptr_c(), 8) }
    for _ in 0..30 { assert_eq!(abi::step(100, 1000), 100); cw_push::step(&mut pos, &mut vel, 100, &c, 1000); }
    let got = unsafe { std::slice::from_raw_parts(abi::ptr_pos(), 400) };
    assert_eq!(got, &pos[..]);
    assert_eq!(abi::step(101, 1000), u32::MAX);
}
