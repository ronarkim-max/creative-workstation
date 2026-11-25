# RustAnything 조사·도입 기록 (Agent A · 2026-11-25)

> 상태: **조사·VM 시험 끝 · 프로젝트 스킬 들임(쓰기 규칙 붙임) · MCP는 켜지 않음(예시 파일만) · 제품 코드 변경 없음.**
> 사용자 지시(11-25 21:00 요지): RustAnything 도입 및 핵심 엔진 점진적 Rust 전환 — 목적은 실시간 성능·안정성·확장성·다매체 창작 능력이지 언어 전환 자체가 아님. 11-25 21:02 "막혀 있는 것은 모두 승인"(VM 안 설치·도구 받기).
> 읽은 원문: AGENTS.md · CLAUDE.md · PROJECT_VISION.md · CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY.md · OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md 전문 · rust-anything README·`docs/{install,privacy,STATUS}.md`(관련 절)·`skills/rust-anything/SKILL.md` 전문·`src/{setup,go,doctor}.rs`(관련 함수)·`Cargo.toml`·`.githooks`·`scripts/check-secrets.sh`·`npm/rust-anything/{package.json,bin}`.
> 짝 문서: `RUST_INTEGRATION_ARCHITECTURE_20261125.md`(Agent C 설계 — 커널 계약 §1).

## 1. 무엇인가 (출처를 읽고 확인한 것)
- 저장소 https://github.com/erkamyaman/rust-anything · 문서 https://rust-anything.com/ · 저자 Erkam Yaman · **MIT**(LICENSE 원문 확인) · 받은 판: crates.io `4.1.0`(= 태그 v4.1.0 `93fb0f1`), clone HEAD `c41993c`(v4.1.0 뒤 29커밋).
- 하는 일: 원본 함수를 실제로 돌려 입력·출력을 녹화(`record` → `cases.jsonl`) → 사람/에이전트가 Rust 판(`src/port.rs`)을 씀 → `build`(napi-rs `.node` 또는 wasm-bindgen) → `diff`(녹화와 비교) → `bench`(원본 vs Rust, 다리 건너는 비용 포함) → `gate`(fmt·clippy·test·unsafe·크기·모든 사례 일치). **코드를 번역하지 않는다**(README가 스스로 밝힘) — 기준(oracle)·하네스 도구.
- 세 얼굴:
  | 얼굴 | 실제 | 범위(실측) |
  |---|---|---|
  | CLI `rust-anything` | Rust 55,836줄 · `unsafe_code = "forbid"` · HTTP 클라이언트 의존성 없음 | 명령 22개(analyze·bridge·record·build·diff·bench·fuzz·profile·go·enable/disable·report·shadow·gate·package·app·mcp·setup·map·doctor·clean·refresh) |
  | MCP 서버 `rust-anything mcp`(stdio) | 같은 단계를 도구로 | VM에서 initialize·tools/list 왕복 — 도구 **21개**, 프로토콜 `2025-06-18`. `go`는 `agent` 인자를 받음 |
  | Agent Skill `skills/rust-anything/SKILL.md` | 247줄 작업 순서 글 + `whole-app.md` | CLI 바이너리 안에 같은 글이 들어 있음(setup이 쓴 글과 원문 sha256 같음) |
- 지원 범위(그쪽 STATUS 표 — 우리가 다시 확인한 것만 ✔): TS/JS 함수 → napi-rs ✔(아래 §4) · wasm-bindgen(nodejs 대상, "Verified" 표기 — 우리 미확인) · Python·C·Go·Ruby·Java 다리 · PHP·C#은 녹화만. **상태 있는 객체·클로저 공장(우리 DSP 커널 꼴)은 직접 못 다룸** → 순수 함수 겉(harness)으로 감싸서 시험함.

## 2. 안전 검토 (자동 실행·외부 통신·설치 스크립트)
| 항목 | 본 것 | 판단 |
|---|---|---|
| 외부 통신 | `docs/privacy.md`: 원격 측정 없음·코드 안 보냄. 소스 확인: `Cargo.toml`에 HTTP 클라이언트 없음, `https://` 문자열은 설치 안내 글·시험뿐. 네트워크는 **그것이 띄우는 도구**(cargo가 crates.io, `gate`가 cargo-audit DB)에서만 | 안전(코드 읽기 등급) |
| 설치 스크립트 | npm 패키지에 `postinstall` 없음(bin 래퍼가 미리 지은 바이너리를 부를 뿐) · 크레이트에 `build.rs` 없음 · `.githooks/pre-commit`는 비밀값 검사뿐이고 `git config core.hooksPath`를 직접 해야 켜짐 | 안전 |
| `setup` | **사용자 홈 설정을 고침**: `~/.claude.json` mcpServers, `~/.claude/skills/rust-anything/`, `~/.codex/config.toml` `[mcp_servers.rust-anything]`, `~/.codex/skills/…`(가짜 HOME에서 실행해 확인 — `.rust-anything.bak` 백업을 남김) | **쓰지 않음** — 프로젝트 단위로만(§3). Codex 스킬 자리가 옛 `~/.codex/skills`(지금 Codex 문서는 `~/.agents/skills`·저장소 `.agents/skills`) — 그쪽 판 차이로 보임 |
| `go --agent claude|codex` | `src/go.rs agent_command`: `claude -p --permission-mode acceptEdits --allowedTools Bash(cargo:*) Bash(rust-anything:*)` · `codex exec --full-auto -` 를 **자식으로 띄움** | **금지**(권한 넓힌 다른 에이전트를 무인으로) — 스킬 메모·Codex 예시에서 `go` 끔 |
| `enable`/`disable` | 원본 소스 파일에 표시 블록을 넣어 Rust로 바꿔 묶음(되돌림은 바이트 그대로라고 함) · MCP 표기 `destructiveHint: false` | 제품 소스에 쓰기 전 **사용자 승인**. 르네트는 커널 공장 + 스위치(설계 §1.5)로 바꿔 끼움 |
| `record`·`diff`·`fuzz`·`profile`·`gate` | **원본 코드를 실제로 실행**(README 경고: 파일·DB·네트워크를 쓰는 함수면 사례마다 그 일을 함) | 저장소 밖 작업 복사본에서만. 작품·장치에 닿는 함수 금지 |
| `app lift` | 원본 앱을 순수 Rust 앱으로(`destructiveHint: true`) | 전면 재작성 금지 → 안 씀(whole-app.md도 안 들임) |
| `doctor` | 빠진 도구의 **설치 명령을 출력**(예: rustup `curl … | sh`) — 스스로 실행하는 코드는 못 찾음(Command::new 목록에 설치기 없음) | 출력된 명령은 지시가 아닌 정보로 |
| 스킬 글 | "설치 안 됐으면 사용자에게 `cargo install` + `setup`을 하라고 하라" 등 | 믿지 않는 입력 — 르네트 메모로 덮음 |

## 3. 들인 것 (프로젝트 단위 — Claude Code·Codex 둘 다)
- `.claude/skills/rust-anything/`(Claude Code 프로젝트 스킬) · `.agents/skills/rust-anything/`(Codex 저장소 스킬 위치 — https://learn.chatgpt.com/docs/build-skills): 같은 사본 — `SKILL.md`(원문 본문 그대로 + 맨 위 르네트 메모 + 르네트 범위 description) · `LICENSE.txt`(MIT 원문) · `SOURCE.md`(출처·판·sha256·뺀 것) · `mcp.example.json` · `codex-config.example.toml`.
- 르네트 메모 핵심: 전면 재작성 금지(whole-app 길 안 씀) · `go --agent` 금지 · `enable/disable/shadow` 제품 소스에는 승인 뒤 · 원본을 실행하는 명령은 작업 복사본에서 · `setup` 안 씀 · wasm 다리는 AudioWorklet에 못 씀(§5) · 허용치는 사람이 정함.
- `find-skills` 표에 한 줄, `SKILLS_SURVEY_20261123.md` 2절에 한 줄.
- **MCP는 켜지 않음**: 루트 `.mcp.json`을 만들면 이 저장소를 여는 모든 세션(사용자 PC 포함)이 `rust-anything` 실행 파일을 찾음 — 설치 안 된 곳에서는 실패 서버가 뜨고, 설치된 곳에서는 원본을 실행하는 도구가 열림. 그래서 예시 파일만 두고 켜는 것은 승인 대기. 스킬은 CLI로도 같은 일을 함(원문도 "MCP가 없으면 CLI").
- 기존 스킬과 충돌·중복: 없음 — `codex-verify`(Codex로 독립 PASS/FAIL)와 역할이 다름(rust-anything은 같은 함수의 두 구현 비교). `td-perf`(TD 쿡 시간)·`pure-data`와도 겹치지 않음. 이름 충돌 없음.

## 4. VM 실제 설치·호출 시험 (증거 등급 같이)
| 무엇 | 결과 | 등급 |
|---|---|---|
| 설치 | `cargo install rust-anything --version 4.1.0 --locked --root /home/claude/ext-rust-anything/bin`(격리 자리, PATH·홈 설정 안 건드림) — 2코어 VM에서 약 12분 빌드, 성공 · 바이너리 sha256 `24fc090a…fd09` | 실측(VM) |
| `setup` 동작 | 가짜 HOME에서만 실행 — 위 §2 파일들 씀·백업 | 실측(가짜 HOME) |
| MCP | stdio initialize → tools/list 21개 | 실측 |
| `analyze` | 작업 복사본(`master-dsp.ts`·`drive-dsp.ts` 원본 그대로 + 겉 `master-api.ts`)에서 master-dsp 1순위(준비도 94)·drive-dsp 2순위(동적 형 12곳) — 우리 설계 §1.1 순서와 같음 | 실측 |
| `profile` | `node bench.mjs`(48000표본 × 20회) 1172ms 중 86%가 우리 코드: `step` 67%·`interpMax` 13%·`biq` 8%·`clip` 7% — 리미터 보간 FIR이 뜨거운 곳 | 실측(VM, 프로파일러 부담 포함) |
| `record` | 실제 쓰는 범위 입력 43개(`experiments/rust-anything-trial/make-inputs.py` — 표본율·클립·리미터·천장 조합). 기본 생성 입력(표본율 0·−0·1e21 등)도 한 번 녹화해 봄 — 원본이 NaN을 내거나 "Array buffer allocation failed"로 던짐(표본율 검사가 없음 · 앱에서는 AudioContext가 주므로 실사용 결함은 아님 → 질문 거리 아님) | 실측 |
| Rust 판 | `master_port.rs`(379줄 — master-dsp 클립·룩어헤드 리미터·K-가중·트루피크 그대로, f32 지연선·`Math.round`·`Math.max` NaN 전파까지 맞춤) | 우리가 씀 |
| `diff` 허용치 0 | **36/36 렌더 사례 비트까지 같음**(tanh 클립 포함) · kWeightShelf 8000Hz 한 사례만 끝자리 1ulp 차(tan·pow 라이브러리 차) | 실측(x86-64 native, glibc libm) |
| `diff` 허용치 1e-12 | 43/43 | 실측 |
| `bench` | masterRender(600 스테레오 표본) JS 319,535ns → Rust 79,625ns(**4.0배**, napi 다리·배열 복사 포함) · 계수 계산 133배 | 실측(VM 2코어 공유 — 참고값) |
| `gate` | fmt 한 번 고친 뒤 **통과**(clippy 0 · 크기 2.9배 · 생성 lib.rs의 unsafe 3곳 SAFETY 주석) | 실측 |
| 할당 0 | 세는 할당기로 `Master::step` 20만 표본 + set/reset 경로 — 할당·해제 0(세는 장치 작동도 확인) | 실측(native) |
| 블록 시간 | 48kHz·128 블록 11,250개: Rust native 평균 18.4µs·p99 37µs / JS(같은 VM, node 22) 49.6µs·p99 131µs — 예산의 0.7% / 1.9% | 실측(VM 공유, 참고) |
| wasm 빌드 | **BLOCKED** — `rustup target add wasm32-unknown-unknown`이 `static.rust-lang.org` 접속 거절(이 세션의 바깥 연결 허용 목록에 없음). 그래서 처리기용 wasm 커널·wasm-bindgen 다리는 VM에서 못 지음 | 막힘 증거(프록시 403) |
→ 뜻: 설계 §1의 1순위(`cw_master`)는 **같은 식을 Rust로 옮기면 비트까지 같은 소리**가 날 수 있고(native 기준), JS보다 빠르다는 첫 근거가 생김. wasm32에서는 Rust `libm`(compiler-builtins)이 glibc와 달라 끝자리 차가 날 수 있으므로 M1 허용치 1e-12는 그대로 둠 — wasm 측정은 위 막힘이 풀리면.

## 5. 우리 구조와의 맞음·안 맞음
- 맞음: 순수 함수·JSON 인자의 **기준 비교(record/diff)·속도 비교(bench)·완료 기준(gate)** — 설계 M1·M8을 사람 손 없이 반복하게 해 줌. 비실시간 무거운 계산(분석·내보내기 뒤 계산 — 설계 §4 3단계)에는 napi 다리까지 그대로 후보.
- 안 맞음: ① 처리기(AudioWorklet) 안: napi 불가, wasm-bindgen nodejs 대상은 `require`·`TextDecoder`가 필요해 처리기 범위에서 못 씀 → 처리기 커널은 설계 §1.2 C ABI로 직접 짓고 rust-anything은 같은 Rust 식(port.rs)을 검증하는 데 씀. ② 상태 있는 공장(masterDsp(sr) → step…)은 겉 함수로 감싸야 녹화됨(이번 `master-api.ts`). ③ `enable`(원본 파일 바꿔 묶기)은 르네트의 "듣는 소리 = 내보내는 소리" 공장 주입과 다른 길 → 쓰지 않음.

## 6. Windows·WSL2 호환 (근거 — 실 Windows 검증은 남은 일)
- 근거: README·사이트 "macOS·Linux·Windows 미리 지은 바이너리" · `docs/install.md` Windows 절: CI는 `x86_64-pc-windows-msvc`, VS Build Tools "Desktop development with C++" 필요(C 다리·네이티브 확장), GNU 대상은 CI 안 돎 · `setup.rs`가 `HOME` 없으면 `USERPROFILE` · `taskkill` 경로 있음(프로세스 끝내기).
- WSL2: 문서에 언급 없음. 리눅스 바이너리라 WSL2 안에서는 리눅스로 돌 것(추정). 단 르네트 앱·Electron·오디오 장치는 Windows 쪽이라, WSL2에서 지은 `.node`는 Windows Electron이 못 읽음(플랫폼 다름) — 처리기 wasm은 플랫폼 무관.
- **남은 일(사용자 PC)**: Windows에서 `cargo install rust-anything --locked`(또는 릴리스 바이너리) · `rustup target add wasm32-unknown-unknown` · 이 문서 §4의 같은 시험(make-inputs → record → diff → bench) · Electron ABI와 napi `.node`(필요할 때만).

## 7. Philosophy fit
- 넓힘: "Rust로 옮긴 소리가 원래 소리와 정말 같은가"를 사람이 정한 허용치로 늘 확인하는 길 — 정직한 추출(실제/추정 구분)과 타협 금지를 도구로 받침. 속도 근거 없이 옮기지 않게 함(bench 판정).
- 줄인 것 없음: 제품 코드·작품·Undo·편집 길 그대로. 쓰지 않기로 한 것(whole-app·enable·go --agent)은 철학(전면 재작성 금지·원본 보호·권한)에 맞추려 일부러 막음 — 막은 이유를 스킬 메모에 적음.

## 8. 남은 위험·승인 대기
- 승인 대기: ① 프로젝트 MCP 켜기(`.mcp.json`·`.codex/config.toml` — 예시 파일을 옮기기만 하면 됨) ② 사용자 PC 설치 ③ VM wasm 대상 받기 — `static.rust-lang.org`를 바깥 연결 허용 목록에 넣는 것은 사용자가 claude.ai 설정에서(에이전트가 못 함) ④ `enable` 같은 원본 수정 기능은 쓰지 않는 쪽 권장.
- 위험: 도구가 빠르게 바뀜(같은 날 29커밋) — 판 고정(`--version 4.1.0 --locked`) · 스킬 두 사본(.claude·.agents)이 어긋날 수 있음 · bench는 공유 VM 수치.
- 새 결함 질문 거리(FIX-OR-FEATURE-01): 없음(표본율 검사 없음은 AudioContext가 늘 주므로 결함으로 보지 않음 — 다만 WAV 내보내기에 사람이 표본율을 넣는 길이 생기면 그때 질문).

## 9. 시험 자료 위치
- `experiments/rust-anything-trial/`: `master-api.ts`(겉) · `master_port.rs`(Rust 판) · `make-inputs.py`(입력 — sha256 `ad3ad4af…46a2`가 시험 때 파일과 같음) · `bench.mjs`(profile 부하) · `rt_alloc.rs`·`block_time.rs`(크레이트 tests/에 넣어 돌림) · `js_block_time.mjs`. 생성 크레이트·녹화 파일은 VM 작업 자리 `/home/claude/ra-trial/repo/rust/master-api-rs`(저장소 밖).
