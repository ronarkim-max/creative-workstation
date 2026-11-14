# .contract 생성기 시험 — 결과 (EXP-SAMPLE-SCHED-01 · 2026-11-14 밤)

## 1. 생성기를 돌렸나 — **못 돌림(막힘)**
- 대상: https://github.com/Ranjeesh0701/contract (`contract check` · `contract generate -l ts|rust`) — 커밋 `d6a1b6777580503f9fe00caa4990d623298366ad`(2026-11-09), 판 0.3.0, Rust edition 2024.
- 한 것: 소스를 받아(`git clone --depth 1`) **읽기만** 함. 빌드 스크립트(build.rs) 없음 · 의존은 clap·serde·serde_json·sha2·thiserror·toml · `git`·`curl`을 부르는 곳은 `sync` 명령뿐(`src/sync/engine.rs`) — 우리가 쓸 `check`/`generate`와 무관.
- 막힌 것: 이 세션에서 그 소스를 **빌드하는 명령**(`cargo build --release --locked`, 공유 target 폴더)이 세션의 자동 안전 검사에 거절됨("Undermining Oversight"). 처음 서브 작업자에게 `cargo install --git …`을 맡기려던 것도 거절("Unauthorized Access"). 돌아가는 길을 찾지 않음 — 그래서 **생성기 출력·빌드·호환을 실행으로 확인한 증거는 없다**.
- 다시 하려면: 사용자가 이 도구의 빌드·실행을 허락(또는 사용자 PC에서 `cargo install contract` 뒤 `contract generate -i schedule.contract -l ts -o gen/schedule.ts` · `-l rust -o gen/schedule.rs`)하면 아래 3절의 예측을 실행으로 확인할 수 있다 — 요청 표에 올림.

## 2. 문법으로 담을 수 있는 것·없는 것 (README·`examples/schema.contract`·파서 `src/parser/parser.rs` 읽고 판단 — 실행 아님)
`schedule.contract`에 v1을 적어 둠(문법 검사 안 거침). 담지 못한 뜻:
- `v = 1` 고정값(문법에 상수·리터럴 형 없음 → `Int32`).
- 정수 범위(샘플 번호 ≥ 0, 경계 ≥ 1) — 범위 표기 없음.
- 상태 값의 실제 글자: `"deferred-applied"`처럼 붙임표가 든 값은 열거 식별자로 못 씀 → `deferred_applied`로 바꿔야 함(선 위의 글자가 바뀜).
- `kind`에 따라 필드가 달라지는 갈래(예약 / 취소) — 태그 붙은 합(tagged union) 없음 → 예약 전용 필드를 모두 선택(`?`)으로 풀어야 해서 "예약인데 late 없음"을 형이 막지 못함.
- `null`과 "빠뜨림"의 구분, "적용이면 actualFrame 있음" 같은 필드 사이 관계.

## 3. 생성 코드 모양 — 소스를 읽어 예측한 것(실행 확인 아님)
- Rust(`src/codegen/rust.rs`): 필드는 snake_case로 바꾸고 `#[serde(rename = "camelCase")]`를 붙임 → 필드 이름은 선 위에서 맞음. **열거는 이름 바꾸기 없이 변형 이름 그대로**(`#[serde(rename_all)]` 없음) → `deferred_applied`를 그대로 내보냄. 선택 필드 `Option<T>`에 `skip_serializing_if`가 없어 **없을 때 `null`을 씀**.
- TypeScript(`src/codegen/typescript.rs`): 선택 필드를 `field?: T`로 냄(87·91줄) → strict TS에서 **`null`이 들어오면 형이 안 맞음**. 즉 Rust가 보낸 `"actualFrame": null`을 TS 형이 받지 못하는 어긋남이 예상됨(같은 생성기 두 출력 사이). 정수는 모두 `number`(2^53 넘는 샘플 번호는 정밀도 잃음 — 48kHz에서 약 5,900년이라 실사용 문제는 아님).
- 판단: 이 실험의 메시지 한 쌍에는 지금 판(0.3.0)을 그대로 쓰기 어렵다 — 상태 글자·null 처리·갈래가 맞지 않아 결국 손으로 덧대야 함. 다만 위는 **실행하지 않은 예측**이라, 실사용 판정은 실행 확인 뒤로 미룬다.

## 4. 대신 쓴 길(지금 실험이 실제로 쓰는 것) — 버전 있는 스키마
- `schedule.v1.schema.json`(JSON Schema 2020-12 — 문서·외부 도구용) · TS 형+검사기 `app/src/loop/sched-msg.ts` · Rust serde 형+검사(`experiments/sample-sched/rust/` — 서브 작업, 결과는 그쪽 REPORT).
- 같은 견본 `fixtures/`(좋은 11 · 틀린 7)로 양쪽을 시험: TS `app/src/loop/sched-msg.test.ts`(통과 — 좋은 견본 왕복 같음 · 틀린 견본 모두 거절, 이유 확인). 틀린 견본 `bad-res-status.json`의 `"Applied"`는 생성기가 열거를 그대로 내보낼 때의 모양을 일부러 넣은 것.

읽은 원문: 실험 명세 `docs/working/EXP_SAMPLE_SCHED_20261114.md` · 생성기 README 전문 · `examples/schema.contract` · `src/codegen/rust.rs`·`typescript.rs` · `src/parser/parser.rs` 형 부분.
Philosophy fit: 정직(돌리지 못한 것을 돌렸다고 하지 않음 · 예측과 확인을 나눔) — 줄인 것 없음.
