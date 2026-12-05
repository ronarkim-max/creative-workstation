// step()이 할당·해제를 하지 않는지 센다(설계 M5 native판). 세는 장치가 실제로 세는지도 확인.
use std::alloc::{GlobalAlloc, Layout, System};
use std::sync::atomic::{AtomicUsize, Ordering};
struct Count;
static N: AtomicUsize = AtomicUsize::new(0);
unsafe impl GlobalAlloc for Count {
    unsafe fn alloc(&self, l: Layout) -> *mut u8 { N.fetch_add(1, Ordering::SeqCst); unsafe { System.alloc(l) } }
    unsafe fn dealloc(&self, p: *mut u8, l: Layout) { N.fetch_add(1, Ordering::SeqCst); unsafe { System.dealloc(p, l) } }
}
#[global_allocator]
static A: Count = Count;
#[test]
fn step_does_not_allocate() {
    let mut m = master_api_rs::port::Master::new(48000.0);
    m.set(true, 0.8, 0.2, true, -1.0, 0.1);
    let before = N.load(Ordering::SeqCst);
    for i in 0..200_000 { let x = 1.5 * ((i as f64) * 0.03).sin(); m.step(x, -x); }
    m.set(false, 0.8, 0.2, false, -1.0, 0.1); m.set(true, 0.7, 0.3, true, -0.1, 0.05); // reset 경로 포함
    for i in 0..1000 { m.step(i as f64, 0.0); }
    assert_eq!(N.load(Ordering::SeqCst) - before, 0);
    let v = vec![1u8; 8]; drop(v);
    assert!(N.load(Ordering::SeqCst) - before >= 2, "counter works");
}
