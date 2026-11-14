//! cw_sched — EXP-SAMPLE-SCHED-01 Rust 처리기(실험, 제품 코드 밖).
//! "다음 박자에 소리의 변조 관계 바꾸기"를 지정한 샘플에서 정확히 한 번. 정책은 TIME-01(`app/src/loop/shadow.ts`)과 같은 뜻.
pub mod control;
pub mod engine;
pub mod fm;
pub mod msg;

pub use control::{SchedControl, Scheduler, ResultReader};
pub use engine::{ClockView, Processor, PENDING_SLOTS, RECENT_IDS};
pub use fm::{FmParams, FmVoice};
pub use msg::*;
