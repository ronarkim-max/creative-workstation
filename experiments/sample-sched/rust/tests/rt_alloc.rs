//! 실시간 안전(일부 증명): `process()` 안에서 힙 할당·해제가 0번인지 세는 전역 할당기로 확인한다.
//! 예약 적용·늦음(defer/asap/cancel)·취소·중복·재시작·판 올림·자리 참 거절을 모두 process 안에서 처리하게 한 뒤 센다.
//! (잠금: 코드에 Mutex 등이 없고 rtrb는 잠금 없는 SPSC — 이것은 코드 읽기로 확인, 시험으로 증명하지 않음.)
mod common;
use common::*;
use cw_sched::*;
use std::alloc::{GlobalAlloc, Layout, System};
use std::cell::Cell;

struct Counting;
thread_local! {
    static ON: Cell<bool> = const { Cell::new(false) };
    static COUNT: Cell<u64> = const { Cell::new(0) };
}
unsafe impl GlobalAlloc for Counting {
    unsafe fn alloc(&self, l: Layout) -> *mut u8 {
        let _ = ON.try_with(|on| if on.get() { COUNT.with(|c| c.set(c.get() + 1)) });
        unsafe { System.alloc(l) }
    }
    unsafe fn dealloc(&self, p: *mut u8, l: Layout) {
        let _ = ON.try_with(|on| if on.get() { COUNT.with(|c| c.set(c.get() + 1)) });
        unsafe { System.dealloc(p, l) }
    }
    unsafe fn realloc(&self, p: *mut u8, l: Layout, n: usize) -> *mut u8 {
        let _ = ON.try_with(|on| if on.get() { COUNT.with(|c| c.set(c.get() + 1)) });
        unsafe { System.realloc(p, l, n) }
    }
}
#[global_allocator]
static A: Counting = Counting;

fn counted<F: FnOnce()>(f: F) -> u64 {
    COUNT.with(|c| c.set(0));
    ON.with(|o| o.set(true));
    f();
    ON.with(|o| o.set(false));
    COUNT.with(|c| c.get())
}

#[test]
fn process_does_not_allocate_or_free() {
    let (mut ctl, mut p, mut rd, _clock) = Scheduler::new(SR, &[(NODE, P0), ("fm2", P0)]);
    let mut buf = vec![0f32; 128];
    let mut total = 0;
    total += counted(|| p.process(&mut buf));
    for i in 0..(PENDING_SLOTS - 2) { ctl.submit(&sched(&format!("a{i}"), 1000 + i as u64 * 7, Param::Index, 3.0)); }
    ctl.submit(&sched("a0", 2000, Param::Index, 3.0)); // duplicate
    ctl.submit(&ScheduleRequest::schedule("late-d", 0, 0, 10, NODE, Param::ModRatio, 2.0, LatePolicy::Defer, Some(500)));
    ctl.submit(&ScheduleRequest::schedule("late-a", 0, 0, 10, NODE, Param::ModRatio, 2.0, LatePolicy::Asap, None));
    ctl.submit(&ScheduleRequest::schedule("late-c", 0, 0, 10, NODE, Param::ModRatio, 2.0, LatePolicy::Cancel, None));
    for i in 0..4 { ctl.submit(&sched(&format!("f{i}"), 1000, Param::Index, 3.0)); } // 자리 64개 참 → slots-full
    ctl.submit(&ScheduleRequest::cancel("a3"));
    ctl.submit(&ScheduleRequest::cancel("nobody"));
    for _ in 0..20 { total += counted(|| p.process(&mut buf)); }
    ctl.set_graph_version(3);
    ctl.submit(&ScheduleRequest::schedule("g", 3, 0, 9000, NODE, Param::Index, 3.0, LatePolicy::Defer, None));
    total += counted(|| p.process(&mut buf));
    ctl.restart_device();
    for _ in 0..4 { total += counted(|| p.process(&mut buf[..37])); }
    assert_eq!(total, 0, "process 안 할당·해제 수");
    let rs = rd.poll(); // 결과 문자열 만들기는 실시간 밖
    assert!(rs.iter().any(|r| r.status == Status::StaleEpoch));
    assert!(rs.iter().any(|r| r.status == Status::DeferredApplied));
    assert!(rs.iter().any(|r| r.reason_code() == Some("slots-full")));
    assert_eq!(p.result_overflow, 0);
    // 세는 장치가 실제로 세는지(시험의 감도)
    assert!(counted(|| { let v: Vec<u8> = Vec::with_capacity(8); drop(v) }) >= 1);
}
