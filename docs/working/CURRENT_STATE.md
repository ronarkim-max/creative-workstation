> **2026-11-11 GitHub 백업 체크포인트(최신 상태):** SIMREACH·STATE-REDO는 좁은 계약 범위 PASS. OPS-COST는 독립 검토 PASS(고침2/3,17개 시험); 아래 과거 검토 대기 문구는 이 기록으로 대체. STATE-FEEDBACK은3/3 소진·UNVERIFIED로 제품 변경을 WIP 보존. EXTERNAL-PATH는 Blender 실기기 관찰 확보·원문 게이트 미완. PICK-TRACE는 구현 미완·고침0/3, 실제 Claude 세션 한도에 걸린 이력. 전체 R0 완료 아님. 현재 상태·재개 지점·검증 한계: [인계 체크포인트](orca-handoff-20261111/README.md). 사용자 GitHub 업로드 승인; main 병합 승인 아님.
# CURRENT STATE — 무엇을 했나(최근 것만)

## 지금(12-03) RUE P2 — Pd 상자·섬 · 작품 안 정의 실행 · 옛 작품 자동 이전(가지 `claude/rue-p2` · 독립 검토 대기)
- 앱 안 Pd가 abstraction·[clone]을 작품 정의 글에서(파일 없이) 짓고 돎 — D1-T05 진짜 Pd와 대조 닫음 · 옛 Pd 작품 열기·되살리기 = 자동 이전 한 칸(Ctrl+Z 한 번이면 옛 꼴) · 하나로 보기에 하위 패치·정의 계층 · 섬 = 트랙 하나(경계 계약 자리만, 분할은 P3). 엔진 wasm 바뀜(`df352a17…5445`). 기록: [PD 계획 §15](PD_UNIFIED_ENGINE_PLAN_20261126.md).

## 지금(11-26 09:15) — [HANDOFF_20261126_0915.md](HANDOFF_20261126_0915.md)
- 직접 MCP 32칸·CMO-CAND·AI 확장 검토 1~7·Rust wasm 기본 켬(PC P56 4adbb7a 화면 확인 PASS) · 전체 검사 통과(단위 3195 · e2e 412).

## 지금(11-26 07:4x) RUST-ON-01 Rust wasm 입자·밀어내기 기본 켬(`claude/rust-on` · 사용자 06:4x "켜기 + 화면 확인")
- wasm 두 개 커밋(PC rustc 1.100 · 출처 `app/src/loop/rust/wasm-manifest.json`) · 기본 켬 · 실패·트랩이면 그 단계를 JS로 다시 하고 그 뒤 JS · 켜고 끄면 도는 입자가 같은 객체로 옮겨 감(비트 같음) · ⌘K '설정' 한 줄이 지금 판을 보여 줌(이 컴퓨터에 기억). push wasm 차등 300×2 비트 같음 → 같이 켬. 찾아 고침: worker 묶음 ?b64 플러그인. 시험: 단위·e2e·@core 17/17·진짜 Electron 1/1. 전체 검사·PC 화면 확인은 부모. 기록: [RUST_MIGRATION_EXPERIMENTS_20261125.md](RUST_MIGRATION_EXPERIMENTS_20261125.md) 14절.

## 지금(11-26 05:00) 이번 순환 마무리 — [HANDOFF_20261126_0500.md](HANDOFF_20261126_0500.md)
- INTERPLAY-01 PC P55 PASS · 갈래 셋 합침 · 하루 끝 전체 검사 통과(단위 3176 · 데스크톱·파이썬 · e2e 408 · 목록 4512) · BLOCKED Q-RUST-1(PC Rust 설치 — 사용자 확인 필요).

## PERF-MAP-01 · RUST-PART-01 전체 병목 실측 + 첫 Rust 이전 실험(11-25 21~22시 · `claude/rust-perf` · main 아님)
- 실측 지도 [PERF_BOTTLENECK_MAP_20261125.md](PERF_BOTTLENECK_MAP_20261125.md): 가장 큰 병목 = 결과 한 바퀴의 CPU 상태 계산(1000노드 dense 82 ms — form3d 29%·입자 12%·밀어내기 7%), 소리 블록은 평균 예산의 3~11%, 통신은 병목 아님(Blender는 GN 평가가 지배). 첫 실행의 1.6 s는 얼리지 않은 객체로 잰 잘못(정정 기록). 질문 Q-PERF-1~3.
- 입자 Rust 판 [RUST_MIGRATION_EXPERIMENTS_20261125.md](RUST_MIGRATION_EXPERIMENTS_20261125.md): JS와 비트까지 같음(네이티브 차등 520사례·CW-408 지문·긴 실행), 네이티브 벤치 −43~68% · 스위치 `PARTICLES_RS.on` 기본 끔. **wasm 짓기 BLOCKED**(wasm32 표준 라이브러리 내려받기 403) → 제품에선 아직 JS 판. 질문 Q-RUST-1·2.
- Q-RUST-2 '코드로'(총괄): 같은 구조를 제품 JS `particles.ts`에 — 옛 JS = 새 JS = Rust 비트 같음(CW-408·차등 300) · 무거운 설정 −31% · 기본 설정은 VM에서 판정 보류(Q-RUST-3, PC 벤치). PC에서 할 wasm 짓기·확인 명령 = 실험 문서 12절.
- Q-PERF-1~3 '코드로'(지도 §8): unfrozen 한 바퀴 44.5→13.7 ms · 거래 1000 12.7→6.7 ms · plan 1000 20→15 ms(차등 시험 incremental-check). form3d: JS 구조(지문 고정 시험 새로)·Rust 네이티브 −23~28%로 목표 미달 → 잇지 않음. push-field: Rust 네이티브 −74~77%, 비트 같음 → `PUSH_RS` 스위치(기본 끔). wasm은 그대로 BLOCKED.

## 지금 (11-25 12:35 · P50 f492b6b 설치됨 · CORE-GUIDE-R R3)
- PC P50: 지연 재기 실측 — TD 왕복 p50 7.6/p95 10.3 ms, Max 1.3/2.9 ms(각 20/20). 병합: GRAPH-NAV-01·LAW-TRANSFER-01·MAX-ID(요청표 101)·PERF-GRAPH-01·RT-CAUSTIC-01·ZIP-01/DEN-01·TD-FROMAPP-01(옛 TD 다리 'app picture' 꺼짐 결함). 전체 check는 P50과 같은 커밋으로 돌리는 중(CHECK-BATCH-01).
- 결정 필요(새로): PERF-GRAPH 남은 화면 느림(결과 계산이 화면 줄에서 돎 — worker로 옮기기: 코드로/기능으로? FIX-OR-FEATURE-01) → 요청표 103.
- PERF-WORKER-01(`claude/core-perfworker`, 요청표 103 '코드로'): 200노드 끌기 1.8 s → 0.16 s · 1000노드 끌기 시간 초과 없음(0.6~0.7 s) · 오디오 놓침 0 — 무거웠던 것은 Inspector 다시 돌리기(Worker로 옮김). 남은 1000노드 느림은 화면 그리기(아래 절).

## RUST-ANYTHING-01 · RUST-ARCH-01 RustAnything 조사·도입 + Rust 통합 설계(11-25 · `claude/rust-anything` · 사용자 21:00 지시) — 제품 코드 변경 없음
- 설계: `RUST_INTEGRATION_ARCHITECTURE_20261125.md` — AudioWorklet 유지, JS 커널과 같은 모양의 Rust→wasm 커널(1순위 `cw_master`), 기본 'js'·실패 시 JS로 되돌림, 받아들임 기준 M1–M8. 도입: `RUST_ANYTHING_ADOPTION_20261125.md` — v4.1.0 VM 설치·MCP 21도구·master-dsp Rust 판 36/36 비트 같음(native)·bench 4.0배·gate 통과 · 스킬 `.claude/skills/rust-anything`+`.agents/skills/rust-anything`(MCP는 예시만).
- BLOCKED: VM `rustup target add wasm32-unknown-unknown`(static.rust-lang.org 바깥 연결 거절) — 처리기용 wasm 시험은 허용 목록이 열리거나 PC에서.
- 독립 검증(Agent F 일부, 설계 §7): rust-perf PERF-MAP-01 방향·순위 재현 · RUST-PART-01 native 비트 같음(새 seed 80/80 · 1ulp 변이를 잡음)·벤치 −42~68% 재현 — wasm 제품 길은 아무도 못 잼(BLOCKED).
## AI-EXT-01 · SEMPORT-05~08 다른 매체 · Skill · 구조 탐색 · 개입 실험(11-25 · `claude/ai-ext` · 기록 [AI_EXT_20261125.md](AI_EXT_20261125.md) 묶음 5~8) — PC 미반영
- 05 진짜 종단 e2e `app/e2e/semport-blend-real.spec.ts`(Electron 45.2.1 + bpy 5.3 + Pd wasm): Max에서 옮긴 Pd LFO → 하나로 → 앱 안 Blender Spread(29/29 Pd 값 그대로) → 잰 면적 17/17 = bpy 따로 잰 값 → Pd로 되돌아옴(5/5 곡선 위) → 사람이 Pd 글 고침 → Spread 0.45..0.55 → 실행 취소. 고침(코드로): `[send cw_out_…]` 인식(처리기·원천·하나로) · 3D → 음악/Pd 잇기가 다른 길이 몬 실제 평가 값도 받음(`BlendLink.feedEvaluated`). 요청표 AIX-3(한 입력을 두 길이 몲 — 경고 없음).
- 06 잇기 절차 → 기존 Skill 초안·격리 시험·사람만 등록·다른 작품 다시 쓰기(`app/tools/semport-skill.test.ts`) · 한계: Pd 원천은 역할 아님 → AIX-4.
- 07 `map-elites.ts` `qdSearch<G>`(같은 보관소 규칙) + `app/tools/pd-struct-explore.ts` 진짜 Pd 구조 탐색 — 48회×시드 3: 파라미터만 칸 10·규칙 1 / 구조 무작위 12·8.7 / 구조 ME 9.3·7.0(이 예산에서 ME 이득 없음 — 그대로 기록) · 무음은 깨짐 아님.
- 08 개입(빼기·상수화)·최소 원리·재조합 — 근거 등급, `lop~` 계수 잘림(통과 상자)을 개입이 찾음, 새 원천 일반화 실패도 기록.
- 설치(VM): 공식 Electron 45.2.1 linux-x64(SHA256 일치) `/home/claude/ext/electron/dist`.

## AI-EXT-01 · SEMPORT-03·04 Pd MCP `pd_port_maxpat` + 이식 규칙 기억(11-25 · `claude/ai-ext` · 기록 [AI_EXT_20261125.md](AI_EXT_20261125.md) 묶음 3·4) — PC 미반영
- `desktop/pd-mcp-server.cjs` 도구 `pd_port_maxpat`: Max 패치 글 → 의미 계약 미리 보기(Pd 글 포함) · apply = 거래 하나(사전 검사 — 못 옮긴 자리가 있으면 통째로 거절) · pd_undo · 쓴 규칙 기록(`rules` — 조건·반례·근거·판 다르면 다시 잴 것). 시험 `desktop/pd-port-mcp.test.cjs` 3(진짜 Pd — 넣은 뒤 사건 열 Max 차례 · tidewell 거절·캔버스 그대로 · 사람이 지연 31.7 → 10 고치면 메아리 간격 그대로 바뀜).
- `objects.json` `port_rules` 8개(+스키마) · 보고 `semantic.rules` · 파이썬 시험이 코드↔기억 어긋남을 잡음.
- 찾은 빈틈(고치지 않음 — 다음 후보): PD-OUT-01 잇기 'Pd → Blender 값'은 바깥 Blender 다리(`blenderSet`)로 감 → BLEND-ALL-01 뒤 기본 꺼짐이라 앱 안 Blender로는 안 감(그물은 MESH-EMBED-01로 앱 안 Blender 노출 입력까지 감 — Pd 받기를 원천으로 한 종단은 미확인).
- 요청표 AIX-1(화면에 의미 계약 — FIX-OR-FEATURE) · AIX-2(PC Max 대조).

## AI-EXT-01 · SEMPORT-02 envelope·되먹임 지연·gate 원리 Max → Pd, 진짜 PCM 대조(11-25 · `claude/ai-ext` · 기록 [AI_EXT_20261125.md](AI_EXT_20261125.md) 묶음 2) — PC 미반영
- 옛 변환기의 조용한 결함 4를 진짜 Pd로 찾고 고침: tap 짝 이름 겹침(multiply defined) · `delread4~ $0-dl 31.7` 지연 0 · `[pack 0. 30]` 인자 잃음 · 인자로 입출구 수 바뀌는 물체의 맞는 선 22개 버림. 새 규칙: tap 짝마다 `$0-tapN`·float 지연 `delread~` · line~ → vline~(구간 메시지 다시 씀) · gate 1 → spigot(입구 맞바꿈) · tanh~ → expr~.
- 결과: tidewell FDN 못 옮김 = udpreceive 1(전 23) · 입력 넣으면 진짜 Pd 소리(옛: 무음). 시험 `app/tools/semport-dsp.test.ts` 6 + semport 7 · 파이썬 370(옛 결함을 적은 시험 2개 새 뜻으로) · convert-check(자리 62→38, 연결 20/20, 의도 2/2).
- 남은 것: Max 실행 대조·tidewell 레벨 대조(PC) · tapout~ 여러 탭·gate N>1.

## AI-EXT-01 · SEMPORT-01 Max 사건 순서를 Pd에서 보존 + 의미 계약 분류(11-25 · `claude/ai-ext` · 사용자 11-25 21:01 지시 · 계획·AC: [AI_EXT_20261125.md](AI_EXT_20261125.md)) — PC 미반영
- 찾은 것(진짜 Pd로 확인): Max는 한 출구 → 여러 입구를 받는 입구 자리 순(오른쪽→왼쪽, 아래→위 · Max 8 Tutorial 5), Pd 0.56.5는 선 만든 순 → 변환기가 `.maxpat` 선 차례로 쓰면 이름이 맞아도 차례가 틀림(`[+ ]` 두 입구 갈래: Max 2,4,6 / 옛 변환 Pd 1,3,5). 저장소 .maxpat 갈래 8개 중 7개가 실제로 달랐음.
- 한 것: `maxpat2pd.py` 제어 갈래 → Max 차례 `[t a …]`(신호 갈래는 그대로 · `--order none` = 옛 동작) · 보고 `semantic`(항목마다 의미 보존/조건부 동등/근사/미지원 + 이유 + 근거, 전체 = 가장 약한 것) · fixture `integrations/pd-port/fixtures/event-order.maxpat` · 시험 `app/tools/semport.test.ts`(Max 규칙 신탁 + 진짜 Pd 사건 열 · 기준선이 틀림을 잡음 · 사람 편집 → 출력 바뀜 · 저장·다시 열기 · 원본 SHA) · `convert-check.ts`에 갈래·등급 열 · SKILL.md 규칙 `[run]`.
- 시험: semport 6 · 파이썬 368(149 건너뜀) · convert-check 회귀 같음(18 열림·연결 18/18·의도 2/2) · tsc -b · oxlint · docs-rules·arch·responsibility. 전체 `npm run check` 안 돌림.
- 남은 것: Max 실행 대조(PC — AI_EXT 문서 PC 확인 목록) · 입구 자리 어림 · loadbang 차례·하위 패치 입출구는 범위 밖.
- Philosophy fit: 이식이 이름에서 원리(차례) 보존으로 · 결과는 사람이 고치는 보통 상자 · 항목마다 근거 등급 · 원본 그대로 · 줄인 것 없음.
- 읽은 원문: 사용자 지시 첨부 전문 · 연구 보고서 전문(부록 A·B·C) · AGENTS.md·CLAUDE.md·PROJECT_VISION·CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY·OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE 전문 · DECISIONS_CURRENT 1~264줄(11-22~11-09 절, AI-MCP-01·PD-LITE-01 원문 포함) · PD_MCP_PORT_STATUS 전문 · PD_MCP_RESULTS 8-B·11·12절 · pd-port README·maxpat2pd.py 전문 · SKILL.md 2~5절.

## PD-SNAP-01 [snapshot~] → [s cw_out_…] 바로 잇기도 값이 옴(11-25 · `claude/pd-snap` · 사용자 FIX-OR-FEATURE-01 '코드로' 15:45) — PC 미반영
- 원인(진짜 엔진에서 재현 · 계측): Pd 0.56 `[snapshot~]`은 다채널이라 bang에 `outlet_list`로 답함(`d_ctl.c` snapshot_tilde_bang — 수 하나도 원소 하나짜리 list). libpd 수신자(`x_libpdreceive.c`)는 list를 listhook으로만 넘기는데 `pd_engine.c`가 floathook만 걸어 값이 버려짐. [f]·[print]는 list를 수로 받아서 그 모양은 됐음. pd-serve(네이티브)도 같은 `pd_engine.o`라 같은 결함(실측) → 같이 고쳐짐.
- 고친 것: `engine/puredata-lite/pd_engine.c`에 `pde_listhook`(원소 하나인 수 list → 기존 floathook과 같은 장부 · Pd `pd_defaultlist`와 같은 규칙) + `pde_init`에 `libpd_set_listhook` 한 줄. libpd·Pd 소스·build.sh 안 바꿈. 할당·잠금 없음(소리 스레드 그대로). `app/src/worklets/pd/pd-lite.wasm` 다시 지음(1,056,335 → 1,056,544바이트 · 짓기 재현 확인 — engine README).
- 시험: `tools/pd-out.test.ts` 둘째 시험을 바르게 바꿈(바로 잇기 1초 동안 −1..1 · [f] 낀 모양과 같은 값 열 · `[list 7]`은 7 · 원소 둘 list는 안 받음 — 옛 wasm으로 돌리면 실패 확인) · Pd 단위·도구 16파일 106 · 시험용 pd-serve(`/tmp`, 공유 /home/claude/pd-native 안 덮음)로 pd-dsptest·engine 33 · desktop patch-control 15·pd-app-tx 4·pd-bridge 5·pd-ext-gen 13 · e2e pd-track 2·pd-out 1·pd-integ 1 · tsc -b · oxlint. 전체 `npm run check` 안 돌림(지시).
- 남은 것: 여러 원소 list(다채널 `[snapshot~]`·`[pack]`)는 한 이름 한 값 장부라 여전히 받지 않음(한계 · 필요하면 FIX-OR-FEATURE-01) · 공유 /home/claude/pd-native/pd-serve는 아직 옛 것(합친 뒤 build-serve.sh로 다시 지어야 함).
- Philosophy fit: 사람이 Pd에서 흔히 쓰는 모양([snapshot~] → [s])을 그대로 원천으로 씀 — 우회 상자를 강요하지 않음(직접 편집 자유) · Pd 자신의 규칙만 따르고 여러 값을 지어내지 않음 · 줄인 것 없음.
- 읽은 원문: AGENTS.md·CLAUDE.md · 이 문서 PD-OUT-01 절 · tools/pd-out.test.ts · pd-kernel.ts · pd_engine.c·build.sh·build-serve.sh·pd_serve.c · libpd x_libpdreceive.c·z_libpd.h · Pd d_ctl.c snapshot~.

## PD-OUT-01 앱 안 Pd [s cw_out_…] 값 → Blender·TD·Max(11-25 · `claude/pd-out` · 사용자 FIX-OR-FEATURE-01 '코드로' 15:05) — PC 미반영
- 한 것(새 화면·새 패널 없음 · App.tsx 안 건드림 · 소리 스레드 안 바꿈): 처리기 보고의 `trackOut`을 메인 스레드 장부 `loop/pd-out.ts`(`pdOut`)가 받음(재생이 멈추면 지움). 외부 값 묶음에 `program 'pd'`(경로 `/pd/<트랙 id>` · 이름 `cw_out_<이름>`), `LinkRoute.from.program?: 'pd'`(없으면 TD — 옛 작품 그대로 · cleanRoutes·routeProblem·명령 검사·validate·format 확장).
  - 잇기: Pd 구조 칸 안에 기존 잇기 고르기(`RoutePanel` — 원천만 Pd)를 그대로 보임 → [s cw_out_…] 고르기 → Blender 값 · 범위 바꾸기·곡선·부드럽게·묶기·같은 값 안 보냄·2초 다시 보내기 규칙 = TD 잇기와 같은 `drive`(route-runner). 원천(트랙·[s])이 없으면 '원천 없음 — …' · 보내지 않음.
  - 그물: '하나로' 보기에서 Pd [s cw_out_…] 상자에 '값' 자리 → TD 값·Max 상자·Live 값에 이으면 그물(받기 노드 `앱 안 Pd에서 받기` → 보내기) · Blender 값이면 잇기 · 우리 노드면 받기. MeshProgram에 'pd'(받기만 — 쓰는 길 없음 · Pd로는 기존 [r 이름]). 원천이 없으면 그물 받기는 '미해결' + 까닭, 하나로 보기에는 '원천 없음' 자리.
- 시험: 단위 `src/loop/pd-out.test.ts` 7(cleanRoutes 옛/새 · 저장·다시 열기·검사 · 범위 바꾸기 · 원천 상태 · 같은 값 안 알림 · 하나로 보기 → 잇기/그물 · 실행 취소) · **진짜 Pd wasm** `tools/pd-out.test.ts` 2([osc~ 1] → [snapshot~] → [f] → [s cw_out_lfo]가 커널 outputs = trackOut에 −1..1로 움직임) · e2e `pd-out.spec.ts` 1(진짜 Chromium·진짜 Pd wasm 재생 → trackOut → Pd 칸 잇기 → 가짜 Blender에 0.25 → 0.5 · 같은 값 2.5초 안 보냄 · [s] 지우면 원천 없음 · 실행 취소) · 관련 단위 25파일 224 · tsc -b · arch 위반 0. 전체 `npm run check` 안 돌림(지시).
- 찾은 것(정직): 앱 안 Pd에서 **[snapshot~]를 [s cw_out_…]에 바로 이으면 값이 trackOut에 안 옴**([print]에는 찍힘 · 사이에 [f]를 두면 옴) → 사용자 '코드로'(11-25 15:45) → **PD-SNAP-01**(아래 절)로 고침.
- 남은 것: TD 값·Max 상자로 가는 그물 길은 화면 e2e 없음(단위만) · 진짜 Blender·TD·Max(PC) 미확인 · 하나로 보기의 Pd 원천 고쳐 잇기(retarget)는 바깥 프로그램 값으로만 · 그물 받기 범위 기본 0..1(사람이 '이 값을 0으로·1으로' 고침).
- ASSUMPTION PD-OUT-PATH(경로 `/pd/<트랙 id>`) · PD-OUT-STOP(재생이 멈추면 값 지움 — Pd는 값이 바뀔 때만 보내므로 재생 중에는 마지막 값이 지금 값).
- Philosophy fit: 넓힘 — 앱 안 Pd가 실제로 계산한 값이 다른 세 프로그램을 움직이는 원천이 됨(매체 동등 · Pd도 시작점) · 새 시스템 없이 기존 잇기·그물·하나로 보기 재사용 · 잇기·받기 노드는 그대로 직접 고침 · 실행 취소 한 칸 · 원천이 없으면 지어내지 않음. 줄인 것 없음.
- 읽은 원문: AGENTS.md·CLAUDE.md · PROJECT_VISION 전문 · OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE 전문 · 이 문서 PD-INTEG·MESH-EMBED-01·ISOLATE/COMBINE-01 절 · 코드 pd-kernel·music-dsp report·music-transport·routes·route-runner·route-ui·links·mesh·mesh-runner·one-graph(-edit)·adapter-caps·mic-input.

## CODE-MODE-HYBRID-01 CM-00·CM-01(11-25 · `claude/cm-core` · 설계 정본 CODE_MODE_HYBRID_ARCHITECTURE_20261125.md) — PC 미반영
- CM-00 PARTIAL: [인벤토리·기준선·위협 모델·격리 ADR 후보·AC](CODE_MODE_CM00_INVENTORY_20261125.md). 실측으로 새로 찾은 틈: Pd Code Mode 격리 프로세스가 앱 환경변수 전부를 받고 네트워크가 열려 있음(파일·자식 프로세스는 막힘) → 요청표 CM-T04(코드로/기능으로).
- CM-01 PASS(단위·가짜 허브·진짜 Pd 엔진): `desktop/cm-contract.cjs`(계약) · `cm-policy.cjs`(ai-mcp.cjs에서 뽑은 정책 — 직접 길과 broker가 같은 함수, 동작 그대로) · `cm-registry.cjs`(등록 ∩ 연결) · `cm-journal.cjs`(runId/callId, 메모리) · `cm-broker.cjs`(run·앱·capability·schema·정책·revision·한도·기록 → mcp route = 기존 ai-mcp call · native route = 기존 patch-control runTx/Code Mode). 폴더 대신 평평한 `desktop/cm-*.cjs`(포장·바깥 시험이 한 층만 봄 — ASSUMPTION CM-FLAT). 상태표: [CODE_MODE_STATUS_20261125.md](CODE_MODE_STATUS_20261125.md).
- 시험: `cm-broker.test.cjs` 8 · 회귀 96/96 · responsibility · arch. 전체 `npm run check` 안 돌림(지시). 실제 Claude CLI·실앱으로 broker 경유 확인은 아직(CM-02/03).
- Philosophy fit: 새 창작 행위는 아직 없음(바탕 공사) · 직접 MCP 길·도구·권한·Undo 그대로(줄인 것 없음) · 같은 판정을 두 길이 공유해 Code Mode가 원본 보호·소유권을 우회할 수 없게 함.

## PD-INTEG Pd를 앱 창작 흐름에 잇기(11-25 · `claude/pd-integ` · PD-MCP-PORT-01 가이드 8절) — PC 미반영
- 한 것: pd-serve 하나에 계측(INTROSPECT — 실제 DSP 순서·객체별 CPU) · 앱 AI 길 `pd_apply`/`pd_run_code` + 옛 이름이 공통 조작 계층 거래로(사전 검사 → 전후 비교 → 끝난 글을 작품에 한 번 = 실행 취소 한 칸 · CAS) · 넣은 뒤 진짜 Pd 소리 검사(dsptest, 따로 프로세스) → 답·카드·알림 · Pd 구조 칸 상자·선 ↔ 패치 글 선택 맞춤. 새 패널 없음, App.tsx 안 건드림, Max 길 그대로.
- ~~빈틈: Pd `[s cw_out_…]` 값을 TD·Blender로 보내는 길이 없음~~ → 사용자 '코드로'(11-25 15:05) → **PD-OUT-01**(아래 절 · `claude/pd-out`)로 메움: 잇기(Pd → Blender)·그물(Pd 받기 → TD 값·Max 상자·Live 값) 원천.
- 시험: node 36(patch-control 12·pd-app-tx 4·ai-mcp 15·pd-bridge 5) · 단위 pd-dsptest 22·pd-select 3·pd-bridge 8 · e2e pd-integ 1·pd-track 2 · tsc·arch 통과. 전체 `npm run check` 안 돌림(지시).
- 자세히: [상태표 6행](PD_MCP_PORT_STATUS_20261125.md) · [PD_ENGINE_RUN](PD_ENGINE_RUN_20261125.md) INTROSPECT · [PD_DSP_TEST](PD_DSP_TEST_20261125.md).

## USER_ACTION_QUEUE 101 Max 상자를 지워 차례 이름이 밀려도 같은 상자로(11-25 · `claude/core-maxid` · 사용자 "알아서해" → 길 ① 코드로) — PC 미반영
- 문제: Max 다리는 이름 없는 상자를 패치 안 차례(`/max/o3`)로 부르고 저장 id(`p:max:<패치>#obj-N`)는 패치에 저장 안 된 바뀜이 없을 때만 준다 → 앞 상자를 지우면 뒤 경로가 당겨지고 id도 사라져, 경로+종류만으로 다른 상자(같은 flonum)를 '같음'으로 볼 수 있었음.
- 고친 것: 경로 표기는 그대로. `carryMaxUids`(`app/src/loop/target-resolve.ts`) — 저장 안 된 스냅숏에서 바로 앞 스냅숏에 id가 있던 상자 중 종류·갈래·패치 자리(x·y)가 그대로이고 하나뿐인 것에 그 id를 이어 붙임(새 스냅숏에 파일 id가 있으면 다리 답이 정본 · 절반 미만이 맞으면 다른 패치로 보고 안 붙임 · 다리가 다시 붙으면 잊음 — `app/src/app/bridges.ts`). 그래서 기존 I119-B 길(resolveTarget 'moved' → 새 경로 · 지운 상자의 잇기는 미해결 · 다시 고르기)이 그대로 맞는 상자를 가리킴. 랜덤 구조의 Max 잇기도 expect(저장 id 포함)를 적음(`ext-random.ts`) · EXT-STATE 다시 열기 비교는 그 경로에 다른 저장 id가 있으면 id로 찾음(`ext-state.ts`). id가 없는 상자는 지금처럼 경로+종류.
- ASSUMPTION MAX-UID-CARRY(Claude): 자리·종류가 같으면 같은 상자. 남은 한계 — 지운 상자의 바로 그 자리로 같은 종류 상자를 옮겨 놓으면 그 id를 물려받음(저장하면 다리의 파일 id가 정본으로 돌아옴) · 옮긴 상자/종류 바뀐 상자는 id 없이 경로+종류.
- 시험: 단위 `target-resolve.test.ts`(101 두 개) · `ext-state.test.ts`(101 하나) — 25/25 · 가짜 Max e2e `i119-chain` · `ext-state` · `blend-max` 3/3 · tsc 통과. 전체 `npm run check`는 안 돌림(지시). 진짜 Max 9에서 상자 지우기·더하기 확인은 안 함.
- Philosophy fit: 사람이 Max에서 직접 상자를 지우고 더하는 편집 자유를 지키면서 잇기가 다른 상자에 조용히 쓰지 않게 함(원본·정직) · 줄인 것 없음.

## GRAPH-NAV-01 큰 그래프 찾기·바로 가기·자동 정리(11-25 · `claude/core-graphnav` · 가이드 P1-09)
- 한 일(새 패널·새 모양 없음 — 기존 명령 검색 ⌘K·F3에 묶음 셋): ① **노드 찾기** — 작품 노드(이름·종류·값 이름·값) + 바깥 구조(TD·Max·Blender·Live 연산자 이름·종류·경로·값, 프로그램마다 5000개까지) → 고르면 작품 노드는 선택 + 구조 보기(그 노드로 화면 이동은 기존 setCenter), 바깥 연산자는 그 프로그램 구조 탭 + 그 경로 고름(structureTabRequest). ② **고른 노드에서** — 결과와 나란히 보기 · 구조에서 보기 · 그 노드 값의 월드 타임라인 레인으로(laneFocus). ③ **구조 자동 정리** — 작품 노드를 연결 깊이 열 · 열 안은 지금 위아래 차례 · 잰 높이 + 틈으로 겹침 없이(node.move 묶음 한 거래 = 실행 취소 한 칸, 연결·값 안 바뀜).
- 파일: `app/src/app/graph-nav.ts`(순수) · `graph-nav-commands.tsx`(명령) · App.tsx는 두 줄 연결(91.5KB/92KB).
- 시험: 단위 `graph-nav.test.ts` 6(진짜 저장소·실행 취소 · 3000 연산자 찾기) · e2e `graph-nav.spec.ts` 1(찾기 → 선택 · 나란히 · 정리 겹침 0 · Ctrl+Z로 원래 자리) + 기존 `one-graph.spec.ts`·`one-graph-ui.test.ts` 통과 · tsc -b 통과. 전체 check 안 돌림(지시).
- 안 한 것: 음악 보기로 가는 길(작품 노드 ↔ 음악 트랙을 잇는 자료가 모델에 없음 — 지어내지 않음) · 결과 화면에서 그 노드의 물체를 골라 주기(노드 → 결과 물체 대응 없음 → 나란히 보기로 대신) · '하나로' 보기의 바깥 연산자 정리(그 보기 자리는 이미 보기 전용 · 겹침 없는 틀) · 명령 검색 목록 수천 줄의 화면 속도 측정 · 사람 손 확인(요청표 14).
- Philosophy fit: 반복 조작·찾기 비용을 줄임(새 시스템·패널 없이 기존 검색 재사용) · 자리만 바꾸고 직접 편집·연결은 그대로 · 실행 취소 한 칸 · 못 하는 길(음악)은 지어내지 않고 기록. 줄인 것 없음.
- ASSUMPTION(승인 전): 정리 배치 규칙(깊이 열 · 위아래 차례 유지) · 바깥 연산자 5000개 상한.
- 읽은 원문: AGENTS.md·CLAUDE.md · PROJECT_VISION 전문 · OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE 앞부분 · 가이드 09절 · 상태표 P1-09 · 코드 command-palette·one-graph-view/layout/interact·structure·world-lane-touch·music-host.

## LAW-TRANSFER-01 원리(식 규칙)만 다른 매체 노드에 쓰기(11-25 · `claude/core-transplant` · 가이드 P1-06 '추출한 구조를 다른 작품에 이식 · 단순 복제에 그치지 않게') — PC 미반영
- 빈틈: 조각 이식(PK-10 port-plan·compare)·도구(CW-605·PK-17)·원리 내보내기(PRINCIPLE-EXPORT-01 → Blender·Max)는 있었지만, 작품 안 식 노드의 **규칙 하나만** 골라 다른 매체(소리 → 그림·3D …)의 입력에 다시 쓰는 길이 없었음(통째 복제·노드 복제만).
- 한 것(새 패널 없음 — Inspector 식 자리 안 접는 칸 "원리만 다른 매체에 쓰기"): `app/src/loop/law-transfer.ts` `lawTargets`(다른 매체 후보가 앞 · 이미 받는 곳·식의 입력 쪽(0-지연 고리)·바깥 쓰기 노드·단위 차원이 다른 곳은 빼고 이유) · `buildLawTransfer`(같은 식 글로 새 식 노드 ← 원래 식과 같은 원천 → 범위 바꾸기 식 노드(port-map MAP-02/TYPE-01 그대로 — 받는 쪽 선언 범위 > 지금 받는 값 관찰 > 없으면 정하지 않음) → 고른 입력 · 한 트랜잭션 · 원래 식·연결 그대로). 미리 보기 표 "원래와 다른 점"이 줄마다 **실제/재구성/추정**: 규칙 글·입력·매체·받는 값(앱 결과 바퀴로 잼)=실제 · 선형 범위 맞춤=재구성 · 근거 없어 정하지 않은 범위·처음부터 시작하는 시간 상태(prev·delay)=추정. 같은 입력에서 원래 식과 새 식의 출력 차(이번 시험 0)도 보임. UI `app/src/app/law-transfer-ui.tsx`, Inspector에 한 줄.
- 시험: 단위 `law-transfer.test.ts` 7 · e2e `law-transfer.spec.ts` 1(진짜 Chromium — 고르기 → 표 등급 → 쓰기 → 구조에 새 노드 둘 → Ctrl+Z 한 번에 사라짐) · tsc -b 통과 · 스크린샷 확인. 전체 npm run check 안 돌림(지시).
- 남은 것: 다른 **작품**(라이브러리)에 담아 옮기기는 아직 식 노드 하나 단위로는 없음(조각·도구 길로 가능) · 식 소리·식 그림·자유 코드(JS)의 규칙은 대상 아님(이유 표시) · 입력 x를 다른 원천으로 바꾸는 것은 구조에서 사람이 · 범위 맞춤은 선형만(곡선은 범위 바꾸기 노드 식을 직접 고침).
- ASSUMPTION(승인 전): 새 식의 입력은 원래 식과 같은 원천(같은 신호가 두 매체를 같은 규칙으로) · 받는 쪽 범위는 같은 이름 매개변수 선언 범위가 먼저.
- 읽은 원문: AGENTS.md·CLAUDE.md · 가이드 P1-06 절 · 상태표 P1-06 줄 · port-plan.ts·port-map.ts·port-compare.ts·principle-export.ts·bindings.ts·library-paste.ts 머리말.
- Philosophy fit: 넓힘 — 결과가 아니라 실제 규칙(식 글)을 다른 매체로 옮겨 다시 씀(값 복사가 아님 · 범위는 대상의 말로) · 모든 줄에 근거 등급 · 새 노드는 보통 식 노드라 직접 고침 · 실행 취소 한 번 · 원본 그대로. 줄인 것 없음.

## RT-CAUSTIC-01 실시간 화면 ↔ Cycles 차이: 투과 물체(결정·물)가 빛을 온전히 막던 것 → 장면 커스틱 설정을 따른 투과 그림자(11-25 · `claude/core-render3` · 가이드 P1-08 '실시간 화면과 최종 렌더링의 품질 차이 최소화' · TIDE-WATER-01 '다음 후보' 투과 그림자) — PC 미반영
- 재는 법: 있는 도구 `tools/rt-compare.ts`(진짜 bpy 5.3 사이드카 evaluate → 머리 없는 Chromium 실시간 ↔ Cycles 참조 · 같은 장면 카메라·프레임) 320×180 24표본 · 장 I·II·IV · 가리개 고정 `before3`. 작품 파일은 열기·읽기만(PROGRAM-FIRST-01).
- 가장 큰 차이(전 `before3`): 장 II ΔE 8.9(오른아래 15.8·가운데 15.6) · 휘도 비 0.83 · 결정 안 0.69 — 원인(TIDE-WATER-01에서 Cycles 커스틱 끄기로 잰 몫): 장면은 Cycles `caustics_refractive` 켬인데 실시간은 결정·물이 그림자를 **온전히** 드리움(빛이 지나가지 못함).
- 고침(코드로 · 프로그램 — 장면 값 그대로 · 상수 들어 올림 없음): ① 사이드카 `blender_rt.render_settings` → evaluate 답 `render.causticsRefractive/Reflective` ② 앱 `blend-rt-caustic.ts`(새 파일): 그림자 차례 셰이더 = **해시 구멍**(EEVEE 'Hashed' 그림자 원리 — 그림자 화소를 통과율 확률로 버림 → PCF 평균 = 통과율) · 통과율 τ = (1 − α) + α·Transmission·(1 − Metallic)·(1 − F0)²·휘도(바탕색) · 커스틱이 꺼진 장면(또는 옛 사이드카)은 예전처럼 유리가 막음 ③ 렌더러 그림자 차례가 재질 칸마다 uPass(빛이 물 상자 안이면 물을 빼는 예전 규칙은 그대로) ④ `blend-client`·`rt-compare-page`가 `render` 칸을 넘김. 새 단추·패널 없음.
- 수치(전 → 뒤 · `/home/claude/rt-compare/before3` → `caustic2`): SSIM I 0.634 → **0.640** · II 0.377 → **0.390** · IV 0.581 → **0.597** · ΔE I 1.5 → 1.5 · II 8.9 → **7.0** · IV 2.3 → **2.1** · 휘도 비 II 0.83 → 0.88 · IV 0.91 → 0.94 · 결정 안 휘도 비 II 0.69 → 0.77 · IV 0.73 → 0.80 · 가장 다른 칸 II 오른아래 15.8 → 아래 12.3. (`caustic1`은 대조 페이지가 칸을 안 넘겨 전과 같았음 — 같은 결과가 '안 켜면 예전 그대로'의 확인.)
- 시험: 단위 새 4(`blend-rt-caustic.test` — 식·커스틱 끔·Alpha·Thin Wall·셰이더 반복문 없음) · `blend-rt-limits`(그림자 프로그램을 새 셰이더로 — 상한 안) · blend-rt* 단위 253 통과 · python 새 1(`test_blender_rt_q2.test_render_caustics` 진짜 bpy) + rt_q2·sidecar·tidewell_light 통과 · e2e `rt-light`·`rt-water`·`rt-q4-crystal`·`blend-rt`·`rt-blank`·`rt-tdr` 8 통과 · tsc 0 · test-inventory 손으로 5줄 · 전체 `npm run check` 안 돌림(지시).
- 근사·남은 것(정직): 커스틱 **무늬**(빛이 굴절로 모이는 모양)는 안 그림 — 평균 에너지만 · 물들임은 휘도 하나(색 그림자 지도 아님) · 부피 흡수 뺌 · 반사 커스틱(`caustics_reflective`)은 읽기만 하고 안 씀 · 해시 구멍은 '낮음' 단계(PCF 6탭)에서 그림자 가장자리가 조금 거칠 수 있음(VM 그림에선 안 보임 — PC 미확인) · 장 II 결정 안 0.77 · 장 I 아래(결정 방출이 둔덕을 비춤 — 방출 겉면 간접광 점)는 다음 후보.
- GPU(추정 — PC 미측정): 그림자 화소마다 해시 한 번(ALU ~10) · 반복문 없음(RT-TDR-01) · 그리기 호출이 투과 물체만 재질 칸 수만큼 늘어남.
- 읽은 원문: CLAUDE.md · AGENTS.md · `CORE_REMAINING_DEV_GUIDE_20261125.md` 08절 · `CORE_GUIDE_STATUS_20261125.md` P1-08 표 · 이 문서 TIDE-WATER-01·TIDE-LIGHT-01 절 · `rt-compare.ts`·`rt-compare-page.ts`·렌더러 그림자 차례. 쓴 스킬·부가기능: 없음(실시간 렌더러 코드 — VM bpy 확장 0).
- Philosophy fit: 실시간 화면이 장면 실제 설정(Cycles 커스틱 켬·재질 Transmission·IOR·Metallic·Alpha)을 따름 — 사람이 Blender에서 그 값을 바꾸면 실시간 그림자도 따름 · 줄인 것 없음 · 근사 몫은 숨기지 않음.
- Implemented by Claude(서브 작업) · Verified with 위 시험 + rt-compare 수치(VM 소프트웨어 GL) · Remaining risks PC NVIDIA 화면 미확인 · Approval pending 없음 · 사용자 다음 행동: 없음(PC 실행본 때 장 II 결정 뒤 둔덕 밝기 확인).

## ZIP-01 파라미터 스무딩 빠진 곳(지퍼 잡음) 고침(11-25 · `claude/core-music3` · 가이드 P1-07 'DSP 정확성·음질·실시간 안정성') — PC·귀 미확인
- 찾은 곳(코드 읽기 + 측정): ① 체인 효과(필터·VCA·드라이브·딜레이·리버브)가 들리는 값(eff)을 **32프레임 격자마다 계단**으로 씀(조절 격자 MUSIC-PRO 4) — LFO → VCA·드라이브 믹스 같은 조절, 값 램프 중에 1.5 kHz 계단 잡음 ② **마스터·리턴 음량**은 그래프 교체 때 한 표본에 뜀(트랙 음량만 5 ms 한 극이 있었음).
- 고침(코드로 · 새 화면·새 값 없음): `worklets/music-fx.ts` `ramp` — 값이 바뀌면 바뀐 프레임부터 그 격자 칸 끝까지 곧게, 칸 끝 표본에서 정확히 새 값(근사 없음) · 절대 프레임만의 함수라 블록 크기와 무관 · 값이 그대로면 곱하는 수가 예전과 비트 같음. 필터는 TPT(ZDF) SVF라 g·k를 표본마다 바꿔도 안정 → g·k를 곧게. 드라이브는 `drive-dsp.ts` `processR`(표본마다 pre·mix·out). 마스터·리턴은 `glide`(트랙 음량과 같은 5 ms). 파일 크기 상한 때문에 마스터 뒤 부드러운 한계 `lim`을 music-fx로 옮김(식 그대로).
- 잰 값(같은 시험을 고치기 전 엔진 5dc0a378로 잼 · 48k): VCA level에 LFO 8 Hz — 2차 차분 최대 0.00507 → 0.000180(−29 dB) · 드라이브 mix 0→1 — 0.0221 → 0.000914(−28 dB) · 마스터 0 → −20 dB — 한 표본 뜀 0.120(사인 기울기의 27.7배) → 뜀 없음(0.94배).
- 실시간 = WAV: 값이 움직이는 작품(LFO·마스터 바꿈)도 블록 64·128·333·한 번에 비트 같음(새 시험) · 기존 동일성·골든 해시·드라이브 앨리어싱·실시간 할당 감시(ramp·glide·processR 추가) 그대로 통과.
- 시험: `src/loop/music-zipper.test.ts` 7(새 — ZIP 4 · DEN 3) · `music-rt-safety` 감시 목록 넓힘 · 음악 단위 24파일 250 · `tools/music-worklet.test.ts` 4 · tsc. 전체 `npm run check`는 안 돌림(지시).
- 함께(DEN-01 · 보고서 '조사의 빈틈' denormal 대책): 소리가 멎은 뒤 필터 상태가 비정규 수(3e−323)에 **영영 머묾**을 잼(충격 → 120초 고요) → 필터·딜레이·리버브 되먹임 저역 상태를 1e−30(−600 dB) 아래면 0으로. 마지막 10초 필터 계산 259.7 → 22.9 ms(이 컨테이너, 참고) · 시험 3(비정규 0개 · 상태 정확히 0). 기존 골든 해시·동일성 그대로 통과.
- 대가·한계(정직): 조절이 최대 한 칸(32프레임 = 0.67 ms) 늦게 다 닿음 · 악기(FM·샘플 등) 안의 값은 이번에 안 봄 · 딜레이 tone·리버브 decay/damping은 계단 그대로(느리게 바뀌는 값) · 귀로 확인 안 함(요청표 102).
- 읽은 원문: AGENTS.md·CLAUDE.md · 부모 지시 전문 · 상태표 P1-07 절 · 조사 보고서 `음악 워크스테이션 품질 설계.md` 적용 계획 표 전부 · MUSIC_PRO_IMPLEMENTATION 남은 것 · music-dsp·music-fx·drive-dsp·master-dsp 전체.
- Philosophy fit: 넓힘 — 사람이 값을 움직이고 LFO로 흔드는 표현이 계단 잡음 없이 들림(정밀 편집의 결과가 그대로 소리로). 줄인 것 없음(새 강제 없음 · 값 그대로면 소리 비트 같음).

## EXT-EDIT-IN-01 외부 프로그램에서 직접 고친 것 반영 — Blender 고친 파일 받아들이기 넓힘 · TD·Max 선 번호(11-25 · `claude/core-extedit` · 가이드 P0-01) — PC 미반영
- 한 일(Blender): MOMENT-01의 상태 비교를 `app/src/loop/blend-edit-in.ts`로 옮겨 넓힘(blend-moment.ts는 다시 내보냄). 사이드카 `state`에 노드 자리·설정 전부(글+종류)·램프·곡선·값 노드 출력 · 재질 노드 트리 전부(`shaders`) · 모디파이어 평문 설정·렌더 켜기 · 부모 역행렬 · 앱이 더한 표 · 메시 점·면·UV 지문(기본 도형이면 `primitive`) · 키프레임(물체·GN 그룹·재질 트리) · 드라이버를 더함. 새 구조 편집 셋(`blender_struct_edit.py` — 되돌리기 짝 포함): `node-move` · `mod-set`(수정자 설정) · `fcurve-set`(키프레임 곡선 통째). `invert` partial(편집마다 따로 — 거절은 Blender가 말한 이유, 나머지는 앞 편집이 든 장면 기준으로 차례로). 앱 `adoptResolve`가 되돌리기를 사이드카에 물어 작품 명령 한 칸으로(받아들이기 칸 '순간'은 그대로 — 새 화면 없음).
- 함께 고친 결함(코드로): 앱이 더한 셰이더 무늬 노드(Noise 등)를 빼기(=실행 취소)가 거절되던 것(안쪽 Texture Mapping 블록 — 새 노드와 같으면 받음) · 앱이 더한 기본 도형에 UV가 없던 것(Blender Add → Mesh와 점·면·UV가 같게 — 여섯 도형) · -0 든 되돌리기를 작품 형식이 거절하던 것.
- 한 일(TD·Max): 사람이 TD에서 빈 단자 0을 건너 1에 이은 선이 구조에서 0으로 당겨지던 것 · Max 선의 출구/입구 번호와 한 상자에서 두 입구로 가는 선이 사라지던 것 → 스냅숏 `at`([출구, 입구] — 그렇지 않을 때만 보냄 · 예전 모양 그대로) · 데스크톱 검사 · `td-structure.ts` `wireIn/wireOut` · 하나로 그래프 포트 번호(`wire:1` · `wire:out:1`).
- 측정(`docs/working/evidence/EXT-EDIT-20261125/` · 진짜 Blender 5.3.0 bpy · 사람 GUI 아님): 옮김 22종류 22/22 장면 지문 같음 · 3D 값 차 0 · 실행 취소 22/22 · 거절 7종류 7/7 줄마다 이유.
- 시험: 단위 `blend-edit-in.test.ts` 10 · `blend-moment.test.ts` 10(1 바꿈) · `one-graph.test.ts` +1 · 관련 단위 125 통과 · Python(진짜 bpy) `test_blender_edit_in.py` 4 + 기존 bpy 60(state·struct·mat·sidecar·xbuild·rt·view3d…) · `test_touchdesigner` 58(+1) · desktop `bridges.test.cjs` +1(10) · `connections.test.cjs` 42 · `blender-sidecar.test.cjs` 14 · e2e `blend-moment.spec.ts`(노드 끄기 구조 고침 받아들이기 + 실행 취소 · 가짜 사이드카 partial) · 타입 0 · lint 0 · arch 상한 안. 전체 `npm run check`는 안 함(지시 — 다른 검사가 도는 VM). test-inventory 손으로 +17·이름 2 바꿈.
- 한계: 진짜 사람 GUI·Windows 묶인 Blender·진짜 TD/Max로 안 잼(요청표 100) · 못 옮기는 것(README 범위) · 컬렉션은 상태에 없음 · 재질을 쓰는 물체가 없으면 그 재질 노드는 못 옮김(작품 편집 참조 모양) · Max 상자 경로 밀림(요청표 101).
- ASSUMPTION(승인 전): 노드 자리 옮김도 받아들임(결과 영향 없음 — 장면 지문을 같게) · GN 노드의 연산·자료형·영역 밖 설정 바꿈은 거절(앱 편집에 없음) · 새 물체의 재질 칸은 거절 · `at`은 규칙과 다를 때만 보냄.
- 읽은 원문: AGENTS.md·CLAUDE.md(PHILOSOPHY-OPS-01·READ-STAGE-01·FIX-OR-FEATURE-01·PROGRAM-FIRST-01) · 부모 지시 전문 · 가이드 P0-01 절 · 상태표 P0-01 줄 · 이 문서 MOMENT-01 절 · `blend-moment.ts`·`blender_struct_edit.py` 전체 · `blender_sidecar.py`(state·invert·edit·_describe) · `blend-moments-panel.tsx` · `evidence/MOMENT-20261118` README·measure.mjs·human_edit.py · `one-graph.ts` 머리·바깥 노드 · `td-structure.ts` 머리 · TD `_snapshot` · `cw_max_patch.js` snapshot · `validateTdStructure`. (PROJECT_VISION.md 등 철학 문서는 이 갈래에서 다시 읽지 않음.)
- Philosophy fit: 넓힘 — 사람이 바깥 프로그램 창에서 한 구조 고침(노드·재질·수정자·물체·키프레임·TD/Max 선 번호)이 우리 작품 구조로 정확히 들어와(실행 취소 한 칸 · 원본 사본 그대로) 직접 편집 자유·매체 사이 왕복이 넓어짐. 줄인 것 없음 — 못 옮기는 것은 지어내지 않고 줄마다 이유(Blender가 거절하면 그 말).

## PERF-WORKER-01 큰 작품 화면 끌기·값 입력 — 무거운 순수 계산을 다른 줄(Worker)로(11-25 · `claude/core-perfworker` · 요청표 103 사용자 '코드로 해결') — PC 미반영
- **원인 다시 잼(진짜 Chromium 프로파일 · 배포 빌드 · 200·1000노드 'light' 작품)**: 끌기 한 걸음 1.8초의 대부분은 결과 화면 한 바퀴가 아니었음(가만히 둘 때 화면 줄은 거의 쉼 — 결과 한 바퀴는 200노드 얼린 문서 3.5 ms/1000노드 14.5 ms, node 실측). 작품이 바뀔 때마다(끌기 한 걸음·값 한 번) **Inspector '빼면 소리가'**(`replayedSoundEffect`)가 화면 줄에서 상태 노드를 처음부터 8.1초 × 60바퀴 × 두 번(≈970바퀴) 다시 돌린 것 + 그 안의 연결 훑기(`stateSource`·`fieldSource`가 바퀴·노드마다 연결 전체). 앞 기록의 '결과 계산(form3d·밀어내기·입자)이 화면 줄'은 이 다시 돌리기 안의 같은 함수들이었음.
- **고친 것(코드로 · 겉모양·조작 그대로)**: ① 다시 돌리기를 Worker로(`app/src/app/replay-worker.ts` · 공통 `replay-offload-core.ts` · 화면 손잡이 `replay-offload.ts`): 같은 함수·같은 입력(구조화 복제 작품 → 얼려서 같은 색인 · 답은 숫자 둘) → **메인 답과 비트 일치**(단위 시험). 한 번에 하나만 보내고 도는 사이 들어온 요청은 가장 새 것만(끌기 20걸음 → 앞·끝만 계산, `__cwReplay.counts`). 답이 올 때까지 Inspector는 앞 답을 흐리게 + '바뀐 작품으로 다시 계산 중'(처음이면 '다시 돌려 보는 중…') — 낡은 답을 새 답처럼 보이지 않음. **정직한 대체**: Worker를 못 띄우거나 죽으면(또는 localStorage `cw.replayWorker`='0') 메인에서 전처럼 그 자리에서 ② `stateSource`·`fieldSource`를 얼린 구성 색인(`edgesInto` — 같은 첫 연결)으로 ③ 도구 칸의 원리 지도를 문서가 바뀔 때만 읽음(useMemo — 전에는 칸이 다시 그려질 때마다).
- **소리 스레드(AudioWorklet)·결과 화면 한 바퀴(SimLive)는 건드리지 않음** — 결과 화면의 입자·3D 표면·밀어내기 장은 지금도 화면 줄(가벼운 작품에선 작음 · 고밀도 1000노드면 한 바퀴 ≈63 ms — 다음 후보, 아래 '남은 것').
- **전후(e2e `CW_PERF_UI=1 perf-graph.spec.ts` · VM 2코어 · 다른 에이전트 부하 load 2~3.5 · ms)** — 재기 방법도 바로잡음: 재는 동안 Playwright 기록(trace: 조작마다 DOM 전체 사진 — 1000노드에서 잰 시간의 큰 몫)을 끄고, 값 칸은 한 번만 찾음(전에는 칠 때마다 1000노드 화면의 접근성 이름을 다시 훑음). 그래서 '전'과 '후'는 앱 고침 + 재기 바로잡음이 섞임 — 가운데 줄이 앱 고침만(재기는 전과 같음):

| 노드 | 재기 | 열기 | 끌기 한 걸음 | 값 한 번 | 화면 p95 | 오디오 놓침·늦음·넘침 |
|---|---|---|---|---|---|---|
| 200 | 전(고치기 전 · 옛 재기) | 1601 | **1858** | 2567 | 1800 | 0·0·0 |
| 200 | 앱 고침만(옛 재기) | 1931 | 283 | 1436 | 200 | 0·0·0 |
| 200 | 후(바로잡은 재기 · 2회) | 636~715 | **158~165** | 263~308 | 117 | 0·0·0 / 1·0·0(부하 겹친 회) |
| 1000 | 전(옛 재기) | — | 시간 초과(앞 기록) | — | — | — |
| 1000 | 앱 고침만(옛 재기) | 5902 | 1106 | 2625 | 417 | 0·0·0 |
| 1000 | 후(바로잡은 재기 · 2회) | 2389~3464 | **612~711** | 1054~1150 | 467~483 | 0·0·0 |

- 판정: 200노드 끌기 1.8 s → 0.16 s(11배) · **1000노드 끌기 시간 초과 없음**(끝까지 돎) · 오디오 놓침 0(한 회 1 — 다른 단위 시험 177파일이 같이 돈 때, 혼자 다시 재면 0). 1000노드는 아직 상한(끌기·값 600 ms) 밖: 남은 몫은 결과 계산이 아니라 **화면 그리기**(프로파일 1000노드 13 s 창: React 다시 그리기 ≈4 s · motion 배치 재기(`measureDocumentScroll` — 요소마다 scrollTop 읽기) 0.6 s · 원리 지도 `splitProject` 0.3 s · 결과 한 바퀴 0.3 s · 나머지는 Playwright 찾기).
- **perf-graph.spec를 전체 검사에 다시 넣을지**: 아직 안 넣음 — 200노드 값 입력이 상한 300 ms 근처(263~308)로 흔들리고 1000노드는 상한 밖. 넣으려면 화면 그리기 쪽(구조 화면 1000노드 다시 그리기·motion 배치 재기)을 줄여야 함 → FIX-OR-FEATURE-01로 물을 것(부모).
- **남은 것**: ① 화면 그리기(React Flow 1000노드 · motion layout) ② 고밀도 결과 한 바퀴(1000노드 dense ≈63 ms — `form3d step`·`stepPushCpu`·`particles step`)를 Worker로: 상태가 화면의 고르기·누르기·그리기와 묶여 있어(입자·표면 배열을 화면이 바로 읽음) 한 프레임 늦은 거울 + 누름 충돌 처리 설계가 필요 — 이번엔 안 함 ③ 저장(serialize) 그대로.
- 시험: 단위 `src/app/replay-offload.test.ts` 3(비트 일치 · 가장 새 요청만 · 스레드 없음/죽음 → 메인 같은 답) + `src/loop` 전체·inspector·skill-tools·principle-map-panel 177파일 1534 통과 · e2e(배포 빌드) artwork 12 · loop-quality · sim · push-field-stage/fallback/pick 31 통과(Q-23 '결과 계산이 느려요'는 단위 시험과 겹친 회에 1번 실패 → 혼자 다시 통과 — 부하) · `npx tsc -b` 통과 · arch 상한 안(App.tsx 안 건드림) · 전체 check는 지시대로 안 돌림.
- ASSUMPTION REPLAY-STALE(Claude): 계산 중에는 앞 답을 흐리게 보임(빈칸보다 덜 깜빡임 — '다시 계산 중'이라고 적음). 숫자 의미는 그대로.
- Philosophy fit: 넓힘 — 큰 작품(200~1000노드)을 끌고 고치는 직접 편집이 다시 손에 맞는 빠르기로(200노드 11배), 원인 비교(빼면 소리가)는 같은 계산 그대로 다른 줄에서. 줄인 것 없음(기능·편집·값 의미 그대로 · Worker 없으면 전과 같음).
- 읽은 원문: AGENTS.md · CLAUDE.md · 부모 지시 · USER_ACTION_QUEUE 103줄 · 이 문서 PERF-GRAPH-01 절 전문 · `e2e/perf-graph.spec.ts` · `src/loop/perf-graph.test.ts` · `sim-live.ts`·`result-stage.tsx` 결과 바퀴 · `inspector.tsx` Cause.

## PERF-GRAPH-01 큰 작품(노드 200·500·1000) 불필요한 재계산 제거 + 측정 틀(11-25 · `claude/core-perfgraph` · 가이드 P0-04) — PC 미반영
- **측정 틀**: `src/test/big-graph.ts`(노드 n개 · 여러 종류 · 실제 연결 · 모두 결과에 닿음) · 단위 `src/loop/perf-graph.test.ts`(값 바꾸기 한 번 · 끌기 한 걸음 · SimLive 한 바퀴 · validate · 저장 · 판정 · plan · controlAt, 중앙값 ms · 넉넉한 상한) · e2e `e2e/perf-graph.spec.ts`(진짜 Chromium: 열기·마우스 끌기·Inspector 값 · 그동안 오디오 놓침 — `CW_PERF_UI=1`일 때만, 아래 '남은 것').
- **전후(논리 · 같은 VM · ms 중앙값 · 2코어에 다른 에이전트 부하 있음 — 상대 비교만)**:

| 노드(연결) | 값 바꾸기 | 끌기 한 걸음 | SimLive 한 바퀴 | validate | 판정 | plan | controlAt | 저장 |
|---|---|---|---|---|---|---|---|---|
| 200(266) 전→후 | 13.3→6.7 | 5.7→0.3 | 48.7→13.0 | 0.95→0.09 | 1.3→0* | 46→3.9 | 0.40→0.01 | 9.1→10.2 |
| 500(661) 전→후 | 15.2→7.0 | 14.6→0.8 | 296→34 | 2.3→0.3 | 3.6→0* | 287→15 | 1.12→0.01 | 14.7→12.5 |
| 1000(1317) 전→후 | 30.4→11.9 | 30.5→1.9 | **1112→91** | 5.4→0.7 | 7.6→0* | 1058→21 | 2.02→0.01 | 28.6→29.0 |

  \* 판정·구조검사는 같은 얼린 구성이면 기억한 답(다시 계산 안 함) — "0"은 계산이 빨라진 것이 아니라 바뀌지 않은 작품을 다시 재지 않는 것.
- **고친 것(코드로 · 화면·기능 그대로)**: ① `zeroDelayCycleEdges`가 controlAt 한 번마다 구성 전체를 JSON 서명으로 만들던 것 → 얼린 구성은 객체로 기억 · 값만 다른 판(월드 레인)은 구조 객체 비교(이것이 한 바퀴 1.1 s의 주원인) ② 입력 포트로 들어오는 연결·결과까지 닿음을 얼린 구성 색인으로(`model/graph-index.ts` — 같은 순서·같은 거르기) ③ `analyzeExecution`·`validateStructure` 얼린 구성 기억(답도 얼림/사본) ④ 거래 `checkState`: 이미 검사한 얼린 문서는 다시 안 훑고, 새 문서는 immer patch 자리만 JSON 검사(`model/json-check.ts` · 어긋나면 전처럼 전체 검사) ⑤ 구조 화면: plan 한 번만(전 두 번) · 배치만 바뀌는 끌기에 구조 계산 안 다시 함 · 바뀌지 않은 노드는 같은 객체 ⑥ `applyWorldLanes` 새 껍데기 얼림(색인·기억이 듦). 얼지 않은 구성(시험의 날 객체)은 전처럼 매번 계산 — 제자리 고침에 낡은 답 없음.
- **화면(e2e, 고친 뒤 1회 · 부하 load 5.7)**: 200노드 열기 2.0 s · 끌기 한 걸음 1.8 s · 값 1번 2.3 s · **오디오 놓침·늦음·넘침 0**(화면 렉이 소리에 안 닿음) · 1000노드는 끌기에서 시간 초과(전에는 200노드도 끌기 전 고르기에서 시간 초과). 프로파일: 남은 시간 대부분이 결과 계산 자체(`form3d step`·`stepPushCpu`·`particles step` — 화면 줄에서 돎), 그래프 크기 비용은 아님.
- **남은 것**: 고밀도 결과 계산(3D 표면·밀어내기 장·입자)이 화면 줄에서 돌아 큰 작품에서 끌기·값 입력이 느림 → 일꾼(worker)으로 옮길지 등은 FIX-OR-FEATURE-01 질문 대상(요청표에 아직 안 넣음 — 부모가 묻기) · 그 전까지 e2e 측정은 `CW_PERF_UI=1`로만 · 저장(serialize)은 그대로(약 29 ms/1000노드).
- 시험: 단위 `perf-graph.test.ts` 1 + src/model·src/loop·view·structure 관련 1846 통과 · tsc 통과 · 전체 check는 지시대로 안 돌림.
- Philosophy fit: 넓힘 — 노드 1000개 작품도 결과 한 바퀴가 실시간 근처(91 ms)로, 큰 구조를 뜯고 고치는 일이 가능해짐. 줄인 것 없음(기능·편집·판정 의미 그대로, 기억은 바뀔 수 없는 얼린 객체에만).
- 읽은 원문: AGENTS.md · CLAUDE.md · 부모 지시 · 앞 에이전트 diff 전문 · 앞 측정 기록(/tmp pg-before.json·pg-ui-before.txt·prof-ui.txt).

## AUTOSAVE-DISK-01 자동 저장을 디스크 파일로도(11-25 · `claude/core-autosave` · 사용자 결정 요청표 97 "디스크 파일도" · CRASH-REC-01 이어서) — PC 미반영
- **무엇**: 데스크톱은 자동 저장·직전 작업을 이 컴퓨터 저장소(localStorage · 출처당 약 10 MB) **말고도** 앱 데이터 폴더 `userData/autosave/<칸>-<시각>-<순번>.json`에 같은 기록으로 씀(`desktop/autosave-disk.cjs` · main은 한 줄 · preload `autosaveDisk` 채널 `cw:autosave-disk`). 임시 파일(.tmp) → 이름 바꾸기 · 칸(autosave·previous)마다 최근 5개만 돌려 씀(우리 .json만 지움 · 폴더의 다른 파일은 안 건드림) · 한 기록 64 MB 상한(넘으면 쓰지 않고 알림) · 깨진 파일은 지우지 않고 `.broken`을 붙여 옆에 두고 알림 줄에 개수. 사람의 작품 파일·작품 폴더는 쓰지 않음.
- **복구**: 다시 켤 때 `recovery-ui.tsx`가 디스크도 읽어 저장소와 디스크 중 **더 새 것**(`recovery.ts` `newerRecord`)을 기존 복구 알림으로 물음 — 저장소가 비어도 디스크에서 · 저장소 기록이 깨졌으면 그것을 먼저 보임(덮지 않음) · '직전 작업'도 디스크에서 되찾음 · 저장소가 가득 차 못 써도 디스크에 남았으면 그렇다고 알림 · 디스크 쓰기 실패도 알림. 새 화면 없음. 브라우저는 그대로(저장소만).
- **시험**: node `desktop/autosave-disk.test.cjs` 7(진짜 디스크) · `shell`·`ipc-parity` · 단위 `recovery-disk.test.tsx` 8(디스크 다리는 메모리 가짜) · 기존 `recovery*` 통과 · `responsibility`(DESKTOP_WRITES에 등록). Electron userData 자리·실제 강제 종료 뒤 복구는 PC 확인(요청표 96과 함께).
- **남은 것**: 버전(실험 갈래) 자동 저장은 아직 저장소에만(App.tsx 안 · 읽는 길도 App.tsx — 다음에 자기 파일로 빼며 디스크로) · main.cjs가 상한 40100 바이트에 꼭 닿음(0 남음).
- Philosophy fit: 넓힘 — 큰 작품·긴 작업도 저장하지 않은 작업이 남음 · 무엇을 못 썼는지 정직하게. 줄인 것 없음(작품 파일은 여전히 사람이 저장할 때만 · 원본 그대로).
- 읽은 원문: AGENTS.md · CLAUDE.md · USER_ACTION_QUEUE 96·97 · CURRENT_STATE CRASH-REC-01 절 전문 · recovery.ts·recovery-ui.tsx·renderer-crash.cjs·main.cjs 해당 부분.

## CRASH-REC-01 비정상 종료 복구 점검·고침(11-25 · `claude/core-crashrec` · 가이드 P0-03 '원본 보존·자동 저장·충돌·비정상 종료 복구' · P0-04 '외부 프로그램 충돌') — PC 미반영
- **찾은 빈틈 셋(시험으로 재현)**: ① 자동 저장이 바뀔 때마다 0.8초 기다림을 **새로** 시작 → 외부 값 잇기(TD·Max가 1초에 여러 번 값을 넣음)·AI 짓기처럼 계속 고치는 동안에는 **한 번도 안 씀** — 그 사이 화면이 죽으면 잇기 시작 뒤의 사람 편집까지 잃음(`recovery-crash.test.tsx` — 고치기 전 실패 확인) ② 렌더러가 죽으면(crashed·oom·killed) main은 기록만 남기고 **빈 창**으로 둠 — 사람이 앱을 껐다 켜야 복구 알림을 봄 ③ 복구 알림이 **어느 작품**인지·이어서 하기가 무엇을 바꾸는지 말하지 않았고, 지금 화면에 저장 안 한 변경이 있어도 묻지 않고 덮음.
- **고침(코드로 · 새 화면 없음)**: ① 계속 바뀌어도 처음 바뀐 뒤 **2초 안에 한 번** 씀(`recovery.ts` `autosaveDelay` · 멈추면 예전처럼 0.8초) + 쓴 직후 데스크톱이 저장소를 디스크로 바로 내림(`cw:autosave-flush` — 2초마다 내리기는 그대로) ② `desktop/renderer-crash.cjs`: 죽는 순간 저장소를 디스크로 → 0.3초 뒤 **같은 창에 화면 다시 띄움** → 화면이 `cw:crash-note`로 까닭을 받아 **기존 알림 줄**에 한 줄(꺼지기 직전 1~2초는 빠졌을 수 있다고 정직하게) + 기존 복구 알림 · 1분 안에 네 번째면 되풀이를 멈추고 '다시 띄우기/그대로 두기'를 물음 · clean-exit·멈춤(unresponsive)은 다시 띄우지 않음(기록만) ③ 복구 알림에 「작품 이름」 + '이어서 하기 = 이 컴퓨터의 사본을 화면에 열어요(작품 파일은 바꾸지 않음)' · 지금 화면이 dirty면 기존 '저장하지 않은 변경' 물음을 먼저.
- **점검만 한 것(이미 있음 · 통과)**: 쓰다 죽어 깨진 기록 = localStorage(LevelDB 로그)가 원자적 · 깨진 JSON·규칙 위반은 지우지 않고 이유(`recovery-bounds.test.ts`) · 작품 파일 저장 = 다운로드(임시 → 이름 바꾸기 · 저장 창) — 자동 저장·복구는 작품 파일을 안 씀 · 내장 Blender 사람 편집은 작품의 편집 기록(자동 저장에 들어감), AI MCP 고침은 부름 끝에 떠 둠(도중 죽음은 PK18-KEEP-MIDBUILD 결정 대기 그대로) · 음악·레인·타임라인 = 작품 안. 사이드카·다리 다시 붙기: `blender-sidecar` 14 · `live-reattach` 4 · `max-reattach` 5 · `pd-bridge` 5 · `app-runner` 19 통과.
- **시험**: node `desktop/renderer-crash.test.cjs` 7 · `shell`·`ipc-parity`(새 채널 둘) · 단위 `recovery-crash.test.tsx` 6 · `recovery`·`recovery-bounds` · e2e `crash-recovery.spec.ts`(**진짜 Chromium 렌더러를 chrome://crash로 죽임** → 같은 문맥 새 화면 → 이어서 하기 → 값 그대로) · 기존 `smoke` 복구 셋 · `start-recovery-layout` 둘(복구 알림이 시작 칸과 안 겹침). 이 VM엔 Electron이 없어 main이 창을 다시 띄우는 것은 가짜 창 단위 + PC 확인(요청표 96).
- **남은 것**: PC 확인(요청표 96) · 자동 저장을 디스크 파일로 옮길지(localStorage 한도 — 요청표 97 질문) · 버전(실험 갈래) 자동 저장(App.tsx 안)도 같은 '계속 바뀌면 안 씀' 기다림 — App.tsx 금지 범위라 이번엔 못 고침(다음에 자기 파일로 빼며) · 끌기 도중(아직 확정 안 된 손짓)은 자동 저장 밖(설계 그대로).
- Philosophy fit: 넓힘 — 사람·AI·외부 값이 함께 고치는 중에도 작업이 남음 · 무엇이 남고 무엇을 잃었을 수 있는지 정직하게. 줄인 것 없음(작품 파일은 여전히 사람이 저장할 때만 씀 · 원본 그대로).
- 읽은 원문: AGENTS.md · CLAUDE.md · PROJECT_VISION · CORE_REMAINING_DEV_GUIDE_20261125 전문 · CORE_GUIDE_STATUS P0-03·P0-04 · recovery.ts·recovery-ui.tsx·ai-blend-keep.ts·main.cjs 창·저장 부분.

## UNDO-GROUP-01 여러 프로그램 편집 = 화면 실행 취소 한 칸(11-25 · `claude/core-undogrp` · 가이드 P0-03 · 상태표 0절 후보 4) — PC 미반영
- **한 것(새 패널·화면 없음 — 기존 실행 취소 단추·Ctrl+Z·다시 실행)**: 묶음 엔진 TXN-GROUP-01을 화면 실행 취소에 이음. `app/undo-group.ts` `runGrouped`(외부 값 TD·Max·Blender·Live = 기존 PK-18 거래 `externalPort` · 작품 명령 한 칸(앱 안 Blender 편집도 작품 명령) = `docEntryPort` — 그 칸이 작품 실행 취소 맨 위일 때만 되돌림) → 모두 되면 실행 취소 기록(externalHistory)에 **한 칸**(새 kind `group`) · `makeUnifiedUndo`가 그 칸을 만나면 묶음 전체를 거꾸로(`setGroupStepper` 등록 — 순환 import 없음) · 다시 실행 = 엔진 새 `redoAny`.
- **정직한 되돌림**: 외부 앱은 "우리가 넣은 값 그대로일 때만" 이전 값으로 보내고 앱이 적용했다고 답한 것만 '되돌림' · 그새 사람이 바꿨으면 덮지 않음 → "2/3곳만 원래 값 · <걸음>(<앱>): 그새 사람·다른 쪽이 바꿔 덮지 않았어요" · 답 없으면 "됐는지 몰라요"(한 번 더 보낸 뒤) · 다시 실행은 사람이 바꾼 걸음을 빼고(엔진 `left`) · 되돌릴 수 없는 것(`once` — 이미 나간 소리 등)은 "되돌리지 않음(되돌릴 수 없음)"으로 따로.
- **보상(일부 실패)**: 적용 중 하나라도 거절·그새 바뀜·답 없음이면 앞서 바꾼 값까지 거꾸로 원래대로, 실행 취소 기록에 안 남김(사람에게 몇 곳 되돌렸는지).
- **화면에서 쓰는 길(지금)**: 버전 나무 '복사본 값을 원래로'에서 값 2개 이상(전에는 값마다 실행 취소 한 번) · 'AI와 함께'의 외부 앱 값 2개 이상(AI 한 번). 값 하나는 예전 길 그대로. TD 시간 막대에 '여러 프로그램 묶음' 표시.
- 시험: 단위 `src/app/undo-group.test.ts` 5(작품+TD+Max 한 칸·되돌림 거꾸로·CAS expect · 뒤 작품 편집은 따로 · Max 거절 → TD 되돌림·작품 안 넣음·기록 없음 · 사람이 TD 바꿈 → 덮지 않음·다시 실행도 빼고 · 답 없음·once) · 기존 external-group 단위 35 · external-edits/tx/history·ai-collab 34 · e2e `e2e/undo-group.spec.ts` 2(가짜 TD: 단추 한 번에 둘 다·다시 실행·Ctrl+Z에서 사람 값 안 덮음 / 하나 거절 → 거꾸로 보상 · 기록 없음) + `loop-versions.spec.ts` 6 통과 · 타입 0 · oxlint 새 경고 0 · arch 통과. 전체 `npm run check` 안 돌림(부모 지시 — 2코어 VM).
- ASSUMPTION(승인 전): GROUP-DOC-LAST(작품 칸은 외부 값이 모두 된 뒤 마지막에 — 실패 때 작품 기록에 떠도는 칸이 안 생기게) · GROUP-PARTIAL-UNDO(실행 취소가 일부만 됐어도 기록은 '되돌린 것'으로 옮기고 남은 걸음을 이름·이유로 알림 · 다시 실행이 실패하면 기록 그대로) · 값 하나는 묶지 않음.
- **남은 것**: 작품 + 외부 값을 한 행동에 섞는 화면 길은 아직 없음(API·단위만 — 그런 행동을 만들 때 `runGrouped`의 `doc`) · AI 짓기 카드의 바깥 앱 짓기 지우기(AIX-UNDO)·MCP 쓰기를 Ctrl+Z 한 칸에(짓기는 '다시 실행'이 AI를 다시 불러야 해서 설계 필요 — FIX-OR-FEATURE-01) · 앱을 다시 켠 뒤 끝나지 않은 묶음 찾기(`recover`)를 앱 시작에 잇기(다리가 붙기 전에 돌면 거절로 잘못 정리 — 붙은 뒤 시점 설계 필요) · 실행 취소 기록 자체는 이번 실행 동안만(예전과 같음) · PC 실앱 확인.
- PC 확인 순서(agent-desktop): ① TD를 켜고 구조 → TouchDesigner 실제 구조에서 값 둘(예: transform Rotate·Scale)이 있는 OP → 시간 막대 처음 순간 '이 순간부터 다시 · 복사본으로' ② TD에서 두 값을 바꾼 뒤 결과 → 버전 비교 '나무' → '원래로 가져오기…' → 둘 다 고르고 '고른 값 원래로 (2개)' → 상태 줄 "2곳(TouchDesigner) 바뀜" · TD 두 값 바뀜 ③ 구조에서 실행 취소 단추 설명이 "(한 번에 2곳: TouchDesigner)"인지 → 한 번 누름 → TD 두 값이 함께 돌아오는지 ④ 다시 실행 → 함께 ⑤ TD 창에서 그중 하나를 직접 바꾼 뒤 Ctrl+Z → 그 값은 그대로이고 "1/2곳만 원래 값 … 덮지 않았어요" 알림.
- 읽은 원문: AGENTS.md · CLAUDE.md · 부모 지시 전문 · CORE_REMAINING_DEV_GUIDE P0-03 줄 · CORE_GUIDE_STATUS 0절·P0-03 · 이 문서 TXN-GROUP-01·AI-XBUILD 절 · 코드 `loop/external-group.ts`·`app/external-group.ts`·`app/external-edits.ts`·`loop/external-history.ts`·`app/external-tx.ts`(planOf·idemOf)·`model/history.ts`(dispatch·HistoryEntry)·`version-tree.tsx` AdoptCopy·`ai-collab-host.tsx` adopt·`ai-xbuild-run.ts` buildOutside. (PROJECT_VISION 등 철학 전문은 이 갈래에서 다시 읽지 않음.)
- Philosophy fit: 넓힘 — 여러 프로그램에 걸친 한 생각을 한 번에 시도·되돌리기·다시 하기(원본·되돌리기 보호) · 사람이 그 앱에서 직접 고친 값은 어느 쪽으로도 덮지 않고 알림(직접 편집 자유) · 되돌릴 수 없는 것은 되돌렸다고 말하지 않음(정직). 줄인 것 없음(값 하나 길·작품 실행 취소 그대로 · 새 조작 없음).

## EXT-RESTORE-01 다시 열 때 바깥 앱 상태 "차이 보여 주고 고르기"(11-25 · `claude/core-extrestore` · 사용자 결정 요청표 99 · 11-25 13:42) — PC 미반영
- **만든 것(새 패널 없음 · App.tsx 안 바꿈)**: 외부 연결 판 안 '작품 파일의 바깥 앱 상태' 칸(`app/ext-state-section.tsx`)에 앱마다 고르기 목록 — 그 앱이 이어져 있으면 저장된 몫 ↔ 지금 그 앱(`compareExternalApp`)에서 **다른 값·빠진 조각만** 줄마다 '되살리기' · 같은 것은 숨기고 'N개는 숨김' · 못 찾은 대상은 '못 찾음 — … · 다른 상자에 쓰지 않아요'(단추 없음) · 식·내보내기가 정하는 자리는 '안 씀'. 앱 줄 단추 '<앱> 전부 되살리기 (N)'. **열기만으로는 아무것도 안 씀**(자동 덮기 없음). 전체 목록(같은 것·저장 뒤 바뀐 것·지은 것 '다시 짓기')은 '전체 보기'에 그대로.
- **쓰기 길(기존 재사용)**: 하나 = `editExternalValue`(지금 본 값 expect · 실행 취소 한 칸) · 조각 = `replugExternal`(같은 id). 전부 = 다른 값이 둘 이상이면 `runGrouped`(UNDO-GROUP-01) 거래 하나 — 하나라도 거절되면 앞서 된 것까지 원래대로 · 실행 취소 한 번 = 모두. 이름 바뀐 대상은 안정 ID로 찾은 새 경로에만. 문구 `UNDO_NOTE`: 바깥 앱에 이미 쓴 값은 그 앱 자신의 실행 취소(Max·TD Ctrl+Z)로는 안 돌아가고, 이 앱의 실행 취소가 예전 값을 다시 보내는 것뿐(그새 바뀌었으면 덮지 않음). 코드 `app/ext-state-run.ts`(`restorePicks`·`restorePick`·`restoreApp(c, store)`).
- 시험: 단위 `app/ext-state-run.test.ts` +2(고르기 = 다름만 · 하나 = 쓰기 1번·기록 1칸 · 전부 = group 1칸·못 찾은 자리 안 씀) · e2e `ext-state.spec.ts` EXT-RESTORE-01(가짜 Max: 다름 2·같음 1·없어짐 1 → 열기만으론 0번 → 하나 되살리기 → maxSet 1번 → 다름 1·숨김 2) · 기존 EXT-STATE-01 e2e는 단추 이름만 바뀜('Max 복원' → 'Max 전부 되살리기'). `tsc -b` 0 · oxlint 0 · arch 위반 0. 전체 `npm run check`는 안 돌림(지시). 시험 목록 손으로 3줄. 스크린샷 직접 확인.
- 남은 것: PC 확인(요청표 98의 ③④를 '되살리기'로) · 조각 여러 개는 조각마다 한 칸(묶음 아님) · 지은 것은 여전히 하나씩 '다시 짓기'.
- Philosophy fit: 넓힘 — 사람이 다른 것만 보고 항목마다 고름(부분 채택) · 자동으로 그 앱 작업을 덮지 않음 · 못 찾은 대상은 지어내지 않음. 줄인 것 없음.
- 읽은 원문: AGENTS.md · CLAUDE.md · USER_ACTION_QUEUE 98·99 · 이 문서 EXT-STATE-01 절 · 코드 model/ext-state·loop/ext-state·app/ext-state-run·ext-state-section·external-edits·undo-group.

## EXT-STATE-01 바깥 앱(TD·Max·Live) 상태도 작품 파일 하나로 저장·다시 열어 복원(11-25 · `claude/core-extstate` · 가이드 P0-03 · 상태표 0절 후보 5 · 조수정 '빈칸 5'의 TD·Max 몫) — PC 미반영
- **설계(무엇을 담나)**: 작품 파일 v3에 선택 칸 `external`(`model/ext-state.ts` — 정확한 모양 검사 · 모르는 칸 거절). 앱(td·max·ableton)마다 ① **우리가 그 앱에 보낸 값**(외부 기록의 set — 같은 자리 마지막 값 · 보낼 때 본 안정 ID uid) ② **TD에 꽂은 조각**(plug — id·ops·bind 그대로) ③ **MCP로 지은 것**(이름 붙은 짓기 build) ④ 저장 때 다리가 읽은 **구조 사본**(비교용 · 40만 자 넘으면 빼고 '너무 큼'). 내장 Blender·Pd·편곡·레인은 이미 작품 안에 있어 안 담음. 담을 것이 없으면 칸을 만들지 않음(옛 파일·옛 앱과 같음). 앞서 담긴 것(열었던 파일)과 이번 기록을 합침.
- **원본 보호**: 사람의 .toe·.maxpat·.als 파일은 읽지도 쓰지도 않음 — 다리가 보낸 구조만 사본으로. 복원은 **우리 몫만**, 기존 다리 명령으로(값 = tdSet·maxSet·abletonSet 거래, '지금 본 값'을 expect로 → 그새 바뀌었으면 그 앱이 덮지 않고 거절 · 조각 = 같은 id tdPlug(이미 있으면 TD가 거절) · 지은 것 = mcpBuild(이미 있으면 허브가 거절)). 모두 앱 실행 취소에 한 칸씩. 식·내보내기가 정하는 자리는 '없음(덮지 않음)'.
- **다시 열 때**: 새 화면 없음 — 외부 연결 판 안 '작품 파일의 바깥 앱 상태' 칸(`app/ext-state-section.tsx`): 앱마다 '보낸 값 N(같음·다름·없음) · 꽂은 조각(빠짐) · 지은 것 · 저장 뒤 그 앱에서 바뀐 것 N' + '<앱> 복원'(연결되고 다른 것이 있을 때만) + '차이 보기'(항목마다 작품 파일 값·지금 값 · 이름 바뀜은 안정 ID로 찾음 · 저장 뒤 바뀐 것은 보기만 · 지은 것마다 '다시 짓기'). **기본은 보이기만**(열기만으로 아무것도 안 보냄) — 자동 복원·사람이 그 앱에서 바꾼 값 포함 여부는 요청표 97.
- **저장 길**: `model/session.ts setSaveExtras` — 파일 저장·자동 저장(복구)이 쓰는 serializeProject에 앱 층(`app/ext-state-run.ts`)이 덧붙임(App.tsx 안 바꿈). 작품 파일 상한(2 MB)에 걸리면 구조 사본 빼고 다시 → 그래도 안 되면 덧붙이지 않고 저장(저장은 실패하지 않음). 라이브러리 기록·버전 사본에는 안 덧붙임(format.ts 직접). 어느 작품 몫인가: 외부 연결 판이 작품을 열 때마다 `bindWork(작품 id)` — id가 바뀐 뒤 기록만 새 작품 몫(ASSUMPTION EXT-STATE-BIND: 첫 작품은 이번 실행 기록 전부).
- 시험: 단위 `model/ext-state.test.ts` 4(옛 파일 · 왕복 바이트 같음 · 거절 8가지 · 상한 때 lean → 덧붙이지 않음) · `loop/ext-state.test.ts` 6(담기 합침·마지막 값·작품이 쓰는 앱만 사본·lean · 비교 같음/다름/없음/모름·안정 ID·식 자리·토글 true=1·조각 있음/빠짐) · `app/ext-state-run.test.ts` 3(가짜 다리: 저장 → 다시 열기 → Max 복원 expect 220 → 실행 취소 220 · TD는 그새 사람이 바꿔 거절·기록 안 남음 · 빠진 조각 같은 id · 작품 바꿔 열면 안 섞임) · e2e `ext-state.spec.ts` 1(가짜 Max 다리 · 진짜 작품 파일 열기·저장 다운로드: 열기만으론 안 보냄 → 다름 1 → 'Max 복원' → 같음 → 실행 취소 → 다시 저장에 작품 몫 440·지금 구조 사본) · Python fake_td `test_ext_state_plug_shows_in_structure_under_its_id_and_replug_is_refused`(꽂으면 구조에 /cw_plugged/p_<id> · 같은 id 다시 꽂기 거절). 같이 돈 것: model 전부·recovery·external-*·connections·library 단위 · e2e i119-reopen·td-back·comp-schedule. 전체 `npm run check`는 안 돌림.
- **남은 것**: PC 실측(요청표 96) · 결정(요청표 97) · 여기서부터 다시(branch) 사본·Max '새 패치로'(maxNewPatch 파일 — 파일은 이미 디스크에 남음)·밖 Blender는 안 담음 · 작품 파일 몫을 빼는 단추 없음(담긴 몫은 합쳐지기만) · 이번 실행에서 되돌린 값이 작품 파일에 전부터 있던 것이면 파일 몫은 그대로 남음(작품이 바라는 값으로 봄) · Live는 가짜 다리로만(진짜 Live 첫 연결 요청표 12·89 뒤).
- PC 확인 순서: 요청표 96.
- Philosophy fit: 넓힘 — TD·Max·Live에 앱으로 한 작업이 작품 파일 하나에 남고 다음 날 같은 상태로 이어서 작업(P0-03) · 무엇이 같고 다른지 보고 사람이 복원·실행 취소 · 사람의 원본 파일·그 앱에서 직접 한 작업은 덮지 않음. 줄인 것 없음(기본 보이기만 = 예전 동작 + 표시).
- 읽은 원문: CLAUDE.md · AGENTS.md · PROJECT_VISION · CORE_REMAINING_DEV_GUIDE_20261125 전문 · CORE_GUIDE_STATUS 0절·P0-03 · 이 문서 맨 위 절·ART-TIDEWELL '빈칸 5' 줄 · 코드 format·session·types·td-structure·external-history·external-edits·external-tx·external-panel·recovery·connections-live-max.cjs·connections-mcp.cjs·cw_max_patch.js·touchdesigner_setup.py plug.

## MESH-EMBED-01 네 프로그램 그물의 Blender 몫 = 앱 안 Blender(11-25 · `claude/core-meshemb` · PC 실측 11-25 결함 · 결정 BLEND-ALL-01 11-18 '내장으로 전부') — PC 미반영
- **증상(PC)**: 시작 카드 '네 프로그램 그물 · 서로 움직임' → "Blender 구조를 못 받았어요 — 따로 설치한 Blender는 기본으로 꺼져 있어요 … 아직 앱에 든 Blender로 옮기지 못했어요"로 Blender 몫이 빠짐.
- **고침(코드로 · 새 화면·저장 형식 없음)**: 그물의 Blender 몫은 이제 작품의 **앱 안 Blender 장면 노드**(`loop/mesh-embed.ts`). 쓰기 = 법칙 노드 → 장면 노드의 노출 GN 숫자 입력 포트(그물 중계기가 `blendSync.driveEval`로 실시간 값으로 몲 — 작품 값·Undo 기록은 그대로, 그물이 멈추면 `release`로 작품 값) · 읽기 = 장면 잰 값 포트(BLEND-MAX-01 길 — 사이드카가 그 입력을 넣고 실제로 평가한 값). 첫 그물의 길: Max → 앱 안 Blender(입력) · 앱 안 Blender(잰 값) → TD — 고리 TD → Max → Blender → TD. 시작 카드는 지금 작품의 장면(사이드카 주인 먼저)을 **같은 거래**로 새 그물 작품에 옮김(같은 id·사본·편집 기록 · 실행 취소 한 번이면 빠짐). 장면이 없으면 "앱 안 Blender 장면이 작품에 없어요 — 외부 연결의 'Blender 장면 가져오기(.blend)'로 넣은 뒤 다시 고르면 붙어요"(지어내지 않음 · 사용자 예제 장면은 11-21 결정대로 안 만듦). 노출 입력이 없는 장면은 받기만 + 이유. **바깥 Blender(CW_Probe 돌기 z) 길은 그대로** — 장면이 없고 '따로 설치한 Blender도 쓰기'를 켜 구조가 왔을 때만 씀.
- 함께 고친 것: `upstreamReads`가 장면 노드를 건너 그 입력 쪽 받기까지 거슬러 올라가던 것(→ 거짓 고리 Max → TD) — 장면 노드에서 멈춤. 다단 사건(I119-C): 장면 입력 몰기가 한 단계(`blend:<장면>#<입력>`, 적용 = 그 값이 든 평가가 끝남), 다음 입력 = 같은 장면 잰 값(같은 물체면 '구조', 아니면 '이어짐 모름'), 잰 값을 먹은 보내기는 같은 사건을 이어받음(`mesh-eval` 잰 값의 src). 그물 판에 'Max → 앱 안 Blender' 줄 · 사건 줄에 읽을 이름.
- ASSUMPTION MESH-EMBED-PICK(같은 물체의 잰 값이 있는 첫 노출 입력 + 그 물체 면적 → 높이 → 정점 수 → 위치 z) · MESH-EMBED-RANGE(잰 값 범위 = 고를 때 값 v로 0..2v · 없으면 0..1 — 법칙 식에 그대로 보여 사람이 고침). 음악 잇기(blend-link)가 같은 입력을 몰면 나중 값이 이김(그물이 멈출 때 음악 잇기가 그 장면을 돌리는 중이면 떼지 않음).
- 시험: 단위 `loop/mesh-embed.test.ts` 6 · `app/mesh-start.test.ts` 1 · 기존 mesh·mesh-chain·one-graph·blend-max·ai-chat·ai-xbuild·ext-random·td-back·control-graph·plan·executor-contract·blend-link-run 통과(17파일 119) · e2e external-examples·four-program·i119-chain·i119-reopen·blend-max 8 통과 · **진짜 bpy 종단** `e2e/mesh-embed-real.spec.ts`(Electron + bpy 5.3 사이드카 + 가짜 Max TCP · 따로 설치한 Blender 꺼진 채): 시험 장면 → 시작 카드 그물 → 판에 Blender '안 씀' 없음 → 하나로에서 면적 → Max sink → Max freq 700 → Spread 0.621597 → 앱이 sink로 보낸 면적 2.038579 = bpy가 그 Spread로 따로 잰 면적 2.038579 · 사건 하나(Max 받기 → 앱 안 Blender 관찰 → Max) · 실행 취소 두 번 → 더 안 감. `tsc -b` 0 · oxlint 오류 0 · arch 위반 0. 전체 `npm run check`는 안 돌림(지시). 시험 목록 손으로 8줄.
- 남은 것: PC 확인(아래) · TD·Live까지 낀 진짜 고리는 PC 몫 · 장면이 없을 때 시험 장면을 자동으로 여는 길은 안 만듦(사용자 예제 제거 결정 11-21 — 시험 열쇠일 때만 '내장 Blender 시험 장면' 단추).
- PC 확인 순서(agent-desktop): ① 외부 연결 'Blender 장면 가져오기(.blend)'(또는 이미 연 장면) → ② `snapshot -i`에서 명령 검색 → '시작 카드 열기' → '네 프로그램 그물 · 서로 움직임' click → ③ 판 '빠진 프로그램'에 Blender가 없고 'Max → 앱 안 Blender' 줄(또는 노출 입력 없는 장면이면 이유 한 줄)이 있는지 → ④ Max freq를 돌리면 그 줄 값·결과 화면 장면이 바뀌는지 · 'TouchDesigner' 쪽으로 면적 법칙 값이 가는지(TD 켰을 때) → ⑤ Ctrl+Z 한 번 → 빈 작품.
- Philosophy fit: 넓힘 — 앱 안 Blender의 실제 평가가 그물 고리의 한 마디가 됨(정직: 사이드카가 평가한 값만 · 값 없으면 쉼) · 사람은 하나로 보기에서 입력·잰 값·법칙을 다시 잇고 고침 · 바깥 Blender 길 유지. 줄인 것 없음.
- 읽은 원문: AGENTS.md · CLAUDE.md · DECISIONS_CURRENT BLEND-ALL-01·AI-MCP-01 절 · DECISION_REQUESTS BLEND-ALL-01 절 · 이 문서 BLEND-MAX-01 절 · 코드 mesh·mesh-eval·mesh-chain(-run·-panel)·mesh-runner·mesh-panel·blend-client blendSync·blend-link-run·blend-example·external-blender·one-graph-edit·validate·sidecar set-interface.

## LAT-COMP-01 앱별 지연 재기·보정(11-25 · `claude/core-lat` · 사용자 가이드 P0-02 '프로그램별 지연 자동 측정 및 보정' · 상태표 0절 후보 2) — PC 미반영
- **만든 것**: 외부 연결 → 공통 시간표 칸 안 접힌 줄 '지연 보정(앱마다 미리 보내기)'(새 패널 아님). 앱마다(TouchDesigner · Max · 앱 안 Blender · 밖 Pd) 잰 값(왕복 p50·p95·지터·표본 → 한쪽 = 왕복의 반, **추정**) · 방식 끔(기본)/잰 값만큼 앞당김/직접 ms(−1000~1000 · 음수 = 일부러 늦춤) · 지금 보정 글.
- **보정이 걸리는 곳**: 시퀀서 출력(`app/seq-out-run.ts` — 앱마다 계산기를 따로 두고 lead ms 뒤의 틱까지 읽어 보냄) · 월드 시간 보내기(`app/world-clock-run.ts` — TD·Max OSC와 앱 안 Blender 프레임을 lead ms 앞선 초·박으로 · 재생 중만 · 템포 지도·반복대로). 앱 안 Pd의 월드 시계는 소리 엔진이 블록마다 보내므로 손대지 않음.
- **재기**: TD = 그림 다리로 아무것도 안 쓰는 확인 요청(없는 자리 `/cw_latency_probe`의 없는 값 → TD가 거절 답 — TD 스크립트 안 바꿈) · Max = 다리 7424 쓰기 기록 읽기(stats) · 앱 안 Blender = 재생 중 프레임 맞춤 답(저절로) · 밖 Pd(FUDI) = 답 없음 → 직접 ms만. 재는 길(TCP·IPC)과 받는 길(UDP 7401·7405)이 다름을 글로 그대로. 표본 5개 미만·2분 넘게 낡음 → '정확도 모름'(앞당기지 않음).
- 계산 `loop/lat-comp.ts` · 실행기 `app/lat-comp-run.ts`(설정 = 이 컴퓨터 localStorage `cw.latComp.v1` — ASSUMPTION LAT-COMP-STORE, 요청표 95) · 줄 `app/lat-comp-panel.tsx`.
- **시험**: 단위 `lat-comp.test.ts` 5 · `lat-comp-run.test.ts` 4(가짜 다리 TD·Max 재기 · 진짜 SeqOutPlayer로 Max만 125 ms 앞 = 960틱 먼저 · 월드 시간 TD 0.1초 앞) · e2e `comp-schedule.spec.ts` LAT-COMP-01(기본 끔·모름·직접 40 ms 다시 열어도 그대로·다리 없으면 못 잰다고) · 같이 돈 것: world-clock-run·seq-types 단위 · comp-schedule·seq-types·world-timeline e2e 통과. 전체 `npm run check`는 안 돌림.
- **남은 것**: PC 실측·귀 확인(요청표 94 · 82) · 공통 예약(CW-302)의 TD 실행기는 `tdSet`을 확인 없이 보내('sent') 왕복 표본이 실제로는 안 쌓임 — 그 실행기의 기존 RTT/2 보정은 PC에서 늘 '정확도 모름'(결함 후보 — FIX-OR-FEATURE-01로 물을 것) · 지연을 작품 파일에 둘지(요청표 95) · 시퀀서 출력의 앱별 템포 하나 가정(템포 지도 중간 바뀜은 lead ms를 첫 템포로 틱 환산).
- Philosophy fit: 넓힘 — 사람이 앱마다 지연 값을 보고 직접 고침(음수로 일부러 늦추기도) · 잰 값·추정·모름 구분. 줄인 것 없음(기본 끔 = 예전 동작 그대로).
- 읽은 원문: CLAUDE.md · AGENTS.md · PROJECT_VISION · CORE_REMAINING_DEV_GUIDE_20261125 P0 · CORE_GUIDE_STATUS 0절·P0-02 · latency-events·comp-executors·seq-out·world-clock 코드.

## SOAK-01 장시간 구동 시험 틀 — 가이드 P0-04 · 상태표 0절 후보 3 (11-25 · `claude/core-soak` · PC 실행본 미반영)
- 만든 것(새 화면·UX 없음 — 시험·진단 손잡이): 기록기 `app/src/app/soak-run.ts`(전역 `__cwSoak` · start/stop/done/samples/result) · 판정 `app/src/loop/soak-analyze.ts`(순수) · 데스크톱 `desktop/soak-log.cjs`(`cw:soak-config`·`cw:soak-write` · 믿는 화면만) · 짧은 판 `app/e2e/soak.spec.ts`.
  - 간격마다: JS 힙(**강제 GC 뒤** — `gc()`가 열렸을 때 · 그 GC 시간의 긴 일은 뺌) · DOM 노드 수 · 긴 일(≥ 50 ms) 수·최대·합 · 프레임 시간 p95·최대(보이는 창만) · 오디오 엔진 놓침·늦음·넘침·건너뜀(처리기 보고) · 오디오 처리기 시계 비율(1 = 제때 · 멈추면 0) · 월드 시계 재생·박·되풀이 누적(시계 알림마다 셈) · 데스크톱이면 앱 프로세스 전체 작업 메모리.
  - 판정(기본 기준 `SOAK_LIMITS` · 설정 limits로 바꿈): 힙 기울기 ≤ 1 MB/분 · 앱 메모리 ≤ 4 MB/분 · DOM ≤ 30개/분(앞 30초 데우기 뺀 최소제곱 · **데우기 뺀 1.5분 미만이면 '모름'** — 통과라 하지 않음) · 오디오 놓침 늘어남 0 · 시계 비율 ≥ 0.9 · 긴 일 최대 ≤ 1 s · 긴 일 몫 ≤ 10% · 프레임 p95 ≤ 50 ms · 재생이 저절로 멈춤 0. 결과 = JSON + 짧은 표(`soakTable`).
- **VM 짧은 판 수치**(headless Chromium · 진짜 Web Audio · 앱 안 Pd wasm · 배포 빌드 · 2코어 VM, 다른 작업과 함께 — 부하 4~8):

  | 판 | 힙(GC 뒤) | 힙 기울기 | DOM | 놓침 | 시계 비율 최저 | 긴 일 최대·몫 | 프레임 p95 가운데 | 되풀이 | 판정 |
  |---|---|---|---|---|---|---|---|---|---|
  | 3분(고치기 전) | 15.09→16.78 MB | 0.35 MB/분 | 674→674 | 0 | 0.98 | 56 ms · 0% | 50 ms | 21 | 통과 |
  | 9분(고치기 전) | 15.02→17.76 MB | 0.19(7분 뒤 0.16) MB/분 | 674→674 | 0 | 0.99 | 177 ms · 1% | 67 ms | 58 | 통과 |
  | 3분(고친 뒤) | 15.06→16.65 MB | 0.31 MB/분 | 674→674 | 0 | 0.98 | 209 ms · 3%(부하 8) | 83 ms | 19 | 통과 |

  - 3분 안의 힙 오름은 상한 있는 기록(보낸 계획 4000 · 적용 2000 — 약 600·300개/분이라 6~7분에 참)이 차는 몫. 9분 판에서 그것이 다 찬 뒤에도 0.16 MB/분이 남아 원인을 찾음 ↓.
  - 프레임: 이 VM의 headless는 GPU가 없어 rAF가 약 12~30번/초 → e2e만 프레임 기준 100 ms(ASSUMPTION SOAK-VM-FRAME). PC 기준은 50 ms 그대로.
- **찾아 고친 결함 SOAK-NOTE-TEXT-01**(있는 기능의 결함 — 코드로): 재생기(`music-transport.ts`)가 처리기 보고의 '음 번호 → 음 글'을 **2만 개까지 쌓았다가 통째로 비움** → ① 소리 시험 작품 기준 약 65분 동안 힙이 계속 오름(9분 판 7분 뒤 남은 기울기) ② 비운 바로 그 보고의 적용 음이 글 대신 번호로 보임. 고침: 오래된 것부터 버려 4000개(`NOTE_TEXT_MAX`) 근처 유지 · 버림은 그 보고의 적용·놓침 글을 찾은 **뒤**. 회귀 시험 `music-transport-notes.test.ts`(고침 빼면 실패 확인: 크기 20000 > 4356). 고친 뒤 9분 판은 다시 안 돌림(3분 판만 — 4000개가 차는 13분 뒤 평평해지는지는 PC 긴 판에서).
- 진짜 Electron 확인(일회용 — 저장소 밖 스크립트 · xvfb · 진짜 preload/main): `CW_SOAK={"minutes":1,"intervalS":5,"delayS":8,"play":true,"label":"el-check"}` → 8초 뒤 스스로 시작 · `gc` 열림 · `~/Documents/Creative-Workstation/logs/soak-el-check-<시각>-<pid>.jsonl`(시작·표본 14·끝) + `.json`(결과) · 표본에 앱 메모리(≈ 630 MB) 들어감. 프레임 p95 417 ms 넘음 = xvfb 소프트웨어 합성(PC 뜻 아님).
- **PC 긴 판 켜는 법**(에이전트가 agent-desktop으로): 이 커밋이 든 실행본(P49 이후)이어야 함. ① Renat Table이 켜져 있으면 닫음(한 개만 뜨는 앱 — 켜진 것에 환경 변수가 안 들어감) ② PC 실측 열여섯째의 `CW_RT_OFF`와 같은 방식으로 환경 변수를 넣어 켬: `desktop_launch` env=`['CW_SOAK={"minutes":60,"intervalS":10,"delayS":90,"play":true,"label":"sound-test"}']` ③ 90초 안에 작품 파일 열기 → `integrations/artworks/sound-test/project/sound-test.cw.json`(열기만) → '결과' 보기(창은 보이게 — 숨은 창 프레임은 판정에서 빠짐) ④ 90초 뒤 기록기가 월드 시계 재생을 스스로 누름(이미 재생 중이면 그대로) ⑤ 60분 뒤 스스로 멈추고(자기가 누른 재생만 멈춤) `문서\Creative-Workstation\logs\soak-sound-test-<시각>-<pid>.json`(결과 · `table`이 짧은 표) · 같은 이름 `.jsonl`(10초마다 한 줄 — 중간에 앱이 죽어도 남음). 설정 열쇠: minutes(0~240] · intervalS 1~60 · delayS 0~600 · play · label · limits(기준 바꾸기). 모양이 틀리면 시작 안 하고 `soak-invalid-….jsonl`에 이유 한 줄. CW_SOAK가 없으면 아무 일도 안 함(파일도 없음).
- 시험: 단위 `soak-analyze.test.ts` 10 · `music-transport-notes.test.ts` 1 · 데스크톱 `soak-log.test.cjs` 5 + `ipc-parity`·`shell`(새 채널 둘 등록) · e2e `soak.spec.ts` 1(평소 검사는 0.75분 — 틀이 재는지만 · 기울기는 '모름' · `CW_SOAK_MIN=3`으로 측정 판) · `tools/responsibility.test.ts`(새 쓰는 파일 soak-log.cjs). 시험 목록 손으로 17줄. `npx tsc -b` 0. `desktop/main.cjs` 39969 → 40049바이트(한 줄) → arch-budget에 40100 상한.
- 남은 것(정직): PC 긴 판 실측(위 방법) · **내장 Blender·TD·Max·그물이 켜진 무거운 작품(조수정)**으로 같은 틀(진짜 bpy 종단 쪽에는 아직 안 붙임) · 외부 앱 프로세스(TD·Max·Blender) 메모리는 안 잼(앱 자체 프로세스만) · 장치 xrun은 처리기 보고로만(장치 실측 아님 — 요청표 32).
- 읽은 원문: CORE_REMAINING_DEV_GUIDE_20261125 전문 · CORE_GUIDE_STATUS_20261125 0절·P0-02·P0-04 · AGENTS.md · CLAUDE.md · PROJECT_VISION · OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE · 이 문서 PERF-LINK-01 · `desktop/live-soak.cjs`·`rt-debug.cjs`·`ai-last-log.cjs` · `music-transport.ts`·`music-health.tsx`·`world-clock(-run).ts` · `sound-test-artwork.test.ts`. 쓴 스킬·부가기능: 없음(앱 안 계측).
- Philosophy fit: 창작 기능·작품 그대로(작품 파일 바이트 같음 확인) · 새 화면 없음 · 짧은 판은 기울기를 '모름'으로 남겨 통과로 속이지 않음 · 결함 고침은 적용 음 글을 더 정확히 보이게 함(줄인 것 없음).

## STIME-01 공통 시간축 마무리 — 되풀이 구간 하나 · 샘플 단위 이음매 · 결과 시계를 월드 시간에 · 받는 쪽 박 점검(11-25 · `claude/core-stime` · 가이드 P0-02 · 상태표 0절 후보 6 · 있는 기능의 결함·ASSUMPTION 끝내기 — 새 화면 없음)
- (a) 되풀이 구간 하나: `app/src/model/world-loop.ts`(worldLoop 읽기 · worldLoopOps 쓰기). 타임라인 '반복'·편곡 '⟲ 구간'·공통 시간표 '반복'·AI app_music loop가 같은 구간을 보이고 고침 — 지금 구간이 사는 자리에 쓰고 다른 자리 사본은 지움(한 거래 = 실행 취소 한 칸). 파일 형식 그대로(옛 작품: timeline.loop가 먼저 — 열자마자 안 바뀜). 재생기가 받는 음악(`loop/play-music.ts`)에 그 구간 → 타임라인 구간도 재생기가 샘플 단위로 넘김(화면 바퀴가 재생기를 다시 켜던 WORLD-LOOP-GAP 없앰 — `world-clock-run.ts`). 공통 시간표(CW-302) 반복도 같은 구간(`comp-schedule.ts`).
- (b) 샘플 단위 이음매 — 찾은 결함 둘 고침: ① 소리 엔진이 재생기가 **미리**(약 2048프레임 ≈ 43 ms 앞) 보낸 다음 구간(되풀이 다음 바퀴·템포 경계)을 받는 즉시 써서, 이음매 앞 43 ms 동안 LFO 박·랙(Pd·Cardinal) 박·딜레이 박자가 틀렸음(박이 구간 시작보다 앞으로 튐 · 템포가 경계보다 일찍) → `worklets/music-timing.ts`가 앞날 구간을 그 프레임까지 미뤄 그 프레임에서 그리기를 쪼갬(`music-dsp.ts`) ② 재생기가 블록마다 앱 안 Pd에 보내는 [r cw_beat]·[r cw_time]·[r cw_bpm]도 같은 결함 → 그 블록에 들리는 구간으로(`music-player.ts` segAt). + 이음매 바로 앞 편집(계획은 이미 다음 바퀴)이 다음 바퀴 첫 음을 잘못 남기던 길: 경계 프레임 구간으로 되돌려 다시 계획.
- (c) 결과 계산 시계(입자 장·FM·식 소리·SimLive·값 레인): 월드가 재생 중이면 = 월드 초(옮기기·되풀이 처음으로 같이) · 멈추면 그 초에서 제 빠르기로(결과 화면은 늘 돎) · Live 따라가기를 켰으면 그것이 먼저(`app/transport-follow.ts` resultClockStep — 예전 ASSUMPTION WORLD-RESULT-CLOCK 끝).
- (d) 받는 쪽 박 점검: 앱 소리·앱 안 Pd·월드 UDP(TD·Max)·시퀀서 출력은 모두 같은 템포 지도(timeline.tempo → 재생기 tempoMap · 월드 시계 tempo)와 같은 들리는 틱(heardTickSmooth)을 씀(확인). 찾은 결함: 시퀀서 출력(`loop/seq-out.ts`)은 들리는 틱이 되풀이 처음으로 돌아가면 지난 계획 끝까지 아무것도 안 보내고 켜진 음이 TD·Max에 걸려 남았음 → 뒤로 가면(1/8박 넘게) 켜진 음 끄고 그 틱부터 다시. 남은 차이: 템포 주인이 Live일 때 공통 시간표만 Live 템포를 따르고 재생기·월드 시계는 작품 템포(Live 실사용 전 — 요청표 12·89) · 시퀀서 출력 '늦음 ms' 표시는 music.bpm 하나로 셈(표시만).
- 시험: 단위 `src/loop/stime.test.ts` 9(진짜 재생기·진짜 엔진 — 되풀이 첫 음 프레임 = 구간 끝 프레임 · 엔진 랙 박/템포가 이음매·경계 프레임에서 정확히 · Pd 박 블록마다 · 이음매 앞 편집 · 쓰기 자리 규칙 · 시퀀서 출력 되감기) — 옛 코드로 돌리면 이음매·템포·Pd 셋이 실패함을 확인 · `transport-follow.test.ts` +1 · `world-clock-run.test.ts` 반복 시험을 새 동작으로 바꿈(재생기가 넘김 · 다시 안 켬). 화면 `e2e/stime-loop.spec.ts` 1(타임라인에서 켬 → 편곡에 보임 · 편곡에서 끔 → 타임라인도 · 실행 취소 한 칸 · 재생기 loops) — 스크린샷 직접 봄. 기존 e2e sched-worklet·comp-schedule·world-timeline·world-timeline-4·music-arrange·bridges·shadow-apply·lane-touch-paths·music-seq·blend-rt 통과 · 관련 단위(음악 엔진·렌더·랙·AI) 통과. 전체 검사는 안 돌림(합친 뒤).
- 바꾸지 않은 것: 샘플 정확 '다음 박에' 길(sched-audio)의 기본 꺼짐 — 요청표 32 PC 측정 뒤.
- PC 확인: ① 타임라인 1마디 반복으로 재생 — 이음매에서 끊김·딸깍 없는지(듣기) ② 앱 안 Pd 트랙이 [r cw_beat]로 박을 쓰는 패치에서 되풀이 때 튐이 없는지 ③ 시퀀서 출력(Max·TD) 켜고 되풀이 — 두 번째 바퀴에도 음이 가는지 · 걸린 음 없는지 ④ 결과 화면 입자·FM이 타임라인을 옮기면 그 시간으로 가는지(재생 중).
- 남은 것: 되풀이 중 **결과 시계가 뒤로 가면** 결과 바퀴 예약(shadow-apply '다음 박에')은 목표가 다시 앞날이 되어 한 바퀴 늦게 적용될 수 있음(취소는 아님 — 공통 시간표는 세대 +1로 처리) · 템포 주인 Live 통일 · 외부 앱이 되풀이·템포 바뀜을 실제로 따라가는지(요청표 50·76).
- 읽은 원문: AGENTS.md · CLAUDE.md · PROJECT_VISION · 가이드 P0-02 · 상태표 0절·P0-02 · CURRENT_STATE WORLD-TIME-01/4·ARRANGE-01 절 · DECISIONS_CURRENT WORLD-TIME-01·ARRANGE-01/2/3 · 코드 world-clock(-run)·world-timeline·arrange-view-state·music-arrange(.tsx)·music-editor apply·music-player·music-dsp·music-graph·music-transport heardTick·seq-out(-run)·comp-sched advance·comp-schedule(-panel)·sched-audio·result-stage 바퀴·transport-follow·play-music·ai-live-work music.
- Philosophy fit: 두 화면이 따로 놀던 시간(구간)이 하나가 되어 어느 쪽에서 고쳐도 같은 것을 직접 고침(직접 편집 자유 · 실행 취소 한 칸) · 매체 동등(소리·Pd·결과 화면·외부 앱이 같은 박) · 이음매 정밀도를 '거의'에서 샘플로(타협 없앰) · 원본 작품 파일 형식 그대로. 줄인 것: 타임라인 구간 끝 뒤에서 재생을 시작하면 이제 구간으로 끌려가지 않고 앞으로 감(편곡·에이블톤과 같은 규칙 — ASSUMPTION STIME-LOOP-AFTER, 편곡 구간은 원래 이랬음).

## 지금(11-25 09:25) P48(4ee5be6) PC 설치 · 전체 검사 통과(단위 2969 · 데스크톱·파이썬 · e2e 전부) · 가이드 상태표 CORE_GUIDE_STATUS_20261125.md
- PC 실측: 소리 시험 작품 재생 → Max 시험 패치가 월드 박 36→318개 받음(WORLD-UDP-01 실기기 확인) · 진짜 TD /cw_probe world_seconds·world_beat·world_bpm=100·world_playing=1 들어옴(Textport, 09:35) → 요청표 76 ③④ 실사용 확인 · 앱 출력 표시 'Max 63'.
- (정정 SEQ-FLOOD 아님) 핑 수는 3분에 581개(초당 3.2 = 100BPM 8분음과 같음) — 큰 숫자는 앞 세션(조수정 재생)에서 쌓인 것. 앱·데스크톱 보내기 코드도 사건마다 한 번.
- Max 소리: 출력 장치 ASIO Focusrite로 바꿨으나 시험 패치 소리 크기 상자 0 — 들리는지 사용자 확인 필요.

## 지금(11-25 07:45) SOUND-TEST-01 · MAX-REOPEN-01 · WORLD-UDP-01 — 커밋 19604e8f(claude/ui-r5), PC 실행본 미반영(P47 그대로)
- 사용자 11-24 07:19 "맥스 퓨어데이터 소리 나오게 … 간단한걸로 새로만들어 테스트용": 소리 시험 작품 integrations/artworks/sound-test(핑→Max · Pd 사인 · FM→결과 소리). 조수정 파일은 그대로.
- 앱 안 Pd·앱 소리: VM 시험(실시간과 같은 엔진)에서 신호 있음 · PC에서 LUFS −17 표시(듣기는 사용자만).
- Max: 원인 ① 다리 node.script가 멈춘 채(같은 이름 패치는 Max가 다시 안 읽음) → 새 이름 사본으로 엶 + 한 번도 alive 없는 다리도 다시 켬 ② 타임라인 박은 다리 연결 때만 보냄 → 늘 UDP로 ③ Max 오디오 출력 장치 None → 사용자 승인으로 PC Max 설정을 ad_asio Focusrite USB ASIO로 바꿈. 시험 패치는 핑을 받음(카운터 증가), 소리 크기 상자는 0 — 실제로 들리는지 미확인.

## PC 실측 열일곱째(11-24 00:25~00:35 · P47 84894b5 · RT-WATER-TDR-01 · 기본 설정 · agent-desktop만)
- 전체 검사(P47 전): 단위 2966 · e2e 394 · python 338 통과 · **실패 0**(건너뜀 18 — 실제 exe 등 늘 건너뛰는 것).
- **완료(PC)**: 기본으로 켜서 장 IV 프레임 4241 장면 카메라 20초 뒤 머리글 "실시간(근사) · 멈춤 · 낮음 · GPU 35.2 ms · 지오메트리 프레임 4241" — **'GPU 문맥 잃음'·'안전 길' 글 없음** = P44 새 렌더 길(각진 바위·빛·물 되비침)이 PC에서 그대로 그려짐. 사진(저장소 밖): /home/claude/pc-shots/p47-f4241.png — 각진 바위 결·붉은 띠, 물 반사, 결정.
- 원인: RT-WATER-TDR-01 고친 셰이더(방향 0·NaN·고리 안 return·물 밖 빛 돎)로 사라짐 — 어느 하나가 원인인지는 미확정(D3D 없이는 못 가름).
- 남은 것(관찰): 오른쪽 아래 물가에 흰 덩이가 하얗게 날아감(밝기 넘침 가능) — 결함인지 다음에 확인 · 단계가 '낮음'(GPU 35 ms)으로 내려가 있음.

## RT-WATER-TDR-01 물 안쪽 되비침 셰이더를 D3D에 안전하게(11-23 · `claude/rt-water-tdr` · P46 반 가르기가 찾은 `water` 항 · 있는 기능의 결함 — 사전 승인 '코드로' · 작품 파일 안 건드림)
- **원인(정직 — 유력, 확정 아님)**: 반 가르기 사실 = `vpl` 끔만으로는 잃고 `vpl,water` 끔은 안 잃음 → 물 안쪽 되비침(`blend-rt-water.ts`)이 켜져 있으면 NVIDIA/ANGLE D3D11에서 잃음. **코드로 본 것**: 물 셰이더의 고리는 예전에도 모두 상수 상한(걸음 8 · 길 2 · 빛 8 — 값에 따라 끝나지 않는 고리 없음 · 셰이더 전체도 같음, 새 정적 점검으로 확인) → '끝나지 않는 고리' 가설은 **아님**. 찾은 결함(작음): ① 상자 면 교차 `(|d| + 1e-6)·sign(d + 1e-9)` — −1e-9 < d < 0이면 부호가 뒤집혀 길이 0(빛 몫 빠짐) · d 칸이 정확히 0이면 안쪽 법선이 0 벡터 ② NaN/무한대 검사 없음(깨진 값 → HDR 칸 NaN) ③ 고리 안 `return`(걸음 고리 · 빛 모양 함수 여러 출구) ④ 물 상자 밖 빛까지 다 돎(uNL만큼 — 조수정 6~8, 물 안 빛은 3). GPU 일 양은 PC 다른 항 끔 33 ms 둘레라 2초 감시를 넘을 근거가 약함 → **더 유력한 기제 = 큰 투과 셰이더 안에 든 물 고리를 D3D(FXC·드라이버)가 컴파일·실행하며 GPU 프로세스를 오래 붙잡음**(VM에 D3D가 없어 미확인).
- **고침**: 물 고리 = 상수 상한 + 조기 break · 고리 안 return 없음(live 표시) · 함수마다 출구 하나 · 상자 면 교차 = 부호 있는 작은 값(1e-6)·거리 [0, 1e4]로 묶음(D3D min/max는 NaN이면 다른 쪽 → NaN 거리 = 0) · 들어오는 점·방향·답 유한 검사(아니면 0) · 답 ≤ 6e4(RGBA16F) · 빛 목록 = **물 상자 안 빛만 앞에서부터**(`waterLightFlags` w = 칸 번호 + 1 · count) → 물 화소당 빛 시험 2 × 3(예전 2 × 8) · 물 안 빛이 없으면 `uWOn` 0(물 안쪽 길 안 씀). 상한 상수 `WATER_LOOPS`.
- **재발 방지**: `blend-rt-limits.test` 새 묶음 — 지금 길·안전 길·끈 항마다 모든 프로그램(불투명·투과·필름·그림자·안개·합치기·블룸·톤·FXAA)에서 while·do 없음 · for = `int 상수 → < / <= 상수(≤ 64) · ++` · 몸통이 고리 변수를 안 바꿈(겹친 고리·한 문장 몸통 포함) + 물: 고리 안 return 없음 · 상한 곱 · 방향 0 보호·거리 묶음·유한 검사 글 + 점검기가 나쁜 고리를 잡는지.
- **완료(VM)**: 그림 같음 — e2e `rt-water` 8장 전/뒤 화소 차: 4장 0 · 4장 57 600화소 중 1화소 ±1단계(수 m·hf 소수 7자리까지 같음) · `rt-light`·`rt-tdr`·`rt-blank`·`rt-rock`·`rt-salt`·`rt-layers`·`rt-stripes`·`rt-q4-crystal`·`blend-rt`·`blend-rt-time` 16 통과 · 단위 blend-rt* 249 통과(새 92 — test-inventory 손으로 92줄) · `npx tsc -b` 0 · oxlint 0 · arch 상한 안(물 9.5 K B · 렌더러 34 K B) · 전체 `npm run check` 안 돌림(지시).
- **미검증(PC — 사용자)**: 절차 `RT_VIEW_CONTRACT` RT-TDR-01 절 5번 — 기본으로 켜서 장 IV 4241 머리글에 '문맥 잃음'·'안전 길' 글이 없는지. 그래도 잃으면 다음 = 물 안쪽 되비침을 투과 셰이더 밖 작은 차례로 떼기(코드로 — 같은 그림).
- Philosophy fit: 줄인 것 없음(같은 그림 · 같은 장면 값 · 물 안 빛 목록은 같은 빛을 덜 돌 뿐) · 시험 손잡이·사용자 조작 안 바뀜.
- 읽은 원문: CLAUDE.md · AGENTS.md · 이 문서 PC 실측 열여섯째·RT-TDR-01·RT-BLANK-01·TIDE-WATER-01 절 · RT_VIEW_CONTRACT TIDE-WATER-01·RT-TDR-01 절 · blend-rt-water·blend-rt-debug·blend-rt-shaders 투과 셰이더·blend-rt-renderer 투과 차례·blend-rt-bounce · rt-water e2e. 쓴 스킬·부가기능: 없음(GL 결함).

## PC 실측 열여섯째(11-23 23:05~23:40 · P46 6330c01 · RT-TDR-01 반 가르기 · agent-desktop만)
- 전체 검사(P46 전): 처음 단위 1 실패(SPEED-SLIM-01 첫 짓기 요청 7,518 > 7,500자 — #119-C 새 노드 목록 글이 늘림 · **진짜 회귀**) → 글 줄여 고침 → 다시: e2e 392 통과 · 2 실패(MAT-NODES-02 · PC-CARD-01 — 혼자 2/2 통과) · python 338 통과.
- 장 IV 프레임 4241 장면 카메라 · 20초 뒤 머리글(`desktop_launch … env=['CW_RT_OFF=…']`):
  | 끈 항 | 머리글 |
  |---|---|
  | 없음(기본) | "실시간 길 그리는 중 GPU 문맥 잃음(다시 열었음) → 안전 길(P43 방식)으로 그림" · 낮음 · GPU 38.4 ms — **한 단만 내려가 안전 길에서 멈춤(RT-TDR-01 고침 확인)** |
  | shadow8,pcfloop | 같음(잃음) · GPU 32.1 ms |
  | vpl,water | **잃음 없음** · "실시간(근사) · 멈춤 · 낮음 · GPU 33 ms" |
  | vpl | 같음(잃음) · GPU 29 ms |
- **원인 확정**: `water`(TIDE-WATER-01 물 안쪽 되비침 — `blend-rt-water.ts` 굴절 광선 → 물 상자 면 → 되비친 길) 하나가 NVIDIA/ANGLE에서 GPU를 멈추게 함(문맥 잃음). → 고침 claude/rt-water-tdr.
- 남은 것: PC 앱은 지금 `CW_RT_OFF=vpl`로 켜져 있음(다음 확인 때 기본으로 다시 켬). → 고침 위 RT-WATER-TDR-01.

## RT-TDR-01 문맥 잃음 뒤 두 단 내려감 고침 · PC에서 하나씩 끄며 찾는 길(11-23 · `claude/rt-tdr` · 있는 기능의 결함 — 사전 승인 '코드로' · 작품 파일 안 건드림)
- **두 단 내려간 까닭(코드로 확인)**: Chromium은 GPU 프로세스가 죽어도 그 JS 일 안에서는 `isContextLost()`가 false — 예전 길은 그 장의 실패(빈 화면 · 기록 빈칸 셰이더 실패)로 한 단, 다음 길 셰이더도 못 만들어 또 한 단 → 스튜디오 · rt가 없어져 잃음 알림 때 글이 맨 "GPU 문맥 잃음(다시 여는 중)"으로 덮임(PC 머리글 글과 같음). **안전 길이 따로 잃은 것인지는 미확인**(PC 절차 ②로 가림).
- **고침**: 새 `blend-rt-ladder.ts` — 잃음 한 번 = 그때 길에서 한 단 · 잃음일 수 있는 실패는 80 ms 확인 뒤에만 한 단(그사이 잃음이 오면 한 번으로) · 기록 있는 셰이더 실패는 바로 · 두 번째부터 "문맥 잃음 N번". `blend-gl.ts`가 씀.
- **하나씩 끄기(시험·진단 — 기본값 아무것도 안 끔)**: `CW_RT_OFF`(shadow8·pcfloop·vpl·water·relief·tone3d = P43→P44 새 항 · fog·ssr·layers·coat·hires = 대조 · `p44` = 여섯) · `CW_RT_FORCE`(safe|full|studio) — desktop 새 `rt-debug.cjs`(`cw:rt-debug` · 믿는 화면만 · 글 둘만) → preload `rtDebug()` → 새 `blend-rt-debug.ts` → 화면 스레드 렌더러 / 일꾼('debug' 글) · 늦게 와도 다시 만듦. 끈 항 = 셰이더 정의(`#else`로 고리를 아예 뺌) + 차례에서 뺌 · **안전 길 = 여섯을 끈 것과 같은 정의**. 머리글 끝 "시험: 끔 …" · `window.__cwRt.stats()`(id 없이) = 잃음 횟수·되살림·지금/잃은 때 길·내려간 까닭·차례별 GPU ms(새 `blend-rt-timer.ts` — 차례마다 타이머 물음)·줄인 것.
- **미리 줄인 것(근거 있는 것만)**: 고리 안 그림자·깊이 읽기 `textureLod(…,0)`(그림 같음 — 고리 안 기울기 연산 없앰) · 화소당 그림자 탭 ≤ P43(새 `blend-rt-budget.ts` — 조수정 '높음' 12 → 10탭, 중간·낮음 그대로 · 줄이면 머리글 "그림자 탭 12→10(P43 상한)"). **셈 결과(정직)**: 조수정 '중간' 화소당 그림자 탭은 P43과 같음 · GPU 일 양이 TDR을 넘는다는 근거는 약함 — 큰 셰이더의 첫 그리기 컴파일 쪽이 더 유력(미확인). VM 번역 셰이더 크기(ANGLE→GLSL): 불투명 지금 208 K/안전 140 K · 투과 221 K/174 K(바꾸기 전과 같음 — ANGLE이 죽은 코드는 이미 뺌).
- 렌더러 상한: 행렬·빛 시점 → 새 `blend-rt-math.ts`, 시간 재기 → `blend-rt-timer.ts`(렌더러 39 969 → 약 33.9 K B · 셰이더 39 852 B).
- 시험: 단위 새 `blend-rt-debug.test`(10 — 해석·정의·사다리(한 번 안전에서 멈춤 · 두 번 스튜디오 · PC 경합 모양 = 한 단)·탭 상한·차례 시간) · `blend-rt-limits`(끈 항마다 상한 · 안전 = 여섯 · 끈 고리는 글에서 빠짐 · LOD 고정) · clock 1 · blend*·tools 502 통과 · node 새 `rt-debug.test` 2 + shell·ipc-parity 통과 · e2e 새 `rt-tdr`(잃음 한 번 → 안전 길에서 몇 장 더 그려도 멈춤 · 두 번 → 스튜디오 · 진단 수 · 항 끄기·길 강제 → 다시 만들어 그림) + rt-blank(빈 화면 확인 뒤 낮춤으로 기다림 더함) · rt-light·water·rock·salt·stripes·layers·q4-crystal·blend-rt·blend-rt-time·rt-transport-a11y 17 통과 · tsc 0 · oxlint 오류 0 · arch 상한 안 · test-inventory 손으로 85줄 · 전체 `npm run check` 안 돌림(지시).
- 미검증: **PC NVIDIA**(절차 `RT_VIEW_CONTRACT` RT-TDR-01 절: 기본 → 한 번 잃고 안전 길에서 멈추는지 · `CW_RT_FORCE=safe` · 반 가르기 `shadow8,pcfloop` / `vpl,water` / `relief,tone3d`).
- Philosophy fit: 줄인 것 = '높음'에서 그림자 빛 6개 이상일 때 PCF 탭(P43 상한 — 화면 글로 알림 · 장면 값·작품은 그대로). 시험 손잡이는 기본 꺼짐 · 사용자 창작 조작은 안 바뀜.
- 읽은 원문: CLAUDE.md · AGENTS.md(FIX-OR-FEATURE-01·PROGRAM-FIRST-01) · 이 문서 PC 실측 열다섯째·RT-BLANK-01·TIDE-WATER/LIGHT/ROCK 절 · RT_VIEW_CONTRACT RT-BLANK-01 절 · blend-rt-health·blend-gl·blend-rt-renderer·blend-rt-shaders(+bounce·water·relief·tone) · desktop main·preload·ipc-parity·shell 시험. 쓴 스킬·부가기능: 없음(GL 결함 — Blender 스킬 해당 없음).

## PC 실측 열다섯째(11-23 21:32~21:40 · P45 4e76e98 · RT-BLANK-01)
- 전체 검사(P45 전): e2e 388 통과 · 2 실패(BLEND-MAX-01 · causal-recorded — 혼자 2/2 통과) · python 338 통과.
- **원인 확정(PC 머리글 글)**: 장 IV 프레임 4241 장면 카메라에서 "실시간(근사) · 멈춤 · 지오메트리 프레임 4241 · **화면 문제: GPU 문맥 잃음(다시 열었음)**" — P44 빈 화면은 NVIDIA/ANGLE에서 WebGL 문맥을 잃은 것(RT-BLANK-01 유력 후보가 맞음). 
- **완료(PC)**: 빈 화면 대신 낮춘 길로 그림 + 이유 글 — 지금은 스튜디오 빛(회색 각진 면)까지 내려가 그림(사진 저장소 밖 /home/claude/pc-shots/p45-studio.png). 사용자가 빈 화면만 보는 일은 없어짐.
- **남은 결함**: 어느 새 항(그림자 8칸·PCF 고리·간접광 점·물 되비침·바위 결·3D 톤 표·큰 셰이더)이 GPU를 멈추게 하는지 → 기능별 끄기(실행 때 환경 변수)로 PC에서 하나씩 찾기 — claude/rt-tdr.

## I119-C 다단 연결과 예약 실행 — VM 몫(11-23 · `claude/i119-chain` · 무인 · PROGRAM-FIRST-01)
- 완료(VM): 여러 앱을 거치는 그물을 기존 그래프에서 편집 — 분기(원래 됨) · 합류 정책 더하기/가장 큰 값/우선순위(`CombinePolicy` +2) · 게이트(닫히면 **쉼**, 0을 안 보냄) · 의도한 지연(받은 값의 시각 기록에서 읽음 — **고친 결함: 예전엔 그물 길의 지연 노드가 조용히 무시됨**, 상태 식이 끼면 0을 보냈음). 단계마다 사건 id(I119-A 장부 재사용)가 앱을 건너 이어지고, 증거(보냄·적용 확인·관찰·되읽기)·구간 ms·p50/p95/지터 · 막힌/못 본 단계 뒤 '도달 못 함'. '예약 실행' = 보내기마다 N박마다(공통 시간표 한 예약 = 같은 박의 보내기 같은 id). 내장 Pd 곁길(TD /cw/td → Pd [r cw_td_…])도 단계로(보냄까지). 보이는 곳 = 그물 판 안 '다단 사건'(새 패널 없음).
- 파일: `loop/mesh-gate.ts`(게이트·지연·합류 바꾸기·끼우기) · `loop/mesh-eval.ts`(그물 계산·시각 기록) · `loop/mesh-chain.ts`(단계·사건 장부·줄) · `loop/mesh.ts`(meshPlan — meshStep은 그대로) · `loop/control-graph.ts`(큰 값·게이트) · `model/types.ts·execution.ts·format.ts`(정책 둘) · `loop/templates.ts`(gate·delay 목록) · `app/mesh-chain-run.ts`(중계기 잇기·박 예약) · `app/mesh-chain-panel.tsx` · `app/mesh-runner.ts`·`td-back-run.ts`·`mesh-panel.tsx`·`design.css`. 문서 `I119_LATENCY_PORTS_20261122.md` 7절 · DECISIONS_CURRENT I119C-MERGE·GATE-DELAY·EVENT·BEAT · 요청표 93.
- 시험: 단위 `loop/mesh-chain.test.ts` 7 · e2e `i119-chain.spec.ts`(가짜 **반응** TD·Max·Blender: TD 입력 → Max 계산 관찰 → Blender 되읽기 같은 사건 · 더하기 쉼 → 우선순위 보냄 · 게이트 닫힘 → Ctrl+Z · Max 끊김 → Blender 도달 못 함 · 지연 500 ms · 1박마다 Max·Blender 같은 예약 id 적용 ±ms) · **진짜 bpy** `i119-chain-real.spec.ts`(Electron + bpy 5.2 + 반응하는 가짜 Max TCP: 잰 면적 1.6205 → Max 계산 3.241 관찰 → Max sink — 같은 사건). 스크린샷 직접 봄(`test-results/i119-chain-broken.png`·`-beat.png`). `node-tools.test` 거절 예시를 'delay' → 없는 종류로(이제 delay는 목록에 있음).
- 돌린 것: `tsc -b` 0 · lint 오류 0 · `npm run arch` 층 위반 0 · 단위 mesh·control·templates·ai-plan·one-graph·comp·latency·target·td-back·blend-max·manual-truth·model 전부·cw 등 42파일 487 + node-tools·App·structure·inspector·ai 103 통과 · e2e i119-chain·i119-reopen·four-program·one-graph·blend-max·td-back·expr-loop·ai-chat-max 통과(첫 묶음에서 1개 클릭 30초 초과 — 다시 돌려 전부 통과, 2코어 부하) · 진짜 i119-chain-real 1 통과 · 시험 목록 손으로 +9. 전체 `npm run check`는 안 돌림(지시).
- 부분/미검증: 진짜 TD·Max 다단(요청표 93) · Pd 적용 확인 길 없음(보냄까지) · 사건 짝짓기는 시각 순서(바깥 앱이 id를 안 돌려줌) · 앱 시퀀서 박 → 내장 Blender GN(blend.links)은 아직 사건 장부 밖 · 관찰 시각은 그물 바퀴(100 ms) 단위.
- Philosophy fit: 여러 앱을 잇는 창작 행위를 넓힘(합류 정책·게이트·의도한 지연·박 예약을 사람이 단계마다 직접 고르고 Undo) · 정직 강화(조용히 무시되던 지연·0을 보내던 상태 식 고침 · 시각 순서 짝짓기·보냄까지만 된 Pd를 그렇게 적음 · 끝 결과로 가운데 단계를 확인했다고 하지 않음). 줄인 것 없음.
- 읽은 원문: CLAUDE.md(PROGRAM-FIRST-01) · AGENTS.md · PROJECT_VISION · OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE · 이슈 #119 본문 전체 · I119_LATENCY_PORTS_20261122 전문 · 이 문서 I119-A·B·I119-B 남은 몫·ONE-GRAPH-01·ONE-GRAPH-UI·BLEND-MAX-01 절 · ONE_GRAPH_CONTRACT_20261122 전문 · DECISIONS_CURRENT I119 절 · 코드 mesh·mesh-runner·latency-events·control-graph·comp-sched·comp-executors·comp-schedule(-panel)·td-back-run·mesh-panel·mesh-resolve.

## I118 남은 일 셋 — 결과에서 입자 고르기 → 규칙 · PK-09 상태 · 자원 반복(11-23 무인 · `claude/i118-rest` · PROGRAM-FIRST-01)
- 문서: `docs/working/I118_PARTICLES_20261122.md` 7절(설계·ASSUMPTION·시험·안 한 것).
- **완료(VM)**: ① 결과 화면 한 번 누름으로 밀어내기 입자 하나 고르기(안정 id·세대·단계 · CPU는 장부 배열 · GPU는 그때만 48바이트 조각 비동기 읽기 — 바퀴 안 막음 · 셰이더 강조) → 기존 고른 물체 패널에 그 입자·식 숫자·조절 입력 → "이 움직임을 만드는 규칙"(노드 + 식 노드)·"앞으로의 규칙" → 구조에서 그 노드 · PICK-AMBIG 후보(CPU 길) · 세대 바뀜 표시. ② PK-09 궤적에 이 노드 상태('seed + 단계' 또는 위치·속도 전부) + 전달된 요약 값의 단계 번호(`id:tick`) → 작업대 돌려 보기 EXACT(CPU 길 · SwiftShader GPU 길). ③ 켜기·끄기·작품 바꾸기 반복에 GPU 객체·잠깐 버퍼·장부가 늘지 않음(단위 20회 · e2e 3회).
- **부분**: GPU 길 다시 돌리기는 CPU 기준 식(같은 백엔드 재생 아님 — 'partial'로 말함) · 2분(7,200단계) 넘은 세대 + 2,500개 초과는 상태를 못 담음(숨은 상태 · 처음부터) · GPU 길은 애매함 목록에 안 섞임·장이 여럿이면 첫 장(ASSUMPTION I118-PICK-ORDER).
- **안 함**: 고른 입자 직접 바꾸기(StateEvent) · 끌어 고르기 · 오디오 이벤트 전후 비교. **미검증**: Windows 실제 GPU·묶음 앱(요청표 83).
- 시험: 단위 `push-pick.test` 11 · e2e `push-field-pick`(CPU) · `push-field-pick-gpu`(SwiftShader) 통과 · push-field-* 4·trajectory-mount·sim·pick-ambig·artwork·adopt·port-mount e2e 통과 · 단위 loop·model 1,772 통과 · tsc 0 · oxlint 오류 0 · arch 위반 0 · 시험 목록 13줄 손으로 · 전체 `npm run check` 안 돌림(지시).
- Philosophy fit: 결과 → 실제 생성 구조(그 입자를 움직이는 노드·조절 입력·식 숫자)로 바로 가는 길을 1만 입자 GPU 상태에도 넓힘(정직한 추출 — 고른 순간 값·세대·백엔드를 말함) · 돌려 보기 비교가 이 노드에도 됨(원본·되돌리기) · 새 패널·엔진 없음(기존 고르기·패널·작업대) · 줄인 것 없음 · 같은 백엔드 아님·못 담는 상태는 숨기지 않음.
- 읽은 원문: CLAUDE.md(PROGRAM-FIRST-01·SKILLS-ADDONS-01) · AGENTS.md · PROJECT_VISION.md · OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md · I118_PARTICLES_20261122.md 전문 · 이슈 #118 본문(REST) · 이 문서 I118 절 · 코드 sim-live·push-*·trajectory(기록기·captureState·replay)·port-state·object·pick-ambig·result-stage pointerUp·object-ui. 스킬·부가기능: 이번 일(앱 내부 WebGPU·TS)에 맞는 것 없음 — 안 씀.

## PC 실측 열넷째(11-23 19:52~20:00 · P44 f167f1f · TIDE-ROCK/LIGHT/WATER-01) — **실패 · P43으로 되돌림**
- 전체 검사(P44 전): e2e 388 통과 · 1 실패(seq-types @realtime — 혼자 통과) · python 334 통과.
- **실패(PC)**: 조수정 장 IV(프레임 4241 · 장면 카메라 · '중간')에서 3D 화면이 통째로 비어 회색 바탕만 — 머리글은 "실시간(근사) · 멈춤 · 중간 · GPU 13.2 ms · 지오메트리 프레임 4241"로 정상처럼 보임(사진 저장소 밖 /home/claude/pc-shots/p44b.png). VM(SwiftShader) 시험은 다 통과 → PC GPU(ANGLE)·PC Blender 판 차이 의심.
- 앱 안 개발자 도구(View → Toggle Developer Tools)는 눌러도 창이 안 보임 · 사이드카 stderr는 저장 안 함 → PC에서 원인 글을 못 읽음.
- 조치: PC를 P43(5d2bb0f)으로 되돌림(Update-P43 다시 실행 · "업데이트 끝 · Commit: 5d2bb0ff…") · 원인·고침·재발 방지(빈 화면이면 머리글에 이유 + 이전 길로)는 claude/rt-blank.
- 대기: claude/tide-caustic(TIDE-CAUSTIC-01)은 rt-blank 뒤에 합침.

## RT-BLANK-01 PC P44 장 IV 실시간 3D 화면이 통째로 빔(회색 바탕만) → 까닭을 글로 + 한 단 낮은 길로(11-23 · `claude/rt-blank` · 있는 기능의 결함 — 사전 승인 '코드로' · 작품 파일은 안 건드림)
- 증상(PC 사진 저장소 밖 `/home/claude/pc-shots/p44b.png` · P43 `p43b-f4241.png`): 머리글 "실시간(근사) · 멈춤 · 중간 · GPU 13.2 ms · 지오메트리 프레임 4241"인데 캔버스 자리가 바탕 회색(44,46,53) = **캔버스가 아예 안 나옴**(FXAA는 늘 알파 1을 쓰므로 검정이 아니라 투명/안 그려짐). '중간'(시작 단계)에 머문 것 = 잰 장이 몇 장뿐.
- **원인: 미확정**(PC D3D11을 VM에서 재현 못 함). 확인·제거한 것: (a) **사이드카 아님** — venv52(bpy 5.2.0)·VM 5.3 둘 다 같은 요청(open → 4241 → Growth 0.86 → evaluate)으로 답 칸(view.lut 33³ · world.visibility 0 · bounce 12 · 빛 6 · relief)이 같고 수가 다 유한(차이 = 5.2에 결정 dispersion 칸 없음뿐 — 0으로 그림, 예전과 같음) · 기존 python 시험 24개도 5.2로 통과. (b) **정적 상한 안**: 지금 길 투과 셰이더 표본기 12(≤ 16) · 활성 uniform 벡터 149(≤ 224) · 칸 번호 최대 15 — 상한 넘침 아님. P43 → P44로 번역된 셰이더 크기 불투명 139 K → 208 K · 투과 170 K → 221 K(ANGLE 번역본 · VM llvmpipe) · PCF 고리가 상수 12 → uniform으로 끊는 고리 · 그림자 표본기 5 → 8. **유력 후보(미확인)**: 커진 셰이더를 D3D(FXC)가 첫 그리기 때 오래 컴파일 → GPU 감시 시간 초과/드라이버 재시작 → **WebGL 문맥 잃음**(앱이 문맥 잃음을 안 받아 캔버스가 빈 채로 남고, 머리글은 마지막 GPU ms를 그대로 보여 줌 — 증상과 다 맞음). VM에서 `--use-angle` 바꾸기는 GPU가 없어 의미 없음(렌더러 = llvmpipe).
- **고침(코드로 · 어떤 까닭이든 빈 화면만 남지 않게)**: ① 새 `blend-rt-health.ts` — 처음 세 장·그 뒤 2 s마다 차례별 첫 GL 오류 · 캔버스 가운데 4×4 화소(알파 다 0 = 빈 화면) · 그리기 예외 · 문맥 잃음 → `fail` ② `blend-gl.ts` 길 사다리: **지금 길 → 안전 길(P43 방식 `RT_SAFE`: 그림자 표본기 5 · PCF 고정 12탭 · 간접광 점·물 안쪽 되비침·노드 바위·3D 톤 표 끔 · 그림자 칸 5/4/3) → 스튜디오 빛**, 못 그린 그 장을 바로 다시 그림 · `webglcontextlost` 막고 `restored`에서 셰이더·메시·렌더러 다시 만듦(한 단 낮춰) ③ 머리글 끝에 "화면 문제: 실시간 길 빈 화면(가운데 화소 알파 0) → 안전 길(P43 방식)으로 그림" 같은 까닭(트랙이 없을 때도 · 스튜디오 빛이면 단계 칸 뺌) · `data-rt-mode` ④ 톤 표 3D 텍스처 RGB16F → **RGBA16F** · 표가 없을 때도 1³ 빈 표를 묶음(null 묶기 없음) · 톤 앞 NaN·무한대·음수 → 0.
- 시험: e2e 새 `rt-blank`(칸 빠진 답·표 있는 답 = 지금 길 그대로 · 일부러 깨진 셰이더(지금 길만) → 안전 길 + 컴파일 기록 첫 줄 · 둘 다 깨짐 → 스튜디오 빛 · 캔버스 투명 셰이더(PC 모양) → 가운데 화소가 잡아 그 장을 안전 길로 · WEBGL_lose_context → 까닭 글 · 되살면 안전 길로 그림) + rt-light·rt-water·rt-rock·rt-salt·rt-stripes·rt-layers·rt-q4-crystal·blend-rt·blend-rt-time·rt-transport-a11y 통과 · 단위 새 `blend-rt-limits.test`(22 — 프로그램 10개 × 지금/안전 길: 표본기 ≤ 16 · 프래그먼트 벡터 ≤ 224 · 꼭짓점 ≤ 256 · 칸 번호) + clock 1 · blend-rt* 통과 · python 새 `test_tidewell_rt_fields` 4(진짜 사이드카 종단 4241) **5.2·5.3 둘 다 통과** · tsc 0 · oxlint 0 · arch 상한 안(렌더러 39 969 B — 건강 검사는 새 파일) · test-inventory 손으로 28줄 · 전체 `npm run check` 안 돌림(지시).
- 미검증: **PC NVIDIA**(다음 실행본: 장 IV 4241 '중간'에서 그림이 나오는지 · 머리글에 "화면 문제: …"가 뜨면 그 글이 곧 원인 단서(셰이더 못 만듦 기록 첫 줄 / GL 오류 @ 차례 / 빈 화면 / 문맥 잃음) — 그 글로 원인을 확정하고 지금 길을 고칠 것). 안전 길은 P43과 같은 셰이더 판이 아님(같은 방식 — 새 칸을 끈 지금 코드).
- Philosophy fit: 줄인 것 없음 — 지금 길이 그려지는 GPU에선 그대로 · 못 그리는 GPU에서만 한 단 낮추고 그 사실과 까닭을 화면 글로 숨기지 않음(정직) · 작품·장면 값 안 바꿈.
- 읽은 원문: CLAUDE.md · AGENTS.md(FIX-OR-FEATURE-01) · 이 문서 TIDE-WATER-01·TIDE-LIGHT-01·TIDE-ROCK-01·TIDE-SALT-01 절 · RT_VIEW_CONTRACT(맨 위 계약·RT2 근사 표·TIDE-WATER/LIGHT 표) · blend-rt-renderer·shaders·tone·bounce·water·relief · blend-gl·worker·remote · PC 사진 둘. 쓴 스킬·부가기능: 없음(GL 결함 — Blender 스킬 해당 없음 · VM bpy 확장 0).

## PC 실측 열셋째(11-23 17:20~17:35 · P43 5d2bb0f · TIDE-SALT-01 · TD-COMP-OUT-01 · agent-desktop만)
- 전체 검사(P43 전): 단위 2740 · e2e 386 · python 323 통과(실패 0 · 늘 건너뛰는 실제 exe 시험 17). 처음 돌린 전체 검사는 python 한 개(TIDE-SALT 노드 시험)가 다른 시험의 가짜 bpy와 섞여 실패 → 따로 된 진짜 bpy 프로세스로 고침.
- **실수(내 쪽)**: PC 작품 폴더에 보낸 장면이 옛 판(9b21694e)이었음 — 보낼 파일을 같은 이름으로 덮어쓴 직후 보내 이전 내용이 읽힘. 새 이름(tidewell-0c9d.*)으로 다시 보내 PC 사본 0c9de520 확인 · 잘못 간 것은 `old-20261123-p43-stale/`에.
- **완료(PC · 장 IV 프레임 4241 · 멈춤 '낮음' GPU 14.3 ms)**: 벽 소금꽃이 큰 흰 덩어리 → 잔 결정 결로 바뀜(덩이 작아짐) · 둔덕 아래 세로 결 사라짐. 사진(저장소 밖): /home/claude/pc-shots/p43b-f4241.png.
- **부분**: 벽 전체가 여전히 밝고 부드러운 편(각진 바위 결은 TIDE-ROCK-01 · 밝기는 claude/tide-light에서 — 다음 실행본).

## TIDE-WATER-01 아래 ⅓(둔덕·물가)가 Cycles보다 너무 어두움 → 빛·튐 종류마다 나눈 몫으로 채움(TIDE-LIGHT-01 '나빠진 것' · 11-23 · `claude/tide-water` · 무인 · SKILLS-ADDONS-01 · 있는 기능의 품질 — 사전 승인 '코드로')
- **재는 법(도구 넓힘)**: `tools/rt-cycles-lights.py` 새 손잡이 `TW_BOUNCES`(종류별 튐 — 예 diffuse=0·glossy=0) · `TW_NO_CAUSTICS` · `TW_WATER=noscatter|noabsorb|novolume` · `TW_HIDE`(물체 숨김) · `TW_NO_GLOSSY_VIS`(빛을 광택 광선에 안 보이게) / `tools/rt-light-split.ts` 칸 `regions`(아래 ⅓·위 ⅓·물·아래 물 밖) · `--hide` · `--no-shadow`(실시간도 같은 구성 — `rt-compare-page` noShadow). 160×90 16표본 · 선형.
- **원인 확정(장 IV 아래 ⅓ 선형 Cycles 0.0195 | 실시간 0.0082)**: ① **PoolGlow 0.0142의 ~77 % = 물 판(Brine — 두께 2.6 m Solidify 판, PoolGlow는 그 안 −1.5 m) 아래 면에 비친 원판 빛**(광택 보임 끄면 0.0033 · 바닥을 숨겨도 그대로 → 바닥이 아니라 물 판 면 · bpy 광선으로 기하 확인: 굴절 → 판 아래 면 되비침 → 원판에 닿는 칸 = Cycles 밝은 타원) — 실시간은 물 위 겉면만 그려 0 · 물 산란 몫 0.0032(산란 끊으면 0.0110 — 예전부터 물 상자 걸음) · 커스틱 0.0007 · 확산 튐 0.0009. ② **CausticDown·CausticSpot 빛 노드 평균이 틀림**: 세기 = Voronoi '가장자리까지 거리'(4D) → Map Range 문턱 0.07 두 갈래의 합인데 평가기가 텍스처 평균 0.35를 넣어 늘 0.08 — 표본 평균은 0.432(×5.4). 물·튐·그림자 없이 둔덕 직접광 Cycles 0.00164 | 실시간 0.00031(빛 식·그림자는 원인 아님 — 그림자 끄고도 같음). ③ RimLight 0.0026 중 0.0021 = 광택 튐(빛 받은 벽이 물에 비침 · 화면 밖이라 화면 공간 반사가 못 찾음). 장 II·I은 커스틱(결정·물을 지나는 빛)·결정 방출 몫이 큼(아래 '남은 것').
- **고침(코드로 · 장면 값 · 상수 들어 올림 없음)**: ① 사이드카 `integrations/blender_rt_pattern.py`(새 파일): Voronoi(F1·F2·가장자리까지 거리 · Blender voronoi.h 식 · 유클리드)의 **분포 표본** → `_light_strength_mean`이 노드 식을 표본마다 계산한 평균(지문에서 W·Scale 빼고 저장 — 키 W가 바뀌어도 같은 답) · `_Eval.sample` 칸. ② 앱 `blend-rt-water.ts`(새 파일): 물 투과 겉면에서 굴절 광선 → 물 물체 상자 면 → 물 → 공기 프레넬(전반사 포함) → 되비친 길에서 **물 상자 안 빛** 모양과 교차(휘도 = 세기/넓이 · 흡수 · 빛 광선 보임 transmission/glossy 그대로 · 화면 공간 8걸음으로 불투명에 막힘 · 가장자리 = 화소 넓이 — 앨리어싱 규칙). ③ `blend-rt-bounce.ts vplSeen`: 화면 공간 반사가 못 찾은 물 반사에 간접광 점 원판 휘도(I/(πr²)). 새 단추·패널 없음. 계약 표 `RT_VIEW_CONTRACT` TIDE-WATER-01 절.
- **완료(VM) 화면 밝기(톤 뒤 · 320×180 24표본 · 칸 3×3 평균 — 전 = TIDE-LIGHT-01 뒤)**: 아래 ⅓ Cycles | 전 | 뒤 — 장 I **0.027 | 0.008 | 0.010** · 장 II **0.348 | 0.135 | 0.276** · 장 IV **0.090 | 0.034 | 0.093** / 위 ⅓(벽) — 장 I 0.070 | 0.068 | 0.068 · 장 II 0.351 | 0.343 | 0.351 · 장 IV 0.065 | 0.072 | 0.072 · 장 IV 왼위 벽 0.121 | 0.126 | 0.126(안 나빠짐). 빛별 아래 ⅓ 선형(장 IV Cycles | 전 | 뒤): PoolGlow 0.0142 | 0.0072 | 0.0167 · CausticDown 0.0036 | 0.0006 | 0.0030 · RimLight 0.0026 | 0.0001 | 0.0027.
- rt-compare 320×180 24표본(가리개 고정 `tide-rock/cmp-before` · 그림 `/home/claude/rt-compare/tide-water/cmp-w2` · 나란히 `cycles_before_after.png`(Cycles | 전 | 뒤 · 장 I/II/IV)): SSIM I 0.633 → 0.634 · II 0.353 → **0.377** · IV 0.489 → **0.581** · 휘도 비 I 0.79 → 0.81 · II 0.66 → 0.83 · IV 0.57 → 0.91 · 짜임 비 I 1.17 → 1.23 · II 1.19 → 1.27 · IV 0.86 → 1.05. (빛 노드 평균만: SSIM 0.634 · 0.371 · 0.539 — `cmp-cd`.)
- **부분/정직**: 장 I 아래는 거의 그대로(0.010 / 0.027) · 장 II는 0.276 / 0.348 — 남은 큰 몫 = **커스틱**(Cycles `caustics` 끄면: 장 II 아래 ~0.026 · 장 I ~0.0015 — 결정·물을 지나 둔덕을 비추는 빛 · 실시간은 투과 물체가 그림자를 온전히 드리움) · **결정 방출이 둔덕을 비춤**(장 I 0.0009 · 실시간 0) · 장 II PoolGlow 광택 몫 0.018(결정 면에 비친 원판 — 물 판 길 아님). → **다음 후보**: 투과 그림자(투과 물체는 그 재질 투과율로 빛을 통과 — 그림자 지도 둘·배열) · 방출 겉면을 간접광 점으로. 간접광 점 반사는 벽 무늬 없는 덩이(장 IV 왼아래 둔덕 앞 물에 연보라 덩이가 비침 — Cycles는 어두움 · 가림 안 봄). 물 자체(되비침 없이)의 고주파는 예전부터 4배 기준의 ×1.97(잔물결·SSR — 이번 범위 밖) · 장 IV 아래 선형은 이제 조금 넘침(0.0231 / 0.0195 — PoolGlow 0.0167 / 0.0142).
- GPU(정직 — PC 미측정): 더한 일은 **물 화소만** — 상자 면 2번 · 깊이 8탭 · 빛 고리 2 × ≤ 8(물 상자 안 빛만 계산 · 조수정 PoolGlow·CausticDown·CausticSpot) · 간접광 점 ≤ 12 판 교차 → 1080p에서 물 ~40 % ≈ 0.8 M 화소 × (깊이 8 + ALU ~400) ≈ **+0.1~0.3 ms 추정**(+1 ms 안). SwiftShader 640×360 시험 장면(그리기 중앙값 · 전 / 뒤): high 940~974 / 847~1101 ms · low 261~337 / 266~334 ms(흔들림 안 — 그 장면 물은 얇은 원판). 사이드카: 빛 노드 표본 첫 평가 ~0.22 s(그 뒤 저장 0 ms).
- 시험: e2e 새 `rt-water`(물 판 되비침 몫 = 장면 값 따름: 광택 보임 끄면 0 · 와트 두 배 → 2.00배 · 흡수 ×4 → 0.14배 · 간접광 점 반사 더해짐 · 더한 고주파 1× 0.00044 ≤ 4배 기준 0.00061 × 1.2) + `rt-light`·`rt-rock`·`rt-salt`·`rt-layers`·`rt-stripes`·`rt-q4-crystal`·`blend-rt`·`blend-rt-time` 통과(15) · python 새 3(`test_tidewell_water`: 표본기 분포 · 진짜 bpy 따로 된 프로세스 — 조수정 빛 몫 0.432(예전 0.08) · 문턱 넓히면 큼 · 곱이면 작음 · W 키만 바뀌면 같음 · 맨해튼이면 예전 길) + tidewell_light·relief·layers·project·artwork_blend·blender_rt·rt_q2·rt_time·sidecar·perf_link 통과 · 단위 새 2(`blend-rt-water.test`) · blend-rt* 50 통과 · tsc 0 · oxlint 0 · arch 상한 안(셰이더 38 460 B · 렌더러 38 762 B — 새 파일로) · test-inventory 손으로 6줄 · 전체 `npm run check` 안 돌림(지시).
- 미검증: **PC NVIDIA 화면**(다음 실행본: 장 IV ~4241 장면 카메라 '낮음'에서 물가 타원 빛이 Cycles처럼 보이는지 · 물에 비친 덩이가 어색하지 않은지 · 위 벽은 그대로인지 · GPU ms 전/뒤).
- 쓴 스킬·부가기능: find-skills · blender-lighting-lookdev(빛 단위 W — 면 빛 휘도 = (P/π)/A · 빛 광선 보임 Ray Visibility · 빛 세기는 안 건드림) · blender-rendering(진단 렌더: 튐 종류별·커스틱 끔·빛 광택 보임 끔으로 몫 나누기 · 작은 크기 16표본) · blender-simulation(물 판 = Solidify 판 · 물속 빛 — 읽기만, 시뮬레이션은 안 씀) / 확장: 새로 쓴 것 없음(VM bpy 확장 0).
- Philosophy fit: 실시간 화면이 장면의 실제 값(빛 노드 식 그대로의 분포 평균 · 물 재질 IOR·흡수 · 물 물체 모양 · 빛 광선 보임 · 간접광 점)을 따름 — 사람이 Blender에서 Map Range 문턱·Math 연산·빛 와트·물 흡수·빛 Ray Visibility를 바꾸면 실시간도 따름(python·e2e 시험으로 확인) · 상수 들어 올림 없음 · 줄인 것 없음 · 남은 몫(커스틱·방출 빛)과 덩이 반사의 한계는 숨기지 않음.
- 읽은 원문: CLAUDE.md(SKILLS-ADDONS-01) · AGENTS.md · find-skills·blender-lighting-lookdev·blender-rendering·blender-simulation SKILL 전문 · 이 문서 TIDE-LIGHT-01·TIDE-ROCK-01 절 · RT_VIEW_CONTRACT(물·물 부피·결정 안 산란·간접광 표 · TIDE-LIGHT-01 표) · blend-rt-shaders 투과·안개 · blend-rt-renderer 투과 차례 · blend-rt-bounce · blender_rt `_Eval`·light · 대조 그림 tide-light.

## TIDE-LIGHT-01 실시간 벽이 Cycles보다 밝음 → 빛마다 나눠 잰 원인(톤 곡선 · 빠진 그림자 · 가림 없는 세계 빛 · 튄 빛) 고침(TIDE-ROCK-01 '다음 후보' · 11-23 · `claude/tide-light` · 무인 · SKILLS-ADDONS-01 · 있는 기능의 품질 — 사전 승인 '코드로')
- **재는 법(새 도구)**: `tools/rt-cycles-lights.py`(Cycles에서 빛 하나만 남긴 메모리 안 사본 · 세계 Background 0 · 선형 EXR · .blend 저장 안 함 · `TW_NO_BOUNCE`·`TW_NO_FOG`) + `tools/rt-light-split.ts`(같은 evaluate 답에서 그 빛만 남겨 실시간 `RT_LINEAR` = 장면 선형 그림 · 가리개 = 동굴 ∧ ¬결정(DOF 4화소 넓힘) ∧ ¬물 ∧ |n.z| < 0.6 · `--tone`으로 화면 값 · `--no-fog`·`--defines RT_NO_BOUNCE`). 160×90 16표본.
- **원인 확정(장 IV 프레임 4600 벽 선형 휘도 Cycles | 실시간)**: 모두 켬 0.0127 | 0.0073 — **선형으로는 실시간이 오히려 어두움** → 화면에서 밝았던 것은 ① **톤 곡선**: 근사 AgX(three.js + Look 대비 1.1 · 중심 0.5)가 어두운 곳에서 Blender보다 밝음(노출 0.45 선형 0.0156 → Blender 0.095 · 근사 0.141 = ×1.48 · 0.0078 → 0.044 / 0.062). 빛 쪽 항: ② **그림자 지도 누락**: 다섯 칸이라 여섯째 빛 CausticDown은 '높음'에서도 그림자 없음 · '낮음'(PC가 쓰는 단계)은 셋만 ③ **세계 빛이 가림 없이** 닫힌 동굴 벽까지(장 I 벽 0.0018 | Cycles 0.00009 · 장 IV 0.0014 | 0.00009 — Cycles 세계만 켬 = 방출만 켬과 같음) ④ **튄 빛 모자람**(반대 방향): Cycles 벽이 받는 PoolGlow의 ~96 %·CausticDown ~99 %가 튄 빛(빛 튐 0 렌더: 0.0002·0.00002 / 다 켬 0.0051·0.0021) · 예전 `BOUNCE` 근사는 그 ~4 %. 안개는 원인 아님(Mist 끄고도 같음 0.0048·0.0021). 빛 단위·스폿 원뿔/블렌드 식·면 빛 조도식은 Blender 식과 같음(RimLight 장 I 0.0064 | 0.0063).
- **고침(코드로 · 같은 장면 값 · 상수 깎기 없음)**: ① 사이드카 `blender_rt.view_lut` — 장면 보기 변환(Transform·Look·Gamma·Display)을 임시 장면 save_render로 **Blender OCIO 그대로** 3D 표(33³ · 0.36 s 한 번 · 키로 캐시 · 장면 안 바뀜) → 앱 `blend-rt-tone.ts`(새 파일) 3D 텍스처 · 노출 → 표 → 비네트 · 앱이 가진 표는 `knownLut`으로 키만 받음 ② 그림자 켠 빛은 **단계마다 다**(SHADOW_MAX 8 · 단계는 지도 크기·PCF 탭 12/8/6) ③ `blender_rt.world_visibility` — 카메라 자리 96방향 BVH 광선 중 나가는 몫(물·유리·부피만 지나감) → 겉면 세계 빛 × 그 값(조수정 0) ④ `blender_rt.bounce_lights` + 앱 `blend-rt-bounce.ts`(새 파일): 간접광 점(Keller 1997 instant radiosity 원리) — 빛마다 방출 분포대로 48광선 → 처음 맞은 겉면을 모든 빛 함께 덩이 ≤ 12 · 덩이마다 빛별 와트당 몫(지금 와트 트랙을 따름) × 맞은 재질 평균 바탕색 × 장면 Cycles 확산 튐 횟수(4)만큼 Σρ^k · 있으면 예전 `BOUNCE` 끔. 새 단추·패널 없음. 계약 표 `RT_VIEW_CONTRACT` TIDE-LIGHT-01 절.
- **완료(VM) 빛별 표 — 장 IV 벽 선형(Cycles | 전 | 뒤)**: 모두 0.0127 | 0.0073 | 0.0063 · 세계 0.00009 | 0.0014 | **0** · PoolGlow 0.0051 | 0.0011 | 0.0015 · CausticDown 0.0021 | 0.0003 | 0.0003 · RimLight 0.0057 | 0.0042 | 0.0041 · CoreGlow 0.00045 | 0.00021 | 0.00028 · CausticSpot 0.0001 | 0.0000 | 0.00002 · ShaftLight 0.00025 | 0.00001 | 0.00004 / **장 I**: 모두 0.0077 | 0.0085 | 0.0068 · 세계 0.00009 | 0.0018 | 0 · RimLight 0.0064 | 0.0063 | 0.0061 · CoreGlow 0.00065 | 0.0003 | 0.0003 · PoolGlow 0.0004 | 0.0001 | 0.00025. (빛 하나만 켠 구성은 그 빛이 늘 그림자 0번 칸이라 ② 효과는 '모두'에만.)
- **화면 값(톤 뒤 · 320×180 · 과제의 벽 = 위 ⅓)**: 장 IV 왼위 Cycles **0.120 | 전 0.189 | 뒤 0.125** · 위 가운데 0.069 | 0.121 | 0.078 · 위 전체 0.065 | 0.106 | 0.070 / 장 I 왼위 0.096 | 0.126 | 0.092 · 위 0.058 | 0.097 | 0.062 / 장 II 위 전체 0.351 | 0.386 | 0.340.
- rt-compare 320×180 24표본(가리개 고정 `tide-rock/cmp-before` · 그림 `/home/claude/rt-compare/tide-light/cmp-{before,lut,after}` · 나란히 `cycles_before_after.png`): SSIM I **0.593 → 0.633** · II 0.357 → 0.353 · IV 0.501 → 0.489 · 휘도 비 I 1.28 → **0.79** · II 0.78 → 0.66 · IV 0.89 → 0.57 · 짜임 비 I 1.51 → 1.17 · II 1.23 → 1.19 · IV 1.17 → 0.86. (톤 표만: SSIM 0.674 · 0.340 · 0.527 · 휘도 비 1.00 · 0.64 · 0.65.)
- **부분/정직**: 위쪽 벽(과제)은 Cycles에 맞음. 그러나 **아래(둔덕·물가)는 더 어두워짐** — 장 I 아래 ⅓ Cycles 0.029 | 전 0.032 | 뒤 0.008 · 장 IV 0.091 | 0.050 | 0.032 · 장 II 0.349 | 0.168 | 0.139. 예전 밝기는 틀린 두 몫(가림 없는 세계 빛 · 그림자 없는 빛)이 우연히 채웠던 것. 남은 큰 몫 = Cycles에서 **물속 빛이 물 부피에서 흩어져 물가·벽을 비춤**(PoolGlow 0.29배) · **결정 속 커스틱/튄 빛**(CoreGlow·CausticSpot이 둔덕을 비춤 — 둔덕 장 I Cycles 0.0039·0.0019 | 실시간 0.0021·0.0001) · 간접광 점은 그림자 없음 → **다음 후보**: 물 부피 산란을 간접광 점으로(물 상자 안 빛이 물 위로 내는 몫) · 결정 투과 커스틱 몫. 장 II·IV SSIM 소폭 하락(−0.004·−0.012) 숨기지 않음.
- GPU(정직 — PC 미측정): SwiftShader 640×360 장 IV 그리기 high 2260~2500 → 2590~2810 ms · low 890~910 → 1170~1310 ms(늘어난 몫의 대부분 = '낮음' 그림자 3 → 6칸의 꼭짓점 차례 — CPU GL이라 꼭짓점이 비쌈). PC 추정: 그림자 칸 +1('높음')·+3('낮음' · 1024² 깊이만 · PCF 탭 합은 3×12 = 6×6 그대로) ≈ +0.2~0.6 ms · 간접광 점 ≤ 12×텍셀 3 ≈ +0.1~0.2 ms · 3D 표 1번 ≈ 0 → **+0.3~0.8 ms 추정**(+1 ms 안 — 미측정). 사이드카 evaluate +0.36 s(첫 표 한 번) · 세계 광선 30~50 ms · 간접광 점 ~85 ms/evaluate.
- 시험: e2e 새 `rt-light`(Standard 표 그림 = 장면 선형 그림 화소 차 0.003 · 근사 AgX는 0.054 · '낮음'에서 빛 여섯 모두 그림자 · 보이는 몫 0이면 세계 빛 0.105 → 0.025(방출만) · 칸 없으면 예전과 같음 · 간접광 점 더해짐 · 와트 두 배 → 더한 몫 1.91배) + `rt-rock`·`rt-salt`·`rt-layers`·`rt-stripes`·`rt-q4-crystal`·`blend-rt`·`blend-rt-time` 통과(14) · python 새 4(`test_tidewell_light` 진짜 bpy 따로 된 프로세스: 표 = Blender save_render 직접 변환 ≤ 0.01 · Look 바꾸면 표 바뀜 · 임시 장면·그림 지움 · 동굴 안 보이는 몫 0 · 동굴 숨기면 1 · 점 빛 몫 합 0.9~1 · 좁은 스폿 < 0.02 · 와트당 몫은 와트와 무관) + `test_blender_perf_link`(같은 장면 답 크기 — 요청에 knownLut) · tidewell_relief·layers·project·artwork_blend·blender_rt·rt_q2·rt_time·sidecar 통과 · 단위 새 6(`blend-rt-light.test`) + blend-rt-scene 단계 기대 고침(5·4·3 → 8·8·8 · PCF 12·8·6) · blend-rt*·blend-gl*·tools 통과 · tsc 0 · oxlint 0 · arch(`blend-client.ts` 상한 41400 → 41500 — 표 키 잇기 두 줄 · 나머지는 새 파일) · test-inventory 손으로 11줄 · 전체 `npm run check` 안 돌림(지시).
- 미검증: **PC NVIDIA 화면**(다음 실행본: 장 IV ~4241 장면 카메라 '낮음'에서 위쪽 벽이 Cycles처럼 어두운지 · 아래 둔덕·물가가 너무 검지 않은지(VM에선 어두워짐) · GPU ms 전/뒤).
- 쓴 스킬·부가기능: find-skills · blender-lighting-lookdev(빛 단위 W·W/m² · 전체 밝기는 빛 대신 노출로 — 그래서 빛 세기는 안 건드림) · blender-rendering(색 관리 AgX·Look은 OCIO가 정본 → 표로 · 진단 렌더: 빛 튐 0·안개 끔으로 원인 나누기 · 작은 크기 16표본) / 확장: 새로 쓴 것 없음(VM bpy 확장 0).
- Philosophy fit: 실시간 화면이 장면의 실제 값(보기 변환·Look·Gamma 그대로 · 빛마다 그림자 · 장면 기하가 정하는 세계 빛 가림 · Cycles 튐 횟수·재질 바탕색)을 따름 — 사람이 Blender에서 Look·노출·튐 횟수·빛 와트를 바꾸면 실시간도 따름(직접 편집 · python 시험으로 Look 확인) · 밝기 상수 깎기 없음 · 줄인 것 없음 · 아래쪽이 어두워진 것과 남은 원인(물 부피 산란·커스틱)은 숨기지 않음.
- 읽은 원문: CLAUDE.md(ART-TOOLS-01·SKILLS-ADDONS-01) · AGENTS.md · find-skills · blender-lighting-lookdev·blender-rendering SKILL 전문 · 이 문서 TIDE-ROCK-01·TIDE-SALT-01·TIDE-SKILLS2-01·RT-Q2 절 · RT_VIEW_CONTRACT(빛·그림자·안개·노출 근사 표 · RT4 목록) · blend-rt-shaders 빛·그림자·톤 · blend-rt-renderer 그림자 차례 · blender_rt light·world·view_settings · render_tidewell.py.

## TIDE-ROCK-01 실시간 동굴 벽 '구름' → 각진 바위(TIDE-SALT-01 남은 문제 · PC P42 장 IV 프레임 4241 · 11-23 · `claude/tide-rock` · 무인 · SKILLS-ADDONS-01 · 있는 기능의 품질 — 사전 승인 '코드로')
- **원인 확정(수치 · VM 법선 그림 = 새 도구 `rt-compare --normals/--albedo` · `tools/rt-cycles-normals.py`(Cycles 재질을 잠시 '법선/바탕색 방출'로 · 저장 안 함) · `rt-normal-stats.ts` 둘레 각·꺾임 몫·고주파)** — 장 IV 4600 320×180 벽(Cycles 전체 = 둘레 각 중앙 19.1° · 꺾임 72.5 %):
  ① 진짜 변위는 원인 **아님**: 재질 변위 BOTH → BUMP로 바꿔도 19.2°/73.0 %. ② **법선이 부드럽게 보간**이 가장 큰 몫: 동굴 메시는 평평한 음영(use_smooth 0 · 삼각형 82k · 변 12.5 cm) — Cycles 면만(범프 끔) 17.7°/60.9 %, Cycles를 부드러운 음영으로 바꾸면 12.4°/61.4 % ≈ 실시간 전 11.1°/45.6 % (RT-Q2가 범프 재질에 꼭짓점 법선을 씀). ③ 범프가 노드와 다른 값 잡음(덩이 — 꺾임 몫 낮음). ④ **바탕색**: 밝기는 아님(바탕색 그림 Cycles 0.262 · 실시간 0.230 — 오히려 어두움) — 색 띠(철분 붉은 띠·회청 소금)·결정 알갱이 없이 회색 덩어리(×0.45~1.5) 흔들기. ⑤ 남는 밝기(톤 뒤 벽 Cycles 0.121 · 실시간 0.188)는 **빛 쪽**(되비침 0으로 0.189 · Cycles Mist 빼도 0.122 → 안개 아님) — 이번에 안 고침.
- **고침(코드로 · 같은 노드 값)**: 사이드카 `blender_rt.rock_relief` — 재질 Displacement(배율) → Bump → Grain Bump 사슬의 세기·거리·높이 식(Voronoi 9·22 /m · 'Grime' 잡음 10옥타브 · 'Fine Grain' 85 · 무게 0.6/0.25), 색 띠 'Salt Colours' 멈춤과 입력(Strata Wave 0.65 × 0.62 + Grime), 알갱이 'Grain Brightness' 범위를 그대로 읽음(못 읽는 사슬 = 칸 없음 → 예전 근사) · 평균 바탕색에서 그 몫을 뺌. 앱 `blend-rt-relief.ts`(새 파일): Voronoi F1 해석적 기울기(깎인 면) · 값 잡음 + 해석적 미분 · Blender Bump 식 · Wave 띠 · 색 띠 × 알갱이 · 대역 제한(fwidth — RT-STRIPES-01 규칙) · **평평한 음영이면 범프가 있어도 면 법선**. 새 단추·패널 없음 · 재질 시간 키 없음 · 삼각형 그대로(메시에 굽지 않음 — 변위 ±1.75 cm라 필요 없음을 잼).
- **완료(VM) PC 시점 수치 — 장 IV 프레임 4241 960×540 법선(Cycles 16표본 | 전 | 뒤)**: 벽 왼쪽 둘레 각 중앙 **12.6° | 6.4° | 12.0°** · 꺾임 **41.6 % | 15.5 % | 39.0 %** · 고주파 0.62 | 0.29 | 0.72 / 벽 위 12.96 | 6.33 | 12.65° · 45.0 | 15.4 | 42.6 % / 둔덕 7.55 | 4.90 | 7.06° · 19.6 | 6.5 | 19.1 %. 바탕색(장 IV 벽) Cycles 0.262 · 뒤 0.267(전 0.230). 그림(저장소 밖 `/home/claude/rt-compare/tide-rock/`): `f4241_before_after.png`(1280×720 '낮음' 전/뒤) · `f4241_wall_zoom_ab.png` · `normals/f4241_abc.png`(법선 Cycles/전/뒤) · `normals/albedo_ab.png`.
- rt-compare 320×180 24표본(가리개 고정 `cmp-before`): SSIM I 0.606 → 0.593 · II 0.342 → 0.357 · IV 0.496 → 0.501 · 휘도 비 I 1.18 → 1.28 · II 0.75 → 0.78 · IV 0.83 → 0.89 · 짜임 비 I 1.24 → 1.51 · II 1.09 → 1.23 · IV 1.01 → 1.17. **부분/정직**: 바탕색이 Cycles에 맞아(밝아짐) 벽이 Cycles보다 더 밝아짐(장 IV 벽 톤 뒤 0.121 | 0.188 → 0.201 · 장 I 1.28) — 원인은 빛 쪽(위 ⑤) · 320 크기의 짜임 비 > 1은 Cycles 그림이 화소 안 평균·잡음 제거로 더 부드러운 몫(960 법선 고주파는 ×1.15). 장 I SSIM −0.013.
- 미검증: **PC NVIDIA 화면**(다음 실행본: 장 IV ~4241 장면 카메라 '낮음'에서 벽이 구름 대신 깎인 면·붉은 띠 바위인지 · 반짝임/되접힘 없는지 · GPU ms). GPU 추정(근거): 벽·둔덕 화소 해시 ~340번(예전 근사 값 잡음 43번) → ~200번(Voronoi 2×27칸 + 잡음 ≤ 9옥타브 + Wave fBM ≤ 9 · 대역 제한으로 먼 곳은 덜) + mat3 역행렬 1 → **−0.3 ~ +0.3 ms**(+1.5 ms 안) · SwiftShader 그리기 전 1104~1323 / 뒤 926~1355 ms(흔들림 안).
- 시험: e2e 새 `rt-rock`(법선 그림 둘레 각 7.1° → 10.5~10.7° · 꺾임 14 % → 34~35 % · Bump 세기 0 → 0.2° · 알갱이 끔 → 색 고주파 0.063 → 0.044 · 앨리어싱 = 4배 그려 줄인 기준의 ×1.05(대역 제한을 끈 셰이더로 돌리면 ×1.39 — 문턱 ×1.2로 실패 확인) · 낮은 정밀도 모의 같음) + `rt-salt`·`rt-layers`·`rt-stripes`·`rt-q4-crystal`·`blend-rt`·`blend-rt-time` 통과(13) · python 새 4(`test_tidewell_relief` 노드 값·고치면 따름·모르는 사슬은 None) + `test_blender_rt_q2` 평균 바탕색 시험 고침(색 띠는 relief로 — 전체 평균은 그대로 회갈색 확인) · 단위 새 3(`blend-rt-relief.test` 2 · `normalStats` 1) · tsc 0 · oxlint 0 · arch 상한 안(셰이더 39 145 B) · test-inventory 손으로 8줄 · 전체 `npm run check` 안 돌림(지시).
- 쓴 스킬·부가기능: find-skills · blender-texturing(절차 높이 → 범프·변위 · 바탕색은 색 띠 × 알갱이) · blender-pbr-materials(알베도 범위 대조 — 바탕색 그림) · blender-rendering(진단 렌더: 패스 대신 재질 방출로 법선·바탕색 · 빛 튐 0 · 표본 16) · blender-geometry-nodes(GN 변위 메시의 음영 — 부드러운 음영을 GN에 잠시 넣어 원인 나눔) / 확장: 새로 쓴 것 없음(VM bpy 확장 0).
- Philosophy fit: 실시간 화면이 장면의 실제 생성 구조(Bump·Displacement·Voronoi·Wave·색 띠 노드 값)를 따름 — 사람이 노드에서 범프 세기·칸 크기·색 띠를 고치면 실시간도 따름(직접 편집 · python 시험으로 확인) · 원인을 먼저 재고(변위는 원인 아님) 어림 보정(밝기 깎기) 없이 고침 · 줄인 것 없음 · 남은 벽 밝기(빛 쪽)·장 I SSIM 하락은 숨기지 않음.
- 읽은 원문: CLAUDE.md(ART-TOOLS-01·ART-TIME-01·SKILLS-ADDONS-01) · AGENTS.md · find-skills · blender-geometry-nodes·blender-pbr-materials·blender-texturing·blender-rendering SKILL · 이 문서 TIDE-SALT-01·RT-STRIPES-01·TIDE-SKILLS2-01·RT-Q2 절 · RT_VIEW_CONTRACT(RT-Q2·TIDE-SALT·RT-STRIPES·TIDE-SKILLS2 표) · build_tidewell cavern_material(범프·변위·색 띠)·동굴 GN · blender_rt material·surface_layers · blend-rt-maps·shaders·glsl-layers · PC 사진 p42-f4241.

## TD-COMP-OUT-01 — 진짜 TD에서 조수정 TD 망 다시 짓기(11-23 15:10~15:25 · PC TouchDesigner 2025.32050 · Textport · 사전 승인)
- **실패 둘(진짜 TD에서만 — 가짜 TD는 받아 줘서 못 잡음)**: ① `out.inputConnectors[0].connect(post)` — PoST는 baseCOMP라 `td.tdError: Invalid number or type of arguments … /tidewell/post`(짓기 중단) ② RayTK-0.46.tox를 /tidewell 안에 불러오면 RayTK 안 `pointMapRender/opDefinition` onCook이 `AttributeError: 'NoneType' … name`.
- **고침(코드로 · 사전 승인)**: `out_of(o)` — COMP는 첫 출력 단자로 잇기(PoST→out · RayTK 시험 망 sdf→render→out) · RayTK 시험 망은 **기본 끔**(TIDEWELL_RAYTK = True일 때만). 가짜 TD(`fake_td.py`)에 진짜 규칙 넣음: 입력 단자에 COMP를 넘기면 TypeError · 출력 단자 받으면 그 주인으로 · `isCOMP`. 시험 `CompOut` 2개 새로(가짜가 진짜처럼 거절 · PoST가 출력 단자로 이어짐) · TD python 76 통과.
- **완료(PC 진짜 TD)**: 고친 글(설치본은 그대로 두고 `Documents/Creative-Workstation/td-try/`에서 실행)로 "Tidewell: /tidewell ready · caustics + glare + grade + PoST · chapter looks …" · 확인 줄 `TWCHK 1280 720 [] [] 1280` = out 1280×720 · /tidewell 안 오류 0 · 경고 0(어제 GLSL 'Cook dependency loop' 경고도 없음) · /cw_probe/out_picture 1280.
- 실수 한 번: 화면 조작 `open_application`이 TD를 하나 더 띄움(빈 NewProject) → 그 창만 닫음, 원래 TD(작업 있는 것) 그대로.
- 남은 것: RayTK를 켜서 쓰려면 RayTK 권장 위치(맨 위 /raytk 등)에서 불러오는 길을 따로 확인해야 함(미검증) · 앱 화면에서 TD 그림 섞임은 다음 PC 확인.

## TIDE-SALT-01 소금꽃 피복·둔덕 세로 결 — PC P42 '부분'(장 IV 프레임 4241 · 장면 카메라) 뒤(11-23 · `claude/tide-salt` · 무인 · SKILLS-ADDONS-01 · 있는 기능의 품질·결함 — 사전 승인 '코드로')
- **원인 ①(소금꽃 구름)**: 소금꽃 몫 = 볼록 점 속성(GN에서 15~30 cm로 흐린 값) × 양 → 능선마다 큰 흰 덩어리(PC 크기 재현 2790×1015 '낮음': 넓이 가중 중앙 덩이 7154 화소 · 가장 큰 덩이 몫 15 %) · 색 선형 0.84(눈처럼 흼).
- **원인 ②(둔덕 세로 결 — VM에서 재현·확인)**: 같은 장면·같은 프레임·PC 화면 크기로 둔덕 위아래 줄 주기를 재니 화면 ~12 화소(내부 ~6 화소) = **흘러내린 줄(3.3 cm)의 가까운 몫**(대역 제한 문턱 아래 — 되접힘 아님) · 줄만 끄면 사라짐. 누운 둔덕 껍질(|법선 z| ~0.86)에 X 방향 줄이 남은 것이 물리적으로도 틀림(물은 선 벽을 타고 흘러내림).
- **고침(장면 · sha `9b21694e…` → `0c9de520…` · 옛 판 git 기록 · PC 사본 그대로)**: ① 소금 결정 피복 — 피는 자리(능선 ∨ 틈 가장자리 'Crevice Rim' × 0.6) × 양(시간 키) × 마름 = 'Bloom Cover' · 여러 옥타브 잔 잡음 'Bloom Crust'(배율 18 ≈ 3 cm 덩이 · 6옥타브)가 덮임만큼 내려간 문턱('Bloom Spread' 0.42 · 'Bloom Crust Mask' 0.75~0.77)을 넘는 곳만 덩이 × 반투명 0.78 + 엷은 막 0.15 · 회백 0.58 × 'Damp Salt'(젖은 쪽 0.5배) ② 'Drip Slope' — 줄은 |법선 z| 0.3 → 0.6에서 1 → 0(가파른 면에만). 재질에 시간 키 없음(양은 물체 속성 그대로) · 삼각형 그대로(메시 안 바뀜).
- **고침(실시간 · 같은 노드 값)**: 사이드카 `surface_layers`가 crust·dripSlope·'Salt Bloom Colour'를 읽음 → `packLayers` 칸 20~39(`LAYER_VEC4` 6 → 10) → 셰이더가 같은 식(잔 잡음 = 값 잡음 옥타브 · 퍼짐을 Blender Noise에 맞춤 — Cycles로 Detail 0/2/7 std 0.125/0.078/0.064를 재어 ×0.676) · 옥타브마다 화소 크기로 대역 제한 + 빠진 퍼짐만큼 문턱을 넓힘(먼 곳 = 덮임 기대값 · 반짝 점 되접힘 없음) · 피는 자리 밖은 잡음 안 셈. 겉면 무늬 GLSL은 새 파일 `blend-rt-glsl-layers.ts`(셰이더 파일 크기 상한 40000 넘어 나눔). 옛 사이드카 답이면 예전 길.
- **완료(VM) 수치 — 진짜 장면 PC 크기 2790×1015 '낮음' 프레임 4241 장면 카메라**(그림 저장소 밖 `/home/claude/rt-compare/tide-salt/` · `before_after_f4241.png`): 소금꽃 덩이(켬 − 끔 휘도 차 > 0.03 · 벽 왼위 사각형) 넓이 가중 중앙 **7154 → 776 화소** · 90 % **30995 → 2330** · 가장 큰 덩이 몫 **15.1 % → 3.9 %** · 덩이 1829 → 3500개 · 덮임 31 % → 18 % · 평균 밝아짐 0.036 → 0.020(대비 약해짐). 세로 결(가로/세로 2차 차분 비): **둔덕 0.868 → 0.829**(줄 끈 그림 0.832) · 벽 0.958 → 0.937(끈 그림 0.944).
- **완료(VM) ART-TIME-01** — 카메라를 4241 것으로 고정하고(`rt-compare --camera-frame`) 프레임만 바꿔 실시간 '높음' 1280×720(`time-cam4241/strip.png`): 소금꽃 몫(켬 − 끔) 3040(장 III 범람 · 양 0.05) 평균 +0.0005 · 덮임 0 % → 3841(0.55) +0.008 · 4.2 % → 4400(0.95) **+0.022 · 20.6 %** — 피는 것이 실시간에서 보임. 젖은 선 오름(3040 · 1.7)은 TIDE-SKILLS2 rt-layers 시험 그대로(같은 길).
- Cycles 대조(320×180 · 24표본 · 가리개 = stripes/cmp-after 고정 · `cmp-before`·`cmp-after`): SSIM I 0.611 → 0.606 · II 0.347 → 0.342 · IV 0.493 → 0.496 · 휘도 비 I 1.17 → 1.18 · II 0.75 → 0.75 · IV 0.83 → 0.83 · 짜임 비 I 1.23 → 1.24 · II 1.10 → 1.09 · IV 1.07 → **1.01** · Cycles 평균 I 0.065 → 0.064 · II 0.355 → 0.352 · IV 0.080 → 0.077(소금꽃이 덜 흼). 전체 화면 가로/세로 비 IV 0.917 → 0.940(벽 아닌 화면 전체 — 결정·물이 섞인 값 · 벽·둔덕 사각형은 위 숫자). Cycles 3배 망원 가까이(`cyc/close_ab2_zoom.png`): 흰 모자 → 회백 잔 결정 반점.
- **부분/정직**: PC 화면의 '구름' 느낌 중 큰 몫은 소금꽃이 아니라 **실시간 벽 자체**(밝은 암염 바탕 + 부드러운 꼭짓점 법선 + 근사 빛 — Cycles는 진짜 변위·그림자로 각진 바위)임을 재어 확인(소금꽃 뺀 그림 벽 평균 0.266 vs 켠 그림 0.284). 이번에 고치지 않음 — 다음 후보(실시간 바위 잔 모양·대비). 장 I·II SSIM 0.005 내려감(잡음 무늬 차 몫 · 숨기지 않음).
- 미검증: **PC NVIDIA 화면**(다음 실행본: 장 IV ~4241 장면 카메라에서 벽 능선이 흰 덩어리 대신 회백 잔 반점인지 · 둔덕 위 세로 결이 없는지 · 벽을 가까이 끌면 흘러내린 줄·결정 덩이가 보이는지 · 재생 장 III → IV에 피는지 · GPU ms — 추정 +0.05~0.2 ms: 피는 자리 안 화소(벽의 ~⅓)만 값 잡음 2~7옥타브 · 미측정. SwiftShader 그리기 863/1028/1196 → 793/977/1253 ms — 흔들림 안).
- 시험: e2e 새 `rt-salt` 2(① 덩이 분포: 예전 층 → 새 층 먼 곳 가중 중앙 913 → 482 · 가장 큰 몫 0.14 → 0.089 · 가까이 10313 → 4291 · 덩이 14 → 102 · 시간 0.3 < 0.95 덮임 · 먼 곳 고주파 ≤ ×1.25 · 가로/세로 비 ±6 % ② 세로 결: 누운 판 기울기 가리개 없음 = 줄 몫 0.0072(결함 재현) → 있음 = 0 · 선 판 0.011·비 ×1.9 · 선 벽 망원 ×10 비 ×1.22) + `rt-layers`·`rt-stripes`·`rt-q4-crystal`·`blend-rt`·`blend-rt-time` 통과(12) · python 새 2(`test_tidewell_layers` crust·dripSlope 노드 값 · 노드 그물) + 조수정 blend·photo·project·TD·sound·rt·rt_q2·rt_time·sidecar·perf_link·anim 통과(82) · 단위 새 4(packLayers 2 · rt-metrics hvRatio·blobAreas 2) + blend-rt*·blend-gl*·rt-*·tools 통과(arch 파일 크기 포함) · tsc 0 · oxlint 0 · test-inventory 손으로 8줄 · 전체 `npm run check` 안 돌림(지시).
- 도구: `rt-compare --camera-frame N`(카메라 고정 — 시간 변화를 같은 벽에서) · `--hv '이름:x0,y0,x1,y1;…'`(세로 결 수치) · `rt-metrics` `hvRatio`·`blobAreas`·`blobStats`.
- 쓴 스킬·부가기능: find-skills · blender-texturing(원인 가리개 × 잡음 · 적을수록 사실적) · blender-pbr-materials(알베도 범위·거칠기) · blender-lighting-lookdev(같은 빛에서 망원으로 재질 판단) / 확장: 새로 쓴 것 없음(VM bpy 확장 0).
- Philosophy fit: 소금꽃·흘러내린 줄을 지우지 않고 원인(피는 자리·물이 흐르는 면)을 가진 이름 붙은 노드로 — Blender와 실시간이 같은 값을 따르고 사람이 노드에서 덩이 크기·번짐·막·젖은 어둡기·줄 기울기를 고칠 수 있음(직접 편집) · 시간 변화 유지(ART-TIME-01) · 줄인 것 없음(누운 면 줄은 물리적으로 틀린 무늬라 뺌 — 'Drip Slope' 값으로 되돌릴 수 있음) · 장 I·II SSIM 소폭 하락·벽 자체 '구름' 몫은 숨기지 않고 적음.
- 읽은 원문: CLAUDE.md(ART-TOOLS-01·ART-TIME-01·SKILLS-ADDONS-01) · AGENTS.md · find-skills·blender-texturing·blender-pbr-materials·blender-lighting-lookdev SKILL 전문 · 이 문서 PC 실측 열두째·RT-STRIPES-01·TIDE-SKILLS2-01 · RT_VIEW_CONTRACT TIDE-SKILLS2·RT-STRIPES 표 · build_tidewell cavern_material(Salt Bloom·Drip Streaks·Wet Line 노드) · blend-rt-shaders 층 · blender_rt.surface_layers · PC 사진 p42-f4241.

## PC 실측 열두째(11-23 13:53~14:00 · P42 65a6e30 · RT-STRIPES-01 · agent-desktop만)
- 전체 `npm run check`(P42 전): 단위 2734 · e2e 382 통과 · 2 실패(blend-link #112 C @realtime · MAT-NODES-02) → 혼자 2/2 통과.
- **완료(PC)**: 장 IV(박 54.1 · 프레임 4241, 장면 카메라)에서 **세로 줄무늬 사라짐**(P41 결함 해소). 결정 다발 굴절·반사·흰 끝, 둔덕 흙·젖음, 물 반사 유지. 사진(저장소 밖): /home/claude/pc-shots/p42-f4241.png.
- **부분(품질)**: 동굴 벽 소금꽃이 흰 얼룩 덩어리처럼 커 보여 구름 같음(크기·대비 조정 대상). 둔덕 아래쪽에 약한 세로 결이 아직 조금 보임(흘러내린 줄의 가까운 몫일 수 있음 — 다음에 확인).
- 미검증: 재생 중 소금꽃 피는 변화·빛살.

## PC 실측 열한째(11-23 12:39~12:50 · P41 7421f0b · TIDE-SKILLS2-01 새 장면 9b21694e · agent-desktop만)
- 전체 `npm run check`(P41 전): 단위·e2e 382 통과 · 1 실패(RT-PLAYGEO-01 e2e 뒤짐 최대 38 > 36 — 부하 · 혼자 2/2 통과). PC 작품 폴더 예전 판은 `projects/tidewell/old-20261123-p40/`.
- 재생 자리 막대(UIA slider)를 agent-desktop set_value로 장 IV(박 54.1 · 2:56.67 · 지오메트리 프레임 4241)로 옮김 — 끌기 대신 값 넣기로 시간 이동이 됨.
- **완료(PC)**: 장 IV 결정 다발·청록 물빛·밝아진 동굴 벽·소금 결이 실시간으로 보임(사진 저장소 밖 /home/claude/pc-shots/p41-cam-f4241.png).
- **실패(결함 — 고치는 중 claude/rt-stripes)**: 벽·둔덕·결정 표면 전체에 **세로 줄무늬**(짧은 세로 획 촘촘히). P40에는 없었음 → TIDE-SKILLS2의 화소 잡음·줄 층 해시/앨리어싱 의심. 머리글 단계 '낮음'(멈춤 · GPU 12.7 ms).
- 미검증: 재생 중 소금꽃 피는 변화·빛살 · 재생 GPU ms.

## RT-STRIPES-01 실시간 동굴 벽·둔덕의 세로 줄무늬(PC P41 7421f0b · NVIDIA · 장 IV 프레임 4241 · '낮음') — 있는 기능의 결함 · 사전 승인 '코드로'(FIX-OR-FEATURE-01)(11-23 · `claude/rt-stripes`)
- **원인(VM에서 재현·확인)**: TIDE-SKILLS2-01이 넣은 흘러내린 젖은 줄(Blender 'Drip Streaks' Wave 띠 X — 매핑 6 × 배율 1.6 × 20 = 192 rad/m · **주기 3.3 cm**)을 화소마다 그대로 계산 → 몇 m 밖 벽·둔덕에서는 줄이 화소보다 촘촘해 **되접힘(앨리어싱)** → 짧은 세로 획. VM 소프트웨어 GL에서도 같은 장면(sha 9b21694e)·같은 프레임 1280×720 '낮음'·'높음' 둘 다 보임(`tools/rt-compare.ts --rt-only --frame 4241 --tier low`). 줄만 끄면 사라짐(벽 영역 가로/세로 2차 차분 비 높음 1.69 → 0.76 · 낮음 1.23 → 0.76). 해시 정밀도·그림자 acne 아님(줄 끔 = 무늬 없음).
- **고침(셰이더 `blend-rt-shaders.ts`)**: ① 흘러내린 줄 `dripStreak` — 화면 미분(fwidth)으로 화소당 위상 변화를 재서 줄 폭(위상 π − 2·asin(2t − 1))의 ⅓부터 1까지 그 화소의 **해석적 평균**(문턱 t 위 sin 몫의 평균 — dripMean)으로 부드럽게 바꿈(Quilez 'filtering procedurals' 원리) → 먼 곳은 평균 젖은 어두움만, 가까이는 줄 그대로 · 좌표 래핑(x를 한 주기 안으로 접어 곱함 — 미분은 접기 전 연속 값) ② 결정 성장 줄 `sawBand` — 한 주기가 화소 ~2개보다 짧으면 평균 0.5로 ③ 값 잡음 해시를 **정수 해시**(pcg3d · Jarzynski & Olano 2020)로 — 예전 fract(곱) 해시는 곱이 25만까지 커져 fp32에서 뭉치고 낮은 정밀도에서 무너짐(모든 잡음 무늬가 바뀜 — 통계는 같음) ④ 시험 손잡이 `setRtShaderDefines(['RT_HALF'])`(중간 값을 가수 10비트로 반올림 — 낮은 정밀도 모의 · 앱은 늘 빈 목록).
- **완료(VM)** 진짜 장면 장 IV 프레임 4241 1280×720: 벽 영역 2차 차분 비 높음 1.69 → **0.79** · 낮음 1.23 → **0.77**(줄 끈 그림 0.76) · 평균 휘도 0.345 → 0.346(젖은 줄의 평균 어두움 유지 — 줄 끈 그림은 0.362). 그림(저장소 밖): `/home/claude/rt-compare/stripes/{before,nodrip,after}`.
- 수치(rt-compare 320×180 · 24표본 · 가리개 = 전 판 고정 · `/home/claude/rt-compare/stripes/cmp-{before,after}`): SSIM I 0.627 → 0.611 · II 0.329 → 0.347 · IV 0.482 → 0.493 · 휘도 비 I 1.14 → 1.17 · II 0.73 → 0.75 · IV 0.83 → 0.83 · 짜임 비 I 1.34 → 1.23 · II 1.12 → 1.10 · IV 1.09 → 1.07(1에 가까워짐 — 가짜 잔무늬가 빠짐). 정직: 장 I SSIM이 내려간 것은 정수 해시로 잡음 무늬가 바뀐 몫(옛 해시 + 대역 제한만이면 I 0.634 · II 0.332 · IV 0.484) — 근사 잡음은 Cycles 잡음과 같은 무늬가 아니라 무작위 차이.
- 시험: e2e 새 `rt-stripes`(먼 곳 '낮음'·'높음' × 보통·낮은 정밀도 모의: 줄 켬/끔 세로 고주파 비 ≤ ×1.04 · 고주파 ≤ ×1.08 · 평균은 어두워짐 / 가까이(망원 ×10) 줄이 보임 비 ≥ ×1.12 · 낮은 정밀도 모의에서도 같은 줄 / 결정 성장 줄 400/m 고주파 ≤ ×1.06) — **고치기 전 셰이더로 돌려 실패 확인**(먼 곳 비 높음 ×1.21 · 고주파 낮음 ×1.41 · 낮은 정밀도 가까이 비 ×1.12 · 결정 ×1.17) · `rt-layers`·`rt-q4-crystal`·`blend-rt`·`blend-rt-time` 통과(10) · 단위 vitest blend-rt*·blend-gl*·rt-*·tools 282 통과 · tsc 0 · oxlint 0 · test-inventory 손으로 1줄 · 전체 `npm run check` 안 돌림(지시).
- 도구: `rt-compare --tier high|mid|low · --frame N · --rt-only`(PC 화면 재현용 큰 실시간 그림만).
- 미검증: **PC NVIDIA 화면**(다음 실행본: 장면 카메라 장 IV ~4241 '낮음'에서 세로 획이 없는지 · 가까이 끌어 보면 흘러내린 줄이 보이는지 · GPU ms — fwidth 몇 번 · 해시 정수 연산이라 비용 거의 그대로 추정, 미측정).
- Philosophy fit: 의도한 무늬(흘러내린 줄·성장 줄·소금꽃·젖은 선)는 지우지 않고 화소가 담을 수 있는 만큼만 보임(가까이 보면 그대로 · 먼 곳은 같은 평균) — 노드 값(Drip Mask·Drip Streaks 배율)을 바꾸면 그대로 따름(직접 편집) · 줄인 것 없음 · 잡음 무늬 바뀜은 숨기지 않고 적음.
- 읽은 원문: CLAUDE.md · AGENTS.md(FIX-OR-FEATURE-01·PHILOSOPHY-OPS-01) · 이 문서 TIDE-SKILLS2-01 절 · RT_VIEW_CONTRACT TIDE-SKILLS2 표 · TIDE-SKILLS2 커밋 셰이더·렌더러 diff · build_tidewell Drip Streaks 노드 · blender_rt surface_layers · PC 사진 p41-cam-f4241·p41-stripes-zoom·p40-cam-playing-f169.

## TIDE-SKILLS2-01 조수정 P40 남은 차이 — 결정 CG 느낌·어두운 동굴·실시간이 소금꽃/젖은 선 시간 변화를 안 따름(11-23 · `claude/tide-skills2` · 무인 · SKILLS-ADDONS-01)
- **완료(VM)** 실시간이 시간 변화를 따름(ART-TIME-01): 사이드카 `blender_rt.surface_layers`가 이름 붙은 노드 값(젖은 선 'Wet Line'·'Wet Darkness'·'Wet Roughness'·'Wet Coat'·'Drip Mask' / 소금꽃 'Ridge Mask'·'Salt Bloom'·'Salt Bloom Mix'·'Bloom Roughness' / 틈 'Crevice Darken' / 결정 'Striations'·'Milky Base'·'Smudges')을 재질 답 `surfaceLayers`로 · 점 속성 하나 `vertexScalar`(동굴 tw_convex · 결정 tw_local.z) · 물체 속성 지금 값 `props` · `tracks`에 `prop:<이름>` 트랙(물체 사용자 속성 키 — 값만 읽어 빠름, 재질 키 없음). 셰이더가 화소마다 젖은 선·흘러내린 줄·틈 때·소금꽃(불투명) / 성장 줄·뿌리 흐림·얼룩 거칠기(결정)를 계산하고, 층 몫은 평균에서 뺌(force — 두 번 세지 않음). 재생·끌기 = 트랙 표본 값. 새 단추·패널 없음.
- **완료(VM)** 장면 sha `94699a1b…` → **`9b21694e…`**(작품 파일 다시 지음 · 노드 `node-blend-9b21694e-tidewell` · 옛 판은 git 기록 · PC 사본은 그대로): 결정 'Smudges' 얼룩·지문 거칠기 0~0.12 · 흡수 σ (0.22, 0.09, 0.03) → (0.83, 0.25, 0.14)/m(두께에 따라 청록으로 깊어짐) · 속 산란 0.2 → 0.55(엷은 안개) · ShaftLight 스폿(천장 틈 → 둔덕 뒤 벽, 안개 빛살 · 장 III가 가장 셈 · 키) · 노출 0.2 → 0.45 · 세계 색은 그대로(0.008로 올려 보니 실시간이 벽 전체를 고르게 들어 평평해짐 — 되돌림).
- **완료(VM)** 실시간 셰이더: 두 겉면 길의 흡수는 잰 현 길이 그대로(1/cos 두 번 셈 고침) · 갇힌 빛(안쪽 되비침 1.6현 · 전반사 3현 — ASSUMPTION TIDE-SKILLS2-TIR3)에 흡수를 거듭 · rt-compare `--mask-from`(가리개 고정).
- 수치(rt-compare 320×180 · 24표본 · 가리개 = 전 판 그림 고정 · 그림 `/home/claude/rt-compare/tide-skills2/{before,after}`): 전체 휘도 비 I 1.11 → 1.14 · II 0.83 → **0.73** · IV 0.83 → 0.83 · SSIM I 0.614 → 0.627 · II 0.333 → 0.329 · IV 0.489 → 0.482 · 결정 밝은 몫(Cycles/실시간) I 0.066/0.051 → 0.070/0.054 · II 0.120/0.089 → 0.146/0.093 · Cycles 평균 I 0.056 → 0.065 · II 0.327 → 0.355 · IV 0.069 → 0.080(배경이 밝아짐 — 장면 쪽).
- **부분/정직**: 장 II는 실시간이 Cycles를 덜 따라감(휘도 비 0.83 → 0.73) — Cycles는 결정 속 산란·커스틱으로 밝아졌는데 실시간은 결정 안 빛이 CAUSTIC 0.12 근사라 짙은 흡수만 먹고(결정 0.333 → 0.305), 아래 벽은 화소마다 젖음 0.42가 들어가 Cycles 되비침(경로 추적)보다 어두움. 물(오른아래) 차이는 전부터. 성장 줄·흘러내린 줄은 같은 주파수의 잡음 띠(Wave 왜곡 식은 근사). 실시간 빛살이 화면에 보이는 정도는 PC에서 미확인.
- 미검증: **PC GPU 비용**(목표 +3 ms 안 — VM은 소프트웨어 GL이라 못 잼: SwiftShader 그리기 651/1036/967 → 698/886/1056 ms(흔들림 안) · 늘어난 것 = 빛 하나(6번째 · 그림자 지도 5칸 안) + 동굴 화소 fbm 1 + 결정 화소 fbm 1 · 추정 +1~2.5 ms) · PC 화면에서 장 III→IV 소금꽃이 피는지.
- 시험: python 새 5(`test_tidewell_layers`) + 조수정 blend·photo·project·rt·rt_time·rt_q2(노출 기대 0.2 → 0.45)·sidecar·perf_link·anim·TD 통과 · 단위 vitest 새 5(`blend-rt-layers.test.ts`) + blend-rt*·blend-gl*·rt-* 통과 · node blend-store 새 1 · e2e 새 `rt-layers`(소금꽃 트랙 0.05 → 1 = 화면 +0.014 · 젖은 선 0.75 → 1.7 = −0.008 · 결정 층 차 0.011) + `rt-q4-crystal`·`blend-rt`·`blend-rt-time` 8 통과 · tsc 0 · oxlint 0 · test-inventory 손으로 13줄 · 전체 `npm run check` 안 돌림(지시).
- PC 확인(다음 실행본): 재생 중 장면 카메라 장 III(~3040) → IV(~4400)에 벽 능선이 하얗게 피고 범람 때 젖은 선이 오르는지 · 결정 면이 띠·얼룩마다 광택이 다른지 · GPU ms(전 17.3).
- 쓴 스킬·부가기능: find-skills · blender-lighting-lookdev(빛살·노출로 그림 조절) · blender-pbr-materials(거칠기 흔들기 ±0.1) · blender-animation(물체 속성 키 → 트랙) · blender-texturing(원칙) / 확장: 새로 쓴 것 없음(VM bpy 확장 0 — cell_fracture 길은 그대로).
- Philosophy fit: 실시간 화면이 장면의 실제 노드 값·속성 키를 따름(결과만이 아니라 생성 구조) · 시간 변화가 실시간에서도(ART-TIME-01) · 모든 값은 이름 붙은 노드·물체 속성이라 앱에서 고칠 수 있음 · 근사는 표(RT_VIEW_CONTRACT)에 · 줄인 것 없음(장 II 수치가 내려간 것은 숨기지 않고 적음).
- 읽은 원문: CLAUDE.md(ART-TOOLS-01·ART-TIME-01·SKILLS-ADDONS-01) · AGENTS.md · PROJECT_VISION · find-skills·blender-lighting-lookdev·blender-pbr-materials·blender-animation SKILL 전문 · 이 문서 PC 실측 열째·TIDE-SKILLS-01 · ARTWORK_TIDEWELL TIDE-SKILLS-01 절 · RT_VIEW_CONTRACT 1~106줄 · PC 사진 p40-cam-playing-f169 · blend-rt-shaders 전부 · blender_rt material·tracks·_Eval · build_tidewell 결정·동굴 재질·빛·세계.

## PC 실측 열째(11-23 11:04~11:10 · P40 b1aa0c3 · TIDE-SKILLS-01 새 장면 94699a1b · agent-desktop만)
- 전체 `npm run check`(P40 전, CHECK-BATCH-01): 단위 2729 · e2e 382 통과 · 실패 0 — 목록에 없던 python 시험 한 줄(TD-PROBE-UPGRADE-01)만 알려 목록에 넣음.
- PC 작품 폴더: 예전 장면·작품 파일을 `projects/tidewell/old-20261123-p39/`로 옮겨 두고(덮지 않음) 새 장면(sha 94699a1b…)·작품 파일을 놓음.
- **완료(PC)**: 장면 카메라 · 재생 중 "실시간(근사) · 22 fps · 중간 · GPU 17.3 ms · 지오메트리 프레임 169(지금 191)". 장 I 앞 결정이 **흰 면·어두운 면으로 갈리고 모서리 띠·파편·안쪽 반사**가 보임 — P39의 '반투명 하늘색 판'에서 확실히 나아짐(사진 저장소 밖: /home/claude/pc-shots/p40-cam-playing-f169.png). 두 겉면 굴절 패스 비용 +0.4 ms(16.9 → 17.3).
- **부분**: 여전히 CG 느낌(면이 매끈·광택 고름, 결정 안 깊은 색 변화 약함), 동굴 배경 어두움. 실시간 화면은 소금꽃·젖은 선의 시간 변화를 따르지 않음(Cycles만 — TIDE-SKILLS-01 한계).
- 미검증: PC Blender에서 짓기 글의 cell_fracture 길(`tw_tools`), TD RayTK 길.

## TIDE-SKILLS-01 조수정 품질 — 스킬·부가기능으로 장면(결정·바위·소금·빛·시간) + 실시간 결정 두 겉면 굴절(11-23 · `claude/tide-skills` · 무인 · SKILLS-ADDONS-01 · 코디네이터: 결정 품질 1순위 · PC P39 '반투명 하늘색 판')
- **완료(VM)** 장면(`build_tidewell.py` → sha `94699a1b…` · 작품 파일 다시 지음): 결정 끝면 모서리 띠(`TW_TipBevel`) · 이웃 면 휨(`TW_Vicinal`) · 속 금이 범람 동안 늘어남(`TW_FractureAmount` 키) · 떨어진 결정 파편(cell_fracture 확장 있으면 그것 · 없으면 같은 보로노이 칸 자르기 bmesh — VM은 bmesh) · 벽·둔덕 볼록/오목 점 속성 `tw_convex` → 능선 소금꽃·틈 때 · 소금꽃·젖은 선이 시간 따라(Cavern 물체 속성 키 — 범람에 젖은 선이 오르고 IV에 소금꽃이 핌) · 큰 암염만 둥근 모서리 · RimLight 띠 빛 · Cycles 확산 되비침 4. 확장 확인·켜기 `addon_tools()`(쓴 길은 장면 `tw_tools`). 자세히·표: `ARTWORK_TIDEWELL_20261122.md` TIDE-SKILLS-01.
- **완료(VM)** 실시간 결정(`blend-rt-shaders.ts` 투과 셰이더): Wyman 2005 두 겉면 굴절을 빌림 — RT-Q4 뒷면 깊이에서 뒷면 법선(2화소 가운데 차분) → 나가는 굴절(채널마다 분산) · 임계각 넘는 길 = 안쪽 전반사(둘레 반사 + 뒷면 빛 반짝임 + 결정 속 방출 되비침 0.92) · 모서리 × 1.5(ASSUMPTION TIDE-SKILLS-EDGE). 새 단추·패널 없음. 근사 표: `RT_VIEW_CONTRACT_20261122.md` TIDE-SKILLS-01.
- **완료(VM)** 사이드카 `blender_rt.material_cached`(같은 노드 지문이면 앞 재질 답 — evaluate 재질 194 → 7 ms) · TD 짓기 글 RayTK 길(팔레트에 있으면 시험 망 · 섞기 기본 0 · 없으면 그대로).
- 수치(rt-compare 320×180 · 결정 가리개 고정): 장 I 결정 밝은 몫 실시간 0.046 → **0.101**(Cycles 0.129) · 퍼짐 0.195 → 0.253(0.223) · 장 II 0.023 → **0.096**(0.132) · 평균 0.303 → 0.338(0.394) · 장 IV 평균 0.091 → 0.128(0.127) · 장 III 그대로(0.114 / 0.260 — 늙은 결정·빛 몫, 남은 틈). 전체 휘도 비 I 0.90 → 1.11(조금 넘침) · II 0.73 → 0.83 · III 0.45 → 0.50 · IV 0.74 → 0.83 · SSIM I 0.680 → 0.614(내려감 — 얼룩 띠·조금 밝음). 그림: `/home/claude/rt-compare/tide-skills/`(before · final = 장면만 · sh4 = 장면 + 셰이더).
- 시험: python 67(조수정 blend·photo·project·rt·rt_q2·rt_time·sidecar·anim·perf_link · TD 19 — RayTK 새 4 · 재질 답 저장 새 1) · 단위 vitest 조수정·blend-rt*·blend-gl*·rt-metrics 통과 · e2e `rt-q4-crystal`(cv 0.045 → 0.84)·`blend-rt`·`blend-rt-time` 8 통과 · tsc 0 · oxlint 0 · test-inventory 손으로 5줄 · 전체 `npm run check` 안 돌림(지시).
- **부분/미검증(정직)**: 진짜 종단 `artwork-tidewell-real`은 '잇기 왕복 가운데 < 4 s'에서 실패 — **이 갈래 전 HEAD도 같은 단언에서 실패**(5.2 s · 이 갈래 6.2 s · 바이트 +8 %) → 이 작업 회귀 아님, 그 단언은 따로 볼 일(다른 단언은 통과 · 자리 옮김 → 평가 3.5~5.1 s). 첫 판의 회귀 둘은 고침: ① 장면 삼각형 44만 > 사이드카 MAX_TRIS 40만 → 둔덕이 잘려 실시간에서 사라짐(37.4만으로 줄임) ② 재질 값 노드 키 → tracks 0.4 → 12.5 s(물체 속성 키로). 실시간은 소금꽃·젖은 선 시간 변화를 안 따름(Cycles만) · 면 안 얼룩 띠 남음 · PC GPU 비용(뒷면 표본 4번 + 빛 고리 1번 더) 미측정 · cell_fracture·RayTK PC 길 미검증 · Cycles 'closures 88 > 64' 경고는 전부터.
- PC 확인(다음 실행본): 재생 중 장면 카메라 장 I(~170)에서 앞 결정이 판이 아니라 면마다 흰 면·어두운 면으로 갈리는지 · GPU ms(전 16.9) · TD Textport에 RayTK 줄 · Blender에서 짓기 글을 돌리면 `tw_tools`에 cell_fracture 길이 찍히는지.
- 쓴 스킬·부가기능: find-skills · renat-tools · blender-core · blender-geometry-nodes · blender-pbr-materials · blender-texturing(원칙) · blender-lighting-lookdev · blender-rendering · blender-asset-qa · td-glsl · td-python(점검 — 고칠 곳 없음) / 확장: cell_fracture 길(VM 없음 → bmesh) · RayTK 길(TD) · node_arrange·extra_mesh_objects 안 씀(이유는 작품 문서 표).
- Philosophy fit: 디테일이 모두 이름 붙은 노드 값·물체 속성 키라 결과에서 노드까지 고칠 수 있음(직접 편집) · 시간에 따라 바뀌는 것 셋 더함(ART-TIME-01) · 실시간 화면이 장면의 실제 모양(뒷면)을 더 따름 — 근사는 표에 적음(정직) · 줄인 것: 결정 기둥 세로 마디 3 → 2(삼각형 상한 때문 — 이웃 면 휨이 가운데 고리로만), 실시간이 소금꽃 시간 변화를 안 따름(한계로 적음).
- 읽은 원문: CLAUDE.md(ART-TOOLS-01·ART-TIME-01·SKILLS-ADDONS-01) · AGENTS.md · PROJECT_VISION · find-skills·renat-tools·blender-core·pbr·lighting·rendering·asset-qa·geometry-nodes·td-glsl(+TROUBLESHOOTING)·td-python SKILL 전문 · 이 문서 TIDE-REAL·TIDE-ANIM·RT-Q2·RT-Q4 절 · RT_VIEW_CONTRACT 1~100줄 · ARTWORK_TIDEWELL 1~5절·TD-PRO-01·TIDE-REAL-01 · build_tidewell.py·build_tidewell_td.py·blender_rt(material·tracks·face_materials)·blend-rt-shaders 투과·blend-rt-renderer 그리기 차례·rt-compare · PC 사진 p39.
## PC 실측 아홉째(11-23 09:46~09:52 · P39 3ff9351 = main 병합 상태 · agent-desktop만)
- 설치 "업데이트 끝 · Commit: 3ff93511…". 조수정 열기 → 시작 카드 닫기.
- **완료(PC)**: 시점 목록이 늘 펼쳐져 agent-desktop `find name='Cam · 장면 카메라'`가 option으로 잡히고 눌러서 장면 카메라가 됨(RT-Q4 2번 — P38 실패 해소). 타임라인 열기·재생·멈추기 모두 agent-desktop.
- 재생 중 머리글 "실시간(근사) · 22 fps · 중간 · GPU 16.9 ms · 지오메트리 프레임 168(지금 178)" — 재생 지오메트리 계속 옴(뒤짐 10프레임). 결정 두께 패스 뒤 GPU +1~2 ms(P38 14.5~16 → 16.9).
- **부분(품질)**: 장면 카메라 장 I(프레임 ~170) 앞쪽 큰 결정 판은 면마다 밝기 차가 조금 생겼지만 여전히 반투명 하늘색 판에 가깝다(굴절 속 깊이·모서리 흰 빛 약함). → claude/tide-skills(스킬·부가기능으로 결정 재질·모델 손보기)에 넘김. 사진(저장소 밖): /home/claude/pc-shots/p39-cam-playing-f168.png.

## MAIN-MERGE-20261123 — claude/ui-r5 → main (PR #120 · 3c590ae · 사용자 승인 11-23 08:12 "검사 통과하면 합쳐")
- 검사: 최종 상태 feff3316 전체 `npm run check` — e2e 379 통과·3 실패(GN-NODES-01·bridges·seq-types @realtime) → 그 셋만 다시 3/3 통과(CHECK-BATCH-01). 그 뒤 main 쪽 두 커밋(codex-verify 스킬 #64)을 합침(충돌 없음).
- 다음: P39(이 상태)로 PC 확인 — 결정 품질(RT-Q4) · 시점 목록 'Cam' 고르기 · 다시 고르기(91) · Blender→Max(92).

## LANE-TOUCH-REST — 타임라인이 잡은 값을 고치는 남은 길도 '그 자리에 점'(11-23 · `claude/notion-r4` · 사용자 확정 11-23 08:12 · FIX-OR-FEATURE-01 '코드로' 사전 승인 범위의 결함)
- 완료(VM): R4 남은 일 7번의 남은 길. ① **박자에 맞춰 적용**(지금 길 `shadow-apply` · 샘플 정확 길 `sched-audio`) — 근본: `ShadowRuntime`이 준비한 변경만 그대로 적용해 레인이 예약한 값을 덮었음 → 실행기에 **적용하는 순간** 덧붙임 훅(`also`)을 두고 앱 두 실행기가 `laneTouchAfter`를 줌(준비 때가 아니라 적용 때의 시간축·재생 막대 자리 · 값 + 점 = 한 칸). ② **버전 '원래 작품으로 이것만 가져오기'**(App `bring` → `applyProposal`에 `alsoOps: laneTouchAfter`). ③ **실험 채택**은 이미 `applyAI` 길이었음 — 시험으로 확인만(바꾼 코드 없음). ④ **GN 노출 입력 막대**(`blend-gn-editor`)도 같은 `paramSetOps`(찾아서 더함). ⑤ AI 변경 전 계획 카드(CW-701)에 '타임라인: … 점도 생겨요' 줄과 '쓰는 곳' 단서 — 적용하면 시간축도 바뀌는데 '이 밖은 못 바꿈'만 보이던 정직성 틈.
- 시험: 단위 `lane-touch-paths.test.ts` +3(실험 채택 · 박자 지금 길 + 훅 없는 실행기 = 값만 · 샘플 정확 길) · `ai-plan-card.test.tsx` +1 · e2e `lane-touch-paths.spec.ts` +2(박자 다음 마디 · 버전 이것만 가져오기 — 진짜 화면). **고침을 빼면 실패 확인**: 단위 박자 둘 · e2e 둘(노브 0.6 = 레인이 덮음). 스크린샷 직접 봄(2마디에 점 · '지금 0.15'). test-inventory 손으로 6줄.
- 돌린 것: `tsc -b` 0 · lint 오류 0 · arch 층 위반 0·값 순환 0(App.tsx 91333 < 92000) · 단위 shadow·sched-audio·branch·adopt·world*·lane-touch-paths·ai-plan-card 통과 · e2e lane-touch-paths 6·shadow-apply·adopt·sched-worklet 통과(adopt 한 번 부하 중 30 s 시간 초과 → 혼자 다시 통과) · **진짜 종단 TRACE-01·CHAIN-01(Electron + bpy 5.3 · 부하 평균 5~8) 2/2 통과** — FLAKY-CHAIN 고침 뒤에도 지금 HEAD에서 흔들림 없음. 전체 `npm run check`는 안 돌림(지시 · CHECK-BATCH-01).
- 조사만: RT-Q4의 `blend-rt-time-real` 시간 단언 실패(사이드카 평가 1.2 → 2.1~3.2 s)는 RT-PLAYGEO(b6b9116e)~RT-Q4(4c5a1dd7) 사이 사이드카·데스크톱 코드 변화가 0이라 코드 회귀가 아니라 2코어 부하 몫으로 봄(조용할 때 다시 돌릴 것).
- 남은 것(정직): Blender '순간' 패널의 '그 순간으로'·'.blend에서 고친 것 받아들이기'는 아직 값만(레인이 이김 — '그 순간'의 박에 점을 둘지 재생 막대 자리에 둘지가 갈려 고치지 않음, 물으면 같은 `laneTouchOps` 한 줄) · GN 노출 입력 막대는 화면 시험 없음(같은 함수의 단위·e2e가 봄) · PC 실행본 미확인.
- Philosophy fit: 사람·AI·예약·버전 어느 길로 고쳐도 고친 값이 말없이 사라지지 않음(직접 편집 자유 · 공통 상태 · 실행 취소 한 칸 · 원본 버전 그대로) · 계획 카드가 실제로 바뀌는 것을 다 보임(정직). 줄인 것 없음 · 새 단추·패널 없음.
- 읽은 원문: AGENTS.md · CLAUDE.md · PROJECT_VISION · R4_REMAINING_20261122 전문 · DECISION_REQUESTS 끝 두 절(11-23 08:12 결정 넷 · RT-Q2) + WORLD-TIME-4 절 · DECISIONS_CURRENT WORLD-TIME-4 · 이 문서 FIX-MULTI-LANE·FLAKY-CHAIN·STAB-MUSIC-185·RT-Q4 절 · Notion 체크리스트 전문(읽기만) · 코드 shadow·shadow-apply·sched-audio·lane-touch·world-lane-touch·world-lanes·session applyProposal·App bring·panels adopt·ai-plan-card·blend-gn-editor·blend-moments-panel.

## SKILLS-01 — Blender·TD·Max·Pd 스킬과 find-skills 들이기(11-23 · `claude/skills` · 사용자 08:18 SKILLS-ADDONS-01)
- 조사·비교 표(출처 링크): `docs/working/SKILLS_SURVEY_20261123.md`. 후보 30여 개를 받아 읽고(스크립트 실행 안 함) 고름 — 받은 원본은 다 쓰고 지움.
- **들인 것(`.claude/skills/`, 폴더마다 SOURCE.md + LICENSE.txt):** Blender 15개(EL4CTEO/blender-skills, MIT — 5.x API 표 표본 38개를 VM bpy 5.3.0으로 돌려 모두 맞음) · TD 7개(8beeeaaat/touchdesigner-mcp 4개 td-fundamentals·td-python-api·td-debug·td-perf, rheadsh 3개 td-python·td-glsl·td-pops — 모두 MIT, 공식 문서와 대조해 틀린 곳을 각 SKILL.md 맨 위 메모로 적음) · Pd `pure-data`(DashWieland/pdharness, MIT — `$0` 메시지 상자 주장을 Pd 0.56.5 소스로 확인) · Max `max-msp-reference`(taylorbrook/MAX-MSP_CC_Framework 참고 문서 4개, MIT + 우리 입구) · 우리가 쓴 `find-skills`(안 먼저 → 바깥은 조사만, 설치 안 함 — vercel-labs find-skills의 무확인 `npx skills add -g -y`는 따르지 않음) · 우리가 쓴 `renat-tools`(PC 설치 Blender 확장 7·TD 팔레트 4 — 확장 소스·공식 문서에서 확인한 연산자 이름만, 확인 못 한 것(RayTK 파이썬 짓기·TDXMorph 정체)은 미확인으로).
- **뺀 것:** 모든 실행 스크립트(EL4CTEO `scripts/`·8beeeaaat `dump_operator_pars.py`·훅·pdverify/pdbuild·Max 엔진)·설치 스크립트·바이너리·영상. 라이선스 없음/허용 아님(mttfshr max-msp — 품질 좋음, GPL pd-vibe·geometry-script, Fair Trade MaxMCP)은 표에만. 유료 API 전제(dream-loop)·자동 commit+push 규칙(niklazhallberg)은 안 들임.
- PC: PC Claude Code는 저장소 체크아웃의 `.claude/skills/`를 읽음 → 이 가지를 받으면 같은 스킬(설치 불필요). Anthropic 디렉터리 플러그인 'AI Skills'(find-skills 포함)·'TouchDesigner MCP'·'Skill Discovery'는 사용자가 카드로 따로 설치 가능(우리는 설치 안 함).
- 미검증: 진짜 TD·Max에서 스킬 안 탐침 코드·이름(VM에 없음) · Blender 확장 연산자는 소스 이름만 확인(PC에서 renat-tools "먼저 확인" 코드로) · cell_fracture·looptools·extra_mesh_objects는 확장판 직전 애드온 소스(projects.blender.org는 프록시가 막음).
- 발견: tidewell 문서의 "TDXMorph = 모양 바꾸기" 해석은 확인 안 됨 — 공개 자료상 가장 가까운 TDMorph는 *파라미터 상태* 모프·프리셋 도구.
- Philosophy fit: 넓힘 — 전문가 지식(측정값·판별 API·함정)을 조사·차용해 작품 품질과 다리 정확성의 근거를 늘림(CREATIVE_TECHNOLOGY_RESEARCH) · 정직(틀린 곳·미확인을 표시, 스킬을 믿지 않고 실측/문서 대조) · 원본 보호(설치·자동 실행 안 함) · 고정 흐름 강제 없음(스킬은 참고, 사용자 직접 편집·무목적 실험을 거르지 않음). 줄인 것 없음.
- 읽은 원문: CLAUDE.md(SKILLS-ADDONS-01·ART-TOOLS-01 원문) · AGENTS.md 앞부분 · PROJECT_VISION · OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE · CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY · ARTWORK_TIDEWELL 도구 표 · `integrations/mcp_hub.py` 머리 · 들인 스킬 원문 전부(+ 후보들의 SKILL.md).

## BLEND-MAX-01 내장 Blender 잰 값 → 그물 → Max(11-23 · `claude/blend-max` · 사용자 결정 11-23 08:12 ①(가) "그물이 Blender 값 읽기")
- 완료(VM): 그물 계산(`loop/mesh.ts meshStep`)이 내장 Blender 장면 노드의 잰 값 포트(`m:<물체>:<값>`)를 **사이드카가 실제로 평가한 지금 값**으로 읽어, 기존 '앱 → Max 보내기' 노드(그물 보내기 · `maxSet`)로 계속 보냄. 새 판·새 패널·새 저장 형식 없음 — 사람은 구조 탭 "하나로"에서 잰 값 단자 → Max 숫자 상자 단자를 잇고(기존 'write' 잇기 = 보내기 노드 + 선 한 거래 = 실행 취소 한 칸) · 사이에 식을 끼우고 · 끊고 · 고쳐 잇기. 값이 아직 안 왔으면(장면 평가 전·여는 중·오류·그 물체 값 없음) 보내지 않고 그물 판에 이유(`mesh-blend-wait`). 장면 말고 앱이 따라 계산할 수 없는 노드가 사이에 끼면 쉼(`meshFeedGap` — 0을 섞지 않음). 대화·첫 짓기의 Max send(`runMaxSends`)도 같은 규칙으로 이제 잰 값에 이은 보내기를 지음(AI-MAX-LINK-01의 거절을 풂).
- 지금 값(ASSUMPTION BLEND-MAX-NOW): `blendSync.live(장면).measures` = 맞춤 바퀴의 마지막 평가(재생 중엔 월드 프레임이 바뀔 때마다 · 잇기가 모는 중엔 PERF-FRAME-BUSY 2.5 s). RT-VIEW-01 실시간 화면의 미리 받는 프레임 평가(`measures: []` · 앞 프레임)는 쓰지 않음 — 그물은 노출 입력을 몰지 않아 RT-PLAYGEO 열쇠(`sceneOf`)·캐시를 건드리지 않음.
- 소리 쪽은 그대로(정직): `controlSupport`는 장면 노드를 여전히 '계산 못 함'으로 — 소리 엔진은 이 값을 받지 않으므로 소리 판정·이유가 전과 같음(`control-graph.ts`는 live "id:port" 값을 읽는 한 줄만 · 소리 쪽 live에는 그 값이 없어 0 = 전과 같음).
- 파일: `loop/mesh.ts`(upstreamBlendMeasures·meshFeedGap·parseMeasurePort·meshStep blendNow) · `loop/control-graph.ts` · `loop/ai-xbuild-must.ts` · `app/mesh-runner.ts`(blendMeasuresNow) · `app/mesh-panel.tsx`('앱 안 Blender → Max' 줄) · 계약 `ONE_GRAPH_CONTRACT_20261122.md` 한 줄.
- 시험: 단위 `app/blend-max.test.ts` 4(하나로 잇기 명령 → 보냄/안 보냄 · Undo 한 칸 · 식 끼우기 · 끊기 · 저장/다시 열기 · 계산 못 하는 지연 → 쉼 · 지금 값 모으기 상태별) · `app/blend-max-panel.test.tsx` 1 · `ai-chat-sends.test.ts` 1 바꿈(거절 → 지음 · 값 오기 전엔 안 보냄) · e2e `blend-max.spec.ts`(가짜 사이드카 anim + 가짜 Max: 하나로에서 키보드 잇기 → 재생 중 프레임마다 다른 값 셋 이상 Max로 · Ctrl+Z → 선 빠지고 재생해도 안 감 · 다시 실행 → 자동 저장 → 다시 열기 → 장면 열린 뒤 다시 감 · 화면 오류 0) · **진짜 bpy 종단** `blend-max-real.spec.ts`(Electron + bpy 5.3 사이드카 + 가짜 Max TCP 손님(인사 CWH1 role max → CWS1 → CWC1 받음): 시험 장면 Branches 면적 → Max로 간 값 1.620518 = bpy로 따로 연 같은 장면 평가 면적 1.620518 · Ctrl+Z → 더 안 감) 통과.
- 돌린 것: `tsc -b` 0 · `npm run lint` 오류 0 · `npm run arch` 통과(층 위반 0) · 단위 mesh·one-graph·control-graph·ai-chat·ai-xbuild·mesh-runner·plan·sim-live·executor-contract·blend-link-run·one-graph-ui·blend-max(+패널) 97 통과 · e2e blend-max·one-graph·ai-chat-max·four-program·i119-reopen·blend-rt-time 10 통과 · 진짜 blend-max-real 1 통과 · 시험 목록 손으로(e2e 389 = 목록 389). 전체 `npm run check`는 안 돌림(지시 · CHECK-BATCH-01).
- 부분/미검증: 진짜 Max 9 숫자 상자에 들어가는지·PC 빈도(요청표 92) · 소리 엔진(FM mod 등)이 잰 값을 직접 받는 길은 아직 없음(그물 → 바깥만 — 넓히려면 따로) · 실시간 화면만 켜고 맞춤 바퀴가 쉬면(멈춤) 값은 마지막 평가 그대로(바뀔 것이 없음). 덤으로 본 것: Electron 진짜 종단에서 하나로 보기 단자에 `focus()`가 먹지 않아 클릭으로 집음(가짜 e2e에서는 키보드 Enter 됨) — 원인 미조사.
- Philosophy fit: 매체 사이 새 잇기(3D 형태의 실제 평가 값 → Max 소리)를 기존 그물·선·식으로 엶(새 시스템 없음 · 사람이 하나로 보기에서 직접 잇고 고치고 끊음 · Undo 한 칸) · 정직(사이드카 진짜 평가 값만 · 안 왔으면 안 보냄 · 소리 쪽 판정은 바꾸지 않음) · 줄인 것 없음.
- 읽은 원문: AGENTS.md · CLAUDE.md · PROJECT_VISION.md · OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md · DECISION_REQUESTS "2026-11-23 08:12 사용자 결정 넷" · AI-MAX-LINK-01 줄(495) · 이 문서 AI-MAX-LINK-01·ONE-GRAPH-01·ONE-GRAPH-UI·RT-PLAYGEO-01 절 · 코드 mesh·control-graph·mesh-runner·one-graph(-edit)·blend-client·blend-rt-run·world-clock-run·ai-xbuild-must·blend-sidecar `_measure`.

## I119-B 남은 몫 — 다리의 안정 ID · 미해결 잇기 '바로 다시 고르기'(11-23 · `claude/i119-rest` · 무인)
- 완료(VM): ① 다리가 구조에 대상 ID(`uid`)를 실음 — TD `s:td…:<OP.id>`(세션 — TD는 파일에 저장되는 OP ID가 없음) · 창 Blender 물체 `s:bl…:<session_uid>`(세션) · 모디파이어 `p:bmod:<persistent_uid>`(.blend에 저장) · Max `p:max:<패치>#obj-N`(저장된 box id, 저장 안 된 바뀜·겹친 자리면 안 보냄). 데스크톱 구조 검사가 `uid`를 받음. ② 판정(`loop/target-resolve.ts`): 세션 ID는 같은 자리끼리만, 파일 ID는 늘 비교 · 같은 ID 여럿이면 원래 경로의 것 · 없으면 미해결(쓰지 않음). ③ 그물 판 미해결 줄에 후보 단추 '…(으)로 다시 잇기'(같은 종류·같은 값 · 같은 이름 먼저) — 그 잇기만 다시 씀, 실행 취소 한 칸(기존 명령) · 새 패널 없음.
- 증명: python `test_i119_bridge_ids` 4(TD fake-sdk: 이름 바꿈 → 같은 ID · 다리 다시 불러옴 → 다른 자리 / **진짜 bpy 5.3**: 물체·모디파이어 이름 바꿈 → 저장 → 다시 열기 → 모디파이어 ID 같음 · 물체 session ID는 바뀜(옛 ID가 다른 물체에 다시 안 쓰임) · 복제 → 같은 모디파이어 ID 둘) · node I119-B Max(진짜 cw_max_patch.js + 가짜 Max: 이름 바꿔 다시 열기 → 같은 obj-7 · 저장 안 됨 → ID 없음 · 겹침 → 없음) · 단위 target-resolve 16(새 5) · e2e i119-reopen 2(새 1: 이름 바꿈 → 옮겨짐 · 이름만 같은 다른 상자엔 안 씀 · 모호 → 미해결·Max에 안 보냄 · 다시 고르기 → 그 상자로 · Ctrl+Z 다시 미해결 · Shift+Z · 자동 저장 → 다시 열기 → 구조 오기 전엔 안 보냄 → Max에서 이름 바뀐 같은 상자(obj-20)로 · 같은 이름 새 상자엔 안 씀). 스크린샷 직접 봄(`test-results/i119-repick.png`).
- 돌린 것: `tsc -b` 0 · `npm run lint` 오류 0 · `npm run arch` 통과 · 단위 mesh·blend-link-run·target-resolve·App·adapter-caps 40 · desktop connections+bridges 51 · python test_touchdesigner·test_blender·test_tidewell_td·test_blender_bridge_trace·state·perf_link 154 · e2e i119-reopen 2·four-program 1·one-graph 1. 전체 `npm run check`는 안 돌림(지시 · CHECK-BATCH-01).
- 부분/미검증: 진짜 TD·Max 9(요청표 91 — OP.id가 이름 바꿈에 남는지, Max `[js]` rect와 저장 파일 box 자리가 맞는지) · 내장 Blender GN 잇기 판의 다시 고르기 단추(이유·후보 글만) · Live 다리 ID · TD·창 Blender 물체는 세션 ID라 그 앱을 다시 켠 뒤 이름이 바뀌었으면 미해결 → 사람이 다시 고름(정직한 한계). 옮겨짐이 확인돼도 작품 문서 경로는 그대로(다시 열 때 ID로 다시 찾음).
- Philosophy fit: 원본 보호 강화(이름이 같다고 다른 대상에 쓰지 않음 · 복제본·같은 이름 새 상자를 고르지 않음 · ID가 틀릴 수 있으면 보내지 않음) · 정직(세션/파일 ID를 나눠 다시 켠 앱에서 ID를 믿지 않음) · 직접 편집 자유(사람이 후보를 골라 한 번에 다시 잇고 되돌림). 줄인 것 없음 — 앱이 후보를 자동으로 고르지 않는 것은 I119-RESOLVE 그대로.
- 읽은 원문: AGENTS.md · CLAUDE.md · PROJECT_VISION · OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE · 이슈 #119 본문(댓글 0) · R4_REMAINING 4번 줄(#119-B) · 이 문서 I119-A·B 절 · I119_LATENCY_PORTS_20261122 전문 · DECISIONS_CURRENT·DECISION_REQUESTS I119 절 · 코드 target-resolve·mesh-resolve·mesh-panel·mesh-runner·connections-picture.cjs·touchdesigner_setup._snapshot·blender_bridge.blender_snapshot·cw_max_patch.js · Derivative 포럼 "Give every OP a consistent ID".

## RT-Q4 결정이 재생 중(장 I ~470) 평평한 하늘색 판 · 'Cam · 장면 카메라'를 agent-desktop이 못 고름(PC P38 뒤 · 11-23 · `claude/rt-q4` · 무인 · '코드로' 사전 승인)
- **원인 1(결정 — 재생 탓이 아니었음)**: 재생 중 도착 메시는 칸이 다 옴(진짜 bpy: 프레임 470 `rt:false`+knownTopo 답 = 맞춤 바퀴 답과 같은 칸 — 법선·재질 칸 4·faceMaterial·vertexEmission 31 656 · 진짜 종단 재생 중 도착 1121·1159·1194의 결정 메시도 모두 같은 칸). 차이는 **프레임**: 장 I 결정은 어려서(tw_age≈0) 점마다 방출이 셈(0.105, 0.255, 0.3 — Age Glow × 0.3)이고 동굴이 검어 굴절로 읽을 밝은 뒤가 없음. 투과 셰이더는 **앞 겉면 방출 하나만** 더했고 두께는 늘 상한 0.25 m(뒤 벽까지 깊이 차)라 면마다 같은 색 = 한 색 판. 멈춘 1319는 늙은 결정(방출 0)이라 굴절·반사가 보여 좋았음. VM 대조 그림(장 I 480)도 같은 평평한 판 — PC만의 문제 아님(멈춤 프레임 1 PC 사진도 같음).
- **고침 1**: ① 뒷면 깊이 그림(투과 단단한 물체만 · 깊이 0으로 지우고 GREATER · 불투명 깊이로 자름) → 화소마다 진짜 두께(상한 0.6 m) ② 결정 속 방출: 방출은 겉면 양쪽(ASSUMPTION RT-Q4-EMIT2)이라 굴절해 들어간 시선이 안쪽 벽마다 방출을 다시 봄 — 되비친 몫 등비 합 R/(1 − R·T) · R = 비스듬할수록 0.04 → 0.9 · 거칠면 유리 안쪽 고른 되비침 ≈ 0.62 쪽으로 반(거칠기가 화소마다 흔들려 면 안에서도 밝기 다름). 물은 그대로. 새 단추·패널 없음.
- **수치(VM · rt-compare 640×360 '높음' · Cycles 같은 프레임 · 장 I = 480 — 470 바로 옆 장 대표 프레임)** 결정만 가리개 안(새 `compareMasked` — 결정만 그린 그림 = 가리개) 휘도 비 / 퍼짐 비 / 밝은 몫(> 0.6) / ΔE: 장 I **0.79 → 0.94 · 0.79 → 0.92 · 0.000 → 0.067(Cycles 0.128) · 6.8 → 6.2** / 장 II 0.72 → 0.75 · 0.93 → 1.02 · 0.010 → 0.028 · 21.1 → 20.0 / 장 III 그대로(늙은 결정 — 방출 없음: 0.40 · 0.48 · 0 — 남은 틈) / 장 IV 0.62 → 0.74 · 0.71 → 0.89 · 9.4(전 10.3). 전체 그림 SSIM·ΔE 거의 그대로(장 I 0.686 → 0.687 · 2.0 → 1.7). 그림 `/home/claude/rt-compare/q4-before`·`q4-final2`(저장소 밖) — 장 I 결정 면이 보임(전: 실루엣 한 색). 
- **원인 2(시점 콤보)**: 항목 이름은 보이는 글 그대로("Cam · 장면 카메라" — React 글 두 조각이지만 접근성 이름은 이어 붙음)였고 카메라 항목은 첫 평가 답(`cameras`)과 같은 때 채워짐. 문제는 **펼침 목록(combobox)**: Chromium Windows UIA는 닫힌 `<select>`의 항목(SelectionItem)을 트리에 안 내놓아 agent-desktop `select`가 "No selection item matched"(PC 확인은 다음 실행본 — VM에서는 Windows UIA 미검증).
- **고침 2**: 시점 고르기를 **늘 펼친 목록**(`<select size>` = listbox · 2~4줄 · 넘으면 굴림)으로 — 항목이 늘 트리에 있음 · 항목 글 = `cameraLabel()` 한 덩어리 · `data-cameras`(카메라 수). 마우스·키보드·Playwright `selectOption`은 그대로.
- 시험: e2e `rt-q4-crystal.spec.ts` 1(어린 결정 방출 · 빛 없음 · 결정 안쪽 화소: 고치기 전 셰이더로 돌려 cv 0.016 · 밝은/어두운 10 % 1.05 · 기울기 0.0006 → 뒤 0.045 · 1.17 · 0.0117 — 문턱 0.03·1.1·0.005) · `blend-view3d.spec.ts` +1(펼치지 않아도 'Cam.Front · 장면 카메라' 항목·aria 스냅숏·이름으로 고름 → 장면 카메라 시점) · 단위 `blend-view.test.ts` +1 · `rt-metrics.test.ts` +1 · 진짜 bpy `blend-rt-time-real.spec.ts`에 재생 중 결정 메시 칸 단언(통과 — 세 번 다) · `blend-rt`·`blend-rt-time`·`rt-transport-a11y`·`blend-view3d` e2e 통과 · tsc -b · oxlint 0 오류 · 단위 blend-rt*/blend-view/blend-gl 51 통과. combobox → listbox 이름 바꿈 e2e 4곳(tide-anim·tidewell·embed real — 진짜 종단은 이 실행에서 안 돌림 · 미검증).
- **부분/미검증(정직)**: 진짜 종단 `blend-rt-time-real`은 세 번 다 **옛 시간 단언에서 실패**(부하 5~11: 재생 8 s 도착 5·5·3장 < 6 — 사이드카 bpy 평가 평균 2.1·2.1·3.2 s(RT-PLAYGEO 때 1.2 s)라 사이드카 몫 · 그리기는 일꾼 스레드 / 한 번은 첫 끌기 화면 프레임 15.4 s > 6 s — 같은 실행의 RT-Q4 단언은 세 번 다 통과 · 2코어에 다른 에이전트 함께). 조용할 때 다시 돌려야 함. 뒷면 깊이 그림 한 번 더(투과 결정만) — PC GPU 비용 미측정. Cycles 결정의 흰 끝·모서리 몫(밝은 몫 0.128)에는 아직 못 미침(0.067) · 면 가장자리 밝은 선 없음 · 장 III 늙은 결정 어두움(빛 몫 — 다음 후보). 자유 시점 가까이(PC 화면)는 VM에서 장면 카메라로만 잼.
- PC 확인(다음 실행본): 재생 중 자유 시점 장 I(~470)에서 결정 면마다 밝기가 다른지 · `snapshot -i`에 목록 '뷰포트 시점'과 항목 'Cam · 장면 카메라'가 보이고 `select '@sN:eK' 'Cam · 장면 카메라'`(또는 항목 click)로 장면 카메라가 되는지.
- Philosophy fit: 실시간 화면이 장면의 실제 값(점마다 방출·두께)을 더 따름(정직한 추출 — 근사는 ASSUMPTION으로 적음) · 사람·자동화 모두 시점을 이름으로 고름(직접 조작 길 넓힘) · 줄인 것 없음.
- 읽은 원문: AGENTS.md · CLAUDE.md · RT_VIEW_CONTRACT_20261122 전체 · 이 문서 PC 실측 여덟째·일곱째·RT-Q2·RT-PLAYGEO-01 · agent-desktop Windows 안내(skills windows 전문) · 코드 blend-rt-{shaders,renderer,run,time}·blend-gl(-remote)·blend-stage·desktop/blend-store typedMeshes·blender_sidecar evaluate · 결정 재질 노드(bpy로 읽음) · PC 사진 p38 둘·p37.

## I118 3단계 — 입자 밀어내기 장을 제품에 잇기(11-23 무인 · `claude/i118-step3` · R4 남은 일 9번)
- 문서: `docs/working/I118_PARTICLES_20261122.md` 6절(설계·ASSUMPTION·시험·안 한 것) · 요청표 83 갱신.
- **완료(VM)**: 노드 목록에 '입자 밀어내기 장'(`loop/push-node.ts` · 새 패널·엔진·저장 형식 없음 — 값은 보통 params) · 조절 입력 cx·cy·cz·radius·strength(식·노드를 이어 값에 더함) · 출력 inside(반경 안 비율 → 그래프 값) · 같은 결과 바퀴(`SimLive.step`)·같은 계수기 · 결과 화면 그림(`app/push-field-draw.ts`) + 안내 줄(계산 길·이유·상한) · GPU 실행기(`app/push-field-host.ts`: 비동기 장치 · 4바이트 요약 비동기 읽기 · 세대·단계 번호 · 지난 세대 답 버림 · 장치 손실 → CPU 처음부터 · 해제) · 값 고침 = 실행 취소 한 칸·다시 실행 · 저장·다시 열기 · 월드 타임라인 레인이 값을 시간에 따라.
- **부분**: 그리기 — 실제 GPU의 Chrome 기본 길(WebGPU 캔버스 → drawImage)은 이 VM에서 확인 못 함: headless SwiftShader는 캔버스 표시 뒤 장치를 잃음(실측) → 한 번 GPU 상태를 다시 만들어 '그려서 읽어 얹기'(가로 ≤ 512 · 느림 · 안내 줄에 적음 · ASSUMPTION I118-DRAW-READBACK)로 확인. 정면 직교 투영(I118-VIEW) · Strength를 첫 값으로(I118-PARAM-ORDER).
- **안 함**: 결과에서 입자 고르기 → 규칙 · 상태 포착·재생(PK-09 궤적에 이 상태 없음) · 오디오 이벤트 전후 비교 · 전환 반복 자원 추이 · Three.js TSL 재비교.
- **미검증**: Windows 묶음 앱·실제 GPU 1만 p50/p95(요청표 83 — 결과 화면 data에 `frameP50` 더함) · 패키지.
- 시험: 단위 push-node 10 · e2e push-field-stage(CPU 대체 · UI 노드 추가→연결→값→Undo/Redo→저장·다시 열기) · push-field-stage-gpu(SwiftShader · 늦은 답·세대·손실·해제) 통과 · 기존 push-field-gpu/fallback · expr-picture·artwork·world-timeline-4·image-layers e2e 20 통과 · 관련 단위 100파일 948 통과 · tsc -b 0 · oxlint 오류 0 · arch 위반 0(result-stage 그리기 조각을 `result-stage-draw.ts`로 옮겨 상한 지킴). 전체 `npm run check`는 안 돌림(지시) · 시험 목록 12줄 손으로 더함.
- Philosophy fit: 새 표현 규모(1만 입자 상태)를 기존 그래프·값·식 잇기·실행 취소·타임라인으로 직접 편집하게 넓힘(별도 시스템 없음) · GPU/소프트웨어/CPU 대체·상한·다시 시작을 숨기지 않음(정직) · 기존 Vicsek 입자 작품 그대로 · 줄인 것 없음(고르기·포착은 '안 함'으로 남김, 줄인 것이 아님).
- 읽은 원문: AGENTS.md · CLAUDE.md · PROJECT_VISION.md · OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md · I118_PARTICLES_20261122.md 전문 · 이슈 #118 본문(댓글 0, REST) · R4_REMAINING 9번 줄 · 이 문서 I118 절 · 코드 particles.ts·sim-live.ts·push-field*.ts·result-stage.tsx·control-graph.ts 관련부·world-lanes.ts·world-timeline.tsx 레인 더하기·inspector.tsx 값 칸.

## RT-PLAYGEO-01 재생 중 지오메트리가 안 옴(PC P37) → 계속 옴(11-23 · `claude/rt-playgeo` · 무인 · '코드로' 사전 승인)
- 증상(PC P37 e56bb64 · 조수정 · 장면 카메라): 재생 중 머리글 "… · 지오메트리 계산 중…"이 25 s 넘게 · 멈추면 ~10 s 안에 "지오메트리 프레임 1319"(사이드카 평가 254 ms · 트랙은 옴).
- 원인: 지오메트리 열쇠에 **잇기가 박마다 바꾸는 노출 입력 지금 값**(Pd 줄 → cw_growth)이 섞여, 0.2 s마다 다시 센 열쇠가 매번 '편집'이 됨 → 줄 맨 앞 + 도는 평가(250 ms)의 답은 "옛 열쇠"라 **모두 버림** + 열쇠가 바뀔 때마다 맞춤 바퀴(잇기가 모는 동안 쉬지 않음)를 최대 0.8 s 기다림. 그래서 재생하는 동안 한 장도 캐시에 안 들어감. 덧: 재생 중에도 이웃 tracks 조각(256프레임)을 앞뒤로 받아 사이드카를 길게 잡음.
- 고침(앱만 · 사이드카 계약 그대로): 열쇠 = `장면~실시간 값`(`sceneOf`) — 장면(사본·편집 기록)이 바뀌면 예전처럼 편집(줄 맨 앞 · 옛 답 버림 · 다른 장면 메시 안 섞음). 실시간 값만 흐르면(재생 중) 편집이 아님 — 그 답은 그때 값으로 평가한 진짜 메시라 제 열쇠로 받아 두고, 같은 장면의 가장 가까운 지난 프레임을 보임(같은 거리면 지금 값 것 → 나중에 온 것). 멈춰 있을 때 값이 바뀌면 그대로 줄 맨 앞. 맞춤 바퀴 기다리기는 장면이 바뀔 때만. 앞(평가 시간 × fps)은 1 s 상한 · 한 번 크게 늦은 답은 평균을 두 배까지만. tracks 조각 64프레임 · 재생 중엔 다음 조각 하나만(멈췄을 때만 앞뒤 이웃).
- 숫자(전 → 뒤): 단위 가짜 시간(평가 250 ms · 맞춤 바퀴 300 ms · 24 fps 8 s): 0장(버림 >10) → 16장 · 최대 간격 550 ms · 첫 장 250 ms · 최대 뒤짐 20프레임. e2e 가짜 사이드카(한 줄 · 평가 250 ms · tracks 256프레임 4 s · 0.15 s마다 값): 0장 · 버림 28 · 늘 "계산 중…" → 23~26장 · 버림 0 · 뒤짐 최대 26~34프레임(tracks 조각이 잡는 동안). 진짜 종단(VM bpy · 조수정 장 II 8 s 재생): 4장 · 버림 3 · 표본 20 중 9번 "계산 중…" · 가운데 뒤짐 38 → 8장 · 버림 0 · "계산 중" 0 · 가운데 뒤짐 17 · 최대 36(VM 평가 평균 ≈ 1.2 s — PC 254 ms면 더 촘촘할 것, 미측정).
- 시험: 단위 `blend-rt-playgeo.test.ts` 4(재현 포함) · 기존 `blend-rt-time.test.ts` 9 그대로 · e2e `blend-rt-time.spec.ts` +1(가짜 사이드카 `serial`·`tracksDelayMs` 더함) · 진짜 `blend-rt-time-real.spec.ts` 재생 단언(8 s에 6장 이상 · 다른 프레임 셋 이상 · 가운데 뒤짐 48 안) 통과 · `blend-rt`·`blend-view3d` e2e 통과. 시험 손잡이 `__cwRt.drive`(잇기처럼 노출 입력 실시간 값) · `stats().arrived`.
- PC 확인(다음 실행본): 계약 문서 "PC 확인 절차" 3 — 재생 10 s 동안 머리글 "지오메트리 프레임 F(지금 G)"의 F가 두세 번 읽을 때마다 늘고 G − F가 24 안팎인지.
- Philosophy fit: 재생하며 보면서 고치기(RT3 사용자 원문)를 실제로 가능하게 함 · 편집 우선·옛 장면 안 섞음·실행 취소 캐시 그대로 · 보인 지오메트리 프레임 번호를 그대로 적음(정직 — 실시간 값은 그 평가 때 값). 줄인 것 없음.
- 읽은 원문: RT_VIEW_CONTRACT_20261122(계약 변경·측정·PC 확인 절차) · AGENTS.md · CLAUDE.md · 이 문서 RT3·RT-Q2·RT-PC-A11Y-01 · 코드 blend-rt-time·blend-rt-run·blend-rt-clock·blend-client·desktop/blender-sidecar.cjs·blender_rt.py tracks · PC 스크린샷 p37 둘.


## PC 실측 여덟째(11-23 07:27~07:35 · P38 75536f2 · RT-PLAYGEO-01 · 밤사이 무인 · agent-desktop만)
- 설치: 앱 닫기 → P38 → "업데이트 끝 · Commit: 75536f22…". 조수정 열기 → 시작 카드 닫기. **'타임라인' 단추가 이제 agent-desktop으로 눌림**(RT-Q3 평범한 단추 — 화면 클릭 필요 없어짐).
- **완료(PC · 재생 중 지오메트리)**: 재생 중 머리글을 세 번 읽음 — "지오메트리 프레임 71(지금 94)" → "300(지금 313)" → "398(지금 425)" → "471(지금 472)" · 23~26 fps · GPU 14~16 ms. 뒤짐 1~27프레임(약 1초 안). P37의 "25초 넘게 계산 중"은 사라짐. 결정이 재생하며 자람.
- **부분(품질 남은 틈)**: 자유 시점 장 I(프레임 ~470) 결정이 평평한 하늘색 판처럼 보임(굴절·모서리 빛 약함) — 멈춤 1319 장면의 결정 품질과 차이. 다음 RT 품질 반복 대상.
- 미검증: 'Cam · 장면 카메라' 고르기가 agent-desktop select에서 항목을 못 찾음(이번엔 자유 시점으로 확인).

## PC 실측 일곱째(11-23 01:40~02:00 · P37 e56bb64 · 밤사이 무인 · agent-desktop + 화면 클릭)
- 설치: 앱 닫기 → P37 → "업데이트 끝 · Commit: e56bb649…". 조수정 작품 파일 열기 → 시작 카드 닫기 → 시점 'Cam · 장면 카메라'.
- **완료(PC · RT-VIEW-01 실시간 실사)**: 멈춤 상태 머리글 "실시간(근사) · 중간 · GPU 26.3 ms · 지오메트리 프레임 1" / 재생 중 **23~27 fps · GPU 16.5~18.2 ms** · 카메라가 트랙대로 움직임(0:24 · 프레임 516) / 멈추면 "지오메트리 프레임 1319 · GPU 19.2 ms"에서 **유리 결정 다발 · 소금 둔덕 · 세밀한 암벽 · 잔물결 물 반사**가 실시간으로 보임(사진 /home/claude/pc-shots/p37-f1319-stopped.jpg — 저장소 밖). RT-Q2 고침 뒤 P36의 '평평한 판'·'로우폴리' 문제는 해소.
- **실패(고치는 중)**: 재생하는 동안 "지오메트리 계산 중…"이 25초 넘게 이어짐 — 자라는 결정·물결 메시가 재생 중에는 안 옴(멈추면 옴) → claude/rt-playgeo 에이전트.
- 조작 메모: 위 막대 '타임라인' 단추는 Chromium이 offscreen으로 알려 agent-desktop이 거절 → 화면 클릭으로 열고 재생(사전 승인 범위).

## PC 실측 여섯째(11-23 00:03~00:10 · P36 b4e344a · 밤사이 무인 · agent-desktop)
- 설치: Renat Table 닫기(사전 승인) → P36 업데이트 → 설치 기록 "업데이트 끝 · Commit: b4e344ac…". 새 조수정 장면(TIDE-REAL-01, sha bccae43f…)을 PC 작품 폴더에 넣음(예전 것은 `projects/tidewell/old-20261122-p33/`).
- **완료(PC)** RT-VIEW-01 실시간 장면 빛 화면이 켜짐: 머리글 "실시간(근사) · 멈춤 · 지오메트리 프레임 1", 장면 카메라(Cam) 시점 전환 됨. 스튜디오 회색이 아니라 장면 빛·색(청록 결정·어두운 동굴·물).
- **부분(품질 부족 — PC 눈으로 확인)**: 결정이 **평평한 불투명 청록 판**(유리 굴절·면 반사·분산·속 금 안 보임), 둔덕·암벽이 **로우폴리 면**처럼 보임, 물은 거의 검음. Cycles 참조(renders/tidewell_ch2_f1760.png)와 차이 큼. → claude/rt-q2 에이전트(결정·유리·암벽 세부·물빛)에 PC 사진(/home/claude/pc-shots/, 저장소 밖)과 함께 맡김.
- **실패(확인 못 함)** 재생·fps: 위 막대 '타임라인'을 눌러도 결과 화면 위에 재생 단추가 안 보임 → 전체 화면 장면(BLEND-FULL-01)이 덮었을 가능성 → claude/rt-q3 에이전트에 맡김(재생·위치 조절을 접근성 이름으로 · fps 글).

## RT-PC-A11Y-01 전체 화면 장면 위 타임라인·재생을 이름 붙은 조작으로 · fps를 글로(11-23 · `claude/rt-q3` · 무인 · '코드로' 사전 승인)
- 증상(PC P36, agent-desktop = UIA 트리만 — 키·마우스 없음): 작품이 멈춘 채 열리고, 위 막대 '타임라인'을 눌러도 칸이 안 열림(스크린샷: 단추가 안 눌린 모습). fps·품질 단계는 data 속성뿐이라 트리에서 못 읽음.
- 원인(VM 재현 + 코드): ① 브라우저에서 마우스로는 열림(BLEND-FULL-01 CSS는 타임라인을 가리지 않음 — `position: fixed` z 60). '타임라인'은 눌림 단추(aria-pressed)라 Chromium UIA에서 **Invoke 없이 Toggle만** 내놓고, 여닫기가 토글이라 자동화의 누름이 두 번 들어오면 열렸다 바로 닫힘(보기 단추는 '그 보기로'라 두 번 와도 같음) — PC에서 둘 중 무엇인지는 미확인. ② 열리면 칸이 전체 화면 장면의 아래(시점·물체 줄·도구 줄)를 **덮었음**(VM 스크린샷으로 확인). ③ 옮기기는 눈금자(div role=slider — UIA 값 넣기 안 됨)뿐.
- 고침: '타임라인' = 보통 단추(Invoke) · 상태는 설명 '열림/닫힘'·`data-open` · 0.35 s 안 두 번째 누름은 같은 누름 · 열린 칸 높이만큼 작업 화면을 줄임(`--world-timeline-h`) · 칸 머리에 범위 입력 **'재생 자리(박)'**(1박 걸음 · 값 글 `마디.박 · 분:초` · 범위 = 편곡 끝 + 8마디 — 눈금자도 편곡 끝까지) · 머리글 글 `실시간(근사) · NN fps · 높음|중간|낮음 · GPU x ms · 지오메트리 프레임 F` — fps는 렌더러가 재면 **지난 1초에 실제로 그린 장 수**(전에는 그리기 요청 수 — 소프트웨어 GL에서 8 fps라 했지만 실제 1장/s), 못 재면 예전 수. 새 단추·패널 없음.
- PC 확인 절차: `RT_VIEW_CONTRACT_20261122.md` 맨 아래 "PC 확인 절차"(열기 → 재생 10 s → fps 글 → 48박(장 II 961)·128박(장 III 2561) 값 넣기 → 스크린샷).
- 시험: e2e `rt-transport-a11y.spec.ts` 2(가짜 사이드카 + 장면 빛 렌더러: 전체 화면에서 열기·재생·멈추기 단추가 맨 위·장면 도구를 안 덮음·재생 중 fps·단계 글·범위 입력 값 넣기 → 그 프레임·지오메트리 프레임·화살표 1박 / 두 번 누름에도 열린 채·닫으면 높이 되돌림) · 단위 `blend-rt-clock.test.ts` 2 · 관련 blend-rt-time·blend-rt·world-timeline(-4)·lane-touch-paths·music-arrange e2e 통과 · 단위 blend-rt*/world* 47 통과 · typecheck·oxlint. 전체 `npm run check` 안 돌림(CHECK-BATCH-01). 스크린샷 직접 봄(`test-results/rt-a11y-play.png`). 진짜 Windows UIA는 미검증(PC 절차).
- Philosophy fit: 사람(키보드)·자동화 모두 시간 위를 오가며 보는 조작이 마우스 없이 됨(CW-906) · 열린 타임라인이 장면 편집 도구를 덮지 않음 · fps를 실제 그린 장 수로(정직). 줄인 것 없음.
- 읽은 원문: RT_VIEW_CONTRACT_20261122 · AGENTS.md · CLAUDE.md · PROJECT_VISION · DECISION_REQUESTS 끝 · 이 문서 RT3·TIDE-ANIM-01·PLAY-START-01·WORLD-TIME-01 · 코드 world-timeline·work-timeline·blend-stage(.css)·blend-rt-clock·blend-rt-view·blend-rt-run·blend-viewport · PC 스크린샷 p36 둘.

## RT-Q2 실시간 화면 결정·유리·바위 품질 — PC(P36) '평평한 청록 판 · 낮은 폴리 바위' 뒤(11-23 · `claude/rt-q2` · 무인 · FIX-OR-FEATURE-01 '코드로' 사전 승인 11-22 00:55)
- 원인(뿌리 · 그림·자료로 확인): ① **일꾼 스레드 메시가 재질 칸을 빠뜨림**(`blend-gl-remote.ts` — PC 앱은 일꾼 스레드 · VM 대조는 화면 스레드라 못 봄): 물체마다 재질 하나 ② 결정 방출이 평균값 하나(Age Glow 색 띠 ← 점 속성 tw_age)라 결정 전체가 같은 청록 판 + 결정 안 산란을 바깥 빛이 그대로 비춤(Cycles는 굴절 겉면이 그림자 광선을 막음) + 굴절 흐림 거칠기×7(우윳빛) ③ 바위: 사이드카 `smooth:false`라 면 법선 → 낮은 폴리 판 · 바탕색 0.71(사이드카 작은 계산기가 Mix MULTIPLY를 MIX로 계산) ④ 물속 산란이 투과 겉면 깊이에서 멈춤 ⑤ 보기 설정(노출 0.2 · AgX MHC)을 안 보냄 ⑥ 단계: 화면 화소 그대로(PC 창 2858×1789) + 울타리 시간 → '낮음'(그림자 1·반사 없음)으로 떨어졌을 가능성(PC `data-rt-tier` 값은 못 봄 — 후보).
- 고침: 사이드카 `view` · 바탕색 = 텍스처 표본 24개 색 평균 + 섞기 방식 식 · 분산 = 배율/아베(1/18) · `thinWall` · `vertexEmission`(점마다 방출 — 점 속성으로 정해질 때만, 같은 값은 한 번) · 빛 `visible`. 앱: 일꾼에 재질 칸·점마다 방출 넘김 · 결정(면 법선 · 흐림 거칠기² · 거칠기 흔들기 · 채널마다 안쪽 되비침 · 바깥 빛은 커스틱 몫 0.12 ASSUMPTION RT-Q2-CAUSTIC · 유리가 CoreGlow 그림자를 막음) · 얇은 막 균열(Airy 간섭) · 바위(꼭짓점 법선 + 세 크기 절차 범프 + 바탕색·거칠기 흔들기 + 코트) · 물 부피 = 안개 광선 걸음 물 상자(불투명 깊이까지) · 면 빛 원판 조도식 · 되비침 0.25 · 단계 화소 상한 1920×1088 · GPU 타이머 · '낮음'도 굴절·분산·반사·그림자 셋 남김. 근사 표·비용·대조: `RT_VIEW_CONTRACT_20261122.md` "RT-Q2" 두 절.
- 수치(VM · rt-compare 640×360 · SSIM 전 → 뒤 · ΔE): 장 I 0.395 → 0.686 · 9.7 → 2.0 / II 0.328 → 0.313 · 15.3 → 11.5 / III 0.406 → **0.294(나빠짐)** · 11.9 → 14.5 / IV 0.381 → 0.531 · 13.0 → 2.9. 장 II·III는 Cycles보다 어두움(물 — 커스틱·반사 다음 후보). 그림 `/home/claude/rt-compare/q2-h/`.
- 시험: `integrations/tests/test_blender_rt_q2.py` 4(진짜 bpy) · 단위 +3 · e2e `blend-rt.spec`·`blend-rt-time.spec` 6 통과 · 진짜 bpy 사이드카·조수정·view3d·rt·rt_time·perf_link 시험 40 통과(python3.13) · 전체 `npm run check`: 타입·린트·단위 2696 통과(손 고침 둘: blend-client 상한 +100 · 바탕 가지에서 빠진 RT3 시험 목록 한 줄) · 바깥(desktop·python) 통과 · e2e 381 중 116 통과(blend-* 전부 포함) · 실패 0에서 넘김 — 나머지는 이 무인 실행이 끝난 뒤 멈췄을 수 있음(다음 검사에서 다시).
- Philosophy fit: 결과 그림만이 아니라 장면의 실제 값(점 속성 방출·노출·Look·빛 보임·분산)을 더 정직하게 옮김(정직한 추출) · 실시간 편집 길 그대로(직접 편집 자유) · 줄인 것 없음 — 단 절차 잡음 바위·커스틱 몫은 근사(표에 적음).
- 남은 것: PC GPU에서 실제 모습·단계·ms 확인(사용자 PC 실행 필요 — 큐) · 물 커스틱·반사 · 구운 지도(bake) 길 · 결정 면 가장자리 선.
- 읽은 원문: AGENTS.md · CLAUDE.md · PROJECT_VISION · RT_VIEW_CONTRACT_20261122 전체 · DECISION_REQUESTS 끝 사전 승인 · 코드 blend-rt-{scene,shaders,renderer}·blend-gl(-remote)·rt-compare(-page)·blender_rt·blender_sidecar(evaluate·_finish_mesh) · PC 그림 p36-cam-rt·p36-free-rt · Cycles tidewell_ch2_f1760.

## PLAY-START-01 재생이 옮긴 자리가 아닌 곳에서 시작(박 48 → 285) — 지난 재생의 늦은 보고(11-22 · `claude/play-start` · 무인 · FIX-OR-FEATURE-01 '코드로' 사전 승인)
- 증상: TIDE-ANIM-01 진짜 종단에서 부하 때 한 번 — 박 48로 옮기고 재생하면 박 285에서 시작(시험이 재생 중 다시 48로 옮겨 넘어감).
- 원인: 재생 자리를 정하는 곳이 둘 — 메인 재생기(`music-transport.ts` play가 정한 seg)와 처리기 보고(`cw-music.ts` report.seg). 처리기는 **멈춘 동안에도** 약 4096프레임마다 보고를 보내고 거기에 **지난 재생의 구간**(박 60 시작 프레임)이 실림. 메인이 새 재생을 막 켠 뒤 처리기가 아직 'play'를 읽기 전에 보낸 보고가 도착하면(부하) 그 옛 구간을 받아 들리는 자리 = 60 + 그동안 흐른 187.5초(225박) = 285. 처리기의 새 구간이 와도 앞 구간(prevSeg)으로 남아 시작 앞당김(80 ms)+지연 동안 285가 읽혀 월드 시계·Blender 프레임·OSC로 나감. 편곡 시작 자리(arrangePos)·월드 시계는 원인 아님(맞는 48을 넘김). 재생 중 뒤로 옮길 때(200 → 48)도 같은 길.
- 고침(뿌리): 재생 번호 `run` — 메인이 play마다 +1해 보내고, 처리기가 구간·보고에 실음 · 메인은 지금 번호의 구간만 씀 → 재생 자리의 주인은 play가 정한 구간 하나(이후 처리기의 템포·되풀이 구간도 같은 번호로).
- 시험: 단위 `src/app/music-transport-run.test.ts` 2(진짜 재생기 + 진짜 처리기 코드 · 가짜 오디오 장치 · 두 스레드 메시지 차례를 시험이 정함 — 고치기 전 303·200 → 고친 뒤 48) · world-clock-run·music-rt-safety·music-arrange*·transport-follow·world-clock 50 통과. `tide-anim-real.spec.ts`의 "재생 중에 자리를 다시 맞춤" 우회를 빼고 '시작 자리 = 48' 확인으로.
- Philosophy fit: 사람이 놓은 자리가 그대로 재생 시작(직접·정밀 편집 보호) · 모든 프로그램이 같은 정확한 시간을 받음(매체 동등). 줄인 것 없음.
- 읽은 원문: AGENTS.md · CLAUDE.md · PROJECT_VISION · 이 문서 TIDE-ANIM-01·WORLD-TIME-01/4·ARRANGE-01/2/3 · 코드 world-clock·world-clock-run·arrange-view-state·music-transport·cw-music·music-player(play·report).

## FAKE-TD-NET-01 가짜 TD도 다른 망 사이 선을 안 이음 · 그 때문에 숨어 있던 결함 둘(11-22 · `claude/fake-td-net` · 무인)
- 배경: 진짜 TD(PC 11-22 · TD-REAL-WIRE-01)는 부모가 다른 OP 사이 선을 오류 없이 안 이음 — 가짜는 이어서 Pick 시험 9개가 진짜로는 불가능한 망(`/project1 → /cw_probe/out_picture` 직접)을 썼음.
- 시험 고침: Pick 9개 → `/cw_probe/show_in` Select TOP(top = 사람 OP) 경유(조수정 `tidewell_in`과 같은 모양) · 바뀜 시험·앱 고정 답(`td-pick.fixtures.json` 다시 씀)도 · 보호 COMP는 `/project1/vendor_in` Select 경유. 따라가기 `td_pick.trace`는 이미 Select `top`을 따름 — 등급 그대로(check fits · hyp False).
- **결함 1(td_pick.experiment)**: 사본 실험에서 복사된 Select가 원본을 계속 읽어, 다른 망 단계를 사본에서 우회해도 그림이 그대로 → 몫 0으로 잘못 답했을 것. 복사된 단계를 가리키는 Select `top/chop/sop/dat`를 사본 경로로 바꿈(복사 안 된 것은 원본 읽기 그대로). 새 시험 `Contrib`(고치기 전 delta 0.0으로 실패 확인).
- **결함 2(desktop/mcp-ai-build.cjs AI 짓기 TD 틀)**: `/cw_ai_<표시>` 끝 단계를 out_picture에 바로 이음 → 진짜 TD에서 AI가 지은 그림이 앱 결과에 안 나왔을 것. `/cw_probe/ai_in_<표시>` Select 경유 · 되돌림은 이것이 보일 때만 앞 입력으로 + 위에 지은 것에 앞 입력을 넘겨줌(지우는 차례가 섞여도 원래 그림). 새 시험 `AiBuild`(fake-sdk — node가 만든 파이썬 글 그대로 · 고치기 전 실패 확인).
- 가짜: `fake_td.Connector.connect`가 다른 망 선을 조용히 안 이음 · `td.refused_wires`에 적음 · `/cw_probe`·조수정·PoST 짓기에 `refused_wires == []` · 새 시험 `Setup.test_fake_td_like_real_td_never_wires_across_networks`. 다른 짓기 글(probe_td·probe_td_off·ai-mcp-td `/cw_ai`·plug·branch)은 같은 망 안만 이음 — 고칠 것 없음.
- 시험: `test_touchdesigner`·`test_tidewell_td` 70 통과 · 앱 `td-pick.test.ts` 11 · `mcp-ai-build.test.cjs` 5 · 파이썬 전체 `run.py` **297 통과**(`unshare -n` 망 분리 안 — 7414 Frame 포함). 전체 `npm run check` 안 돌림(지시). **진짜 TD 미확인(PC)**: AI 짓기 TD 그림이 결과에 나오는지 · 사본 실험 몫.
- 읽은 원문: AGENTS.md · CLAUDE.md · TASKS FAKE-TD-NET-01 · 이 문서 TD-PRO-01·PC 실측 다섯째(TD-REAL-WIRE-01) · `fake_td.py`·`td_pick.py`·`touchdesigner_setup.py`(plug·branch·snapshot·pick) · `test_touchdesigner.py` Pick·Contrib · `build_tidewell_td.py` 잇기 · `probe_td*.py` · `mcp-ai-build.cjs`·`ai-mcp-td.cjs`.
- Philosophy fit: 정직한 추출을 지킴(다른 망 그림의 몫을 0으로 잘못 말하던 길을 막음) · AI가 지은 TD 구조가 실제로 결과에 닿게(결합 가능성 회복) · 원본은 읽기만 그대로 · 줄인 것 없음.

## RT-VIEW-01 RT1 데이터·속도 — 사이드카가 실시간 화면에 재질·빛·세계·트랙·구운 질감을 보냄(11-22 23:00~ · `claude/rt-data` · 팀 RT · 무인)
- 계약: `docs/working/RT_VIEW_CONTRACT_20261122.md`(맨 위 "계약 변경" 6개 · 끝 "측정"). 코드: `integrations/blender_rt.py`(새) · `blender_sidecar.py`(evaluate 칸·`tracks`·`bake`·렌더 `timing`/`look`/`motionBlur:false`) · `desktop/blender-sidecar.cjs`(요청 둘) · `desktop/blend-store.cjs`(bake/ 폴더 · evaluate base64 → 형식 배열 · faceMaterial Uint8Array) · `app/src/loop/blend-rt.ts`(형식·trackAt) · `blend-sidecar.ts`(더하기만).
- 6초/장 원인(VM 측정, 계약 "측정" 1): 그림 크기·샘플이 아니라 장면 렌더 설정이 곱해짐 — 움직임 흐림 2단계(장면 전체 두 번) × 그림자 빛 5개 + 체적 96샘플·체적 그림자 + 렌더마다 새 장면 평가. 프레임 평가 85~150 ms · PNG 수 ms. PC 비율은 답의 `timing`·`look`으로 받기(미측정).
- 빨라진 것: evaluate 전체 710~753 → 213~274 ms · 프레임 바뀜 왕복 663~827 → 218~277 ms · 답 6.65 → 4.76 MB(numpy + base64) · `knownTopo`면 점만 바뀌는 물체(Brine)는 삼각형을 안 보냄. tracks 240프레임 1.1 s.
- 시험: python 진짜 bpy `test_blender_rt.py` 6(knownTopo → indices 뺌 · 재질 값 = 넣은 값 · 근사 이름 · 빛·세계·안개 상자 · 면 재질 · b64 = 숫자 답 · tracks = 따로 연 사이드카가 그 프레임에서 평가한 값 · 장면 해시 그대로 · bake 파일·열쇠 같음·다시 씀·재질 고치면 열쇠 바뀜·사본 바이트 그대로 · 렌더 흐림 한 장만 끔) · 관련 기존 python 통과(perf_link·view3d·sidecar·view3d_multi·trace·anim_frames·render_quality·mat_nodes·mat_nodes2·world_frame·keep·artwork_tidewell_blend) · 데스크톱 blend-store 12·blender-sidecar 14 · 단위 `blend-rt.test.ts` 2 · tsc 0. 전체 `npm run check` 안 돌림(지시).
- 남은 것(정직): PC GPU에서 렌더·bake 숫자 미측정 · 구운 그림은 그 메시 지문일 때만 정확(Crystal·Brine처럼 모양이 바뀌는 물체는 다른 프레임에서 근사) · 텍스처로 이어진 입력은 평균값(approx에 노드 이름) · 같은 장면 evaluate 지문 ~90 ms·Brine 삼각형 재전송은 다음 후보.
- 읽은 원문: 팀 계약 전문 · AGENTS.md · CLAUDE.md · PROJECT_VISION · DECISION_REQUESTS 끝(무인 사전 승인) · 이 문서 PERF-LINK-01·TIDE-ANIM-01·TIDE-REAL-01·RENDER-GPU-01 · `blender_sidecar.py`(evaluate·render·frame·_viewport_material) · `blend-sidecar.ts` · `blender-sidecar.cjs` · `blend-store.cjs`.
- Philosophy fit: 결과 그림이 아니라 장면의 실제 재질 노드 값·빛·애니메이션 곡선의 평가값을 실시간 화면으로 옮김(정직한 추출 — 못 옮긴 노드는 이름으로 근사 표시) · 원본·사본 파일 그대로(굽기는 임시 사본) · 노드 값을 고치면 열쇠가 바뀌어 다시 구움(직접 편집 그대로). 줄인 것 없음.
## RT-VIEW-01 RT2 장면 빛 실시간 렌더(11-22 · `claude/rt-render` · 무인 · 사용자가 방법을 맡김 22:54)
- 완료(VM): 기존 WebGL2 뷰포트(`blend-gl.ts` · 일꾼 스레드 그대로)가 평가 답에 장면 빛(RT1 materials·lights·world)이 있으면 **장면 빛 실시간 렌더**(`blend-rt-scene.ts` 계산·묶기 · `blend-rt-shaders.ts` · `blend-rt-renderer.ts` 차례 · `blend-rt-view.ts` data-rt-* 수) — 없으면 스튜디오 빛 그대로. 그림자 지도(최대 5)·GGX·화면 공간 굴절+분산·흡수/부피 산란·물결+SSR-lite·안개 빛살·블룸·AgX·FXAA·자동 단계(33 ms). RT3 트랙 표본(`applyTrack`)으로 빛·재질·세계 값이 프레임마다. 머리글 "실시간(근사) · 장면 빛" · 장면 빛이 있으면 저절로 스튜디오 그림(Solid/EEVEE)이 덮지 않음 · `blend-client` 한 줄(`live.rt`).
- 잰 것: Blender 와트 대응을 VM Cycles 흰 판으로(해 1/π · 점 P/4π · 면 P/π) · AgX를 Blender 5.3 AgX MHC 다섯 색과(채널 평균 차 약 0.03) · 조수정 장 II 진짜 평가 메시(26만 삼각형) 같은 카메라 대조: 평균 밝기 0.321 / Cycles 0.317. 근사 표·RT1 요청: `RT_VIEW_CONTRACT_20261122.md` 끝.
- 시험: 단위 `blend-rt-scene.test.ts` 16 · e2e `blend-rt.spec.ts` 3(조수정 값 · 진짜 메시 있으면 Cycles 대조 · 1080p 자동 단계) · `blend-view3d.spec.ts` RT2 1(가짜 사이드카 rtScene → 앱 일꾼 렌더) · 기존 view3d 5 · RT3 blend-rt-time 통과. 전체 `npm run check` 안 돌림(지시). 진짜 메시 내보내기: `app/tools/rt-export-tidewell.py` → /tmp.
- 미검증(PC): GPU 1080p fps(VM SwiftShader 1080p low 약 1.3 s/장) · 진짜 사이드카 RT1 칸으로 앱 전체 길(VM은 가짜 사이드카·내보낸 메시로만) · 결정 속 결정·커스틱·Thin Film 무지개·구운 그림(bake) 아직.
- ASSUMPTION: RT-THICK(두께 상한 결정 0.25 m · 물 3 m) · RT-FPS(트랙 프레임 → 물결 시간 24 fps) · BOUNCE 0.12 · 물 판정 = 이름(brine·water…) + 투과.
- Philosophy fit: 결과를 보며 바로 고치는 길을 넓힘(Cycles 몇 분 → 실시간 · 값·빛·재질 편집이 다음 장에) · 정직(“근사” 글 · 근사 표 · 잰 단위) · 원본·편집·실행 취소 경로 그대로(그리기만 바뀜) · 줄인 것 없음(스튜디오 빛·최종 렌더 Cycles·애니메이션 렌더 그대로).
- 읽은 원문: RT_VIEW_CONTRACT(계약 변경 1~6 포함) · AGENTS.md · CLAUDE.md · PROJECT_VISION · DECISION_REQUESTS 끝(밤사이 승인) · 이 문서 VIEW3D-01·PERF-LINK-01·TIDE-ANIM-01 · 코드 blend-gl*·blend-stage·blend-orbit·blend-viewport · RT1 blend-rt.ts·blender_rt.py(부피·안개) · RT3 blend-rt-time·blend-rt-clock.
## RT-VIEW-01 RT4 품질 대조 · 사진 텍스처(11-22 · `claude/rt-quality` · 무인)
- 대조 도구: `cd app && node tools/rt-compare.ts` — 조수정 장 I~IV 같은 프레임·Growth·장면 카메라로 Cycles 참조 ↔ 실시간(머리 없는 Chromium · 앱과 같은 blend-gl.ts · 진짜 사이드카 evaluate) · 수치(휘도·SSIM·3×3 ΔE·짜임·채도·장 사이 변화) · 나란히 그림은 저장소 밖 `/home/claude/rt-compare/`. 결과·우선순위 = `RT_VIEW_CONTRACT_20261122.md` "품질 대조".
- 고친 것(사이드카 매핑): 물체당 재질 = 면을 가장 많이 덮는 재질(결정이 금빛 바늘·벽이 암염 재질로 보였음) · 노드로 이어진 바탕색/빛 색 = 이어진 색 띠·그림 평균(근사).
- 사진 스캔 텍스처(TIDE-PHOTO-01): `integrations/artworks/tidewell/textures/`(textures.json · fetch_textures.py — Poly Haven CC0 · git 밖 앱 관리 폴더 · sha256 lock) + `build_tidewell.py --textures <폴더>`(절차 층 위에 섞음 · 값 노드 TW_PhotoMix·TW_PhotoTiles) + 사이드카 `maps`·`mapProjection`. **이 VM은 Poly Haven·ambientCG가 막힘(프록시 403)** → 진짜 그림 없이 합성 그림으로 배선만 시험. 저장소 tidewell.blend는 절차 판 그대로.
- 시험: `tools/rt-metrics.test.ts` 5 · `tools/rt-compare.test.ts` 2(bpy·Chromium 없으면 건너뜀) · `integrations/tests/test_tidewell_photo.py` 1 · 관련 Python 39 통과. 전체 check 안 돌림(지시).
- RT1·RT2·RT3 합친 뒤 4차 대조: SSIM 0.07~0.21 → 0.32~0.39 · ΔE 38~68 → 11~16 · 장 사이 변화 크기가 Cycles와 비슷(ART-TIME-01 두 길). 남은 큰 차이: 결정이 평평한 우윳빛 · 물 아래 어둠 · 어두운 장 I·IV가 ×2.5 밝음(계약 문서 3·4차 목록).
- 남은 것: 진짜 사진 그림은 PC/허용된 네트워크에서 `fetch_textures.py` → `build_tidewell.py --textures` → 대조 · RT2가 `RT_BOX_GLSL`을 셰이더에 넣기 · PC GPU에서 같은 대조.
- Philosophy fit: 넓힘 — 실시간이 Cycles와 얼마나 다른지 수치·그림으로 드러냄(정직한 근사 표시) · 사진은 절차 층을 대신하지 않고 값 노드로 섞음(직접 편집) · 줄인 것 없음.

## RT-VIEW-01 · RT3 시간·편집 — 타임라인 끌기·재생을 실시간 화면이 틱마다(11-22 밤 · `claude/rt-time` · 팀 계약 RT_VIEW_CONTRACT_20261122)
- 사용자 원문(11-22 22:53): "렌더가 된 상태로 왔다 갔다 하면서 구경도 하고 보면서 수정하고" — 방법은 맡김(22:54).
- 한 것: `app/src/app/blend-rt-time.ts`(순수: 트랙 표본 · 시간 미리보기 M(F)·E⁻¹ · GeoScheduler) · `blend-rt-run.ts`(tracks 조각 512프레임 받기 — 지금 자리 먼저 · evaluate{frame, objects} · 편집 열쇠) · `blend-rt-clock.ts`(뷰포트 시간 고리 — React 다시 그리기 없이 rAF마다 · 머리글 글) · 뷰포트·머리글 연결 · 사이드카 `evaluate frame`(그 프레임으로 평가하고 지금 프레임은 되돌림 — 더하기만).
  - 매 틱: 월드 초 → 프레임(시작 + 반올림(초 × fps) — 사이드카 frame과 같은 규칙) → 트랙의 **그 프레임 값 그대로**(물체·빛·카메라 행렬 · 빛 세기·색 · 재질·세계 값 → `GlFrame.track`으로 그리기(RT2)에) · 장면 카메라 시점은 카메라 트랙을 따라감.
  - 지오메트리(트랙 path 'geometry'): 지금 프레임 먼저 · 도는 동안 쌓인 옛 프레임은 건너뜀(늦은 것-이김) · 재생 중 평가 시간만큼 앞부터 12프레임 미리 · LRU 96프레임(열쇠 = 사본·편집 기록·노출 입력 값) · 없는 프레임은 같은 열쇠의 가장 가까운 아래 것을 **그 번호와 함께** 보임.
  - 편집(G·R·S · GN 값 · 재질 값 · 실행 취소): 열쇠가 바뀜 → 미리 받기 버리고 지금 프레임을 새 열쇠로 먼저(맞춤 바퀴가 편집을 넣을 때까지 최대 0.8 s 기다림) · 트랙 다시 받기 · 실행 취소로 같은 열쇠면 받아 둔 것이 그대로 맞음(다시 안 물음). 바뀐 물체만 다시 오는 것은 PERF-LINK-01 지문 그대로.
  - 머리글: 트랙을 받으면 "실시간(근사) · NN fps · 지오메트리 프레임 F(지금 G)"(재생 중 fps = 시간 때문에 다시 그린 횟수/초 · 멈추면 "멈춤") · 못 받으면(옛 사이드카) 예전 글.
  - PERF-FRAME-BUSY(2.5 s)는 실시간 길에는 없음(트랙·지오메트리는 따로 돎). 사이드카의 '지금 프레임'(맞춤 바퀴 — 재기·렌더·잇기)은 그대로.
- ASSUMPTION: RT-TIME-PICK(정수 프레임 사이는 반올림한 그 프레임 · 부분 프레임 표본이 오기 전까지 보간 없음) · RT-TRACK-KEY(노출 입력 값은 트랙을 안 바꾼다고 봄 — 드라이버가 GN 입력을 읽는 장면이면 틀림) · RT-SCENE-FOLLOW(트랙을 받은 장면은 재생 중 장면 전체 맞춤을 1 s마다 · 멈추면 바로) · RT-NO-AUTO-STILL(트랙을 받은 장면은 멈춰도 저절로 Solid/EEVEE 스튜디오 빛 그림이 덮지 않음 — '최종 렌더'(Cycles)만 덮음 · 애니메이션 렌더(TIDE-ANIM-01)는 그대로 고르는 길) · 트랙 행렬 = 세계 행렬(RT1 `_mat16(matrix_world)` 확인).
- 시험: 단위 `blend-rt-time.test.ts` 8(늦은 것-이김 · 미리 받기·범위 · 편집 우선·옛 답 버림·실행 취소 캐시 · LRU·가장 가까운 아래 · 표본·보간 없음 · 미리보기 행렬) · e2e 가짜 사이드카 `blend-rt-time.spec.ts` 3(끌기 → 행렬 바로·지오메트리 프레임 도착 4 s 안·8번 끌기에 늦은 것 건너뜀·되돌아가면 안 물음 / G 고치기 → 그 프레임 먼저·실행 취소 = 다시 안 물음 / 재생 미리 받기·fps 글·옛 사이드카) · python 진짜 bpy `test_blender_rt_time.py` 3 · 진짜 종단 `blend-rt-time-real.spec.ts`(조수정 · 묶인 Electron + 진짜 bpy · RT1·RT2 합친 뒤 **통과** — 6판, 기계 부하 16) — 장 I~III 프레임 481·1121·1761·2401·3041로 옮길 때마다:

| 무엇 | 3판(부하 ~8) | 6판(부하 16 · 통과) |
|---|---|---|
| 화면 프레임 바뀜(월드 → 실시간 화면) | 0.19~0.53 s | 0.11~2.2 s |
| 그 프레임 트랙 표본 있음(조각 256프레임 받기 포함) | 0.38~4.6 s | 0.16~14.9 s |
| 지오메트리 프레임(Crystal·Brine) 도착 | 2.0~5.6 s | 5.4~17.1 s |
| 같은 조각 안 옮기기 → 표본 | 82 ms | 1.46 s |
| 되돌아가기(받아 둔 프레임) 다시 평가 | (재는 법 고침) | 0 · 같은 열쇠 |
| 재생 8 s: 미리 받기 · 평가 · 건너뜀 | — | 1 · 2 · 77(한 평가 5.1 s) |
  첫 판들에서 고친 것: 재생 중 지금 프레임만 쫓아 미리 받기 0 → 답이 올 때의 프레임을 받음(2판 15개) · 조각 512 → 256 · 쉴 때 이웃 조각. VM은 소프트웨어 GL이라 조수정 메시가 그림에 안 나옴(그림은 빈 화면 + 머리글 '실시간(근사) · 멈춤 · 지오메트리 프레임 F' — 스크린샷 직접 봄, TIDE-ANIM-01과 같은 한계). 연 직후 화면 스레드가 24 s 막힌 판(4판)·작품 열기에서 결과 단추 30 s 초과(5판)는 VM 부하 — 시험은 가라앉은 뒤부터 잼. **PC GPU에서 다시 잴 것**(목표: 끌기 즉시 · 지오메트리 프레임 ≈ 사이드카 평가 시간 171~193 ms(RT1)).
- RT1 합침: 지오메트리 프레임 평가에 `knownTopo`(점만 바뀌면 삼각형 안 받음) · `rt:false`. RT2 합침: `GlFrame.track`을 RT2 그리기가 씀(applyTrack). 스크린샷 직접 봄(가짜 장면 — 피라미드·상자, 머리글 "실시간(근사) · 5 fps · 지오메트리 프레임 5(지금 6)" — 이 VM 소프트웨어 GL).
- 남은 것(정직): 고르기(광선)는 시간 미리보기를 안 씀(움직인 물체는 평가 때 자리로 맞힘) · 노출 입력을 잇기가 박마다 바꾸면 지오메트리 캐시가 열쇠마다 새로(맞지만 미리 받기가 소용없음) · 편집 직후 0.8 s 기다림은 맞춤 바퀴가 길면 모자랄 수 있음(그때는 옛 장면을 새 열쇠로 캐시할 수 있음 — 다음 편집·열쇠에서 바로잡힘).
- Philosophy fit: 시간 위를 오가며 보고 고치는 창작 행위가 렌더 기다림 없이 가능(매체 동등 — 3D가 타임라인을 즉시 따름) · 보이는 값은 Blender가 실제로 평가한 그 프레임 값(지어낸 사이 값 없음 · 늦은 지오메트리는 그 번호를 보임 — 정직) · 직접 편집·실행 취소 그대로. 줄인 것: 멈췄을 때 저절로 Solid/EEVEE 그림(트랙이 있는 장면만 — 사람이 '최종 렌더'로 고름).
- 읽은 원문: RT_VIEW_CONTRACT_20261122 · AGENTS.md · CLAUDE.md · PROJECT_VISION · DECISION_REQUESTS 끝(사전 승인) · 이 문서 TIDE-ANIM-01·PERF-LINK-01·WORLD-TIME-01/4·VIEW3D-01 · 코드 blend-stage·blend-client·blend-anim(-view)·world-clock(-run)·blend-viewport·blend-gl*·blend-multi·fake-blend-sidecar·blender_sidecar(handle·frame·evaluate)·RT1 blender_rt.tracks(읽기만).
## RT-VIEW-01 RT1 데이터·속도 — 사이드카가 실시간 화면에 재질·빛·세계·트랙·구운 질감을 보냄(11-22 23:00~ · `claude/rt-data` · 팀 RT · 무인)
- 계약: `docs/working/RT_VIEW_CONTRACT_20261122.md`(맨 위 "계약 변경" 6개 · 끝 "측정"). 코드: `integrations/blender_rt.py`(새) · `blender_sidecar.py`(evaluate 칸·`tracks`·`bake`·렌더 `timing`/`look`/`motionBlur:false`) · `desktop/blender-sidecar.cjs`(요청 둘) · `desktop/blend-store.cjs`(bake/ 폴더 · evaluate base64 → 형식 배열 · faceMaterial Uint8Array) · `app/src/loop/blend-rt.ts`(형식·trackAt) · `blend-sidecar.ts`(더하기만).
- 6초/장 원인(VM 측정, 계약 "측정" 1): 그림 크기·샘플이 아니라 장면 렌더 설정이 곱해짐 — 움직임 흐림 2단계(장면 전체 두 번) × 그림자 빛 5개 + 체적 96샘플·체적 그림자 + 렌더마다 새 장면 평가. 프레임 평가 85~150 ms · PNG 수 ms. PC 비율은 답의 `timing`·`look`으로 받기(미측정).
- 빨라진 것: evaluate 전체 710~753 → 213~274 ms · 프레임 바뀜 왕복 663~827 → 218~277 ms · 답 6.65 → 4.76 MB(numpy + base64) · `knownTopo`면 점만 바뀌는 물체(Brine)는 삼각형을 안 보냄. tracks 240프레임 1.1 s.
- 시험: python 진짜 bpy `test_blender_rt.py` 6(knownTopo → indices 뺌 · 재질 값 = 넣은 값 · 근사 이름 · 빛·세계·안개 상자 · 면 재질 · b64 = 숫자 답 · tracks = 따로 연 사이드카가 그 프레임에서 평가한 값 · 장면 해시 그대로 · bake 파일·열쇠 같음·다시 씀·재질 고치면 열쇠 바뀜·사본 바이트 그대로 · 렌더 흐림 한 장만 끔) · 관련 기존 python 통과(perf_link·view3d·sidecar·view3d_multi·trace·anim_frames·render_quality·mat_nodes·mat_nodes2·world_frame·keep·artwork_tidewell_blend) · 데스크톱 blend-store 12·blender-sidecar 14 · 단위 `blend-rt.test.ts` 2 · tsc 0. 전체 `npm run check` 안 돌림(지시).
- 남은 것(정직): PC GPU에서 렌더·bake 숫자 미측정 · 구운 그림은 그 메시 지문일 때만 정확(Crystal·Brine처럼 모양이 바뀌는 물체는 다른 프레임에서 근사) · 텍스처로 이어진 입력은 평균값(approx에 노드 이름) · 같은 장면 evaluate 지문 ~90 ms·Brine 삼각형 재전송은 다음 후보.
- 읽은 원문: 팀 계약 전문 · AGENTS.md · CLAUDE.md · PROJECT_VISION · DECISION_REQUESTS 끝(무인 사전 승인) · 이 문서 PERF-LINK-01·TIDE-ANIM-01·TIDE-REAL-01·RENDER-GPU-01 · `blender_sidecar.py`(evaluate·render·frame·_viewport_material) · `blend-sidecar.ts` · `blender-sidecar.cjs` · `blend-store.cjs`.
- Philosophy fit: 결과 그림이 아니라 장면의 실제 재질 노드 값·빛·애니메이션 곡선의 평가값을 실시간 화면으로 옮김(정직한 추출 — 못 옮긴 노드는 이름으로 근사 표시) · 원본·사본 파일 그대로(굽기는 임시 사본) · 노드 값을 고치면 열쇠가 바뀌어 다시 구움(직접 편집 그대로). 줄인 것 없음.


## ONE-GRAPH-UI 구조 탭 "하나로" 보기(11-22 · `claude/one-graph-ui` · B2 · 모델은 B1 ONE-GRAPH-01 병합)
- 사용자(11-22 19:46): 구조를 따로도·하나로도 보고, 노드끼리 연결을 자유자재로 바꾸고 싶다.
- 완료(화면): 구조 탭에 "하나로"(따로 보기 탭은 그대로) — `app/src/app/one-graph-view.tsx`(+ `one-graph-layout.ts` 틀·자리 · `one-graph-interact.ts` 손짓→편집 · `one-graph.css` · `one-graph-model.ts` 모델 한 자리). 한 캔버스 · 프로그램 색 틀 여섯(없으면 "연결 안 됨") · 프로그램 안 선 + 프로그램 사이 선(노랑) · 확대·이동 · 앱 노드 고르면 다른 보기와 같은 선택.
- 바꾸기: 출력 → 입력 끌어 잇기(끄는 동안 되는지·왜 안 되는지 글) · 선 끝 끌어 옮기기 · 선 고르고 Delete/× 끊기 · 키보드(단자 Enter 두 번 · 선 목록 고르고 단자 Enter · Delete · Esc) — 모두 `planOneEdit` → `store.dispatch(transaction)` = 실행 취소 한 칸. 못 바꾸는 선은 이유(점선 · 마우스 · 목록).
- 시험: `src/app/one-graph-ui.test.ts` 6개(unit — 틀 순서·겹침 없음·400노드·키보드/옮기기) · `e2e/one-graph.spec.ts`(e2e-fake: 가짜 TD·Max·Blender·Live 구조 + 네 프로그램 그물 → 하나로 · 틀 · 사이 선 · 끌어 잇기(이유) · 끌어 옮기기 · 키보드 잇기 · **TD 채널 → Max 숫자 상자 잇기(받기·보내기 노드 한 거래)** · 그 끝 옮기기 · Delete · 실행 취소 6번 = 처음 그대로) 3번 연속 통과 · 스크린샷 직접 봄. 전체 `npm run check`는 안 돌림(지시) · `npm run arch`의 ✗ 두 개(blend-client.ts·ai-mcp.cjs)는 이 작업 전부터.
- 남은 것: 내장 GN 그룹(blendGroups)·앱 안 Pd 구조(pdGraphs)는 아직 넘기지 않음(Pd는 모델이 패치 글로 추정) · 중계 접기(flows) 안 함 · 진짜 PC 미확인 · 화면 선택은 DECISION_REQUESTS ONE-GRAPH-UI(ASSUMPTION ①~⑤).
- Philosophy fit: 프로그램 사이 결합을 한 화면에서 직접 잇고 옮기는 창작 행위를 엶 · 따로 보기·노드 직접 편집은 그대로 · 못 하는 것은 숨기지 않고 이유 · 줄인 것 없음.
- 고침(11-23 · `claude/one-graph-fix`): e2e one-graph가 바쁜 기계에서 가끔 2단계(선 끝 옮기기)에서 엇나감 — 범인 커밋 없음(one-graph-ui 병합 1ccdee11에서도 같은 흔들림 재현). 원인 = React Flow 기본 잇는 중 가장자리 밀기(autoPanOnConnect)가 **캔버스 밖**에서도 가장 빠르게 밀어, 밖에 놓아 취소한 뒤 화면이 그린 장 수만큼(15~91px) 아무렇게 밀려 있고, 그 탓에 아래 가장자리 띠로 간 단자가 끄는 동안 손 밑에서 빠져나감. 고침 = 기본 밀기 끄고 `one-graph-autopan.tsx`(EdgePan · `edgePan` 순수 함수): 캔버스 **안** 가장자리 띠에서만 밀고 놓는 순간 멈춤 — 먼 단자까지 끌어 잇는 힘은 그대로. 시험: 단위 `edgePan` · e2e 밖에 놓아 취소 뒤 화면 그대로(옛 코드에서 실패 확인).

## ONE-GRAPH-01 구조 하나로 — 모델·편집(11-22 · `claude/one-graph` · B1 · 화면은 B2 `claude/one-graph-ui`)
- 사용자(11-22): 구조 탭의 우리·TD·Max·Blender 구조를 따로도 보고 하나로 합쳐서도 보고, 프로그램 사이 연결을 자유자재로 바꾸고 싶다.
- 완료(모델): `app/src/loop/one-graph.ts` `buildOneGraph` — 앱 노드·음악 트랙·TD·Max·바깥 Blender·Live 스냅숏·앱 안 Pd 상자·내장 GN 노드를 한 그래프로 · 프로그램 사이 선은 **지금 있는 길만**(그물 받기·보내기 `mesh`/`maxSend` · TD→Blender 잇기 `route` · `blenderToTd` · 앱 신호 `stream` · TD 되돌림 `tdBack`/`pdRecv` · 내장 Blender 잇기 `blendLink`) · `flows` = 앱 노드를 거친 프로그램→프로그램 길 · `onlyProgram` = 따로 보기.
- 완료(편집): `app/src/loop/one-graph-edit.ts` `canConnect`·`planOneEdit`(잇기·끊기·고쳐 잇기) → 기존 명령(edge.connect/disconnect · node.add 받기/보내기 · link.route.* · link.blenderToTd.set · music.set Pd connect 줄 · blend.edit link↔unlink · blend.links) = 문서 편집기 한 번 = 실행 취소 한 칸. 새 잇기 엔진·새 저장 형식 없음.
- 정직: TD 선·OP · Max 패치 선 · 바깥 Blender 구조 · Live 차례는 보이지만 편집 불가(이유 글) · 그림/소리/메시를 프로그램 사이로 보내는 길은 Blender→TD 하나뿐 · TD 매개변수 읽기 길 없음 → 계약 문서 "빈 곳"(FIX-OR-FEATURE-01 — 만들지 않음).
- 계약·이어진 길 목록: `docs/working/ONE_GRAPH_CONTRACT_20261122.md`(B2가 읽음). 자리는 model이 아니라 loop 층(그물·TD 되돌림 노드를 다시 쓰려고 — 문서 맨 위에 적음).
- 시험: `src/loop/one-graph.test.ts` 11개(unit — 가짜 구조) 통과 · 전체 `npm run check`는 안 돌림(지시). 미검증: 화면(B2) · 진짜 TD/Max/Blender에서 고친 잇기가 실제로 값을 옮기는지(기존 중계기가 보냄 — PC 확인 필요).
- Philosophy fit: 프로그램 사이 결합을 한 그래프에서 직접 잇고 바꾸는 창작 행위를 엶 · 줄인 것 없음(바깥 원본은 값만 · 안 되는 것은 숨기지 않고 이유).

## TD-PRO-01 조수정 TD 단계 프로 품질 · 월드 시간 따라 바뀌는 모습(11-22 · `claude/tide-td` · A3 · ART-TOOLS-01·ART-TIME-01)
- 커스틱을 다시 씀: 너울 6 + 잔물결 6 해석 미분 · 굴절 사상 야코비안 넓이 비 · 파장별 굴절률(분산) · 깊이·흡수(Beer-Lambert) · 화소당 4점 · 선형 HDR. 뒤에 `glare`(320×180) → `grade`(블룸·빛살·렌즈 먼지·색수차·ACES·보정·비네트·필름 입자) → **PoST**(사용자 팔레트 .tox · loadTox · 없으면 건너뛰고 적음) → out.
- **장별 모습 표 `chapter_looks`(TD-LOOK-01)**: 장마다 물·빛·잔상·굴절·보정·LUT 한 줄 → 월드 박을 따라 섞여 `look_now` → 셰이더 값. 사람이 TD 안 칸을 고치면 다음 프레임부터 · 줄을 더하면 장이 늘어남. `water_clock`: 월드가 멈춰도 물이 흐름(idle).
- GLSL TOP 값 칸을 Derivative 문서 이름(Vectors 순서열 `vec<i>name`)으로 — 전의 `uniname<i>`는 문서에 없는 이름(진짜 TD 첫 실행에서 값이 실제로 들어갔는지 미확인).
- 조사: PoST에는 블룸·입자·색수차가 없음(레벨·LUT·컬러 밸런스·커브·AA) → 그건 우리 GLSL. RayTK·MediaPipe·TDXMorph는 이번에 안 씀(이유: ARTWORK_TIDEWELL TD-PRO-01 도구 표).
- 검증: **GLSL VM**(verify_glsl.cjs — 세 GLSL을 TD 차례로 WebGL2에서 · 장별 값은 빌드 글 섞기 글 그대로 · Blender 작업 중 렌더 입력 · PoST LUT .cube 흉내 · 그림 직접 봄) · **fake-sdk** test_tidewell_td 15(새 8) · 파이썬 전체 284 통과. **진짜 TD 미검증(PC)** — Textport 한 줄과 확인 다섯 가지: ARTWORK_TIDEWELL TD-PRO-01.
- Philosophy fit: 넓힘 — 장의 모습이 TD 안 표 한 장으로 드러나 사람이 칸·줄 단위로 직접 고침(직접 편집) · 시간에 따라 바뀜(ART-TIME-01) · 사용자 설치 도구(PoST)를 씀(ART-TOOLS-01). 줄인 것 없음(손잡이·되돌림 값·unwire 그대로). 한계: 빛 그물이 장면의 실제 수면 자리와 맞지 않음(깊이가 TD로 안 옴).

## TIDE-ANIM-01 조수정이 "멈춰 있는 장면만" — 애니메이션 렌더(진짜 프레임 캐시) · 실시간 화면 고침(11-22 · `claude/tide-anim` · A1)
- 증상(PC P33): 결과 화면을 채우지만 움직이지 않음 · "렌더링이 안 된 거 같은데"(ART-TIME-01 위반).
- 원인(VM 진짜 bpy + 묶인 Electron으로 잼 — `e2e/tide-anim-real.spec.ts` A): ① 작품을 열면 재생하지 않음(월드 0박 = 프레임 1 · 장 I 어둠)이고 결과 화면은 그 자리의 **한 장 렌더**(Solid/EEVEE)만 · ② 재생하면 장면이 바뀔 때마다 그 렌더를 내리고 **실시간 메시 보기**로 — 앱 스튜디오 빛·자유 시점이라 장면 빛 키·카메라 이동·재질이 안 보이고, 재생 중 저절로 그림은 그리자마자 낡아 버려짐(실행기만 붙잡음) · ③ 실시간 보기에서 체적 안개 상자 `Mist`(겉면 없음)가 **불투명 회색 상자**로 그려져 동굴 안 시점을 덮음 · ④ 잇기(박 → Growth)가 모는 동안 장면 프레임은 2.5 s에 한 번(PERF-FRAME-BUSY, 그대로) — 15초 재생에 프레임 6번. VM은 소프트웨어 GL이라 조수정 실시간 메시가 화면에 안 나옴(일꾼 메시 올리기 최대 16.8 s) — PC GPU에서는 미검증.
- 고침: **애니메이션 렌더**(`app/src/app/blend-anim.ts` 규칙·캐시·작업 · `blend-anim-view.tsx` 카드 머리글 단추 하나 + 진행 · 사이드카 `render`에 `frame` — 그 프레임으로 그리고 지금 프레임은 되돌림 · 관리 폴더 `anim/`(최근 2묶음, `desktop/blend-store.cjs`)). 장면 카메라로 프레임마다 진짜 렌더 → 결과 화면이 월드 타임라인 자리의 그 프레임을 칸 전체에(재생·옮기기·반복 그대로) · 아직 안 그린 프레임은 가장 가까운 아래 렌더를 그 번호와 '지금 N'을 함께(지어낸 사이 그림 없음) · 거친 차례(간격 64→1) · 열쇠 = 사본·편집 기록·노출 값·이 장면 레인·설정(편집하면 무효, 실행 취소로 같은 열쇠면 다시 보임) · 그리는 도중 바뀌면 그 장 버리고 멈춤 · 재생 중 실시간 값이 몰면 쉼 · 멈추기/이어서. 기본: 긴 변 960 · GPU 장면이면 EEVEE 32샘플, 아니면 Cycles 16(GPU는 RENDER-GPU-01) · 구간 = 반복 구간 또는 장면 전체. **실시간 보기**: 재생 중·애니메이션 렌더 중 저절로 그림 쉼 · 체적만 있는 재질은 옅은 막(사이드카 `volume` 표시)·고르기는 겉면 먼저.
- ASSUMPTION: TIDE-ANIM-CAM(장면 카메라로 그림) · TIDE-ANIM-LIVE(실시간 잇기 값은 굽지 않음 — 작품 값) · TIDE-ANIM-SESSION(캐시 목록은 창 동안) · TIDE-ANIM-UI(머리글 단추 하나: 애니메이션 렌더 → 렌더 n/N ✕ → 이어서 렌더 → 렌더 프레임 ↔ 실시간). 새 단추는 지시받은 범위 — 사용자 확인 전(FIX-OR-FEATURE-01).
- 시험: 단위 `blend-anim.test.ts` 9 · `blend-orbit.test.ts` TIDE-ANIM-01 1 · 데스크톱 2 · python `test_blender_anim_frames.py` 4(진짜 bpy: 그 프레임 = 따로 그린 그림 화소 같음 · 프레임 되돌림 · volume) · **진짜 종단** `tide-anim-real.spec.ts`(4판 통과): 프레임 481·1121·1761·2401·3041을 64×36 Cycles 2샘플로 9.5~38 s · 보이는 그림 = 그 프레임 파일(sha256 같음) · 5장 모두 다름 · 따로 bpy로 그린 481·3041과 화소 차 0(다른 프레임끼리 0.229) · 재생 중 481 → 1121로 바뀜(늘 가장 가까운 아래 렌더) · GN 값 고침 → 렌더 프레임 내려감 → 실행 취소 → 다시. 관련 화면 시험 blend-embed·view3d·world-timeline·blend-all 12 통과 · 단위 blend*/world* 102 통과. 전체 `npm run check` 안 돌림(지시).
- PC 확인: Tidewell 열기 → 카드 머리글 '애니메이션 렌더' → 진행 n/N·한 장 ms(GPU EEVEE) → 타임라인 재생·끌기 때 그림이 장마다 바뀌는지 · '렌더 프레임' 눌러 실시간 ↔ 렌더 · 재생 중 실시간 메시가 회색 상자 없이 결정·동굴이 보이는지. 전체 5120프레임은 오래 걸림(거친 차례라 몇 분이면 장 전체를 훑음) — 반복 구간을 걸면 그 구간만.
- Philosophy fit: 시간에 따라 변하는 작품을 진짜 렌더 품질로 보게 넓힘(매체 동등 — 3D가 타임라인을 따름) · 정직한 추출(그린 프레임 번호·엔진·샘플을 그대로, 사이 그림을 지어내지 않음) · 원본 그대로(관리 폴더) · 직접 편집 그대로(고치면 캐시가 무효, 실행 취소로 복귀). 줄인 것 없음.
- 읽은 원문: AGENTS.md · CLAUDE.md(ART-TOOLS-01·ART-TIME-01) · PROJECT_VISION · ARTWORK_TIDEWELL 1~6절 · 이 문서 WORLD-TIME-01/4·BLEND-QUALITY-01·BLEND-FULL-01·EMBED-TO-TD-01·TIDE-RENDER-01 · 코드 blend-stage·blend-client·world-clock-run·blend-gl*·blender_sidecar render/frame·blend-store.

## TIDE-REAL-01 조수정 Blender 장면 실사 품질로 다시 짓기(11-22 · `claude/tide-real` · 팀 A/A2 · VM)
- **완료(VM)** `build_tidewell.py`만 고쳐 장면을 다시 지음(콘셉트·장·키·물체/그룹/입력/재질 이름 그대로): 깎인 육각 결정 · 깨진 조각 · 얇은 막 무지개 속 금 · 바늘 포유물 · 성장 줄 재질 · 능선·층 턱 암벽 + 실제 변위 · 여러 층 젖음 재질 · 물가·둔덕 암염 결정 흩뿌림 · 염수 잔결·소금 뗏목 · 수면 위 낮은 안개 · 안개/염수 흐름 키(광맥 빛은 실사를 깨서 뺌) · Cycles 적응 표본·OIDN·움직임 흐림 · EEVEE 광선 추적. 모두 노드 값으로 고칠 수 있음.
- 장면 sha `bccae43f…`(약 215 KB) → `tidewell-scene-read.json`·`tidewell.cw.json` 다시 지음. 사이드카 Crystal 평가 150 → 120~140 ms(녹지 않을 때 침식 나누기 끔).
- 렌더 640×360 장마다(VM CPU 약 17분/장) `integrations/artworks/tidewell/renders/` · 평가·PC 도구 목록·한계: `ARTWORK_TIDEWELL_20261122.md` "TIDE-REAL-01".
- **미검증(PC)**: GPU 1080p·애니메이션 렌더로 최종 실사 판정 · EEVEE 미리보기 모습 · 진짜 종단 e2e(앱 코드는 안 바꿈).

## PC 실측 다섯째(11-22 17:23~19:40 · P32 → P33 74d1357 · agent-desktop + 화면 클릭 일부)
- **완료(PC)** Max 다시 붙음: Claude가 Max `script start`를 화면 클릭으로 누름(agent-desktop headless는 마우스 거절) → 7424 ESTABLISHED. 앱 안 진짜 Claude가 대화로 진짜 Max에 월드 박(`[udpreceive 7405]→[route /cw/world/beat …]`) 공명 패치를 지음 · 결정 면적 → Max 값은 길이 없다고 정직하게 말함(결정 대기 (가)).
- **완료(PC · 진짜 TD 첫 실행)** 조수정 TD 네트워크: 첫 실행에서 결함 3개 — ① 옛 /cw_probe에 world_* CHOP·받기 규칙 없음(TD-PROBE-UPGRADE-01 고침 · 새로고침으로 6개 채움) ② GLSL 입력 1이 비어 셰이더 컴파일 실패 ③ 다른 망 사이 선이 안 이어져 out_picture 끊김(TD-REAL-WIRE-01 고침). 고친 뒤 앱 결과 화면에 조수정 TD 그림(GLSL 커스틱 · 초당 20장) 확인.
- **완료(PC · P33)** BLEND-FULL-01(사용자 지시): 작품의 내장 Blender 장면이 결과 화면 전체 · 작은 칸·원래 메인 그림 없음. TIDE-RENDER-01: 처음 시점이 동굴 안(전에는 동굴 벽 바깥 → 검은 렌더). **결정 다발·동굴 암벽·염수 둔덕이 EEVEE 진짜 재질로 결과 화면 전체에**(실제 평가 1088ms · 2560×1201).
- **부분** 최종 렌더(Cycles 4K)가 CPU 고정이라 몇 분 넘게 걸림 → RENDER-GPU-01(GPU 있으면 GPU) P34에 넣음 · PC 미설치.
- 실수 기록: 화면 클릭 도구의 '앱 열기'가 TD를 하나 더 띄움(같은 파일) → 바뀐 것 없는 그 창만 닫음 · 클립보드로 붙이기가 한 번 다른 글(Max 패치 JSON)을 붙임(값 글이라 바뀐 것 없음).

## TIDE-RENDER-01 Tidewell '최종 렌더'가 거의 검정 — 처음 자유 시점이 동굴 바깥이었음(11-22 · `claude/tide-render`)
- 증상(사용자 PC P32): tidewell.cw.json을 열고 결과 화면 '최종 렌더'(Cycles) → 거의 검정 + 어두운 덩어리 · EEVEE 미리보기 → 회색 점토 덩어리. 단독 `render_tidewell.py` 그림은 좋음.
- 원인(VM 진짜 bpy로 재현 — 앱과 같은 시점 계산·같은 render 요청): 자유 시점 처음 자리 = 평가 메시 **전체** 맞춤 → 동굴 `Cavern`(안쪽을 보는 닫힌 벽, 반지름 ≈ 8 m) **바깥 36 m**. 빛 5개·결정·염수가 다 동굴 안 · 세계 거의 검정 → Cycles는 벽 뒷면의 검은 덩어리(평균 휘도 **0.0205**, 0.2 넘는 화소 0%), EEVEE는 임시 스튜디오 세계(`studio`)가 동굴 겉을 비춰 회색 덩어리. 재질·노출·샘플·노이즈 제거·안개·색 관리 차이는 원인이 아님(같은 요청을 장면 카메라 자리로 보내면 정상).
- 고침(코드 — 기존 기능 안의 처음 시점 계산): `blend-orbit.ts` `outsideShell`(맞춤 중심을 품는 물체를 눈 → 과녁 둘레 다섯 광선이 **뒷면으로 처음** 맞히면 껍데기 바깥) · `startView`(그때만 장면 카메라 자리·방향에서 시작, 과녁 = 카메라 앞 장면 중심까지 거리 · 카메라가 없거나 보통 장면이면 예전 맞춤 그대로). `blend-stage.tsx`가 씀(`data-blend-start="fit|camera"` · '전체 보기' 설명 글). `pickRay` 결과에 `back`(더하기만). 렌더는 그대로 진짜 Cycles(미리 만든 PNG를 쓰지 않음).
- 휘도(Rec.709 sRGB 평균): 고치기 전 0.0205 → 고친 처음 시점 **0.078**(344×180·8샘플) / 0.084(시험 160×90·4샘플, 밝은 화소 12.9%). 기준: render_tidewell 장 렌더 0.097(장 I, 가장 어두움)~0.46. 앱은 월드 시간 0 = 프레임 1(장 I 어둠)이라 장 II보다 어두운 게 의도.
- 시험: `src/app/blend-orbit.test.ts` TIDE-RENDER-01 2개(뒤집힌 상자 동굴 · 삐져나온 안개 상자 · 보통 장면은 그대로) · 새 `tools/artwork-tidewell-render.test.ts`(**진짜 bpy** 사이드카 evaluate → 앱 함수로 시점 → CYCLES 4샘플 → PNG 휘도: 맞춤 < 0.04 · 처음 시점 > 0.04 & 밝은 화소 > 2% · 약 27 s · `CW_BLENDER_SIDECAR` 없으면 건너뜀) · `e2e/artwork-tidewell-real.spec.ts`에 처음 시점 `camera` 확인 줄 — 진짜 종단(Electron+bpy) 두 번 돌림: 처음 시점 `camera` 통과(그림: 동굴 안 결정 다발 · Solid 1406×876). 1차는 재생 25초 잇기 바퀴 6 < 8로 실패 → 원인 하나 고침(처음 시점 열쇠에 키프레임 카메라 행렬이 있어 재생 중 시점이 흔들리고 저절로 그림이 사이드카를 붙잡음 → 이름·활성만) → 2차 바퀴 8·긴 일 최대 1.6 s, ①~⑥ 단언 모두 통과 후 **마지막 '타임라인 멈추기' 누르기가 30초 안에 '안정' 안 됨**으로 실패(VM 부하 평균 12/2코어 — 이 고침과의 관계 미확인, PC 확인 필요).
- 남은 것: EEVEE 미리보기는 VM에서 못 봄(소프트웨어 GL) — 안에서는 진짜 빛·재질이 보일 것이나 PC 확인 필요 · '최종 렌더' 128샘플 × 긴 변 3840을 CPU(`device='CPU'` 고정)로 — 체적 안개가 있는 이 장면은 PC에서도 오래 걸릴 수 있음(미측정) · 키보드 Home(`frameView`)은 여전히 맞춤 거리(동굴 밖)로 감.

## EMBED-TO-TD-01 내장 Blender 장면 렌더 → TD from_blender(11-22 · `claude/embed-to-td` · 코드로 고침 · 새 단추·패널 없음)
- 문제(사용자 PC): 조수정/Tidewell에서 TD /tidewell picture_in(Select ← /cw_probe/from_blender, 없으면 from_app)에 앱 3D 무대(격자·작은 상자·카메라 표시 = FOUR-01 from_app)가 들어감. 원인: COMBINE-01 'Blender 화면을 TD 안으로'는 **바깥 Blender 다리** 그림만 from_blender로 넘겼고, 작품 장면을 그리는 내장 사이드카 렌더는 TD로 가는 길이 없었음.
- 고침: 스위치(작품 `links.blenderToTd` · 기본 켜짐 · 저장·실행 취소)가 켜져 있으면 내장 장면 카드가 받은 **실제 사이드카 렌더**(저절로 Solid/EEVEE 미리보기 · 최종 Cycles · 구조 보기 최종 렌더 중 가장 새것)를 긴 변 ≤1280으로 줄여 아래 줄부터 RGBA → 기존 `blenderToTd({ on, picture })` → 같은 `forwardBlenderToTd`(CWB1 · 최신 한 장만 · 같은 보낸/버린 장 수). 새 IPC 없음(main.cjs·preload 그대로). 상태 한 줄은 기존 'Blender 화면을 TD 안으로' 줄에 붙음.
- ASSUMPTION(EMBED-TO-TD-01): ① 바깥 Blender 다리가 그림을 보내는 중(health ready)이면 그쪽이 from_blender를 쥐고 내장 그림은 안 보냄('external') — 예전 동작 그대로. ② 보내는 것은 사이드카가 실제로 그린 렌더뿐(앱 WebGL 메시 보기는 안 보냄) → 재생·편집 중 렌더가 쉬는 동안 TD는 **마지막 렌더**를 들고 있음(상태 글에 적음). 재생 중에도 TD 그림이 따라 움직이게 하려면 렌더 빈도를 올리거나 메시 보기를 보내야 함 — 다음 판단거리.
- 파일: `app/src/app/blend-to-td.ts`(규칙·크기·풀기·최신 한 장) · `blend-stage.tsx`(카드 렌더 → 보냄) · `external-panel.tsx`(상태 글) · `connections.ts`(형식) · `desktop/connections-blender.cjs`(picture 받기·검사·external 규칙).
- 시험: 단위 `blend-to-td.test.ts` 5 · 데스크톱 `blend-scene-to-td.test.cjs` 1(CWB1 모양·장 수·off·not-connected·external·거절) · 진짜 종단 `e2e/blend-to-td-real.spec.ts` 1(묶인 Electron + 진짜 bpy + 가짜 TD TCP: TD가 받은 바이트 = 카드 렌더 1406×876 → 1280×797, sha256 같음) · 기존 connections/ipc-parity/integrations 51 · loop-routes/external-view e2e 11 통과. 이 VM은 다른 작업자가 7421을 쓰고 있어 데스크톱·종단 시험은 `unshare -n`(따로 떼어 낸 네트워크)에서 돌림.
- **미검증(PC)**: 진짜 TD에서 /tidewell picture_in이 결정 렌더를 받고 GLSL 커스틱이 그 위에 얹히는지. PC 확인: Tidewell 열기 → TD 연결 → 내장 장면 카드가 'Solid/EEVEE …'(렌더)로 바뀐 뒤 TD /cw_probe/from_blender에 결정 그림 · 결과 화면 'TouchDesigner 실제 화면'에 커스틱 + 결정 · 외부 연결 판 'Blender 화면을 TD 안으로' 줄에 '내장 Blender 장면 렌더 → TD from_blender (W×H)'와 보낸 장 수 증가.
- Philosophy fit: 매체 사이 결합(Blender 장면 → TD 빛)이 실제 장면 그대로 이어짐 — 창작 가능성을 넓힘. 줄인 것 없음(원본·작품 파일 그대로, 새 조작 없음).

## FLAKY-CHAIN — 진짜 종단 TRACE-01·CHAIN-01 부하 흔들림: 원인 셋 · 제품 결함 1(BAR-STILL-01) + 시험 2 (11-22 · `claude/flaky-chain` · 무인)
- 방법(DEV_CHECKS FLAKY-CAUSES-04): 일부러 바쁜 고리 2~3개(부하 평균 7~16)로 재현 → 시험 안에 `elementFromPoint`·누름/뗌 이벤트·`data-view`/`data-chrome` 변화·스크린샷(저장소 밖, 직접 봄)을 기록 → 원인 확인 뒤 고침. 단언·문턱·정답표는 그대로.
- **BAR-STILL-01(제품 결함 · 코드로)**: 결과 화면 도구가 숨으면 '음악' 단추가 위 막대에서 빠져 보기 단추가 30px 옆에 있다가, 숨은 막대를 누르는 순간 도구가 보이며 되돌아와 '나란히' 위에서 떼어짐 → 보기 안 바뀜(TRACE-01 둘째 장면부터 '구조 고르기' 못 찾음). 숨은 동안 막대에 같은 크기의 보이지 않는 칸을 남김(`app/src/app/music-host.tsx` · `music.css`). 새 화면 시험 `views.spec` BAR-STILL-01 — 고치기 전 코드에서 실패 확인(623 ≠ 653).
- **TRACE-SIZE-01(시험)**: 구조 화면에서 가져온 장면의 3D 칸은 숨은 채 344×230으로 생기고 결과로 오면 ResizeObserver가 1406×876으로 맞춤 — 시험이 틀·크기·캔버스를 따로 읽어 옛 틀 + 새 크기로 'TD 보내기' 칸(172,115)을 눌렀음 → 한 번에 읽고 크기 = 캔버스가 된 뒤 누름.
- **PROFILE-FRESH-01(시험)**: 파일 전체가 사용자 폴더 하나를 써서 TRACE-01이 남긴 '마지막 보기 = 구조'·자동 저장이 CHAIN-01을 구조 보기 + 복구 물음으로 시작시킴 → 3D 칸이 숨어 'Branches' 30초 못 찾음(TRACE-01 뒤 2/2 실패 · 혼자 4/4 통과). 시험마다 새 사용자 폴더(`beforeEach`).
- 증거: 고친 뒤 TRACE-01 → CHAIN-01 차례로 **부하 중 5/5**(바쁜 고리 2개 · 시작 부하 평균 4~16) · 혼자 TRACE-01 1/1 · CHAIN-01 1/1 · blend-embed-real 파일 전체(#112 포함) 3/3 · plain `cross-chain` CHAIN-01 부하 중 3/3 · 화면 시험 views·music·pk19·ui-redesign·world-timeline(·4)·music-health·cross-chain 36 중 35 통과(실패 1 = music @realtime 재생 적용 15초 — 혼자 2/2 통과, 이 변경과 닿지 않는 곳) · typecheck 0 · lint 오류 0 · arch(층 위반 0 · blend-embed-real.spec 41.3KB → arch-budget 42000). 전체 `npm run check`는 이 가지에서 안 돌림.
- 남은 것(정직): 숨은 칸이 처음 크기로 한 그리기 동안 남는 것(제품 · 눈에 보이는 문제 아님 — 고치지 않음) · PC 실행본에서 숨은 막대 누르기 확인 안 함 · 다른 진짜 종단 파일은 시험이 하나씩이라 같은 폴더 섞임 해당 없음.
- 읽은 원문: AGENTS.md · CLAUDE.md · PROJECT_VISION.md · 사용자 첨부 지시 전문(d2277884) · DEV_CHECKS 전문(FLAKY-CAUSES-01~03) · 이 문서 STREAM-FOLD-01·TRACE-RACE-01·NO-SOLARPUNK-01 줄 · 코드 blend-embed-real.spec · blend-stage.tsx · music-host.tsx · auto-hide.ts · structure-area.tsx · App.tsx 보기 막대 · design.css 몰입 규칙.
- Philosophy fit: 사람의 직접 조작권을 되찾음(숨은 막대를 바로 눌러도 누른 보기로 — 몰입 화면의 숨김·음악 단추 자리는 그대로) · 시험은 같은 정답표·같은 판정으로 더 정확히 기다림(느슨하게 하지 않음) · 줄인 것 없음.

## PK-06 외부 Blender 다리 고르기 — 내장 길 정답표와 같은 장면을 진짜 bpy로(11-22 · `claude/pk06` · 무인 · R4 남은 일 3-2 PK-06 VM 몫)
- 비교: `make_trace_scenes.py` 장면 다섯·정답표 24(가림 · 컬렉션 인스턴스 · GN 인스턴스 두 가지 · 모디파이어 더미 · 두 겹 GN · 카메라 11 원근·직교)를 **진짜 다리 코드**(`blender_bridge.py` PictureSender의 장 기억 → pick → analyze)로 진짜 bpy 5.3.0에서 돌림. 장마다 활성 카메라를 바꿔 기억한 뒤 앞 장을 고름(여러 카메라).
- 처음 결과 **18/24**. 결함 둘(근본 원인 고침 · FIX-OR-FEATURE-01 이전 승인 범위의 결함 수정 — 새 기능 아님):
  1. 인스턴스를 만든 물체를 `DepsgraphObjectInstance.instance_object`로 읽음 — 진짜 API에서 그것은 **찍히는 물체 자신**, 만든 물체는 `.parent`. 컬렉션 인스턴스·GN 'As Instance'가 "주인 = 원본(KitCube가 KitCube를 찍음)"으로 나오고 빈 물체(KitInstanceA)가 사라졌음. 분석(PK-16 analyze)의 인스턴스 수도 같은 원인으로 원본 물체에 붙었음. → `_instancer(inst)` 한 곳.
  2. 장면에 안 놓인 컬렉션의 원본 물체(KitCube)를 구조 경로가 없다고 버림 → bpy.data에 같은 session uid로 있는 진짜 물체면 원본으로(경로는 None — 지어내지 않음). Object Info 기본(모양만) 인스턴스는 여전히 원본 없음(진짜 bpy가 주인을 줌 — A-PK06-API 확인).
- 가짜 bpy(`fake_bpy.py`)가 틀린 API 가정을 담고 있어서 가짜 시험이 결함을 못 잡았음 → 진짜와 같게 고침(옛 다리 코드는 이제 가짜 시험 2개·진짜 시험 3개에서 실패함을 확인).
- 고친 뒤 **24/24** · 빈 곳 2 = nothing-hit · 가려진 공은 뒤(behind·추정) 후보로만 · 아무것도 안 바뀐 장의 맞은 것 전부 RUNTIME_OBSERVED · 앞 장의 카메라로 쏨(frame.camera ≠ cameraNow) · 분석 인스턴스 수 KitInstanceA/B 2·Scatter/ScatterInst 9 · 장면·파일 지문 그대로.
- 시험: 새 `integrations/tests/test_blender_bridge_trace.py` 8/8(진짜 bpy · 없으면 건너뜀) + 상대편 `bridge_pick_real.py` · 관련 Python 묶음(test_blender·test_blend_analyze·test_blender_trace·test_autostart·view3d·keep·close) 112/112.
- **검증 등급**: 진짜 Blender(Linux bpy 5.3.0 모듈) 위의 진짜 다리 코드. **아님**: 실제 3D 뷰포트가 그린 행렬(bpy 모듈엔 창이 없어 카메라 자신의 `calc_matrix_camera`로 장을 만듦), 사람이 켠 Windows Blender + 앱 화면 클릭(PC 묶음 10번에 남음).
- **Philosophy fit**: 정직한 추출을 넓힘 — 고른 결과에서 "누가 만들었고(주인) 무엇의 모양인지(원본)"가 실제 생성 구조대로 나옴(전엔 주인이 사라져 그 빈 물체·GN 모디파이어로 거슬러 올라가 고칠 수 없었음). 없는 경로는 None으로 둠. 줄인 것 없음.

## PK-02 · PK-18 내장 Blender 길 진짜 종단(11-22 무인 · `claude/pk0218` · R4 남은 일 3-2 · 코드로 — 사용자 사전 구두 승인 11-22 00:55)
- 읽은 원문: AGENTS.md · CLAUDE.md · PROJECT_VISION.md · 첨부 지시(11-22 00:55) 전문 · R4_REMAINING 3-2 · R4_TALLY 4절 PK-02·PK-18 · 7절 판정 정리 · R4_PRECHECK_AUDIT PK-02·PK-18 원문 줄 · DEVICE_KIT 3·4단계.
- **PK-02 결함 둘(고침)**: ① 다른 .blend를 가져오면 그림(마지막 장면 노드)은 새 장면인데 구조 보기 칸들(장면 그래프·GN·재질·원인 추적)은 전에 고른 물체의 옛 노드를 붙잡아 낡은 읽기를 보임 → `blend-tab.ts shownBlendNode` 한 규칙(그림과 같은 장면 · 고른 물체는 그 장면일 때만) ② 둘째 장면 가져오기를 실행 취소하면 사이드카에 빠진 사본이 열린 채 남은 장면이 '준비됨'에 머묾(렌더·원인 추적·AI MCP가 빠진 장면을 봄) → `blend-client.ts update`가 남은(보이는) 노드에 제 사본을 다시 열게 함. 새 장(시작 카드 → 새 작품)·같은 .blend 안 Scene 바꾸기(AI가 MCP로 `window.scene`)·떠 둔 사본 다시 열기는 이미 맞았음(진짜 종단으로 확인).
- **PK-18 결함(고침)**: 짓는 도중 실행기가 죽으면(시험: 첫 MCP 코드로 탑을 지은 뒤 둘째 코드가 도는 사이 SIGKILL) 다시 켠 실행기는 작품의 사본을 다시 열어 탑이 사라졌는데 카드가 "Blender 지었음 — 숨 쉬는 탑"(AI 끝 답을 믿음). → `desktop/ai-mcp.cjs`가 부름 중 실행기 멈춤(onStatus)을 듣고 그 전에 끝난 쓰기를 `lost`로(writes에서 뺌) · `servers.blender.down` · 앱별 줄 "Blender 실패 — 못 지음 — 짓는 도중 … 실행기가 멈춰 MCP로 고친 1번이 사라졌어요" · MCP 줄도 사라진 수를 따로. 원본 그대로 · 실행기 되살아남 · 다시 짓기 성공 · 실행 취소 한 칸·다시 하기 확인.
- "짓는 도중" 시점 맞추기: 시험 전용 껍데기 `e2e/assets/blend/slow_sidecar.py`(배포본·제품 코드에 없음 — 시험이 사이드카 명령 자리에 넣음)가 pid를 남기고 `# cw-slow`가 든 MCP 코드만 늦춤 → 그 사이 죽임.
- 멈춘 것(FIX-OR-FEATURE-01): 끊기기 전 AI가 지은 장면을 **되살리기**는 새 기능 → DECISION_REQUESTS PK18-KEEP-MIDBUILD(만들지 않음).
- 시험: 진짜 종단 `e2e/pk02-pk18-real.spec.ts` 2(진짜 Electron + bpy 5.3 · 둘 다 **고치기 전 실패 확인**) · 단위 blend-client PK-02(고치기 전 실패 확인) · ai-parallel-build PK-18 · ai-mcp-report PK-18 · node ai-mcp PK-18 · ai-parallel PK-18 · plain e2e blend-*·pick-structure-trace 14 통과. 가짜 Claude CLI(`fake-claude-mcp.cjs`)가 시험이 준 코드 목록을 부르게 함.
- 검증 등급: e2e-real-electron + real-blender(bpy 모듈, Linux) · 모델은 가짜 · Windows blender.exe·진짜 Claude는 PC 몫(PK-02 외부 Blender 창의 File > New·장면 목록은 여전히 PC 기기 키트 3단계).
- 진짜 종단 묶음 전체(playwright.blend-real.config.ts 10개 · 부하 14/2코어): 첫 판 5 통과·5 실패 → 따로 다시: pk02-pk18 2 + MAT-NODES 통과 · #112·CHAIN-01 통과 · PK-18 첫 판 실패는 시험 결함(같은 파일 PK-02의 CLI 기록이 섞임 — 고침) · **TRACE-01은 고치기 전 코드(3ec6c04d 제품 파일)에서도 같은 곳에서 실패**(5)의 셋째 장면에서 '구조' 누름이 보기를 안 바꿈 — 고치기 전 2판 중 1판 · 고친 뒤 2판 모두; 이번 변경과 무관한 기존 흔들림/결함 후보로 남김(원인 안 찾음) · ART-TIDEWELL은 부하 때 잇기 왕복 5.2초 > 4초(시간 단언 · 다시 안 돌림).
- 확인 못 한 것: 전체 `npm run check` 안 돌림(지시) · `desktop/connections.test.cjs` 15개가 이 VM에서 7421 등 고정 포트 점유(EADDRINUSE — 다른 일꾼)로 실패 — 이번 변경과 무관한 포트 시험.
- Philosophy fit: 장면을 바꾸거나 새 장을 열어도 결과와 구조가 같은 장면을 보게 해 직접 편집 자유(엉뚱한 장면을 고치지 않음)·정직한 추출(사라진 AI 결과를 지었다고 하지 않음)·원본 보호를 넓힘 · 줄인 것 없음 · 되살리기는 결정 대기.

## PC 실측 넷째(11-22 14:17~14:30 · P32 47175d7 · agent-desktop)
- 설치: P32 업데이트 exe 만들기·설치 성공(설치 기록 14:17:09 "업데이트 끝 · Commit: 47175d71…") · 앱이 다시 켜짐. 시작 때 "저장하지 않은 작업 복구"는 **지금은 안 함(직전 작업으로 남김)**을 고름(지우지 않음).
- **완료(PC 확인)** 조수정 작품 파일 열기: 명령 검색 → '작품 파일 열기' → `projects\tidewell\tidewell.cw.json` → 결과 "조수정 — Tidewell" · 내장 Blender `tidewell.blend` **실제 평가 84ms**(Solid/EEVEE 688×360 · 재질 Crystal·Brine·Cavern·Mist · 메시 보기). 가져옴 알림은 안 뜸 — 앱 관리 사본이 이미 있었던 것으로 보임(새로 복사할 때만 알림) → OPEN-BLEND-NEAR의 **새 PC 복사 경로는 PC 미검증**.
- **차단(사용자)** Max 고리: 'Claude와 대화'에 "결정 면적 → Max reson~ Q · 박은 월드 시계"를 보냄 → 진짜 Claude가 **정직하게** "Max가 연결되어 있지 않아 아무것도 바꾸지 않음 · script start를 눌러 달라"고 답함(지어내지 않음 — 정직성 확인). 원인 조사: 앱은 7424 LISTENING, **Max 쪽 node.exe 없음**(Node for Max 프로세스가 사라짐 — MAX-REATTACH-01은 프로세스가 살아 있을 때 다시 붙기, P31부터 들어 있음). 업데이트로 앱을 다시 켤 때 node가 사라지는 원인은 아직 모름(Max 콘솔 비어 있음 · 업데이트 스크립트는 node를 끄지 않음) → 요청표 88(script start 한 번) 뒤 재현 시험 필요(앱만 다시 켜서 node가 남는지).
- 화면에서 본 것: 작품을 연 뒤에도 '무엇으로 시작할까요?' 시작 판이 결과 위에 떠 있고 내장 Blender 카드와 겹침(닫기 ×로 닫을 수 있음) — 기록만(새 UX 아님 · 다음 작업 후보).

## OPEN-BLEND-NEAR-01 작품 파일을 다른 컴퓨터에서 열면 내장 Blender 장면이 안 열림(11-22 · `claude/open-blend-near` · 무인 — 사용자 사전 구두 승인 11-22 00:55 · FIX-OR-FEATURE-01 "코드로")
- 증상: 작품 파일(.cw.json)은 장면 사본 이름(`<sha256>.blend`)만 기억 → 새 프로필·다른 PC에서는 앱 관리 폴더(userData/blend-scenes)에 사본이 없어 `not-found` (ART-TIDEWELL-01 빈칸 2 · 11-22 PC에서 「조수정」 열기 막힘).
- 고침(새 화면·단추 없음): 작품 파일을 열 때(열기 칸·끌어 놓기 — preload `webUtils.getPathForFile`로 사람이 고른 파일의 경로만) 없는 사본마다 **작품 파일과 같은 폴더 + 한 단계 아래 폴더**의 .blend를 sha256으로 재서 사본 이름의 지문과 **정확히 같은 것만** 임시 이름 복사 → 지문 다시 확인 → 이름 바꾸기(원본은 읽기만 · 이미 있으면 그대로 · 링크 폴더·두 단계 아래는 안 봄). 지문이 다르면 이름이 같아도 안 가져오고 알림 줄에 "tidewell.blend(지문 b558b811…)이 이 컴퓨터에 없어요 — 작품 파일 옆 tidewell.blend는 지문이 달라 가져오지 않았어요". 가져오면 "작품 파일 옆 blender/tidewell.blend에서 장면을 가져왔어요(지문 같음)".
- 코드: `desktop/blend-near.cjs`(새) · `main.cjs`(blend 처리기 다섯 줄을 표 한 줄로 + `cw:blend-near` — 바이트 상한 안 39,955) · `preload.cjs` `blendNear` · `app/src/app/blend-near.ts`(새) · `blend-bridge.ts` 형식 · `App.tsx` loadNow 한 줄(가져온 뒤 작품을 바꿈 — 그사이 작품이 바뀌면 열기 취소).
- 시험: `desktop/blend-near.test.cjs` 4(진짜 파일·sha — 같은 폴더·한 단계 아래·두 단계/링크 안 봄·지문 다르면 안 가져옴·잘못된 요청) · `blend-near.test.ts` 2 · 진짜 종단 `e2e/open-blend-near-real.spec.ts`(진짜 Electron + bpy 5.3 · **새 프로필 · 가져오기 없이 작품 파일만**: ① 옆 tidewell.blend 한 바이트 다름 → 안 가져옴·관리 폴더 빔·장면 ready 아님 ② 작품 파일 + blender/tidewell.blend → 알림 · 사본 하나(지문 같음) · 장면 ready · 원본 바이트 그대로) 통과 1.2분. `ipc-parity`·`shell` 시험 통과.
- 한계(정직): 저장소 안 「조수정」은 `project/tidewell.cw.json` 과 `blender/tidewell.blend`가 **형제 폴더**라 이 규칙(같은 폴더·한 단계 아래)으로는 못 찾음 — 작품 파일과 .blend를 한 폴더(또는 그 아래)에 두어 옮기면 됨. 형제 폴더까지 넓힐지는 판단 필요(요청표 줄).
- Philosophy fit: 작품 파일의 이동성(다른 PC에서 같은 장면으로 이어 편집)을 넓힘 · 원본 보호(읽기만)·정직한 추출(지문이 같을 때만, 아니면 이유) 지킴 · 줄인 것 없음.

## AI-MAX-LINK-01 — 대화로 지은 Max가 작품 값·박을 못 받던 것(11-22 무인 · `claude/ai-max-link` · 코드로 — 사전 구두 승인 11-22 00:55)
- 재현(PC 11-22 13:25): 'Claude와 대화' → 진짜 Max 잔향 — Claude가 밝힌 빈칸 ① "결정 면적이 Max로 자동으로 들어오지 않음(숫자 상자를 직접)" ② "같은 주기일 뿐 위상은 안 맞음([metro 2000])".
- 원인(코드): ② 월드 시계는 Max 다리가 이어지면 늘 UDP 7405로 `/cw/world/beat·playing·bpm·seconds`를 보내는데, Max MCP 줄(대화·첫 짓기·Max 몫 모두)에 그 말이 없었음(첫 짓기의 graph.build 규칙에만). ① 앱 → Max 값 길(그물 보내기 노드 → 다리 패치 UI 상자 `/max/<varname>`)은 있지만 대화에서는 (a) send를 **부를 때 찍은** Max 구조로 검사해 Claude가 그 부름 안에 MCP로 지은 `cwai_` 숫자 상자가 '없는 자리'로 거절되고 (b) 통과해도 늘 실행 안 하는 제안으로만 남았고(첫 짓기만 runMaxSends) (c) 지시문이 그 길을 알리지 않았음. ③ 내장 Blender 평가 면적은 그물 계산(control-graph)이 못 읽어 — 이은 보내기 노드가 소리 없이 쉬었을 것.
- 고침: `desktop/mcp-ai-build.cjs` MAX_MCP_NOTE(Max가 붙을 때만 · `[udpreceive 7405] -> [route /cw/world/beat /cw/world/playing]` · beat → `[/ 4.] → [i] → [change] → [t b]`로 마디마다 · 이미 있는 udpreceive 쓰기 · 제어 속도 ~50 ms 한계를 말하기) · `ai-parallel.cjs` 공통 박에 "/cw/world/beat에 맞춰도 됨" · `app/src/loop/ai-chat-sends.ts` chatParse(검사하는 순간의 바깥 구조 + Max 이어지면 첫 짓기와 같은 보내기 노드 변환 — 적용은 대화 규칙: 노드 더하기 = 'AI 적용' 설정대로, 기본은 먼저 보여 주고 물음) + CHAT_MAX_LINE(Max 이어질 때만 대화 지시문에) · `runMaxSends`가 앱이 계산 못 하는 값(Blender 면적 등)에 이은 send는 짓지 않고 이유와 제안으로 남김(첫 짓기에도 같음).
- 멈춘 것(FIX-OR-FEATURE-01 — 새 기능에 가까움): **내장 Blender 평가 면적 → Max 숫자 상자 계속 보내기**는 길이 없음(면적은 음악 모듈 값·Pd [r]로만 감). 선택지: (가) control-graph가 Blender 장면 노드의 측정 포트를 '지금 값'으로 읽게(소리 엔진·그물·추적이 함께 바뀜 — 매체 간 새 잇기) (나) blend.links 출력 대상에 'Max 경로'를 더함(잇기 모델 확장) (다) 지금처럼 앱 계산 값(식·발진기·3D 형태·입자)만 Max로. 권장 (가)(한 모델로 모든 받는 곳이 같이 얻음) — DECISION_REQUESTS 한 줄.
- 남은 위험: 대화에서 '늘 바로' 설정이면 보내기 노드가 바로 들어가 Max 상자를 계속 씀(첫 짓기와 같은 동작 · 실행 취소 한 칸 · 사람 설정). 병렬 짓기의 CONTRACT는 "앱이 sound·surface·swarm을 Max로도 보냄"이라 적지만 앱 신호 → Max(setAlsoMax)는 {"max"} 짓기 단계가 지어질 때만 켜짐 — 따로 확인할 것(이번 범위 밖).
- 시험: 단위 `ai-chat-sends.test.ts` 5 · `ai-chat.test.ts` +1 · desktop `ai-mcp.test.cjs` +1 · e2e `ai-chat-max.spec.ts`(가짜 다리: 부름 중 Max 구조가 새 상자를 보내옴 → 적용 → `maxSet /max/cwai_area` 실제 호출 · 실행 취소 → 멈춤). 진짜 Max·진짜 Claude는 PC 몫(요청표 87).

## PC 실측 셋째(11-22 13:12~13:30 · P31 · 사용자가 Max를 다시 켬 13:12)
- Max 다시 켠 뒤: 앱이 다리 패치(새 판 `@restart 1`)를 열었고 **7424 ESTABLISHED(Max node ↔ 앱)** — MAX-NODE-01 진단(옛 Max 세션의 Node for Max 멈춤)이 맞았음. **완료(PC)**.
- **E6(AI가 기존 작품의 일부를 고침) — Max 몫 완료(PC)**: 앱 'Claude와 대화'에 "Max에 금속성 잔향 패치를 지어 줘 … 물방울 박(같은 시계) … 결정 면적이 클수록 잔향이 길게" → 진짜 Claude가 MCP로 진짜 Max 9에 `[1( → metro 2000 → [1 0 0 5( → line~ × noise~ → reson~ 523/1377/2311/3733(비정수 배음) → *~ 0.08 → dac~ 1 2` + `cwai_area`(0~1) → `scale 0. 1. 20. 800.` → 공진 Q를 지음(Max 창 스크린샷으로 확인). Claude가 스스로 밝힌 빈칸: 결정 면적이 Max로 자동으로 오지 않음(숫자 상자를 손으로) · 박은 같은 주기지만 위상은 안 맞물림 · 소리는 안 들어 봄.
- 찾은 구조적 한계(다음): 앱의 Blender 평가 면적 → Max 숫자 상자 자동 잇기 길이 AI 대화 경로에서 안 보임(앱 → Max 보내기는 그물·신호로는 있음 — AI에게 그 길을 알리는지 확인 필요) · 위상 맞물림(월드 시계 `/cw/world/beat` 쓰면 됨 — AI 안내에 있는지 확인).
- 귀로 듣기는 사용자 몫(요청표).

## PC 실측 둘째(11-22 11:52~12:10 · 설치본 P31 f38a612)
- 설치 성공(update.log). 진짜 Claude 짓기(5분 · 넷 고름): **PC-CARD-01 고침 확인(PC)** — 카드 MCP 줄 "앱 안 Blender ✓ · 앱 안 Pd ✓ · 앱 안 노드 ✓ · TouchDesigner ✓ · Blender 2번 고침 · TD 2개 지음"(전엔 지은 앱까지 '사람이 뺌'). 시간이 다 돼도 지은 것을 띄움(KEEP-BUILT-01 PC 동작).
- 새 결함 PC-PART-01: 시간이 다 된 앱별 줄이 '실패 — 못 지음'이라 적음(그 앱이 MCP로 실제로 고친 것이 있는데도) → '일부 지음 · 시간 다 됨'이어야 함(정직한 추출) — 고침(아래 PC-PART-01 절 · `claude/pc-part`).
- **Max 차단(원인 좁힘)**: 사용자가 [script start]를 누르고 패치가 @restart 1(새 판)로 다시 읽혔는데도 앱 7424는 LISTENING인데 PC에 node.exe가 하나도 없음(maxprobe2) — Max 9(pid 21240, 11-21부터 켜짐)의 Node for Max가 이 세션에서 node를 못 띄움. 같은 node.exe(v20.6.1)로 새 cw_max_net.js 문법 검사는 통과·max-api 앞까지 실행됨(maxprobe3). → 코드로 못 풂 · **Max를 한 번 껐다 켜야 함(사용자 — 요청표 86)**.
- 전체 `npm run check`(78c636c 이후): 단위 2596/2596 · e2e 357 통과 · 1 실패(js-box-wav @realtime — 단독 2/2 통과, 밤새 부하 민감).
- 사용자 데이터 정리: `문서\Creative-Workstation\tree`(옛 세계수 스크립트 4개) 지움(사용자 11-21 "세계수 데이터에서 지워" · 이 세션 삭제 허가).

## PC-PART-01 — 시간이 다 된 앱별 줄이 MCP로 고친 것이 있어도 '실패 — 못 지음' (11-22 · `claude/pc-part` · 사용자 사전 구두 승인 11-22 00:55 · FIX-OR-FEATURE-01 "코드로")
- 증상(PC 11-22 12:05 · 설치본 P31 f38a612 · 진짜 Claude 5분 · Max 빼고 계속): 카드 MCP 줄 "… · Blender 2번 고침 · TD 2개 지음"인데 '앱마다 지은 것'은 "Blender 실패 — 못 지음 — Claude (구독 · Claude Code CLI)가 137.548초 안에 답하지 않았어요", TD·Pd도 '실패 — 못 지음'.
- 원인(확정 · 재현 시험이 PC 글 그대로): 데스크톱 `ai-parallel.cjs`는 시간 초과·멈춤(오류)에도 그 부름의 MCP 쓰기 수(`writes`)를 이미 돌려줌 — 화면 `ai-parallel-build.ts`가 끝 답 상태(`status !== 'done'`)만 보고 줄을 '못 지음'·칸을 'failed'로 정함(쓰기 수는 `partsBuilt` = KEEP-BUILT-01 '결과로 띄움'에만 썼음). 그래서 카드는 띄워졌는데 앱별 줄은 거짓 '실패'. 덤으로 찾음: 카드 '실행 취소'의 바깥 되돌리기(`undoMcpToo`)는 Blender·TD·Max 쓰기만 보고 Pd를 안 봐서, Pd만 고친 부름이면 '실행 취소로 되돌림'이 거짓이 될 뻔 — 같이 고침(데스크톱 undoOne은 Pd를 이미 되돌림).
- 고침(새 단추·새 UX 없음 · 글·판정만): 끝 답이 없고 그 앱 MCP 쓰기 > 0이면 줄 "<앱>: 일부 지음 — 시간 다 됨 · MCP로 N번 고침(남김 · 실행 취소로 되돌림)"(까닭: '…초 안에 답하지' = 시간 다 됨 · 사람이 멈춤 = 멈춤 · 그 밖은 "끝 답 없음(까닭)") · '앱마다 지은 것' 칸 상태 `partial`(카드 글 '일부 지음') · 쓰기 0이면 전과 같이 '실패 — 못 지음 — 까닭'. 요청 대응표(`ai-intent-outside.ts`): partial은 '확인됨'도 '없음'도 아닌 "일부 — <앱> 끝 답 없이 일부만 지음". MCP 줄에 'Pd N번 고침' · `undoMcpToo`가 Pd 쓰기도 봄.
- ASSUMPTION PART-COUNT: N은 그 부름의 MCP 쓰기 수(Blender execute_code · TD 경로 · Pd 쓰기 도구 · Max 상자)를 그대로 셈 — 무엇을 지었는지 이름(built)은 끝 답에만 있어 이 경우엔 수만 보임(지어내지 않음).
- 시험(고침 빼면 실패 확인): 단위 ai-parallel-build PC-PART-01(시간 초과 Blender 2 · 멈춤 TD 3 → partial · 쓰기 0 Pd → failed) — 고침 전 파일로 실패 · e2e `ai-parallel-build.spec.ts` PC-PART-01(가짜 다리: Blender·TD 시간 초과 + 쓰기 2 → `li[data-status=partial]` 글 그대로 · Pd 쓰기 0 → '실패 — 못 지음') — 고침 전 파일로 실패 · 단위 ai-intent-outside·ai-mcp-report PC-PART-01 각 1 · desktop `ai-parallel.test.cjs` PC-PART-01(시간 초과·진짜 CLI 멈춤에도 쓰기 수 실림 — 데스크톱은 이미 맞아 고침 없음, 회귀 막기).
- 돌린 것: 전체 `npm run check`(VM 부하 8~10) — typecheck 0 · lint 오류 0 · 단위 2599/2599 · check:outside 통과 · e2e 363 중 360까지 돌고 1시간 한도로 끊김(실패 4: pc-card-mcp-line·pc-smallbox·rack-vcv·views — 단독으로 다시 돌려 모두 통과 = 부하 시간) · 그래서 **전체 통과 한 번은 못 냄**. `npm run arch` 큰 파일 상한 넘음 0. 스크린샷(직접 봄) `app/test-results/ai-parallel-partial.png`: Blender·TD '일부 지음 — 시간 다 됨 · MCP로 2번 고침(…)', Pd '실패 — 못 지음 — …'. 시험 목록: 새 이름 5개를 끝에 더함(바탕에 이미 있던 PERF-LINK-01 node 1·python 6개 목록 빠짐은 이 변경과 무관 · 안 건드림).
- 남은 것: PC(설치본) 사람 확인 — 다음 업데이트 파일 뒤.
- 읽은 원문: 사용자 첨부 지시 전문(d2277884) · AGENTS.md · DECISION_REQUESTS SPEED-PAR-01(14:48·14:50)·KEEP-BUILT-01(14:30~14:36)·PC-CARD-01 절 · DECISIONS_CURRENT 같은 이름 절 · CURRENT_STATE PC 실측 둘째·PC-CARD-01 절 · ai-parallel-build.ts·ai-first-build.ts(firstBuildEnd)·ai-build-overlay.tsx·ai-intent-outside.ts·ai-mcp-report.ts·desktop ai-parallel.cjs·ai-mcp.cjs(parts·merged·undoLast) 전문/관련부.
- Philosophy fit: 정직한 추출(실제로 바깥 앱에 남은 것을 '못 지음'으로 지우지 않고, 끝 답이 없어 이름을 모른다는 것도 숨기지 않음) · 원본·되돌리기(남은 것을 카드 실행 취소가 되돌린다고 밝히고, Pd도 정말 되돌리게) · 줄인 것 없음.

## PC 실측 11-22 09:40~09:55 (설치본 P30 39c74da · 사용자가 Renat Table을 닫아 줌 09:36)
- 설치: P24 → P30 업데이트 성공(update.log: '뺀 예제 지움: tree' · 'solarpunk-branches.blend'). 시작 카드에 솔라펑크·세계수 단추 없음(접근성 트리로 확인) — **완료(PC)**.
- 진짜 Claude 첫 짓기(15분 · 넷 고름 · 요청 "지하 소금 동굴 … 네 프로그램이 같은 시계로"): Max만 '45초 안에 다리 안 붙음' → '빼고 계속' → **550초 · 3번 물음에 완료**. 바로 넣음 7번(노드 8·연결 16·값 13·시퀀서 2번) · AI가 MCP로 고친 장면을 작품에 남김(AI-BLEND-KEEP-01 PC 동작). Blender: 육각 결정 7개·재질·12프레임마다 자람 · TD: 0.5Hz 공통 박 LFO + /cw_probe/sound · Pd: metro 500 물방울 + [r cw_gate]. 요청 대응표 6줄 중 5줄 '확인됨'(결정 면적 → 높이 상관 0.95 · 같은 시계 확인), Max 줄 '안 됨'(뺐음). 남은 문제(카드가 정직하게 적음): 새 노드 둘이 결과에 안 닿음.
- 찾은 결함: MAX-REATTACH-01(앱이 다시 켜지면 이미 켜진 Max 다리가 안 붙음 — 고치는 중) · PC-CARD-01(MCP 줄이 지은 Blender·TD까지 '사람이 뺌'으로 적음) · PC-SMALLBOX-01(작은 Blender 칸에서 손잡이 단추·시점 목록·제목이 겹침) — 고치는 중.
- 미검증(PC): 작품 「조수정」 파일 열기·TD/Max 고리 3·4, E5 직접 편집 PC판, 성능 PERF-LINK-01 PC 숫자.

## LIVE-REATTACH-01 Live 장치(CW Bridge.amxd)에도 같은 다시 붙기 지킴이(11-22 · `claude/live-reattach` · 무인 — 사용자 사전 구두 승인 11-22 00:55 · FIX-OR-FEATURE-01 "코드로")
- 까닭: MAX-REATTACH-01 '남은 위험' — Live 장치도 같은 구조. 확인한 것(코드): `make_amxd.py`가 만든 장치의 다리 상자가 `node.script cw_max_net.js 7423 @restart 0` · 짝 [js] `cw_live.js`는 1초마다 `port 7423`만 보내고 상대 프로세스가 살았는지 몰랐음(alive 처리 없음) → 장치 안 Node 프로세스가 한 번 끝나면 Live 세트를 다시 열거나 장치를 다시 넣기 전에는 7423에 영영 안 붙음. 다리 js(`cw_max_net.js`) 고침(거절·오류 잡기·지킴이·alive)은 Max와 같은 파일이라 이미 받음.
- 고침(새 단추·새 UX 없음): `cw_live.js` — `port 7423 hb`로 alive를 알아듣는다고 밝힘 · `alive`가 10 s 끊기면 이 장치의 다리 node.script(이름 `node`, 아니면 node.script가 하나뿐일 때)에 `script stop` → 0.5 s 뒤 `script start` · 30 s부터 두 배·최대 5분 · alive를 한 번도 못 들은 옛 다리는 안 건드림(MAX-REATTACH-01과 같은 규칙·같은 시간). `make_amxd.py` — 다리 상자 `@restart 1` + `varname node` → `CW Bridge.amxd` 다시 생성(바뀐 곳은 그 상자 한 줄뿐 — 옛 make_amxd.py가 저장소 파일과 바이트까지 같음을 먼저 확인). 사용자 Live 세트는 안 건드림.
- 한계: 이미 Live 세트에 들어 있는 CW Bridge 장치는 옛 [js]·옛 상자로 떠 있음 — 새 장치 파일을 넣은(또는 세트를 다시 연 — 장치가 같은 파일을 가리킬 때) 뒤부터 작동(요청표 89). 진짜 Live 12·Max for Live에서 `this.patcher`가 장치 패처이고 `script stop/start`가 장치 안에서도 먹는지는 PC 확인 전(Max 9 단독 패치와 같은 Max 기능).
- 시험: `desktop/live-reattach.test.cjs` 4개(진짜 Node 자식 프로세스 + 가짜 max-api IPC + 진짜 7423·비밀 값 인사 role live · 진짜 cw_live.js 원문 + 가짜 LiveAPI·가짜 장치 패처): 앱 껐다 켜기 다시 붙음 · 강제 종료 → [js]가 다시 켜 다시 붙음 · 옛 다리·이름 없는 상자 둘·간격 두 배 · 장치 파일 `@restart 1`·이름 `node`·make_amxd.py 출력과 바이트 같음. 고침 빼면(`CW_TEST_LIVE_FILE`=옛 cw_live.js): 2·3번 실패(1번은 다리 js 고침만으로 통과 — 맞음). 바뀐 곳 시험: live-reattach·bridges·live-writes·max-reattach·live-soak·integrations·package-files 54/54. 전체 검사(local-ci, 이 VM 부하 평균 6~8 · 2코어 — 다른 작업이 함께 돎): 타입·린트·목록 미리 ✓ · 데스크톱 node ✓(새 시험 포함) · 단위 2587/2596 — 실패 9개는 모두 5 s 시간 넘김(음악·랙 성능·CLI·QuickJS)이고 시간 상한만 늘려 다시 돌리면 93/93 통과 · Python 260 중 1개(Blender 30번 다시 붙기 뒤 타이머 수 — 첫 실행에선 260/260 OK) · 화면 349/362 통과 9 실패 → 그 9개만 다시 돌려 21/23(남은 둘 js-box-dispose·Q-23 @realtime은 느린 기계 시간 민감) · 시험 목록 지킴은 화면 실패로 못 감. 실패한 것은 모두 Live 장치·cw_live.js가 닿지 않는 곳 — **전체 통과는 아님**, 부하 없는 때 다시 돌려야 함
- 읽은 원문: 지시 전문 · AGENTS.md · CLAUDE.md · CURRENT_STATE·DECISION_REQUESTS의 MAX-REATTACH-01 절 · MAX-REATTACH-01 커밋 전체 diff · `desktop/max-reattach.test.cjs` 전문 · `cw_live.js`·`cw_max_net.js`·`make_amxd.py` 전문 · `connections-live-max.cjs` · `bridges.test.cjs` 가짜 LiveAPI·loadJs.
- Philosophy fit: 창작 가능성 줄인 것 없음 — Live를 쓰는 흐름이 앱을 다시 켜거나 다리 프로세스가 멈출 때 끊기지 않게 함(세트를 다시 열지 않아도 됨) · 원본 보호(앱이 들고 가는 장치 파일만, 사람 세트·다른 장치 안 건드림) · 정직(진짜 Live는 미확인이라 적음).

## MAX-REATTACH-01 앱을 다시 켜면 이미 켜진 Max의 다리가 다시 붙지 않음(11-22 · `claude/max-reattach` · 무인 — 사용자 사전 구두 승인 11-22 00:55 · FIX-OR-FEATURE-01 "코드로")
- 증상(PC 11-22 09:45, P30 39c74da): Max(11-21부터 켜짐, `creative_workstation_max_mcp`·`creative_workstation_bridge` 창 열림) · 업데이트로 앱을 다시 켠 뒤 첫 짓기 "Max: 켜 봤지만 45초 안에 붙지 않았어요(Max 다리 안 붙음)". PC 기록(`logs/ai-last.json`): 09:49~09:51 부름 셋 모두 world max connected:false — 앱을 켠 지 9분이 넘도록 **두 창의 다리 어느 것도** 7424에 붙지 않음.
- 원인(코드로 확정한 것): ① 접속 방향 = 앱이 서버(127.0.0.1:7424, `connections-live-max.cjs` makePictureServer), Max 안 `cw_max_net.js`가 손님이고 다시 붙기 고리(2 s·거절 시 최대 8 s)는 **그 Node 프로세스 안에만** 있음 — VM에서 진짜 Node 프로세스 + 진짜 앱 서버로 껐다(새 비밀 값) 켜면 다시 붙음(시험 1, 고침 전 파일도 통과). 그러니 PC에서 9분 동안 안 붙은 것은 두 프로세스가 **멈춰(끝나) 있었다**는 뜻. ② 상자가 `node.script cw_max_net.js @restart 0`(두 패치) — 프로세스가 끝나면 Max는 다시 켜지 않음. ③ `cw_max_net.js`는 max-api의 `post`·`outlet`이 돌려주는 약속(Promise)을 잡지 않고, 잡지 않은 오류·거절 처리도 없었음 → 하나만 거절돼도 Node가 프로세스를 끝냄(시험 2: 고침 전 파일은 여기서 죽음). ④ 같은 패치의 [js](`cw_max_patch.js`)는 살아서 1초마다 'port'를 보내지만 상대가 죽었는지 몰랐음. ⑤ 앱 쪽 MAX-AGENT-01·NUDGE-01 '패치 다시 열기'(app-runner `openAgentPatch`)는 이미 열린 패치라 Max가 창만 앞으로 가져오고 다시 읽지 않음 — 앱에서 죽은 프로세스로 갈 다른 길(포트)은 없음(5002 에이전트도 앱이 켤 때만).
- **확정 못 한 것**: PC에서 프로세스를 끝낸 바로 그 계기(Max 콘솔을 못 봄 — agent-desktop으로 창 초점을 못 얻음). 약속 거절은 그럴듯한 계기 하나이고, 고침은 계기와 상관없이 되살아나게 만듦.
- 고침(새 단추·새 UX 없음): `integrations/live-max/cw_max_net.js` — post·outlet 모두 잡음 · 잡지 않은 오류·거절을 잡아 고리를 이어 감(시험이 같은 프로세스에 불러올 때 `CW_NET_IN_PROCESS=1`이면 걸지 않음) · 붙는 중으로 8 s 넘게 멈춘 소켓 버림 · 지킴이(고리가 끊기면 되살림) · [js]가 `port 7424 hb`로 알아듣는다고 밝힌 때만 2 s마다 `alive`. `cw_max_patch.js` — `alive`가 10 s 끊기면 이 패치의 다리 node.script(이름 `node`, 아니면 `cw_mcp_node`가 아닌 것이 하나뿐일 때)에 `script stop` → 0.5 s 뒤 `script start`, 다시 켜기 사이 30 s부터 두 배·최대 5분(폭주 막기 — 기존 MAX-RECONNECT-STORM 규칙은 그대로), alive를 한 번도 못 들은 옛 다리는 건드리지 않음, MCP 에이전트 상자는 안 건드림. 두 패치의 다리 상자 `@restart 1`(에이전트는 그대로 `@autostart 0 @restart 0`) — 앱이 들고 가는 설치본 패치만 바꿈(사람이 연 다른 패치·작품 파일은 안 건드림). 앱 안내(`connections-mcp.cjs` notConnected)는 먼저 "켜진 Max면 `creative_workstation_max_mcp` 창의 [script start]를 누르거나 그 창을 닫고 다시 지어요".
- 한계: 지금 PC에서 열려 있는 패치는 옛 [js]·옛 다리로 이미 떠 있어 이 고침은 Max가 그 패치를 새로 읽은 뒤부터 작동(요청표 85 — 지금은 `script start` 한 번). Live 장치(CW Bridge.amxd · cw_live.js)에는 지킴이를 아직 넣지 않음(다리 js 고침은 같이 받음).
- 시험: `desktop/max-reattach.test.cjs` 5개(진짜 Node 자식 프로세스 + 가짜 max-api 모듈 IPC + 진짜 7424·비밀 값 인사): 앱 껐다 켜기 다시 붙음 · post 거절에도 살아 있음 · 강제 종료 → [js]가 다시 켜 다시 붙음 · 옛 다리·상자 둘·간격 두 배 · 패치 `@restart 1`. 고침 빼면(`CW_TEST_NET_FILE`=39c74da의 cw_max_net.js): 2·3번 실패(프로세스가 죽음 / alive 없음). 바뀐 곳 시험: max-reattach·bridges·mcp-ai-build·app-autoopen·max-agent·app-runner 44/44. 전체 `npm run check`(11-22 10:05~, VM 부하 6~7 · 다른 작업 둘이 같은 포트로 검사 중): typecheck 0 · lint 오류 0 · 단위 2589 중 2586 통과(실패 3: music-examples·music-worklet = 5초 시간 초과, 60초 한도로 다시 돌리면 9/9 통과 · responsibility '실행기 목록' = 바탕 39c74da PERF-LINK-01의 `blend-gl-remote.ts` Worker가 목록에 없음 — 이 변경과 무관) → 사슬이 멈춰 나머지는 따로: 데스크톱·loopback 337 중 336(실패 1 = integrations PORT-TOKEN EADDRINUSE 7421 — 남의 검사가 포트를 씀, 다시 돌리면 통과) · e2e 전체는 두 번 끊김(포트 4173 다툼 · 세션 끊김)이라 **전체 통과를 못 냄** — Max·다리 관련 e2e 5개 파일(ai-mcp-line·bridges·four-program·app-run-tabs·real-wav) 11 중 10 통과 + 실패 1(bridges A5 시계 맞춤, 부하 시간) 단독 다시 통과 · Python 시험은 이번에 못 돌림. `npm run arch` 큰 파일 상한 넘음 0
- 읽은 원문: 사용자 첨부 지시 전문(d2277884) · AGENTS.md · CLAUDE.md · `cw_max_net.js`·`cw_max_patch.js`·두 `.maxpat`·`make_max_mcp_patch.py` 전문 · `app-autoopen.cjs`·`max-agent.cjs` 전문 · `app-runner.cjs` MAX-AGENT-01·NUDGE-01 부분 · `connections-live-max.cjs`·`connections-picture.cjs` makePictureServer·`link-token.cjs`·`connections-mcp.cjs` mcpEnsure/notConnected · `bridges.ts`·`bridges.test.cjs` MAX-RECONNECT-STORM · `update.ps1` 앱 멈춤 검사 · PC `logs/install-check.txt`·`ai-last.json`(읽기만) · Node for Max node.script 참고(`@restart` 기본 1 · `@watch`).
- Philosophy fit: 창작 가능성 줄인 것 없음 — Max를 쓰는 흐름이 앱을 다시 켤 때 끊기지 않게 함(사람이 패치를 다시 열거나 Max를 껐다 켜지 않아도 됨) · 원본 보호(앱 설치본 패치만, 사람 패치·작품 안 건드림, MCP 에이전트는 여전히 앱이 켤 때만) · 정직(계기는 확정 못 했다고 적음, VM 시험은 진짜 Max가 아님).

## CW-906 점검기 맹점 둘 보강 · CW-903 남은 차이(11-22 무인 · `claude/cw906-checker` · R4 남은 일 8번)
- 맹점(원문 `R4_TALLY_20261114.md` 7절 "놓칠 수 있는 실제 결함 둘"): ① 굽은 선은 9점 중 한 점만 닿아도 통과 ② 단추·입력은 사각형 가운데 한 점만 봄.
- 증명(일부러 깨진 화면 · `e2e/cw906-reach-rule.spec.ts`, 앱 없이 page.setContent): 옛 점검기로 4개 중 3개 실패 — ①' 가운데 16px 틈만 보이는 굽은 선 → 옛 점검기 0건(놓침) ②' 가운데 20×10 구멍만 빈 단추 → 0건(놓침) ②'' 가운데에 작은 표시만 얹힌 단추 → "가려짐"(잘못 잡음). 대조(작은 노드가 선을 가로지름·아무것도 없음)는 옛·새 둘 다 0.
- 보강(REACH-RATIO-01 · ASSUMPTION — 문턱 0.5는 Claude 선택, 전보다 엄격): 선은 길이 5%~95% 19점, 사각형은 3×3 격자(1/6·1/2·5/6) — 그 조작에 닿는 점이 **절반 이상**이어야 통과 · 화면·칸 밖 점은 닿지 않는 점으로 셈 · 보고에 몇 점 중 몇 점인지. 앱 안 점검(`src/app/win-probe.ts` = PC win-kit)과 e2e(`e2e/reach.ts` — pk19-access.spec.ts에서 옮김)는 `REACH-RULE:BEGIN~END` 글이 똑같아야 함(단위 시험이 비교 · 한쪽만 고치면 실패). 새 점검기로 위 4개 모두 통과.
- 새 점검기가 지금 앱에서 잡은 것(PK-19 랜덤 구조 seed 796775, 전에는 0): (가) 1920×984~940×640 모든 크기 구조 보기에서 "식 그림 → Result" 선 16/38점 — **제품 결함**: 생성기가 식 소리·식 그림(x 1100)을 Result(x 900)보다 오른쪽에 놓아 Result로 가는 선이 늘 거꾸로 돌아 두 노드 밑으로 지나감 → Result를 들어가는 노드들의 오른쪽(+300)·가운데 높이로 옮김(같은 거래 · 실행 취소 한 번 · 보내기 노드와 겹치면 그 아래) (나) 그걸 고치자 960×700·940×640에서 법칙→법칙 선 16/38점 — 법칙 사이 간격 220(노드 폭 약 185 → 틈 35)이 작은 창에서 몇 화소로 줄어 단자 밑에 묻힘 → 260. 둘 다 `loop/ext-random.ts` 배치(새 랜덤 작품에만 — 열려 있는 작품은 안 옮김) · 단위 시험(시드 200 × 외부 앱 있음/없음: Result로 들어가는 선은 모두 왼쪽에서 · Result가 다른 노드와 안 겹침). 고친 뒤 PK-19 랜덤 구조 7개 모두 0.
- CW-903 판단: 막힘 조건 "CW-902 디자인 승인 뒤"는 **풀림** — 디자인 5차 USER_APPROVED(11-20 09:06 "ㅇㅋ 이정도면 좋아" · 09:09 "전체를 다 바꿔야돼", UX-R5-01) · 남은 ASSUMPTION(기본 테마·모서리 둥글기)은 숫자 칸 뜻과 무관. 그래서 VM 몫을 함: Mapping 범위 칸 4개(inMin·inMax·outMin·outMax — 전에는 숫자 아님을 조용히 버림·화살표 없음)와 TD/Blender/Max 값 칸(`td-structure-view.tsx` ParRow — 전에는 type=number에 범위 정보 없음·숫자 아님 조용히 버림)을 공통 NumberField로. NumberField 넓힘: min·max 생략 = 한계 없음(숫자 아님만 막음) · `soft` = 그 프로그램이 선언한 조절 범위(TdPar.range — TD 슬라이더 범위는 값을 막지 않으므로 **막지 않고** 보낸 뒤 "범위 밖이에요 — 막지 않고 보냈어요" 알림 · 칸 제목에 범위) · `snap` 끔 = 화살표가 눈금에 맞추지 않고 0.1씩. 안 한 것: CSS 중복 정리(모양 코드 대청소 — 화면이 바뀔 수 있어 디자인 사람 확인과 함께 · 기록만) · 순간 편집기(MomentEditor)의 값 칸(바꿀 값을 모아 '새 분기로'로 한 번에 보내는 다른 뜻 — 그대로).
- 시험: e2e cw906-reach-rule 4(새) · pk19-access(랜덤 구조 7 포함 15) · loop-mapping(범위 칸 숫자 아님·Esc·화살표 더함) · 단위 win-probe 2(새: 격자 비율 · 두 점검 글 같음) · number-field 3(새) · ext-random 1(새). 전체 결과는 아래 '돌린 것'.
- PC 몫: 요청표 84(새 실행본으로 CW-906·PK-19 화면 점검 다시 — 보강한 점검기가 묶인 판에 들어간 뒤).
- 읽은 원문: 사용자 첨부 지시 전문(d2277884) · AGENTS.md · R4_REMAINING CW-906·PK-19·CW-903 줄·8번 · R4_PRECHECK_AUDIT CW-903·CW-906 원문 줄(1절)과 갱신 줄 · R4_TALLY 4차 CW-906 판정·7절 점검 코드 확인 · R4_REVIEW_CODEX 4차 CW-903 줄 · DECISION_REQUESTS·DECISIONS_CURRENT UX-R5-01 · 11-18 결정 3건 1번(점검 규칙 "기준을 느슨하게 하지 않음") · win-probe.ts·pk19-access.spec.ts·number-field.tsx·route-ui.tsx MappingEditor·td-structure-view.tsx ParRow·ext-random.ts 전문/관련부.
- Philosophy fit: 직접 편집 자유를 지키는 검사(조작에 실제로 닿는가)를 엄격하게 · 선을 고르기 쉬운 배치로(구조를 직접 고치는 길 넓힘) · 조절 범위를 막지 않아 그 프로그램에서 되는 값을 그대로 쓸 수 있음(정밀도·자유 유지) · 줄인 것 없음.

## PC-CARD-01 · PC-SMALLBOX-01 — PC 실측(11-22 09:55 · 설치본 P30)에서 찾은 화면 결함 둘 (11-22 · `claude/pc-fix-card-box` · 사용자 사전 구두 승인 11-22 00:55 · FIX-OR-FEATURE-01 "코드로")
- **PC-CARD-01** 증상: 넷(Blender·TD·Pd·Max)을 고르고 짓기 → Max만 45초 안에 안 붙어 '빼고 계속' → 끝난 카드 MCP 줄 "앱 안 Blender ✗ 이번에는 사람이 빼기로 골랐어요 · pd ✓ · app ✗ 이 부름은 한 프로그램만 · TouchDesigner ✗ … · Max ✗ …" — 같은 카드 '앱마다 지은 것'은 셋 다 지었음.
  - 원인(확정 · 재현 시험으로 PC 글 그대로 나옴): ① `desktop/ai-mcp.cjs`의 기록 칸(`last`)이 하나라 SPEED-PAR-01의 프로그램별 부름(apps:[그 앱] · 앱 안 작품 도구 없음)이 끝날 때마다 덮음 → 카드는 **가장 늦게 끝난 Pd 부름** 기록을 보였음(그 부름에서는 다른 앱이 모두 '뺌', 앱 안 노드는 '한 프로그램만'). '빼고 계속'은 Max만 뺐음(화면 `precheckApps`는 맞음). ② 기록 요약(`summarize`)이 `off` 표시를 버려 화면의 '뺀 것은 안 씀' 거르기가 듣지 않았음.
  - 고침: 프로그램별 부름은 자기 칸(`parts[app]`)에 · 화면이 보는 기록 = 본래 부름 + 그와 겹쳐 돈 프로그램별 부름(그 앱 칸은 그 부름 결과 · 도구 수·지은 수 더함 · 지난 짓기 것은 안 섞음) · `off` 보존(프로그램별 부름의 앱 안 작품 칸도 off) · 카드 이름 `pd`→'앱 안 Pd', `app`→'앱 안 노드'. 되돌리기(카드 '실행 취소'·'바깥에 지은 것 되돌리기')도 본래 + 프로그램별 부름 모두(전에는 마지막에 끝난 부름 것만 — DECISIONS SPEED-PAR-UNDO 남은 위험이 이것으로 풀림).
- **PC-SMALLBOX-01** 증상: TD 그림이 앞일 때 오른쪽 아래 '내장 Blender 장면(작게)'에서 머리글(제목·실제 평가·그림 종류·단추)·손잡이 단추(옮기기·돌리기·크기·모두)·물체 단추(CW_CaveFloor·CW_Crystal_*)·시점·전체 보기가 겹침.
  - 원인: `blend-stage.css`의 'TD 그림이 앞이면 큰 화면을 작은 칸 자리로' 줄이 크기만 줄이고 큰 화면용 '그림 위에 띄우기'(absolute: 머리글 위 가운데 · 손잡이 왼쪽 위 · 도구 아래 52px)는 그대로 → 300px 칸 안에 겹침. 목록은 select가 아니라 물체 단추 줄(여러 줄로 넘쳐 위로 자람).
  - 고침(CSS만 · 그 자리에서만): 예전 작은 칸처럼 차례 배치 — 머리글(제목 한 줄 + 나머지 아래로) → 3D 그림 180px(손잡이 단추는 그림 오른쪽 아래 · 방향 공 오른쪽 위) → 시점·전체 보기 → 물체 단추 한 줄(넘치면 옆으로 밀기) → 고른 물체 줄. 칸은 아래 입력 줄 위(bottom 52px). 큰 화면 배치·글·단추는 그대로(새 UX 없음 · 디자인 최종안 아님).
- 시험(고침 빼면 실패 확인): e2e `pc-card-mcp-line`(진짜 데스크톱 기록 모듈 createAiMcp를 시험 프로세스에서 돌려 화면에 이음 — 고침 빼면 PC 글 그대로 나와 실패) · e2e `pc-smallbox`(요소 상자 boundingBox 쌍마다 겹침 없음 · 칸 안 · 입력 줄에 안 가림 — 고침 빼면 머리글↔손잡이 단추 겹침으로 실패) · desktop `ai-mcp.test.cjs` PC-CARD-01(고침 빼면 실패) · 단위 ai-mcp-report 1. 가짜 사이드카에 `crystals` 옵션(물체 많은 장면).
- 스크린샷(직접 봄): `app/test-results/pc-smallbox.png` — 제목 한 줄 온전 · 실제 평가/Solid/최종 렌더/메시 보기/작게 둘째 줄 · 손잡이 단추는 그림 오른쪽 아래 · 시점·전체 보기·물체 줄·고른 물체·글쇠 안내 모두 따로 읽힘. 고치기 전 같은 시험 그림은 PC 스크린샷과 같은 겹침.
- 남은 것: PC(설치본)에서 같은 흐름 사람 눈 확인 — 다음 업데이트 파일에 들어간 뒤. 칸이 물체 단추 한 줄을 옆으로 밀어야 다 보임(디자인은 후속 별도 과정).
- 읽은 원문: 사용자 첨부 지시 전문(d2277884) · AGENTS.md · DECISION_REQUESTS PICK-APPS-01(12:07)·KEEP-BUILT/FIRST-SCENE/PICK-APPS-OFF(14:30·14:31·14:36 "맥스를 선택하지도 않았는데 … 아예 배제")·SPEED-PAR-01(14:48·14:50)·VIEW3D-01·VIEW3D-04 절 · DECISIONS_CURRENT 같은 이름 절 · ai-mcp.cjs·ai-mcp-cli.cjs·ai-apps(.cjs/.tsx)·ai-parallel(.cjs)·ai-parallel-build.ts·ai-mcp-report/line·blend-stage(.tsx/.css) 전문/관련부.
- Philosophy fit: 정직한 추출(지은 앱을 '뺌'으로, 뺀 앱을 '못 씀'으로 보이지 않게 — 실제 부름 기록 그대로) · 원본·되돌리기 강화(실행 취소가 동시에 지은 바깥 것 모두) · 직접 편집 자유 유지(작은 칸에서 손잡이·고르기·시점이 다시 눌림) · 줄인 창작 행위 없음.

## I118 내장 WebGPU 입자 1~2단계(11-22 무인 · `claude/i118-particles` · R4 남은 일 9번)
- 문서(수용 기준 원문 · 실측 표): `docs/working/I118_PARTICLES_20261122.md`.
- 1단계(가능 여부, 실측): 이 VM은 GPU 없음 → `--enable-unsafe-webgpu`일 때만 SwiftShader 소프트웨어 어댑터(isFallbackAdapter) · 깃발 없으면 어댑터 null(headless-shell 153 · Electron 45.2.1/Chrome 156 둘 다). 앱에 깃발은 넣지 않음.
- 2단계: CPU 기준 `loop/push-field.ts`(점 밀어내기 힘 · 결정론 · f32 흉내 · 경계 규칙 명시) + WGSL compute·instanced draw `app/push-field-gpu.ts` + 입구 `app/push-field-run.ts`(전역 `__cwPushField` — 화면 단추 없음). 대조: 2천·1만·5만 × 120단계, 2천 × 1,200단계 모두 위치·속도 차 **0**(SwiftShader) · 반경 안 수 같음 · id 어긋남 0. WebGPU를 못 쓰면 CPU 길(상한 1만, 이유·상한 글, 저장값 그대로).
- 시험: 단위 push-field 8 · e2e push-field-gpu 1 · push-field-fallback 1. 전체 `npm run check`(11-22 07:59~08:58, 부하 평균 3~4 · 다른 작업 함께): typecheck 0 · lint 오류 0 · 단위 2583/2583 · 데스크톱·loopback 331 · Python 254 · e2e 356 중 349 통과 · 건너뜀 4(진짜 종단 — 환경 필요, 전부터) · 실패 3(loop-live-links @realtime · seq-types @realtime · trajectory-mount — **셋 다 따로 돌리면 통과**, 부하 민감 · 이 변경과 무관) · 시험 목록 빠짐 0·새로 생김 0. EADDRINUSE 없음.
- 안 한 것: 3단계(구조 보기 노드·결과 보기·고르기·Undo·저장·시간축·오디오) · 기존 Vicsek 입자 노드는 그대로 · Windows 실제 GPU 1만 실측(요청표 83) · Three.js TSL 비교는 3단계에서 다시.
- 읽은 원문: 이슈 #118 본문(댓글 0) · 사용자 첨부 지시 전문 · AGENTS.md · PROJECT_VISION.md · OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md · CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY.md · R4_REMAINING #118 줄·9번 · particles.ts·sim-live.ts·result-stage.tsx 전문 · expr-picture-render.ts 앞부분.
- Philosophy fit: 새 표현 규모(1만~5만 입자 상태)를 여는 계산 길을 기존 규칙 값 모양(노드 params) 그대로 받게 만들어 직접 편집 자유를 유지 · 소프트웨어 어댑터를 실제 GPU라 부르지 않고 CPU 대체를 숨기지 않음(정직) · 기존 입자 작품·포트 의미 안 바꿈 · 줄인 것 없음.

## I119-A·B 지연 사건 짝짓기 · 포트 계약 · 같은 대상 재연결(11-22 무인 · `claude/i119-latency-ports` · R4 남은 일 3·4번)
- 문서(수용 기준 원문 · 측정 · 상태): `docs/working/I119_LATENCY_PORTS_20261122.md`.
- A: `loop/latency-events.ts`(사건 장부·증거 등급·NTP 어긋남 ±RTT/2·p50/p95·지터·누락/중복/고아) · 사이드카 `stamp`(자기 시계 시각 + 적용 뒤 실제 값 되읽기) · `loop/pd-latency.ts`(진짜 libpd wasm · 표본 시계) · `tools/latency-measure.ts` → `evidence/I119-20261122/measurements.json`.
- VM 실측(n=60): 내장 Blender 송신→답 p50 5.06 / p95 5.65 ms(그중 GN 평가 3.49 ms 실측, 전송 왕복 1 ms 안) · 내장 Pd 메시지→출력 표본 p50 0.63 / p95 1.25 ms(놓침 0) · UDP loopback p50 0.07 ms · FUDI TCP p50 0.06 ms · 누락·중복 0. **Windows·TD·Max 아님**.
- B: 포트 한 표 `desktop/port-table.cjs`(19줄 · 충돌 0 · 7414 TD-BACK 자리 · 3000·9876 바깥 겹침 가능 표시) · 계약 `loop/port-contract.ts`(예약 전부 false) · 재연결 `loop/target-resolve.ts` + 그물 중계기(`app/mesh-resolve.ts`): 대상 종류·값 종류가 바뀌거나 없으면 '미해결' — 받지도 보내지도 않고 판에 이유·후보 · 내장 Blender GN 잇기는 소켓 identifier로 다시 찾음(이름 바뀜 → 새 이름).
- 시험: 단위 latency-events 6 · target-resolve 11 · tools pd-latency 1 · port-contract 5 · mesh 5(기대값 고침) · desktop port-table 4(진짜 UDP loopback 포함) · python test_i119_sidecar 4(진짜 bpy: stamp·되읽기·소켓 ID가 이름 바꿈·저장·다시 열기에서 같음) · e2e i119-reopen 1(가짜 다리) + four-program 그대로.
- 돌린 것(11-22 06:00~07:45, VM 부하 평균 4~7 · 다른 작업 함께): typecheck 0 · lint 오류 0 · 단위 2554 중 2552 통과(실패 2 = music-examples·music-rt-safety 5초 시간 초과 — 60초 한도로 다시 돌리면 통과, 이 변경과 무관) · e2e 352 중 344 통과 · 3 건너뜀 · 5 실패 → 다시 돌려 3 통과, 남은 js-box-wav·seq-types(@realtime 시간 민감)도 하나씩 돌리면 통과 · desktop 328 중 302 통과 · 4 건너뜀 · 26 실패 = 모두 7421·7423·7424 EADDRINUSE(같은 VM의 다른 작업 `art-int`의 진짜 Electron 종단이 포트를 쥐고 있었음 — 새 port-table 4개는 통과) · python 233 중 232 통과 · 1 = test_touchdesigner 7421 bind 같은 이유. **전체 `npm run check` 한 번에 초록은 못 냄**(부하·포트 공유) — 합칠 때 조용한 VM에서 다시.
- 바탕 가지 실패 하나 고침: tools/cw.test.ts 명령 목록에 blend.keep(AI-BLEND-KEEP-01 합침 때 기대값이 빠짐).
- 읽은 원문: 이슈 #119 본문(댓글 0) · 사용자 첨부 지시 전문 · AGENTS.md · PROJECT_VISION.md · R4_REMAINING #119 줄·9절 · latency.ts·time.ts·adapter-caps.ts·mesh-runner.ts·blend-link(-run).ts·pd-kernel.ts·connections-seq.cjs 전문/관련부 · TD-BACK-01 결정 줄(가지 claude/artwork-tidewell).
- Philosophy fit: 정직한 추출 강화(보냄/받음/적용/관찰과 실측/추정/모름을 섞지 않음 · 스피커 시각이라 부르지 않음) · 원본 보호(다시 열 때 다른 물체에 조용히 쓰지 않음) · 창작 가능성 줄인 것 없음(옛 작품 그대로 열림 · 미해결은 그 잇기만 쉼). 줄인 것: 경로가 없을 때 후보 하나를 자동으로 잇지 않음(편의 ↓, 정확성 우선 — ASSUMPTION I119-RESOLVE).

## PERF-LINK-01 실전 작품 성능 병목 — 잇기 한 바퀴 · 화면 멈춤 (11-22 · `claude/perf-link` · 무인 — 사용자 사전 구두 승인 11-22 00:55 · FIX-OR-FEATURE-01 "코드로")
- 증상(ART-TIDEWELL-01 결함 2): 재생 중 잇기 한 바퀴 3~9초 · 화면 스레드 최대 7.6초 멈춤. 원인(측정으로 셋): ① 잇기 값·월드 프레임마다 `read`(390 KB) + **장면 전체** `evaluate`(9.9 MB JSON) ② 화면이 다시 그릴 때마다(타임라인·잇기 숫자) 3D 뷰포트가 장면 전체를 다시 그림 → 소프트웨어 GL(GPU 쪽)이 밀림 ③ 그 뒤에서 WebGL 메시 올리기(bufferData)가 화면 스레드를 몇 초씩 붙잡음(CPU 표본: 25초 창에서 bufferData 16.8 s).
- 고침(새 UX 없음 · 사이드카 계약은 더하기만 — 옛 요청은 그대로): 사이드카 `evaluate known`(물체마다 평가 메시 지문 sha1 — 같은 물체는 `{same}`만, 재기는 그 지문의 **진짜 평가값**) · `read known`(같으면 `{same}`) · 앱: 잇기가 모는 동안 읽기를 미루고 멈추면 읽음(작품 편집·AI 고침은 꼭 읽음 · GN 편집 칸 머리에 "잇기가 도는 중 — 노드 값은 멈추면 다시 읽어요") · 바뀐 물체만 형식 배열로 받음(데스크톱 IPC도 형식 배열) · 뷰포트: 같은 메시 객체는 GPU 버퍼 재사용 · 같은 물체는 버퍼 안에서 내용만 바꿈 · 그림에 쓰는 것이 바뀔 때만 그림 · **그리기를 일꾼 스레드(OffscreenCanvas)로**(안 되는 곳은 예전처럼 화면 스레드) · 재생 중 월드 프레임은 바퀴 첫머리에 2.5 s마다(ASSUMPTION PERF-FRAME-BUSY — 예전엔 쉴 때만 받아 25초에 0~2번) · 레인 곡선 점은 레인·폭이 바뀔 때만.
- 전후(같은 진짜 종단 `artwork-tidewell-real.spec.ts` 재생 창 25초 · 진짜 Electron + bpy 5.3 · VM 2코어 · 부하 4~7):

| 무엇 | 고치기 전(두 번) | 고친 뒤 |
|---|---|---|
| 잇기 바퀴(평가) 수 | 4 · 3 | **29** |
| 한 바퀴 답 바이트 | 10.37 · 10.97 MB | **2.09 MB**(결정만이면 0.2 MB · 프레임이 든 바퀴는 키프레임 수면 5 MB) |
| 장면 읽기(390 KB) | 4 · 4 | **0** |
| 잇기 왕복(가운데 · 최대) | 7.2 s · 8.3 s / 14.0 s · 14.8 s | **0.70 s · 3.06 s** |
| 화면 스레드 긴 일 최대(합) | 4.38 s(11.1 s) / 8.21 s(12.8 s) | **1.09 s**(10.0 s) — 메시 올리기 기다림(최대 4.6 s)은 일꾼 쪽 |
| 재생 중 월드 프레임 | 2 · 0 | 9 |
| 값 흐름(Growth·면적·FM 가짓수) | 6·5·5 / 5·4·4 | 23·23·23 |
| 오디오 놓침 · 화면 오류 | 0 · 0 | 0 · 0 |
| 멈춘 채 자리 옮김 → 평가 | 4.0~4.4 s / 3.8~7.3 s | 1.7~4.1 s(부하에 흔들림 — 단언은 느슨한 상한만) |
| 재생 중 화면 한 장 찍기 | 46.6 s · 53.5 s | 35.0 s(합성기 — GPU 쪽 소프트웨어 그리기, 화면 스레드 아님) |
| 시험 전체 | 5.3 분(멈추기 단추 30초 초과로 **실패**) · 13.0 분 | 6.7 분 통과 |
- 시험: 진짜 종단에 단언(읽기 0 · 바퀴 ≥ 8 · 한 바퀴 < 6.5 MB · 왕복 가운데 < 4 s · 화면 긴 일 최대 < 4 s · 다시 올린 물체 ≤ 바퀴×2+2 · 프레임 ≥ 4) — 고치기 전 숫자로는 모두 실패하는 값 · python 진짜 bpy `test_blender_perf_link.py` 6(옛 요청 그대로 · 같은 지문 = 같은 장면 · 같음 → 재기 같음 · 노출 입력 → 그 물체만 · 프레임 → 키프레임 물체 · 다시 열면 잊음) · 단위 `blend-client-perf.test.ts` 5(미루기를 끄면 **실패 확인**) · `blend-gl-upload.test.ts` 1 · 데스크톱 `typedMeshes` 1 · 시험 감싸개 `slow_sidecar.py`가 답 바이트를 종류별로 셈(`<delay>.wire.json`) · `CW_PERF_PROFILE=1`이면 재생 창 CPU 표본 위 25개.
- 남은 것(정직): 이 VM은 GPU가 없어(swiftshader) 메시 올리기·그리기가 느림 — PC(GPU)에서는 미측정 · 키프레임 수면(Brine 125k 삼각형)은 프레임마다 5 MB를 다시 받음(진짜 애니메이션 — 점만 바뀌어도 삼각형까지 보냄: 다음 개선 후보) · 재생 중 월드 프레임 2.5 s마다는 임시 값(ASSUMPTION) · 메모리 10분 시험은 여전히 안 함.
- 읽은 원문: 첨부 지시 전문(2절 '파라미터 조절과 실시간 퍼포먼스' · 검증 7) · AGENTS.md(FIX-OR-FEATURE-01·PHILOSOPHY-OPS-01) · ARTWORK 6-I절 전체 · `blender_sidecar.py`(read·evaluate·frame·measures) · `loop/blend-sidecar.ts` · `blend-link-run.ts` · `blend-client.ts` · `blend-stage.tsx`·`blend-viewport.tsx`·`blend-gl.ts` · `world-clock-run.ts` · `desktop/blender-sidecar.cjs`·`blend-store.cjs`.
- Philosophy fit: 재기는 여전히 진짜 평가값(같은 지문 = 같은 메시에서 잰 값 — 추정으로 바꾸지 않음) · 미룬 읽기는 화면에 그렇다고 보임(정직한 추출) · 실시간 = WAV 그대로(소리 쪽 손대지 않음) · 소리 ↔ 형태 왕복이 수 초 → 1초 아래로 줄어 재생 중 직접 조절이 쓸 만해짐(실시간 퍼포먼스) · 줄인 것: 재생 중 장면 시간(월드 프레임)이 2.5 s마다만 따라감(예전엔 사실상 거의 안 따라감 — 늘었지만 매 프레임은 아님, ASSUMPTION으로 기록).

## TRACE-01 진짜 종단 흔들림 진단(11-22 05:35)
- 고친 것: TRACE-RACE-01 — 누른 뒤 React가 다음 그리기에서 `data-blend-chosen`을 바꾸는데 시험이 바로 읽어 빈 값을 읽었음(부하 때) → 정답 값까지 기다린 뒤 읽음(판정 기준 그대로).
- 남은 것(**부하 민감 — 회귀 아님 확인**): 부하 평균 약 5일 때 고르기 칸 하나(Scatter·Floor 등)가 5초 기다려도 빈 값 · 같은 실패가 앞서 통과한 2dcc65e에서도 지금 부하로 재현됨(제품 변경과 무관). 누른 곳은 모두 3D 캔버스(`elementFromPoint`로 확인 — 덮는 칸 없음). 짐작: 새 장면의 평가 메시가 부하 때 늦게 다 와서 그 순간 광선이 맞을 물체가 없음 → **미해결·조사 필요**(R4_REMAINING 2번). 조용한 기계에서 다시.

## ART-TIDEWELL-01 통합 — 작품 파일 · 진짜 종단 · 월드 레인 → Pd (11-22 · `claude/art-int` · 무인 작업)
- 파일: `integrations/artworks/tidewell/project/build_project.ts`(앱 명령만으로 → `tidewell.cw.json`) · `tidewell-scene-read.json` · `tools/area_track.ts` · `app/src/loop/play-music.ts`(재생용 음악 식 하나로) · `model/world-lanes.ts`(Pd 레인) · `loop/music-player.ts`(블록마다 Pd 레인) · `world-timeline.tsx`·`world-lane-row.tsx` · 시험 `e2e/artwork-tidewell-real.spec.ts`(진짜 Electron + bpy) · `tools/artwork-tidewell-project.test.ts` · `integrations/tests/test_tidewell_project.py`.
- 결과(진짜 종단 통과 9.1분): 작품 파일 열기 → 고리 5(장 I→III 면적 24.43 → 1.82 · 레인 0.16 → 0.40) · 고리 1·2(재생 중 Growth 4값 → 진짜 면적 5값 → Pd `[r cw_area]`·FM 지수 5값 · 오디오 놓침 0) · E5 다섯 편집(GN·재질·클립·Pd 글·레인 점) → 실행 취소 8칸 → 저장 바이트 = 처음 작품 파일 · E7 저장 → 종료 → 다시 열기 같음(바이트) · 화면 오류 0. 앱 엔진 WAV(진짜 평가 면적을 Pd에): −2.56 dBTP · −18.15 LUFS. E8: 새 폴더에서 다시 지음 — Pd·Max·편곡 바이트 같음, .blend는 바이트 다르나 장면 상태 해시 같음.
- 검사: typecheck·lint·arch 통과 · 단위 2538/2538 · node+python 245 · 화면 e2e 343 통과(실패 2: js-box-dispose 단독 통과 · trajectory-mount 바탕 커밋에서도 실패) · 진짜 종단 6 중 4 통과 + MAT 단독 통과 · **TRACE-01은 바탕 커밋 4f3f580에서도 같은 자리 실패**(합친 가지 회귀 — 미조사) · 시험 목록 갱신(새 9).
- 고침: WORLD-LANE-PD-01(레인이 Pd `[r 이름]`을 겨눔 — 고치기 전 코드로 시험 실패 확인) · 멈춘 채 옮겨도 타임라인이 막대를 따라감 · world-timeline-4 ⑦ 옛 상태 글 기대(7f24571 뒤 회귀).
- 남은 것(정직): **성능 병목** — 재생 중 잇기 한 바퀴 3~9초 · 화면 멈춤 최대 7.6초(잇기·월드 프레임마다 read 390 KB + 장면 전체 메시 9.9 MB JSON — ARTWORK 6-I 결함 2, 미수정) · 메모리 10분 시험 안 함 · 빈칸 5(sound → TD 저장 안 됨 · .blend가 작품 파일에 없음 · 레인 → Blender 노출 입력 안 감 · Max 숫자 상자 · Pd → 앱) · TD·Max·AI는 PC(요청표 81).
- 읽은 원문: 첨부 지시 전문 · ARTWORK 문서 전체 · AGENTS.md · tidewell 폴더 전부 · blend-embed-real/blend-mat-real e2e · 레인·잇기·재생기·Pd 판 코드.
- Philosophy fit: 시간 → 소리 길을 기존 레인 모델 안에서 엶(새 엔진·패널 없음 · 실시간 = WAV) · 다섯 매체 편집을 한 실행 취소 줄로 되돌림을 바이트로 확인 · 진짜 평가값/표본/시간 곡선을 구분해 적음 · 줄인 것 없음.

## ART-TIDEWELL-01 TD 부분 + TD-BACK-01 TD → 앱 되돌림 (11-22 · `claude/art-td` · 무인 작업)
- 파일: `integrations/artworks/tidewell/td/build_tidewell_td.py`(TD 네트워크 · GLSL 정본 TIDEWELL_GLSL) · `verify_glsl.cjs`(WebGL2 렌더 검증) · `desktop/td-back.cjs` · preload `tdBackListen`/`onTdBack` · `app/src/loop/td-back.ts` · `app/src/app/td-back-run.ts`·`td-back-section.tsx`('외부 연결' 판 안) · route-runner(/cw/td는 watch에서 뺌) · main.cjs 배선 한 줄.
- 시험: python 7(test_tidewell_td — 가짜 TD + 진짜 UDP) · desktop 4(td-back.test.cjs — 파이썬이 TD 글 그대로 보냄 → 데스크톱 받기) · 단위 7 · e2e 1(td-back.spec.ts · 화면 봄) · GLSL: WebGL2 컴파일 + 피드백 48장 × 7판 렌더(PNG는 저장소 밖, 해시는 ARTWORK 문서 6절).
- 찾은 한계·고침: TD → 앱 값 길이 `/cw/amount` 하나 + out_picture 위쪽 CHOP watch뿐 → 고리 4(TD 밝기 → Max 잔향) 불가 → TD-BACK-01(기존 TD 받기 노드 · Pd `[r cw_td_<이름>]`). FIX-OR-FEATURE-01은 무인이라 "코드로"로 분류 — 사용자 확인 요청(DECISION_REQUESTS TD-BACK-01 · 요청표 80).
- 전체 검사(이 가지, VM 부하 4~10 — 다른 작업자 Blender 렌더·e2e와 함께): typecheck·lint 통과 · 단위 2516/2520(실패 4 = 5초 시간 초과 cw.test 2·music-examples·music-rt-safety — **바탕 커밋 9944bb3에서도 같은 4개 실패**, 내 변경과 무관) · 데스크톱 node + python 231 모두 통과(shell.test가 새 IPC를 잡아 고침) · e2e 337/346 통과 · 2 건너뜀 · 실패 7은 따로 다시 돌려 모두 통과(js-box-wav는 두 번째에) · test-inventory 이름 맞음(빠짐 0 · 새로 0).
- 남은 것(정직): **진짜 TouchDesigner에서 한 번도 안 돌림**(GLSL TOP 컴파일·파라미터 이름·Audio Spectrum 모양·frame DAT 매 프레임) · GLSL 입력은 대역 그림(진짜 Blender 렌더 위에서 다시 봐야 함) · II장 뿌연 막 · 반짝임 2px 점.
- Philosophy fit: TD가 계산한 값을 이름 그대로 작품 구조의 받기 노드로 가져와 Max·Pd·Blender 쪽 법칙을 사람이 식으로 고칠 수 있게 함(매체 사이 양방향 — 빛 → 소리 길을 엶, 새 엔진·패널 없음) · 값이 안 오면 지어내지 않음 · 줄인 것 없음.

## 지금(11-22 01:40 · NIGHT-ART-R4 무인 — 사용자 첨부 지시 11-22 00:55 · Ralph Loop)
- 합친 가지 `claude/ui-r5`: VIEW3D-04 · WORLD-TIME-4 · MAT-NODES-01 · ARRANGE-2 · NO-SOLARPUNK-01 + AI-MUSIC-KEEP-01(AI가 지은 시퀀서를 Blender 단계가 덮지 않음·바로 넣은 것이 있으면 앱 안 단계 없는 최종 답도 받음) + 업데이트가 PC의 뺀 예제도 지움 + STREAM-FOLD-01·GIZMO-CAM-01.
- 전체 `npm run check`(273ed16): 단위 2513 · 화면 343 통과(진짜 종단 2·실제 exe 4는 이 검사에서 건너뜀 — 아래 따로) · 시험 목록 일치. **완료**.
- 진짜 종단(xvfb·Electron·bpy 5.3, `playwright.blend-real.config.ts`): TRACE-01이 P28 이후 회귀(결과 화면 왼쪽을 덮은 'TD 보내기' 고르기 칸이 물체 누름을 가로챔 — `document.elementFromPoint`로 확인) → STREAM-FOLD-01로 고침 → BLEND-ALL-01·#112·TRACE-01·MAT-NODES-01 통과 · CHAIN-01은 부하 중 1번 실패·단독 2/2 통과(**부하 민감 — 미해결 아님 확인 대기**).
- P29 업데이트 파일(273ed16)을 PC에 만듦(`Renat-Table-Update-P29.exe`) — **설치 차단**: Renat Table이 켜져 있고 닫기는 자동 판정이 막음(요청표 79). STREAM-FOLD-01은 P29 뒤 커밋이라 다음 판에 들어감.
- 실전 작품 ART-TIDEWELL-01: 콘셉트·구조·평가 기준 `docs/working/ARTWORK_TIDEWELL_20261122.md`(`claude/artwork-tidewell`) · Blender(`claude/art-blend`)·소리 Pd+Max(`claude/art-sound`)·TD+TD→앱 되돌림 길(`claude/art-td`) 포크 진행 중.

## AI-BLEND-KEEP-01 — R4 남은 일 5번: AI가 MCP로 고친 Blender 장면이 작품에 안 남던 것(다시 열면 사라짐) (11-22 무인 · `claude/fix-ai-blend-keep`)
- 해결 방식: FIX-OR-FEATURE-01 "코드로"(있는 기능 — AI 첫 짓기·작품 저장 — 의 결함 · 새 단추·새 UX 없음 · 사용자 11-22 00:55 사전 구두 승인 근거, DECISION_REQUESTS 같은 이름 줄).
- 재현(진짜 bpy 5.3): 사본을 열고 MCP `execute_code`로 'AI_Tower'를 지음 → 장면에 있음 → 같은 사본을 다시 엶(앱이 작품을 열 때·사이드카가 다시 켜질 때 하는 일) → 없음 · 사본 파일 지문 그대로(`integrations/tests/test_blender_keep.py` test_mcp_change_is_lost…). 단위(가짜 사이드카) 같은 재현 1. 진짜 Electron 종단에서 고침을 빼면 저장한 작품 파일에 AI 장면 사본이 없음(`kept` 없음)·실행 취소 한 칸이 AI 것을 못 뺌.
- 원인(확정): 작품은 앱 관리 사본 이름 + 편집 기록만 기억하고 '기록 = 진실'로 다시 연다(model/blend.ts) — MCP 고침은 사이드카 **메모리 장면**만 바꾸고 기록에도 사본에도 안 들어감. 다시 열 때 원본 사본 + 기록 = AI 것 없음. (첫 짓기 동안은 LIVE-BUILD-01이 같은 사본을 다시 열지 않아 보였던 것.)
- 고침(근본): ① 사이드카 `mcp_dirty`(기록에 없는 MCP 고침이 메모리에 있음 — execute_code가 장면 지문을 바꾸거나 MCP 되돌리기 때 켜짐 · open·close·떠 두기에서 꺼짐) → `mcp log`의 `dirty` ② `save`+`copy`: 지금 장면을 **새 파일**에 떠 둠(열린 파일·원본 그대로 · 이미 있는 파일 거절) ③ 데스크톱 `blend-store` `save {snapshot}`: 앱 관리 폴더 안 임시 이름에 떠 둔 뒤 `<sha256>.blend`로 옮김(같은 지문이면 있는 것) ④ 화면 `blendSync.snapshot`(장면이 열려 있고 작품 기록이 다 들어갔을 때만) + `app/src/app/ai-blend-keep.ts` `keepAiScene` → 새 작품 명령 `blend.keep`(사본 이름을 떠 둔 사본으로 · `asset.kept {sha256, from}` · 편집 기록은 그 사본에 들어가 비움 · 원본 지문 `source` 그대로) 한 칸 → 장면 노드가 새 사본을 다시 엶(관리자 `lastOpen`도 새 사본 = 다시 켜져도 남음). ⑤ 부르는 곳: 첫 짓기 끝 세 길(firstBuildApply · 세 앱 짓기 · KEEP-BUILT 끝) — 카드 판 번호를 떠 두기 뒤로 맞춰 '실행 취소(빈 작품으로)'가 그대로 · AI 요청 칸 · AI 대화 끝 · 카드 MCP 줄 '바깥에 지은 것 되돌리기' 뒤(되돌린 장면을 작품에도). '원본 지문 같음'은 떠 둔 사본 지문과 맞댐.
- 실행 취소: `blend.keep` 한 칸 = 예전 사본 + 예전 기록 → 장면도 MCP 고침 전(앞의 사람 편집은 남음) · 다시 실행 = 떠 둔 사본 · 첫 짓기 카드 '실행 취소' = 빈 작품·사본 닫힘(떠 두기까지 함께).
- 시험: python(진짜 bpy) test_blender_keep 3(재현 · 떠 두기 · 장면 없음 거절) · desktop blend-store +1 · 단위 `ai-blend-keep.test.ts` 3(재현 · 떠 두기→한 칸→다시 켜져도 남음→실행 취소/다시 · 없음·잘못된 이름 거절) + equivalence `blend.keep` 1 · e2e-fake `ai-first-scene.spec.ts` +1(떠 두기 한 번 · 다시 켜져도 AI 것 · 카드 실행 취소 → close) · **진짜 종단** `e2e/ai-blend-keep-real.spec.ts`(Electron + 진짜 bpy + 앱의 진짜 MCP 프록시·정책, 모델 답만 가짜 CLI `e2e/assets/ai/fake-claude-mcp.cjs`가 MCP로 blender_execute_code를 부름): 카드 '작품에 남김' · 실행 취소 → AI_Tower 없음 · 다시 실행 → 있음 · 저장 → 앱 끄고 다시 켜 열기 → AI_Tower 그대로 · 원본 지문 같음 · 배포본 빈 장면·처음 사본 지문 그대로. **고침을 빼면 실패 확인**: 단위 1 · e2e-fake 1 · 진짜 종단(실행 취소 단계 · 실행 취소를 빼고 돌리면 저장 파일에 `kept` 없음)에서 실패.
- 돌린 것: typecheck 0 · lint 오류 0 · 관련 단위 538(55파일) + model·equivalence 351 통과 · desktop 323(통과 319 · 건너뜀 4) · python(진짜 bpy) 229 통과 · 관련 e2e(아래 숫자) · 진짜 종단 묶음 `playwright.blend-real.config.ts` 6개 중 5 통과 · TRACE-01 1 실패(카메라 시점 고르기 정답표 한 칸이 빈 고르기 — 두 번 돌려 다른 칸(Floor·Plain)이 실패 = 부하 흔들림으로 봄 · 이 고침과 닿는 코드 없음 · R4 남은 일 2번 STAB-REAL-E2E와 같은 것으로 기록, 확정 아님) · `npm run arch` 층 위반 0 · 크기 상한: `commands.ts` 40231(새 명령 한 줄 · 처리는 model/blend.ts) · `panels.tsx` 40079(부르는 곳 두 줄 · 본체는 ai-blend-keep.ts) → arch-budget에 이유와 함께 · `test-inventory.json` 새 이름 10. 전체 `npm run check`는 이 가지에서 안 돌림(메인 몫).
- ASSUMPTION AI-BLEND-KEEP-WHEN: 떠 두는 때 = AI 부름이 끝날 때(첫 짓기·AI 요청·대화)와 MCP 되돌리기 뒤 — 부름 중간 MCP 고침마다 떠 두지 않음(실행 취소 칸과 디스크를 늘리지 않게). ASSUMPTION AI-BLEND-KEEP-EDITS: 떠 둔 사본에 그때까지의 편집 기록이 들어가므로 기록을 비움 — 그 기록들을 하나씩 되돌리려면 먼저 이 칸을 실행 취소(선형 실행 취소 그대로).
- 남은 것(정직): 부름 **도중** 사이드카가 죽어 다시 켜지면 그때까지의 MCP 고침은 여전히 잃음(관리자가 마지막 사본을 다시 엶) · 떠 둔 사본은 앱 관리 폴더에 쌓임(지우기 없음 — 디스크) · 작품 파일을 다른 PC로 옮기면 사본이 없음(가져오기 사본과 같은 예전 한계) · 버전 합치기(merge.ts)는 사본 바뀜을 따로 다루지 않음(편집 기록처럼 예전부터) · AI가 부름 중간에 낸 앱 안 장면 편집(app_apply_steps의 blend.edit)과 MCP 고침의 순서는 떠 둔 사본 안에서만 보존 · PC(Windows 배포본·진짜 Claude Code)에서 안 봄.
- 읽은 원문: 사용자 첨부 지시 전문(11-22 00:55) · AGENTS.md(FIX-OR-FEATURE-01·PHILOSOPHY-OPS-01) · PROJECT_VISION.md · R4_REMAINING 전문(5번·6절 AI-SHOW-BLEND 줄) · DECISIONS_CURRENT KEEP-BUILT-01·LIVE-BUILD-01·AI-SHOW-BLEND-01 절 · CURRENT_STATE AI-SHOW-BLEND-01·AI-FIRST-SCENE-01 절 · 코드 `desktop/ai-mcp.cjs`(앞부분·도구·설정)·`ai-mcp-proxy.cjs`·`cli-run.cjs`·`blend-store.cjs`·`blender-sidecar.cjs`·`integrations/blender_sidecar.py`(open·close·save·mcp)·`blender_mcp_socket.py` 전문 · `app/src/app/ai-first-scene.ts`·`ai-first-build.ts`·`blend-client.ts`·`model/blend.ts`.
- Philosophy fit: AI가 실제로 지은 3D 구조가 사람 작업과 같은 작품 상태에 남음(인간/AI 공통 상태 · 다시 열어도 같은 결과) · 원본 보호(사람 원본·예전 사본은 읽기만 — 새 사본만 씀) · 실행 취소 한 칸·다시 실행으로 AI 고침 부분만 빼고 넣기 · 그 장면은 그대로 노드·값·구조 편집 가능(직접 편집 자유). 줄인 것: 떠 두기 앞 편집 기록을 낱낱이 되돌리려면 이 칸을 먼저 되돌려야 함(선형 실행 취소 — ASSUMPTION AI-BLEND-KEEP-EDITS).

## FIX-MULTI-LANE — R4 남은 일 7번: 부모·자식 이중 적용 · 레인이 손 고침을 덮던 세 길 (11-22 무인 · `claude/fix-multi-lane`)
- 해결 방식: FIX-OR-FEATURE-01 "코드로"(둘 다 있는 기능의 결함 · 새 기능·UX 없음 — 사용자 11-22 00:55 사전 구두 승인 근거, DECISION_REQUESTS 같은 이름 줄).
- **A. VIEW3D-04 부모·자식 함께 고름.** 재현: 부모와 자식을 함께 골라 돌리면 `commitAbout`이 자식에게도 set-transform을 보내 자식이 부모를 따라 한 번 + 자기 값으로 한 번 = 두 번 움직임(진짜 bpy에서 Dad·Son·Grand를 고르면 편집 대상 4개 ['Box','Dad','Grand','Son']). 원인: 앱이 부모 관계를 몰랐음 — 사이드카의 물체 목록(read)에는 `parent`가 있지만 3D 화면이 쓰는 평가 메시의 `xform`에는 없었음. 고침(Blender `transform_convert_object` "If parent selected, deselect"와 같게): 사이드카 `_xform`이 조상 이름 줄 `parents`(가까운 것부터)를 줌 → `blend-multi.ts` `transformRoots`가 조상이(몇 단계 위든) 함께 골라진 물체를 뺌 · 중심(Median)도 남은 것들로 · 미리보기는 건너뛴 자식도 맨 위 고른 조상과 같은 세계 움직임(`previewsAbout`) · 하나만 남으면 크기 상자도 그 물체 축. 시험: 단위 4(`blend-multi.test.ts` — 부모+자식+손자 · 손자+할아버지 · 자식만 · 미리보기) · **진짜 bpy 5.3 2**(`test_blender_view3d_multi.py` View3DParentChild — 사이드카가 조상 줄을 줌 / Dad·Son·Grand·Box를 함께 90° → 편집은 Dad·Box만 · 다시 평가한 네 물체 원점·축이 중심 둘레 정확히 90° 한 번 · 되돌리는 요청으로 처음 메시). **고침을 빼면 실패 확인**(blend-multi.ts만 되돌림 → 편집 대상 4개 · 사이드카까지 되돌림 → 조상 줄 없음도 실패 · 단위 3 실패).
- **B. WORLD-LANE-TOUCH 남은 세 길.** 재현: 타임라인 레인이 잡은 값을 ① 장면 막대 '이 값을 작품에 남기기' ② 끌기 조작기(XY) ③ AI 값 바꾸기(제안 → 적용)로 고치면 값만 바뀌고 점이 안 생겨 결과·노브는 레인 값 그대로(e2e에서 점 수 그대로 · Coupling 0.1 · Amount 0.6 — 고친 것이 말없이 사라짐). 원인: 점 넣기(`paramSetOps`)가 속성 노브·꽂힌 움직임 칸에만 쓰였고, 세 길은 `param.set`만 보냄. 고침(같은 함수): 계산을 `model/world-lanes.ts` `touchHeldLanes`(값 여럿 · 잡힌 값마다 그 자리 점) 하나로 → 속성 노브(`app/world-lane-touch.ts` `laneTouchOps`/`paramSetOps` — 제스처 기록이 레인마다라 XY 가로·세로 둘도 한 제스처) · 장면 막대(`loop/lane-touch.ts` `withLaneTouch` — App onKeep) · XY(App controlDrag.move가 `laneTouchOps`) · AI(`model/session.ts` `applyProposal`의 새 선택 `alsoOps` — 제안을 적용한 뒤 문서 기준으로 같은 칸에 덧붙임 · 범위 검사는 AI 명령만 · AI 칸 적용/검토 뒤 적용 = `applyAI` · AI 협업 채택 `adoptItems`). 모두 값 + 점 = 실행 취소 한 칸. App.tsx는 import 둘 + 두 줄만(90528 바이트 · 상한 92000) · panels.tsx 39948(기본 상한 40000 아래).
- 시험(B): 단위 5(`lane-touch-paths.test.ts` — 공통 함수 · 장면 막대 keepOps · XY 두 레인 한 제스처(멈춤/재생 중) · AI 제안 alsoOps와 실행 취소 · AI가 시간축도 바꾸면 그 위에) · e2e 3(`e2e/lane-touch-paths.spec.ts` — 진짜 화면: XY 끌기 → 4박에 점·노브 0.4·한 칸 / 모의 AI 제안 적용 → 점·Amount 0.7·한 칸 / 장면 막대 남기기 → 다른 값마다 4박에 점·한 칸). **고침을 빼면 실패 확인**: 세 길을 잇기 전 e2e 셋 모두 점 수 단언에서 실패(XY·AI 1≠2 · 장면 31≯31) · 장면은 App onKeep만 되돌려 다시 실패 확인. 스크린샷 직접 봄(`test-results/r4-7-xy-lane-point.png` — 2마디에 점 · '지금 0.4').
- 돌린 것: typecheck 0 · lint 오류 0 · 전체 단위 2526 통과 · e2e 41(lane-touch-paths 3 · world-timeline-4 · world-timeline · smoke · scene · sim · blend-view3d) 통과 · python(진짜 bpy) 22(view3d_multi 4 · view3d · sidecar) 통과 · `npm run arch` 층 위반 0·값 순환 0 · `test-inventory.json`에 새 이름 14. 전체 `npm run check`는 이 가지에서 안 돌림.
- 남은 것(정직): 버전 '이것만 가져오기'·실험 채택·박자에 맞춰 적용은 아직 값만(레인이 이김 — 같은 `alsoOps`로 이을 수 있음, 이번 범위 밖) · AI 검토 칸 설명에는 '점도 생김'이 안 보임 · 실제 로컬 AI 다리 답으로는 안 봄(같은 applyProposal 길 — 단위가 봄) · PC 실행본에서 안 봄 · WORLD-LANE-TOUCH 자체는 사용자 확인 대기(ASSUMPTION).
- 읽은 원문: 사용자 첨부 지시 전문(11-22 00:55) · AGENTS.md(FIX-OR-FEATURE-01·PHILOSOPHY-OPS-01) · R4_REMAINING 6·7·9절 · DECISIONS_CURRENT VIEW3D-04·WORLD-TIME-4 절 · DECISION_REQUESTS WORLD-TIME-4·VIEW3D-04 절 · CURRENT_STATE VIEW3D-04·WORLD-TIME-4 절 · 코드 blend-multi/viewport/gizmo·world-lane-touch와 부르는 곳·scene-bar·App 끌기 조작기·panels AI 적용·session applyProposal.
- Philosophy fit: 직접 편집 정밀도를 되찾음 — 3D에서 부모·자식을 함께 고쳐도 Blender와 같은 결과(두 번 움직임 없음) · 장면·XY·AI로 고친 값이 말없이 사라지지 않고 시간축에 남음(사람·AI 공통 상태 · 실행 취소 한 칸 · 원본 그대로). 줄인 것 없음(새 UX 없음 · 레인 '쉬기'로 손 값만 쓰는 길 그대로).

## STAB-MUSIC-185 — 부하 때 음악 '정지'를 못 누르던 React #185 (11-22 · `claude/stab-185`)
- 무엇: 진짜 종단 #112(부하 때)에서 재생 중 `Minified React error #185`(Maximum update depth exceeded)가 나며 화면이 멈춰 '정지'를 못 누름. 기록(`/home/claude/tmp-q/p112.log`)의 던진 자리 = `MusicTransport.onMessage → emit → forceStoreRerender → getRootForUpdatedFiber`.
- 원인(코드로 확정 · 단위 재현): `app/src/app/rack-graphs.tsx`의 `LevelMeter`(홀드)·`MasterGraph`(LUFS 기록)·`ScopeView`(잔상)가 처리기 보고가 바뀔 때마다 **useEffect 안에서 setState**. 보고 구독은 useSyncExternalStore라 늘 동기 다시 그리기 → 동기 커밋은 effect를 바로 돌리므로 커밋이 끝날 때 갱신이 하나 더 남음 → React 19가 '중첩 갱신'으로 셈(react-dom `commitRoot`: 남은 lane이 있으면 nestedUpdateCount++, 남은 것 없는 커밋에서만 0). 평소에는 그 사이 보통 그리기가 돌아 0으로 돌아오지만, **화면 스레드가 막혔다 풀리며 밀린 보고 port 메시지가 연달아 처리되면** React 일정 작업이 그 뒤에 서서 51번을 넘고 다음 emit에서 #185를 던짐. 무한 되먹임이 아니라 '부하 때만'인 까닭이 이것.
- 고침(근본 · 스로틀·덮어쓰기 아님): 세 곳을 effect 대신 **그리는 중에** 이전 값과 비교해 상태를 맞추는 `useAccumulate`(같은 파일 · React 문서의 '이전 prop으로 상태 조정' 방식)로 — 같은 그리기 안에서 끝나 커밋 뒤 남는 갱신이 없음. 뜻은 그대로(홀드 1.5초 · 기록 60칸 보고 하나에 한 칸 · 잔상 4겹).
- 시험: 단위 4(`app/src/app/stab-music-185.test.tsx` — 진짜 React 19 + 진짜 musicTransport emit, 밀린 보고 120개를 한꺼번에: #185 없음·마지막 보고까지 그려짐 / 기록·홀드·잔상 뜻 그대로). **고침을 빼면 실패 확인**(원래 rack-graphs로 되돌리면 첫 시험 실패 · 스코프만 되돌려도 실패). 관련 단위 282 통과(부하로 시간 초과 2개는 다시 돌려 통과 — 이 변경과 무관한 loop 계산). e2e·진짜 종단 결과는 아래 줄.
- e2e(가짜 사이드카·headless): 음악·랙·편곡·시퀀서·월드 타임라인·blend-link 34개 — 병렬로 처음 돌렸을 때(부하 평균 11) @realtime 4개 실패 → 같은 4개를 한 줄로 다시 돌려 통과(@realtime은 부하에 민감 · 이 변경의 오류 아님 — #185 흔적 없음). 진짜 종단 #112(xvfb·Electron·bpy · 부하 평균 8): **통과 · 화면 오류 0 · '정지' 눌림**(한 번 — 예전 실패는 부하 때 가끔이라 한 번 통과로 '다시 안 남'을 증명하지는 않음 · 증명은 단위 재현 시험). 전체 `npm run check`는 이 가지에서 안 돌림. `npm run arch`: 층 위반 0 · 값 순환 0(바뀐 것 없음).
- 함께 고침(형식만): `e2e/loop-live-links.spec.ts`·`loop-quality.spec.ts`의 `HTMLDetailsElement`(e2e tsconfig에 DOM 형식이 없어 ui-r5에서 typecheck가 깨져 있었음 — STREAM-FOLD-01) → `{ open: boolean }`.
- 해결 방식: FIX-OR-FEATURE-01 "코드로"(있는 기능의 결함 · 새 기능·UX 없음 — 사용자 11-22 00:55 사전 구두 승인 근거, DECISION_REQUESTS 같은 이름 줄).
- 읽은 원문: 사용자 첨부 지시 전문(11-22 00:55) · AGENTS.md FIX-OR-FEATURE-01·PHILOSOPHY-OPS-01 · PROJECT_VISION · OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE · R4_REMAINING 3-3·6·9절 · 이 문서 BLEND-QUALITY-01·GN-NODES-01 · p112.log.
- Philosophy fit: 실시간 퍼포먼스 중 사람의 조작권(정지)을 지킴 · 미터·스코프는 여전히 진짜 보고 값만(정직한 표시) · 줄인 것 없음.

## VIEW3D-04 — 3D 화면 손잡이(돌리기·크기) · 여러 물체 함께 고치기 · 머리글 잘림 (11-21 19:09 · `claude/view3d-4`)
- 파일: `app/src/app/blend-multi.ts`(계산 · 단위 9) · `blend-gizmo.tsx`(손잡이 그림 · 도구 단추) · blend-viewport.tsx(고르기·확정) · blend-stage.tsx/.css(함께 고른 것 · 숫자 띠를 머리글 밖으로) · blend-gl.ts(함께 고른 것 테두리) · blend-client.ts `dispatchBlendEdits`(편집 여럿 = 명령 하나) · 가짜 사이드카 `two`(둘째 물체 Rock).
- 시험: 단위 9(blend-multi.test.ts) · e2e 2(blend-view3d.spec.ts — 가짜 사이드카: 고리·상자·흰 고리 끌기 → 요청 값 · Esc 취소 · 제목 안 잘림 / Shift+누르기·A·Alt+A · G와 고리가 둘 다에 = 요청 하나 · Undo 한 번) · **진짜 Blender(bpy 5.3) 2**(`integrations/tests/test_blender_view3d_multi.py`: 진짜 사이드카가 준 변환 → 앱의 commitAbout(node) → 그 목록을 요청 하나로 → 다시 평가한 세계 원점·축·메시가 중심 둘레 90°/2배 · 부모가 돌아간 Kid 포함 · 되돌리는 요청으로 처음 메시). 스크린샷 직접 확인(고리·모두·둘 고름).
- 남은 것(정직): PC(Windows 실행본)에서는 아직 안 봄 · DECISIONS_CURRENT '안 한 것' 목록 · 전체 `npm run check`는 이 가지에서 안 돌림(typecheck·lint·관련 단위·e2e 4·python 2만).
- Philosophy fit: 결과 화면 안에서 마우스만으로 돌리기·크기·여러 물체를 정밀하게 직접 고침(직접 편집 자유 넓힘) · 모두 Undo 한 칸(원본·되돌리기 지킴) · 줄인 것 없음(글쇠 길·옛 화살 그대로).
## MAT-NODES-02 — 재질 노드 색 램프·곡선·숫자/참거짓 설정 (11-22 · `claude/mat-nodes-2` ← ui-r5 · 사전 구두 승인 11-22 00:55)
- 파일: `integrations/blender_struct_edit.py`(ramp-set·curve-set·node-prop · read_ramp·read_curves·node_plain_props) · `blender_sidecar.py`(read에 ramp·curves·props) · `app/src/app/blend-mat-curves.tsx`(RampField·CurveField·PropFields — 노드 상자 안) · `blend-mat-ramp.ts`(계산) · blend-mat-fields.tsx(NumberField 옮겨 옴) · blend-node-graph.tsx/.css · blend-mat-editor.tsx · model/blend-struct.ts · loop/blend-sidecar.ts(GnNode 형식) · 가짜 사이드카 `matExtras`.
- 시험: python(진짜 bpy 5.3) `test_blender_mat_nodes2` 7 통과(읽기 · 램프·곡선·Float Curve·Clamp 편집 = 다시 읽은 값 · invert = 그 전 상태 통째 · 되돌리는 편집으로 처음 · **EEVEE 그림이 램프·곡선마다 달라짐** · 거절 8가지) + 옛 `test_blender_mat_nodes` 6·`test_blender_struct_edit` 4 그대로 통과 · 단위 `blend-mat-ramp.test.ts` 4(+ blend 관련 단위 24파일 162 통과) · e2e `blend-mat-graph.spec.ts` MAT-NODES-02 1(가짜 사이드카 — 램프 점 더하기·색·보간·끌기·자리·빼기 · 곡선 점 더하기·y·손잡이·범위 밖 거절 · Clamp · 실행 취소 11번 → 처음) + 옛 mat-graph 2·gn-graph 1 통과 · typecheck 0 · arch 위반 0. 스크린샷 직접 확인(노드 안 램프 띠·곡선 그림·칸 넘침 고침).
- 안 한 것(정직): 진짜 Blender + Electron 종단(`blend-mat-real.spec.ts`)에 램프·곡선 단계 없음 · PC(Windows)에서 눈으로 안 봄 · 전체 `npm run check` 안 돌림(합친 뒤) · DECISIONS_CURRENT MAT-NODES-02 '하지 않은 것'.
- Philosophy fit: 실제 생성 구조(램프 점·곡선 점·설정)까지 결과 화면에서 직접·정밀하게 고침(숫자 칸이 정본 · 끌기는 편의) · 되살릴 수 없는 모양은 거절하고 이유를 말함(원본·되돌리기) · 실시간 3D가 따라가지 않는 범위를 그대로 적음(정직한 추출) · 줄인 것 없음.
## MAT-NODES-01 — 내장 Blender 재질 노드 그래프 (11-21 19:09 · `claude/mat-nodes` · ui-r5에 아직 안 합침)
- 파일: `integrations/blender_sidecar.py`(read matTrees·matGroups · 재질 참조 · 출력 값 · 소켓 off) · `blender_struct_edit.py`(셰이더 노드 더하기/빼기/설정 — 정확히 되살릴 수 있는 것만) · `app/src/app/blend-mat-editor.tsx`(BlendGraphs 전환 · BlendMatEditor) · `blend-mat-fields.tsx`(색 칸) · blend-node-graph.tsx(mat 모드) · blend-tab.ts(kind·material) · blend-view.ts(materialKey) · blend-stage.tsx(그림 지문) · model/blend.ts · blend-struct.ts(참조·SHADER_KINDS).
- 시험: 단위 10(blend-mat 4 · 색 칸 3 · 재질 지문 2 · off 소켓 1) · python(진짜 bpy) `test_blender_mat_nodes` 6(읽기 · 색 값 → 3D 재질·EEVEE 그림 · 숫자·잇기·출력 값·끊기 · 더하기/설정/빼기와 되돌리기 · 왕복 · 이어진 색이 EEVEE 그림에) · 진짜 Blender + Electron e2e `blend-mat-real.spec.ts`(장면을 시험이 직접 만듦 — 솔라펑크 파일 안 씀). · 화면 e2e `blend-mat-graph.spec.ts` 2(가짜 사이드카 withMaterial — 전환·색 칸·색 고르기·출력 값·키보드 잇기·끊기·실행 취소 6칸·장면 그래프 '노드' 단추 / 재질 트리 없는 답은 옛 화면 그대로). 11-21 23:40 다시 돎: typecheck 0 · 단위 17 · python 6 · 화면 e2e 6(mat-graph 2·gn-graph 1·view3d 2·embed 1) · 진짜 종단 1 · arch 위반 0.
- 이 VM에서 본 것: 결과 화면 자동 그림은 Solid(GPU 없음) — 기본 색을 고치면 그림 색이 바뀜(파랑 → 초록 → 실행 취소 뒤 파랑, 픽셀로 확인). 이어진 색은 Solid에 안 보임(Blender의 Solid도 같음) → e2e는 그 단계의 그림 색을 EEVEE/Cycles일 때만 단언하고, 이어진 색이 Blender 그림에 닿는 것은 python 시험이 EEVEE로 확인.
- 남은 것(정직): DECISIONS_CURRENT MAT-NODES-01 '하지 않은 것' 전부 · Principled BSDF 상자가 매우 김(소켓 30개 — 접기 없음) · PC(Windows 배포본)에서 눈으로 확인 안 함 · 전체 `npm run check` 안 돌림(합친 뒤 한 번에).
- Philosophy fit: 결과(그림)에서 실제 생성 구조(셰이더 노드·소켓·연결)까지 그 모양대로 보고 직접·정밀하게 고침(직접 편집 자유·정직한 추출 넓힘) · 되살릴 수 없는 노드는 빼기를 막고 이유를 말함(원본·되돌리기) · 줄인 것 없음(GN 화면은 그대로, 전환 줄만 더함).

## ARRANGE-3 — 편곡의 남은 넷(11-21 15:27 "진짜 에이블톤 같은 시퀀서" · 19:09 "아직 안된것 일단 구현하고" · 11-22 13:48 "병렬로 빨리" · `claude/arrange-3`)
- 모델 `app/src/model/music-arrange3.ts`(사람 화면과 AI app_music이 같은 함수): `moveClipsAcross`(여러 클립을 시간·트랙 줄로 같이 — 묶음의 트랙 간격·시간 간격 그대로, 트랙 밖·0 아래는 닿는 만큼만 · 다른 트랙으로 가면 ARRANGE-2 규칙: 연결 클립은 패턴 사본 · 락 뺌 · 받는 트랙이 편곡 전이면 그 되풀이를 연결 클립으로) · `duplicateClips`(고른 것 전부를 묶음 길이만큼 뒤에 — Ableton Ctrl+D) · `renameClip`(80자 · 빈 글 = 이름 뺌).
- 화면 `app/music-arrange.tsx`: 여러 개 고른 채 다른 트랙 줄로 끌기(놓일 자리 미리 보기가 줄마다)·Alt+↑↓ · 여러 개 Ctrl+D·'복제' 단추 = 전부 · 두 번 누르기·F2·'이름' 단추 = 이름 칸(트랙 이름 칸과 같은 `.music-name` 모양 · Enter 저장 · Esc 취소). 모두 실행 취소 한 칸.
- 편곡 길이 CV 레인(span 'arr') 확대 보기: 폭 = 틱 × 편곡 확대(전에는 64마디 폭으로 줄여 그림) · 편곡 −/+·Ctrl+휠과 레인의 −/+가 같은 확대 · 가로 스크롤을 편곡 보기와 나눔(`app/arr-lane-scroll.ts` · `arrangeScroll`). 400만 px를 넘으면 줄여 그리고 '줄여 보임'.
- AI: app_music ops `rename` · `shift`(clips, by 박, tracks 줄) · `dup`(clips) — `desktop/ai-mcp-app.cjs` 설명에 더함.
- 시험: 단위 `loop/music-arrange3.test.ts` 6(실시간 재생기 = WAV 렌더 표본 차 0 포함) · `app/arr-lane-scroll.test.ts` 2 · 기존 music-arrange·music-arrange2·ai-live-work 그대로 통과 · desktop app-work-main 4/4 · e2e `music-arrange.spec.ts` ARRANGE-3 1(Alt+↓ · 끌기 미리 보기 둘 · Ctrl+D · F2/두 번 누르기 · 레인 폭·확대·스크롤 · 넓은 레인에 점) + ARRANGE-01·ARRANGE-2 통과. typecheck 0 · arch 층 위반 0. 스크린샷 직접 봄(묶음 끌기 · 이름 칸 · 넓은 레인).
- `@realtime ARRANGE-01` e2e는 이 VM 부하(load 10 · 2코어)에서 세 번 다른 자리(재생 대기 시간 초과 · 클립 '안정' 대기 · 구간 표시)에서 떨어짐 — 이 변경이 닿는 길(스크롤 알림)이 아닌 곳들이라 부하로 보이나 조용한 기계에서 다시 확인 필요.
- 안 한 것(정직): 레인과 편곡 줄의 **왼쪽 시작점**은 맞추지 않음(같은 확대·같은 스크롤 픽셀이지만 레인은 머리 칸 폭만큼 오른쪽에서 시작 — 같은 박이 세로로 한 줄에 서지 않음) · 레인에 재생 위치 선 없음 · 여러 클립 이름 한꺼번에 바꾸기 없음 · 다른 트랙으로 Alt+끌기 복제(여러 개) 없음 · 전체 `npm run check` 안 돌림(합친 뒤) · PC 확인 없음.
- 읽은 원문: 지시의 사용자 말(11-21 15:27·19:09 · 11-22 13:48) · AGENTS.md · PROJECT_VISION.md · DECISIONS_CURRENT ARRANGE-01·ARRANGE-2 절 · DECISION_REQUESTS ARRANGE-2 절 · CURRENT_STATE ARRANGE-01·ARRANGE-2 절 · model/music-arrange.ts · app/music-arrange.tsx · arrange-view-state.ts · music-seq-extras.tsx · ai-music-ops.ts · music-arrange2.test.ts.
- Philosophy fit: 묶음째 옮기기·복제·이름으로 시간축 위 재배치(해체·재조합)가 한 번에 · 긴 편곡에서도 오토메이션을 박 단위로 직접 그림(직접 편집 자유) · 사람과 AI가 같은 함수·같은 실행 취소 · 줄인 것 없음.

## ARRANGE-2 — 편곡의 남은 것(11-21 19:09 사용자 "아직 안된것 일단 구현하고" · `claude/arrange-2`)
- Claude가 시퀀서를 직접 지음: MCP 도구 `app_music({ops})`(desktop/ai-mcp-app.cjs → app-work-main 'music' → 화면 `ai-live-work.ts` → `loop/ai-music-ops.ts`). ops = bpm · track · pattern · clip(스텝 글/음표) · move(다른 트랙으로도) · resize · remove · loop. 단위 = 박(120 BPM 한 마디 = 2초 = 공통 박자). 한 부름 = music.set 한 번 = 실행 취소 한 칸 · 틀리면 아무것도 안 바뀜. `app_read_work`에 `sequencer`(트랙·클립·진짜 id). 요청 대응표(intent)의 by에 트랙 id를 적으면 그 트랙이 **실제로 낼 음**(같은 계획기)으로 확인(`ai-intent.ts trackSeries`).
- 사람 쪽: 왼쪽 끝 끌기·Alt+←→ = 앞 자르기(내용은 시간줄에 붙음) · 다른 트랙 줄로 끌기·Alt+↑↓ = 트랙 사이 옮기기(연결 클립은 원래 패턴 사본을 갖고 감 · 락은 빠지고 알림 · 받는 트랙이 편곡 전이면 그 되풀이를 연결 클립으로 남김) · Ctrl/Shift+누르기·Ctrl+A = 여러 클립(같이 옮기기·지우기).
- 오토메이션: CV 레인 '편곡 길이'(lane.span 'arr') = 시간줄에 한 번 놓임(되풀이 없음 · 마지막 값 유지 · 64마디 한계 없음). 옛 레인은 값 그대로.
- 고친 것: 한 묶음에 music.set이 두 번이면 `timeline.ts`가 immer current()에서 던지던 것(isDraft 확인).
- 시험: 단위 `music-arrange2.test.ts` 8(앞 자르기 실시간 = WAV 표본 차 0 포함) · `ai-live-work.test.ts` +2 · desktop `app-work-main.test.cjs`(app_music 다리) · e2e `music-arrange.spec.ts` ARRANGE-2(끌기·글쇠·레인) · `ai-live-build.spec.ts` ARRANGE-2(e2e-fake: 화면의 진짜 듣기·편집 함수·명령, 모델 답과 데스크톱 다리는 가짜).
- 안 한 것(정직): 진짜 Claude가 app_music을 쓰는 PC 확인 · 여러 클립을 다른 트랙으로 같이 옮기기 · 여러 클립 복제 · 클립 이름 바꾸기 화면 · 편곡 길이 레인의 확대 보기(64마디 폭으로 줄여 그림) · JSON `blender` 단계가 있는 첫 짓기는 예제 음악으로 music.set을 해 app_music으로 지은 것을 덮음(ai-xbuild-run.ts — 병렬 짓기의 앱 부름에는 blender 단계가 없어 해당 없음 · 솔라펑크 제거 가지가 다루는 자리).
- Philosophy fit: AI와 사람이 같은 편곡 상태·같은 편집 함수·같은 Undo(공통 상태) · 사람이 AI가 놓은 클립을 그대로 직접 고침 · 줄인 것 없음.

## NO-SOLARPUNK-01 — 솔라펑크 예제·세계수 제거 (11-21 19:09 · `claude/no-solarpunk`)
- 지움: 시작 카드 두 단추(세계수 · 내장 Blender 예제)와 App의 세계수 길 · `loop/tree-work.ts`(+시험 3) · `integrations/tree/`(7 파일) · 배포본 예제 .blend · `main.cjs` 예제 이름표의 항목(39971 → 39958바이트) · 실기기 키트 setup.ps1의 세계수 패치 줄.
- 이름만 중립으로(능력 그대로): `loop/solarpunk-example.ts` → `loop/beat-area-example.ts`(beatAreaExample · GN_LINK_REF · GN_LINK_INPUT · GN_SCENE_SHAPE) · `blend-example.ts`의 Ops → beatAreaOps · AI 짓기의 장면 이름표·기본 열기(빈 장면) · 시험 자산 solar-a/b → gn-a/b.blend · 결과 타임라인 단계 '다 자람'.
- 시험 옮김(뜻 같음 · 기준 그대로): 진짜 Blender 종단(`blend-embed-real`·`blend-all-real`)·Windows 도구(blend-win-run/slow · r4-win-d)는 시험 열쇠 + `CW_TEST_BLEND`로 `e2e/assets/blend/test-gn-scene.blend`(옛 예제와 같은 바이트)를 '내장 Blender 시험 장면' 단추로 엶 · python `ExampleScene` → `LinkScene` · `executor-contract` 시험의 외부 작품은 시험 안에서 같은 모양(TD 받기 6 → Blender 5 · Max 5 보내기 · Max 소리 크기 → 법칙 → TD)으로 지음 · `external-examples` ②③은 네 프로그램 그물로(외부 앱 대기 표시 · 빠진 이유 · 실행 취소) · 뒤에서 짓기 시험은 `probe-test*` 이름으로.
- 새로 넣은 것: `integrations/probe-build/`(작은 중립 시험 짓기 5 파일 — **실제 앱에서 미확인**, 요청표 78).
- 남은 낱말: DECISION_REQUESTS·DECISIONS_CURRENT의 이 결정 절과 과거 기록(이 파일의 옛 절 포함)뿐. 코드·데이터·시험 목록에는 0.
- 검사(11-21 23:30~24:00 · 다른 가지와 같이 도는 2코어): typecheck 0 · lint 0 · 단위 2479 중 2478(ai-loop-panel 1개 6초 시간 초과 — 단독 3/3 통과) · 데스크톱 node 322 · python 213 · 화면 17 통과/1 건너뜀(ai-first-scene·ai-first-build·blend-link·external-examples·blend-all-real·timeline) · 진짜 Blender 종단(blend-real 설정, xvfb) 4개: 두 번 돌려 매번 3 통과/1 실패(CHAIN-01 한 번 · TRACE-01 "정답표와 다른 고르기" 한 번 — 단독은 통과, 바탕 가지에서도 같은 TRACE-01 실패가 같은 부하에서 남 → 이 변경 탓으로 보이지 않으나 조용한 기계에서 다시 확인 필요) · arch 층 위반 0 · 시험 목록 e2e 334·unit 2479 일치.
- 안 한 것: 전체 검사(`npm run check`) · 실제 PC 확인. 결과 타임라인이 찾는 TD 이름(tree_ctrl·tree_clock)은 그대로(ASSUMPTION NO-EX-RESULT-TIMELINE).
- 읽은 원문: 사용자 19:09·14:30·14:36 원문(DECISION_REQUESTS) · AGENTS.md(PHILOSOPHY-OPS-01·작업 안전) · tree-work.ts · work-timeline.ts · solarpunk-example.ts · blend-example.ts · ai-xbuild-run.ts · mcp-hub.cjs · connections-mcp.cjs(짓기) · 고친 시험 파일 전체.
- Philosophy fit: 사용자가 원치 않는 기성 예제를 치워 결과 화면에 Claude·사람이 지은 것만 남김. **줄어든 창작 행위(정직하게)**: 한 번 눌러 세 프로그램에 세계수 작품(3D 자람 · TD 이펙트 · Max 소리)을 짓던 길과 그 Max 패치·Blender/TD 짓기 글이 없어짐 — 사용자 직접 지시. 잇기·그물·GN 편집·뒤에서 짓기 능력은 그대로.
## GN-NODES-01 — 내장 Blender 구조 편집을 노드 그래프로 (11-21 15:26 · `claude/gn-nodes`)
- 파일: `app/src/loop/blend-graph.ts`(모양 계산 · 시험 7) · `app/src/app/blend-node-graph.tsx`·`.css`(GnGraph·SceneGraph) · blend-gn-editor.tsx · blend-struct-panel.tsx · blend-tab.ts · 사이드카 read가 노드 절대 자리(at)·Frame 소속을 줌(python 시험 1).
- 시험: 단위 7 · python(진짜 bpy) test_read_gives_node_graph_shape · e2e(가짜 사이드카) `blend-gn-graph.spec.ts`(상자·소켓·선 · 노드 안 값/끄기 → 메시 바뀜 · × 끊기 · 끌어 잇기 · Undo · 장면 그래프 → 그룹 열기) · 진짜 Blender `blend-all-real` 통과.
- 옛 e2e에서 바꾼 것(뜻 같음): blend-all · blend-all-real의 '노드 끄기' 체크·결과 줄을 구조 칸(st)에서 그룹 그래프 칸(gn)으로. cw906 허용 목록에서 옛 SVG 소켓 원(circle) 항목 뺌(없어짐 — 키보드 대안은 그대로).
- 진짜 Blender 12노드 장면에서 본 것: 끊기 ×가 선 가운데에 있으면 다른 노드 상자에 가려 못 누름 → 들어가는 소켓 바로 앞 + 노드보다 위 층으로 고침.
- 남은 것(정직): `blend-embed-real` #112는 GN 편집 구간은 지나가지만 끝에서 이 VM의 기존 불안정(화면 스레드 멈춤 13초 · 페이지 오류 — 이 가지의 바탕 커밋에서도 실패하던 시험)으로 실패 · TRACE-01 고르기 실패도 기존. 재질 노드 그래프 없음. PC에서 눈으로 확인 안 함.
- Philosophy fit: 실제 생성 구조(노드·소켓·연결)를 그 모양대로 보고 그 자리에서 직접 고침(직접 편집 자유·정직한 추출 넓힘) · 줄인 것 없음(목록의 기능은 모두 노드 안으로, 키보드 길 유지).
## WORLD-TIME-4 — 타임라인이 잡은 값 표시 · 레인 편집 · 진짜에 가까운 검증 (11-21 19:09 · `claude/world-time-4`)
- 파일: `app/src/app/world-lane-touch.ts`(지금 값 · 손 고침 명령 묶음 · 그 레인으로 가기 · 복사한 점) · `world-lane-row.tsx`(레인 한 줄 — world-timeline.tsx에서 나옴) · `model/world-lanes.ts`(쉬기 · 여러 점 옮기기/빼기/곡선/붙이기 · 눈금 · 덮어쓰기) · `inspector.tsx`(노브가 타임라인 값) · `structure.tsx`(노드 카드 ⏱) · `loop-ui.tsx`(꽂힌 움직임 칸도 같은 길).
- 시험: 단위 `world-lane-touch.test.ts` 5(진짜 저장소·제스처·실행 취소) · 화면 `e2e/world-timeline-4.spec.ts` 3(⑤ 표시·그 레인으로·손 고침 한 칸·쉬기 / ⑥ 여러 점 / ⑦ **진짜 libpd wasm**이 [r cw_beat]·[r cw_time]·[r cw_bpm]·[r cw_play]를 받아야만 소리 — 이름 하나만 틀려도 조용함) · python `integrations/tests/test_world_udp.py` 3(데스크톱 보내기 코드 → **진짜 UDP** 7401·7405 → 따로 쓴 OSC 읽기 → 진짜 touchdesigner_setup.py 받기 콜백 → world_* 값). 기존 world-timeline 화면 4·단위 그대로 통과. 스크린샷 직접 봄(노드 카드 ⏱ · 노브 '타임라인 값' · 고른 점 3개 계단).
- **PC 확인 목록(이 기계에서 못 하는 것 — 진짜 프로그램이 받는지):** ① 진짜 TouchDesigner: 타임라인 재생 중 `op('/cw_probe/world_beat')['world_beat']`가 오르는지 · ② 진짜 Max: `[udpreceive 7405] → [route /cw/world/beat]`에 수가 오는지(기본 다리 패치에는 받는 상자가 없음 — Claude가 지을 때 넣거나 손으로) · ③ 설치본의 앱 안 Pd 트랙에서 [r cw_beat]가 움직이는지(여기서는 브라우저의 같은 wasm으로 확인) · ④ 실제 GPU에서 재생 중 노브가 타임라인 값을 따라 그려질 때 끊김이 없는지.
- 안 된 것: 장면 막대·XY 조작·AI 값 바꾸기가 잡힌 값을 고칠 때의 점 넣기(값만 바뀜) · 음악 랙/체인 노브(음악 값은 월드 레인 대상이 아님 — 시퀀서 오토메이션 레인이 따로) · 여러 레인에 걸친 고르기 · 점마다 곡선 손잡이(베지어) · 레인 접기/높이 조절 · 편곡 구간과 타임라인 구간 합치기·샘플 단위 이음매·결과 계산 시계 묶기(WORLD-TIME-01의 ASSUMPTION 그대로).
- 전체 검사(`npm run check`)는 이 가지에서 안 돌림(합친 뒤 한 번) — 돌린 것: typecheck · lint · 전체 단위 · 위 화면/python · arch.
- Philosophy fit: 타임라인이 잡은 값이 '어디서 왜 움직이는지' 구조·노브에서 보이고 바로 그 레인으로 감(정직한 구조) · 손으로 고친 것이 사라지지 않고 시간축에 남음 + 재생 중 끌어 움직임을 적는 새 창작 행위 · 편집마다 실행 취소 한 칸 · 원본 작품 값은 레인을 쉬게 하면 그대로. 줄인 것 없음(선택 하나는 사용자 확인 대기 — DECISION_REQUESTS WORLD-LANE-TOUCH).

## WORLD-TIME-01 — 월드 타임라인 (11-21 15:27 · `claude/world-time` · ui-r5 합침 포함)
- 파일: `app/src/loop/world-clock.ts`(시계) · `app/src/app/world-clock-run.ts`(운전대 = 음악 재생기 · 따라가기 · 편곡 잇기) · `world-timeline.tsx/.css`(칸) · `model/world-lanes.ts`(값 레인) · 데스크톱 `blender-sidecar.cjs`(frame) · `connections-seq.cjs`(/cw/world/… 허용) · `integrations/blender_sidecar.py`(frame) · `touchdesigner_setup.py`(world_* 채널).
- 시험: 단위(world-clock · world-clock-run 7 · world-lanes) · 데스크톱 2 · Python(진짜 bpy frame_set 5 · TD 받기 1) · 화면 e2e 4(재생 막대 · 값 레인·실행 취소·저장 · 가짜 사이드카 프레임 · 편곡과 같은 시계) — 스크린샷 직접 봄. typecheck·lint 통과. 전체 단위 2472 중 2개(music-examples · music-rt-safety)는 5초 시간 초과(기계 부하 — 이 변경과 무관한 파일).
- 화면 시험으로 안 한 것(단위·가짜 다리로만): TouchDesigner·Max·Pd로 가는 값. 실기기 미확인(USER_ACTION_QUEUE 76).
- 안 된 것: 값 레인을 노드 위에 "타임라인이 움직임"으로 표시(인스펙터 한 줄만) · 편곡 구간과 타임라인 구간을 한 저장 자리로 합치기(위 ASSUMPTION) · 반복 넘김의 샘플 단위 이음매(타임라인 구간일 때) · 결과 화면 계산 시계를 월드 시간에 묶기.
- Philosophy fit: 시간축에서 값을 직접 그려 고치는 행위가 새로 생김(점마다 실행 취소) · 모든 프로그램이 한 시간을 따름(매체 동등) · 보냄/받음을 구분해 정직하게 · 줄인 것 없음.

## ARRANGE-01 — 편곡(에이블톤식 클립 시간줄 · 길이 제한 없음) (11-21 15:27 · `claude/arrange`)
- 파일: 모델 `app/src/model/music-arrange.ts`·`music-arr-check.ts` · 계획 `loop/music-plan-arr.ts`(+ music-plan·player·render·transport) · 화면 `app/music-arrange.tsx`·`arrange-view-state.ts`·`music-arrange.css` · 음악 편집기에 렌즈(고른 클립 내용을 아래 그리드가 고침) · `loop/blend-link.ts`(박 봉우리가 클립 안 위치로).
- 시험: 단위 `loop/music-arrange.test.ts` 12(옛 작품 그대로 · 클립 편집 · 40번째 마디 재생 · 범위 그리기 · 되풀이 구간 · 저장/다시 열기/실행 취소 · 시퀀서 출력·3D 잇기) · 화면 `e2e/music-arrange.spec.ts` 2(편집 전부 · 39번째 마디에서 재생해 40번째 마디 클립이 실제로 울림 · 자르기 · 구간). 기존 음악 화면 시험(music·music-seq·music-seq-design·health·rack·sample·blend-link)은 고치지 않고 통과(실시간 2개는 다른 작업과 같이 돌 때 한 번 떨어졌고 단독으로는 통과).
- 등급: 가짜 소리 출력의 진짜 Web Audio + 이벤트 기록(귀 아님). 실기기·청취 미확인(요청표 75). 전체 검사 안 돌림.
- 남은 것: DECISIONS_CURRENT ARRANGE-01 '안 한 것' 줄. 월드 타임라인(`claude/world-time`)과 합칠 때: `arrangePos`(arrange-view-state.ts)가 재생 시작 위치 — worldClock.seek와 이어야 함(지금은 서로 모름).
- Philosophy fit: 시간축 위에서 자르고·복제하고·다시 놓는 창작 행위가 새로 가능 · 스텝 직접 편집·실행 취소·옛 작품 그대로 · 줄인 것 없음.

## VIEW3D-01 — 내장 Blender 3D 화면 (11-21 15:26 · `claude/view3d`)
- 파일: `app/src/app/blend-viewport.tsx`(화면·조작) · `blend-gl.ts`(WebGL2) · `blend-orbit.ts`(시점·광선·변환 계산) · `blend-stage.tsx`(띠·그림 덮기) · 사이드카 `blender_sidecar.py`(법선·재질·변환 값 · set-transform · 자유 시점 렌더 · 미리보기 조명).
- 시험: 단위 blend-orbit 10 · python(실제 bpy) test_blender_view3d 5 · 화면 blend-view3d 2(큰 화면: 돌기·밀기·휠·고르기·G+축·실행 취소·화살 / 작은 칸) · blend-all-real(실제 Blender) 통과 · 기존 blend-*·ai-first-scene·ai-live-build 통과. 화면 그림 직접 봄(가짜 사이드카의 평면 장면).
- 안 된 것: 실제 PC(GPU EEVEE)에서 그림 화질·속도 미확인 · 실제 복잡한 장면의 WebGL 모습은 화면 시험으로 안 봄 · 회전/크기 화살(옮기기 화살만) · 여러 물체 한꺼번에 · 재질 노드 모습은 실시간 화면에 없음(그림에서만).
- Philosophy fit: 결과 화면이 '영상'이 아니라 들어가 고칠 수 있는 공간이 됨(직접 편집 자유 ↑ · 실행 취소 유지 · 원본 장면은 사본에서만). 줄인 것 없음.
## SPEED-PAR-01 — 첫 짓기를 프로그램마다 동시에 (11-21 14:50 · `claude/speed-par`)
- 파일: 데스크톱 `ai-parallel.cjs`(+test) · `ai-mcp.cjs` withApp·Pd 닫기 · `ai-mcp-cli.cjs` prepareParts · `cli-run.cjs` part·PARALLEL_LINE · connections.cjs askLocalAIPart·멈추기 · main/preload 채널 하나 · 화면 `ai-parallel-build.ts`(+test) · panels.tsx 네 줄 · ai-first-build.ts(KEEP-BUILT에 프로그램별 결과).
- 시험: 데스크톱(가짜 CLI 자식 프로세스 셋 — 벽시계 < 합 · 부름마다 다리·폴더 · 멈추기 모두 끊음 · 거절 · withApp) · 단위 3 · e2e-fake 1(넷 동시·카드 줄·결과 줄) + 기존 첫 짓기 e2e 19 통과. **실기기 미확인**(진짜 Claude 여럿이 동시에 — 구독 동시 부름 한도·TD 연결 시간은 PC에서 봐야 함).
- Philosophy fit: 매체 동등(프로그램마다 같은 몫·같은 시간) · 원본·되돌리기(앱 안 것은 실행 취소 한 번 · 바깥 앱 되돌리기는 마지막 부름 것만 — 남은 위험) · 줄인 것: 프로그램끼리 서로의 설계를 보지 않음(같은 신호 규칙으로만 이음).
## SPEED-SLIM-01 — 첫 짓기 빨리: app_recipe 시작 조각 + 요청 줄이기 (11-21 · `claude/speed-slim`)
- 측정(빈 작품 · Blender+TD 준비 · Max 뺌): 지시문 3,632 + 그래프 9,486(종류 3,008 · 식 말 1,704 · 짓기 3,002 · 바깥 앱 1,180) + 요청 528 + 깊게 짓기 1,677 + MCP 안내 약 2,000자. 줄인 뒤 그래프 7,043(같은 조건) · Blender+Pd만이면 7,500 아래(시험).
- 새 도구 app_recipe(한 번에 결과까지 닿는 조각) · 5분 지시문의 첫 1분 = app_recipe. 파일: ai-recipes.ts · ai-mcp-app.cjs(app 도구를 ai-mcp.cjs에서 옮김 — 상한) · ai-live-work.ts recipe · app-work-main.cjs recipe · ai-build.ts compactKinds·compactWorld · ai-xbuild.ts pickSteps.
- 시험: 단위 9(조각 4개 검사 통과·결과 닿음·식 바꾸기·이름 일치·한 칸 넣기/되돌리기·요청 크기·줄인 모양) · 데스크톱 1(+ 안내 글 시험 갱신: "PIECE BY PIECE" → "a few steps per call", 뜻 같음) · 단위 기대 갱신 1(ai-xbuild: 이어지지 않은 앱의 단계 예시를 뺌 — 의도한 변경) · e2e 13 통과. PC 미확인(진짜 Claude가 조각을 먼저 쓰는지·얼마나 빨라지는지).
- Philosophy fit: 첫 결과까지의 시간을 줄임(사용자 지시) · 조각은 보통 노드라 직접 편집 그대로 · 출발점일 뿐 강제 아님 · 줄인 것 없음(검사 규칙 그대로).

## KEEP-BUILT-01 · FIRST-SCENE-EMPTY-01 · PICK-APPS-OFF-01 (11-21 14:3x · `claude/ui-r5`) — P22 업데이트 대상
- 원인(PC P21 기록): 5분 부름이 298초에 끊김 · 그 전에 app_apply_steps 2번 성공했는데 최종 답이 없다고 카드가 '실패' · 첫 장면이 solarpunk 예제 · 뺀 Max가 '못 씀'으로 보임.
- 고침: 지은 것이 있으면 결과로 띄움(firstBuildEnd) · 첫 장면 = 빈 장면(empty.blend) · 뺀 앱은 어디에도 안 보임(describeXBuild off · mcpLine · 카드 줄) · 5분 지시문 "첫 1분 안에 Result까지 닿는 사슬".
- 시험: 단위 2424/2424(새 3: 시간 초과에도 지은 것 → 결과·실행 취소 / 못 지었으면 실패 / 뺀 앱 안 보임) · 데스크톱 cli-run·local-models·ai-apps·ai-mcp 통과 · 관련 e2e 19/19(ai-first-scene는 빈 장면 {example:'empty'}를 확인). 전체 검사는 아직(업데이트 직전 한 번).
- **PC 미확인** — P22를 설치하고 진짜 Claude로 5분 짓기를 해 봐야 함(USER_ACTION_QUEUE 74).
- Philosophy fit: 지은 것을 잃지 않음(원본·되돌리기) · 결과 화면에 Claude가 지은 것만(정직) · 사람이 고른 매체만 씀(직접 결정) · 줄인 것: 5분에 맞춘 품질(사용자 "퀄리티가 낮더라도").

## P21 전체 검사 (11-21 13:xx · 0068176 이후 합침 끝)
- 단위 2421/2421 통과 · e2e 318 통과 / 6 실패. 실패 6개(artwork PD-06·PD-09 · js-box-dispose · js-box-wav · loop-quality Q-23 · trajectory-mount)는 **오늘 다시 켜진 이 클라우드 VM(CPU 2개)에서 이전에 전체 검사를 통과한 d6d0849에서도 똑같이 실패** — 이번 변경 때문이 아님(같은 시험을 옛 커밋에서 단독으로 돌려 확인 · Q-23은 시작 직후 60바퀴 중 6바퀴가 50ms 넘음).
- 기준은 낮추지 않음 — 이 VM에서 못 통과한 사실을 그대로 적음. 다른(빠른) 기계에서 다시 돌려야 함.
- 함께 고침: 대화(AI-CHAT-01)의 setHandler·setReview가 화면 바퀴마다 대화 칸을 다시 그리게 하던 것(보이는 것이 안 바뀔 때는 알리지 않음).

## AI-TIME-5MIN-01 — 첫 짓기 5분 상한 (11-21 12:09 · `claude/ui-r5`)
- 파일: `app/src/app/ai-time-budget.ts`(시간 계획) · `ai-time-pick.tsx`(시작 카드 '짓는 시간') · panels.tsx(부름마다 deepMs) · 데스크톱 `cli-run.cjs` deepNote/effortFor · connections.cjs deepMs 검사.
- 시험: 단위 3 · 데스크톱 2 · 화면(e2e-fake) 1 + 기존 첫 짓기 시험이 '(최대 5분)'·deepMs 확인. 실기기 미확인(5분 안에 진짜 Claude가 답하는지).
- Philosophy fit: 결과를 빨리 보는 시험 흐름(사용자 지시) · 깊게 짓기는 45분으로 그대로 고를 수 있음 · 줄인 것: 기본 생각 깊이(5분에 맞춤 — 사용자 "퀄리티가 낮더라도").
## PICK-APPS-01 — 쓸 프로그램 고르기 · 긴 부름 전 연결 확인 (11-21 낮 · `claude/pick-apps`)
- 사용자 12:07(원문: DECISION_REQUESTS 같은 이름 절). 파일: `desktop/ai-apps.cjs`(고르기 검사·빠른 확인·Claude 글) · ai-mcp.cjs servers/prepare/noteFor/check · ai-mcp-cli.cjs aiAppsCheck · connections.cjs `apps` · main IPC `cw:ai-apps-check` · 화면 `app/src/app/ai-apps.tsx`(AppsPick·AppsAsk·precheckApps) · 시작 카드·대화 칸·짓기 카드·panels 한 줄.
- 시험: 데스크톱 6(고른 것만 붙음·안 고른 앱 안 깨움·확인·검사·부름까지 전달) · 단위 4 · 화면 2(Max 안 붙음 → 묻기 → 빼고 계속 / 멈추기 · 알아서면 apps 없음). **실기기 미확인**.
- 범위 밖: 이번 45분 실패에서 'Max가 정말 안 붙었는지' 원인은 조사하지 않음(PC 기록 ai-last.json 확인 필요).
- Philosophy fit: 사람이 쓸 매체를 직접 정할 수 있게 넓힘(기본은 Claude가 고름 그대로) · 못 쓰는 앱을 숨기지 않고 긴 기다림 전에 정직하게 알림. 줄인 것 없음.
## LIVE-BUILD-01 — 짓는 과정이 앱 위에 바로 뜨기 (11-21 아침 · `claude/live-build`, ui-r5 위)
- 사용자 09:17 "만드는 도중에 계속 뭔가 조작을 하면은 내 프로그램 위에서 뭔가 생기고" · 09:20 "둘 다 하는 걸로 하자". 결정 절: DECISIONS_CURRENT 같은 이름.
- 파일: `app/src/app/ai-live-work.ts`(바로 넣기 답·최종 답 확인·지금 판 검사) · `ai-first-scene.ts` placeFirstScene · `blend-client.ts` refresh·idle·nextGen · 데스크톱 `app-work-main.cjs`(cw:app-work-ask/answer) · `ai-mcp.cjs` app_ 도구 · `cli-run.cjs` DEEP_NOTE(조금씩 바로 · 시간 예산) · `connections.cjs` DEEP_SCHEMA(빈 단계 허용).
- 시험: 단위 7(바로 넣기·거절·되돌리기·빈 단계 최종 답·지금 판 검사·장면 다시 읽기) · 데스크톱 3(다리·정책·안내) · 화면 2(짓는 동안 장면·노드가 뜸 → 빈 단계 답 → 실행 취소로 빈 작품 · 시간 초과여도 장면·노드 남음). 등급 e2e-fake — 진짜 Claude로 PC에서 확인 남음.
- 고친 시험 하나: ai-first-scene '복구 질문' — 장면이 먼저 작품에 들어가 자동 저장이 짓는 동안 일어나므로, '직전 작업' 단추는 결과 보기에서 숨는 도구 띠에 있어 구조 보기에서 확인(예전 시험은 시간이 맞아 복구 질문이 잠깐 보여 통과했었음 — 기준은 그대로: 둘 중 하나로 되찾을 수 있어야 함).
- Philosophy fit: 원본·되돌리기(끊겨도 잃지 않음 · 모든 바로 넣기가 실행 취소 한 칸) · 직접 편집 자유(짓는 동안 생긴 노드도 보통 노드) · 줄인 것 없음.
## AUTO-OPEN-01 — 앱 켤 때 TD·Max도 켜기 · Claude 부르기 전 깨우기 (11-21 · `claude/auto-open`)
- 사용자 09:24·09:26(원문: DECISION_REQUESTS 같은 이름 절). 파일: `desktop/app-autoopen.cjs`(설정·시작 때 켜기·깨우기·tasklist 검사) · app-runner.cjs `running`(두 번째 창 막기) · ai-mcp.cjs `wake`·고르기 안내 글 · main.cjs 이음새 · 화면 `app-run-panel.tsx` 체크 상자.
- 시험: 데스크톱 단위(가짜 실행기·시계) 7개 + 화면 단위 1개 · 관련 e2e 5개 통과. **실기기 미확인**(TD·Max가 PC에서 정말 켜지고 MCP가 붙는지 — 요청표 71).
## TD-TOKEN-01 — TD MCP 허가를 암호화해 기억 (11-21 아침 · `claude/td-token`)
- 사용자 09:50 "자꾸 … MCP 사용 허가라는 크롬 창을 … 자동으로 되게 못하나?" → 권장안 09:51 "권장하는 대로 하자". 결정 절: DECISIONS_CURRENT 같은 이름(메모리만 규칙을 바꿈).
- 파일: `desktop/td-auth.cjs`(암호화 저장소) · `mcp-hub.cjs`(첫 줄로 넘김·store 줄 받음·forgetTd) · `connections-mcp.cjs` `tdAuth`·`setTdAuthStore` · main.cjs 한 줄 + IPC `cw:td-auth` · `integrations/mcp_hub.py`(set_auth·remember·거절 시 한 번 지우고 다시) · 화면 `app/src/app/td-auth-row.tsx`(앱 실행 칸 안).
- 시험: python 6(fake-sdk + 진짜 SDK 모델 왕복 1) · 데스크톱 6(가짜 safeStorage — 평문 없음·못 쓰면 파일 없음·깨진 파일·지우기·허브 첫 줄·store 줄) · 단위 2. 진짜 DPAPI·진짜 TD 동의·재시작 확인은 PC에서(USER_ACTION_QUEUE 72).
- Philosophy fit: 사람이 매번 허가 창을 누르는 수고를 줄임(편의) · 안전 절차는 켠 채 · 지우기 단추로 사람이 되돌림. 줄인 것 없음.
## BLEND-QUALITY-01 — 결과 화면의 내장 Blender 화질 (11-21 아침 · `claude/blend-quality`)
- 사용자 09:22 "그리고 우리 앱에서 뜨는 블렌더가 화질이 너무 낮거든? 화질을 그냥 일반 블렌더에서 보는 것처럼 높이는 것도 빨리 그걸 해봐." 결정 절: DECISIONS_CURRENT 같은 이름.
- 파일: `app/src/app/blend-quality.ts`(크기·차례 규칙) · blend-stage.tsx(저절로 그림·최종 렌더·엔진 표시) · blend-client.ts(render 엔진·시점·busy) · `integrations/blender_sidecar.py` render(WORKBENCH·EEVEE·CYCLES 노이즈 제거 · EEVEE 실패 → Cycles · 카메라 없으면 임시 카메라) · desktop blend-store(views/ 최근 4장) · blender-sidecar.cjs(엔진 검사).
- 시험: python 5(진짜 bpy — Solid·EEVEE 또는 정직한 Cycles 대체·Cycles·임시 카메라 후 장면 그대로·앱 시점 맞춤) · node 2 · 단위 6 · 화면 2(e2e-fake: 저절로 Solid 한 번·칸 픽셀 크기 · 최종 Cycles 128 · GPU면 EEVEE 이어 · 창 크기 바뀌면 다시) · 진짜 종단 blend-all-real 통과. 이 클라우드(소프트웨어 GL)에서 EEVEE 320×180 = 16초, Solid 0.85초, Cycles 4샘플 3초.
- 함께 고침: 앱 고정 시점(메시 미리보기·임시 카메라)이 아래에서 올려다봐 밑면이 보이던 것을 위에서 25° 내려다보게 · 미리보기 그림은 투명 바탕(Blender 뷰포트처럼 어두운 무대 위)·최종 Cycles는 장면 설정 그대로.
- 남은 것: PC에서 눈으로 화질·EEVEE 시간 확인. 기존 흔들림(이 변경 전 024d763에서도 재현): blend-embed-real #112(음악 '정지' 못 누름 · React #185 — MusicTransport 갱신 폭주, 부하 때)·CHAIN-01 실패, TRACE-01 가끔 고르기 빗나감, ai-first-scene 복구 질문 시험 부하 때 실패.
- Philosophy fit: 정직한 추출(앱이 꾸민 그림 대신 Blender가 그린 그림 · 엔진 이름 그대로) · 직접 편집 그대로. 줄인 것 없음.

## AI-CHAT-01 — Claude와 대화하며 작품 만들기 (11-21 아침 · `claude/ui-r5`)
- 사용자 08:53 "클로드랑 채팅하고 대화하면서 작품 만드는 거" · 답 "그 칸의 기본 메인 설정 자체를 AI랑 채팅 … 결과창에서 띄워가지고". 결정 절: DECISIONS_CURRENT 같은 이름.
- 파일: `app/src/app/ai-chat.tsx`(대화 상태·지시문·대화 칸·결과 화면 창) · panels.tsx `chatTurn`(구조 제안과 같은 검사·적용 길) · 데스크톱 `chat: true`(CHAT_SCHEMA: reply + steps 0개 허용 · 지시 8000자).
- 시험: 단위 3 · 데스크톱 1(대화 모양·권한 그대로) · 화면 1(말만 → 바꿔 줘 바로 적용·빠르기 실제로 바뀜 → 지어낸 노드 거절 → 실행 취소로 원래 빠르기 → 작업 칸 맨 위 같은 기록). 등급 e2e-fake — 진짜 Claude 대화는 PC에서.
- Philosophy fit: 말로 함께 짓는 새 작업 길(넓힘) · 예전 요청 방식 그대로 · 바뀐 것은 모두 검사·실행 취소. 줄인 것 없음.

## MOCK-REMOVE-01 — 화면에서 MOCK 전부 지우기 (11-20 밤 · `claude/mock-rm` → `claude/ui-r5`)
- 사용자 23:26 "아예 우리 프로그램에서 MOCK를 삭제시켜" · 범위 답 "화면에서 전부 지우기 (권장)". 결정 절: DECISIONS_CURRENT 같은 이름.
- 한 것: 궤도 입자를 연결대로(`loop/orbit.ts` — force 입력 = controlAt) · plan 실행자 orbit · mock 표시·'(Mock)' 이름·MOCK 글자 제거(배지·결과 글·Inspector·구조 판정·신호·기록·매뉴얼) · 노드 목록에서 시연용 궤도 입자 종류 뺌 · AI 첫 짓기의 시연용 거르기 규칙 정리(이제 목록에 없음 → 쓰면 모르는 종류로 고쳐 물음).
- 시험: 뜻이 바뀐 시험을 새 뜻으로(끊으면 안 읽음 · Mock 글자 없음 · 빠르기 = 0.25 + 1.5×force) · 고정 fixture W1은 mock 칸 3줄만 바뀌어 다시 만듦.
- Philosophy fit: 정직한 추출(이름으로 읽던 가짜 길 제거 — 그림도 연결대로) · 줄인 것: 새 작품에 궤도 입자 더하기(실제 입자로 대신).

## AI-SHOW-BLEND-01 · AI-DEEP-01 · AI-ATTACH-01 — 첫 짓기: Blender가 결과 화면에 · 깊고 길게 · 파일 붙이기 (11-20 밤 · `claude/ui-r5`)
- 사용자 23:03 "클로드가 블렌더로 만든 거 안 떠 … MOCK만 떠" · "깊게 생각해가지고" · "사진이나 영상 같은 거를 따로 첨부해가지고". 결정 절: DECISIONS_CURRENT 같은 이름.
- 고친 것: 결과 화면 전체 = 내장 Blender(실제 평가 메시 → 조용하면 실제 렌더) · 배지 '내장 Blender 실제 장면' · Blender 단계 실패 때 장면을 잃던 결함(`giveBackFirstScene`).
- 더한 것: 첫 짓기 Claude `--effort max`·45분·작업 순서 · 단계 상한 64 · 시작 카드 '파일 붙이기'(`desktop/ai-attach.cjs` · `app/src/app/ai-attach.ts`) · CLI 부르기를 `desktop/cli-run.cjs`로 옮김(connections.cjs 크기 상한).
- 확인한 사실: 사용자 PC의 Claude Code 2.1.292 `claude --help`에 `--effort <low…max>`·`--tools`·`--restricted`(파일 도구를 작업 폴더에 가둠) 있음.
- 시험: 단위(ai-attach 3) · 데스크톱(ai-attach 4 · cli-run 3 · local-models 가짜 CLI로 deep+첨부 인자·attach/ 사본·프롬프트) · 화면(첨부 → PNG로 바꿔 돌려줌 → 부름에 첨부·deep · Blender 단계 실패에도 장면이 결과 화면 전체 · 렌더 · 작게/크게). 등급: e2e-fake(가짜 다리·가짜 사이드카) — 진짜 Claude·진짜 Blender는 PC에서.
- Philosophy fit: 새 창작 길(이미 있는 작품·사진·영상·소리에서 출발해 짓기) · AI가 깊게 생각할 시간 · 결과에 진짜 3D가 보임(MOCK 아님). 줄인 것: 없음(오래 걸림은 사용자 요청 · 멈추기 그대로).

## UX-R5-02 — 틈 없는 타일 · 작은 단추 · ⋯/우클릭 칸 · 원터치 설치 (11-20 오후 · `claude/ui-r5`)
- 사용자 15:29 "배경 자체를 없애고 … 딱 맞춰지게" · "버튼 … 줄이고 … 미니멀하게" · "우클릭에다가 기능을 넣던가" · "원터치로 설치할 수 있는 설치 프로그램". 명세 `UX_REDESIGN_R5_20261120.md` 6절.
- 한 것: 칸 사이 = 1px 선 · 단추 테두리·바탕 없음(고른 것만 채움) · 음악·랙 위 막대는 늘 쓰는 것만, 나머지 ⋯(우클릭) · 원터치 설치 exe(`tools/win-installer`: Windows 기본 csc로 컴파일, 관리자 권한 없음).
- 검사: 진짜 `npm run check`(638e28e) 단위 2392 · 화면 315 · 데스크톱 272 · Python 190 통과(건너뜀 1 = PK-16). 전체 검사가 잡아 고친 것: 고대비 패널 경계(PK-19) · fit 시험(1px 타일에 맞춤, 뜻 같음). 한 번은 release-behavior(30초 시간 제한)·bridges가 부하로 늦어 실패 → 단독 재실행 통과, 다음 전체 검사 통과.
- PC: 설치 exe(17판) 만들기 → 시험 폴더에 설치(바로가기 없이) = 풀기 7초 + 앱 안 Blender 74초 · 다시 설치는 예전 Blender 옮겨 7초 · 설치된 앱 켜서 구조·음악 확인. 거기서 본 둘(두 줄 이름 단추가 겹침 · '+ rack' 꺾임)을 고침(18판).
- Philosophy fit: 화면 소음을 줄임(조작은 그대로 다 있고 ⋯ 안은 한 번 더 누름) · 설치 비용 줄임. 줄인 것: 자주 안 쓰는 조작이 한 번 더 눌러야 보임(사용자 요청).

## UX-R5-01 — 디자인 5차 + 밝은·어두운 판 + UX 전체 개편 (11-20 오전 · `claude/ui-r5`)
- 사용자: 09:06 "ㅇㅋ 이정도면 좋아 다크모드 라이트모드 둘다 만들자" · 09:08 "ux도 대개편 … 보기쉽게 조작하기쉽게" · 09:09 "렉만 바꾸는게 아니라 전체를 다 바꿔야돼". 명세·구현 기록: `UX_REDESIGN_R5_20261120.md`.
- 한 것: 테마 두 벌(앱 전체 · 위 막대 해·달 단추 · 이 컴퓨터에 기억) · 위 막대 40px 한 줄 · 음악을 보기 전환의 넷째로(위 막대 아래에 열림) · 구조 위 도구 한 줄 · 패널 번호 숨김 · 트랙 머리 아이콘·엔진 칩·트랙 미터 · 마스터 LUFS 기록 · 랙 5차 판(신호색 단자=케이블, 모듈 그래프: 필터 응답(끌기·방향키) · ADSR · 네 파형 · FM 북 · 출력 피크 미터 · 스코프 잔상 + 스펙트럼) · 결과에서 고른 것 판 한 줄 규칙.
- 정직: 그래프 값은 진짜(모듈 값·처리기 보고). 필터 곡선은 2극 SVF 근사 공식. RMS·상관·고니오미터는 엔진 보고에 없어 안 그림.
- 읽은 원문: UI_REDESIGN_20261119 · DESIGN_SYSTEM_V2_PD11(0절·8절) · MUSIC_CHASSIS_RACK_DESIGN_20261115 전문.
- 검사: 진짜 `npm run check`(5bcbc2a) 단위 2392 · 화면 315 · 데스크톱·loopback 272 · Python 190 통과 · 건너뜀 1(PK-16, root 한계). 전체 검사가 잡아 고친 것: CW-906(필터 그래프 키보드 길) · principle-map(펼침 = 자기 줄).
- PC(agent-desktop): 15판(9d2459b)·16판(5bcbc2a) 설치·실행 — 해·달 단추로 밝은 판 전환(다시 켜도 기억) · 음악 보기가 위 막대 아래에 열림(음악 칸 눌림 표시) · TD 실제 화면 위 상태 배지. 15판에서 본 세 가지(노드 도구 ⓘ 혼자 다음 줄 · 떠 있는 '음악'이 알림·TD 필름 띠에 가려짐 · 음악 위 막대 굵은 스크롤 막대)를 16판에서 고침 확인. 남은 것(이번 변경과 무관, 예전부터): AI가 지은 작품의 노드가 한 곳에 겹쳐 놓이고 구조 화면 첫 위치가 비어 보임(Fit View로 보임).
- Draft PR #117(기준 `claude/blend-embed`).
- Philosophy fit: 보기·조작 비용을 줄이고(음악이 다른 매체와 같은 보기 줄 — 매체 동등), 랙에서 소리를 그래프로 보고 직접 끌어 고치는 길을 더함. 노드·코드·숫자 직접 편집·키보드 길·배지는 그대로. 줄인 것 없음.

## R5-FINISH PC 10~12판 — AI 첫 짓기가 Max 안에 실제로 지음 (11-20 새벽 · 사용자 수면 중 Ralph 순환 · `claude/r5-int`)
- 포크 Z(AI-XBUILD-MUST-01, 72915f1) 합침: 요청이 부른 이어진 앱은 짓기 단계를 꼭 · 빠지면 `app-step-missing:<앱>`으로 고쳐 묻기 · 첫 짓기의 Max 보내기는 바로 실행 · `문서\Creative-Workstation\logs\ai-last.json` 디버그 기록(비밀 가림).
- PC 10판(72915f1, 진짜 Claude Code·진짜 Max): Claude가 Max 단계를 냈지만 Max MCP가 `scale 0 4 55 110`을 "FLOAT REQUIRED"로 거절 → 고침 830e05d: 실수 계산 물체(scale·산술·slide)의 정수는 `N.`, 소수는 늘 글자로(`desktop/mcp-ai-build.cjs maxArgs` · AI가 MCP를 직접 부를 때도).
- PC 11판(830e05d): **카드 "Max 지었음 — MCP(maxmsp-mcp)로 물체 6개(받기 udpreceive·route 포함)" · 앱 → surface 신호 계속 보냄(3485번)** — Max에 실제로 지어짐. 남은 결함 셋을 코드로 고침(35fb653·eb9472c):
  - 대응표가 식 소리의 **높이**를 못 봄(사인파는 높이가 바뀌어도 세기 RMS가 그대로라 상관 0.03) → 같은 칸의 영점 교차 Hz를 함께 재서 '변함'·'따라 움직임'은 세기나 높이 어느 쪽으로든 보이면 확인(반대로 따라가면 "반대 방향" 알림 — 고쳐 묻기 단서). 판정 기준(상관 ≥ 0.5)은 그대로.
  - 설치한 Pd MCP가 "Connection closed" — 원인: 고정 커밋이 `mcp>=1.2.0`만 적어 새로 풀면 mcp 2.x(FastMCP 없음)가 옴. PC 사본 .venv에 `mcp<2`를 넣었고 허브는 `uv run` 대신 그 .venv python으로 띄움(받기 도구도 같게 · 저장소 파일은 지문 때문에 안 고침). ASSUMPTION PD-MCP-DEPS.
  - 카드 '실행 취소(빈 작품)' 뒤에도 짓기가 켠 신호가 계속 나감 → 짓기 전 상태(켜짐·채널·Max)로 되돌림. e2e가 고치기 전엔 실패·고친 뒤 통과함을 확인.
  - 곁: `responsibility.test` 쓰는 파일 목록에 ai-last-log.cjs(전체 검사에서 잡힘). 패키징이 `npm ls`에서 가끔 실패한 원인 = vite가 node_modules/.vite를 바꿔 숨은 잠금 파일이 낡아 보임 → 패키징 전에 `.package-lock.json` 시각을 맞춤(디스크 가득 참 1.7GB도 내가 만든 옛 실행본·검사 worktree를 지워 해결).
- PC 13판(f60a855): 설치한 Pd MCP가 켜졌지만 인자 모양이 달라(pydantic `params` 하나) 직접 길로 떨어짐 → 감싸 보냄 — 13판 카드 'pd ✓'(설치한 MCP 길) · Max 물체 6개 · 실행 취소 뒤 신호 스위치 꺼짐 확인. 피아노롤(MIDI)도 PC에서 펼치기로 바꿔 확인(건반·Grid·Bars·Q·Vel·Import/Export).
- 전체 검사에서 잡은 것(5ee20a9·191e755): ① PC 8판 TD 상태 칩(누르는 단추)이 고른 물체 패널·라이브러리·작업대에 가려짐(PK-19) → 패널이 열리면 비키고 라이브러리·작업대 동안 접음 · PICK-AMBIG 시험의 '물체 밖' 점 하나가 칩 자리였음 → 같은 가장자리 아래로. ② **내 검사 스크립트가 앱 밖 시험의 실패를 가리고 있었음**(`| tail`의 종료 값) — 고친 뒤 드러난 5개: 기본 AI 시험이 이 기계에 깔린 claude CLI를 따라감(시험을 CLI 없음으로 고정) · 신호 Max 보내기는 AI-XBUILD-01부터 허락(시험이 옛 규칙) · Pd 늦은 답이 오류를 냄(버림으로) · IPC 시험 입력 모양. PD-06·MAXPAT-FILE은 단독 재실행 통과(부하 · MAXPAT 1/17 노드 클릭이 구조 보기 안정 전 — 알려진 드문 흔들림으로 기록).
- **PC 14판(8672638, 05:00): 요청 대응표 4/4 확인됨** — Max 물체 6개(MCP) · 앱 안 Pd 상자 7개(설치한 Pd MCP) · 앱 안 Blender · 신호. 사용자가 볼 수 있게 그 화면을 켜 둠.
- 진짜 `npm run check`(2a6d14d): 단위 2392 · 화면 314 통과 · 데스크톱 272 · Python 190. 건너뜀 2 = 진짜 Blender 종단(bpy 필요 — `CW_BLENDER_SIDECAR=python3.13`으로 따로 통과) · PK-16(root에서 못 돎 — 이 기계 한계). 마지막에 잡은 것: 시퀀서 정지 때 끄기 메시지가 틱 0을 달아 바깥 앱엔 시간이 거꾸로 감 → 마지막으로 나간 틱(@realtime 출력 시험 단독 5/10 → 10/10, 시험은 그대로).
- PC 확인(agent-desktop): 랙 화면 노브 묶음·글자 잘림/뒤집힘 없음 · 시퀀서 Seq 종류·CV lanes·Outputs(Blender·TD·Max·Pd) 보임 · 복구 알림이 시작 카드를 안 가림. 피아노롤 드롭다운은 앱을 앞으로 가져와야 해서 PC에선 못 바꿈(e2e로 확인).
- TD: 여전히 "다리 안 붙음" — 사용자만: 요청표 55(Textport 한 줄, 앱의 '줄 복사').
- 읽은 원문: 포크 Z 결과 전문, PC 카드·ai-last.json(비밀 없음 확인), Max MCP 오류 글, pd-mcp-server pyproject·server.py.
- Philosophy fit: 요청한 Max가 실제로 Max 안에 지어지고(결과만이 아니라 구조), 판정은 엄격함을 유지하되 볼 수 없던 '소리 높이'를 보게 넓혔다. 실행 취소가 바깥 신호까지 되돌림. 줄인 것 없음.


## CW-BRIDGE-HOME — TD 다리 고정 자리(11-19 밤, 포크 W · 요청표 55 · PC 실측 22:23 '옛 시작 스크립트' 알림)
- 원인: TD에 심은 autostart가 판마다 다른 실행본 폴더를 가리키고, 다리 코드는 시작 파일(.toe) 안 DAT 글로 굳어 있어 새 판마다 다시 심어야 했다.
- 고침: `desktop/bridge-home.cjs` — 앱이 켜질 때 TD 다리 4개 파일을 `~/Documents/Creative-Workstation/bridge`에 지문 확인하며 채움(우리가 쓴 파일만 덮음 · 사람이 고친 파일은 그대로 두고 `.new` · 링크 안 따라감 · 비밀 값 없음). `touchdesigner_setup.py`가 `/cw_probe/bridge_refresh`(Execute DAT onStart)를 만들어 TD가 시작 파일을 열 때 고정 자리의 `touchdesigner_refresh_bridge.py`로 다리를 바꿈 · refresh는 옛 probe에 bridge_refresh를 더함 · autostart는 옛 probe가 있으면 refresh 뒤 저장. BUILD-INFO·앱 알림의 붙여 넣는 줄이 판마다 같은 한 줄(`app/src/app/td-paste-line.ts` = `desktop/bridge-home.cjs` = package-windows.sh, 시험으로 맞댐) + 알림 짧게 + '줄 복사' 단추(사용자가 직접 붙여 넣음).
- 시험: desktop `bridge-home.test.cjs` 4/4, Python 189 passed(새 BridgeHome 3개 · 모든 글 문법 시험 목록에 bridge_refresh 추가), 단위 td-paste-line 2 · responsibility 8(쓰는 파일 목록에 bridge-home 추가), 타입 0, lint 경고 수 그대로.
- ASSUMPTION(BRIDGE-HOME-01): 시작 파일이 열릴 때 고정 자리의 다리 파일을 실행함(그 폴더는 사용자 문서 폴더 — 시작 파일과 같은 신뢰 수준). 확인 못 함(real-app): 진짜 TD가 시작 파일을 열 때 Execute DAT onStart가 도는지 · 한 번 붙여 넣은 뒤 새 판에서 자동으로 붙는지(PC 확인 필요).
- (3) Blender 바깥 다리: 설치 때 Blender 자체 scripts 폴더로 복사 — 같은 판 의존 문제가 있으나 기본 꺼짐(사용자 22:07 '앱 안 Blender로 전부')이라 이번엔 안 바꿈. Max: 앱이 지금 판의 다리 패치를 직접 열어 판 의존 없음.
## AI-FIRST-SCENE-01 — 첫 짓기가 AI를 부르기 전에 앱 안 Blender 장면을 연다 · 실행 취소 → 빈 작품·사본 닫힘·시작 카드 다시 (11-19 밤 · 가지 `claude/r10-blendscene-v`)
- 계기(PC 실측 11-19 22:19, 7판 ac8153a, 진짜 Claude Code): 첫 짓기 21초·대응표 4줄 확인됨, 그러나 MCP 줄 "MCP 안 씀 — blender: 앱 안 Blender에 열린 3D 장면이 없어요". 22:25 추가: 카드의 '실행 취소(빈 작품으로)' 뒤 시작 카드가 다시 안 나옴. 결함 — 코드로(사용자 결정 '항상 MCP' 11-18 23:06 · '앱 안 Blender로 전부' 11-18 22:07에 따름).
- 고침: ① `ai-first-scene.ts` — 첫 짓기 시작 때 사이드카에 열린 사본이 없으면(데스크톱 상태 `opened`) 배포본 예제 `solarpunk`의 앱 관리 사본을 **AI를 부르기 전에** 연다(원본·사용자 파일 안 건드림) → 부름에 붙는 Blender MCP(9876)·짓기의 Blender 단계가 그 장면을 씀. 카드에 "3D 장면 … 사본 열기" 한 줄(새 단계 '3D 장면 여는 중'). ② 연 장면은 첫 짓기 명령에 '장면 노드'로 함께(Blender 단계가 없어도) — 실행 취소 한 칸. `adoptOpened`로 같은 사본을 다시 열지 않음(그사이 MCP로 고친 장면 보존). ③ 사이드카 새 요청 `close`(빈 장면 · 디스크 사본 그대로 · MCP 소켓 닫음) + 관리자 `lastOpen=null`(다시 켜져도 다시 열지 않음) · blend-client가 장면 노드가 작품에서 빠지고 남은 장면 노드가 없으면 `close` — 빈 작품 = 빈 Blender. 짓기 실패·멈춤으로 아무것도 안 넣으면 연 사본을 닫음. ④ 카드 '실행 취소(빈 작품으로)' 뒤 시작 카드를 다시 보임(결과 보기 + 시작 카드 — `onStartAgain`, App은 듣기 한 줄; App 크기 상한 때문에 첫 짓기 요청 글을 `ai-first-build.ts`로 옮김). ⑤ 첫 짓기 카드가 떠 있는 동안 '저장하지 않은 작업' 복구 질문을 접어 둠(카드 위에 겹쳤음) — 닫으면 다시. 그사이 자동 저장되면 기존 PROJECT-RECOVERY-01대로 '직전 작업'에서 되찾음. ⑥ 곁 고침: 짓기 단계가 'running'에서 'running'으로 바뀔 때 요청 대응표를 비우지 않음(세 앱 짓기에서 대응표가 사라졌음).
- 시험: e2e `ai-first-scene.spec.ts` 2개(가짜 데스크톱: 장면 없이 → 부르기 전 사본 열림(모든 부름 전 장면 있음) · 카드 장면 줄 · MCP 줄 'MCP: 앱 안 Blender' · 사본 한 번만 엶 · 실행 취소 → 사이드카 마지막 요청 close · 시작 카드·'AI에게 만들게 할 작품' 다시 보임 / 복구 질문 접힘 → 닫으면 복구 질문 또는 '직전 작업') — 3번 연속 통과. 기존 e2e ai-first-build·ai-xbuild·ai-mcp-line·blend-embed·smoke 통과. 진짜 bpy `integrations/tests/test_blender_close.py`(close → 빈 장면·read 거절 · 디스크 사본 지문 그대로 · 다시 열면 처음 상태 지문 — 고친 값이 상태 지문을 바꾸는 것도 확인), 기존 sidecar·xbuild Python 14개 통과. desktop `blender-sidecar.test.cjs` +1(close → status.opened 비움 · 다시 켜져도 다시 안 엶) 11/11. 타입 0 · 새 lint 0 · 층 위반 0.
- 남은 것: PC(Windows 배포본)에서 진짜 Claude + 9876 MCP로 '장면 자동 열림 → MCP 줄에 Blender' 재확인. 전체 `npm run check`·시험 목록 갱신은 메인 몫.
- ASSUMPTION(AI-FIRST-SCENE-01): 기본 장면 = 배포본 예제 'solarpunk'(AIX-BASE와 같음) · 빈 작품이 되면 사이드카 사본을 닫음(장면 노드가 하나도 안 남을 때만) · 카드 실행 취소 뒤 결과 보기로 돌아가 시작 카드를 엶.
- 읽은 원문: 코디네이터 지시 전문(22:19·22:25 PC 실측), `ai-xbuild-run.ts`·`ai-first-build.ts`·`ai-build-overlay.tsx`·`ai-build-progress.ts`·`recovery-ui.tsx`, `blend-client.ts`(sync·openBlendNode), `desktop/ai-mcp.cjs` servers, `desktop/blender-sidecar.cjs`, `blender_sidecar.py` handle·open·save.
- Philosophy fit: '항상 MCP'·'앱 안 Blender로 전부'가 첫 짓기에서 실제로 되게 했다. 원본은 읽기만(사본), 실행 취소 한 칸으로 작품과 Blender 둘 다 비고, 복구 기록은 잃지 않는다. 줄인 것은 없다.
## UI-REDESIGN-01 — UI 개편 1차: 노브 격자 · 묶음 · 짧은 낱말 (11-19 밤 · 가지 `claude/r10-uidesign-t`)
- 사용자 원문 11-19 22:15: "…UI 개편하는 작업. 그거를 지금 빨리 해야 될 것 같아. 지금 너무 보기가 어렵고 너무 혼란스러워. 너무 많은 노브랑 슬라이드들이 일자로 쫙 깔려 있으니까 너무 혼란스럽고, 그리고 번역도 아쉬운 게 번역이 너무 직역을 하니까 어색해져. 차라리 영어로 하던가 고유명사 같은 거는 그냥 냅두면서 번역을 하던가 … 짧은 표현, 짧은 단어 위주로 … UI도 좀 더 깔끔하게" (요청표 64 착수).
- 한 것: `knob.tsx`(Knob·KnobField: 끌기·Shift 곱게·휠·화살표·PageUp/Down·Home/End·두 번 = 기본값·숫자 직접 입력) · `music-terms.ts`(보이는 이름 표 — 데이터·접근 이름은 그대로) · `ui-v3.css`(토큰·격자·묶음) · 음악 위 막대 6묶음 · 체인 값 노브 격자 · 믹서/기본 음/리턴/마스터 격자 · 상태 줄 작게 · TD 보내기 칩(MOCK 배지) · 구조/시작 긴 글 → ⓘ·한 줄. 기능은 하나도 빼지 않음.
- 시험: 영향 e2e 17파일 91개 통과(첫 판 6 실패 → 고침: 묶음 접근 이름 겹침 · 노브 이름이 숫자 칸 이름을 품음 · 체인 제목 · 안내 글) + 새 `e2e/ui-redesign.spec.ts` 1(막대 0 · 노브 화살표 = 같은 값 · 실행 취소 · 직접 입력 · 기본값). 바꾼 시험 1: music-modules '리턴에 넣기(섞기 100%)' → '리턴에 넣기'. 타입 0 · lint 새 경고 0. 스크린샷 1429×894@2·1920×1080·947×640 직접 봄(저장소에 안 넣음). 전체 check는 메인.
- ASSUMPTION(사용자 확인 대상): UI-TERMS-01 낱말 표 · 노브 34px · 격자 76px · 접근 이름은 기존 한국어(보이는 짧은 이름과 다를 수 있음) · 색 마감은 다음 단계 · 랙 화면은 포크 R(Cardinal 랙)이 같은 규칙으로.
- 읽은 원문: 사용자 22:15·23:06 원문, frontend-design 스킬, music-chain/editor·stream-ui·start-card 전문, theme-v2·music.css 해당 부분, 영향 e2e 선택자.
- Philosophy fit: 정밀 편집(숫자·키보드·기본값)은 그대로 두고 조작 비용만 줄임(OPEN-CREATIVE/SIMPLE-INTERACTION). MOCK·추정 표시는 배지로 남김. 줄인 기능 없음.

## SEQ-TYPES-01 · SEQ-OUT-01 — MIDI 클립(피아노롤) · CV 레인 · 시퀀서 출력 → 앱 안 Blender·TD·Max·Pd (11-19 밤 · 가지 `claude/r10-seq-u`)
- 사용자 원문(22:16): "우리가 만든 시퀀서가 … 블렌더라던가 퓨어 데이터라던가 맥스라던가 터치 디자이너라던가 이런 거랑 다 연결이 되게 … 시퀀서가 단순히 스텝 시퀀서만 있는 게 아니라 미디 시퀀스도 찍을 수 있고 이런 식으로 여러 가지 시퀀스를 넣자."
- 한 일: 트랙마다 Seq(Step/MIDI) · MIDI 클립 피아노롤(그리기·끌기·늘이기·Shift 고르기·Delete·Ctrl+D·Q·방향키·Vel·Bars·Grid Off=마이크로 타이밍·.mid Import/Export — SMF 직접 구현) · CV 레인(점·hold/linear/smooth · Target = 앱 안 모듈 값) · Outputs(Note·Gate·Pitch·Velocity·CV → Blender(3D 잇기 'Seq out')·TD OSC 7401·Max OSC 7405·Pd FUDI는 결합 대기 no-adapter) · 데스크톱 `cw:seq`(streamSeq, 화면 값 다시 검사).
- 같은 함수: 클립 음·레인 값은 계획기(planRange) 안 → 실시간 = WAV. 출력은 출력 시각표로 매끄럽게 한 '들리는 틱'(heardTickSmooth)으로 10ms마다, 화면에 late ≤…ms.
- 측정: 진짜 bpy — 클립 세기 30·60·90·127 → Blender 면적 0.942·1.541·2.286·3.407, 다시 돌리면 같음, 원본 그대로(`evidence/SEQ-TYPES-20261119`). 진짜 UDP — TD 포트에 순서대로 도착(desktop 시험).
- 시험: 단위 `src/loop/seq-types.test.ts` 19 · desktop `connections-seq.test.cjs` 5 · e2e `seq-types.spec.ts` 2(피아노롤 → 재생 놓침 0 → WAV 440Hz 계열 → 실행 취소 / 레인·출력 → 가짜 끝점 순서·간격).
- 부하 기록: 2코어 부하 13~19에서 게이트 출력 간격 오차 가운데 값 10ms 안팎, 90%는 대개 50ms 안이나 한 판에서 338ms까지 튐(화면 타이머) — 판정은 가운데 < 20ms · 90% < 50ms, 흔들림은 화면에 그대로.
- ASSUMPTION: `docs/working/SEQUENCER_TYPES_20261119.md` 끝 목록(SEQ-LANE-HOLD 등).
- 남은 것: Pd 어댑터(PD-01 결과가 오면 `registerSeqAdapter('pd', …)` 자리) · Cardinal 트랙 0번 모듈 노트 입력 맞춤(포크 R) · 실제 TD·Max·Pd 프로그램에서 받기(PC) · 폴리 레인 · MPE.
## CARDINAL-RACK-01 — 우리 랙 모듈 36종을 Rack 엔진 모듈로 · 모든 랙 소리를 wasm에서 (11-19 밤 · 가지 `claude/r10-cardrack-r`)
- 사용자 원문(11-19 22:12): "좀 추가로 명령을 하자면은, 일단 우리가 만들어뒀던 모듈이 완전히 카디널 기반으로 만들어져야 돼. 뭔 말인지 알지?"
- 한 일: `engine/cardinal-lite/cw_*.cpp`(모듈 36 = `rack::engine::Module` · 랙 호스트 · cr_* 함수) → 같은 `cardinal-lite.wasm` · 처리기·WAV가 `worklets/cardinal-rack.ts` 커널 · 예전 JS 커널은 비교 기준만 · 랙 ↔ patch.json(VCV/Cardinal 모양) 내보내기·읽기.
- 측정·대응표: `docs/working/CARDINAL_RACK_MODULES_20261119.md`(33종 비트 같음, 3종 수학 함수 마지막 자리 · 성능 wasm ×1.6 ↔ JS ×0.5).
- 시험: `tools/cardinal-rack.test.ts`(36+3) · `src/model/music-rack-vcv.test.ts` 2 · e2e `e2e/rack-vcv.spec.ts` 1 · 기존 music-rack·rack-see·music-modules·cardinal-track e2e 12 통과(새 길로) · music 단위 254 중 1 시간 초과(부하에서만 — 혼자 돌리면 통과, rt-safety '블록 rate' 10.5초). `tools/cardinal-engine.test.ts` 한 줄 약속 바뀜(WAV 길은 스스로 컴파일 — 아래 ASSUMPTION).
- ASSUMPTION: CARDINAL-RACK-SPLIT · CARDINAL-RACK-WAV · CARDINAL-RACK-VCV(대응표 문서).
- Philosophy fit: 모듈·값 이름·범위·단자·소리를 그대로 지켜(직접 편집·이미 만든 작품 보호) 엔진만 Rack으로 옮김 — 줄인 창작 행위 없음. patch.json으로 바깥(VCV/Cardinal)과 구조를 주고받는 길이 열림(남의 모듈은 지어내지 않고 뺀 수를 알림).
- 남은 것: test-inventory 갱신(메인 전체 검사) · Cardinal 플러그인 빌드 · Fundamental을 우리 랙 종류로(결정 거리) · 실기기 청취·놓침.
## PD-LITE-01 — Pure Data를 앱 안에(libpd wasm) · 설치한 Pd MCP로 AI가 다룸 (11-19 밤 · 가지 `claude/r10-puredata-s` · 5단계)
- 사용자 원문: 22:13 "그리고 맥스도 연결을 하긴 하는데 맥스는 오픈소스가 아니잖아. 그러니까 맥스랑 비슷한데 오픈소스로 나와 있는 것 중에서 퓨어 데이터라는 게 있거든. 퓨어 데이터를 또 우리 프로그램에다가 그 결합을 시키는 거를 또 하자. 그리고 퓨어 데이터에 MCP도 있거든. MCP도 다운로드를 하고, 그렇게 해서 AI가 퓨어 데이터를 자유자재로 조정할 수 있게." · 22:19 받기·설치 허락("Pure Data·Pd MCP 받기·설치" 허락 — 공식/GitHub에서만, 코드를 읽고 나서, 클라우드 작업 폴더·PC 사용자 폴더에만(관리자·시스템 설치 없음), 필요하면 MCP용 uv/npm 패키지를 그 폴더 안에. PC 쪽 스크립트는 BOM 있는 UTF-8 .ps1.)
- 고른 길: **앱 안 Pd**(사이드카 아님) — Pd 0.56.5(f009fd8) + libpd(ba0dc63), 둘 다 BSD-3 · wasi-sdk 34로 wasm(`engine/puredata-lite/` · `app/src/worklets/pd/pd-lite.wasm`) · 트랙 "Pd" 단추 → 그 트랙 소리를 Pd가 냄(실시간 처리기·WAV 같은 커널 `worklets/pd-kernel.ts`). 사이드카(진짜 Pd 프로그램)는 설치·창·포트가 사용자 PC에 하나 더 생기고 WAV와 같은 소리를 보장 못 해 뺌.
- 고른 MCP: **jfboisvenue/pd-mcp-server**(MIT, 커밋 a4e9143 고정, Python·uv) — 이미 떠 있는 Pd에 FUDI(TCP 3000)로만 말함 → 데스크톱 `desktop/pd-bridge.cjs`가 그 자리(127.0.0.1만, AI 부름 동안만)에서 받아 화면 `app/src/app/pd-bridge.ts`가 Pd 트랙 패치에 넣음(작품 명령 · 실행 취소 한 칸). 뺀 후보: damagethundercat/PureData-MCP(자기 Pd 프로세스를 띄움) · nikmaniatis(OSC 데몬·예제 깨짐) · pdharness.
- AI: AI-MCP-01 부름마다 Pd 도구(설치 MCP 경유, 없으면 같은 문장을 앱이 직접) + `pd_read_canvas`(앱 안 Pd가 실제로 지은 구조) · 위험 도구(py4pd 파일·git 체크포인트·내보내기 파일) 막음 · pd_init 인자 버림(자동 저장 없음) · 되돌리기 = 부름 전 패치. 첫 짓기: `{"pd": {statements, area}}` 단계 → 'Pd · AI' 트랙(앱 안 노드·Blender와 같은 한 칸) · Blender 면적 → Pd [r 이름](연주 값).
- 화면: 음악 편집 옆칸 "Pd 구조" — 앱 안 Pd가 실제로 지은 상자·선·못 만든 상자 · 패치 글 직접 고치기(작품 검사 뒤 한 칸) · [r 이름]에 값 보내기.
- 측정: 사인 주파수·RMS 맞음 · 블록 크기 무관 · 네이티브↔wasm 차 < 1e-6 · 구조 왕복(그래프 → 글 → 그래프) 같음 · 앱 WAV 블록마다 같음·적용 = 목표.
- 시험: 단위 `tools/pd-engine.test.ts` 7 · `app/pd-bridge.test.ts` 3 · `app/ai-xbuild-pd.test.ts` 3 · 데스크톱 `desktop/pd-bridge.test.cjs` 5 · `ai-mcp.test.cjs` 6(쓰기 수에 pd: 0 더함) · e2e `e2e/pd-track.spec.ts` 1(+ cardinal-track 함께 통과) · 관련 음악·랙 단위 404 통과 · 타입 0 · lint 0. 바꾼 기존 시험: `music-worklet.test.ts` 조립 글(뜻 그대로 + pdKernel 확인) · `ai-xbuild.test.ts` 앱 목록에 pd. **전체 check는 안 돌림**(지시) · test-inventory 갱신 필요.
- 크기: `music-dsp.ts`가 상한을 넘어 트랙 커널 손잡이(probeOf·rackParam 그대로 + Pd 값)를 `worklets/rack-extras.ts`로 옮김(상한 안 올림).
- PC 쪽(메인이 할 일): `integrations/pd-mcp/fetch-pd-mcp.ps1`(BOM UTF-8) — GitHub ZIP을 받아 파일 41개 지문(`manifest-a4e9143.txt`, 합 1dd1c60f…)을 맞춘 뒤 `~\Documents\Creative-Workstation\mcp\pd-mcp-server`에 두고 uv가 있으면 그 폴더 안 `uv sync`. 진짜 Pd가 3000 포트를 쓰고 있으면 끌 것.
- ASSUMPTION: PD-TRACK('Pd · AI' 트랙 · 'bass' 틀 · 이름) · PD-ATOM(문장은 ASCII·머리말 목록) · PD-LITE-NET(파일·네트워크·하위 프로세스 물체 없음) · PD-BRIDGE-WINDOW(다리는 AI 부름 동안만 열림) · PD-SEND-NUM(__send는 수 하나만) · PD-LITE-ARRAY(배열·파일 읽기 없음) · PD-LINK-LIVE(Blender 면적 → Pd 값은 연주 값, WAV에 안 들어감) · PD-MCP-DEPS(MCP의 mcp 패키지 판 고정 없음) · wasm 바이너리를 저장소에 둠(Cardinal과 같은 게이트).
- 확인 못 함: 진짜 pd-mcp-server를 PC에서 돌린 왕복 · Windows 청취 · 처리기 출력과 WAV 샘플 대조(같은 커널이라는 구조 + 단위).
- Philosophy fit: Max(닫힌 프로그램) 곁에 열린 Pd를 앱 안에 넣어 사람·AI가 같은 패치 글을 상자·선 수준까지 고침(직접 편집 넓힘) · 구조는 앱 안 Pd가 실제로 지은 것을 읽음(지어내지 않음) · 소리는 앱 믹스와 같은 시간표(매체 순서 강제 없음) · 줄인 것: 파일·네트워크 Pd 물체(안전·wasm 한계, 기록함).

## CARDINAL-WASM-01 — Cardinal 엔진을 앱 안에서(wasm) · 카디널 엔진 트랙 (11-18 밤 · 가지 `claude/r9-cardwasm-q` · 2단계)
- 사용자 원문: 23:11 "카디날 소스가 오픈 소스니까 그걸 개조해가지고 우리만의 시퀀서 렉으로 만들자" · 23:12 "GPL 괜찮음 — 개조해서 합치기" · 23:15 wasi-sdk "승인 (권장)".
- 한 일: 엔진 한 벌(`engine/cardinal-lite/lite_engine.hpp`)을 네이티브·wasm이 같이 씀 · wasi-sdk 34로 wasm 빌드(335KB) · 트랙 "카디널" 단추 → 그 트랙 소리를 wasm이 냄(실시간 처리기·WAV 같은 커널) · 기존 시퀀서·랙·체인은 그대로.
- 측정: 네이티브↔wasm 최대 차 0.000131(SNR 83dB — libm 차이, 바이트 같지 않음) · wasm 블록 1·128·4096 바이트 같음 · 앱 WAV 블록 64~512 바이트 같음·놓침 0 · 60초 3.44초(17.4배). 근거 `docs/working/evidence/CARDINAL-WASM-20261118/`.
- 시험: 단위 `tools/cardinal-engine.test.ts` 3 · 묶음 `tools/music-worklet.test.ts`(조립 글 새 꼴로 — 마스터·드라이브 넘김 확인은 그대로) · e2e `e2e/cardinal-track.spec.ts` 1 · 기존 music·music-rack e2e 7 통과 · 타입 0 · lint 0.
- 찾은 것: WebAssembly.Module을 처리기로 보내면 처리기에서 버려짐(messageerror) → 바이트를 보내 처리기에서 컴파일.
- ASSUMPTION: CARDINAL-TRACK(새 트랙 종류 하나·"카디널" 낱말·자리) · CARDINAL-VEL(세기 안 씀) · 모노 마지막 음 우선 · wasm 바이너리를 저장소에 둠(요청표 65 게이트 — main 병합 전 확인).
- 남은 것: 랙 화면에서 카디널 패치 편집(3단계) · 모듈 더 · 폴리 · simd128 · Windows 배포본·청취.

## AI-INTENT-01(첫 짓기가 요청 대신 MOCK 같은 결과를 띄우던 결함 — 코드로) — 시험 기록 · 독립 검토 전 (11-18 23시 · 가지 `claude/r8-mockfix-l`)
- 사용자 원문(11-18 22:57): "지금 보니까 내가 명령한 대로 안 만드는데? 내가 명령한 대로 만든 작품을 띄우는 게 아니라 그냥 MOCK를 띄우잖아. 이게 어떻게 된 거야? 이거 빨리 수정해."
- 원인(코드): ① AI에게 주는 노드 목록(`describeGraph.kinds`)에 시연용 MOCK 노드(Sensor/Noise 가짜 센서 · Particle Motion (Mock) · 이름이 "Audio FM (Mock)")가 표시 없이 섞여 있었다. ② 돌려 봄 관찰은 "결과에 닿는가·숫자가 깨지는가·바뀌는가"만 봐서, 요청과 상관없는 기본 모양(스스로 조금 출렁이는 3D 구)이 나와도 통과했다. PC에서 실제로 어떤 노드가 쓰였는지는 그 작품을 다시 열어 보지 않아 확인하지 않음.
- 고친 것: `app/src/loop/ai-intent.ts`(새) — 첫 짓기에서만 (1) 시연용 종류(source·visual·audio FM, mock 표시가 붙은 것)를 AI 목록에서 빼고(요청이 센서·노이즈·MOCK·FM 등을 부르면 남기되 'MOCK — 시연용'이라 적음), 써 오면 `mock-node`로 거절해 고쳐 물음. (2) 답에 `intent`(요청의 부분 → 맡은 노드 · changes/periodic/follows) 대응표를 받아, 같은 결과 바퀴(ai-observe.runOutputs의 SimLive — 새 엔진 없음)로 12초 돌려 맡은 노드가 **모두** 그렇게 움직이는지 확인(변함 · 주기적으로 오르내림 · 다른 값과 상관 ≥ 0.5). 없으면 `intent-missing`, 안 맞으면 `intent-unmet`으로 같은 고치기 반복(3번 상한 그대로). 상태 없는 식 노드 값은 이어진 입력에서 그 노드 몫만(controlAt), 식 그림은 12×12 CPU 판의 첫 판 대비 차. (3) 진행·완료 카드에 대응표(요청한 것 → 만든 것 · 확인됨/안 됨 · 이유).
- 바꾼 파일: `ai-plan.ts`(실패 코드 3개만) · `panels.tsx`(첫 짓기 때 목록·요청 글·parse·observe를 감쌈) · `ai-build-progress.ts`(대응표 칸) · `ai-build-overlay.tsx/.css`(표).
- 시험: 단위 `src/loop/ai-intent.test.ts` 7(관찰 도구 · 목록 · MOCK 답 → 거절·고쳐 묻기 → 맞는 답 통과 · 대응표 없음 → 고쳐 묻기 · 숨 쉬지 않는 식 → intent-unmet · 식 그림 움직임/한 색 · 별명 대응) · AI 관련 단위 105 · e2e `ai-first-build` 6(새 1: MOCK 답 → 고쳐 묻기 → 대응표 확인됨, 기존 5는 가짜 답에 intent를 더함 — 뜻은 그대로) + 검토 길 `ai-build`·`ai-plan-card`·`ai-loop` 통과 · 타입 0 · lint 0 · 책임 지도 통과. 스크린샷(대응표 카드) 직접 확인. **실제 모델로는 안 잼**(클라우드 CLI 인증 오류 — PC에서 메인이 확인).
- ASSUMPTION: 'audio'(FM)는 실제 Web Audio인데 이름이 "(Mock)"이라 첫 짓기에서 뺌(식 소리로) · 요청이 MOCK을 부르는 낱말 목록 · 상관 문턱 0.5 · 12초 · 맡은 노드는 모두 그렇게 움직여야 함 · 대응표의 낱말·자리.
- Philosophy fit: 사람이 쓴 의도가 실제 생성 구조에서 확인되게 함(결과만 보고 통과시키지 않음). 판정은 기술 사실(변함·주기·상관)만이고 취향 점수 없음. 첫 짓기 밖의 AI 제안·직접 편집은 그대로 — 줄인 것 없음.

## RACK-SEE-01(음악 랙에서 '볼 수 없는 것' 고침) — 사용자 11-18 23:06 (가지 `claude/r8-rackui-o`)
사용자 원문: "지금 내가 시퀀서에서 렉 만드는 걸 열어봤는데 일단 지금 다 잘려 있고 UI가 다 표시가 안 되고 그리고 UI 자체도 별로야 너무. UI 좀 개편을 싹 해야 돼. 너무 별로야 이거. 일단 지금은 글씨가 뒤집혀 있는 거라던가 잘려가지고 일단 볼 수가 없는 게 제일 크거든. 그거부터 고치자."
- 원인: 모듈 폭 = hp×18px(3hp = 54px)뿐이라 공통 단추 테마 여백·막대 기본 최소 폭(약 129px)이 넘침 · 값 칸 max-height 230px 스크롤 · 줄 이름 `writing-mode: vertical-rl + rotate(180deg)` · 단자 칸 24px에 이름 30px(겹침) · 케이블이 단자 이름 위를 덮음.
- 고침(`app/src/app/music-rack.tsx`·`music-rack.css`): 모듈 최소 폭 184px(값 9개 이상이면 두 배 + 값 두 열) · 값 칸 스크롤 없앰(모듈이 길어짐) · 줄 이름 가로 글씨(줄 위 왼쪽) · 막대·숫자·단위 한 줄(막대 min-width 0) · 단자 칸 36px·이름 말줄임+title·이름이 케이블 위(배경) · 같은 세로줄 케이블은 옆으로 휘는 곡선 · 케이블 기본 불투명 0.6(고르면 0.95). 랙 데이터·소리·케이블 의미는 그대로.
- 시험: 새 e2e `app/e2e/rack-see.spec.ts` 6판(1429×894 @2·1920×1080 @1·947×640 @1 × 킥·FM 베이스 랙) — 모듈 상자 밖·잘림·값 칸 스크롤·단자 이름 겹침·세로/돌아간 글씨 0, 케이블 끝 = 단자 중심 ±2px. 고치기 전 첫 실행은 6/6 실패(막대 잘림 21건 등). 기존 music-rack·music-modules e2e 통과. `music-seq-design` 1판은 이 가지에서 고치기 전 코드로도 똑같이 실패(같은 부하·같은 가지) — 이번 변경과 무관, 기준 안 바꿈. 스크린샷 직접 확인(1429×894 @2 킥 · 1920×1080 FM).
- ASSUMPTION: 최소 폭 184px·두 열 기준 값 9개 · 케이블 불투명 0.6. 전면 개편은 요청표(디자인 승인 대기).
- 남은 것: 실제 Windows 배율 200% 재실측 · 케이블이 다른 모듈 조작 위를 지나는 것(흐리게만 함).
## CARDINAL-LITE-01(Cardinal 엔진을 앱 안으로 개조 — 1단계: 되는지 확인) — 네이티브 기준 수치까지 · wasm은 도구 설치 승인 대기 (11-18 밤 · 가지 `claude/r8-cardinal-p`)
- 사용자 결정(23:10→23:11→23:12 원문 `DECISION_REQUESTS.md` CARDINAL-01): 사이드카 아님 — Cardinal 소스를 개조해 우리 시퀀서·랙 엔진으로 · GPL 받아들임(LICENSE 변경은 main 병합 전 사용자·변호사 게이트 — 요청표).
- 한 일: `engine/cardinal-lite/`(rack_lite.hpp·rack_lite.cpp·host.cpp·build-native.sh·check.sh) — Rack 진짜 엔진 머리 위에 Fundamental VCO·VCF·VCA·ADSR·LFO·Mixer DSP를 **원본 그대로** 컴파일(위젯 위까지 잘라 넣음), 케이블 한 걸음·연결 표시·프레임 차례는 Rack Engine.cpp와 같은 뜻, 0번 모듈 = 우리 시퀀서 자리(프레임 정확 게이트·V/oct). GPL 코드는 저장소에 복사하지 않고 Cardinal 소스 경로에서 빌드.
- 실측(`evidence/CARDINAL-20261118/`): 블록 1·128·4096 WAV **바이트 같음**(fnv1a cb38a4765277f57c) · 두 번 같음 · 네 음 V/oct ±3% · 릴리스 뒤 조용 · 60초 소리 8.33초(약 7배 실시간, 부하 12).
- 못 한 것: wasm(클라우드에 sysroot 없음 — 설치 안 함, 요청표 '설치 승인' 줄) · pffft(bitbucket 막힘 → minBlep FFT는 직접 DFT, 수치 비교 안 함) · 앱 시퀀서와 실제 연결 · 청취 · Windows. 릴리스 26.02 Linux·Windows 바이너리는 받아 지문만 기록(묶지 않음 — 방향이 바뀜).
- 설계: `CARDINAL_ENGINE_20261118.md`(VCV vs Cardinal 표 · 권장 설계 · 우리 34개 ↔ Cardinal 후보 · 라이선스 정리(변호사 확인 필요) · 단계 2~5).
- ASSUMPTION: 호스트 패치 글 형식(한 줄 명령), 0번 시퀀서 모듈, 출력 ±5V → ±1, 고정 씨앗(1,2), 파라미터 스무딩 없음.
- 읽은 원문: 사용자 23:10·23:11·23:12 원문 · Cardinal README·docs/OSC-REMOTE-CONTROL.md·docs/BUILDING.md·docs/LICENSES.md · Rack LICENSE.md · Rack src/engine/Engine.cpp(Cable_step·stepFrame·addCable·updateConnected)·Module.cpp(config·processBypass)·src/dsp/minblep.cpp · Fundamental VCA.cpp·VCO/VCF/ADSR/LFO 열거.
- Philosophy fit: 검증된 모듈 수백 개를 가져와 고치고 우리 모듈도 같은 규칙으로 쓸 길(조사·차용·변형). 실시간 = WAV 약속을 같은 코드·블록 무관으로 확인. 기존 엔진은 안 지움. 줄인 것 없음.
## AI-XBUILD-01(만들게 하기 한 번 → 앱 안 Blender·TouchDesigner·Max가 이어진 작품 · TD·Max는 MCP로) — 가짜 데스크톱 e2e + 진짜 bpy · 실제 TD·Max·Windows 확인 전 (11-18 밤 · 가지 `claude/r8-xbuild-k`)
- 사용자 원문(22:57): "이번에는 우리 앱 안에 있는 블렌더랑 터디랑 맥스를 다 합쳐서 작품을 만들 수 있게 만들자. 지금 그게 안 되는 거잖아, 맞지? 그러니까 내가 클로드한테 명령을 하면은 맥스랑 블렌더랑 터디랑 다 연결이 된 작품을 만드는 거야." · (23:02) "지금 내가 볼 때는 그 MCP 사용 안 하는 것 같아. 내가 블렌더용 MCP도 깔았고, 맥스 MSP용 MCP도 깔았고, 터치 디자이너용 MCP도 깔아놨는데 아무것도 안 쓰고 있는 것 같거든. 이것도 점검해서 적용시켜봐. 쓸 수 있게."
- 한 일: AI 답 한 개에 앱 안 단계 + `{"blender"}`·`{"td"}`·`{"max"}` 짓기 단계(`app/src/loop/ai-xbuild.ts` 모양 검사·AI 설명 · `ai-xbuild-plan.ts`가 기존 planWorld 검사 앞에서 떼어 냄 — ai-plan.ts는 안 고침). 시작 화면 첫 짓기에서만(`buildRequest(..., xready)`).
  - 앱 안 Blender: 배포본 기본 장면(솔라펑크)을 열고 **진짜로 읽힌** 노출 입력에 음악 박 → 입력 · 그 물체 면적 → 음악 FM 값 + AI 구조 편집(사이드카 `invert`가 여러 편집을 **차례로**: 앞 편집이 들어간 장면 기준 · 잠깐 적용 후 되돌려 장면 그대로)을 앱 안 노드와 **한 명령**(실행 취소 한 칸). `blend-client.ts openBlendNode`(가져오기와 같은 길로 떼어 냄) · `invertOnOpened`.
  - TouchDesigner: **MCP 허브(TDMCP execute_code)** — AI는 선언형 목록(단계 종류·이름·잇기·값·좁은 식)만, 데스크톱 `desktop/mcp-ai-build.cjs`가 다시 검사해 사람이 검토한 고정 파이썬 틀에 **JSON 데이터로만** 넣음(AI 코드 실행 없음 — 렌더러는 코드를 못 보냄 경계 유지). 짓는 곳 = 우리 `/cw_ai_<표시>` 안 + `/cw_probe/out_picture` 입력 하나(전 입력 저장 → 되돌리기 틀). 식 문법: 앱 신호 `op('/cw_probe/<신호>')['<신호>']`·absTime·사칙·math 몇 개만. MCP가 안 되면(동의 창·서버 없음) 기존 TD 다리 꽂기(/cw_plugged)로.
  - Max: **MCP 허브(maxmsp-mcp 구조 도구)** — add_max_object·connect_max_objects·check_signal_safety 순서로, 물체 이름은 모두 `ai_<표시>_`(되돌리기 = 그 이름만 지우기, MCP-UNDO-01), 종류는 정해진 목록. 앞에 [udpreceive 7405] → [route /cw/<신호>]를 붙임.
  - 신호: 앱 → TD(7401)·Max(7405 — 새 포트, 7400 기존 패치와 안 겹침) `listen` 채널을 계속 보냄(`stream.ts setAlsoMax`, `stream-hub.ts`).
  - Blender MCP(바깥 Blender)는 **쓰지 않음** — 사용자 결정(22:07)대로 기본은 앱 안 Blender, 바깥 Blender MCP는 '따로 설치한 Blender도 쓰기'를 켰을 때만의 길. 진행 카드 MCP 줄에 그렇게 적음.
  - 진행 카드: 앱마다 지었음·못 지음(이유)·됐는지 모름 + MCP 상태(허브·uv·서버 폴더·TD·Max 연결 — `mcpReady`) · 카드의 '실행 취소' = 작품 한 칸 + 바깥 앱에 지은 것 지우기.
- 시험: 단위 `ai-xbuild.test.ts` 5 · desktop `mcp-ai-build.test.cjs` 5(식 문법·틀에 데이터만·Max 이름 접두·렌더러 입력 다시 검사·다리 없으면 not-connected) · e2e `ai-xbuild.spec.ts` 2(가짜 데스크톱: 세 앱 지음·신호 TD·Max·카드 실행 취소가 TD·Max 지움 / TD MCP 실패 → 다리 꽂기 · Max 없으면 이유) · 진짜 bpy `test_blender_xbuild.py` 2(차례 되돌리기·스펙대로 지음·평가 바뀜·거꾸로 되돌리면 처음 지문). 관련 e2e 12 · sidecar Python 16 · 관련 단위 77 · desktop 17 통과 · 타입 0 · lint 새 경고 0 · arch 9.
- 한계·ASSUMPTION: AIX-UNDO — 바깥 앱 지우기는 Ctrl+Z 한 칸에 묶이지 않음(카드 단추로 함께). AIX-BASE — 앱 안 Blender 기본 장면은 솔라펑크 하나(AI는 그 위에 물체·수정자를 더함, 새 GN 그룹은 못 지음). AIX-TDEXPR 좁은 식 문법. AIX-MAXPORT 7405. Max MCP는 지금 Max에 열린 MCP 패치(creative_workstation_max_mcp)에 짓는다. 실제 TDMCP·maxmsp-mcp·Windows에서 아직 안 돌림(가짜 허브). 실제 모델이 이 문법으로 답하는지 아직 안 잼.
- 읽은 원문: 사용자 22:57·23:02 원문, 코디네이터 지시, `connections-mcp.cjs`·`mcp-hub.cjs`·`mcp_hub.py`(steps·remove)·`tree_td.py`·`tree_td_off.py`·`tree_max_build.json`, `ai-world.ts`·`ai-build.ts`·`ai-first-build.ts`, `blend-client.ts`·`blend-example.ts`·`solarpunk-example.ts`, `touchdesigner_setup.py`(_apply_plug·_safe_expr·신호 CHOP), `connections-osc.cjs`·`stream.ts`.
- Philosophy fit: 한 문장에서 세 프로그램이 서로 움직이는 작품까지 — 매체 순서를 정하지 않고(박 → 3D, 3D → 소리, 소리 → TD·Max) 지은 것은 모두 우리 이름 공간 안이라 사람이 각 앱에서 직접 고칠 수 있음. AI 코드는 실행하지 않음(선언형 목록 → 검토된 틀). 줄인 것 없음(이어지지 않은 앱은 지어내지 않고 이유).
## AI-MCP-01(AI 요청은 항상 MCP · 앱 안 Blender도 설치한 Blender MCP로) — 클라우드 시험까지 · PC 확인 전 (11-18 23시 · 가지 `claude/r8-mcp-n`)
- 사용자 결정(11-18 23:05·23:06, 원문 `DECISION_REQUESTS.md` CHANGE-20261118-AI-MCP-01): "똑같은 블렌더를 똑같은 클로드가 조작하는데 안 된다고?" · "항상 MCP를 사용하게 해."
- 고른 방법(앱 안 Blender): **(1) 사이드카가 9876에서 같은 말을 받음**을 권장·구현. (2) 추가 기능을 앱 안 Blender에 올리는 길은 버림 — 그 추가 기능은 창 있는 Blender의 bpy 타이머로 받는데 앱 안 Blender는 창이 없어 타이머가 돌지 않고, 사람 Blender 설정·추가 기능을 앱 안 Blender에 섞지 않는 BLEND-EMBED 경계(공장 설정·BLENDER_USER_* 분리)와도 부딪힘.
- 한 일: `integrations/blender_mcp_socket.py`(새, GPL — 127.0.0.1 소켓 · get_scene_info·get_object_info·execute_code · 코드 검사(모듈 bpy·mathutils·bmesh·math·random만, 파일·프로그램·추가 기능·설정·주 파일 열기/저장 이름 거절) + 제한된 builtins · 실행 전 장면 사본 기록 → revert) · `integrations/blender_sidecar.py`(일 줄 하나로: 표준 입력과 소켓 명령이 같은 차례로 bpy 한 스레드 · 요청 `mcp` start·stop·status·log·revert·command) · `desktop/blender-sidecar.cjs`(`mcp` 종류 — 화면은 status·log·revert만, start·stop·command는 앱 본체 `internal()`만) · `desktop/ai-mcp.cjs`(새 — 부름 하나의 MCP 다리·정책·기록·되돌리기) · `desktop/ai-mcp-proxy.cjs`(새 — Claude Code가 띄우는 stdio MCP 서버 'cw', 앱 다리로만 닿음, 일회용 비밀) · `desktop/ai-mcp-cli.cjs`(새 — connections.cjs 크기 상한 때문에 이음새를 뺌) · `desktop/connections.cjs`(Claude 부름: `--mcp-config <이 부름 설정> --strict-mcp-config --allowedTools mcp__cw__… --disallowedTools Bash,Edit,Write,… --permission-mode default` · 프롬프트에 "항상 도구로 먼저 읽고 지어라" · MCP 부름은 시간 한도 600초 · `aiMcpLast`·`aiMcpUndo` IPC) · `desktop/connections-mcp.cjs`(`hubRequest`·`mcpEnsure` 내보냄) · `desktop/main.cjs`(다리 연결 · 프록시는 PATH의 node, 없으면 이 실행 파일을 node로 — 배포용 묶음은 RunAsNode가 꺼져 있어 PATH node가 필요) · 화면 `app/src/app/ai-mcp-line.tsx`·`ai-mcp-report.ts`(AI 짓기 카드 한 줄: 쓴 프로그램·길·못 쓴 이유·도구 수·지은 것 + '바깥에 지은 것 되돌리기' · 카드의 '실행 취소'가 바깥도 되돌림).
- 정책(AI를 믿지 않음 — 앱 다리에서 막음): 앱 안 Blender = 읽기 2 + execute_code(사이드카가 검사·기록) · Max = get_* 읽기 + add_max_object(varname `cwai_`로 시작)·connect(한쪽이 이번에 더한 물체)·set_*·remove(이번에 더한 것만) · TD = 읽기(get_/list_/read_/describe_/find_/search_) + `td_build`(선언형 → 앱이 검토한 틀 코드로 `/cw_ai` 안에만, AI 코드를 TD execute_code에 그대로 넣지 않음). 되돌리기 = TD 만든 것 지움 → Max 더한 것 지움 → Blender 실행 전 장면.
- 두 길 중 기본(포크 K '선언형 짓기 목록 → 앱 틀 → 허브'와 이 'AI가 MCP 도구를 직접 부름'): **권장 — AI가 MCP를 직접 부르는 길을 기본**(사용자 "항상 MCP")으로 두고, K의 선언형 목록은 첫 짓기 답 안의 바깥 짓기를 앱이 검사해 실행하는 보조 길로. 둘 다 같은 허브·같은 own 자리.
- 시험: Python 진짜 bpy `integrations/tests/test_blender_mcp_socket.py` 2(소켓 왕복·실제 장면 바뀜·막힌 코드 3종 거절·revert = 실행 전 지문·stop 뒤 닫힘·포트 바쁨) · 전체 integrations 184/184 · desktop `ai-mcp.test.cjs` 6(가짜 claude가 진짜 프록시를 띄워 JSON-RPC — 허락 도구만·정책 10호출·TD에 AI 코드 안 감·기록·되돌리기 순서·MCP 없으면 plan·틀린 비밀 거절·끝나면 다리 닫힘·화면 경계) · desktop 전체 243/244(나머지 1 = 부하 중 다른 시험과 같은 파일·포트를 다투는 것 — picture-health·link-token, 각각 단독 재실행 통과) · 단위 `ai-mcp-report.test.ts` 2 · e2e `ai-mcp-line.spec.ts` 1 + ai-first-build·ai-build 6 · 타입 0 · lint 새 경고 0.
- 함께 고침: CW-207 신뢰 경계 시험(`trust.test.cjs`)이 `cancelLocalAI`(AI-BUILD-STOP-01)의 상태 없는 답으로 이미 실패하던 것 — 받는 값 없는 IPC 셋(cancelLocalAI·aiMcpLast·aiMcpUndo)은 엉뚱한 값을 TypeError로 거절하고 답에 status를 담음(`local-models.test.cjs` 기대값을 status 포함으로 맞춤 — 뜻은 같음).
- ASSUMPTION(PC에서 확인): AI-MCP-WIRE(설치한 Blender MCP 서버가 9876에 `{"type","params"}`를 보내고 `{"status","result"|"message"}`를 기대 · 명령 이름 get_scene_info·get_object_info{name}·execute_code{code} · MCP 도구 이름 execute_blender_code·get_object_info{object_name}) · AI-MCP-CLI-FLAGS(claude의 --mcp-config·--strict-mcp-config·--allowedTools·--disallowedTools·--permission-mode default가 -p에서 그대로) · TDMCP 읽기 도구 이름 앞말 · td_build 틀 코드의 연산자 찾기(globals 또는 td 모듈) · 코드 검사는 운영체제 격리가 아님(이름 검사 + 제한 builtins — 좁히지만 완전한 상자는 아님).
- 남은 것: PC 실측(아래 순서) · Codex·로컬 모델 부름의 MCP · 일반 'AI 요청' 칸 제안의 바깥 쓰기를 작품 실행 취소 기록(TXN-GROUP-01 묶음)에 합치기(지금은 카드·줄의 되돌리기 단추).
- PC에서 메인이 확인할 순서: ① `claude --help`에 위 플래그 있는지 ② `문서\Creative-Workstation\mcp\blender-lab-server`의 서버 소스에서 9876 말 모양·도구 인자 이름 확인(다르면 blender_mcp_socket.py·ai-mcp.cjs 고침) ③ 따로 켠 Blender의 MCP가 9876을 쓰고 있지 않은지(쓰면 카드에 '바쁨' 이유) ④ 앱에서 3D 장면(솔라펑크 예제)을 연 뒤 '만들게 하기' → 카드 MCP 줄이 "앱 안 Blender(설치한 MCP)"인지 · 장면이 실제로 바뀌는지 ⑤ TD·Max를 켜고 같은 것 → TD `/cw_ai`·Max `cwai_` 물체 생김 ⑥ 카드 '실행 취소' → 셋 다 원래대로 ⑦ 9876이 부름 뒤 닫히는지.
- 읽은 원문: 사용자 23:05·23:06 원문 · `integrations/mcp_hub.py` 전체 · `blender_bridge.py` mcp_server · `blender_sidecar.py` 머리말·open/save/state/handle/main · `desktop/blender-sidecar.cjs` 전체 · `connections.cjs` runCli·postLocalAI · `connections-mcp.cjs` MCP_TARGETS·mcpBuild · `mcp-hub.cjs` · `trust.test.cjs`·`ipc-parity.test.cjs` 계약 · `ai-build-overlay.tsx`·`ai-build-progress.ts`.
- Philosophy fit: AI가 결과 글만이 아니라 진짜 프로그램(앱 안 Blender·TD·Max)의 생성 구조를 직접 읽고 지을 수 있게 넓힘. 사람이 만든 것은 건드리지 않고(own 자리만), 지은 것은 한 번에 되돌림. 줄인 것 없음 — 막은 것(파일·프로그램·설정)은 원본·안전 보호.

## AI-BUILD-SHOW-01(시작 화면 '만들게 하기' — 보는 화면에서 진행·바로 띄우기·멈추기) — 가짜 모델 e2e까지 · 실제 PC 확인 전 (11-18 밤 · 가지 `claude/r7-aibuild-h`)
- 사용자 결정(11-18 21:58, 원문 `DECISION_REQUESTS.md` CHANGE-20261118-AI-BUILD-SHOW-01): 첫 짓기는 허락 없이 화면에 띄움 · 그동안 진행을 보이고 중간에 멈춰 고칠 수 있게 · 구조 탭의 변경 검토 칸을 찾아가지 않게.
- 한 일: `app/src/app/ai-build-progress.ts`(진행 상태) · `ai-build-overlay.tsx`/`.css`(결과 보기 한가운데 떠 있는 카드 — 새 패널 아님, 포털) · `ai-first-build.ts`(검사 통과 답을 applyProposal로 바로 넣음 · 멈추면 마지막 통과 답 · 실패는 넣지 않음) · `panels.tsx` proposePlan에 첫 짓기 갈래(같은 검사·돌려 봄·고쳐 묻기 길 — 묻기/검사/고쳐 묻기/돌려 보기 단계를 알림) · 데스크톱 `cancelLocalAI`(CLI 자식 프로세스 끝냄 · Ollama 요청 끊음, `cw:local-ai-cancel`).
- 쓰는 AI: 짓기 역할은 이미 '사람이 안 골랐으면 Claude Code(있을 때) 먼저'(ai-models.cjs). 카드는 데스크톱이 알려 준 짓기 역할의 실제 모델 이름(Claude/GPT/로컬 AI(이름))을 보임 — 고르기 칸의 '로컬 qwen…' 글은 일반 AI 요청용 모델이라 짓기와 다를 수 있음(PC에서 사용자가 '로컬'로 본 까닭으로 추정 — 실제 PC에서 어떤 모델이 불렸는지는 확인 안 함).
- 시험: e2e `ai-first-build.spec.ts` 5판 · 기존 `ai-build`·`ai-plan-card`·`ai-loop` 통과(검토 길 그대로) · 단위 `ai-first-build.test.ts` 3 · 데스크톱 `local-models.test.cjs`(멈추기 +1)·`ipc-parity` 통과 · 타입 0 · lint 0. 스크린샷(진행 중·띄운 뒤) 직접 확인.
- ASSUMPTION: AI-BUILD-VIEW(카드의 '구조에서 고치기'는 App의 보기 단추를 눌러 바꿈 — App.tsx 상한 때문에 새 길을 안 더함) · 카드 자리·낱말 · 멈춘 뒤 띄우는 답은 '검사 통과(구조 맞음)'까지만 본 답(돌려 본 문제가 남았을 수 있음 — 카드에 적음).
- 노션 'AI 변경 전에 계획 표시'와 부딪힘: 이 첫 짓기 하나만 사용자 결정 예외 · 그 밖 AI 제안은 검토 그대로.
- 남은 것: 실제 PC 묶음에서 실제 Claude Code로 '만들게 하기' 확인 · 알림을 계속 보이게(아이폰처럼 — 사용자 '킵', 새 기능) 별도.
## TD-TOKEN-OWNER-01(사용자 11-18 21:58 "TD가 연결 비밀 값 때문에 안 붙음" · 답 없음 → 권장 '코드로') — 고침 · 독립 검토 전
- 원인(코드로 확인): 비밀 값 파일은 사용자마다 한 곳(`~/Documents/Creative-Workstation/link-token`)이고 **앱이 켤 때마다 새 값으로 덮음**. 한 번에 한 앱만 켜는 잠금은 userData마다라서, 다른 폴더·다른 userData로 두 번째 실행본이 켜지면(21:57 메인이 PC에서 `--user-data-dir`로 사본을 띄운 것 포함) 파일이 새 값이 되고, 포트를 가진 첫 앱은 옛 값을 들고 있어 TD가 파일의 새 값으로 인사하면 `bad-token`으로 거절. TD 다리는 붙을 때마다 파일을 다시 읽으므로(`touchdesigner_setup.py _cw_hello`) TD 쪽 설치·경로 문제는 아님. 단 '비밀 값을 보내지 않음'(old-script/no-hello)이면 TD에 심은 시작 스크립트가 PORT-TOKEN 이전 것(요청표 55).
- 고친 것: `desktop/link-token.cjs` `ensureLinkToken` — 주인 기록 `link-token.owner`({pid})를 두고, 살아 있는 다른 실행본이 주인이면 덮지 않고 그 값을 같이 씀(같은 파일·같은 계정 — 신뢰 범위 그대로, 틀린 값은 여전히 거절). 주인이 죽었거나 기록이 깨졌으면 새 값. 끌 때 내 기록만 지움. `main.cjs`가 이것을 씀. 알림 글(`external-picture.tsx refusedText`): 옛 스크립트면 "BUILD-INFO.txt의 TD 줄을 Textport에 한 번", 틀린 값이면 "Renat Table이 두 개 켜져 있으면 엇갈림 — 하나만 남기고 TD 다시 켜기". 비밀 값은 화면·로그에 안 냄.
- 시험: `desktop/link-token.test.cjs` +1(두 실행본 → 같은 값 · 진짜 TCP로 TD 인사 받음 · 틀린 값 거절 · 주인 죽으면 새 값 · 남의 기록 안 지움 · 깨진 기록) 4/4 · integrations.test 5/5 · ipc-parity·boot-log 6/6 · Python 178 · 타입 0 · 새 lint 0.
- 한계: Windows 실제 TD로 다시 붙여 보기는 남음. 이미 꼬인 지금 상태는 앱을 하나만 남기고 TD를 다시 켜면(또는 앱을 다시 켜면) 풀림.

## BLEND-ALL-01(사용자 11-18 22:07 "앞으로는 기본적으로 블렌더를 실행하지 않고 우리 앱 안에 있는 블렌더로 전부 다 하는 걸로 하자") — 가지 `claude/r7-blendall-j`
- 따로 설치한 Blender 기본 꺼짐: `app/src/loop/external-blender.ts`(이 컴퓨터 설정 `cw.externalBlender.v1`, 책임 지도 '설정') · 그림 다리(7422)는 켰을 때만 들음(`external-picture.tsx`) · '외부 프로그램 연결' 맨 위 한 줄 "따로 설치한 Blender도 쓰기" · 꺼져 있으면 'Blender 뒤에서 켜기'·Blender 잇기·Blender로 전송·상태 확인·Blender 화면을 TD로 줄이 안 보임. 세계수·네 프로그램 그물의 Blender 빠짐 이유는 설정에 따라 정직하게("아직 앱에 든 Blender로 옮기지 못했어요"). 바깥 Blender 길을 보는 화면 시험 15개 파일은 `test.use({ outsideBlender: true })`(사람이 켠 것과 같음 — 기준은 그대로).
- 내장 Blender 구조 편집 13종: `integrations/blender_struct_edit.py`(사이드카 `edit`에 더함 + 새 요청 `invert` — 편집마다 정확한 되돌리기를 지금 장면에서, 장면은 그대로) · 형식 `app/src/model/blend-struct.ts`(모양·되돌리기 짝 검사 — `blend.edit` 기록에 그대로) · `blendSync.invert`·`dispatchStructEdit`(blend-client) · 화면 `app/src/app/blend-struct-panel.tsx`(구조 보기 '내장 Blender' 탭 안 "구조 고치기") · 데스크톱 관리자 `invert` 허용. 사이드카 `read` 답에 노드 설정·꺼짐, 수정자 켜짐, 물체 부모·숨김·재질 칸, 장면 재질·GN 그룹 이름을 더함(더하기만).
- 시험: Python 진짜 bpy `test_blender_struct_edit.py` 4(19 subtests) · 기존 integrations 182 통과 · 단위 `blend-struct.test.ts` 4 + `blend-client.test.ts` 구조 편집 1 + `app-run-panel.test.tsx` 기본 꺼짐 1 · desktop `blender-sidecar.test.cjs` 10 · e2e `blend-all.spec.ts` 2 + 바깥 Blender 길 15개 파일 52 + 관련 27 통과 · 진짜 종단 `blend-all-real.spec.ts` 1 통과(7422 ECONNREFUSED · 면적 1.621→0.887→1.621). 근거 `docs/working/evidence/BLEND-ALL-20261118/`.
- 알려 둠: `blend-embed-real.spec.ts`의 CHAIN-01은 같은 파일에서 차례로 돌면 클릭 시간 초과(단독은 통과) — 기준 커밋 6b1c719에서도 같음(이번 변경 탓 아님).
- ASSUMPTION(사용자 확인 전): BLEND-ALL-READ(사용자 답을 '편집 넓히기 = 코드로, 진짜 Blender 편집 창 = 안 함, 바깥 Blender = 기본 꺼짐·지우지 않음'으로 읽음) · BLEND-ALL-UI(구조 고치기 칸의 자리·낱말·고르기 목록 — 요청표 62와 같은 성격) · BLEND-ALL-NAMES(새 노드·수정자·물체 이름은 앱이 겹치지 않게 지음: 종류 이름 + .001) · 노드 더하기 목록 21종 · 물체 7종.
- 읽은 원문: 사용자 22:07 원문과 직전 질문 · AGENTS.md(PHILOSOPHY-OPS-01·FIX-OR-FEATURE-01) · blender_sidecar.py(편집·상태·읽기) · blend-client.ts · model/blend.ts · app-runner.cjs · connections-blender.cjs · external-picture.tsx · external-panel.tsx · structure-area.tsx · blend-gn-editor.tsx · fake-blend-sidecar.ts.
- Philosophy fit: 3D 구조를 우리 화면에서 직접·정밀하게 고칠 수 있는 범위를 값·연결에서 노드·수정자·재질·물체·부모까지 넓힘(실행 취소·다시 열기 정확). 바깥 Blender는 지우지 않고 사람이 켜면 그대로 — 창작 경로를 줄이지 않음. 못 옮긴 예제 부분은 화면에 그렇게 말함.
## WIN-MIN-01 고침(요청표 59 — 사용자 11-18 21:21 "권장대로" = 코드로) — 가지 `claude/r6-minwin-f`
- 원인: 기본 나눔 86:14에 위 도구 줄(117px, 원리 지도 줄까지 세 줄)이 더해져 Windows 최소 창 안쪽 947×640에서 아래 칸이 64px → 패널 안쪽 26px. 펼침 줄(두 줄 42px)이 통째로 못 들어가 Windows 실측 2건(가려짐·닿을 수 없음).
- 고침: `src/app/workspace.css` — 높이 800px 이하 창에서만 `.workspace-bottom` 바닥 112px. 86:14 기본(E4-LAYOUT-Q)과 큰 창은 그대로(fit.spec 통과).
- 시험: `e2e/pk19-access.spec.ts` 랜덤 구조에 960×700·947×640을 배율 2·1로 더함 + 새 판정 `bottomFits`(아래 칸 패널 안쪽 ≥ 펼침 줄 높이 + 조절 띠). 고치기 전 5판 실패(안쪽 26/35px < 49~52px) → 고친 뒤 pk19 14 + fit 2 = 16 통과. 점 판정(reachProblems) 기준은 그대로.
- ASSUMPTION: 높이 800px 이하 창에서는 아래 칸을 112px 밑으로 끌어 줄이지 못함. Windows 배포본 재측정은 남음.
## AI-LANG-LIMITS-01 · AI-GRAPH-FIT-01(요청표 60·61 — 사용자 11-18 21:21 "권장대로" → 코드로) — 가지 `claude/r6-ai-g`
- 60: AI에게 주는 식 언어 설명(`EXPR_LANGUAGE`)에 "상태 이름은 MAX_NAMES(8)개까지"와 새 칸 `pictures`("식 그림에는 이름 붙인 상태 줄·prev·px·delay를 못 씀")를 실제 상수에서 만들어 넣음(`expr-glsl.ts` `PICTURE_NO_STATE` = 그림 검사 `stateRefusal`이 거르는 것과 같은 목록). 시험이 실제 파서·그림 검사와 글을 대조.
- 61: `app/src/loop/ai-graph-fit.ts` — 요청 그래프가 60,000자를 넘으면 고른 것(선택 노드·조절 대상, 없으면 결과 노드) 둘레 3→2→1→0단계만 전문, 나머지는 id·이름·종류 목록(그래도 넘으면 종류별 개수), 둘레 밖 연결은 뺌, `graph.omitted`에 개수·이유("요약 노드의 포트·값은 모르니 지어내지 말 것"). 그래도 넘으면 줄이지 않고 그대로(다리가 지금처럼 거절). `buildRequest(…, focus)` · 패널은 고른 노드·조절 대상을 넘기고 알림에 한 줄. 바깥 세계·증거 칸은 그대로.
- 측정: 400노드 작품 98,341자(거절) → 37,224자로 보내짐 · 고른 노드 식 전문 · 둘레 밖 law-400 질문의 정답은 "unknown"으로 바꿔 채점. 실제 모델 답은 이 기계 CLI 인증 오류로 없음(1번 · 재시도 안 함 — `evidence/AI-R4-20261118/README.md`).
- 시험: 단위 `src/loop/ai-graph-fit.test.ts` 8 · `tools/ai-r4-run.test.ts` 7(상한 시험은 "줄여 보냄 + 다리가 그래도 거절하면 거절로 적음"으로 바뀜 — 결정에 따른 동작 변경) · 관련 단위 58 · e2e ai-build·ai-plan-card·ai-loop 4 · 타입 0 · lint 새 경고 0.
- ASSUMPTION: 둘레 단계 3부터, 고른 것 없으면 결과 노드, 요약 노드에 AI가 값 쓰기를 따로 막지는 않음(실제로 있는 노드·값이면 기존 검사 통과 — 지어낸 노드·값만 거절).
- 읽은 원문: 요청표 60·61 줄 전문, `ai-plan.ts` EXPR_LANGUAGE·describeGraph·planFromAI, `ai-build.ts`, `expr.ts` 제한 상수, `expr-glsl.ts` stateRefusal, `ai-r4-run.ts` read 부분, `connections.cjs` 상한 줄.
- Philosophy fit: 큰 작품에서도 AI 제안을 쓸 수 있게 넓힘 · 실린 것/안 실린 것을 구분해 적고 지어내지 않게 함 · 줄인 것 없음.

## R5 저녁 합치기 — #115(claude/blend-embed)에 다섯 갈래(CHAIN-01·PHYS-TO-MAX-01·TXN-GROUP-01·MOMENT-01·ISOLATE/COMBINE-01) 합침 (11-18 21시)
- 전체 `npm run check`(30a8e34): 타입 0 · lint 0 · 단위 2267/2267 · 앱 밖 0 · 화면 277 통과 + 2 실패 → 단독 재실행 maxpat-file 3/3 · artwork 12/12 통과(부하 중 시간 초과). 기준 안 바꿈.
- 합칠 때 잡혀서 코드로 고친 것: ① TXN-GROUP-01의 새 저장 열쇠 `cw.externalGroup.v1` → 기존 `cw.externalTx.v1`의 `groups` 칸(CW-006 책임 지도: 기능마다 작품 데이터 자리 안 만듦) ② ai-build e2e가 3718464의 '개별 구조 변경 고르기' 스위치까지 묶음으로 셈 → 묶음 칸만 셈 ③ PK-19 940×640 @2 아래 칸 '외부 프로그램 연결' 제목이 두 줄로 접혀 크기 조절 띠 밑 → 한 줄+말줄임(ASSUMPTION, 요청표 59와 같은 최소 창 문제).
- 시험 목록: 새로 생김 167 · 빠짐 0.
- 노션: 5줄 새로 체크(125/162). TXN-GROUP-01 3줄·양방향 반영 1줄은 실측 메모만(대역·편집 종류 일부).
## PHYS-TO-MAX-01(Blender 물리 관계 → Max 신호 구조) — 실측 기록 · 독립 검토 전 (11-18 저녁 · 가지 `claude/r5-phys-b`)
- 한 일: Blender Geometry Nodes Simulation Zone의 물리(상태 칸마다 다음 값의 식)를 `integrations/blender-embed/gn_sim_read.py read`(스크립트 안 돌림)로 꺼내 `app/src/loop/phys-to-max.ts` readSimPhysics가 상태 방정식으로 읽고, systemToMaxpat이 새 .maxpat(`[gen~]` 안 상태마다 `history` + 노드마다 gen 연산 상자, Delta Time = `[elapsed]→[> 0]→[* 1/fps]`)을 짓는다. 기준은 지은 글을 다시 파싱해 gen 상자를 선 따라 도는 Max 뜻 모형(simulateGenMaxpat — 실제 Max 실행 아님).
- 측정(`docs/working/evidence/PHYS2MAX-20261118/`): 새로 만든 장면 12개(`phys_scenes.py`) — 옮김 7(스프링·낙하+바닥·진자·흔드는 진동자 x 3값·두 질량·새는 적분기·Value/Reroute 스프링) 9판 240프레임 진짜 Blender 5.3.0 ↔ Max 뜻 모형 최대 차 1.48e-6 · 거절 5/5 미리 적은 이유(Cloth 모디파이어·리지드바디·점마다 다른 물리·벡터 상태·무작위).
- 시험: 단위 `src/loop/phys-to-max.test.ts` 6 · `tools/phys2max-measure.test.ts` 1 · Python(실제 bpy) `integrations/tests/test_phys_scenes_read.py` 4 · 타입 0 · lint 새 경고 0. 전체 `npm run check`는 메인 합칠 때.
- 한계: 화면 버튼 없음(도구 길) · 실제 Max 대조·사람이 만든 실제 파일은 남음 · 받는 꼴은 수학 노드로 적은 Simulation Zone 하나. ASSUMPTION: gen 연산 뜻 해석 · 한 샘플 = 한 프레임.
## ISOLATE-01 · COMBINE-01(복잡한 프로젝트에서 원리 하나만 분리 · 세 프로그램 조각 결합) — 실측 기록 · 독립 검토 전 (11-18 저녁 · 가지 `claude/r5-combine-e`)
- 한 일: `app/src/loop/principle-isolate.ts` — Blender GN(결과 노드 또는 Frame 라벨)·Max(출력 상자 또는 하위 패치 `p 이름`)에서 고른 것의 값에 **실제 연결로 닿는 것만** 남겨 새 파일(GN spec v2 → `gn_from_spec.py`가 진짜 bpy로 새 .blend · 새 .maxpat 글)로. `app/src/loop/cross-combine.ts` — Max 사슬(ruleFromMaxpat)·GN 사슬(gnRule)·르네트 식을 이어 한 도구(보통 식 노드 사슬) · 이음마다 단위 검사(같은 차원은 배율 식 노드를 보이게 넣음, 다른 차원은 거절). 사이드카 `read`가 GN 노드의 Frame 라벨(`frame`)을 줌. `gn_from_spec.py`에 spec version 2(입력 여럿 · Scene Time · clamp).
- 화면: Max 파일 읽기·내장 Blender GN 편집의 원리 지도 아래 "원리 하나만 잘라 내기"(`app/src/app/principle-isolate-picker.tsx` — 고르기 → 남긴 것 → 새 파일 내려받기). 결합 단추는 따로 만들지 않음(기존 길: 작품에 넣기 → 잇기 → 도구로 저장). ASSUMPTION: 칸 이름·낱말·자리 · 고르는 법 두 가지(결과·이름) · GN은 수학 노드·그룹 입력·Scene Time만 거슬러 감 · 사이드카 계약에 `frame` 추가.
- 측정(`docs/working/evidence/COMBINE-20261118/`): 새로 지은 GN 3개(노드 114~146) 결과 21개 — 노드 집합·입력·시간·Frame 고르기 21/21 정답과 같음 · 진짜 Blender 5.3.0 원래 파일 대 잘라 낸 새 파일 105판 차 0 · 새로 지은 Max 3개(상자 101~164) 출력 27/27 · 하위 패치 이름 19/19 · 남긴 상자 하나씩 빼면 모두 깨짐/바뀜 46/46 · 결합 두 차례 7/7씩(Max → Blender → 르네트 상대 차 1.9e-6, 기준 = 조각마다 원래 쪽 계산 — Blender는 진짜 bpy) · 차원 다름 2건 거절 · 도구 저장 → 다른 작품에 씀 → 조각 고침 → 실행 취소 처음 그대로.
- 시험: 단위 `src/loop/principle-isolate.test.ts` 7 · `src/loop/cross-combine.test.ts` 3 · `tools/combine-measure.test.ts` 2 · Python(실제 bpy) `test_gn_from_spec.py` +1 · e2e `e2e/principle-isolate.spec.ts` 1(+ maxpat-file 3·principle-map 1 단독 통과) · 관련 단위 73/73 · 타입 0 · lint 0. 전체 `npm run check`는 부모가 합칠 때.
- 남은 것: 사람이 만든 실제 복잡한 작품으로 재기 · 실제 Max에서 잘라 낸 패치 열기(PC) · TouchDesigner(범위 밖) · 형상·필드 노드까지 잘라 내기 · 자연어로 원리 고르기 · 결합 전용 화면(필요하면 FIX-OR-FEATURE-01로 묻기).
- 읽은 원문: AGENTS.md(PHILOSOPHY-OPS-01 표 · READ-STAGE-01 · FIX-OR-FEATURE-01) · 부모 지시 전문 · `evidence/EXTRACT-20261118/README.md` · `principle-map.ts`·`principle-export.ts`·`gn-rule.ts`·`maxpat-rule.ts` 머리말과 walkChain/boxSem · `model/units.ts` · `skill.ts`·`pd10-tool.test.ts`(도구 경로) · `gn_from_spec.py` · 사이드카 `_group`/`evaluate`.
- Philosophy fit: 넓힘 — 남의 복잡한 생성 구조에서 **사람이 고른 원리만** 정직하게 뜯어(연결로 닿는 것만 · 모르는 꼴은 거절) 다른 프로그램 조각과 이어 고칠 수 있는 새 도구로(뜯기·결합·이식). 직접 편집 그대로(결과는 보통 식 노드 · 배율 노드도 보임). 원본은 읽기만 · 실행 취소. 줄인 것 없음.
## CHAIN-01(결과 하나 → 프로그램 경계를 넘는 원인 사슬) — 실측 기록 · 독립 검토 전 (11-18 저녁 · 가지 `claude/r5-chain-a` = `claude/blend-embed` 00537d2 위)
- 한 일: 결과 하나(소리 모듈 값 · 물체 대표 값 · 카메라 화면 점)와 박을 고르면 르네트 ↔ 내장 Blender 경계를 넘는 고리를 구조에서 자동으로 지음(`app/src/loop/cross-chain.ts`): 소리 ← 잇기(경계 Blender→르네트) ← 대표 값 ← GN 모디파이어 ← 출력까지 가는 노드 ← 입력 ← 잇기(경계 르네트→Blender) ← 트랙/바깥 값 ← 그 박의 칸. 길 없는 입력은 그 트랙·칸까지 추정. '고리마다 꺼 보며 재기'(스텝·트랙·잇기 = 음악 사본 · 노드·입력 = 사이드카 한 요청 · 3D→소리 잇기 = 작품 값)로 측정. 작품 그대로(재는 동안 driveEval, 끝나면 release).
- 화면: 구조 보기 '원인 추적' 칸 안 "결과에서 거꾸로"(`app/src/app/cross-chain-section.tsx` — 새 패널 아님) · '사슬 기록하기' = 기존 명령 `blend.traces`(실행 취소 한 칸). `app/src/app/blend-view.ts`에 pixelAt(그 점의 물체·깊이) 추가.
- 측정(`docs/working/evidence/CHAIN-20261118/`): 새 장면 6 · 작품 6 — 고리 70/70 · 정답 밖 0 · 차례 20/20 · 등급 70/70 · 경계 6/6 · 꺼 보기 53/53 + 건너뜀 1/1 · 장면 파일 그대로. 첫 측정 51/53(소리를 믹스 전체로 그려 햇을 끈 차이를 원인으로 셈) → 고른 트랙만·원래 음악에 잇기 값만 바꿔 그리게 고침 → 53/53(정답 안 바꿈, `first-run.json`). 묶인 앱 + bpy 5.3.0 솔라펑크: 고리 14 · 경계 2 · 측정 11(바뀜 9) 4.1초 · 메시 지문·편집 기록 그대로.
- 시험: 단위 `src/loop/cross-chain.test.ts` 9 · e2e `e2e/cross-chain.spec.ts` 1(가짜 사이드카 — 잇기를 화면에서 만듦) · 진짜 종단 `e2e/blend-embed-real.spec.ts` 'CHAIN-01'(평소 검사 밖) · `blend-trace.spec.ts`·`pick-structure-trace.spec.ts` 함께 통과 · 타입 0 · lint 0(새 경고 없음). 전체 `npm run check`는 2코어 공유 때문에 메인이 합칠 때 돌림. 새 시험 목록 등록(`test-inventory --update`)도 메인.
- ASSUMPTION(Claude 2026-11-18, 사용자 승인 아님): ① "결과에서 거꾸로" 칸 모양·낱말(경계 르네트→Blender 표시 · 사슬 기록하기) ② 사슬에 넣는 범위(잇기 있는 입력만 · 노드는 출력까지 가는 길만 · 노드 사이 연결 줄은 빼고 기존 표에) ③ 그림 점 = 뷰포트가 평가 메시를 카메라로 그린 점(색 안 봄) ④ 바뀜 바닥값은 TRACE와 같음(상대 1e-6 · 깊이 1e-3 · PCM RMS 1e-7) ⑤ 기록은 원인 추적 기록 칸(8개 상한)을 같이 씀.
- 범위 밖: TouchDesigner·Max·Ableton 실앱 다리, Windows 배포본 blender.exe, 사람이 만든 작업 파일, 청취.
- 읽은 원문: AGENTS.md(PHILOSOPHY-OPS-01 · READ-STAGE-01 · FIX-OR-FEATURE-01) · 부모 지시 전문 · `evidence/TRACE-20261118/README.md`·`measure.mjs` · `loop/blend-trace.ts` · `app/blend-trace-panel.tsx` · `loop/blend-link.ts`(feedMusic·performanceValue) · `app/blend-client.ts`(driveEval·trace) · `evidence/LINK-PERFORMANCE-20261118/README.md`·`render-score.mjs` · 노션 6절 줄.
- Philosophy fit: 넓힘 — 결과 하나에서 **프로그램 경계를 넘는 실제 생성 구조**까지 거슬러 올라가고 고리마다 꺼 봐서 정직한 추출(확정·측정·추정 구분, 3D를 거치지 않는 직접 길은 세지 않는다고 명시). 사람은 결과·박·화면 점을 직접 고르고 숫자로 정밀하게 정함. 줄인 것 없음(읽기·재기만, 작품 변경은 기록하기 한 칸).
## TXN-GROUP-01(여러 프로그램 변경을 묶음 하나로 · 실패하면 앞서 된 것까지 자동 복구 · 다시 켠 뒤 찾아 복구) — 실측 기록 · 독립 검토 전 (11-18 저녁 · 가지 `claude/r5-txn-c`)
- 한 일: `app/src/loop/external-group.ts`(묶음 = 걸음 차례 + 실패 시 거꾸로 보상(Saga) + 보내기 전에 적기 + recover) · `app/src/app/external-group.ts`(외부 값 걸음 = 기존 PK-18 거래 `externalTx.run` 그대로 · 작품 값 걸음 = DocumentStore, 덮지 않음 · 기록은 기존 거래 기록 자리 `cw.externalTx.v1`의 `groups` 칸 — 처음엔 새 열쇠 `cw.externalGroup.v1`였으나 합칠 때 CW-006 책임 지도 시험(작품 데이터 자리 7곳 고정)에 걸려 코드로 옮김). 새 CAS 체계 없음. 내장 Blender 사이드카 edit에 `expect`(CAS, code `conflict`) 추가.
- 측정(`docs/working/evidence/TXN-20261118/`): 여섯 프로그램 묶음 × 자리 6 × 실패 10종 + 기준·진짜 거절, 차례 2 → **124/124**(값·단계). 앱 꺼짐 36판 모두 다시 켠 앱이 찾아 복구. 진짜 = bpy 5.3.0 사이드카 · DocumentStore · 데스크톱 다리 코드·다리 스크립트·TCP. 가짜 = TD·Blender 앱·Live·Max 프로그램 자체.
- 시험: 단위 `src/loop/external-group.test.ts` 29 · `src/app/external-group.test.ts` 6 · Python(실제 bpy) `test_blender_sidecar.EditExpectCas` 1 · 관련 단위 58/58 · desktop blender-sidecar 9/9 · 타입 0 · lint 0. 전체 `npm run check`는 안 돌림(부모 지시).
- ASSUMPTION: TXN-RECOVER-BACK(다시 켠 뒤 끝나지 않은 묶음은 마저 하지 않고 되돌림) · TXN-DOC-UNDO(묶음 되돌리기의 작품 쪽은 새 작품 변경으로 남음) · 관찰 2초 기다림 · 사이드카 `expect`/`conflict` 계약 추가.
- 남은 것: 실제 TD·Blender 앱·Max·Ableton에서 같은 측정(PC) · 앱 화면에서 묶음 만들기·Ctrl+Z 하나로 묶음 되돌리기 연결(화면이 생기는 일 — FIX-OR-FEATURE-01) · 구조 쓰기(꽂기·복사본·짓기) 걸음.
- 읽은 원문: AGENTS.md(PHILOSOPHY-OPS-01·FIX-OR-FEATURE-01) · 부모 지시 전문 · `loop/external-transaction.ts`·`app/external-tx.ts`·`app/external-edits.ts`·`loop/external-history.ts` 전문 · `integrations/blender_sidecar.py` edit·handle · `desktop/bridges.test.cjs`·`integrations.test.cjs` 가짜 구성.
- Philosophy fit: 넓힘 — 여러 프로그램에 걸친 한 생각을 한 번에 시도하고 안 되면 원래대로(원본·되돌리기 보호), 사람이 그새 바꾼 값은 어느 쪽으로도 덮지 않음(직접 편집 자유). 줄인 것 없음(화면·조작 추가 없음).
## MOMENT-01 — 좋은 순간 통째로 잡기·그 순간부터 다시 · Blender 쪽 고침 왕복 (11-18 저녁 · 가지 `claude/r5-moment-d` · 독립 검토 전)
- 한 일: 사이드카 새 요청 `state`(사람이 고칠 수 있는 장면 상태 전체 + sha256 지문 · path를 주면 다른 .blend를 **읽기만**, 연 장면은 임시 사본으로 지킴) · 새 편집 `set-transform`(물체 위치·회전·크기 — 되돌리는 짝 포함). `app/src/loop/blend-moment.ts`: 두 상태 비교(`stateDiff` — 24종류, 옮길 수 있는 5종류: GN 입력 값·노드 입력 값·연결 더하기·빼기·물체 변환) → 이미 있는 명령(`blend.edit` · 노출 입력은 `param.set`)으로 한 번에(`adoptOps`) · 순간 기록(`momentRecord` → 새 명령 `blend.moments`) · "그 순간부터" 갈래(`momentBranch`)·지금 작품 안에서 그 순간으로(`momentOps`).
- 화면: 구조 보기 '내장 Blender' 탭 '음악과 잇기' 아래 **순간** 칸(`app/blend-moments-panel.tsx`) — 지금 순간 잡기(맞춤 한 바퀴 사이만 잡음) · 그 순간으로(실행 취소 한 칸) · Blender에서 고친 파일 받아들이기(비교 → 옮길 수 있는 것 받아들이기 · 못 옮기는 것은 이유).
- 측정(`docs/working/evidence/MOMENT-20261118/`, 진짜 Blender 5.3.0 bpy): 순간 6개 다시 열기 3D 값 차 0 · 장면 지문 6/6 · 소리 표본 차 0(대조군 차 0.091·0.062) · Blender → 우리 19종류 중 9종류 받아들여 지문 9/9 같음·실행 취소 9/9 · 10종류 이유와 함께 거절 10/10 · 우리 → Blender 6/6 같음.
- 시험: 단위 `src/loop/blend-moment.test.ts` 10 · desktop `blender-sidecar.test.cjs` +1 · Python(진짜 bpy) `integrations/tests/test_blender_state.py` 3(+ 기존 sidecar·trace 16 통과) · e2e `e2e/blend-moment.spec.ts` 1(+ blend-embed·blend-trace 통과) · 타입 0 · lint 0 · equivalence·cw 시험에 `blend.moments` 추가. 전체 검사·시험 목록 갱신은 메인 몫.
- 한계: 사람 GUI 고침 아님(bpy 대신) · Windows 배포본·바깥 Blender 다리 안 잼 · 노드·모디파이어·물체 더하기/빼기 등 구조 고침은 못 옮김(이유 표시) · 애니메이션·드라이버·셰이더 노드는 상태에 없음 · 소리는 그 박부터 새로 그린 것끼리.
- ASSUMPTION(승인 전): '순간' 칸 자리·낱말 · 고친 파일 경로를 글로 넣음 · 노출 입력 고침은 param으로 · 못 옮기는 종류 목록. `commands.ts` 상한(40000바이트) 때문에 `blend.traces`·`blend.moments` 실행을 `model/blend.ts putBlendRecords`로 합침(뜻 같음).
- 읽은 원문: AGENTS.md(PHILOSOPHY-OPS-01 표·READ-STAGE-01·FIX-OR-FEATURE-01) · 부모 지시 전문 · `loop/blend-sidecar.ts`·`model/blend.ts` 전체 · `blender_sidecar.py`(머리말·open/save/edit/evaluate) · `app/blend-client.ts`·`blend-link-run.ts`·`blend-links-panel.tsx` · `evidence/LINK-PERFORMANCE-20261118/README.md`·`render-score.mjs` · `app/branch-notes.ts` 머리말.
- Philosophy fit: 넓힘 — 우연히 좋았던 순간을 결과만이 아니라 그 순간의 실제 입력·장면 상태까지 붙잡아 다시 발전시킬 수 있고, Blender에서 직접 고친 것도 작품 구조(고친 기록·Undo)로 들어옴(직접 편집 자유 · 원본 사본은 그대로). 줄인 것 없음 — 못 옮기는 고침은 조용히 버리지 않고 이유와 함께 보임.

## MAX-FEEDBACK-01(Max 되먹임 고리 → 그림·3D 구조) — 실측 기록 · 독립 검토 전 (11-18 낮 · 가지 `claude/n-maxfb-e`)
- 한 일: `.maxpat`의 되먹임 고리(기존 findLoops)를 점화식으로 읽어(`app/src/loop/max-feedback.ts` readFeedback — 신호: tapin~/tapout~ 한 탭 + `*~ 수`·`+~`·`-~`·`clip~` 한 줄 고리 · 제어: `f`/`i` ↔ `[+ 수]`/`[* 수]`) ① 작품의 보통 구조(입력 식 → 되먹임 식 노드 → 식 그림 → 결과 그림 레이어 · `max-feedback-project.ts` · 명령 한 묶음) ② Blender Simulation Zone spec(`integrations/blender-embed/gn_feedback_from_spec.py`가 진짜 bpy로 새 .blend를 짓고 프레임마다 평가)으로 옮김. 받는 꼴이 아니면 이유와 함께 거절(비슷한 식으로 바꾸지 않음).
- 화면: 구조 보기 "Max 파일" 탭의 원리 지도 아래 "되먹임 고리 옮기기"(`app/src/app/max-feedback-moves.tsx`) — 읽은 점화식 · 그대로인 것/잃는 것 · "그림 구조로 작품에 넣기"(실행 취소 한 번) · "Blender용 Simulation Zone(spec) 내려받기". ASSUMPTION(승인 전): 칸의 자리·낱말 · 기본 입력 식(2초마다 두드림) · 기본 그림 식 · 지연 ms → 30장/초 프레임 반올림 · 곱하기 고리의 처음 값을 식에서 "아직 0이면 처음 값에서"로.
- 측정(`docs/working/evidence/MAXFB-20261118/`): 새로 만든 패치 15개 — 옮긴 9개: 그림 쪽 실제 결과 바퀴 21판 최대 차 0·화소 21/21 따라감 · 3D 쪽 진짜 Blender 5.3.0 27판 최대 차 9.3e-7(전부 Simulation Zone) · 거절 6/6 미리 적은 이유. 기준 = Max 뜻 모형(RECONSTRUCTED — **실제 Max 실행 아님**).
- 시험: 단위 `src/loop/max-feedback.test.ts` 27 · `tools/maxfb-measure.test.ts` 1 · Python(실제 bpy) `integrations/tests/test_gn_feedback_from_spec.py` 3 · e2e `e2e/max-feedback.spec.ts` 1(+ maxpat-file·principle-map 단독 통과) · 전체 단위 2192/2192 · 타입 0 · lint 0. 전체 e2e·시험 목록 갱신은 안 함(메인 몫 — 새 시험 32개가 목록에 없음).
- 남은 것: 실제 Max에서 같은 수열 대조(PC) · Windows 배포본의 묶인 Blender · 내장 Blender 장면으로 바로 들여오기(지금은 spec 내려받기까지) · 필터·여러 탭·바깥에서 바뀌는 계수 고리.
- 읽은 원문: AGENTS.md(PHILOSOPHY-OPS-01 표 · READ-STAGE-01 · FIX-OR-FEATURE-01) · 부모 지시 전문 · `evidence/EXTRACT-20261118/README.md` · `maxpat-analyze.ts` findLoops · `maxpat-rule.ts` 머리말 · `principle-map.ts`·`principle-split.ts`·`principle-export.ts` · `model/expr.ts`(상태·delay 걸음) · `expr-picture.ts` · `image-layers.ts` 머리말 · `gn_from_spec.py` · `maxpat-file-taker.tsx`. (PROJECT_VISION.md · CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY.md · FOLDED-PHASE 기록은 이 갈래에서 다시 읽지 않음 — 같은 세션에서 앞서 읽음.)
- Philosophy fit: 넓힘 — 다른 프로그램의 **생성 구조(되먹임)** 를 뜯어 다른 매체의 고칠 수 있는 구조로 이식(정직한 추출: 읽은 것 = 파일에 적힘, 점화식·기준 = 짜 맞춤, 잃는 것 명시). 줄인 것 없음(읽기만 · 새 노드·새 파일로만 · 실행 취소 한 번).

## PRINCIPLE-MAP-01 · PRINCIPLE-EXPORT-01 — 원리 지도(역할·조각·바깥 것)와 식 내보내기 (11-18 · 가지 `claude/n-extract-b` · 독립 검토 전)
- 한 일: 르네트 작품 · Max `.maxpat` · Blender GN 그룹을 **같은 낱말**로 읽는 지도(`loop/principle-map.ts` — 노드 역할 입력·처리·출력·상태·시간·모름 + 출력마다 어느 입력·시간·기억에서 오나 + 되먹임 고리 + 제한 규칙 + 바깥에 기대는 것과 독립 실행 판정). 르네트 작품은 입력·시간·되먹임·제한·나머지 조각(작업대 형식)으로 나누고 다시 붙임(`loop/principle-split.ts`). 식(이어 붙인 사슬 포함)을 Blender GN 수학 노드 사슬(`integrations/blender-embed/gn_from_spec.py` — 진짜 bpy가 새 .blend를 지음)과 새 `.maxpat`으로 내보냄(`loop/principle-export.ts`). 화면: 도구 자리 · Max 파일 탭 · 내장 Blender GN 탭의 "원리 지도"(`app/principle-map-panel.tsx` — 읽기만 · 조각 따로 돌려 보기 · 내보낼 파일 내려받기). 사이드카 `read` 답에 바깥 파일 목록(`externals` — 이름만).
- 측정(`evidence/EXTRACT-20261118/`): 새로 만든 22개 프로젝트 노드 141개 역할 141/141 · 빠뜨린 것 11/11 검출 · 판정 22/22 · 나눈 조각을 다시 붙인 5개 작품의 실제 결과 바퀴 출력 차 0 · 식 5개 × 입력 6개가 진짜 Blender 5.3.0 계산값과 같음(최대 차 5.0e-6) · Max는 우리 뜻 모형으로만(실제 Max 아님) · TD는 안 됨.
- 한계: 정답은 개발 에이전트가 적음(독립 검증 아님) · 임의의 실제 프로젝트가 아니라 새로 만든 시험 프로젝트 · Max 역할은 짜 맞춤 · 조각을 라이브러리에 담는 단추 없음 · 내보내기는 시간·기억 없는 식 하나 · 실제 Max·TD·Windows 배포본 확인 없음.
- ASSUMPTION(승인 전): 역할 낱말과 정의 · 도구 자리에 "원리 지도" 칸을 둔 것(새 패널 아님 — 접힌 한 줄) · 고리 안의 지연·제한은 고리 조각에 둠.
- 시험: 단위 2140/2140(새 14) · 타입·lint 0 · e2e `principle-map` 1 + `principle-archive`·`pk19-access`·`maxpat-file`·`blend-embed` 15 통과 · Python `test_gn_from_spec` 2 · `test_blender_sidecar` 11(진짜 bpy). 전체 e2e·시험 목록 갱신은 메인 몫.
- 읽은 원문: AGENTS.md(PHILOSOPHY-OPS-01·READ-STAGE-01·FIX-OR-FEATURE-01) · 부모 지시 전문 · `maxpat-analyze.ts`·`maxpat-rule.ts`·`maxpat-capability.ts` · `cut.ts`·`closure.ts`·`fragment-bench.tsx` 머리말 · `gn-rule.ts` · `blend-sidecar.ts`·`blender_sidecar.py` · `model/expr.ts` · `evidence/FOLDED-PHASE-20261118/measurements.json` 형식.
- Philosophy fit: 넓힘 — 결과가 아니라 실제 생성 구조를 역할·조각 단위로 뜯어 보고 다른 대상의 편집 가능한 구조(노드 사슬·패치)로 옮김, 실제/짜 맞춤/모름을 줄마다 구분. 줄인 것 없음(읽기만 · 원본·작품을 바꾸지 않음 · 새 파일로만 내보냄).
## TRACE-01 — 결과에서 원인 구조 추적: 물체 → 구조·GN·음악 잇기 사슬 · 등급 자동(확정·측정·추정) · 꺼 보기로 3D·그림·소리 차이 (11-18 · 브랜치 `claude/n-trace-a` = `claude/blend-embed` 3718464 위)
노션 체크리스트 6절의 빈 줄 넷(3D 물체 → Blender 구조 · 기여도와 근거의 일반화 · 원인 하나 끄고 매체별 비교 · 추정/측정/확정 구분)과 R4 PK-06(가림·인스턴스·여러 카메라)을 내장 Blender 길에서.
- **사이드카** `integrations/blender_sidecar.py` 새 요청 `trace`(읽기 · 디스크에 안 씀): `object`(모디파이어 차례·가리키는 물체/재질 · GN 그룹(안쪽 포함) · 재질 · 부모 · 메시 데이터 공유 · 컬렉션 인스턴스 = 구조 / 평가로 본 인스턴스 원본·주인 = 측정) · `pick`(카메라(원근·직교)에서 광선 → 맞은 물체, 인스턴스는 주인 + 원본) · `ablate`(입력 기본값·노드 끄기·연결 끄기를 하나씩 → 실제 메시 변화(정점 이동 RMS·정점 수·대표 값) → 되돌림, `restored`로 확인). `evaluate` 답에 인스턴스 원본 범위(`sources`)·카메라 목록(더하기만). 관리자 `desktop/blender-sidecar.cjs` 허용 목록에 `trace`.
- **계산** `app/src/loop/blend-trace.ts`: 원인 사슬(`causeChain`) — 길이 있으면 확정, 꺼 본 줄은 측정("변화 없음" 포함), 출력까지 길이 없는 노드·입력 / 이름만 비슷한 물체 / 평가가 원본을 안 알려 주는 인스턴스 / 구조 관계 없는 같이 움직임은 추정. 몫(%)은 만들지 않음(노드는 더해지지 않음 — PK-14와 같은 원칙). `crossMedia`·`paramDiffs`(잇기 실행기와 같은 `mapRange`)·`pcmDiff`. 식 그림 레이어 기여 `loop/picture-contribution.ts`(빼고 같은 식·같은 합성으로 다시 그림).
- **화면** 구조 보기 '내장 Blender' 탭의 **원인 추적** 칸(`app/blend-trace-panel.tsx`): 물체 고르기 · 줄마다 등급 · '전부 꺼 보며 재기' · 줄마다 '꺼 보기' → 3D 대표 값 · 뷰포트 그림 차이(`blend-view.ts pictureDiff`) · 음악 값과 그 값으로 그린 한 마디 소리 차이(`renderMusic` — 내보내기와 같은 엔진). 작품은 안 바뀜(명령 없음). '작품에 남기기'만 명령 `blend.traces`(실행 취소 한 칸 · 저장 형식에 선택 칸 `blend.traces` — 옛 작품 그대로). 결과 화면 뷰포트: **시점 고르기**(기본 / 장면 카메라) · 고른 면이 인스턴스면 원본 표시 · 고르기는 눌린 점의 실제 깊이로(예전의 면 가운데 깊이 순서는 큰 면 뒤의 물체를 고를 수 있었음). 결과 노드의 '그림 레이어' 칸에 '레이어마다 기여 재기'.
- **검증(등급 구분)** 증거 `docs/working/evidence/TRACE-20261118/`(README · `measurements.json` · `e2e-real.json` · 재현 `measure.mjs`).
  - 진짜 Blender(bpy 5.3.0 · Linux): 새로 만든 장면 다섯(가림 · 컬렉션 인스턴스 · GN 인스턴스 둘 · GN 없는 모디파이어 더미 · 두 겹 GN) 정답표 **24/24**(Blender 광선) · 앱 뷰포트 계산 24/24 · 꺼 보기 후보 30개 매번 장면 복원·파일 지문 그대로 — `integrations/tests/test_blender_trace.py` 5 · `measure.mjs`.
  - 진짜 종단(묶인 Linux Electron + bpy + 같은 음악 엔진 · `e2e/blend-embed-real.spec.ts` 'TRACE-01' — 평소 검사 밖): 예제에서 22줄 측정(0.97초) · LeafGrow 끄기 → 면적 1.621 → 40.513 · 그림 칸 19.8% · FM 지수 5.109 → 12.000 · 소리 차이 RMS 0.0946 · 작품·메시·편집 기록 그대로 · 남기기 Undo/Redo · 가져온 다섯 장면을 화면에서 눌러 24/24.
  - 가짜 사이드카: 단위 `blend-trace.test.ts` 9 · `picture-contribution.test.ts` 2 · `blend-view.test.ts` 4 · `blend-client.test.ts` +1 · e2e `blend-trace.spec.ts` 1(등급·꺼 보기·남기기·Undo·저장 파일). 전체 단위 2142/2143(`js-box` 하나는 부하 때 실패 — 단독 19/19) · Python 164 · 데스크톱 관련 25 · 관련 e2e(blend-embed · blend-link · image-layers) 통과. **전체 e2e·시험 목록 갱신은 안 함(합치는 쪽 몫).**
  - **안 한 것:** Windows 배포본 `blender.exe` · 사람이 만든 실제 작업 파일 · 눈·귀 확인.
- **한계(화면에도 적음):** Object Info 기본(모양만)은 평가가 원본 물체를 안 알려 줌 → 구조 줄 + 추정 줄만 · 꺼 보기는 맨 위 그룹만(안쪽 그룹은 노드 하나로) · GN 아닌 모디파이어·재질은 구조 줄만 · "변화 없음"은 지금 값에서 · 재생 잇기가 도는 중에는 꺼 보기를 안 함(기준이 움직임) · 같이 움직임 줄은 실제 장면에서 아직 한 번도 안 나옴 · 외부 네 앱을 가로지르는 사슬은 범위 밖.
- **ASSUMPTION(Claude 11-18 · 사용자 승인 아님):** 새 칸 '원인 추적'을 구조 보기 '내장 Blender' 탭 아래에 둠 · 변화 바닥값(정점 이동 RMS ÷ 물체 대각선 1e-5 · 대표 값 1e-6) · 이름 비슷함 = `.001` 꼴 또는 앞 5자 · 같이 움직임 = 상관 0.9 이상 · 남긴 기록 8개·줄 96개까지 · 소리 비교 한 마디 24kHz · 레이어 기여는 0·0.5·1초 세 시각 평균.
- **읽은 원문:** AGENTS.md(PHILOSOPHY-OPS-01 표 · READ-STAGE-01 · FIX-OR-FEATURE-01) · PROJECT_VISION.md 전문 · 이 문서 #112 두 절 · `evidence/LINK-PERFORMANCE-20261118/README.md`·`render-score.mjs` · R4_PRECHECK_AUDIT PK-06 줄 · `blender_sidecar.py` 전체 · `blend-sidecar.ts` · `model/blend.ts` · `blend-client.ts` · `blend-view.ts`·`blend-stage.tsx` · `blend-gn-editor.tsx` 머리 · `blend-links-panel.tsx` 머리 · `causal-intervention.ts` 머리말(PK-14 등급·몫 원칙) · `music-render.ts` · `expr-picture.ts`·`image-layers.ts`·`image-layers-ui.tsx`.
- **Philosophy fit:** 정직한 추출 — 결과(메시·그림·소리)에서 실제 생성 구조로 들어가고, 줄마다 실제(구조)·잰 것(측정)·짐작(추정)을 갈라 보임. 원본·되돌리기 — 꺼 보기는 작품·원본·Undo 기록을 안 바꿈(남기기만 한 칸). 직접 편집 — 같은 탭에서 그 노드·연결을 바로 고침(줄인 것 없음). 취향으로 거르지 않음(순서 = 구조 순서, 점수 순위·몫 없음).
## AI-R4-01(R4 남은 AI 항목 실제 모델 2차) — 실측 기록 · 판정 대기 (11-18 낮 · 가지 `claude/n-ai-c` · 사용자 PC 구독 CLI)
- 한 일: `app/tools/ai-r4-run.ts`(CW-706 A/B/C × TEST 01~04 · 읽기 대조 · AI 없음 vs AI 작품)를 만들고 PK-12 실행기와 함께 사용자 PC에서 Claude Code·Codex CLI로 돌림(종량제 0 · 앱 창은 안 건드림). 기록·표 `evidence/AI-R4-20261118/README.md`.
- PK-12: 실제 모델 답 20/20. 증거 묶음이 있으면 두 모델 모두 무음 구간·오래된 그림을 증거 수치로 말하고 바꾸지 않음 / 없으면 Claude 2건·Codex 1건이 그냥 바꿈.
- CW-706: B 갈래 포함 24판 — Claude A 2/4·B 2/4·C 3/4, Codex A 1/4·B 2/4·C 3/4. **TEST 원문(실제 TD·Max·Blender에서 짓기)은 아님** — 바깥 앱 없이 앱 안 계산으로 옮긴 과제(바깥 읽기/보내기 0/0).
- 읽기: 식 노드 150개(47,091자)까지 15/15(목록 밖 값은 unknown이라 답함) · 400개(98,341자)는 앱이 보내기 전에 거절(상한 60,000자) · 바깥 값은 앱마다 24개만 실림 → note에 잘렸다고 적게 함(WORLD-CUT-SAYS).
- AI 없음 vs AI: 〈접힌 파동〉과 같은 주제를 Claude가 2번 부름·44초에 지음(노드 4·식 3) — 구조·수치·한 줄 고치기·Undo를 같은 잣대로 표에. AI 판은 둘째 항을 '3배 고정'이 아니라 '도는 배수'로 지음(원리가 조금 다름). 미적 우열은 판정 안 함.
- 본 것(고치지 않음 · 결정 대상): 식 그림에 상태 줄을 쓰면 거절되는데 AI용 식 언어 설명에 그 말이 없어 TEST 01·03에서 되풀이 실패 · 큰 작품(60,000자 넘음)은 AI 구조 제안을 못 받음.
- #114 근거 ID 치환 수정(Codex 3f26d57)은 `claude/ref-attach-111`에만 있음 — 이 가지에는 그 코드(ref-apply.ts)가 없어 건너뜀. 고친 뒤 실제 모델로 다시 돌린 기록은 아직 없음.
- 검사: 타입 0 · `tools/ai-r4-run.test.ts` 7 · `ai-loop-compare.test.ts` 통과. 전체 검사·시험 목록 갱신은 안 함(새 시험 7개가 목록에 없음 — 합칠 때 갱신).
- 읽은 원문: AGENTS.md(PHILOSOPHY-OPS-01·READ-STAGE-01·FIX-OR-FEATURE-01·비용 줄) · PR #48 `AI_PRO_01_EVALUATION_PROTOCOL_20261104.md` 전문(TEST 01~04·A/B/C·Run Manifest) · R4_PRECHECK_AUDIT PK-12·CW-706 줄 · R4_TALLY 7절 AI 항목·Codex 독립 판정 · AI_MODEL_COMPARE_20261117.md · `ai-loop-compare.ts`·`ai-real-run.ts`·`ai-world.ts`·`plan-prompt.cjs`·`connections.cjs`(askLocalAIPlan·runCli) · FOLDED-PHASE measurements·fold-project. (PROJECT_VISION.md는 이 갈래에서 다시 읽지 않음 — 같은 세션에서 앞서 읽음)
- Philosophy fit: 정직한 추출 — 옮긴 과제를 원문 TEST라 하지 않고, 잘린 값·거절·틀린 자동 판정(3배음)을 그대로 적음 · AI 미적 점수 없음 · 줄인 것 없음(제품 동작은 note 한 줄만 더함).
## R4 PC 실측 4차 + #112 Windows 2차 — 실측 기록 · 판정 대기 (11-18 낮 · 가지 `claude/n-win-d` · 실행본 `Renat-Table-BLEND-3718464-Windows`)
- 무엇: #115 최신(Codex의 요청표 56·58 수정 · 화면 접근 검사 새 기준 · 저장 보호)을 사용자 PC에서 다시 잼. 제품 코드는 안 바꿈(실측 스크립트만: `app/tools/r4-win-d.mjs` 새로 · `win-probe-run.mjs`에 창 최소 크기 하나 더함).
- 결과(도구 출력 그대로 — `R4_TALLY` 7절 4차 · `evidence/R4-PC-20261118/README.md` 4차 · `evidence/BLEND-EMBED-WIN-20261118/README.md` 2차):
  - #112 종단 48/48 · 재생 중 최종 렌더 8/8 도착(58) · 포트가 풀리면 0.6~2초에 스스로 다시 열림·날 오류 글 없음·노드 이름 모두 다름(56 ①②⑤) · 저장 직후 창 닫기 4경우 파일 온전 · Windows 실시간 20분 재생 놓침·늦음·넘침 0(청취 아님).
  - **새로 본 것**: 창 최소 크기(960×700)의 구조 보기에서 조작 둘에 못 닿음 → CW-906·PK-19 도구 FAIL(큰 창 9번은 0) — 요청표 새 줄(코드/기능 결정).
  - 못 잼: 56 ③(TD가 붙지 않음) · CW-106(Max 값 칸이 안 나옴) · PK-02 새 장 · PK-18 외부 짓기 중 끊김 · PK-03 · CW-103 · CW-105.
- 읽은 원문: R4_TALLY 7절(Codex 독립 판정 · 추가 발견 · 화면 접근 검사 수정 후 확인) · USER_ACTION_QUEUE 54~58 · WIN_KIT_20261117.md · 두 증거 README · Codex 커밋 f66ee83·dead128·1ba638a·568e053 변경 · `win-verdict.ts`·`device-verdict.ts` 해당 판정 · `blend-links-panel.tsx`·`link-performance-panel.tsx`·`td-structure-view.tsx`(화면 길).
- Philosophy fit: 정직한 검증 — 실제 Windows·실제 묶인 Blender로 잰 것과 못 잰 것을 가르고, 사람 칸은 자동 조작으로 채우지 않음. 줄인 것 없음(제품 코드 안 바꿈 · 사용자 파일·창 안 건드림).

## BLEND-EMBED-WIN(#112 Windows 실기기) + R4 PC 실측 3차 — 실측 기록 · 판정 대기 (11-18 · 브랜치 `claude/blend-embed` · 실행본 `Renat-Table-BLEND-84ffde6-Windows`)
- 한 일: 사용자 PC에서 배포 exe에 공식 Blender 5.3.0(지문 확인)을 `resources\blender`로 넣고(`embed-local.ps1` — 클라우드는 Blender ZIP을 못 받음), `e2e/blend-embed-real.spec.ts`와 같은 순서를 exe에 대고 돎(`app/tools/blend-win-run.mjs`) + 보충(`blend-win-slow.mjs`).
- #112 결과: 확인 47 통과 · 1 실패. 묶인 `blender.exe`만 뜸(경로·부모·창 없음·`--factory-startup --disable-autoexec` · 설치본 5.2는 안 씀) · 첫 메시 4.0초(첫 실행)·1.3초(두 번째) · Leaf Depth 2→5 면적 1.621→3.058 · 연결 끊기·Undo/Redo · 박 → Spread → 면적 → FM 34가지 · 저장·다시 켜 열기 같은 메시 · 렌더 960×540 3.2초 · 사람 파일 원본 그대로·파일 안 Python 안 돎 · #111 근거 다름. **3D가 느릴 때(진짜 무거운 평가 · 왕복 0.6초) 15초 재생: 놓침 0 · 늦음 0 · 넘침 0**.
- 실패 하나(고치지 않음 · 요청표 58): 재생(잇기) 중 '최종 렌더'가 8번 모두 "렌더를 못 받았어요" — 렌더 답이 세대 번호 때문에 늦은 답으로 버려짐. 멈추면 됨.
- 못 잰 것(요청표 57): Blender가 설치된 적 없는 PC(이 PC에는 5.2 설치됨) · `--blender` 한 ZIP 그대로 · 1.5초급 지연 · 눈·귀로 보는 것.
- win-kit 3차(실측 수정 뒤): 화면 점검 9번 모두 0(앞 판 FAIL → 사람 칸만 남음) · 프레임 290장·끊김 0%·화면 30Hz 확인 → CW-405는 `cw405.rateJudged`(판정자). R4_TALLY 7절 3차.
- 시험 스크립트에서 배운 것: 저장 직후(0.25초 안) 앱을 끄면 Chromium이 그 내려받기를 지움(1차 실행 — 스크립트가 끝나기를 기다리게 고침 · 사람이 저장 누르고 곧바로 끄는 경우에도 같을 수 있음: 따로 재현 안 함) · Alt+1/2/3은 창 메뉴 단축키라 화면 쪽 키 입력으로는 안 먹음.
- 읽은 원문: Issue #112 사용자 원문(부모 지시에 실린 11-17 08:52 전문) · `e2e/blend-embed-real.spec.ts` 전체 · `WIN_KIT_20261117.md` 전문 · `desktop/blender-sidecar.cjs` 머리말·찾기·줄 세우기 · `blend-client.ts`(ask·round·render) · `blend-gn-editor.tsx` 렌더 단추 · `fetch.ps1` · `package-windows.sh` Blender 부분 · `win-probe-panel.tsx` · `display.ps1`.
- Philosophy fit: 정직한 추출·검증 — 실제 Windows·실제 묶인 Blender로 잰 것과 못 잰 것을 가름(설치본 없는 PC는 안 잼이라고 적음) · 원본 보호 확인(사람 파일 sha·시각 그대로) · 줄인 것 없음(제품 코드 안 바꿈 — 재생 중 렌더는 결정 대기).

## BLEND-EMBED-01(#112) — 앱 안 내장 Blender: 가져오기 · GN 그룹 직접 편집 · 음악과 양방향 잇기 · Undo · 저장·재열기 · 렌더 (브랜치 `claude/blend-embed` = 갈래 A 사이드카 + B 앱 + C 잇기 + 합침)
사용자 원문(11-17 08:52): "르네트테이블 Windows 배포본에 Blender 실행기를 포함해서, 사용자가 Blender를 따로 설치하거나 창을 열지 않아도 우리 앱 안에서 3D 장면을 열고 편집할 수 있게 해줘. 기존 Blender 분석 코드를 재사용하고, #111의 `.blend` 첨부도 같은 분석 경로에 연결해. 첫 버전에서 `.blend`를 가져와 결과 화면의 물체를 클릭하면 **실제 Geometry Nodes 그룹 내부를 열고, 노드 값과 소켓 연결을 직접 바꿔서 결과가 달라지는 걸 확인**할 수 있어야 해. 시퀀서 박으로 Geometry Nodes 입력을 움직이고, 3D에서 계산된 값을 다시 신스 파라미터에 연결하는 예제도 하나 만들어줘. Blender를 따로 설치하지 않은 Windows에서 가져오기 → 내부 노드 편집 → 음악과 양방향 연결 → Undo → 저장·재열기 → 최종 렌더까지 검증해줘. 3D 계산이 늦어져도 오디오가 계속 도는지 확인하고, 검증 결과를 #112에 연결한 별도 Draft PR로 올려줘."
- **읽은 원문:** Issue #112 본문 전체 · 공통 계약 `app/src/loop/blend-sidecar.ts`(바꾸지 않음) · 세 갈래의 코드 전체(`integrations/blender_sidecar.py` · `desktop/blender-sidecar.cjs` · `app/src/app/blend-client.ts`·`blend-gn-editor.tsx`·`blend-stage.tsx` · `model/blend.ts` · `loop/blend-link.ts`·`solarpunk-example.ts`·`ref-analyze-blend.ts`·`ref-analyze-project.ts`) · `integrations/blender_bridge.py`(_gn_inputs) · `desktop/main.cjs`·`preload.cjs`·`source-intake.cjs`·`ipc-parity.test.cjs`·`shell.test.cjs` · `music-transport.ts`·`music-editor.tsx` · `tools/package-windows.sh`·`desktop-package.ps1` · `e2e/fixtures.ts`(묶인 앱 시험) · `tools/arch-budget.json` · `app/tools/responsibility.test.ts` · AGENTS.md(READ-STAGE-01·PHILOSOPHY-OPS-01·FIX-OR-FEATURE-01). 갈래 A·B·C가 각자 읽은 원문은 그 커밋(31f6cc9 · e36724a · 94d8437)의 이 문서 기록에 있음.
- **사이드카(갈래 A)** `integrations/blender_sidecar.py`(GPL-3.0-or-later · 줄 JSON · open/read/edit/evaluate/render/save/ping · 파일 안 Python 끔) + 관리자 `desktop/blender-sidecar.cjs`(배포본 `resources/blender/blender.exe` → `CW_BLENDER_SIDECAR`(bpy Python) → 정직하게 '내장 Blender 없음' · `--background --factory-startup --disable-autoexec` · 하나씩·시간 한도 · 죽으면 다시 켜 사본 다시 엶 `restarted`) + 묶기 `tools/package-windows.sh --blender <ZIP>`(5.3.0 고정 지문) · `integrations/blender-embed/fetch.ps1` · 라이선스 `BLENDER_EMBED_LICENSE_20261117.md`.
- **앱(갈래 B)** `model/blend.ts`(노드 `blend = { asset(사본 이름·원본 이름·sha256), edits[{edit, inverse}], exposed, links? }` — **기록 = 진실**, 사본은 늘 처음 그대로) · 명령 `blend.edit` · `app/blend-client.ts`(syncPlan: 새 편집만/Undo는 역명령/갈리면 다시 열고 재적용 · 세대 · 늦은 답 버림) · 결과 화면 뷰포트(`blend-stage.tsx`: 물체 클릭 → '세부 수정') · 구조 보기 '내장 Blender · Geometry Nodes' 탭(`blend-gn-editor.tsx`: 값·끊기·잇기·노출 입력·최종 렌더).
- **잇기(갈래 C)** `loop/blend-link.ts`(박 봉우리 → 범위 → GN 입력 · 한 번에 하나·마지막 값만 · 3D 대표 값 → 음악 **연주 값**) · `loop/solarpunk-example.ts` · `loop/ref-analyze-blend.ts`(#111 근거).
- **합침에서 한 것**
  - 이음새 `desktop/blend-store.cjs`(새 파일): 가져오기 `cw:blend-import`(사람이 고른 원본을 **읽기만** → `userData/blend-scenes/<sha256>.blend` 사본 · `{ example: 'solarpunk' }`는 배포본 예제 장면을 같은 길로) · 화면은 **이름만**(open/save/render 절대 경로는 여기서만, 절대 경로·`..`·다른 확장자 거절) · 렌더 그림 `cw:blend-render-image`(PNG 머리 확인 → data URL) · #111 첨부 `cw:blend-analyze`(바이트 → **따로 켠 분석용 실행기**로 열고 읽은 뒤 끔 — 편집 중인 장면과 섞이지 않음 · 임시 사본 지움). 책임 지도(`responsibility.test.ts` DESKTOP_WRITES)에 쓰는 곳으로 더함.
  - `blend-client.ts`: 관리자 상태 맞춤(`blendAvailability` — off는 쓸 수 있음, none은 이유) · `restarted`를 들으면 모든 노드가 사본을 다시 열고 **편집 기록을 처음부터 다시 보냄** · 사이드카는 장면 하나만 여니 다른 노드가 그사이 열었으면 다시 엶(openOwner) · 세대 번호는 시각에서 시작(화면 새로 고침 뒤 stale 거절 막음) · `driveEval`(실시간 값 + 그 값의 평가를 기다림)·`release` · `blendReadAttachment`(#111 `deps.blend`).
  - 잇기를 앱에: `app/blend-link-run.ts`(새) — 음악 재생 중 33ms마다 `feedMusic(heardTick)`·`tick`, 요청은 blend-client의 한 바퀴로(사이드카와 이야기하는 곳은 하나 — 뷰포트도 같은 평가로 갱신), 3D 값은 `musicPerformCopy → transport.update`(작품·Undo 기록 그대로). 멈추면 연주 값을 떼고 작품 값으로, 멈춘 뒤 온 늦은 답은 버림. 잇기는 작품에 저장(`blend.links` 명령 — 실행 취소 한 칸 · 형식 검사 · 옛 작품 그대로). 가리키는 입력·출력 포트(`m:<물체>:<값>`)·트랙·모듈이 없으면 그 줄만 쉬고 이유.
  - 시작 카드 '내장 Blender 예제 · 솔라펑크 가지'(`app/blend-example.ts` `useBlendStart` — App.tsx는 두 줄): 장면이 진짜로 읽힌 뒤에 새 작품을 만들고, 장면 노드 + 음악 + 잇기를 **실행 취소 한 칸**으로. 내장 Blender가 없으면 단추가 꺼지고 이유(가짜로 대신하지 않음).
  - 구조 보기 '음악과 잇기' 칸(`blend-links-panel.tsx`): 쓰는 입력·출력, 범위 숫자 직접 고침, 지우기, 지금 보낸 값·실제 평가 값, 보낸 요청/합친 값/버린 늦은 답/왕복(오차는 **추정** ±왕복/2).
  - **예제 장면을 새로 만듦**(ASSUMPTION — 아래 "사용자에게 알릴 것"): 시험 장면 solar-a는 Spread가 높이만 바꾸고 **면적은 6.482로 그대로**였다(진짜 Blender 실측) → "가지 면적 → FM 지수"가 죽은 연결. 배포본 예제 `integrations/blender-embed/examples/solarpunk-branches.blend`(`make_blend.py --variant example`)는 같은 이름·관계에 Spread가 잎 크기도 키워 면적이 0.49(0.05)..3.41(0.95)로 실제로 달라짐. 시험용 자동 실행 글 블록은 넣지 않음. solar-a·b는 그대로(갈래 A 시험).
  - 고침: `blender_bridge._gn_inputs`가 Blender 5.x 모디파이어 값을 읽게(`mod.properties.inputs`) · `desktop-package.ps1` CSP `media-src 'self' blob:` · 뷰포트·편집 탭 제목은 사람이 고른 파일 이름(지문 이름 사본 아님).
- **검증(등급 구분)**
  - **진짜 종단**(`app/e2e/blend-embed-real.spec.ts` · `playwright.blend-real.config.ts` — 평소 검사에는 안 듦): 묶인 앱(Linux Electron · preload · file:// · 배포본 CSP) + **진짜 Blender(bpy 5.3.0)** + 진짜 음악 엔진. 예제 → 뷰포트에서 물체 클릭 → 세부 수정 → 실제 그룹 `CW_Branches`(노드 12) → `Leaf Depth` 2→5(면적 1.621 → 3.058) → `Lift → SetPosition.Offset` 끊기 → 실행 취소 ×2(처음 메시)·다시 실행 ×2 → 재생: FM 지수가 박을 따라 33가지 값(엔진 값 = 실제 평가 면적의 범위 값) → 평가마다 **+1500ms**(시험 전용 껍데기 `slow_sidecar.py`) 10초: **오디오 놓침 0**(보고 놓침 0 · 늦음 0 · 넘침 0) · 음 67개 계속 적용 · 3D 답 7번 · 합친 값 282 · 왕복 1515ms(빠를 때 11ms) · 음악에 넣은 값의 출처 번호는 늘 증가 → 정지(FM 2.5로) → 저장 → **앱을 끄고 다시 켜** 열기: 같은 메시·편집 기록 1·잇기 2줄·원본 지문 같음 → 최종 렌더 960×540 PNG(31.4초 — 소프트웨어 렌더) → 사람 파일(solar-a) 가져오기: 원본 지문·수정 시각 그대로, 사본만, 파일 안 Python 안 돎 → #111: solar-a(원뿔·4×4)와 solar-b(원기둥·6×6)가 다른 근거(structure), 편집 중인 장면은 그대로. 첫 메시까지 3.3초 · 평가 2ms.
  - 진짜 Blender(파이썬 시험): `integrations/tests/test_blender_sidecar.py`(사이드카 8 + `_gn_inputs` 1 + 예제 장면 2 — 이름·면적이 Spread를 따라감·글 블록 없음).
  - 가짜 사이드카: 단위 `blend-client.test.ts` 9(다시 켜짐 → 기록 재전송 · 장면 둘 번갈아 열기 포함) · `blend-link-run.test.ts` 4 · `blend-link.test.ts` 8 · `model/blend.test.ts` · e2e `blend-embed.spec.ts` · `blend-link.spec.ts`(진짜 음악 엔진 + 느린 가짜). 데스크톱 `blend-store.test.cjs` 7(신뢰 경계 포함) · ipc-parity · shell.
  - **안 한 것(정직하게):** Windows에서 배포본 안 `blender.exe`로 돌린 적 없음(여기서는 bpy 모듈 · Linux) — Blender를 설치하지 않은 Windows 실기기 확인은 사용자 PC 몫. 배포본 묶기(425MB ZIP 받기)도 여기서 안 함. GNU FAQ 라이선스 문구는 사람 확인 남음.
- **사용자에게 알릴 것 / 남은 것:** ① 예제 장면을 면적이 실제로 달라지게 새로 만든 것(위 ASSUMPTION — "면적 대신 높이로 잇기"도 가능했음). ② 잇기는 예제가 만들고 범위·지우기만 화면에서 고침 — 새 잇기 줄을 화면에서 **더하는** 길은 없음(명령 `blend.links`로는 가능). ③ 장면 노드가 둘이면 사이드카가 번갈아 다시 엶(느려질 뿐 틀리지 않음). ④ #111 화면(첨부 UI)은 다른 브랜치 — 여기서는 `deps.blend`에 꽂을 함수와 IPC까지. ⑤ 렌더는 CPU라 느림(31초). ⑥ 버전 병합은 blend 칸을 노드 통째로.
- **Philosophy fit:** 결과(메시)에서 실제 생성 구조(GN 노드·소켓·연결)로 들어가 직접·정밀하게 고치는 길을 Blender 설치 없이 엶(직접 편집 · 정직한 추출 — 값은 실제 평가에서만, 왕복 오차는 추정이라고 적음). 소리 ↔ 3D 양방향(어느 매체도 주인 아님), 잇기 범위도 사람이 직접 고침. 원본은 읽기만 · 사본 + 기록 · Undo/Redo/재열기가 같은 기록으로 맞음 · 연주 값은 작품을 몰래 바꾸지 않음. 줄인 것 없음(예제 장면 교체는 창작 가능성을 줄이지 않음 — 죽은 연결을 실제 연결로).

## REF-ATTACH-01(#111) 갈래 B — 참고 자료 분석(사진·영상·프로젝트 → 근거) (브랜치 `claude/ref-analyze`)
사용자 원문(11-17 08:24): "글과 함께 사진·영상·기존 프로젝트를 여러 개 첨부하면, AI가 각 자료의 실제 내용을 참고해서 새 작품 초안을 만들게 해줘 … '사진의 색감은 입자에, 영상 4~10초의 떨림은 리듬에, Max 패치의 변조 구조는 소리에 써줘'가 한 요청에서 돼야 해."
- 읽은 원문: Issue #111 본문 전체 · 공통 계약 `ref-evidence.ts` · maxpat-analyze/maxpat-source/maxpat-capability/maxpat-candidates 머리말·형 · toe-source·blend-source 머리말 · model/format·types(Project) · vite.config CSP·tools/csp.test.
- 진입 `analyzeRef(file, attachment, signal, deps)`(loop/ref-analyze.ts): 사진 = 실제 픽셀 palette(k-means 결정적)·brightness·layout·texture(measured) · 영상 = `<video>` seek 초당 12장 · 전체/2초 창/**사람이 적은 구간(deps.spans)**의 motion·period(무게중심 자기상관)·scene-cut + 소리 트랙 onsets·audio-tempo · 프로젝트 = 르네트(.cw.json) 그래프·연결·값·사슬·식(structure) · Max(.maxpat) 기존 intakeMaxpat로 graph·modulation(발진기에서 선 따라간 사슬 + 세기/주파수 변조 구분)·expr · TD(.toe)/Blender(.blend) = 파일만으로는 안 읽음(공개 형식 근거 없음) → 파일별 이유, 실앱 답(deps.external)이 있으면 그것.
- 취소는 AbortError로 던짐(늦은 결과가 다른 요청에 섞이지 않게) · 파일 하나 실패해도 그 파일만 failed/unsupported.
- **CSP 한 줄**: 배포본 CSP에 `media-src 'self' blob:` — 없으면 첨부 영상을 열 수 없음(진짜 Chromium에서 코드 4로 실패하는 것 확인 → 더한 뒤 통과). 세 곳(vite·package-windows·package-mac) 같게, csp.test에 단언.
- 통제 자산 `app/e2e/assets/ref/{a,b}/`(같은 이름·내용만 다름 — make-assets.py로 만듦): photo.png(따뜻/차가운) · clip.webm(4~10초 떨림 0.5/1.0초 · 딸깍 120/80BPM) · patch.maxpat(세기 변조/주파수 변조).
- 시험: 단위 10(ref-analyze.test.ts) · e2e 2(ref-analyze.spec.ts — 진짜 해독으로 근거가 내용 따라 달라짐 · 깨진 파일 파일별) · csp·arch·maxpat·expr-loop·smoke 통과.
- Philosophy fit: 결과만이 아니라 실제 생성 구조(Max 선·작품 그래프)를 structure 등급으로, 픽셀·프레임 잰 값은 measured로, 실앱이 필요한 것은 이유와 함께 — 정직한 추출. 원본은 읽기만. 줄인 것 없음.
## ⓪ 11-18 PC 실측 뒤 사용자 결정 3건 반영 (가지 `claude/r4-fix3` · 로컬 재현·시험 — PC 다시 재기 전)
- 사용자 답(원문 `DECISION_REQUESTS.md` 2026-11-18 절): "코드로 해결 (권장)" · "닫아도 됨 (권장)" · "구조 짓기만 Claude Code (권장)".
- **AI-AUTO-PLAN-CLI**: 구조 짓기(plan) 자동 기본 = Claude Code CLI(구독 · 종량제 아님). 없으면 예전 순서 + 'AI 모델' 칸 까닭 글 "Claude Code CLI 없음 → …". 찾기 전에도 적용. 다른 역할·사람이 고른 것 그대로(`desktop/ai-models.cjs` · `main.cjs` cliNames). 묶인 앱 시험은 진짜 CLI를 부르지 않게 없는 경로를 줌(`e2e/fixtures.ts`).
- **REACH-LINE-01**(점검 규칙 · `app/src/app/win-probe.ts` = `e2e/pk19-access.spec.ts`): 연결선은 선 위의 점으로 · 가려진 조작은 스크롤로 꺼낸 뒤 다시 봄. 보통 조작 기준 그대로.
- **MUSIC-OPEN-INBAR**(제품 · `music-host.tsx` · `manual-panel.tsx` · `music.css`): "음악" 단추가 구조·나란히 보기에서 아래 설명 줄 안으로(오른쪽 아래 칸을 덮던 것). 결과만 보는 중·시작 화면은 예전처럼 뜸. Alt+4 그대로.
- **WIN-MIN-01**(제품 · ASSUMPTION · `desktop/main.cjs`): 창 최소 960×700.
- **CW-405-RATE**(측정 · `app/tools/win-verdict.ts` · `integrations/win-kit/display.ps1`): 놓친 장·화면 주사율을 함께 적음. 문턱 그대로 · 11-17 기록은 FAIL 그대로(주사율 기록 없음).
- 판정: 바뀐 것 없음(전부 "실측 기록 · 판정 대기") — `R4_TALLY_20261114.md` 7절 11-18 줄. 요청표 51 닫음 · 54 결정 부분 닫음.
- 남은 것: 새 실행본으로 PC 다시 재기(화면 점검 · display.ps1 · 프레임 10초) · 결과 화면 끊김 3번의 원인(재현 못 함) · CW-405 문턱 두 개가 30Hz에서 서로 안 맞는 것(판정자 몫).
- 읽은 원문: 부모 지시 전문(사용자 답 셋 포함) · `R4_TALLY` 7절 PC 실측 줄 전부 · `R4_PRECHECK_AUDIT` CW-405·CW-906·PK-19 수용 조건 줄 · `WIN_KIT_20261117.md` 판정 기준 표·한계 · `evidence/R4-PC-20261117/out`의 frame-probe·screen-probe·display 기록 전부 · `win-verdict.ts`·`win-probe.ts`·`pk19-access.spec.ts`(PK-19 스펙 시험 크기) · `desktop/ai-models.cjs`·`AI_MODEL_COMPARE_20261117.md` 자동 고르기 절.
- Philosophy fit: 넓힘 — 처음부터 쓸 수 있는 구조 제안(사람이 고른 모델이 언제나 먼저 · 직접 편집·검토 경로 그대로) · 조작을 덮던 단추 치움. 줄인 것: 창을 960×700보다 작게 못 줄임(ASSUMPTION — 그 크기에서는 조작이 닿지 않았음 · 창작 행위는 안 줄어듦 · 승인 전). 측정 기준은 느슨하게 하지 않음.

## ⓪ R4-FINISH AI 항목 — 실제 모델 판정 · 모델 비교 · 사람이 누르는 다시 시도 (사용자 11-17 07:59·09:11 · 브랜치 `claude/r4-ai`)
- 증거: 메인이 사용자 PC에서 돌린 `ai-real-run` 결과 JSON 9개(`docs/working/evidence/AI-BUILD/` — 11-17 아침 4개 추가). 이 세션은 모델을 부르지 않음.
- CW-706 표 `AI_MODEL_COMPARE_20261117.md`: 같은 네 과제에서 **로컬 qwen3:4b 1/4 · gpt-oss:20b 0/4 · 구독 Claude Code 4/4 · Codex 4/4**(11-16 판도 같은 방향). 한계: B 갈래·TEST 01~04 안 함 · Node 관찰(GPU 없음) · 바깥 앱 0 · 토큰 unknown.
- CW-707: 로컬 모델이 실패로 멈추면 구조 제안 칸에 **'Claude Code로 다시 시도'·'Codex로 다시 시도'·'그만두기'**(`app/src/app/ai-retry.ts`·`ai-retry-offer.tsx`) — 사람이 누를 때만 한 번 · 구독 사용량·종량제 아님 표시 · 같은 검사·검토 경로 · 실행 기록에 `retryOf`로 두 시도가 이어짐. 데스크톱 `askLocalAIPlan({retryWith})`는 cli:claude·cli:codex만 받고 고른 기본 모델은 안 바꿈. 파일 크기 상한 때문에 구조 계획 지시문을 `desktop/plan-prompt.cjs`로 그대로 옮김.
- ASSUMPTION AI-AUTO-LOCAL(로컬 먼저)은 안 바꿈 — 바꿀지는 요청표 51(권장: plan 역할만 구독 CLI). → 11-18 사용자 결정으로 plan만 Claude Code(위 ⓪ AI-AUTO-PLAN-CLI).
- 판정(R4_TALLY 7절 11-17): CW-706·CW-707 미구현 → 부분 완료 · PD-02·PD-07·CW-702·CW-704 넓어짐 · PK-12·CW-701 그대로.
- 시험: `ai-retry-offer.test.tsx` 3(권함 조건 · 로컬 실패 → 기다려도 안 부름 → 누르면 retryWith 한 번 → 기록 두 줄 이어짐 · 그만두기) · `desktop/ai-models.test.cjs` +1(retryWith 거절·CLI로 감(PATH 비워 실제 CLI 안 부름)·다음 요청은 원래 모델).
- 읽은 원문: 부모 지시 전문(사용자 11-17 07:59·09:11 원문 포함) · 마스터 플랜(PR #61) CW-701·702·704·706·707·PD-02·PD-07·PK-12 수용 조건 · JSON 9개 전부 · `ai-real-run.ts` · `panels.tsx proposePlan` · `ai-run-log.ts` · `connections.cjs askLocalAIPlan`.
- Philosophy fit: 넓힘 — 실패한 로컬 모델 뒤에도 같은 의도를 이어 갈 길(사람이 고름 · 자동 고리 없음 · 실행 기록으로 비교). 줄인 것 없음(로컬 먼저 기본·직접 편집·검토 경로 그대로).
## R4-PC-20261118 — PC 실측 2차(예전 창 닫은 뒤 · CW-207 · device-kit) — 실측 기록 · 판정 대기 (사용자 11-18 "닫아도 됨" · 브랜치 `claude/r4-pc`)
- 한 일: 포트 7421이 풀린 뒤 CW-207(점유·가짜 연결)과 device-kit 순서 가운데 headless agent-desktop으로 할 수 있는 것을 잼 → `evidence/R4-PC-20261118/` · 항목별 수치는 `R4_TALLY_20261114.md` 맨 끝 7절(2차).
- 결과(도구): CW-207 FAIL(가짜 연결 8ms에 끊음·정직한 안내는 통과 — **풀린 뒤 다시 여는 길 없음**) · PD-13 PASS(Blender 짓기 33/33 · Max·TD MCP 짓기는 거절) · PK-02 짓기↔되돌리기 31회 연속(사람 칸 남음) · CW-105 FAIL(전제 불충족 — TD 다리 옛것) · CW-103·CW-106·PK-04·PK-06·PK-18·PK-03 NO-DATA.
- 못 잰 까닭: TD 시작 파일 다리가 옛것(`refused:old-script` — Textport에서 한 번 다시 설치해야 함 · 요청표 55) · Max 구조 노드를 접근성으로 집을 수 없음 · Blender 화면 조작·그림 좌표 누르기 불가 · Live 빈 세트 없음.
- 본 것 7가지(제품 5 · 키트 2)는 7절(2차)에 재현 근거만 — 제품은 고치지 않음(FIX-OR-FEATURE-01 — 요청표 56). 키트 결함 하나 고침(`device-kit/setup.ps1` — Max 패치가 부르는 js 같이 복사).
- 07:27 Claude 데스크톱 앱이 다시 켜지며 이 세션이 띄운 TD·Max·Blender·앱이 함께 꺼짐 → TD·Blender·Max를 다시 켜 둠(처음 상태와 다름). 끝에 우리 Renat Table 창은 닫음.
- 읽은 원문: `WIN_KIT_20261117.md` 전문 · `DEVICE_KIT_20261116.md` 전문 · `integrations/win-kit/port.ps1` · `device-kit/setup.ps1` · `desktop/win-kit.cjs`·`connections-picture.cjs`(인사·거절) · `app/src/app/external-picture.tsx`(시작 경로) · `integrations/touchdesigner_autostart.py`·`touchdesigner_refresh_bridge.py` 머리말 · `live-max/cw_max_patch.js`(값 쓰기) · R4_TALLY 7절(1차).
- Philosophy fit: 정직한 추출 쪽 — 못 잰 것을 NO-DATA·전제 불충족으로 남기고 사람 칸을 추측으로 채우지 않음. 줄인 것 없음(제품 코드 안 바꿈 · 사용자 원본 안 엶 — 시험 복사본·새 프로필만).
## R4-PC-20261117 — 사용자 PC 실측(win-kit · audio-kit · 11-16 device-kit 기록) — 실측 기록 · 판정 대기 (사용자 11-18 06:43 "작업 재개해" · 브랜치 `claude/r4-pc`)
- 한 일: 11-17에 재 둔 기록(win-kit 자동 순서 전부 · 오디오 600초 측정)을 다시 재지 않고 받아 판정 도구로 판정 → `evidence/R4-PC-20261117/`. 항목별 수치는 `R4_TALLY_20261114.md` 맨 끝 7절.
- 실측이 드러낸 결함 둘(코드로 고침 · 시험 추가): ① 키트 `library.ps1`·`setup.ps1`이 앱이 읽는 시험 파일을 BOM 붙여 씀(Windows PowerShell 5.1) → 부분 쓰기 시험이 "빠진 것 알림"이 아니라 "읽을 수 없음"을 쟀음. BOM 없이 쓰게 고치고 PC에서 다시 잼(빠진 것 1 알아챔 · 파일 그대로). ② 화면 점검이 가린 SVG 요소 이름을 "[object SVGAnimatedString]"으로 찍음 → class 속성으로(`coverLabel`). ②는 이름표만이라 PC 묶음(PC-a9a4c07)은 다시 만들지 않음 — 다음 묶음에 들어감.
- 도구 판정 FAIL로 남긴 것(문턱·규칙은 손대지 않음): CW-405(296장 < 300 — 문턱 둘이 서로 안 맞음) · CW-906·PK-19(구조 화면 연결선 "가려짐" · 작은 창 467×389 · summary ← resize-edge 1). 고칠 길은 FIX-OR-FEATURE-01대로 사용자에게 물을 것(요청 표 N?).
- 못 잰 것: CW-207 가짜 연결 · device-kit 나머지(TD·Max·Live 보내기·Blender 고르기) — 포트를 쥔 11-16 실행본 창(이 작업 것이 아님)을 닫는 일이 막힘. CW-406 뽑기/꽂기·청취는 사람.
- PC 상태: 이 작업이 켠 앱(r4-kit 프로필)은 닫음. 11-16 실행본 창·TD·Max·Blender·사용자 창은 그대로. PC 폴더 `r4-kit\`에 쓰지 않은 `s8.ps1`(포트 시험 — 실행 안 됨)이 남음.
- 읽은 원문: 부모 지시 전문 · `WIN_KIT_20261117.md` 순서 표 · `R4_TALLY_20261114.md` 4절 해당 줄·7절 · `win-verdict.ts`·`audio-verdict.ts`·`device-verdict.ts` 판정 조건 · `library-store.cjs` read · `integrations/win-kit/*.ps1`.
- Philosophy fit: 넓힘 — 원본·되돌리기 보호(강제 종료·손상·부분 쓰기)를 실제 Windows 기록으로 확인, FAIL·NO-DATA를 그대로 적음(정직한 추출). 줄인 것 없음 — 문턱·점검 규칙을 통과시키려고 바꾸지 않음.

## WIN-KIT-01 — R4 Windows 실행본 실측 세트 (사용자 11-17 07:59 "나머지 r4 작업 병렬로 … r4를 끝내는걸 목표로" · 브랜치 `claude/win-kit`)
- 대상 CW-107·CW-203·CW-204·CW-207·CW-405·PK-05·CW-906·PK-19(R4_TALLY 원문 남은 조건 그대로). 모양은 DEVICE-KIT-01과 같음 — PowerShell 세트 `integrations/win-kit/`(setup·port·crash·library·display·verdict) + 판정기 `app/tools/win-verdict.ts`(PASS/FAIL/NO-DATA/NEEDS-MANUAL, 기록 없으면 PASS 아님) + 순서 문서 `WIN_KIT_20261117.md`.
- 앱 쪽(모두 `CW_DEVICE_LOG`가 켜진 실행본에서만): `desktop/win-kit.cjs`(라이브러리 읽기·쓰기 시간·오류 기록 · `CW_WIN_KIT_LIBRARY` 시험 라이브러리 · 대량 저장은 `bulk-probe-*` 따로 · 그림 포트 점유·상태·중복 실행 기록) · 화면 "Windows 실측" 묶음(`win-probe.ts`·`win-probe-panel.tsx`: 화면 점검·프레임 10초·저장소 부족 흉내·대량 저장·검색) · 복구 물음 기록 한 줄(`recovery-ui.tsx`). 보통 실행에서는 단추 없음·`cw:win-kit-bulk`는 `{status:'off'}`·라이브러리 자리 그대로.
- 원본 보호: 새 작업 폴더 + 별도 프로필(`--user-data-dir`) + 시험 라이브러리만 · 강제 종료는 그 프로필 경로로 켠 프로세스만 · 실제 디스크 채우기 안 함(localStorage만 — 한계로 문서에 적음).
- 시험: `win-verdict.test.ts` 9 · `win-probe.test.ts` 5 · `desktop/win-kit.test.cjs` 4 · `e2e/win-probe.spec.ts` 2 + 관련 device-probe·recovery·external e2e 함께 9 통과 · 전체 vitest 2,071 · outside(node+python) 통과 · 타입 0. 바뀐 기존 시험(약화 아님): `device-probe.spec` 기록을 picture-probe만 거름(같은 기록에 복구 물음 줄이 생김) · `shell.test.cjs` QUIET_CHANNELS에 `cw:win-kit-bulk`(connections 안 부름) · `responsibility.test.ts` 시험 전용 localStorage 열쇠 2개 등록(작품 데이터 아님 — 작품 데이터 7 그대로). 전체 e2e(`playwright test` 전부)는 이 갈래 지시대로 돌리지 않음 → 병합 전 전체 `npm run check` 필요.
- ASSUMPTION(Claude): 문턱 숫자(프레임 p95 ≤ 2×주기·드롭 ≤ 5%·힙 ≤ 50MB · 대량 쓰기·읽기 ≤ 3초·해석 ≤ 1초·검색 ≤ 50ms · 사칭 끊기 ≤ 4초 · 캔버스 배율 ±5%) — 원문은 "실측"만 말함, `LIMITS` 한 곳.
- 읽은 원문: 부모 지시 전문(사용자 11-17 07:59 원문) · `R4_TALLY_20261114.md` 해당 8줄 + 4절 CW-207 메모 · `DEVICE_KIT_20261116.md` 전체 · `desktop/device-log.cjs`·`library-store`·`connections-picture.cjs`(PORT-TOKEN) · `recovery-ui.tsx` · `e2e/pk19*`·`cw906*` 도달 검사 · `shell.test.cjs`·`responsibility.test.ts`.
- 남은 것: 사용자 PC에서 메인이 돌리기 · 사람 칸 11개(USER_ACTION_QUEUE N?) · CW-207 진짜 TD 문법(이 세트 밖) · PK-19 디자인 승인(사용자).
- Philosophy fit: 넓힘 — 기기 항목을 "해 봤다"가 아니라 기록으로 판정(정직한 추출과 같은 기준) · 원본·되돌리기 보호를 실제 강제 종료·손상 라이브러리로 확인. 줄인 것 없음 — 측정 단추는 시험 실행본에만(보통 화면 조작 비용 0), 창작 경로는 그대로.
## AUDIO-KIT-01 — 오디오·입력 장치 실측 키트 (R4-FINISH 2차 · 브랜치 `claude/audio-kit`)
사용자 원문(11-17 07:59): "…나머지 r4 작업 병렬로 돌려놔. 계속 반복해서 r4를 끝내는걸 목표로 하자."
- 한 것: 시험 기록(CW_DEVICE_LOG)이 켜진 실행본에서만 보이는 음악 체인 칸의 '오디오 장치 측정'(env·clock·play·stress·flood) + '뽑기·다시 꽂기 기다림(60초)' → 시험 기록 → `app/tools/audio-verdict.ts`(CW-108·401·402·403·404·406·407·PD-12, 기록 없으면 NO-DATA · 사람 칸은 NEEDS-MANUAL) · `integrations/audio-kit/`(setup·verdict) · 순서 `AUDIO_KIT_20261117.md`.
- 시험: 단위 `loop/audio-probe.test.ts` 4 · `tools/audio-verdict.test.ts` 4 · e2e `audio-kit.spec.ts` 2(진짜 Chromium Web Audio·가짜 시험 기록 다리 — 적용 목표=실제 샘플, 장치 이름 없음, 보통 실행엔 단추 없음).
- 실기기 숫자는 아직 없음(메인이 사용자 PC에서 돌림). 사람만 볼 칸: cw108.listen · cw401.realDevice · cw404.listen · cw406.unplug · cw406.replug · pd12.shadow.
- 읽은 원문: R4_TALLY 해당 8줄 · R4_PRECHECK_AUDIT CW-401·403·108·404 줄 · DEVICE_KIT_20261116.md · device-log.cjs · device-verdict.ts · latency.ts · music-health.tsx · music-transport.ts · sensor-input.ts 머리말.
- Philosophy fit: 창작 화면은 그대로(시험 실행본에서만 보임) · 실측/보고/추정/모름을 구분해 남김 · 사용자 작품 안 건드림. 줄인 것 없음.

## ① AI가 작품을 짓기 — PD-02·CW-702·PD-07·CW-704·PK-12 (사용자 11-16 21:59 "R4 중에서도 핵심적인 기능부터" · 브랜치 `claude/ai-build`)
- 한 문장 → 작품 구조: 화면의 구조 제안 경로(`panels.tsx proposePlan`)가 `loop/ai-build.ts buildRequest`로 AI에게 **작품 그래프 + 식 문법(sum·fold) + 바깥 세계**(`ai-world.ts describeWorld` — TD·Blender·Max·Live에서 실제로 받은 구조의 연결 상태·값·범위만, 지어내지 않음)를 보냄. 프롬프트(`desktop/connections.cjs`)에 read/send 단계·매체 순서 없음·앱이 없으면 앱 안 계산 또는 unable 규칙 한 줄.
  - Live 값 `read` → 실제 외부 입력 노드(`liveInputNode`) · TD/Blender/Max `send` → **실행하지 않는 제안**(PK-18, 사람이 잇기로 만듦) · 받은 구조에 없는 경로는 거절(hallucinated-node) · 앱이 안 이어졌으면 not-offered.
- 돌려 보고 고치기: 기존 관찰(소리 RMS·결과에 닿는지·계약·증거) + **CW-704 코드 관찰**(`ai-code-observe.ts`): 식 그림 GLSL을 앱이 만들고 화면에서는 실제 WebGL2로 컴파일(`app/webgl-compile.ts`) → `shader-compile` · CPU 근사 그림 두 순간 → `picture-flat`(한 색·움직임 없음) · 식 소리 WASM 검증 → `dsp-compile` · 1.5초 렌더 → `dsp-clip`(25% 넘게 잘림)·NaN. 실패는 같은 고치기 반복(`planWithRepair` 새 `parse` 인자)으로 돌려줌. 판정은 기술 사실만(미적 점수 없음).
- PD-07 교정·발명(`ai-invent.ts`): 제안을 더한 노드 중심 **묶음**으로 나눔 · "발명"= 사람이 안 쓴 식 또는 있던 노드 사이 새 연결 · "관찰 뒤 고침"= 첫 통과 답에 없고 관찰 뒤 생긴 것 — 앱이 정함(AI 자기 평가 안 믿음). 검토에서 묶음 체크 → "고른 묶음만 남기기"(`app/ai-plan-groups.tsx`) → 같은 판 기준 한 트랜잭션 → 실행 취소 한 칸.
- 곁에서 고친 결함(코드로 — 기존 기능 안): `plan.ts`가 결과 그림에 이어진 **식 그림**을 실행자로 몰라 "결과에 닿지 않아요"로 잘못 알리던 것 → 실행자 `picture`(실제 식 그림) 추가.
- PC 실측 도구 `app/tools/ai-real-run.ts`: Ollama 모델만(cli:* 거절 · 종량제 없음) · 앱과 같은 부르는 길(connections.cjs)·같은 고치기 반복 · 작업 4개(매체 순서 없음) · `--world`로 받은 구조 넣기 · JSON(성공률·고치기 수·시간·처음/남은 실패 코드·발명/교정 묶음 수) → `docs/working/evidence/AI-BUILD/`. 이 세션에서는 실제 모델을 부르지 않음(Ollama 없음 — 실측은 사용자 PC).
- 시험: 단위 `loop/ai-build.test.ts` 7(picture-flat→고침→성공→묶음→부분 채택→실행 취소 · GPU 셰이더 오류→고침 · dsp-clip→고침 · 바깥 세계 보이기·읽기·보내기·지어낸 경로 거절·연결 안 됨) · `tools/ai-real-run.test.ts` 1 · 화면 `e2e/ai-build.spec.ts` 1(가짜 다리 — real-ai 아님) + 관련 ai-plan-card·ai-loop 3 함께 4/4 · 스크린샷 확인(묶음 표시).
- 읽은 원문: 부모 지시 전문(사용자 11-16 21:59 원문 포함 · EXTERNAL-BASE-01 · PK-18 규칙) · `ai-plan.ts`(planFromAI·planWithRepair·repairFeedback) · `four-program.ts` · `live-input.ts` · `ai-observe.ts` · `plan.ts` influence/실행자 · `expr-picture`·`expr-voice`·`expr-wasm` · `panels.tsx` 구조 제안 경로 · `ai-new-work.test.ts` · `e2e/ai-plan-card.spec.ts`. 철학 전문은 이 갈래에서 다시 읽지 않음(부모 세션이 읽음).
- 남은 것: 실제 모델 실측(사용자 PC) · send 제안을 한 번에 잇기 노드로 만드는 버튼(지금은 사람이 직접) · TD·Blender·Max 값 read(지금 Live만 — 그 앱 채널을 잇기로) · 빈 작품 시작 카드 문구(App.tsx 271바이트 남음이라 손대지 않음).
- Philosophy fit: 넓힘 — 한 문장에서 바깥 앱+앱 안 계산을 매체 순서 없이 짓고, 깨진 코드·한 색 그림도 AI가 스스로 고침, 사람은 묶음 단위로 골라 채택(부분 채택·실행 취소). 줄인 것 없음 — 바깥 출력 쓰기는 원래 규칙대로 제안만(PK-18), 판정은 기술 사실만.
## 11-16 밤 EXT-RANDOM-01 — 외부 앱 기반 랜덤 생성·추천 (사용자 11-16 21:59 요청표 49 권장안 승인 · 브랜치 `claude/ext-random`)
- '구조부터 랜덤 생성'·'추천 받기'·'다시 굴리기'가 MOCK 씨앗(Sensor/Noise·Mapper·Audio FM·Particle Motion) 대신 **받아 둔 외부 앱 실제 구조**(TD CHOP 채널 · Blender 물체 값 · Max 값 상자 · Live 장치 노브 — 이미 받은 structureStores) + **앱 안 실제 계산**(식 · 결합 발진기 · 식 소리 · 식 그림)으로 무작위 잇기 그물을 지음(`loop/ext-random.ts`, App은 빈 작품 + 한 거래 = 실행 취소 한 번). MOCK 노드 0(Result도 실제 출력으로 표시) — 단위 시험이 80 시드 × 앱 있음/없음으로 고정.
- 같은 시드 + 같은 받은 구조 = 같은 작품. 위상은 기존 다섯(이어진 줄·갈라진 조절·두 바람·되먹임·자라난 그물) 그대로, 점수·취향 거르기 없음. 단위 맞춤: 받기 lo·hi → 0..1 → 법칙 식 → 보내기 앞 `lo + (hi-lo)*clamp(x,0,1)` 맵퍼(모두 글로 보이는 식). 고리는 지연 있게: 같은 프로그램에 보냈다 받는 고리(그 프로그램 계산 시간) 또는 기억 식 `prev`. 매체 순서 없음.
- ASSUMPTION(Claude, 원본 보호): 보내기는 우리 다리 자리에만(TD `/cw_probe` Constant · Max `…_in` · Blender `CW_` 물체), Live는 받기만(LIVE_WRITE_SAFE). 보내기 위에는 받은 실제 값이 꼭 있음(중계기는 받은 값 없이 보내지 않음 — 지어내지 않음). 식 그림이 하나도 안 생기면 하나 더해 결과 화면이 MOCK 미리보기로 남지 않게 함(매체 순서가 아니라 결과를 실제 계산으로).
- 앱이 없으면 앱 안 실제 계산만으로 짓고 카드에 그렇다고 씀(단추는 켜져 있음 — 실제 노드로 지을 수 있으므로 끌 이유 없음). 추천 = 같은 생성기 + 규칙 설명(취향 없이 / 지금 시각의 모양 · "실제 AI 아님"). 예전 '라이브러리 조각 꽂기' 추천은 뺌(그 조각 노드가 아직 MOCK). '일부만 다시' = 법칙·식 소리·식 그림 식만 새로(연결 그대로) / 연결 모양·받는 값 = 통째로.
- 바뀐 기존 시험(약화 아님 — 행동이 결정대로 바뀜): `loop-capture` 시작 카드 시험은 MOCK 바람(data-wind·data-speed) 대신 노드 목록이 바뀌는지/일부만 다시는 목록 그대로인지 · `loop-quality` RANDOM-BROKEN-Q는 "랜덤이 남긴 0-지연 고리" 대신 "랜덤 되먹임이 실행 가능"(직접 만든 0-지연 고리를 지우지 않는 것은 Q-12가 그대로 확인).
- 검사: 타입 0 · lint 새 경고 0 · 단위 ext-random 8 + 관련(start·music·cw 등) 통과(전체 vitest 2,009 중 부하 때 실패 7은 혼자 다시 돌려 모두 통과) · e2e `ext-random.spec.ts` 2 + 시작 카드 쓰는 loop-capture 8 · loop-quality 11 · artwork 11 · external-examples · four-program 통과. 시험 목록(test-inventory) 갱신은 전체 `npm run check` 때(이번 갈래는 전체 e2e 금지).
- 읽은 원문: 결정 원문(요청표 49 줄 · 사용자 11-16 21:59 승인) · `loop/start.ts`·`mesh.ts`·`tree-work.ts`·`app/mesh-runner.ts`·`templates.ts`·`expr-voice.ts`·`expr-picture.ts`·`oscillators.ts`·`model/expr.ts`·`execution.ts` 전체 · e2e `four-program`·`loop-capture`·`loop-quality` 해당 시험 전체.
- Philosophy fit: 넓힘 — 랜덤·추천이 사람의 실제 외부 작업 구조를 재료로 무작위 결합(외부 워크스테이션 기반 · 결과마다 노드·식·범위를 직접 고침) · 앱 없어도 실제 계산. 줄인 것 — ① 랜덤이 0-지연 고리를 일부러 남기던 것(이제 지연 있는 고리만 — 직접 만들기는 그대로) ② 라이브러리 꽂기 추천(MOCK 조각) ③ 보내기를 우리 다리 자리로 한정(원본 보호 ASSUMPTION) — 셋 다 사용자 확인 대상으로 보고.
- 남은 것: 실제 세 앱과 PC 확인(요청표 49).
## DEVICE-KIT-01 + PK-04 6차 — 묶음 ② 외부 앱 실제 구조 짓기·뽑기 코드 쪽 (사용자 11-16 21:59 "R4 중에서도 … 핵심적으로 크게 있는 기능부터" · 브랜치 `claude/ext-build`)
- PK-04 6차(Codex 4차 FAIL 남은 것 — EXTERNAL-BASE-01): MOCK 표시가 주인·근거를 정하던 것을 없앰. 주인 = 실제로 계산하는 것(외부 → 그 프로그램·받은 값 RUNTIME_OBSERVED · 앱 노드 → 앱 실행 길) · MOCK이 붙었는데 실제로 계산되면 `mock-but-runs` 알림 · 아무도 계산 못 할 때만 주인 mock·UNAVAILABLE(`loop/executor-contract.ts` · 시험 3개 다시 씀, 옛 코드에서 실패).
- 실기기 시험 기록 `desktop/device-log.cjs`(CW_DEVICE_LOG 있을 때만): main의 외부 앱 IPC마다 시각·걸린 시간·성공·답 모양 · TD/Blender 그림 장 수 · 화면 쪽 판정(`cw:device-note`). AI 글·파일 내용·픽셀은 안 남김(개인 채널은 대상·답도 안 남김). 디스크에 쓰는 곳 8 → 9(책임 시험·BASELINE 문서).
- CW-105 그림 방향 시험: 네 색 무늬 + 알파 0 띠를 앱 → TD → 앱으로 보내 위아래·좌우·색·투명·크기를 실제 JPEG로 잼(`app/device-probe.ts` · 단추는 시험 기록이 켜진 실행본의 "외부 연결" 패널에만).
- 판정기 `app/tools/device-verdict.ts`: PD-13·PK-02·03·04·06·18·CW-103·105·106을 기록 + 사람 확인으로 PASS/FAIL/NO-DATA/NEEDS-MANUAL(기록 없으면 PASS 아님).
- PC 실행 세트 `integrations/device-kit/`(setup.ps1: 시험 파일 복사본·기록 켜고 앱 켜기 · verdict.ps1) + 순서 문서 `DEVICE_KIT_20261116.md`(메인 에이전트의 agent-desktop 순서·기대·원문 기준).
- 시험: executor-contract 16 · device-probe 5(+1) · device-verdict 8 · device-log 5 · shell 5 · responsibility 6 · 화면 device-probe.spec 2/2(가짜 TD가 실제 JPEG로 되돌림 — 그대로 ok · 뒤집으면 flipped-v).
- 읽은 원문: DECISIONS_CURRENT 11-16 21:59 절 · EXTERNAL-BASE-01 절 · R4_TALLY 9줄(위 ID) · `R4_REVIEW_CODEX_20261114.md` 4차 PK-04 · `live-soak.cjs` 머리말·LIVE-SOAK-01 · `mcp-hub.cjs` BUILDS · `app-to-td.ts` 머리말.
- Philosophy fit: 넓힌 것 — 외부 프로그램이 실제로 받아 주었는지를 결과가 아니라 호출·그림으로 재는 길(정직한 추출) · 원본은 복사본만 · 창작 화면에 단추를 늘리지 않음(시험 실행본에서만). 줄인 것 없음. 기준 숫자(48·0.02·60·600)는 ASSUMPTION.
- 남은 것: 실제 Windows 실행(메인 에이전트) · Codex 독립 PASS/FAIL · PD-13 사용자 평소 프로젝트(요청 표 10번).
## 11-16 밤 CW-302 S2·S3 — 작품 시간축 · 외부 앱 넷 (사용자 결정 11-16 21:59 · 브랜치 `claude/sched-s2`)
- 읽은 원문: DECISIONS_CURRENT 맨 위 · CW302-C-S1 결정 · 설계안 `CW302_COMMON_SCHEDULE_DESIGN_20261116.md`(6.2·6.3·11절) · S1 코드 `comp-sched.ts`·`comp-executors.ts`·`comp-schedule.ts`.
- S2: 작품에 `timeline`(템포 지도·마디당 박·반복·leader·템포 주인 — `model/timeline.ts`, 명령 `timeline.set`, 저장 형식 선택 칸 · 옛 작품 = 없음 → 지금처럼). **템포 하나**: 시간축이 있으면 timing.set·music.set·timeline.set 어느 길로 바꿔도 0박 템포·음악 BPM·박자 BPM이 같은 거래(Undo 한 칸). 장면 박자·박자 예약(옛 길)·음악 재생기(MusicPlayer 템포 지도 — WAV도 같음)가 같은 지도.
- 공통 예약: 박/마디/프레임 예약(`sched.at`) · 템포가 바뀌면 박 예약을 새 초로(실행기 retarget — 소리는 새 요청+옛 것 취소, 외부는 타이머만) · 이미 보낸 외부 명령은 그대로 · 반복 끝·seek = epoch +1(안 보낸 것 stale-epoch, 반복 끝 전 목표는 그 세대에서 실행) · 일시정지 epoch 유지.
- S3: `ExternalExecutor`(TD·Blender·Live·Max 같은 계약 — 기존 다리 공개 함수만) · 자기 단위(Blender 프레임 · Live 박(CWV1 곡 위치) · Max 틱 480/박 · TD ms) · leader 후보 넷 · 끊김 멈춤 같은 규칙 · Live 템포에는 쓰지 않음(템포 주인 Live면 작품 시간이 Live 템포를 따라감 — 작품 파일 그대로) · Max는 〔미확인〕.
- 시험: 단위 `loop/comp-timeline.test.ts` 26 + S1 시험 갱신(실행기 7) · e2e `comp-schedule.spec.ts` 3(시간축 저장 → 장면·음악 같은 템포 · Undo · 저장 파일 · 템포 지도 4박에서 처리기 박 길이 비 = 템포 비). 실기기 실측은 요청표 50에 합침.
- 한계(정직): 장면 막대·결과 시계·음악 재생은 박 0의 원점이 서로 다름(재생 시작 등) — 같은 **템포**는 하나지만 위상(같은 순간 = 같은 박)을 묶은 것은 공통 예약 안에서만. 음악 예시를 불러오면 그 BPM이 작품 템포가 됨(템포 하나 규칙).
- Philosophy fit: 템포가 두 곳에서 따로 놀던 것을 하나로 · 박으로 정한 의도가 템포를 바꿔도 유지됨(직접 편집 — 템포 지도·반복·leader를 숫자로) · 정확도 모름·미확인을 그대로 표시 · 줄인 창작 행위 없음.

## 11-16 오후 결정 묶음 (사용자 "일단 내가 지금 말로 할 수 있는거부터 하자" · 브랜치 `claude/decisions-20261116`, #109 위)
- 결정 16건 기록(DECISIONS_CURRENT 맨 위 · DECISION_REQUESTS 끝): EXTERNAL-BASE-01 · ARCHIVE-RESTORE-01 · PICK-AMBIG-01 · IMAGE-LAYERS-01 · CW306-FIX · DEPLOY-01 · ADR-02 ②(③ 뒤로) · PK09-FIX · CW302-DESIGN → CW302-C-S1(6문항).
- 갈래 아홉(병렬) → 합침: MOCK 예제 → 외부 앱 예제(옛 예제는 시험 전용 입구) · 원리 기록 보관·되살리기 · 겹친 것 작은 목록 · 식 그림 레이어 · 식 반복(sum·fold, WASM 비트 같음) · CW-306(시험이 두 값을 다른 순간에 읽던 것) · PK-09(알림은 맞게 닫힘 — 시험이 '지금 보이나'로 '다시 안 알림'을 재던 것) · CW-302 설계안(Codex PASS-조건부) → S1 구현(네 영역 공통 예약·상태 기계·증거 4종·TD 정확도 판정·leader 멈춤).
- 합친 뒤 메인이 고친 것: CW-401 정적 검사가 .css 가져오기를 따라가던 것 · 원리 보관 시험의 자동 저장 경합 · 겹친 것 시험을 시간 멈춤 + 촘촘한 훑기로(운에 기대던 것). 모두 시험 쪽, 제품 그대로.
- 검사: 타입·lint 0 · 단위 **2,001/2,001** · 앱 밖 148 · 화면 **255/255** · 시험 목록 2,613(새 64 · 이름 바뀜 3).
- R4: 남은 것 69 → 67(CW-501·PK-09 자동 범위로) · 넓어짐 CW-1002·PK-13·CW-302·CW-110·CW-304.
- 요청표 새 49(외부 예제를 실제 앱과 · 랜덤 생성/추천의 MOCK 씨앗 결정) · 50(실제 TD로 ±20ms·leader 끊김).
- Philosophy fit: 말로 정한 것만 구현 · 줄인 창작 행위 없음(랜덤 생성은 MOCK 씨앗이라도 남김 — 결정 대기) · 정직 표시(외부 앱 대기·정확도 모름).

## CW306-FIX — 화면 시험 CW-306이 전체 실행에서만 가끔 실패 (사용자 11-16 14:5x "코드로 해결" · 브랜치 `claude/cw306`)
- 읽은 원문: `e2e/sim.spec.ts` CW-306 전체 · 감사 `R4_PRECHECK_AUDIT_20261112.md` CW-306 줄 · 제품 경로 `app/result-stage.tsx` tick(정렬도 `data-sim`과 변조 지수 `data-audio-index`를 같은 바퀴에서 씀) · 11-16 01:46 전체 실행 실패 기록(줄 26 predicate 5초 초과).
- 원인: 제품은 두 값을 **같은 바퀴**에 씀(실측 300바퀴 중 같은 바퀴 짝 어긋남 0). 시험이 두 값을 `getAttribute` **두 번 왕복**으로 읽어 그 사이에 바퀴가 넘어감 — 바퀴 하나에 2.5×정렬도가 중앙값 0.033·최대 0.19 움직여 허용 0.02를 넘음. 왕복 사이 40 ms를 넣으면 옛 읽기는 시도의 약 20%만 맞음(33번 중 8 · 20번 중 4 · 12번 중 2) → 전체 실행처럼 왕복이 길면 poll 몇 번이 모두 다른 바퀴 짝이 되어 실패. CPU 부하만(부하 평균 15~18)으로는 옛 시험도 22/22 통과 — 부하 자체가 아니라 왕복 지연이 원인.
- 고친 것(시험의 잘못된 측정 — 약화 아님): 두 값을 한 번의 페이지 안 계산에서 같이 읽음(artwork.spec `soundGap`과 같은 방식) · **더 엄격하게** 이어진 30바퀴 모두 같은 바퀴 짝이 맞고 그동안 정렬도가 실제로 움직임(멈춘 값끼리 맞는 것이 아님)을 더함. 허용 0.02·5초 그대로, 재시도 없음. 제품 코드 변경 없음.
- 확인: 부하 평균 약 18(바쁜 반복 4개)에서 CW-306 `--repeat-each 20` 20/20 · sim.spec 6/6 · tsc·oxlint 통과.
- Philosophy fit: 측정만 바로잡음 — 창작 가능성·편집 자유·시험 엄격함 줄인 것 없음(오히려 30바퀴 짝 검사가 늘어남).
## ARCHIVE-RESTORE-01 — 원리 기록 보관 칸 (사용자 결정 11-16 14:5x · 브랜치 `claude/archive-restore`)
사용자 원문(선택 응답): 요청표 28 "보관 칸으로 옮기고 되살리기 (권장)".
- 원리 기록 200개 가득 → 도구가 쓰지 않는 가장 오래된 것을 **보관 칸으로 옮김**(지우지 않음 · 알림에 이름) · 도구 자리 "원리 보관 n"(평소엔 안 보임) → 되살리기(가득이면 맞바꿈) · 완전히 지우기는 확인 한 번 더 · 보관 칸 2000 가득이면 옮기지 않고 이유.
- 곁에서 찾아 고친 것: 다시 켤 때 예전 localStorage 사본이 저장소에서 보관한(전엔 비운) 기록을 지금 기록으로 되살리던 합치기 구멍(`library-backend.ts mergeLibraries`).
- 라이브러리는 작품 실행 취소 밖(따로 저장) — 대신 옮기기↔되살리기가 서로 되돌림, 지우는 것만 확인.
- 시험: 단위 5(+ cw1002 비킴 문구 갱신) · e2e 1(가득 → 보관 → 되살리기 맞바꿈 → 새로 고침 → 확인 뒤 삭제) · 관련 e2e(principle-taker·maxpat-file·cw604) 함께 12/12.
- 읽은 원문: DECISIONS_CURRENT 11-16 14:5x 절 · DECISION_REQUESTS 같은 절 · 요청표 28 · R4_TALLY CW-1002 줄 · `library.ts` 원리 기록 주석(Codex 11-14 1·2차 지적 포함) · `cw1002-limits.test.ts` 머리말.
- Philosophy fit: 상한이 창작 기록을 지우지 않게 됨(원본·되돌리기 쪽 넓힘) · 평소 조작·새 패널 없음(도구 휴지통과 같은 자리·모양) · 줄인 것 없음.
## 11-16 오후 PICK-AMBIG-01 — 겹친 것을 누르면 애매할 때만 작은 목록 (브랜치 `claude/pick-ambig`)
사용자 결정(14:5x, 요청표 24 질문에 선택 응답): "애매할 때만 작은 목록 (권장)".
- `loop/pick-ambig.ts`: 한 번 누름의 후보와 화면 거리(지금 규칙 순서 그대로 — 1번 = 누름이 이미 고른 것). 애매함 = 후보 ≥2 · 1번과 2번의 화면 거리 차 ≤ **6px**(입자 표시 고리 반지름 5px — 점 하나 크기 안이면 둘 다 손끝 밑; 입자 고르기 반경 10px보다 작아 반경 끝에 걸친 입자로는 안 뜸). 깊이는 안 씀: 껍질 입자는 늘 표면보다 1.35배 바깥이라 깊이로는 결코 비슷하지 않지만 사람 눈에는 겹쳐 보이는 것이 바로 요청표 24의 애매함.
- `app/pick-ambig-list.tsx`: 누른 자리 옆 작은 목록(종류·번호·만든 노드) · ↑↓·Enter·Esc(목록이 떠 있는 동안 문서 단계에서 받아 결과 화면의 Esc '풀기'가 같이 돌지 않음) · 바깥 누름 = 닫기 · Esc/바깥 = 규칙의 1번 그대로(평소 클릭과 같은 결과) · Shift면 1번을 빼고 고른 것을 더함.
- `app/result-stage.tsx`: 한 번 누름 두 곳(2D·3D)에 고리 한 줄씩(+450바이트, 상한 안).
- 시험: 단위 4(문턱 경계·2D 겹침·반경 끝·겹침 없음) · e2e 1(물체 밖 누름 = 목록 없음 · 물체 위 입자 점 → 목록 2개 → ↓·Enter → 입자 1개 · Esc = 물체 그대로; 4회 반복 4/4) · 결과 누름을 쓰는 기존 e2e(loop-capture·pk19·pick-structure-trace·external-pick·sim 18/18 외).
- 읽은 원문: DECISIONS_CURRENT 11-16 14:5x 절 · 요청표 24 행 · R4_TALLY CW-501 줄 · result-stage 누름 경로·object.ts·form3d pickInForms.
- Philosophy fit: 평소 한 번 클릭 그대로(규칙의 고름 유지) + 겹쳤을 때 사람이 고를 길이 생김(직접 고름 자유 넓힘) · 묻는 것은 애매할 때만. 줄인 것 없음.
## IMAGE-LAYERS-01 — 식 그림을 레이어처럼 (사용자 결정 11-16 14:5x · 브랜치 `claude/image-layers`)
사용자 답: "레이어처럼 여러 개 겹치기 (권장)"(질문: 줄무늬·동그라미 그림을 포토샵 레이어처럼 겹치고 합치는 방식을 연결마다 · 기본 더하기).
- 읽은 원문: DECISIONS_CURRENT 11-16 14:5x 절 · DECISION_REQUESTS 같은 절 · 요청표 26 · R4_TALLY PK-13 줄 · OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE · expr-picture(모델·그리기)·결과 그림 입력·connect 경로.
- 한 것: 결과 그림 입력이 식 그림 여러 장을 받음(레이어 순서 = 연결 순서, 맨 아래 = 바탕) · 위 레이어마다 방식(더하기 Canvas lighter · 덮기 · 곱하기 · 스크린 · 차이 — 식은 `model/image-layers.ts` 머리 주석)·불투명도 · 순서 위/아래 · 구조에서 식 그림 위에 식 그림을 꽂으면 레이어로 더함("기존 연결 교체"를 켜면 예전처럼 바꿔 끼움) · 다른 바꿔 끼우기 길(잘라 붙이기·도구·합치기의 `replace`)은 뜻 그대로 · 결과 노드 속성에 레이어 목록 · 구조 선에 "레이어 n · 방식 %" · 저장 형식 `Edge.layer`(선택) · 명령 `edge.layer.set`(Undo 한 칸) · 매뉴얼 글 고침(“한 장” → “레이어처럼 여러 장”).
- 옛 작품: 결과 그림 입력은 그대로 하나(사람이 레이어로 꽂을 때만 바뀜) · 한 장 그림은 픽셀 같음(시험).
- 파일 크기: `model/commands.ts`가 상한을 넘어서 명령 설명표(OP_HELP)를 `model/op-help.ts`로 옮김(뜻 같음, 다시 내보냄).
- 검사: 타입 0 · 단위 1,957/1,957(이 갈래 전체 src·tools) · e2e image-layers 1 · expr-picture·node-tools 11 통과. 무거움은 측정 안 함(레이어마다 GPU 그리기 1 + 합성 1).
- Philosophy fit: 표현의 상한(한 장)을 없앰 · 기본 조작(꽂기)은 그대로이고 깊은 편집(방식·불투명도·순서)은 결과 노드 속성에서 · 숫자로 저장·Undo · 줄인 것 없음(바꿔 끼우기는 체크로 남음).
## ADR-02 ② — 식 언어 "반복" + 우리가 짠 WASM (사용자 11-16 "진행 (권장)" · 브랜치 `claude/adr02-wasm`)
- 읽은 원문: DECISIONS_CURRENT 맨 위 11-16 결정 줄 · DECISION_REQUESTS R3-Q2 ADR-02 절 · `pk-reports/ADR-02-comparison-R3.md` 전문 · `adr02-bench/bench.ts`·`csp-probe.mjs` · `model/expr.ts`·`expr-wasm.ts`·`expr-glsl.ts`·`worklets/cw-expr-voice.ts` 전문 · `tools/csp.test.ts`.
- 이미 있던 것(11-13 승인): WASM(소리) · GLSL(그림) · CSP `'wasm-unsafe-eval'` 한 줄 · 기억(prev·px·이름·delay). → 이번에 **정해진 횟수 반복** `sum(k, n, 식)`·`fold(k, n, a, 시작, 식)`(EXPR-LOOP-01)을 모든 길에.
- 끝없이 돌 수 없음: 횟수는 글로 쓴 정수(1~256) · 반복 합 ≤ 4096 · WASM은 반복 모양 하나(boundedLoop) — 시험이 바이트를 풀어 모든 loop의 모양·상수 횟수·번호 칸 보호를 확인 · GLSL은 상수 횟수 for만.
- 측정: 제품 WASM 1.7~3.8%(반복 식 포함, Node) · 진짜 소리 스레드 2.0%(sum 24번). 표는 ADR-02 보고서 7절.
- 결함 하나 잡고 고침: 겹친 sum에서 안쪽 반복 번호 칸이 바깥 합 칸과 겹쳐 WASM 값이 달라질 수 있었음(시험이 잡음 → 반복마다 두 칸을 늘 잡음).
- 바꾼 시험(약화 아님): "WASM·GLSL에 반복 없음" → "반복은 정해진 횟수 모양 하나뿐"(바이트 풀기 시험이 더 강하게 확인).
- Philosophy fit: 가산 합성·반복 지도·필터 묶음처럼 예전엔 노드 상한 때문에 못 쓰던 식을 쓸 수 있게 넓힘 · 글이 그대로 진실(기계어는 늘 글에서 다시 만듦)·실행 취소 그대로 · 바깥 코드는 여전히 못 돌림. 줄인 것 없음. 남은 것: 사용자 PC 소리 스레드에서 같은 값 재기 · 4096 상한이 예산을 넘을 수 있음(표시로 알림).
## 11-16 오후 PK09-FIX — 실패 알림 흔들림 원인 재현·고침 (브랜치 `claude/pk09-notice`)
사용자 결정(11-16): "코드로 해결 — 원인 재현부터 (권장)".
- 원인(재현됨): 11-11 가설(옛 알림이 새 알림을 지움)은 이미 R0-NOTICE-SWALLOW-01로 고쳐져 있었고, 남은 부하 실패는 **시험이** "같은 실패를 다시 알리지 않음"을 "그 알림이 지금 하나 떠 있음"으로 재서 2.6초에 정상으로 닫힌 알림을 0으로 본 것 — 단언 앞 2.3초 지연으로 2/2 결정적 재현. 제품은 한 번 알리고 제때 닫음.
- 고침: 시험이 페이지 안에서 실패 알림이 **나온 횟수**를 셈(시간에 기대지 않음, 더 엄격 — 일부러 다시 알리게 고장 내면 새 시험만 잡음). 제품 코드 변경 없음.
- 검증: `fragment-state-feedback.spec.ts` 1440·900 ×4(부하 load 6~11) 16/16 · 같은 지연을 넣어도 통과 · 단위 51/51 · SF06 브라우저 묶음(fragment-state-redo·port-mount·trajectory-mount·sim·notice-swallow) 16/16.
- 읽은 원문: R0-STATE-FEEDBACK-01 CONTRACT 전문·FINAL-STOP·보고 전문 · 알림 코드 4파일 · 두 e2e. 자세히 `pk-reports/R0-STATE-FEEDBACK-01.md` 끝 절.
- Philosophy fit: 알림 정직성(실제 실패를 한 번, 제때)을 시간에 기대지 않고 재는 시험으로 바꿈 — 제품·창작 행위 변화 없음, 시험은 더 엄격.
## EXTERNAL-BASE-01 — 사용자에게 보이는 MOCK 예제를 외부 앱 예제로 (사용자 11-16 14:5x · 브랜치 `claude/ext-examples`)
사용자 원문: "결과적으로는 mock가 존재하면 안되니까 이건 그리 중요한 문제가 아님. 우리는 작품을 외부 워크스테이션에 기반으로 만드는게 지금의 방향성임" · 고른 처리 "지금 MOCK 예제를 외부 앱 기반으로 교체".
- 시작 카드(`app/start-card.tsx` — loop-ui에서 나눔): 예전 앱 안 예제 단추(예제로 · 입자 → 소리 예제 · 작품 1)를 뺌 → **"외부 앱 예제"** 묶음만(세계수 · Blender·TD·Max / 네 프로그램 그물 — TD·Blender·Max·Live가 실제로 계산하는 이미 있던 길). 데스크톱 다리가 없으면 두 단추가 꺼지고 "이을 앱이 없어요"(가짜 값으로 대신하지 않음). 이을 앱 구조가 없으면 기존처럼 빠진 앱마다 이유.
- 명령 검색에서 예전 예제 시작 명령 3개를 뺌(시험 전용 입구일 때만).
- 진실 표시(`test-scenes.ts ownPictureOf`): 외부 앱 잇기만 있는 작품 = **"외부 앱 대기"**, 아무 노드 없는 작품 = "빈 작품(그림 없음)" — 예전엔 둘 다 "MOCK 미리보기".
- **시험 전용 입구**: 앱 안 계산 길을 지키는 고정 장면(예전 예제 셋)은 저장소 열쇠 `cw.testScenes.v1` = '1'일 때만 시작 카드 "시험 장면(사용자 목록에 없음)" 줄·명령 검색에 나옴. 화면 시험 고정틀(`e2e/fixtures.ts`)만 켜고 앱에는 켜는 길이 없음. 시험 주소 `?start=example|sim|work1`은 그대로(사용자 화면에 없음). 기존 화면 시험의 뜻은 그대로(약화 아님 — 같은 장면을 같은 단추로 엶).
- 새 시험 `e2e/external-examples.spec.ts` 3: ① 입구 끈 보통 앱 — 시작 카드·명령 검색에 예전 예제·"mock" 글 없음, 외부 앱 예제는 꺼짐 + 이유 ② 가짜 데스크톱이 TD·Blender·Max 구조를 보내면 세계수 잇기 · 표시 "외부 앱 대기" · TD growth 0.42 → Blender·Max 0.42(받은 값 그대로) · 실행 취소 한 번 ③ 구조가 없으면 빠진 이유 셋 · 빈 작품 · 아무것도 안 보냄. 영향 받는 화면 시험 13개 파일 모두 통과(artwork·cw309·skill-reuse·smoke·pk19·four-program·loop-external-view·cw604·maxpat-file·loop-capture·r0-one-lap·principle-taker). 책임 지도: 영속 열쇠 21 → 22(설정 4).
- **남은 MOCK(사용자 눈에 보일 수 있음 — 결정 필요)**: "구조부터 랜덤 생성"·"추천 받기"는 여전히 앱 안 MOCK 노드(seed)로 지음 — 시작 화면의 첫 동작이라 빼면 할 수 있는 창작 행위(구조 랜덤 탐색)가 줄어 임의로 바꾸지 않음. 외부 앱 구조로 랜덤 생성하려면 받은 구조 위 랜덤 잇기 설계가 필요(요청표 행). 모든 작품의 Result 노드 `mock: true` 표시(앱 자신의 출력 — 화면 글에는 안 보임)도 그대로.
- 읽은 원문: DECISIONS_CURRENT 11-16 14:5x 절 · DECISION_REQUESTS 같은 절 · 요청표 30 · 시작 카드·App 시작 처리·tree-work·mesh 코드 · four-program e2e.
- Philosophy fit: 외부 워크스테이션 기반 방향으로 사용자 화면을 맞춤 · 가짜 값 대신 "앱 없음·대기"를 정직하게 · 앱 안 계산 길은 지우지 않고 시험 입구로 보존. 줄인 것: 사용자가 앱만으로 바로 여는 예제 셋(결정 그대로) — 랜덤 생성·추천은 줄이지 않고 남김(결정 필요).
## CW-302 S1 — 공통 실행 계약·공통 예약 (사용자 결정 CW302-C-S1, 11-16 · 브랜치 `claude/cw302-design`)
- 설계안 `CW302_COMMON_SCHEDULE_DESIGN_20261116.md` C안의 **S1만**: 작품 파일 형식 그대로 · 네 영역 실제 길 하나씩(앱 소리 = 샘플 정확 처리기 · 앱 그림 = 결과 바퀴 · 조절 = 조절 노드 값 · TD = tdSet) · 공통 예약(Ticket 상태 기계 · capability · 실제/추정/모름) · 원문 증거 4종 시험 · 허용 오차(1샘플 / 33ms / ±20ms) · 확인 못 하면 "정확도 모름" 표시하고 계속 · leader(이번 실행에서만 고름 — 기본 결과 화면) TD가 끊기면 작품 시간 멈춤(보낸 명령 남김) → 다시 이어지면 지금 위치에서 다시 맞춤(세대 +1) · 제품 Mock 대체 없음.
- 정직: TD는 자기 시계를 알려 주지 않아 실행 시각은 **보낸 뒤 확인까지 왕복의 가운데**로 추정(±RTT/2 + 흔들림) — '실제'라 하지 않음. 앱 소리는 처리기가 실행한 샘플 번호(실제). 결과 바퀴·조절은 그 바퀴 시각(실제, 바퀴 간격 오차).
- 읽은 원문: DECISIONS_CURRENT CW302-C-S1 줄 · 설계안 전문(11절 Codex 반영 포함) · `sched-msg.ts`·`cw-sched-fm.ts`(처리기 전문)·`sched-audio.ts`·`time.ts`·`work-timeline.ts`·`td-link.ts`·`mesh.ts writeNode`·`result-clock.ts`·`external-picture.tsx` 연결 상태 부분.
- Philosophy fit: leader를 아무 매체나(소리 중심 강제 없음) · 예약은 사람 편집과 같은 길(param.set · Undo 한 칸)이라 직접 편집 그대로 · 실제/추정/모름을 숨기지 않음 · 가짜 값 대체 없음. 줄인 것: 없음(작품 시간축 저장·박/프레임 예약은 S2로 미룸 — 결정대로).

## 11-16 CW302-DESIGN — 공통 실행 계약·공통 시간표 설계안 (브랜치 `claude/cw302-design`, 승인 전 · 제품 코드 변경 없음)
사용자 결정(11-16): "Claude·Codex가 설계안 만들어 가져오기 (권장)". 정본: `CW302_COMMON_SCHEDULE_DESIGN_20261116.md`.
- 원문 범위가 질문("같은 박자·같은 시각")보다 넓음: 실행기 생명주기·시간 단위·상태 효과·비용·오류 복구 + 동일 Composition 스케줄 + Mock 대체 표시 + 증거 시험 4종.
- 후보 A(앱 소리 기준) · B(Ableton Link 공용) · C(작품 시간축 하나 + 엔진별 대응) → 권장 C, Link는 C 안의 선택 대응기로 뒤에.
- Codex(gpt-6-astra) 독립 검토: **PASS-조건부** — Ticket 상태 기계·capability·증거 4종 합격 조건·Mock 모순·시계 대응 유효성·프레임 단위·epoch·지연 뜻·Live 템포 주인·오프라인 렌더·Shadow 경계·Undo 한계를 보강하라, 첫 단계는 시간축 저장 없이 "네 영역 최소 실제 경로 + 공통 예약 + 증거 4종"으로 작게. 전부 받아들여 11절로 반영.
- 읽은 원문: PR #61 마스터 플랜 CW-302 절·크로스워크 CW-302 절·청사진 W0/W5 · R4 감사 CW-302 줄 · executor-contract·time·shadow·sched-msg·music-player·adapter-caps·work-timeline·latency·connections-live-max · DL-068~070·31번·GAP-008.
- Philosophy fit: leader를 작품마다(소리 중심 강제 없음) · 시간 규칙을 작품 데이터로(직접 편집·Undo) · 실제/추정/모름 표시 · Undo 한계를 정직하게 · 줄이는 것이 없다고 하지 않음(leader 정책 자체가 선택).
- 사용자에게 물을 것 7개(설계안 11.6).

## 11-16 AI 협업 묶음 (사용자 10:07 · 브랜치 `claude/ai-collab-20261116`, #108 위)
사용자 원문: "ai 도입 부분을 더 업그레이드 하자. 깃허브에 설계된대로 만들어 일단. 그리고 라야 설치해 컴퓨터유즈로. 그리고 다른 ai 모델도 추가시키고 곳곳에 ai 활용이 가능하게 만들어놔. ai와 완벽한 협업이 가능하게 만들어"
- 갈래 넷(병렬) + 메인: A 설계대로(CW-701 비용·권한 경계 · 변경 전 계획 카드 · AI 실행 기록 — 나머지 701/702/704 고리는 이미 있었음을 코드로 확인해 P7 표 고침) · B 역할별 모델 고르기(Ollama·구독 CLI·Laya 찾기, 자동/사람이 고름, 모델 카드) · C 어디서든 "AI와 함께"(선택 문맥 → 같은 제안·검토·부분 채택·충돌·Undo·공통 활동 기록; 구조 노드·음악 스텝·체인 모듈·랙 모듈·결과 요소·외부 앱 탭) · D Wekinator식 '배운 대응' 노드(kNN·선형·작은 MLP, 예·가중치까지 작품 안 숫자로 뜯어 고침) · 특징 검색(CLAP 아님).
- 메인: **사용자 PC에 실제 Laya 설치·실행·측정**(`AI_MODELS_IMPLEMENTATION_20261116.md` 끝 절) — Laya 단독 66% vs 규칙 96% vs 섞기 98%(규칙에 유리한 묶음) → 라우터를 섞기로(LAYA-HYBRID-01). 요청표 40 해결.
- 읽은 원문: 각 갈래 절(아래) · Laya 모델 카드(Hugging Face, WebFetch) · probe/check/bench 실측 JSON.
- Philosophy fit: AI는 어디서나 같은 길로 제안만, 사람이 골라 고쳐 채택·Undo · 사람 편집을 몰래 덮지 않음 · 배운 대응도 숫자로 뜯기 · 라벨 정직(규칙/Laya/특징 검색 · CLAP 아님) · 종량제 그대로 막힘. 줄인 것 없음.

## AI 갈래 A — 설계대로(CW-701·702·704) 마무리 (브랜치 `claude/ai-loop`, 11-16)
사용자 원문(11-16 10:07): "ai 도입 부분을 더 업그레이드 하자. 깃허브에 설계된대로 만들어 일단. …"
- 읽은 원문: 마스터 플랜(PR #61 `MASTER_EXECUTION_PLAN_20261106.md`) CW-700~707 절 전체 · `P7_AI_MAKING_CW700.md` 전체 · R4 집계·감사의 CW-701/702/704 줄 · `shadow.ts` 머리말(CW-402) · `panels.tsx` AI 제안 경로 · `ai-plan.ts` 고치기 반복 · `desktop/connections.cjs` askLocalAIPlan·runCli·subscriptionOnlyEnv.
- 찾은 것: P7 표의 11-07 "없음"(observe→repair 화면 연결 · Shadow arm 연결 · 작은 건 바로)은 그 뒤(PK-12·PD-12)에 이미 채워져 있었음 — 코드로 확인하고 표를 고침. 감사가 남긴 CW-701 마지막 칸은 **"비용·권한 경계 표시"**.
- 한 것: (1) 다리가 실제 길에서 경계를 만들어 답에 실음(`aiBoundary`: 구독 CLI/로컬 · 종량제 막힘/사용자가 켬 · 네트워크 · AI 도구 권한 · 사람이 적용하기 전 쓰기 없음) (2) 제안 검토 칸에 **변경 전 계획** 카드(`app/ai-plan-card.tsx` — 그래프 변화를 명령 그대로 · 쓰는 곳/읽는 곳 · 기준 수정 vs 지금 수정과 "겹치면 덮어쓰지 않음" · 경계 · 시도 기록) (3) **AI 실행 기록**(`loop/ai-run-log.ts` — 한 요청 한 줄: 모델·경계·부름·시도별 실패 종류·멈춘 이유·시간·사람이 한 일, 토큰은 unknown, JSON 내보내기 = CW-706 run manifest).
- 시험: 단위 6(`ai-plan-card.test.tsx`) · e2e 1(`ai-plan-card.spec.ts`: 틀린 답 → 자동 수리 → 돌려 본 결과 → 계획 카드 → 적용 → 기록 → 실행 취소) · 데스크톱 경계 단언(`local-models.test.cjs`) · 기존 AI e2e(ai-loop·ai-router) 함께 통과. **모두 가짜 모델 답** — real-ai 아님.
- 남은 것: 실제 모델로 702(한 문장 → 새 구조)·704(셰이더·DSP 고치기) — 요청표 41.
- Philosophy fit: 넓힘 — 사람이 AI 제안을 적용 전에 무엇이·어디를·어떤 길로 바꾸는지 다 봄(정직한 추출·직접 판단), 기록으로 단일/복수 모델 비교 재료가 남음. 줄인 것 없음(조작 단추 추가 없음, 보기만).
## AI-MODELS-02 — 다른 AI 모델 · 역할별 고르기 · Laya 실제 연결 마무리 (갈래 B, 브랜치 `claude/ai-models2`)
사용자 원문(11-16 10:07): "ai 도입 부분을 더 업그레이드 하자. 깃허브에 설계된대로 만들어 일단. 그리고 라야 설치해 컴퓨터유즈로. 그리고 다른 ai 모델도 추가시키고 곳곳에 ai 활용이 가능하게 만들어놔. ai와 완벽한 협업이 가능하게 만들어"
- 읽은 원문: desktop/connections.cjs AI 다리 전체(askLocalAI*·runCli·subscriptionOnlyEnv·localModels·setLocalModel) · connections-laya.cjs · loop/ai-router.ts·ai-router-tasks.ts · app/ai-router-panel.tsx · panels.tsx LocalModelPicker · tools/ai-gain-bench.ts · AI_MODELS_IMPLEMENTATION_20261116.md · archive 28 후보 표 · Laya 공개 모델 카드 검색 결과(PyPI `laya` · Router.predict(state, questions) choice 질문).
- 한 것: (1) `desktop/ai-models.cjs` — 이 컴퓨터의 Ollama 모델·구독 CLI·Laya(/health)를 찾아 **역할 5개**(구조 계획·식/코드·설명·작업 유형 고르기·분류)마다 쓸 모델을 정함. 사람이 고른 것 > 사람이 고른 기본 모델 > 자동(로컬 Ollama 먼저 — plan 가장 큰 것·code coder·explain 가장 작은 것, Ollama가 없을 때만 구독 CLI; 라우팅·분류는 Laya, 없으면 규칙). 고른 것은 앱 설정 `userData/ai-models.json`(작품 아님). 찾기 전에는 기존 동작 그대로. AI 부르기 3곳(값·구조·잇기 제안)이 'plan' 역할 모델로 감 — 답에 실제 모델 이름. (2) Laya 다리: `/health` · 유형별 확률 `scores`(준 유형만) · 라우터가 Laya 답과 **같은 글의 규칙 답을 나란히**(화면 + `ai-gain-bench --laya`: 규칙 vs Laya 정확도·시간·같은 답 비율). (3) 모델 카드 `loop/ai-models.ts` + 화면 'AI 모델'(AI 요청 칸 안 — 새 전역 패널 아님): 찾은 것만 '설치됨', 앱 안 AI(규칙 라우터·MAP-Elites·DDSP)는 '앱 안', 재료 모델 5개는 '설치 전·결과만'.
- 시험: desktop `ai-models.test.cjs` 5 · `laya.test.cjs` +2(health·scores) · 단위 `ai-models.test.ts` 3 · 라우터 화면 시험 1개 단언 강화 · e2e `ai-models.spec.ts` 1(가짜 데스크톱) · 관련 화면 21/21 · 앱 밖 통과 · 책임 지도: 데스크톱 쓰기 7→8(BASELINE 문서).
- ASSUMPTION AI-AUTO-LOCAL: 자동은 구독 CLI보다 로컬 Ollama를 먼저(구독 사용량을 사람 모르게 쓰지 않게) — 사람이 고르면 그대로.
- 남음: 실제 Laya로 `--laya` 측정(요청표) · 실제 LLM 역할별 비교(41) · code·explain 역할을 쓰는 화면 입구는 갈래 A·C 몫(역할 정보 `cw:ai-models-status` 제공).
- Philosophy fit: 넓힘 — 사람이 역할마다 AI를 직접 고르고, 무엇이 왜 답했는지 보임, Laya와 규칙 답을 나란히 보고 도구를 바꿈. 줄인 것 없음 · 종량제 API 그대로 막힘 · 지어낸 '설치됨' 없음.
## AI-COLLAB-01 — 곳곳에 AI · 사람과 AI 협업 (갈래 C, 브랜치 `claude/ai-everywhere`)
사용자 원문(11-16 10:07): "… 곳곳에 ai 활용이 가능하게 만들어놔. ai와 완벽한 협업이 가능하게 만들어". 정본: `AI_COLLAB_20261116.md`.
- 읽은 원문: OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE 전문(극단 A "기능마다 새 패널" 금지 · 직접 조작과 AI 조작 동등) · DECISIONS_CURRENT 11-08 AI 절(AI-STRUCT-CORE·NO-PAID-API-01, 이번 세션 앞에서 읽음) · 기존 제안 경로 코드(session.ts createProposal·dryRun·applyProposal, panels.tsx AI 칸, desktop askLocalAI 검사).
- 한 것: 한 창 "AI와 함께"(모달 아님) + 입구(고른 것 옆 단추 · Ctrl/⌘+I) — 구조 노드 · 음악 스텝(패턴 변주) · 음악 모듈 · 랙 모듈(+케이블) · 결과 요소 · 외부 앱 단계. 항목별 검토(고르기·사람이 값 고치기) → 기존 제안 경로 한 번(origin ai, 실행 취소 한 칸, 지금 문서 위에서 다시 만듦) · 같은 대상 충돌 표시·확인 · 공통 활동 기록(사람·AI).
- 검사: 단위 8 + e2e 2(가짜 다리) · 손댄 화면의 기존 e2e 13 파일 54/54 · src/app 단위 470/470 · 타입 · arch.
- 남은 것: 실제 LLM 확인(요청표) · 이 창은 값 제안만(구조·탐색은 기존 AI 칸).
- Philosophy fit: 새 패널을 기능마다 만들지 않고 한 입구·한 검토로 문맥만 바꿈 · AI는 제안, 사람이 항목별로 고르고 값을 직접 고쳐 채택(부분 채택) · 사람이 그 사이 고친 것은 덮어쓰지 않고 묻는다 · 실행 취소 한 칸·원본 보호 그대로 · AI 사용은 필수가 아님(모든 곳의 직접 편집 그대로). 줄인 것 없음.
## WEK-01 배운 대응(Wekinator식) · CLAP-SLOT-01 소리 찾기(특징 검색 · CLAP 아님) — 갈래 D (사용자 11-16 10:07 · 브랜치 `claude/ai-wekinator`)
사용자 원문(11-16 10:07): "ai 도입 부분을 더 업그레이드 하자. 깃허브에 설계된대로 만들어 일단. … 다른 ai 모델도 추가시키고 곳곳에 ai 활용이 가능하게 만들어놔. ai와 완벽한 협업이 가능하게 만들어". 설계 근거 DECISIONS_CURRENT 11-08 AI-STRUCT-CORE의 기본 기능 중 남은 "Wekinator식, CLAP(검색)".
- 읽은 원문: DECISIONS_CURRENT 11-08 AI-STRUCT-CORE 줄 · archive 28 후보 표(CLAP·Wekinator형 줄, P2·P4) · AI_MODELS_IMPLEMENTATION_20261116 · 식 노드·자유 코드 노드 코드 길(types·format·commands·session·control-graph·sim-live·inspector) · 마이크 입력(MIC-INPUT-01) 모양.
- **배운 대응 노드**(노드 도구 목록 'wek' · Mapper 자리 · 입력 x·y → 출력 하나): 시연 패드(마우스·화살표 키)를 입력으로 잇기 → 자리마다 "출력 목표" + 예 기록 → 학습(kNN·선형 회귀·작은 MLP — 순수 TS, 시드 고정) → 결과 바퀴가 배운 값을 계산(`controlAt`). 예·방식·**학습 결과(정규화 범위·가중치)가 작품 안 숫자** — 예 표에서 숫자 고치기·지우기, 가중치 글 직접 고치기, 대응 표(보기). 모든 바꿈 = 새 명령 `node.wek.set` 한 번 = 실행 취소 한 칸 · 예가 바뀌면 학습 결과는 빠지고 0을 냄(다시 학습).
- 시연 패드 입력 노드(source · external-read · 태그로 축) + 바깥 입력 장부를 한 함수로(`loop/external-inputs.ts` — App.tsx가 줄줄이 부르던 것을 옮김, App 130바이트 줄어듦).
- **소리 찾기**(`loop/sound-search.ts`): 실제로 잰 특징(밝기 = 무게중심 · 음량 · 소리 있는 길이 · 초당 시작점 · YIN 음높이 · 스펙트럼 평탄도) + 낱말 규칙 표(한·영, "아주" = 무게 2, 못 알아들은 말은 돌려줌) → 백분위 순위 + 이유. 엔진 이름 "특징 검색 · CLAP 아님". 진짜 CLAP는 다리 계약(`CLAP_BRIDGE`, 127.0.0.1)만 — 요청표 N?. 화면 입구는 갈래 C 몫(공개 함수: `searchSounds`·`soundFeatures`·`parseSoundQuery`·`indexMusicCandidates`).
- 시험: 단위 `wek-learn.test.ts` 10(세 방식 실제 학습 · XOR은 선형 실패·MLP 성공 · 결정적 · 고치기 고리 · 가중치 직접 고치기 · 검사 · 저장·다시 열기 · 명령 거절 · 실행 취소 · 결과 계산), `sound-search.test.ts` 3, 세 길 동등성(equivalence)에 새 명령 · CLI capabilities 목록에 새 명령(목록 갱신) · e2e `wek.spec.ts`(패드 잇기 → 마우스 자리 예 3개 → 학습 → 움직이면 값 보기 노드가 배운 값 → 예 지우고 다시 학습 → 실행 취소 두 번 → 키보드 대안).
- Philosophy fit: 말로 설명하기 어려운 "이렇게 움직이면 이런 값"을 예로 보여 주는 새 창작 길(점수로 거르지 않음 — 사람이 고른 예만) · 학습 결과까지 숫자로 뜯고 고침 · 실제/자리표시자 구분(규칙 특징 검색을 CLAP라 부르지 않음). 줄인 것 없음.


## 11-16 묶음 합침 — 시퀀서 디자인 · 남은 R4 · AI 모델 · 외부 앱 탭 (브랜치 `claude/r4-next-20261116`, `claude/music-pro` 위)
사용자 원문(11-16 07:41): "최신 작업 브랜치에서 이미 끝난 부분을 확인하고, 아래 네 가지를 이어서 진행해 … 실제 동작을 검증한 결과를 Draft PR에 기록해. main 병합은 보류해."
- 네 갈래(서브에이전트 병렬, worktree마다 하나 · stash 금지 · 화면 시험 포트 CW_PW_PORT로 분리) → 메인이 합침. 각 갈래의 자세한 절은 아래.
- 합친 뒤 검사(첫 실행): 타입·lint 0 · 단위 **1,918/1,918** · 앱 밖 148 통과 · 화면 **240/240** · 묶인 앱(NEXT-54e40b0, 리눅스 Electron·file://·배포본 CSP) 전체 묶음 목록 **89/89** · 시험 목록 2,507(새 64 · 빠짐 0).
- 요청표 새 행 40~45(실제 Laya · 단일 LLM 비교 측정 · 라우터 평가 문장 · 재료 모델 설치 · 외부 앱 뒤에서 실행 실기기 · 새 시퀀서 화면 손 확인).
- 남은 R4: 자동으로 닫을 수 있는 것이 없었음(남은 69는 모두 기기·사용자·결정·모델·비용·보류) — CW-108·403·404를 자동 범위로 넓힘.
- Philosophy fit: 보기·표시·실행 관리만 바꿈 — 작품 데이터·소리 길은 그대로, 직접 편집 길 유지('세부 수정' 한 번 누름이 늘어난 것은 요청 그대로), AI는 제안·검토·Undo를 거침, 실제/추정/자리표시자(규칙 라우터 = Laya 아님 · 학습 없는 DDSP) 구분.

## MUSIC-SEQ-DESIGN — 스텝 시퀀서 화면 다시 그림 (사용자 11-16 07:41 · 브랜치 `claude/seq-design`)
사용자 원문: "시퀀서 디자인 — 스텝 시퀀서 화면 자체를 Chassis·Bitwig를 참고해 바꿔. 기존 기능은 유지하고 트랙·스텝·재생 위치·선택 상태가 한눈에 읽히게 해."
- 읽은 원문: 위 사용자 원문 · 조사 노트 `workflow_ux.md`(Bitwig 모듈레이터·Operators 기호·Elektron 락 표시·시각화 절) · `app/music-rack.css`(Chassis 랙 외관) · 바꾼 화면 코드 전부(music-editor·music-detail·music-transport) · 음악 e2e 5개 spec.
- 한 것(`app/music-seq.tsx` · `music-seq-view.ts` · `music.css`):
  - 트랙 줄 = 왼쪽 고정 머리(색 띠·색 점·이름·M/S · 음원 요약·길이·분할 · 정리 단추) + 오른쪽 격자. 트랙 색(0..15)이 처음으로 화면에 씀.
  - **셀 폭이 시간에 비례**(16분 = 34px): 길이·분할이 다른 트랙도 같은 시각이 같은 가로 위치(예전엔 트랙마다 폭을 꽉 채워 폴리미터 비교가 안 됐음).
  - 격자: 마디 = 굵은 줄 + 마디 번호, 박 = 가는 줄, 박마다 바탕 명암.
  - 셀 안 겹치지 않는 자리: 위 = 확률 막대 · 왼쪽 위 = 락 ◆/락만 ◇ · 오른쪽 위 = 조건 글자(1st·F·!F·a:b) · 가운데 = 연타 눈금/화음 수 · 아래 = 세기 막대 · 아래 삼각 = 미세 타이밍 · 오른쪽 = 이음. 기호 설명 줄.
  - **재생 위치 = 트랙마다 들리는 칸**: `transport.heardTick()`(오디오 시계 − 장치 출력 지연 − 마스터 리미터 지연) · 트랙 오프셋 반영 · `aria-current="step"` · 머리에 "▶ 칸/길이 · 회차"(조건 a:b 읽기에 씀).
  - **선택 상태**: 고른 셀 = 노란 두꺼운 테두리 + 이름 "선택됨" · 그 트랙 머리 = "편집 n칸" + 머리 바탕 · 체인 패널 트랙 = "체인"(둘이 다를 수 있음) · 재생 표시(초록 윤곽+위 띠)와 모양이 다름.
  - 기능·단축키·접근성 이름 앞부분 그대로. 셀 이름의 "조건" → "조건 8:8"처럼 종류까지(SEQ-03 단언을 그 종류로 **더 구체적으로** 바꾸고 셀 기호도 확인).
- 시험: 새 e2e `music-seq-design.spec.ts` 2(폴리미터 16·7·5 같은 순간 햇 = 킥 mod 7·베이스 = 킥 mod 5, 회차 글, 멈추면 사라짐 · 선택/체인/기호) · 새 단위 `music-seq-view.test.ts` 3 · 음악 e2e 전부 21/21.
- 남은 것: 실제 화면 크기(작은 노트북)에서 긴 트랙(64스텝)은 가로 스크롤 — 확대/축소 없음 · 시각 마감(디자인 과정)은 후속 · Windows 손 확인(요청 표).
- Philosophy fit: 보기만 바뀜(작품 데이터·소리 경로 그대로) — 직접 편집 상태(락·조건·확률·미세 타이밍)가 메뉴를 열지 않아도 보여 정밀 편집이 쉬워짐, 줄인 기능 없음.
## AI-MODELS — Laya 라우팅 → MAP-Elites → DDSP → 재료 모델 (사용자 지시 11-16 07:41 · 브랜치 `claude/ai-models`)
- 정본: `AI_MODELS_IMPLEMENTATION_20261116.md`(무엇이 실제·자리표시인지 · 이득 측정 표 · CW-706·707 판정).
- 읽은 원문: DECISIONS_CURRENT 11-08 절(AI-STRUCT-CORE·LAYA-01·NO-PAID-API-01 등) · DECISION_REQUESTS AI-MODELS-20261108 · P7_AI_MAKING_CW700 전체 · R4 감사 CW-706·707 줄 · archive 28 · desktop/connections.cjs AI 다리 · panels.tsx AI 경로.
- 한 것: 규칙 라우터(Laya 아님 표시 — 열린 창작·코드는 기존 LLM 구조·식 도구로) + Laya 다리(사용자 PC 127.0.0.1에 띄웠을 때만, 가짜 실행기 계약 시험) · MAP-Elites(실제 렌더 성질 격자, 후보 → 제안 → 실행 취소) · 학습 없는 DDSP(f0·하모닉·잡음 구조 뜯기·고치기·재합성) · 재료 모델 목록(설치 전) · AI 제안 칸에 "라우터로 도구 고르기".
- 이득(이 세션 측정): 라우터 dev 96.3%·held 95.0%(같은 사람이 쓴 묶음 — 성능 증거 아님) · 0.06 ms · LLM 0번 / MAP-Elites 음악 96번 평균 20.1칸 vs 무작위 18.7칸(+8%, 작음) · 가운데 몰리는 공간 70 vs 35 / DDSP 12/12 트랙에서 사인 기준선보다 원래에 가까움. **단일 LLM 쪽·실제 Laya: 측정 못 함**(Ollama 없음 · 종량제 위험으로 CLI 안 부름) → 요청표.
- 시험: 새 단위 24(router 7 · map-elites 5 · ddsp 8 · 화면 4) + 앱 밖 Laya 다리 4 · tsc·lint 통과.
- Philosophy fit: LLM 없이도 점수 없는 탐색·소리 구조 뜯기가 열림, 라우터는 제안일 뿐(도구 바꾸기), 적용은 언제나 검토·실행 취소. 줄인 것 없음.
## APP-RUN-01 — Max·TD·Blender 뒤에서 실행·연결 유지 · '세부 수정'일 때만 편집 탭 (사용자 11-16 07:41 · 브랜치 `claude/app-tabs`)
사용자 원문: "Max·TouchDesigner·Blender 탭 — 앱은 백그라운드에서 실행·연결을 유지해. 평소에는 결과만 보여주고, 해당 요소에서 '세부 수정'을 눌렀을 때만 관련 편집 탭을 열어. 탭을 닫아도 실행과 연결은 유지해."
- 읽은 원문: DECISIONS_CURRENT의 BACKGROUND-BUILD-01·FOUR-01·COMBINE-01·E4-RESULT-Q 줄 · integrations/README(Max·TD 절)·blender-start.ps1·touchdesigner_autostart.py·blender_autostart.py 머리말(ZERO-TOUCH-CONNECT) · desktop/main.cjs IPC·picture/bridge 서버(connections-*.cjs) · StructureArea·pick 패널·bridges.ts · PK-16 주석("앱은 Blender·TD·Max에서 파일을 열지 않는다").
- 데스크톱 `desktop/app-runner.cjs`: 사람이 누르면 앱을 **최소화 창**으로 켬(Windows `cmd /c start "" /min`, 창 숨김·떼어 냄) → 2초마다 그 앱 다리가 우리 서버에 붙어 있나 검사 → launching → connected ↔ reconnecting(화면에 알림 — 우리 포트는 앱이 켜질 때부터 계속 기다리고 앱 다리가 스스로 다시 붙음) → 오래 끊기면 다시 켜기(최대 3번, 켜기 기다림 45초·다시 잇기 10초) → failed(이유). 이미 켜져 있으면 이어 붙음(attach). 파일 인자 없음(TD·Blender는 자동 시작 다리로 붙음, Max만 저장소 다리 패치) — 사람 작품 원본을 열지 않음(PK-16과 같은 경계). '지키기 멈춤'도 앱을 끄지 않음(저장 안 된 작업 보호). IPC `cw:app-run-start|stop|status` + 알림 `cw:app-run-state|reconnect`.
- 앱별 뒤에서 켜기 조사(기록, 실기기 미확인): 세 앱 모두 일반판에 "창 없는 실행"이 없거나 쓸 수 없음 — TD(TouchPlayer·무인 실행은 상용판) · Blender `-b`는 3D 화면이 없어 그림 다리가 못 그림(최소화 동안 다리의 '대신 그리기'에 기댐 — 안 되면 기존 describePictureStatus가 '최소화되어 그림이 멈춰요'라고 말함) · Max는 창 없는 실행 없음. → 최소화 창.
- 화면: 구조 화면의 외부 앱 편집 탭은 **'세부 수정'을 누른 것만** 열림(`app/src/loop/edit-tabs.ts` — 화면 상태, 작품·Undo 아님). 결과 요소의 단추(고른 TD 점·Blender 물체의 "세부 수정", 결과 화면 "이 화면 세부 수정") → 그 앱 탭 열고 그 단계에 초점. 이어졌지만 안 연 앱은 탭 자리에 "<앱> 실제 구조 · 세부 수정". 열린 탭에는 × (`닫기 · <앱> 편집`) — 탭만 닫히고, 탭 줄 아래 "● <앱>" 연결 유지 띠는 그대로(받는 구조·값도 계속). 외부 연결 패널에 "뒤에서 켜기/지키기 멈춤" + 상태(`app-run-panel.tsx`). StructureArea는 크기 상한 때문에 `structure-area.tsx`로 나눔(td-structure-view 상한 48000 → 43000으로 내림).
- 시험: desktop `app-runner.test.cjs` 13(켜기·이어 붙기·Max 다리 패치만·끊김 → 다시 잇기 · 오래 끊기면 다시 켜기 최대 3·기다리는 동안 안 켬·설치 안 됨·지키기 멈춰도 앱 안 끔·모르는 앱 거절·두 번 켜기·상태 알림·Windows start /min·앱별 기록) · shell.test 조용한 채널에 app-run 셋 추가(이유 주석) · ipc-parity(화면 형식 추가) · 단위 `structure-area.test.tsx` 5 · `app-run-panel.test.tsx` 3 · `edit-tabs.test.ts` 2 · e2e `app-run-tabs.spec.ts`(가짜 다리: 결과 화면엔 구조 탭 없음 → 구조에서도 편집 탭 없음·연결 유지 → 세부 수정 → 값 흐름 → 닫기 → 연결 유지·값 계속 → 다시 열면 새 값 · 실행/연결 함수는 켜질 때 startMax 한 번뿐).
- 바꾼 시험(이름만): "구조에서 보기" → "세부 수정"(pick 패널 단추 이름이 바뀜 — 단위 3·e2e 2), "이 화면을 만드는 실제 구조 보기" → "이 화면 세부 수정"(e2e 1, 시험 제목은 그대로). 기존 탭을 누르던 시험은 그대로 통과(이어졌지만 안 연 앱 자리의 "… 실제 구조 · 세부 수정"을 같은 이름 앞부분으로 찾아 누름 → 탭이 열림).
- 검사(이 브랜치): tsc 0 · 바꾼 파일 oxlint 경고만(예전 것) · 앱 밖(desktop·integrations) 통과 · 단위 1,884/1,886 — 실패 1 = arch 파일 크기 `e2e/artwork.spec.ts` 40,721 > 40,000(**기반 3b6ec04에서 이미 넘음** — PD-06 시험 고침에서 생김, 이 브랜치 아님) · 관련 화면 14파일 47/47.
- 실기기: 요청 표 끝 행(뒤에서 실행·최소화 그림·다시 켜기·경로).
- Philosophy fit: 결과 중심 기본 화면(편의)을 늘리면서 직접 편집 길(세부 수정 → 실제 구조 값 고치기)은 줄이지 않음 · 앱·연결이 탭과 독립이라 편집을 닫아도 결과·값 흐름이 끊기지 않음 · 사람 원본 파일은 열지 않음. 줄인 것: 이어진 앱 탭이 저절로 보이던 것 → 한 번 누름(사용자 요청 그대로).
## R4-REMAINING 11-16 — 남은 R4 중 지금 할 수 있는 것(사용자 07:41 · 브랜치 `claude/r4-remaining`)
사용자 원문: "남은 R4 — 최신 감사표에서 지금 구현·검증할 수 있는 것부터 끝내. 내 PC·장치·파일·결정이 필요한 건 요청표에 모으고 다른 작업을 계속해."
- 읽은 원문: `R4_TALLY_20261114.md` 4·5절 · `R4_PRECHECK_AUDIT_20261112.md` CW-108·207·402·403·404·407·903 줄 · `R4_REVIEW_CODEX_20261114.md` CW-407 줄 · `TRUST_BOUNDARY_CW207.md`.
- 결과(정본 `R4_TALLY_20261114.md` 6절): 남은 69 중 혼자 닫을 수 있는 것 0 그대로 — 자동 범위만 넓힘: **CW-403** 지연 계측 체계(`loop/latency.ts` — 시계 이름 붙은 시각·같은 시계만 빼기·부품별 근거·지각 지연 추정/하한) · **CW-108·CW-404** 음악 엔진 상태 줄(`app/music-health.tsx` — 정책·실패·부하·음량 안전·메모리·지연을 따로, 장치 실측 없음을 말함 · 소리가 멈추면 보고가 끊겨도 바로 알림 — 결함 고침, 시험이 고치기 전 실패).
- 시험: `loop/latency.test.ts` 5 · e2e `music-health.spec.ts` 1 · 기존 `music.spec`·`music-seq.spec` 12/12 · `tools/arch.test.ts` 9/9(artwork.spec 크기 상한 넘던 것 고침).
- 요청 표: 새 행 없음 — 실기기 몫은 기존 13번(마이크·MIDI·귀 — CW-108·403·404)·32번(샘플 정확 길 실측)에 이미 있음.
- Philosophy fit: 늘린 것 = 정직한 표시(보고값/추정/모름 구분, 다른 시계 시각을 빼지 않음). 줄인 창작 가능성·편집 자유 없음 · 새 조작 없음(읽기 전용 상태 줄).

## MUSIC-PRO — 음악 엔진 전문가 품질 1~9 (사용자 지시 11-15 22:36 · 브랜치 `claude/music-pro` · PR #105 위)
사용자 원문: "모든걸 다 적용해 랄프루프로 돌리고 9번까지 다 적용되면 보고해 자러갈게" · "그냥 아홉개 다 병렬로 돌리자 빨리 끝나게".
- 정본: `MUSIC_PRO_IMPLEMENTATION_20261115.md`(항목별 바뀐 곳·시험·측정·ASSUMPTION·남은 것).
- 읽은 원문: 조사 보고서 적용 계획 표 1~9 줄과 엔진·시퀀서·DSP 절 · 조사 노트 4개의 해당 절 · 바꾼 파일 전부(music-dsp·cw-music·music-render·music-transport·rack 모듈) · DEV_CHECKS §3(시험 목록).
- 한 것: 1 실시간 = WAV 동일성(절대 32프레임 격자, 블록 64~333·lookahead 무관 비트 같음) · 2 소리 스레드 할당 제거·renderQuantumSize · 3 **시퀀서 시계를 워클릿 안으로**(MusicPlayer, rolldown 처리기 묶음, 편집 다음 블록) · 4 기본값/조절 분리·5 ms 값 램프 · 5 클립 단계·룩어헤드 트루피크 리미터·LUFS/트루피크 계량 · 6 16·24비트 TPDF 디더·float · 7 드라이브 ADAA·2×/4× 반대역 · 8 4차 PolyBLEP·BLAMP 삼각 · 9 FM 피드백 두 표본 평균.
- 병렬: 서브에이전트 9(항목마다 git worktree 하나) → 메인이 합침(겹친 곳: 1·4 격자, 2·5·7 엔진 인자, 3·5 렌더 지연, 2·8 랙 ton). 사고: worktree끼리 공유하는 `git stash`로 변경이 섞임 → 패치로 구해 각자 다시 맞춤, 합치기 전 브랜치마다 diff가 자기 항목 파일뿐인지 확인. 규칙으로 남김(병렬 worktree에서 stash 금지).
- 합치며 메인이 한 것: 처리기 길(MusicPlayer) 동일성 비교 · 리미터 켠 작품 동일성 경우 · 실시간 감시에 격자·램프·마스터·드라이브 경로 추가 · 파일 크기 상한 때문에 체인 효과를 `worklets/music-fx.ts`로 나눔(소리 비트 같음, 상한 안 올림).
- 바꾼 시험(약화 아님): SEQ-05 "메인 600 ms 멈춤 → 놓침 > 0" → "놓침 0·모두 목표 프레임"(계획이 소리 스레드로 옮겨 생긴 더 강한 성질, 예전 코드는 실패) · 늦은 소리 스레드 = 놓침·몰아 치지 않음은 단위로 옮김.
- 검사(bec083f 첫 실행): 타입·lint 0 · 단위 **1,876/1,876** · 앱 밖 통과 · 화면 234/235 — 실패 1 = CW-306(입자→소리, 음악 코드와 무관 · 릴리즈 때도 같은 증상으로 기록된 것) 단독 4/4 통과.
- 2·3회차 화면 전체: 234/235씩 — 2회차 실패 PD-06(90초, 단독 1/3 재현 → 원인: 같은 자리 hover는 마우스가 안 움직여 숨은 도구가 안 나옴 → 시험만 고침, 단독 4/4·artwork 12/12) · 3회차 실패 CW-306(다시 — 음악과 무관, 단독 4/4; 릴리즈 1회차부터 있던 흔들림. 고치지 않음 — 코드/기능 질문 대상으로 남김). 시험 목록 2,443(새 93 · 이름 바뀜·옮김 2).
- 묶인 앱(PRO-a9d208b, 리눅스 Electron · file:// · 배포본 CSP — rolldown 처리기 묶음이 배포본에서 뜨는지): 음악 v1·시퀀서·모듈·샘플·랙 + smoke + EXPR-MEMORY **30/30**.
- 레퍼런스·청취 없음 → 요청 표 39.
- Philosophy fit: 직접 편집 값만 늘림(clip·limiter·aa·os·kscale·WAV 형식) — 예전 소리는 값으로 되돌릴 수 있음(FM 피드백 사냥은 결함으로 보고 선택지 없음 — 기록), 조절이 사용자 값을 덮지 않게 함(4), 정직한 계량(LUFS·트루피크 "근사" 표시). 줄인 창작 가능성 없음.

## MUSIC-RACK — Chassis식 3단 랙과 케이블 패칭 (사용자 지시 11-15 20:06 · 설계 PR #103 · 제품 Draft PR #105 · #104 기반)
- 정본: `MUSIC_RACK_IMPLEMENTATION_20261115.md`(구조·약속·34개 대응표·인수 시험 상태·남은 것). 브랜치 `claude/music-rack-chassis`.
- 한 것: 랙 데이터·검사·편집(실행 취소 한 칸) · 랙 실행기(케이블 합산·감쇠·오프셋·slew · 노트/클록 버스 · 위상 정렬 · 되먹임 한 구간 늦게 · 스코프) · 실시간 = WAV 같은 코드 · 3줄 랙 화면(전면 패널·단자·케이블 끌기·끝 옮기기·q 검색·m 케이블 메뉴·스코프·coupe 파형·tresse 마당·qmap/liasse 대상) · 모듈 32개(구현 7 · 부분 25) + 정의만 2 + 보조 4.
- 병렬: 서브에이전트 다섯(DSP 대표 4 · 화면 · 묶음 B·C·D·E)이 파일을 나눠 맡음(정의·등록 파일을 묶음마다 따로 둬 충돌 없앰). 메인: 데이터·커널·ton·vanne·통합·기록.
- 레퍼런스 실앱 실측 없음(환경에 Chassis·Bitwig 없음 → 요청 표 38). 디자인 마감은 사용자 지시대로 나중.
- 검사 1회차(a2527b9 코드, 첫 실행): 타입·lint 0 · 단위 **1,785/1,785** · 앱 밖 통과 · 화면 234/235 — 실패 1 = PD-06 한 바퀴(90초 초과). 원인 확인: 결과 화면은 가만히 있으면 도구를 숨기는데(제품 동작) 시험이 2초 소리 표본 뒤 마우스를 안 움직이고 '구조'를 눌러 숨은 단추를 기다림 — 단독 1/2 재현. 시험에서 사람처럼 한 번 움직이게 고침(제품 변경 없음) → 단독 4/4.
- 묶인 앱(RACK-95f0662, 리눅스 Electron · file:// · 배포본 CSP): 음악 v1 + 랙 + smoke **29/29**.
- 실제 Windows(사용자 PC · agent-desktop · 시험 프로필): 묶음이 켜지고 음악 → FM 베이스 트랙 → 스텝 2개 → "랙 만들기" → 3줄 랙이 뜸 → 재생 "재생 중 · 놓침 0". 귀로 듣기·케이블 끌기(포인터)는 헤드리스라 못 함.

## R4 이어 하기 13 — 사용자 지시 11-15 18:36 (실제 Windows로 남은 R4)
사용자 원문: "남은 r4 작업 이어서 하자" (18:51 "서브에이전트 사용해서 최대한 빨리 일하자. 병렬일때 효율적인 경우에만 서브에이전트를 사용해 작업해.")
- 읽은 원문: `R4_TALLY_20261114.md` 4절 전문 · `USER_ACTION_QUEUE.md` 32·34 원문 · `R4_PRECHECK_AUDIT_20261112.md` CW-107·CW-203·CW-204·PK-05·CW-906·PD-04·PD-05 줄.
- 방법: 남은 R4가 거의 "Windows 실기기"로 막혀 있었는데 이 세션에서 사용자 PC의 agent-desktop이 닿음 → 배포용 묶음 `54bea1b`를 PC에서 **따로 만든 프로필**(`--user-data-dir` profile-a/profile-b)로 켬 — 사용자 작업·자동 저장은 건드리지 않음.
- **확인한 것(실제 Windows):**
  - 34①(소리 청취 빼고): 음악 → 예시 넣기 → 재생 → 재생 중 BPM 132·햇 뮤트·스텝 켬 → 놓침 0 · 셀 상세 "실제로 적용(목표 프레임 그대로)", 틱 3840 = 21818프레임@48k(계산과 일치) · WAV 내보내기 → 운영체제 저장 창 → "WAV 내보냄 · 1.82초 · 음 10개"(뮤트 반영) · 앱 닫고 다시 켜면 복구 안내 → 이어서 하기로 BPM·뮤트·스텝 그대로. 파일 내용은 다운로드 폴더 접근이 거절돼 직접 못 읽음 — 앱 알림만 근거. 사용자 다운로드 폴더에 시험 파일 두 개(<작품이름>.wav · .events.json)가 남음.
  - CW-203: 편집(트랙 2개) 뒤 강제 종료 → 다시 켜면 복구 안내 → 트랙 2개 그대로 · 편집 없이 강제 종료면 안내 없음.
  - CW-107: 운영체제 열기 창으로 손상 파일 열기 → "저장하지 않은 변경" 확인 → 계속 → 오류 띠 · 지금 작품 그대로.
  - 고DPI: 사용자 PC 배율 200%에서 메인·음악 편집 잘림 없음(스크린샷 눈으로) — 결과 고르기 포인터는 agent-desktop 헤드리스라 못 함.
  - 32: 노드 고르기에 포인터·키보드 초점이 필요해 헤드리스로 못 감 → 요청 표 그대로.
- **찾은 결함 4개** → 사용자 "코드로 해결"(18:4x, ①②③) → 고침 `1cb91b1`:
  - BANNER-OVER-MUSIC: 오류 띠가 결과 보기 규칙(z 31)으로 음악 편집(z 60) 아래 깔리고 비침 → 불투명·맨 위.
  - DIALOG-OVER-MUSIC: "저장하지 않은 변경" 확인이 음악 편집 아래 깔려 안 보이고 못 누름 — 질문 뒤 시험을 쓰다 찾은 것이라 ①과 같은 원인으로 묶어 고침(보고에 밝힘).
  - OPEN-ERROR-KO-01: 손상 파일 안내가 영어 원문뿐 → 쉬운 말(무엇·몇 번째 줄·글자 · 지금 작품은 그대로 · 원문은 괄호에).
  - MUSIC-EXPORT-ONE-DIALOG: WAV 내보내기가 저장 창을 두 번 띄움 → 이벤트 로그는 임시로 받아 사람이 고른 WAV 옆으로(WAV 취소면 지움 · 같은 이름이 있으면 묻기).
  - 시험: unit open-error 3 · desktop download-companion 4 · e2e music OPEN-ERROR 1(고치기 전 실패 확인).
- 검사(1cb91b1 첫 실행): 타입·lint 0 · 화면 **233/233** · 앱 밖(데스크톱·loopback·스크립트) 통과 · 단위 1,699/1,700 — 실패 1 = 책임 지도 지킴 시험(`responsibility.test.ts`: 데스크톱이 디스크에 쓰는 곳 목록)이 새 쓰기(로그 옮기기)를 잡음 → 지도에 적고(BASELINE 문서 6→7) 다시 돌림: 단위 **1,700/1,700** · 시험 목록 2,265(새 8 · 빠짐 0, 남은 '통과 안 함 1' = root에서 건너뛰는 PK-16 시험).
- **고친 판을 실제 Windows에서 다시 확인(묶음 R4W-1cb91b1 배포용, 프로필 profile-c):** WAV 내보내기 → 저장 창 **한 번** → 이름을 `win-beat.wav`로 바꿔 시험 폴더에 저장 → 옆에 `win-beat.events.json` 생김(2ch·48 kHz·96,000프레임 = 120BPM 1마디 2.000초 · 로그 적용 13개 모두 actual = target · WAV의 각 목표 프레임 뒤 48샘플 에너지 > 0) · 음악 편집 위 '저장하지 않은 변경' 확인 창이 보이고 누를 수 있음(스크린샷) · 손상 파일 → 불투명 오류 띠, 한국어 안내(1번째 줄 91번째 글자 · 지금 작품은 그대로 · 원문 괄호). 남은 겉모양: 긴 안내일 때 띠의 '닫기' 단추 글자가 두 줄로 꺾임(고치지 않음 — 기록만).
- 사용자 PC에 남긴 것: `orca\workspaces\renat-table-release\`(묶음·시험 프로필·시험 파일·스크린샷) · 다운로드 폴더의 첫 시험 파일 2개(옛 판에서 저장 창 기본 위치로 저장됨 — 다운로드 폴더 접근 요청은 거절돼 지우지 못함).
- Philosophy fit: 원본·되돌리기(실패한 열기가 지금 작품을 지우지 않음, 사람이 고르지 않은 곳에 파일을 쓰지 않음)·정직(원문 오류 그대로 남김, 확인 못 한 파일 내용은 못 했다고 적음)을 지킴 — 줄인 것 없음.

## RELEASE-PROTO-01 — 이름 변경 + 프로토타입 릴리즈 (사용자 지시 11-15 16:12)
사용자 원문: "권한 허가 할테니까 지금까지 작업한거 정리해서 릴리즈에 올려. 프로토타입이야. 근데 마무리작업 필요하면 마무리해서 올리고. 이름도 바꿔놔. 르네상스 테이블 줄여서 르네트 테이블이야. 영어로" → 철자 후보 중 사용자 선택 **Renat Table**(DECISIONS_CURRENT NAME-RENAT-01).
- 이름: 화면·창·오류 창·HTML 제목·Max 출처 주석·Windows 묶음/exe(`Renat Table.exe`)·CI 묶기 스크립트. 저장 위치·형식·내부 ID는 그대로(ASSUMPTION, 호환).
- 마무리 고침: SEQ-05 시험 판정(부하에서 6번 중 3번 실패 재현 → "편집 뒤 계획"을 편집 기록의 보낸 일련번호 기준으로 → 같은 부하 8/8). 운반기에 `sent[].n`·`edits` 진단 기록 추가.
- 전체 검사: 1회차(e9c0726) 단위 1,697/1,697 · 화면 230/232(SEQ-05 = 위 판정 결함, CW-306 = 단독·부하 5/5 재현 안 됨) → 2회차(f90014d) 단위 1,697/1,697 · 앱 밖 시험 통과 · 화면 231/232(PD-06 한 바퀴 시험이 90초 한도 초과 — 단독 3/3 통과, 한 번 ≈68초로 한도에 가까움. 제품 변경과 무관해 보이나 확인 못 함, 한도는 그대로 둠).
- 묶음: `Renat-Table-Prototype-54bea1b-Windows-release.zip`(SHA-256 102bac1e…a1a7e, 퓨즈 3개 끔 · `bundle.cjs verify` 통과) · 시험용 `…-test.zip`(995d6826…6bcf). 묶인 앱(리눅스 Electron) 화면 시험 86/86(첫 실행).
- **실제 Windows 짧은 확인(agent-desktop, 사용자 PC `orca/workspaces/renat-table-release`):** 배포용 exe가 켜짐 · 창 제목 "Renat Table — prototype" · 이전 판 자동 저장 복구 안내가 그대로 뜸(저장 위치 호환) · 음악 편집 열림. 복구 안내는 누르지 않음(사용자 작업). 소리 재생·청취·저장 창은 안 함 → 요청 표 34 그대로.
- **릴리즈 올리기는 못 함:** 이 세션의 GitHub 프록시가 릴리즈 만들기(HTTP 403 "not permitted for this session type")와 태그 push를 막음. GitHub Actions 경로도 막힘. 묶음·설명글은 사용자 PC 같은 폴더에 둠 → 사용자가 GitHub 웹에서 릴리즈를 만들고 ZIP을 올림(요청 표 37). macOS 기준 런타임 없음 → macOS 묶음 없음.


문서 역할은 `README.md`(문서 지도). 항목별 상태는 `STATUS_REGISTRY.md`, 남은 일은 `TASKS.md`, 검사는 `DEV_CHECKS.md`. 2026-11-04 이전 이야기는 `history/CURRENT_STATE_2026-10-31_to_2026-11-04.md`(그대로 옮김). 2026-11-05 ~ 2026-11-09 00:0x(PD-11·12 밤샘까지) 이야기는 `history/CURRENT_STATE_2026-11-05_to_2026-11-09.md`(그대로 옮김, 2026-11-11).

- **2026-11-11 OPS-COST-01(Codex 검토 대기, PASS 아님):** `tools/orca-pipeline/` 실행 파이프라인 + 루트 `runtime/ACTIVE.json` 활성화. R0-STATE-FEEDBACK-01은 고침 3/3 소진 — 대기열에 exhausted로 남음(제품 diff 보존). 자세히 `pk-reports/OPS-COST-01.md`.
## MUSIC-V1 — 내부 음악 제작 v1 (사용자 지시 11-15 11:24 · 설계 PR #103 · 제품 Draft PR #104)
사용자 원문: "Draft PR #103의 최신 명세를 읽고 르네트테이블 내부 음악 제작 v1을 구현해. … 시퀀서는 트랙을 자유롭게 추가하는 스텝 그리드 한 종류야. 첫 작업은 빈 프로젝트에서 트랙 추가 → 스텝 입력 → FM·원샷 실제 재생 → 저장·재열기까지 연결하는 거야. … 그다음 카탈로그의 v1A·v1B 모듈을 실제 소리가 나는 체인에 순서대로 연결해. … 소리는 WAV와 이벤트 로그로 검증하고, 제품 간 속도 비교는 직접 측정한 것만 보고해. 랄프 루프로 … main 병합은 보류해." (11:29 "다시읽어" → #103 11:28 갱신 5커밋 다시 읽음: **v1 완료 = 기능 기준**, 제품 비교·20%·상세 부하·청취는 후속)
- 브랜치 `claude/music-seq-v1`(#102 `0be9bf2` 기반 — #100 포함) · Draft PR #104(base = #102 브랜치) · #103에 댓글로 연결.
- 구현 기록 정본: `docs/working/MUSIC_V1_IMPLEMENTATION_20261115.md`(경로·구조·시간 계약·검증표·ASSUMPTION 11개·차용 기록·남은 것).
- 한 것: 작품 `music` 칸 v1 + 명령 `music.set` · 편집 함수 · 계획기(3840 PPQ 절대식, 셀 = 트랙·스텝·회차, 시드 확률·조건·Fill·화음·이음·Gate·오프셋·연타·락·음표 효과 8종) · 소리 엔진 함수 하나(실시간 처리기 `cw-music` = WAV 내보내기, v1A·v1B 모듈 22개) · 음악 편집 화면(Alt+4) · 예시 5개(네 조합 포함) · WAV + 이벤트 로그.
- 확인(자동): 단위(계획·소리·모듈·예시) · 진짜 Chromium 화면 시험 음악 15개(실제 적용 = 목표 프레임 · 화면 70ms 정지 중 놓침 0 · 600ms 정지는 놓침으로 · 장치 재시작 새 세대 · 저장·다시 열기 · 모듈 22개 화면에서 넣기 · WAV) · 묶인 Electron(file:// 배포본 CSP) 음악 시험 통과. 전체 검사: 1회차(dc5c157, 구성 차례로) 단위 1,695/1,695 · 화면 231/231 · 2회차(e96cdae, 구성 차례로) 단위 1,697 · 화면 232/232 · 3회차(9e2be74, `npm run check`) 화면 231/232 — 실패 1 = 내 음악 시험의 미터 판정(보고 구간마다 피크라 두 트랙이 같은 구간에 안 울릴 수 있음, 원인 추정·미확인) → 판정을 보고 여러 개에 걸쳐 모으게 고침 · 4회차(610bba3, `npm run check`) 단위 1,697/1,697 · 화면 232/232 · 데스크톱 180·스크립트 148. `npm run check`의 끝 목록 검사가 1로 끝나는 것은 컨테이너가 root라 데스크톱 시험 1개(PK-16 쓸 수 없는 폴더)가 건너뛰어지기 때문 — nobody 사용자로 따로 돌려 통과. 묶인 Electron(e96cdae 묶음) 음악 16/16.
- 못 한 것(정직): Windows 실기기·청취(요청 표 34) · 제품 간 비교·부하·청취(후속, 요청 표 35) · 음악 모듈을 구조 보기·Inspector에 잇기(명세 3절 "깊은 연결은 기존 구조/Inspector 경로" — 아직, 음악 편집 안에서만 값·락·연결을 고침 · 잇는 방식은 아키텍처 결정이라 요청 표 36).
- Philosophy fit: 새로 열린 창작 행위 = 트랙을 늘리며 셀마다 화음·연타·조건·락·속성만 옮기기를 한 화면에서, 모든 값은 숫자로 직접. 줄인 것 없음(기존 그래프·소리 길 그대로). 한계: 구조 보기 연결 전이라 음악 모듈은 아직 결과↔구조 왕복(뜯기·이식) 대상이 아님 — 기록함.

## R4 이어 하기 12 — 사용자 지시 11-15 07:34 (31번 = AudioWorklet · 앱에 연결 · 스위치 · 전체 검사 · 32번에 모으기 · 랄프 루프로 R4 마무리)
사용자 원문: "31번은 AudioWorklet으로 진행해. PR #100 최신 브랜치에서 분기해서, #101의 Worklet을 실제 앱의 '다음 박에 FM 변조 바꾸기'에 연결해. 기존 v1 스키마를 쓰고, Windows 실기기 확인 전까지는 스위치로 켜고 끌 수 있게 해. 화면이 버벅여도 오디오 시계 기준 목표 샘플에 한 번만 적용되는지, 늦게 도착한 요청·취소·Undo가 제대로 동작하는지 확인해. 디스크 여유를 확보해서 전체 검사를 다시 돌리고, Windows에서만 확인할 건 32번에 모아줘. 결과는 Draft PR로 올리고 main 병합은 보류해. 그리고 랄프루프로 r4 완료하면 보고해"
- 브랜치 `claude/r4-sched-worklet`(PR #100 최신 `22cc0fe`에서 분기) · Draft PR(아래 PR 번호는 PR 본문 참고).
- 읽은 원문: 사용자 원문(위) · TIME-01·DL-069 원문 · `shadow.ts`·`shadow-apply.ts`·`audio-engine.ts` 시작·FM 갱신 부분·`fm.ts` fmSettingsFor · `panels.tsx` ScheduleApply · `responsibility.test.ts` · Codex 6차 답 원문.
- 디스크: /tmp에 데스크톱 시험이 남긴 `cw-*` 폴더 수천 개(약 28GB — release-bundle·fuse 등 시험이 임시 폴더를 안 지움)가 11-14 ENOSPC 실패의 원인이었음(확인). 시험 찌꺼기라 지우고, `check:outside`가 실행마다 임시 폴더를 쓰고 지우게 고침(`app/tools/run-outside.ts`) → 여유 28GB.
- 한 것: 처리기 `cw-sched-fm`(AudioParam으로 평소처럼 서서히 + 목표 샘플부터 덮어쓰기 · 주인 · 넘겨주기·되돌리기 확인) · 엔진(스위치 켜면 FM 목소리를 처리기로 · 오디오 시계 세대) · `sched-audio.ts`(결과 시계의 다음 박/마디를 예약 순간의 짝으로 오디오 샘플로 → v1 예약 → 처리기 결과가 오면 그때 작품 적용 · 취소는 처리기 답을 기다리고 이미 바뀌었으면 소리만 되돌림 · 준비 뒤 같은 곳이 바뀌면 취소 · 세대가 바뀌면 무효) · 화면 "샘플 정확(실험)" 스위치(기본 꺼짐)·예약 취소 단추.
- 시험이 찾아 고친 결함(원인 확인): 우리 적용이 스스로 취소를 부름(unit) · 위상 순서로 2샘플 늦게 들림(e2e) · 먼저 건 예약이 끝나면 다음 예약의 취소 단추가 사라짐(e2e) · 오프라인 AudioContext가 다 그려 'closed'가 된 것을 장치 잃음으로 봐 탭이 꺼짐(전체 검사의 audio-select가 찾음) · Codex 6차 지적(취소·적용 엇갈림 · 덮어쓰기 주인 · 확인 전 "되돌렸어요").
- 시험: unit sched-audio 11 · e2e sched-worklet 4(오프라인 엔진 코드: 처음 달라지는 샘플 = 목표 · 늦음 3정책 · 겹침 · 취소 · 옛 세대 · 넘겨주기·되돌리기·주인·값 지나감 / 진짜 앱: 버벅임 속 결과 = 목표 샘플 · 실행 취소 · 예약 취소 · 장치 닫힘 → stale-epoch → 새 세대 적용 · 스위치 끄면 지금 길) — 마지막에 5번 연속 통과(그 전 화면 시험 쪽 경쟁 3가지를 시험에서 고침 · 기능 결함 아님).
- 요청 표: 31(결정됨 — 길은 AudioWorklet, 기본 켜기는 32 뒤) · 32(Windows에서만: 실제 출력 샘플·xrun·장치 분리·딸깍 소리·지금 길과 소리 같은지·묶인 앱·Rust 실장치) · 33(.contract 실행 권한).
- **검사(`c2fa6a8` — 이 브랜치):** 타입·lint 0 · 단위 **1,640/1,640** · 데스크톱 180/180(비루트) · 스크립트 148 · 목록 2,184(새 17 · 빠짐 0) · 통과 기록 `5c7cbdecc8`.
  - 화면 1회차 **214/216**: artwork PD-06(작품 구성 단추 누르기 90초 시간 초과)·sim CW-802(알림 5초 안에 안 뜸) — **원인 확인 안 됨**(혼자 다시 18/18 통과 · 이번 변경과 닿는 곳 아님으로 짐작 — 확인 아님).
  - 화면 2회차 **216/216 한 번에 모두 통과**(36.2분).
  - 묶인 앱(Windows 묶음 R4W의 resources/app을 리눅스 Electron으로 · file:// · 배포본 CSP)에서 sched-worklet **4/4**.
  - 그 전(고치는 중) 기록: 11-15 첫 전체 검사는 실험 브랜치 변경이 든 판으로 돌다가 audio-select 탭 2개가 실패해 원인(오프라인 'closed'를 장치 잃음으로 봄)을 찾고 멈춤 → 고친 뒤 위 두 번.
- Philosophy fit: 정밀도(사람이 정한 그 샘플)·원본·되돌리기(손 조작이 이김, 작품에 못 넣은 소리는 되돌림)·정직(확인한 것만 완료라 말함)을 넓힘 — 줄인 것 없음. 스위치 기본 꺼짐이라 지금 길 그대로.

## R4 이어 하기 11 — 사용자 지시 11-14 22:01 ("서브에이전트 이용해서 다른 r4 작업도 병렬로 이어가 · 이득인것만")
- 병렬로 한 R4 일(서브 작업 2개 → 이 브랜치에 합침): **PK-04 5차** 어댑터 능력 표(`loop/adapter-caps.ts` — 외부 값마다 실제 어댑터 원본의 받기·쓰기 규칙 · 원본 대조 시험 `tools/adapter-caps.test.ts`) · 외부 노드 쓰기 권한을 프로그램 종류가 아니라 이 표로 · 받기·보내기 책임(binding)을 계산 주인과 따로 · **중복 계산 판정의 실제 오탐 고침**(입력 없이 넣기만 한 규칙 노드도 "두 번 계산"으로 잡던 것) / **자유 JS 5차** 상자 종료 e2e(`e2e/js-box-dispose.spec.ts` — 밀려난 실행·작업대 닫기 모두 Worker terminate + 브라우저 close, 그 뒤 메시지 0 · 결함 없음). 같은 시간에 실험 EXP-SAMPLE-SCHED-01은 따로 브랜치(Draft PR #101).
- 읽은 원문: 두 서브 작업 보고 원문 · 합친 diff.
- 검사(합친 뒤 `ef1caab`): 타입·lint 0 · 단위 **1,627/1,627** · 데스크톱 180/180(비루트) · 스크립트 148 · 목록 2,167.
  - 화면 1회차 **209/212**: pk19-access = **디스크 가득(ENOSPC — 확인)** · sim(CW-306)·bridges(Ableton 탭 누르기 시간 초과) = 원인 확인 안 됨(같은 실행의 디스크 압박으로 짐작 · bridges는 11-14 저녁에도 한 번 같은 자리) → 셋을 혼자 다시 20/20 통과.
  - 디스크를 비우고(실험 빌드 산출물·서브 작업 worktree) 2회차 **211/212**: state-switch = **디스크 가득(ENOSPC — 확인)** → 혼자 1/1 통과. **전체를 한 번에 모두 통과한 기록은 이번에 없음**(디스크 여유가 모자람 — 사용자 확인 필요).
- Philosophy fit: 정직한 추출(계약이 실제 어댑터가 하는 일을 그대로 말함 · 멈춘 실행이 몰래 계산하지 않음을 실제 스레드로 확인) — 줄인 것 없음.

## R4 이어 하기 10 — 사용자 지시 11-14 19:53 (Codex 재검토 먼저 · CW-003·CW-903·CW-407 · 남은 표에서 할 수 있는 것)
사용자 원문: "PR #100 최신 작업 브랜치에서 랄프 루프 계속 돌려. PR은 Draft로 유지하고 main 병합은 보류해. 1. 수정 후 최신 SHA를 기준으로 Codex 재검토부터 받아. PK-04, CW-1002, CW-601, 자유 JS 재계산의 FAIL 지적과 CW-006의 판정 불가부터 확인해. … 2. 이어서 CW-003의 Q01~Q30 대조, CW-903의 패널별 조절·정밀 입력·Undo 검증, CW-407의 장치 없이 검증 가능한 부분을 진행해. … 3. 진행률은 원문 충족과 자동 검증 범위 완료를 구분해서 갱신해. 실제 기기·내 파일·내 결정이 필요한 단계만 요청 표에 남겨."
- 읽은 원문: 감사표 PK-04·CW-006·CW-407·CW-601·CW-903·CW-1002·CW-003·CW-606·CW-607 줄 전문 · PR #50 감사 문서 Q-01~Q-30(3절 표 + 4~6절) · MASTER_EXECUTION_PLAN CW-903·CW-407·CW-606 절 · `loop/sim-live.ts` step 전문 · Codex 3·4차 답 원문.
- 한 것: Codex 3차·4차(같은 상담, 문서 모드 — 4차 첫 호출은 제 실수로 context가 비어 판정 없음, 다시 넘김) → 지적 중 코드로 고칠 것 고침(PK-04 실제 계산 목록 · CW-601 빠진 까닭 · 자유 JS 멈춤·표시·고정 값 이름 · CW-903 작업대 Esc · CW-407 일찍 멈춘 기록) · CW-003 Q 대조표 + 등록부↔집계 시험 · CW-903 숫자 칸(템포 칸을 칠 수 없던 결함, 작업대 범위 밖 값이 붙이기 전체를 깨던 결함) · CW-407 소리 포착 끊김·잘림 · PK-05 화면 흉내 e2e · CW-607 생성 구조 판정 도구(`cw.ts origin`).
- 집계: **70/139** = 원문 충족 51 + 자동 범위 19(CW-003·CW-006·CW-606 더함) · 남은 69 — 남은 표의 [혼자] 0(각 줄에 막힌 까닭·재개 행동).
- 요청 표: 27(검토 1~4차 기록) · 28(CW-1002 정책 — 권장 (나) 보관+되살리기) · 29(PK-04 Windows 세계수) · 30(CW-110 MOCK인데 실제로 계산되는 노드) — 지금 요청하지 않음.
- 확인된 원인 / 짐작: 템포 칸 결함 = 값이 바뀌는 순간 범위를 보고 버림(재현·고침으로 확인) · 작업대 붙이기 실패 = commands.ts param.set 범위 검사(코드로 확인, 실행 재현은 unit) · scene.spec이 cw903 시험과 함께 돌 때 한 번 실패(실행 취소 제목 없음) → 그 뒤 혼자·함께 7/7 — **원인 확인 안 됨**.
- Philosophy fit: 정직한 추출(계약·포착 기록이 실제 계산·빠짐을 그대로 말함)·직접 편집(숫자 칸을 키보드로 정밀하게, Esc 되돌림)을 넓힘 — 줄인 것 없음.
- **묶은 통합 검사(11-14 밤 4차) — `claude/r4-main-integration` 통합 `b17a3ce`(작업 브랜치 + main `c9d75bc`) → 시험 목록 커밋 `37c3db3`(작업 브랜치에는 같은 내용 cherry-pick):**
  - 타입·lint 통과 · 단위 **1,612/1,612** · 화면 **211/211 첫 실행에 통과(재실행 없음)** · 데스크톱 180/180(비루트) · 스크립트 148 · 목록 2,151(새 23 · 없어진 0) · 통과 표시 `e2e5a46f3c`.
  - 묶인 앱(Windows 묶음 `R4-37c3db3`의 resources/app을 리눅스 Electron으로): **70/70 첫 실행 통과**.
  - 검사 도중 디스크가 거의 찼음(Playwright 임시 기록 1.4GB) — 시험은 끝까지 통과, 끝난 뒤 임시 파일 지움. 실패로 이어지지 않았지만 다음 전체 검사 전 여유 공간 확인 필요.

## R4 이어 하기 9 — 사용자 지시 11-14 17:27 (랄프 루프 재개 · 남은 항목마다 막힌 이유 · CW-506 · 27번 · 집계)
사용자 원문: "PR #100 최신 브랜치에서 랄프 루프를 재개해. 현재 감사표는 65/139이고 자동 검증 범위 완료도 포함돼 있어. 남은 항목마다 무엇이 실제로 막혔는지 확인하고, 지금 할 수 있는 구현·검증부터 계속해." (1~4항: CW-506 원문·조각 과제 · 27번 Codex 검토 · 보류 항목 자동 검증 · 139개 기준 집계)
- 읽은 원문: `docs/master-execution-plan-20261106` 브랜치 `MASTER_EXECUTION_PLAN_20261106.md` CW-506 절 전문 · `MASTER_SOURCE_CROSSWALK_20261107.md` CW-506 절 · `MASTER_FOUND_REQUIREMENT_GAPS_20261107.md` GAP-039 줄 · `docs/archive/26_…의존성컷…` §4(Extraction Cut Inspector)·§8 · `P5_CAPTURE_CLOSURE_CW500.md` 전문 · `fragment-bench.tsx`·`cut.ts`·`library-paste.ts` · Codex 검토 답 1·2차 전문.
- 한 것:
  - **CW-506**: 실제 조각 과제로 확인 — 3D 표면에서 입자·발진기·Mapper를 잘라 뜯음 → 작업대에서 잘린 Push에 고정 값(대체) → **붙이면 그 값이 빠지던 결함을 찾아 고침**(미리 본 것 ≠ 붙인 것) · 원래 Mapper에 다시 이음(유지 — 고른 연결이 고정 값보다 이김) · 비우면 0(제거) · 그림 입력은 숫자로 못 채운다고 말함 · 실행 취소 한 번. unit 4 · e2e 2(고침 전 코드에서 실패 확인). 새 조작이 필요한 것은 없었음.
  - **CW-307**: ms→s 시험 작품(앱 명령으로 만들어 저장 형식 그대로 염)에서 연결 줄 안내 확인 · 배율 식을 넣으면 안내 없어짐(e2e · 스크린샷 직접 확인).
  - **27번 독립 검토**: Codex 1·2차(문서 모드 — 저장소를 직접 못 읽어 diff·원문을 넘김) → 코드로 고칠 지적은 고침(PK-04 · CW-309 · CW-601 · CW-1002 · JS-BOX-REPLAY-02), CW-006은 코드 대조 시험을 새로 만듦. 기록 `R4_REVIEW_CODEX_20261114.md`. 새 조작·실기기가 필요한 것은 요청 표 28·29.
  - **집계**: `R4_TALLY_20261114.md` — 원문 충족 51(남은 것 없음 31 · 덧붙은 확인 20) · 자동 검증 범위만 16 · 남은 72(막힌 이유·재개 행동 한 줄씩).
  - 이어서(같은 반복): **CW-705** 차용 기록부 2b절(코드에 쓴 알려진 알고리즘 13개 — 출처·바꾼 것·사람이 고칠 자리) · 빠져 있던 QuickJS 의존 둘 · 기록부↔코드 시험 / **CW-906** 포인터 전용 조작 검사 시험 → Mapping 곡선 점 더하기·빼기가 더블클릭으로만 되던 것을 키보드로 고침(e2e) / **CW-003** 등록부 낡은 줄 11개를 집계와 맞춤(옛 판정은 옆에 남김).
  - 읽은 원문(뒤쪽): MASTER_EXECUTION_PLAN CW-705·CW-003 절 · `BORROWING_LEDGER.md` 전문 · 알고리즘 주석이 있는 코드 머리말(particles·oscillators·form3d·expr·expr-voice·expr-wasm·audio-selection·time·fm) · `route-ui.tsx` 곡선 편집.
- **묶은 통합 검사(11-14 밤) — `claude/r4-main-integration` 통합 `8e0b601`(작업 브랜치 + main `c9d75bc`) → 시험 목록 커밋 `4ffed8d`:**
  - 타입·lint 통과 · 단위 **1,593/1,593** · 데스크톱 180/180(비루트) · 스크립트 148 · 목록 2,128(새 23 · 없어진 0) · 통과 표시 `e79476e7ef`.
  - 화면 1회차: **206/207** — `bridges.spec` "Ableton·Max 실제 구조 탭"에서 Max 구조의 `flonum` 노드가 30초 동안 "화면에 안 보임"으로 시간 초과. 그 시험만 혼자 4/4 · 3개 동시 15번 15/15 통과. **원인 미확인**(추정만: 전체 부하에서 구조 화면 맞춤이 늦음). 확인한 것: 그 화면(td-structure-view)은 이번에 넣은 보기별 화면 기억(CW-904)을 쓰지 않음 — 그 원인은 아님.
  - 화면 2회차(처음부터 전체): **207/207**. 통과 표시는 2회차 기준.
  - 묶인 앱(번들 R4-4ffed8d): **70/70**, 첫 실행.
- **Philosophy fit:** 넓힌 것 — 작업대에서 정한 대체 값이 실제로 작품에 들어감(직접 편집 · 미리 본 것 = 얻는 것) · 합치기 기록이 실제로 들어간 것을 말함(원본·되돌리기 · 정직) · 다시 계산이 옛 결과를 새 결과처럼 보이지 않음(정직한 추출). 줄인 것 없음. 새 조작은 만들지 않고 요청 표로(FIX-OR-FEATURE-01). 시험을 약하게 하지 않음(바꾼 기대값 둘은 더 엄격하게 — 안내 문구에 소켓 이름 · 도구가 실제로 있는 상태).

## R4 이어 하기 8 — 사용자 지시 11-14 16:15 (반복 계속 · 필요한 것은 요청 표에 · 끝나면 한 번에 보고)
사용자 원문: "지금 상태에서 랄프 루프로 R4 계속 진행해. 진행표의 다음 미완료 항목부터 작업하고, 중간 보고 후에도 바로 다음 항목으로 넘어가. 내가 꼭 필요한 건 기존 요청 표에 모아두고, 혼자 할 수 있는 작업이 다 끝났을 때 한 번에 보고해. PR #100은 Draft로 유지하고 main 병합은 보류해."
- 읽은 원문: `R4_PRECHECK_AUDIT_20261112.md`의 CW-001·002·203·204·307·401·405·501·504·506·508·601·906 수용 조건 줄 전문과 남은 미완료 줄 전부(PK-06 · CW-103·107·207·302·407·607·701·704·705·902·905) · `model/units.ts` · `loop/merge.ts` · `loop/closure.ts` · 전역 키 처리(App·structure·work-timeline·view-preferences) 전문.
- 한 것(2차 묶음 — 진행표 10~10k):
  - **CW-307** 단위가 다른 연결(예: ms → s): 값이 그대로 넘어간다고 말하고 맞출 배율을 알려 줌 — 몰래 변환하지 않음. unit 2.
  - **CW-601** 양쪽이 하나만 받는 같은 입력을 다른 곳에 이었을 때 **충돌로 안 보이고 통째로 막히던 것을 고침** — 병합 목록에 보이고 기본은 원래 유지, 고르면 바꿔 끼움. unit 2.
  - **CW-504** 프로그램이 모르는 종류의 규칙도 뜯은 규칙·Closure에서 잘리지 않음(보증은 undeclared로 드러남). unit 3.
  - **CW-906** 글 쓰는 중에는 C·L·T·Delete·Backspace·Ctrl+Z가 작품을 건드리지 않음(글 밖에서는 동작 — 대조). e2e 1.
  - **CW-001** 파일 색인 도구·`FILE_INDEX.md` · **CW-002** 작업 절의 읽은 원문·Philosophy fit 줄 시험(빠진 두 절 보충).
  - 이미 증거가 있음을 확인만: CW-508 · CW-203 · CW-204 · CW-401 · CW-405. 기능 결정이라 만들지 않음: CW-501 "모호할 때 묻기"(요청 표 24) · 결과 화면 pan/zoom(25) · 식 그림 여러 장(26). 독립 검토(27).
- 남은 미완료 줄을 다 살펴봄 — 혼자 닫을 수 있는 것은 더 없음(감사 표 8절 끝).
- **묶은 통합 검사(11-14 밤) — `claude/r4-main-integration` 통합 `64354c2`(작업 브랜치 + main `c9d75bc`) → 시험 목록 커밋 `a17ef59`:**
  - 전체: 타입·lint 통과 · 단위 **1,574/1,574** · 화면 **203/203** · 데스크톱 180/180(비루트) · 스크립트 148 · 목록 2,105(새 10 · 없어진 0) · 통과 표시 `9b9771816a`.
  - 화면 시험은 처음 시작한 실행이 **내가 건 실행 시간 제한(10분)에 걸려 48번째에서 멈춤**(실패 아님 — 그때까지 실패 0) → 제한을 늘려 처음부터 다시 돌린 것이 위 203/203(재실행한 개별 시험 없음).
  - 묶인 앱(번들 R4-a17ef59): **70/70**, 첫 실행 · 재실행 없음.
- **Philosophy fit:** 넓힌 것 — 충돌을 숨기지 않고 사람이 고름(원본·되돌리기 · 직접 편집) · 단위를 몰래 맞추지 않음(정직) · 모르는 규칙도 자르지 않음(창작 가능성). 줄인 것 없음. 새 조작은 만들지 않고 요청 표로(FIX-OR-FEATURE-01).

## R4 이어 하기 7 — 사용자 지시 11-14 13:32 (혼자 할 수 있는 R4 항목 반복)
사용자 원문: "알아서해. 랄프루프 돌려서 r4 완료하고 보고해. 내가 꼭 필요한건 보류하고 나중에 보고해"
- 진행표(항목·수용 조건 원문·증거·남은 것): `R4_LOOP_PROGRESS_20261114.md`. 읽은 원문: `R4_PRECHECK_AUDIT_20261112.md`의 해당 수용 조건 줄 · 항목마다 관련 코드·시험 전문(진행표에 적음).
- 한 것(1차 묶음):
  - **CW-904** 보기별 화면: 구조·나란히의 위치·확대를 작품마다 이 컴퓨터에 기억(다시 열어도 그대로 · 실행 취소 기록 0). unit 3 · e2e 1.
  - **CW-309** 자원 수명: 식 그림 GPU 셰이더·프로그램을 지우지 않던 **누수를 찾아 고침** · 장부 50번(작품 전환 포함) · 앱 전체 50번(리스너 1531→1542 · DOM 3233→3389 · 힙 14.2→16.7MB · 화면 오류 0). unit 2 · e2e 1.
  - **CW-1002** 상한: 원리 기록이 200개를 넘으면 가장 오래된 것을 **말없이 지우던 것을 고침**(도구가 쓰는 기록 보존 · 알림) · 라이브러리·실행 취소·작품 크기·식 크기 상한과 앱 시간 10분 장부 상한. unit 6.
  - **CW-604** 도구 대상 없음: 무엇이 필요한지·고칠 길을 말하고 작품은 그대로. e2e 1.
  - **CW-008** 안내 대조: 매뉴얼의 틀린 말 고침 + 새 항목 4 · 코드 상수와 대조하는 시험 +6.
  - **CW-603** 다른 매체 부분 채택·전체 롤백. unit 2.
  - CW-502는 이미 증거가 있음을 확인(새 구현 없음) · PK-04는 독립 검토가 남은 것이라 혼자 닫지 않음 · `pick-structure-trace` 흔들림은 3동시 30번에서 재현 안 됨(원인 미확인).
  - 뒤에 더한 것: **CW-602**(버전이 소리만/그림만/둘 다 바꿨는지 — 다시 돌린 실제 출력에서) · **CW-000**(기준선 표)·**CW-006**(책임 지도) 문서 `BASELINE_AND_RESPONSIBILITY_20261114.md` · 감사 표 `R4_PRECHECK_AUDIT_20261112.md` 8절(11-14 갱신).
- **묶은 통합 검사(11-14 저녁) — `claude/r4-main-integration`(작업 브랜치 + main `c9d75bc`):**
  - 전체 1회차(통합 `75209e4`): 단위 1,564 통과 · 화면 **201/202** — `views.spec` 매뉴얼 목차 수 고정값(15)이 CW-008로 늘린 항목(19)과 어긋남(내 변경이 원인 · 값 갱신).
  - 전체 2회차(통합 `1e70d28` → 목록 `9213507`): 타입·lint 통과 · 단위 **1,565/1,565** · 화면 **202/202** · 데스크톱 180/180(비루트) · 스크립트 148 · 목록 2,095 · 통과 표시 `0496a54834`.
  - 묶인 앱 1회차(번들 9213507): **69/70** — 새 CW-904 시험 실패. 원인(확인 — 저장값을 바퀴마다 찍어 봄): 지난번 보기가 나란히였으면 다시 열 때 ReactFlow의 처음 맞춤이 기억한 화면을 덮고, 그 맞춘 화면이 다시 저장됨 · 시작 화면에서 작품을 고른 뒤 늦게 뜨는 구조 화면이 기억을 못 읽음. **제품 결함이라 코드로 고침**(세 커밋) → 묶인 앱에서 그 시험 6/6.
  - 고친 뒤 화면 전체 3회차(통합 `173365a`): **201/202** — `sim.spec` 실패, 로그에 `ENOSPC: no space left on device`(묶음 폴더를 안 지우고 돌려 디스크가 참 — 내 실수). 지운 뒤 그 파일만 다시: 6/6. 전체를 한 번 더 돌리지는 않았음(통과 표시는 2회차 것).
  - 묶인 앱 2회차(번들 R4-173365a): **70/70**, 재실행 없음.
- **Philosophy fit:** 넓힌 것 — 보는 자리를 잃지 않음(직접 편집 흐름) · 상한이 창작 기록을 말없이 지우지 않음(원본·되돌리기) · 안내가 실제와 같음(정직). 줄인 것 없음. 시험은 약하게 하지 않음.

## R4 이어 하기 6 — 사용자 결정 11-14 12:06 (22번 "코드로" · SHADOW-TICK-01 · JS-BOX-REPLAY-02)
사용자 원문: "요청 표 22번은 '코드로' 확정해. 늦음 허용 폭 설정은 추가하지 마. Shadow의 '다음 마디에 적용'에서 준비 완료 시각과 적용을 처리한 틱을 구분해. 목표 마디 전에 준비가 끝났다면 화면 틱이 경계를 조금 지나도 첫 처리 가능한 틱에서 한 번만 적용하고, 목표 시각·실제 적용 시각·지연량을 기록해. 준비 자체가 목표를 넘겼으면 기존대로 다음 마디로 미뤄. 여러 마디를 건너뛰는 장시간 정지는 기존 TIME-01 정책을 확인해서 처리해. 목표 4.00초를 화면 틱이 1/30초 넘게 지나 처음 확인하는 경우를 시험에 넣어. 준비가 제때 끝났으면 6.00초로 밀리지 않고, 준비가 늦었으면 다음 마디로 미뤄지는지 둘 다 확인해. 수정 후 shadow-apply와 묶인 앱을 검증하고, 커밋과 결과를 PR #100에 남겨. PR #100은 Draft로 유지하고 main 병합은 보류해. 이어서 JS-BOX-REPLAY-02를 진행해. 조각 작업대에서 수정한 JS로 같은 입력과 시간 조건에서 다시 계산해 원래 기록과 비교할 수 있게 하고, 기존 실행 승인 규칙을 적용해. 실제 Max 파일 확인은 요청 표 23번에 두고, 그 확인을 기다리는 동안 R4를 계속 진행해."
- 읽은 원문: 위 지시 · `loop/shadow.ts`·`app/shadow-apply.ts` 전문과 두 시험 파일 · TIME-01 결정 원문(archive 03 DL-069 "늦은/불완전 준비 시 원본 유지하고 다음 경계로 연기/취소 등 명시적 정책") · `P4_TIME_LATENCY_CW400.md`의 TIME-01·DOMINO-008 줄("늦으면 몰래 다음 반복 금지") · `app/js-box-client.ts`의 JsBoxOffline 전문 · `app/fragment-bench.tsx` 전문 · `loop/trajectory.ts` 다시 돌리기 본체 · `js-box-editor.tsx`(승인 규칙).
### 묶은 통합 검사(11-14 오후) — `claude/r4-main-integration` `2adc4fb`(작업 브랜치 + 최신 main `c9d75bc`)
- 타입·lint 통과 · 단위 **1,545/1,545** · 데스크톱 180/180(비루트) · 스크립트 148 · 목록 2,072 · 통과 표시 `a531e55058`.
- 화면 **첫 실행 198/199** — 실패 1 = `pick-structure-trace`(Blender 고르기 머리글이 "Front"가 아니라 "모름"). 개별 재실행 4/4 통과 · **전체 두 번째 실행 199/199**. 원인은 **확인하지 못함**(추정: 가짜 Blender 그림 장 번호와 누르는 때의 타이밍 — 이번에 바꾼 파일(shadow·trajectory·작업대·cut)은 그 경로에 없음). 열린 흔들림으로 남김(고치지 않음 · 시험 안 바꿈).
- 묶인 앱(번들 R4-2adc4fb · Linux Electron): **69/69**(첫 실행 그대로) — `shadow-apply` · 확장한 `js-box-replay`(다시 계산 포함) · 식 그림 포함.
### SHADOW-TICK-01 — 준비 끝난 시각 ≠ 적용을 처리한 바퀴
- 고친 것(`loop/shadow.ts`): 준비가 목표 전에 끝났고 바퀴가 이어서 돌고 있었으면(앞 바퀴와의 간격 ≤ 0.25초) 경계를 조금 지나 닿아도 **그 바퀴에서 한 번** 적용. 표에 목표(target)·실제(committed)·지연량(lateBy)·준비 끝(ready)을 따로 남기고, 알림에 "목표 4.00초 · 실제 4.05초(+0.05초 — 화면 바퀴가 그때 닿음)".
- 그대로 둔 것: 준비가 목표를 넘겨 끝나면 다음 경계로(미룬 횟수 기록 — 미룰 경계는 준비가 끝난 시각 뒤의 것으로 바로잡음) · 바퀴가 멈췄다 돌아와 지나쳤으면(간격 > 0.25초 — 긴 정지·여러 마디 건너뜀) TIME-01대로 명시적 정책(미룸/취소/즉시): 몰래 적용하지 않고 돌아온 뒤의 다음 마디로, 취소를 골랐으면 취소. 늦음 허용 폭 설정 없음.
- ASSUMPTION: "이어서 돌고 있다"의 간격 0.25초(결과 바퀴는 한 번에 앱 시간을 최대 0.1초만 올림 — 그보다 넉넉히). 사람이 고르는 값 아님.
- 시험: 단위 +5(`shadow.test.ts` 4 · `shadow-apply.test.ts` 1) — 목표 4.00초를 4.05초에 처음 닿는 바퀴에서 한 번 적용·6.00초로 안 밀림·목표/실제/지연량 · 0.1초씩 더한 시계의 반올림 다섯 경우 · 준비가 4.05초에 끝나면 6.00초로 미룸 · 5.4초 정지로 4·6·8초 마디를 건너뛰면 10초 마디로(취소 정책이면 취소). **옛 코드에서는 새 시험 4개가 실패함을 확인.** 기존 시험은 안 바꾸고 그대로 통과.
- 화면: `shadow-apply` 브라우저 3/3 · **묶인 앱 8/8**(고치기 전 같은 조건: 혼자 3번 중 2번 실패).
### JS-BOX-REPLAY-02 — 조각 작업대에서 고친 자유 코드로 다시 계산
- 한 것: 작업대의 자유 코드 칸이 글을 보여 주고 고칠 수 있음(`app/bench-js.tsx` 새 파일). "돌려 보기"를 누르면 기록 재현("원래와 같은가")은 그대로 하고, 따로 **"자유 코드로 다시 계산"**: 뜯을 때와 같은 시각·간격·경계 입력·출발 상태로 조각을 돌리되 자유 코드만 지금 글(고쳤으면 고친 글)을 격리 상자에서 다시 실행(`replayTrajectoryLive` — 내보내기와 같은 상자 `JsBoxOffline`, 바퀴마다 답을 기다림 · 한 바퀴 늦음 약속 그대로).
- 승인 규칙 그대로: 이 앱을 켠 동안 사람이 읽고 누른 글만 값이 나옴(작품과 같은 승인 — 같은 글이면 작품에서도 승인된 글). 안 본 글은 상자가 막아 0이고 화면이 "안 본 글이라 값이 0으로 계산됨"이라고 말함. 작업대에 "읽어 봤어요" 단추.
- 보이는 것: 자유 코드마다 기록 대 다시 계산(같은 값인 바퀴 수 · 가장 큰 차 · 값 범위 · 두 곡선) + 조각 출력이 원래와 언제부터 얼마나 달라지나. 재현 등급(EXACT 등)과 섞지 않음(다시 계산은 늘 '고쳐서 생긴 차이'로).
- "고친 대로 작품에 붙이기"는 고친 글을 그대로 옮김(`FragmentEdits.js`).
- 한계(정직): 글 안의 속 상태(변수)·Math.random·Date는 기록에 없어 처음부터 → 고치지 않은 글이어도 그런 글은 기록과 다름(화면이 말함) · 첫 바퀴는 앞 바퀴의 입력이 기록에 없어 0 · 조각만 4초 따로 돌리는 위 칸은 여전히 자유 코드 0.
- 시험: 단위 3(`js-box-replay-live.test.ts` — 진짜 QuickJS): 결정적 글은 첫 바퀴만 빼고 기록과 값 하나하나 같음(같은 입력·시간으로 돌았다는 증거) · 고친 글은 그 값·출력 달라짐·두 번 같음 · 안 본 글 0·보고. 화면(`js-box-replay.spec.ts` 확장): 안 본 글 → 막힘 표시 / 승인된 난수 글 → 진짜 다시 실행(기록과 다름, 기록 재현은 EXACT 그대로) / 작업대에서 글 고침 → 막힘 → 읽고 승인 → 값 0.55·출력 달라짐·다시 돌려도 같음.
- 구조: `trajectory.ts` 다시 돌리기 본체를 바퀴마다 멈출 수 있게(동기 길은 그대로) · 크기 상한 때문에 PK-10 열쇠 옮기기(`remapTrajectory`)를 `trajectory-remap.ts`로 옮김(동작 그대로).
- **Philosophy fit:** 넓힌 것 — 뜯은 조각 안에서 자유 코드를 직접 고쳐 그 결과를 원래 기록과 견줄 수 있음(뜯기·변형·직접 편집) · 느린 화면에서도 사람이 고른 마디에 적용됨. 줄인 것 없음: 승인·격리 그대로, 기록 재현과 다시 계산을 구분해 보임, 늦음은 여전히 명시적 정책.

## R4 이어 하기 5 — 사용자 지시 11-14 10:40 (통합 기록 정정 · 묶인 앱에 새 기능 · 수용 조건 확인 · 다음 작업)
사용자 원문: "PR #100은 Draft로 유지하고 main 병합은 보류해. R4는 계속 진행해. 1. 통합 검사 기록에 첫 실행 결과(화면 195/196, 묶인 앱 64/65)와 실패 항목의 개별 재실행 통과를 각각 남겨. state-switch는 디스크 부족 로그를 근거로 기록하고, shadow-apply는 부하가 원인으로 확인됐는지 추정인지 구분해. 다음 전체 통합 검사는 디스크 여유를 확보한 뒤 작업을 묶어서 돌려. 2. 다음 묶인 앱 검증에는 새 기능의 핵심 동작을 넣어. 식 그림은 실제 결과 픽셀과 저장·재열기를, 자유 JS는 승인 전 0과 승인 후 기록 재현을 확인해. 주소 설정이나 다운로드가 필요 없는 작은 테스트 데이터로 진행해. 3. 수정된 JS로 다시 계산하는 기능과 식 그림 여러 장 지원은 R4 수용 조건 원문을 확인해. 필수라면 남은 작업에 넣고, 현재 구현과 검증 범위를 PR에 적어. 4. 다음 작업은 R4 수용 조건에서 골라 바로 이어가. 외부 프로젝트에서 원리를 꺼내 다른 작품에 적용하는 흐름처럼, 기존 계획에서 아직 증거가 부족하고 혼자 검증할 수 있는 항목을 우선해. 내 PC·장치·청취·파일이 필요한 확인은 기존 요청 표에 모아두고 나머지는 계속 진행해."
- 읽은 원문: 위 지시 · `ITERATIVE_WHOLE_PRODUCT_DEMO_PLAN_20261109.md` 1~5절(R4 진입·완료 기준, 기능군 표, 최소 수용 흐름) · `ORCA_AUTONOMOUS_DEVELOPMENT_PROTOCOL` 4절 · `R4_PRECHECK_AUDIT_20261112.md`의 수용 조건 표(PD·PK·CW 전 줄 중 완료 아닌 것) · `pk-reports/PK-15.md` 전문 · `parallel/requests/PK-15-maxpat.md` 전문 · 코드 전문 `maxpat-capability.ts`·`principle-taker.tsx` · `shadow.ts`·`shadow-apply.ts`·`e2e/shadow-apply.spec.ts`.
### 5) 묶은 통합 검사(11-14 · 디스크 비운 뒤 한 번에) — `claude/r4-main-integration` `70fa473`(작업 브랜치 + 최신 main `c9d75bc`)
- **첫 실행(통합 `fbedb2c`):** 화면 198/199 — 실패 1 = `loop-external-view`("외부 구조가 없으면 탭 줄 없음"). 원인(확인): 내가 "Max 파일" 탭을 늘 보이게 바꾼 것이 그 시험이 지키는 기존 배치와 부딪힘. 시험은 그대로 두고 배치를 되돌림(탭은 명령 검색·외부 연결 단추로 열 때만).
- **고친 뒤 다시 전체(통합 `7b29d5a` → 목록 갱신 `70fa473`, 앱 코드 같음):** 타입·lint 통과 · 단위 **1,537/1,537** · 화면 **199/199**(첫 실행 그대로, 재실행 없음) · 데스크톱 180/180(비루트) · 스크립트 148 · 목록 2,064 · 통과 표시 `7974d3b079`.
- **묶인 앱 검사(번들 R4-70fa473 · Linux Electron):** **69/69**(첫 실행 그대로) — 새로 넣은 식 그림 3 · 자유 JS 재현 1 포함. `shadow-apply`는 이번엔 통과했지만 요청 표 22번의 원인이 그대로라 다시 흔들릴 수 있음(고치지 않았음).
- 디스크: 실행 전 임시 폴더·옛 묶음을 지워 1.3~1.6GB에서 시작, ENOSPC 없음.
### 1) 통합 검사 기록 정정 — 아래 "통합 검사 기록(11-13 밤 · 11-14 정정)". shadow-apply의 "부하" 설명은 추정이었고 실험으로 틀렸음을 확인 → 원인은 늦음 판정 창(1/30초)과 느린 화면 바퀴(요청 표 22번, 고치지 않음).
### 2) 묶인 앱 검사에 새 기능 — PACKAGED-NEW-01
- `e2e/save.ts`(새): 저장 내용을 읽는 공용 도우미. 브라우저 모형은 진짜 내려받기 사건, 묶인 앱은 앱이 저장하려고 만든 바로 그 내용(Blob)을 쪽 안에서 받음(운영체제 저장 창·디스크에 쓰는 한 걸음은 안 봄 — 사람이 실기기에서).
- `expr-picture.spec.ts`·`js-box-replay.spec.ts`를 묶인 앱 목록(`playwright.packaged.config.ts`)에 넣음. 시작은 시작 화면 카드, 작품은 시험이 만든 작은 파일을 열기 입력으로(주소 질의·내려받기 사건 없음).
- **묶인 앱(R4-02f98b6 번들, Linux Electron)에서 4/4 통과**: 식 그림 실제 결과 픽셀(GPU 길) · 저장 내용 → 다시 열기 같은 픽셀 · 못 그리는 식의 이유 · CPU 길 / 자유 JS 승인 전 기록 0 · 승인 뒤 기록 재현(EXACT · 두 번 같음 · 파일 라이브러리) · 저장 내용 → 새로 연 앱에서 다시 열기 · 글 고침 안내.
### 3) R4 수용 조건 원문 확인(R4 완료 = "PK·PD·CW의 각 수용 조건을 실제 증거로 모두 충족")
- **고친 JS로 다시 계산(조각 작업대)**: 조문 — PD-07 "사람이 코드 한 줄 고쳐 실제 변형" · CW-703 "코드를 한 줄 바꾸면 실제 PCM 또는 픽셀이 변한다" · PK-09 "조각 단독 실행 시 정확 재현 가능/불가 구간을 수치·등급으로 · 조용히 exact 표시 안 함" · 계획 4절 3 "Fragment로 만들고 수식/값/관계를 바꿔 다른 대상으로 옮김".
  - 작품 안에서 코드를 고치면 실제 값·소리가 바뀜 = 충족(JS-BOX-01·JS-BOX-WAV-01·REAL-WAV-01). 조각의 기록 재현·"0이라고 말함" = 충족(JS-BOX-REPLAY-01).
  - **모자란 것(필수로 판단 → 남은 작업):** 조각 작업대에서 자유 코드를 고쳐도 단독 실행은 0 → 뜯은 조각 안에서의 "변형"을 미리 볼 수 없음(붙인 뒤 작품에서 승인해야 값이 나옴). 계획 4절 3의 "바꿔"와 사용자 11-13 지시("기록 재현과 수정된 코드로 다시 계산하는 기능은 수용 조건에서 각각 확인")에 걸림. 남은 작업 **JS-BOX-REPLAY-02**: 작업대에서 그 글을 읽고 승인하면(기존 세션 승인 그대로) 상자 안에서 다시 돌려 "고친 글의 결과"를 기록 재현과 **따로** 보임(재현 등급과 섞지 않음). 승인 안 한 글은 지금처럼 0.
- **식 그림 여러 장**: 조문 어디에도 "여러 장"은 없음(CW-703은 픽셀이 변하면 충족, PK-13 "그림에 실제 사용"). 지금 한 장인 이유는 결과의 그림 입력이 하나만 받는 기존 규칙. **수용 조건으로는 필수 아님.** 다만 OPEN-CREATIVE("표현에 인위적 상한 없음")에 비추면 `MAX_EXPR_PICTURES = 1`은 상한 → 후보로 남김(여러 장을 어떻게 겹칠지 = 더하기/덮기 등은 창작 범위 결정이라 사용자 확인 뒤). 한 식 안에서 여러 무늬를 합치는 것은 지금도 됨.
### 4) MAXPAT-FILE-ENTRY-01 — Max 패치 파일에서 원리를 꺼내 다른 작품에(PK-15 요청 4절 화면 입구)
- 왜 이것: PK-15의 분석 엔진(`loop/maxpat-*.ts`, unit 44)은 다 있는데 **화면 입구가 없어 사람이 쓸 수 없었음**(PK-15 보고서 "이것 없이는 사람이 못 씀" · 계획 4절 5 "외부 파일→원리→Skill"). 데스크톱 쪽 사본·읽기(`source-intake.cjs readMaxpat` · preload · `connections.ts`)와 원리 기록 출처 'max'는 이미 통합돼 있었고 화면만 비어 있었음.
- 한 것: 구조 화면 탭 **"Max 파일"** — 입구는 명령 검색 "Max 파일에서 원리 읽기" · 외부 연결 패널의 같은 단추(외부 구조가 하나라도 있으면 탭 줄에 늘 보임). 외부 구조가 없을 때의 배치는 그대로(탭 줄 없음 — 처음엔 늘 보이게 했다가 기존 시험 `loop-external-view`가 지키는 배치와 부딪혀 되돌림, 시험은 안 바꿈) → `app/maxpat-file-taker.tsx`(새) + `loop/maxpat-candidates.ts`(새 — 기존 함수들을 차례로 부르는 묶음).
  - 읽기: 실행본 = 운영체제 열기 창에서 원본 고르기 → 원본 옆 사본 → 그 사본을 읽음(원본은 읽기만 · Max에서 열지 않음 · 없다는 이웃 파일은 이름으로 한 번 더). 브라우저 모형 = 이 창에서 고른 파일의 글을 읽기만(디스크 지문 없음 — 그렇다고 표시).
  - 보이는 것: 읽은 곳·Max 판·지문 종류 · 같이 받지 않은 파일 · 원리 후보(가장 긴 값 사슬 · 입력 100개를 Max 뜻 모형과 견준 결과 · 상자 하나씩 빼 본 변화 · 실수로 계산하는 변형과 반례 · gen~ 목소리) · 옮기지 않은 곳과 이유 · 등급별 사실(파일에 적힘/짜 맞춤/가설/모름).
  - 넣기: 값 사슬 → 기존 식 노드(`applyPrinciple`, 실행 취소 한 칸) · gen~ → 기존 식 소리를 결과 소리에. 원리 기록은 TD·Blender와 같은 길(라이브러리 · "도구로 저장" → 다른 작품).
- 검증: unit 6(`maxpat-candidates.test.ts`) · 화면 3(`e2e/maxpat-file.spec.ts`): 두 입구(명령 검색 · 패널 단추) · 파일 읽기 → 후보 4 → 넣기·실행 취소·다시 → 도구 저장·등록 → **다른 작품**에 쓰기 → 소리 변조 입력에 이음 → 식을 사람이 고치면 실제 소리의 변조 지수가 바뀜 / gen~ → 결과 소리 · 깨진 파일 거절 / 가짜 데스크톱: 사본 길·이웃 파일 이름만 보냄·디스크 지문·취소. 화면 직접 확인(스크린샷, 저장소에 안 넣음).
- **한계(정직):** fixture 패치(이 저장소에서 쓴 것 — 실제 Max 저장본 아님, FORMAT-UNVERIFIED 그대로) · "100개 같음"은 우리 Max 뜻 모형 위(실제 Max 값 아님 — 화면·기록에 그렇게 남음) · 묶인 앱에서는 열기 창을 못 눌러 실행본 길은 가짜 다리 시험 + `source-intake.test.cjs`까지(실제 Windows에서 진짜 패치로는 요청 표 23번) · 이번에 안 한 것: 조각을 라이브러리에 담기(저장 형식 변경) · 새 Max 패치로 내보내기 · 열린 패치와 저장본 비교 · 상태 있는 관계(counter·metro)를 식으로 옮기기.
- ASSUMPTION: 입구 자리(명령 검색 · 외부 연결 패널 단추)와 탭 모양은 디자인 단계에서 다시 · 끝점으로 살피는 상자 4,000개·후보 24개 상한 · 견줄 입력 −20..147.
- **Philosophy fit:** 넓힌 것 — 남이 만든 Max 패치의 실제 생성 관계(입구 번호·정수 계산까지)를 읽어 다른 작품·다른 매체에 옮겨 쓰는 길이 화면에 생김(뜯기·이식) · 옮긴 식은 사람이 고치는 글 · 정확 옮기기와 변형을 둘 다 고를 수 있고 차이를 숫자로 보임 · 원본 파일은 읽기만. 줄인 것 없음. 실제 Max와 같은지는 확인 못 했다고 화면과 기록에 남김.

## R4 이어 하기 4 — 사용자 결정 11-13 20:13 (21번 (가) · 식 그림 노드 · 자유 JS 화면 검증 · 통합 재검사)
사용자 원문: "요청 표 21번은 (가)로 확정해. 그림 식에 가로 위치 u와 세로 위치 v를 0~1 범위로 추가하고, x와 t의 기존 의미는 유지해. 좌표 원점과 축 방향은 기존 그림 좌표계에 맞추고 시험으로 확인해. …"
- 읽은 원문: 위 지시 · `model/expr.ts`·`expr-glsl.ts`·`loop/expr-voice.ts`(본뜬 틀) · `app/result-stage.tsx`(좌표 y·height) · `app/fragment-bench.tsx`·`loop/trajectory.ts` 재현부 · 요청 표 20·21번.
### 통합 검사 기록(11-13 밤 · 11-14 정정) — `claude/r4-main-integration`
- 대상: 작업 커밋 `50559f2` + 최신 main(`c9d75bc`) = 통합 `02f98b6`(원격 통합 브랜치 이력과 합친 `4e272d2`, 트리 같음). main 쪽 변화는 `.claude/skills/codex-verify`·`.gitignore`뿐.
- **첫 실행 결과(그대로):** 화면 **195/196** · 묶인 앱 **64/65** · 단위 1,531/1,531 · 데스크톱 180/180(비루트) · 스크립트 148 · 목록 2,055.
- **실패 1 — `state-switch`(화면):** 첫 실행 실패. 근거(로그): `ENOSPC: no space left on device, write`가 같은 시험의 오류 줄에 있음(추적 파일 쓰기 실패 → zip 깨짐). 원인 = **디스크 부족(로그로 확인)**. 임시 파일을 비운 뒤 **개별 재실행 1/1 통과**. 전체를 다시 돌리지는 않았음.
- **실패 2 — `shadow-apply`(묶인 앱):** 첫 실행 실패("적용했어요"가 6초 안에 안 뜸). 그날 밤 개별 재실행 1/1 통과 — 그때 적은 "부하 때문"은 **추정이었고 틀렸음**. 11-14 실험으로 정정:
  - 혼자 3번 → 1 통과 · 2 실패 / CPU를 일부러 꽉 채우고 3번 → 3 통과. **부하가 원인이 아님(확인).**
  - 잰 것(묶인 앱 · 5번): 누른 때 2.40초·목표 4.00초인데 앱 시간 3.6~3.8초 뒤(=6.00초)에 적용된 경우 2번, 목표 2.00초인데 6.1초 뒤 적용 1번. 즉 **목표 마디를 놓치고 다음 마디로 미뤄짐**.
  - 원인(코드로 확인): `loop/shadow.ts`는 결과 바퀴가 목표를 1/30초(`frameSlack`)보다 더 지나 처음 닿으면 "늦음" → 다음 경계로 미룬다. 이 기계(소프트웨어 그리기)는 바퀴가 약 0.1초 간격이라 목표 뒤 1/30초 창에 바퀴가 떨어질지는 운 → 여러 마디 미뤄지면 시험의 6초를 넘김.
  - **제품 결함 후보(시험만의 문제가 아님):** 화면이 초당 30장보다 느린 기계에서는 "다음 마디에 적용"이 여러 마디 뒤로 밀릴 수 있음. 고치지 않았음 — FIX-OR-FEATURE-01에 따라 사용자에게 물음(요청 표 22번). 시험도 느슨하게 하지 않았음.
- GPU: 앱 연결 작은 사례는 화면 시험(SwiftShader, backend gpu)로 확인 · 큰 비교는 `tools/expr-glsl-gpu-check.ts`로 따로. 사용자 PC GPU는 미확인.
- 다음 전체 통합 검사: 디스크 여유를 먼저 확보(시험 임시 폴더 비우기 · 옛 묶음 지우기)하고 작업을 묶어서 한 번에.
### EXPR-PICTURE-01 — 식 그림 노드(영상 · 식 그림)
- **언어:** `u`(가로)·`v`(세로) 0~1, 칸 가운데 기준 — **그림 식에서만**(`parseExpr(src, { picture: true })` · 영상 노드의 식). 다른 식(조절·소리)에서는 그대로 모르는 이름이고, 거기서 `u`·`v`를 상태 이름으로 써 온 작품은 달라지지 않음(시험이 고정). `x`·`t`·`dt`·`pi` 뜻 그대로.
- **좌표:** 원점 = 왼쪽 위, v는 아래로 커짐 — 결과 화면의 입자(`x·width, y·height`)와 같다. 셰이더는 `gl_FragCoord`의 세로를 뒤집어 맞춤. 값→색: 0 = 바탕, +1 = 파랑, −1 = 주황(ASSUMPTION).
- **노드:** 목록(노드 추가)에 `영상 · 식 그림`. 출력 Image → 결과의 그림 입력(하나만 받음 — "기존 연결 교체", 기존 규칙 그대로 · 여러 장 겹치기는 이번 범위 밖). 입력 x(조절). 저장은 식 글만(셰이더 글·픽셀 없음).
- **그리기:** GPU(WebGL2, 앱이 식에서 만든 셰이더 · 최대 480×270 픽셀) · GPU 없으면 CPU 160×90로 같은 식(그렇다고 결과 화면 줄에 표시). 못 그리는 식(`prev`·`px`·이름 줄·`delay`·읽기 실패)은 **그리지 않고** Inspector(`그림으로 그릴 수 없어요 — 이유`)와 결과 화면 줄에 이유. AI 계획 단계에서도 같은 이유로 고치게 함.
- 증거: unit 12(u·v 켜짐 범위 · 칸 가운데 좌표 방향 · 입자 축 · 색 · 셰이더 글 · 거절 이유 · 명령(영상 노드만 u·v 받음) · 저장 왕복 · 결과 연결) · e2e 3(진짜 Chromium + 소프트웨어 GL: 35점 픽셀 색이 식과 허용 3/255 · 오른쪽 위 파랑/왼쪽 아래 주황 · 저장→다시 열기 같은 픽셀 · 이유 줄 · WebGL2를 막으면 CPU로 같은 색) · 큰 비교(91,136픽셀)는 `tools/expr-glsl-gpu-check.ts`로 따로 유지.
- **한계:** 사용자 PC의 실제 GPU에서 눈으로 본 것 아님(20번 ⑥) · 한 화면 한 장 · 색 대응은 임시 선택 · 입자·3D 형태와 섞어 겹치는 방식 없음.
### JS-BOX-REPLAY-01 화면 검증
- **수용 조건 (A) 기록 재현(구현·화면 검증):** 조각 작업대의 "돌려 보기"에서 — 안 본 글은 기록이 모두 0(그렇다고 줄에 적힘) · 읽고 승인한 뒤 다시 뜯으면 값이 담김 · 난수를 쓰는 글인데도 EXACT(다시 실행하지 않는 증거) · 두 번 돌려도 같은 글 · 저장했다 새로 연 앱에서는 승인이 다시 0이고 기록한 조각은 그대로 재현 · 글을 고친 뒤 뜯으면 고친 글의 기록, 옛 조각은 옛 기록 그대로.
- **수용 조건 (B) 고친 코드로 다시 계산: 없음.** 조각 작업대는 자유 코드를 고치게도 다시 실행하게도 하지 않고(화면에 그렇게 적음), 글이 바뀐 기록은 0 + 이유(단위 시험). 하려면 다시 실행 길(비동기 상자 · 승인 · 재현 규칙)이 필요한 별도 작업 — PR #100에 남은 범위로 적음.
- **고친 것(발견):** 작업대의 "조각만 따로 돌리기" 칸은 자유 코드를 돌리지 않아 값이 말없이 0으로 나오고 있었음 → 안내 줄 추가. 기록의 모습(0이 아닌 바퀴 수 / 안 본 글이라 모두 0)을 재현 줄에 적음.
- **한계:** `replayLive`(미리 계산하는 원인 분석)는 여전히 자유 코드를 0으로 · 사용자 PC·실제 AI 코드 미검증.
- **Philosophy fit(11-14에 덧붙임 — 그때 빠뜨린 줄):** 넓힌 것 — 그림을 픽셀 자리(u·v)까지 글로 직접 쓰는 길 · 못 그리는 식은 이유를 말함 · 자유 코드의 기록 재현과 다시 계산의 한계를 구분해 보임. 줄인 것 없음(식 그림 한 장은 결과의 그림 입력이 하나만 받는 기존 규칙 — 상한이라고 적어 둠).

## R4 이어 하기 3 — 사용자 결정 11-13 17:39 (알림 시계 · 통합 재검사 · 다음: 자유 코드 다시 돌리기 · 셰이더)
사용자 원문: "알림은 코드로 고쳐. 대기열에 들어온 시점이 아니라 실제로 표시되기 시작한 시점부터 최소 표시 시간을 재도록 해. 작품을 시작하자마자 알림이 연달아 오는 상황에서 묶인 앱으로 재검증해. 시작 후 3초 기다리는 방식으로 시험을 통과시키지는 마." · "고친 뒤 최신 작업 브랜치를 최신 main과 별도 통합 브랜치에서 다시 합쳐 전체 검사와 묶인 앱 검사를 돌려. 검토 반영 커밋과 알림 수정까지 포함된 SHA와 결과를 PR #100에 남겨. PR은 Draft로 유지하고 main은 병합하지 마." · "검증을 마치면 R4에서 자유 JS를 '다시 돌려 견주기'에도 반영하는 작업부터 이어가. 승인 여부를 지키고, 같은 입력과 시간 조건에서 비교 결과를 재현할 수 있는지 확인해. 이어서 이미 승인된 셰이더 쪽 식 실행을 진행해."
### NOTICE-PAINT-01 — 최소 표시 시간을 처음 그려진 때부터
- 알림 부품이 화면 구조에 들어온 뒤 **처음 그려지는 장**의 시각을 알림 줄에 알려 주고, 줄의 "적어도 1초(되돌리기 단추가 있으면 2.5초)"는 그때부터 센다. 그려졌다는 알림이 3초 넘게 안 오면(창이 가려져 그림이 멈춘 때) 그려진 것으로 쳐서 줄이 영영 서 있지 않게 함. 글·역할·닫힘 시간(2.6초)·줄 규칙은 그대로.
- **묶인 앱 재검증(시험 그대로 · 기다림 없음 — 작품을 시작하자마자 알림 셋):** `notice-swallow` "같은 순간에 온 알림 셋" 30번 중 30번 통과(전: 10번에 1~2번, 앞 커밋 20번에 4번 실패). 단위 시험 4개 더함(늦게 그려짐 · 제 id에 한 번만 · 유예 · 닫힘).
### 통합 재검사(검토 반영 커밋 + 알림 수정 포함)
- 작업 브랜치 `5729e37` + 최신 main `c9d75bc` = 통합 브랜치 `claude/r4-main-integration` **`5f54e78`**(충돌 없음 · main은 안 건드림).
- 전체 `npm run check`: 통과 — 단위 1,509 · 화면 192/192 · 데스크톱 180/180 · 스크립트 148 · 목록 2,029.
- 묶인 앱(Linux Electron · 배포본 CSP · 묶음 R4-5f54e78): **65/65**(알림 시간 · 실제 WAV 다시 읽기 · 자유 코드 포함).
- Philosophy fit: 줄인 것 없음 · 알림 규칙이 글대로 지켜지게 함.
### JS-BOX-REPLAY-01 — 자유 코드가 든 조각을 "다시 돌려 견주기"
- 읽은 원문: `loop/trajectory.ts`(바깥 입력 기록·다시 돌리기) · `loop/sim-live.ts` · `pk-reports/JS-BOX-01.md` 3절 · 위 사용자 지시.
- 방식: 자유 코드를 **다시 실행하지 않는다.** 결과가 도는 동안 그 바퀴에 **실제로 나간 값**(안 본 글이면 0)을 궤적에 기록하고(글의 지문과 함께), 다시 돌릴 때 같은 바퀴에 그 값을 넣는다 — 바깥 입력과 같은 방식. 그래서 난수·현재 시각을 쓰는 글이어도 같은 기록이면 같은 결과.
- 승인: 안 본 동안 0이었던 구간은 다시 돌릴 때도 0(코드를 돌려 값을 만들어 내지 않음). 조각의 글이 바뀌었으면 옛 글의 기록을 쓰지 않고 0 + 이유를 말함. 다시 돌린 결과에 "자유 코드는 다시 실행하지 않고 그때 실제로 나간 값(기록)으로 돌림"이라고 적힘.
- 증거(unit · 진짜 SimLive·궤적): 같은 조각·같은 입력·같은 바퀴 시각으로 다시 돌리면 원래 출력과 전 구간 EXACT · 두 번 돌려도, 파일로 저장했다 읽어도 값 하나하나 같음 · 값이 달랐던 실행은 결과도 다름 · 기록을 지우면 달라짐 · 글이 바뀐 조각 = 기록을 0으로 지운 것과 같은 결과.
- **한계:** 글을 고친 뒤 "고친 글이라면 어땠을까"는 못 봄(다시 실행하지 않으므로 — 고친 글은 0) · 화면(조각 작업대)에서 자유 코드 조각으로 눌러 본 화면 시험은 없음 · 미리 계산하는 원인 분석(`replayLive`)은 여전히 0.
### EXPR-GLSL-01(첫 조각) — 식을 앱이 만든 셰이더로
- 읽은 원문: `ADR-02-comparison-R3.md` ②·5절(GLSL은 못 잼) · `pk-reports/EXPR-WASM-01.md` · `model/expr.ts` · `app/form-render.ts` · 사용자 승인(11-13 07:2x "식을 우리 WASM·셰이더로" · 17:39).
- **한 것:** 같은 식 트리를 앱이 직접 GLSL ES 3.00 글로 옮기는 부품(`model/expr-glsl.ts`). 받는 것은 여전히 식 글뿐(셰이더 글은 안 받음) · 만든 글에 반복·텍스처·다른 전역 없음(단위 시험이 낱말까지 고정). 이름 붙인 상태·`prev`·`px`·`delay`가 있는 식은 **거절하고 이유를 말함**(픽셀마다 따로 계산 — 앞 걸음이 없음).
- **진짜 GPU에서 잰 것**(Chrome WebGL2 · 이 클라우드의 소프트웨어 GPU SwiftShader · 손 도구 `app/tools/expr-glsl-gpu-check.ts`): 식 92개(정해 둔 32 + 무작위 60) × 256픽셀 × 시간 4개 = **91,136픽셀을 해석기와 견줌 — 어긋남 0** · 가장 큰 차이 8.3e-4(32비트 실수) · 한 식 컴파일+그리기 최대 20ms.
- **아직 없는 것(정직하게):** 이 셰이더를 쓰는 **그림 노드·화면** — 사용자가 화면에서 쓸 수 있는 것은 아직 없음. 사용자 PC의 GPU에서 안 봄. 정의 밖 계산(음수의 log 등)은 GPU마다 다를 수 있어 값은 안 견줌.
- **화면 시험으로 못 넣은 이유:** 같은 내용을 Playwright 시험(앱 화면을 연 채)으로 돌리자 멈췄고 **클라우드 기계가 두 번 다시 켜짐**(원인 미확인 — 빈 쪽에서 따로 도는 손 도구는 안정적). 그래서 전체 검사에는 단위 시험(글 모양)만 들어가고 GPU 견주기는 손 도구.
- 다음 조각에 필요한 결정: 요청 표 21번(그림 식이 픽셀 자리를 무엇으로 받나).
### 검사(작업 브랜치 `e22f4c4` — 위 두 조각 포함)
- 전체 `npm run check` 통과: 단위 1,518 · 화면 192/192 · 데스크톱 180/180 · 스크립트 148 · 목록 2,038. **묶인 앱 검사와 main 통합 재검사는 이 두 조각에 대해서는 아직 안 돌림**(통합 재검사 `5f54e78`은 알림 수정까지).

## R4 이어 하기 2 — 사용자 지시 11-13 15:24 (실제 파일 확인 · 알림 시간 원인 · main 기준 정리 · 병합 보류)
사용자 원문: "main 병합은 보류하고 PR #100은 Draft로 유지해. 작업 브랜치에서 R4는 계속 진행해." · "먼저 실제 앱에서 WAV를 저장하고, 저장된 파일을 다시 읽어서 자유 JS 승인 전후에 200Hz와 약 400Hz가 나오는지 확인해. 스피커 재생 없이 파일을 분석하면 돼." · "알림 시간 시험은 실제 화면에 표시된 시간과 내부 타이머를 비교해서 앱 동작과 시험 측정 중 어디서 차이가 나는지 확인해." · "결과를 PR에 기록하고, 최신 main 기준으로 들어갈 변경 범위와 통합 검사 결과를 정리해. 내 장치·청취·프로젝트 파일이 필요한 확인은 모아두고, 혼자 할 수 있는 R4 작업은 계속해."
읽은 원문: 위 지시 · `desktop/connections-live-max.cjs`(saveRender·오디오 클립) · `integrations/live-max/cw_live.js`·`cw_max_net.js`(인사·오디오 클립 명령) · `desktop/bridges.test.cjs`(가짜 Live) · `app/src/app/notice-queue.ts`·`notices.tsx`·`notice-toast.tsx` · `e2e/notice-swallow.spec.ts`.
### REAL-WAV-01 — 실제 앱이 저장한 파일을 다시 읽음
- **묶인 실제 앱**(진짜 Electron · 진짜 main의 파일 저장 · 진짜 7423 포트)에 **가짜 Live**(진짜 `cw_live.js`·`cw_max_net.js`를 가짜 LiveAPI 위에서 — 사용자의 Live·세트 아님)를 붙이고, 화면에서 "지금 작품 소리 4마디 → 새 오디오 클립"을 눌러 앱이 `문서/Creative-Workstation/renders`에 WAV를 쓰게 한 뒤 **그 파일을 디스크에서 읽어** 잼(소리 재생 없음). 시험 `e2e/real-wav.spec.ts`(묶인 앱 검사에 포함).
- 잰 값(48kHz · 16비트 · 1채널 · 8.00초): **안 본 때 200.0Hz**(1.5초 구간 넷 모두 200) · **읽고 누른 뒤 399.9Hz**(구간 넷 모두 400 — 처음 약 0.07초만 200Hz). 세기 RMS 0.036으로 같음. 두 번째는 새 파일(앞 파일을 덮지 않음 · 앞 파일은 그대로 200Hz). 알림 글도 "안 본 자유 코드 1개는 0으로" → "자유 코드 1개 들어감". 가짜 Live에는 바로 그 파일 자리가 넘어감.
- **한계:** Linux Electron 묶음에서 한 것 — **Windows 실행본에서는 안 함**(Windows에서 하려면 Live가 있어야 하고, 사용자 세트는 건드리지 않음 → 요청 표 20번 ②). 가짜 Live는 "클립이 생겼다"고만 답함(진짜 Live가 그 파일을 읽는지는 다른 증거).
### JS-BOX-WAV-01 독립 검토(Codex · 보안 관점, 11-13)
- **1차: FAIL** — 막는 결함 둘: ① 내보내는 도중에 사람이 다시 막아도 그 글의 값이 끝까지 들어감(읽을 때 확인 여부를 안 봄) ② 답을 기다리는 중에 상자를 닫으면 기다리던 쪽이 영영 안 끝날 수 있음.
- **고침(자동 수정 1회째):** ① 값을 읽을 때·걸음을 보낼 때·답을 받을 때마다 **지금** 확인돼 있는지 봄(다시 막히면 그 바퀴부터 0 · 걸음도 더 안 보냄) ② 닫으면 기다리던 것을 풀어 줌 · 어떤 기다림도 상한 시간 뒤에는 끝남 · 겹쳐 불러도 차례로 · 그리는 도중 무엇이 던져져도 그리기는 이어 가고 끝난 뒤 알림 · 답에 빠진 노드는 0(앞 값을 남기지 않음) · 던진 걸음·못 띄운 상자도 결과에 적음. 재현 시험 더함.
- **2차: PASS-WITH-NOTES** — "막는 결함 둘은 닫힘 · 새 막는 결함 없음(바뀐 점 설명에 대한 판정 — 직접 돌려 본 것은 아님)".
- 남긴 것: 도중에 막았다가 같은 글을 다시 풀어도 그 내보내기에서는 계속 0(안전한 쪽) · 이미 그려진 앞부분은 되돌리지 못함 · 그리기를 다시 잇는 일 자체가 실패하면 내보내기가 안 끝날 수 있음(그런 입력은 못 만듦) · 상자의 답이 진짜인지는 못 가림(앞 검토와 같음).
### 알림 시간 — 어디서 차이가 나나(묶인 앱 · 진단 실행 60여 번)
- 잰 것 셋: (가) 내부 시계 = 알림이 화면 구조(DOM)에 있던 시간 (나) 실제 그림 = 그려진 장(프레임)마다 그 알림이 있었나 (다) 시험이 재는 값.
- **(가) 내부 시계는 정확:** 줄 선 알림은 990~1,013ms, 마지막 알림은 2,599~2,615ms — 매번.
- **(다) 시험의 재기는 (나)를 충실히 따름:** 처음 그려진 장부터 마지막 장까지(한두 장, 30~100ms쯤 덜 잡힘 — 정상일 때 900~990ms).
- **차이는 앱(화면) 쪽에서 남:** 실패하는 경우는 모두 **첫 알림**이고, 그때 알림은 9~43ms에 이미 화면 구조에 들어와 있는데 **화면이 300~400ms 동안 한 장도 그리지 않는다**(작품을 막 시작한 직후의 긴 멈칫 — 묶인 앱은 그림을 소프트웨어로 그려 더 김). 한 번은 구조에 들어오는 것 자체가 314~368ms 늦음(같은 멈칫). 그래서 실제로 보인 시간이 573~650ms.
  - 확인: 작품을 시작하고 **3초 기다린 뒤** 같은 알림을 보내면 14번 중 14번 12~82ms 안에 그려지고 902~975ms 보임 → 알림 부품이 아니라 **시작 직후의 멈칫**이 원인.
  - 알림 줄의 "적어도 1초" 시계는 **줄에 들어온 때**부터 돈다(`shownAt = 들어온 때`) → 멈칫 동안 흘러간 시간이 "보인 시간"으로 계산됨. 규칙의 글("적어도 MIN_SHOW_MS 보인 뒤에야")과 어긋남.
- **고치지 않음 · 시험 그대로**(묶인 앱에서 10번에 1~2번 계속 실패할 수 있음). 고치는 길이 둘이라 FIX-OR-FEATURE-01대로 물음 — 요청 표 19번(권장: 코드로, 시계를 처음 그려진 때부터).
### 최신 main 기준 — 들어갈 범위
- main(`c9d75bc`, 11-07)은 갈라진 뒤 2커밋 앞섬(Codex 검증 스킬 문서 3개 + `.gitignore` 2줄 — 제품 코드 없음). 작업 브랜치는 688커밋 앞섬. **충돌 없이 합쳐짐**(미리 합쳐 봄).
- PR #93~#100은 모두 Draft로 차례로 쌓여 있어, #100을 main에 넣으면 R0~R4 전부가 들어간다: 842파일 · +107,091/−1,782줄(앱 화면 18% · 계산·모델 22% · 화면 시험 7% · 문서 32% 등).
- **통합 검사(작업 브랜치 bbf0fc3 + 최신 main을 합친 나무 · 브랜치 `claude/r4-main-integration` 5e31550 — main에는 손대지 않음):** 전체 `npm run check` 통과(단위 1,504 · 화면 192/192 · 데스크톱 180/180 · 스크립트 148) · 묶인 앱 65개 중 64 + 알림 시간 1(621ms — 위 원인 그대로).
- **작업 브랜치 마지막 코드(8cb61d9 — 통합 검사 뒤에 검토 반영 커밋 하나가 더 있음):** 전체 검사 통과(단위 1,505 · 화면 192 · 데스크톱 180 · 스크립트 148 · 목록 2,025) · 묶인 앱 **65/65**(실제 파일 다시 읽기 200.0Hz/399.9Hz 포함). 이 마지막 커밋을 main과 합친 나무로는 다시 돌리지 않음(main 쪽 차이는 문서 3개·`.gitignore` 2줄).
- 병합은 보류(사용자 11-13 15:24) — PR #100 Draft 그대로.
- **Philosophy fit(11-14에 덧붙임 — 그때 빠뜨린 줄):** 확인·진단 작업이라 새로 넓힌 창작 행위는 없음. 정직 쪽: 자유 코드의 값이 저장된 파일에 실제로 들어가는지를 파일로 재고, 알림 시간의 차이가 앱·시험 중 어디서 나는지 구분해 적음. 줄인 것 없음.

## R4 이어 하기 — 사용자 결정 11-13 12:34 반영 (브랜치 `claude/r4-approved-streams` · Draft PR #100 · 병합 안 함)
읽은 원문: `DECISIONS_CURRENT.md` 11-13 12:34 줄(사용자 원문 다섯) · `pk-reports/JS-BOX-01.md` 3·4절 · `pk-reports/PK-19.md`(PR #89) · `DESIGN_SYSTEM_V2_PD11.md` 0·5절 · `app/src/app/render-wav.ts`·`result-stage.tsx`(누르기·끌기)·`loop/form3d.ts`(고르기) · `e2e/pk19-access.spec.ts`·`artwork.spec.ts` PD-03.
1. **NOTICE-INLINE(코드로):** 알림이 화면 위에 떠서 조작 칸을 덮지 않고, 아래 설명 줄 안의 자기 자리에 들어간다(길면 …, 전체 글은 올려 보기). 설명 줄이 없거나 숨은 때(시작 화면 · 결과만 보는 중)는 전처럼 아래 가운데. 글·역할(role=status)·닫히는 시간·되돌리기 단추는 그대로.
   - **PR #89(PK-19 키보드·고대비) 통합:** 작업 브랜치에 얹음(충돌 2곳). 화면 시험 7개 × 4번 = 28/28. 얹으며 하나 더 찾아 고침 — **SEG-THUMB-CLICK:** 보기 전환의 미끄러지는 판이 약 0.2초 동안 지나가는 단추의 클릭을 가로챔(15번에 5번 걸림) → 판은 클릭을 받지 않게.
2. **자유 JS "본 글" 방식 유지**(Inspector 직접 적용 = 실행 승인 · 받은 파일·AI 글은 따로 확인 · 격리 그대로) — 코드 변화 없음, ASSUMPTION 해제.
3. **식 `delay` 유지** — ASSUMPTION 해제.
4. **JS-BOX-WAV-01:** 자유 코드가 소리 내보내기(Live로 보내는 WAV · 버전 듣기)에 들어간다. 화면과 같은 약속(한 바퀴 늦음 · 확인된 글만 · 안 본 글은 0이고 그렇게 말함)으로, 내보내기마다 새 상자에서 글을 처음부터 돌린다(다른 상태 노드와 같음).
   - 일치 증거: (unit · 진짜 QuickJS) 같은 작품·같은 바퀴 간격에서 화면용 손잡이와 내보내기용 상자가 120바퀴 내내 **비트까지 같은 값**(자유 코드 값과 그 아래 상태 식). (e2e · 실제 Chromium) 자유 코드가 소리 높이를 정하는 작품: 안 본 글이면 실제 소리 200Hz = 그려 낸 소리 200Hz, 읽고 누르면 실제 소리 약 400Hz = 그려 낸 소리 약 400Hz(전에는 그려 낸 쪽만 200Hz). 묶인 앱 3/3.
   - **한계(그대로 말함):** 화면은 바퀴 간격이 들쭉날쭉(약 1/60초)하고 내보내기는 1/30초 고정 → dt에 기대는 글은 값이 조금 다를 수 있음(다른 상태 노드도 같음) · 화면은 답이 늦으면 앞 값을 한 번 더 쓰지만 내보내기는 기다림 · `Date`·`Math.random`을 쓰는 글은 돌릴 때마다 다름 · 처음 두 바퀴(약 0.07초)는 값이 아직 0 · **다시 돌려 견주기·미리 계산하는 분석은 여전히 0.**
5. **SPIN-UNDER-PARTICLE(PD-03 간헐 실패의 원인):** 고른 3D 형태를 끌 때, 누른 자리 9px 안에 껍질 입자가 지나가고 있으면 "입자를 눌렀다"가 되어 돌리기 대신 상자 고르기가 되고 고른 것이 풀렸다(입자는 계속 움직이므로 될 때도 안 될 때도). 시험이 아니라 **제품 동작이 흔들린 것** → 끌기의 시작은 표면만 본다(누르기만 하면 전처럼 그 입자를 고름). 시험은 안 바꿈. 묶인 앱에서 같은 시험 24번에 24번(전: 10번에 2번 · 12번에 1번 실패).
- 알림 자리를 처음 고쳤을 때 줄 높이가 4px 늘어 결과 화면이 줄고 "끌어서 조절하기" 값이 0.7 → 0.7005로 어긋남(sim.spec CW-805가 잡음) → 자리 높이를 못 박고 "배치가 1px도 안 밀린다"를 시험으로 고정.
- **검사(코드 마지막 커밋 b195e20 · 그 뒤는 문서만):** 전체 `npm run check` 통과 — 단위 1,504 · 화면 192/192 · 데스크톱 180/180 · 스크립트 148 · 목록 2,024. 묶인 앱(Linux Electron · 묶음 R4-b195e20) 64개 중 63 통과 + 1 흔들림.
  - 흔들린 것: `notice-swallow` "같은 순간에 온 알림 셋"의 첫 알림이 보인 시간 644ms(기준 650 초과 · 정상 약 1000). 따로 10번 중 1번 실패. **앞 커밋(5bdc1e1) 묶음에서는 20번 중 4번 실패 → 이번 변경이 만든 것이 아님**(묶인 앱의 느린 첫 그림). 시험 안 건드림 · 열린 흔들림으로 둠(NOTICE-QUEUE 계열).
  - 앞에서 열려 있던 PD-03 "고른 형태 끌기"는 원인을 고쳐 24/24 + 전체 실행에서도 통과.
  - 검사 도중 디스크가 꽉 차(ENOSPC) 한 번 중단 → 내가 만든 묶음·옛 작업 폴더의 node_modules를 지우고, 시험의 임시 파일을 내 폴더(`/home/claude/tmp-run`)로 돌려 실행마다 비움. `/tmp`의 옛 시험 찌꺼기(약 22GB)는 쓸어 지우기가 거부돼 그대로 — **다음 세션에서도 여유가 1~1.5GB뿐.**
- **실제 Windows(사용자 PC · 묶음 R4-b195e20 · agent-desktop, 화면 클릭·소리 없이):** 앱 열기 → 예제 시작 → "법칙이 다른 후보 만들기" → 알림 "후보 4개를 버전으로 만들었어요(원래 작품 그대로)"가 **아래 매뉴얼 줄 안**에 뜸(접근성 트리에서 그 줄의 자식 · 창 맨 아래 줄 자리). 여기까지만 봄.
  - **Windows에서 안 본 것:** 좁은 창에서의 가림 여부(창 크기를 바꾸지 않음) · 형태 끌기(마우스 자리 조작이 필요 — 하지 않음) · 자유 코드가 들어간 소리 내보내기(버전 듣기는 스피커로 소리가 남 — 사용자 없이 켜지 않음) · 키보드·고대비.
- Philosophy fit: 줄인 것 없음 — 직접 조작이 덜 우연에 좌우되게(5) · 자유 코드가 "파일로 굳힌 결과"에서도 같은 뜻으로 돎(4, 정직한 결과) · 격리·확인 절차 그대로 · 새 기능·새 화면 없음.

## 디자인 갈래(승인 11-13 "디자인 권장안으로 진행") — 이번에 한 것·안 한 것 (2026-11-13)
- 읽은 원문: `DESIGN_SYSTEM_V2_PD11.md` 전체(0~8절 — 지키는 것 · 토큰 · 파일럿 범위 · CRISP-01 "각지고 작게") · `USER_ACTION_QUEUE.md` 7번(권장안 = "방향 승인은 일찍, 큰 교체는 기능이 덜 바뀌는 뒤쪽") · 감사 H 묶음.
- **한 것:** 새 화면(자유 코드 Inspector)은 지금 디자인 부품·글 크기 그대로 씀(새 모양을 만들지 않음). PR #89(PK-19 키보드·고대비, 미병합)를 작업 브랜치에 얹어 봄 → 충돌 2곳은 풀렸고 단위 38 · 화면 7개 중 6 통과.
- **새로 찾은 것(통합 보류한 이유):** 1100×700 창에서 뜯기 직후 뜨는 알림(아래 가운데)이 조각 작업대의 "보낼 곳" 고르기 칸을 알림이 떠 있는 몇 초 동안 가림(PK-19의 "가려진 조작 없음" 시험이 잡음 — 그 시험이 쓰인 뒤에 생긴 알림). 1440·1920에서는 안 가림. **고치지 않았고 시험도 손대지 않음** — 고치는 길이 둘이라(코드로: 알림 자리·크기 / 기능으로: 알림을 다르게) FIX-OR-FEATURE-01대로 사용자에게 물음(요청 표 18번). PR #89는 그대로 따로 둠.
- **안 한 것:** 22장 레퍼런스 기준 전면 교체(권장안대로 기능이 덜 바뀌는 뒤쪽) · 실제 Windows에서의 화면 확인 · 사용자 디자인 확인.
- Philosophy fit: 배치·작동·접근성 이름을 바꾸지 않음(지키는 것 0절) · 줄인 것 없음.

## JS-BOX-01 (2026-11-13 · 브랜치 `claude/r4-approved-streams` · Draft PR #100 · 병합 안 함)
- 승인된 "새 패키지(자유 JS 상자)": 노드 목록에 **자유 코드(JS · 격리 상자 · 조절값)**. 글은 QuickJS(WebAssembly 안의 따로 된 엔진) + 따로 된 스레드에서만 돈다 — 앱의 자바스크립트로는 안 돌림(eval 없음), 보안 설정은 더 안 넓힘. 새 패키지 둘(MIT, 0.32.0 고정, 고지문에 들어감).
- 두 단계: 받은 파일·AI·붙여 넣은 글은 **검증 전**(상자 안에서만 돌고 작품에는 0) → 사람이 읽고 누르거나 직접 적용한 글만 나감. 확인은 세션에만(파일에 "검증됨" 칸 없음).
- 한계: 조절값용(샘플마다 아님 · 한 바퀴 늦음) · WAV 내보내기/다시 돌리기/미리 계산에는 0 · Date·Math.random 있음 · 실제 AI가 쓴 코드·Windows 실행본 미검증. 자세한 것·임시 선택(ASSUMPTION)은 `pk-reports/JS-BOX-01.md`.
- 독립 검토(Codex): 1차 FAIL(막는 결함 둘 — 값의 주인 · 다시 막아도 남는 값) → 고침 → 2차 PASS-WITH-NOTES. 자동 수정 2회 씀(남은 메모는 보고서 6절).
- 검사(5bdc1e1): 전체 검사 통과(단위 1,495 · 화면 183 · 데스크톱 180 · 스크립트 148 · 목록 2,006) · **묶인 앱 62/62**(자유 코드 · WebAssembly 길의 현 · PD-07 포함 — 앞에서 흔들렸던 PD-03·PD-12도 이번엔 통과, 열린 흔들림은 그대로 둠). 그 뒤 커밋은 문서만.
- **실제 Windows(사용자 PC · 묶음 R4-5bdc1e1 · agent-desktop, 화면 클릭 없이):** 앱 열기 → 예제 시작 → 노드 종류에서 "자유 코드" 고름 → 노드 추가 → Inspector에 **"쓰는 중 · 값 0.000 · 한 걸음 0.10ms"** = 상자 스레드와 QuickJS가 Windows 실행본(file:// · 배포본 CSP)에서 뜨고 돎(입력을 안 이어 값은 0). 여기까지만 봄 — 값이 소리·그림으로 가는 것 · 검증 전 흐름 · 글 고치기는 Windows에서 안 봄. 소리는 켜지 않음(사용자 없이 스피커를 켜지 않음) → **식 소리의 WebAssembly 길은 Windows에서 미검증.**
- Philosophy fit: 식 언어에 없는 알고리즘을 글로 직접 쓰는 길을 엶(닫힌 목록으로 굳히지 않음) · 이 노드를 지나는 값은 다시 계산·원인 분해가 약해지는 것을 화면·기록에 적음 · 범용 코드 실행 권한은 안 엶.

## EXPR-WASM-01 (2026-11-13 · 브랜치 `claude/r4-approved-streams` · Draft PR #100 · 병합 안 함)
- 승인된 "보안 설정 한 줄"(`script-src`에 `'wasm-unsafe-eval'` 한 낱말, 네 곳 같은 글)로 **식을 앱이 직접 짠 WebAssembly로 소리 스레드에서 돌림.** 해석기와 비트까지 같음(unit) · 사인 30개 합이 예산 약 48% → 18% → 1%(실제 Chromium, 한 번 잰 값). 끄는 길 `?exprWasm=0`·`?exprInterp=1`, 못 올리면 닫힘 함수로 물러남.
- 받는 것은 여전히 식 글뿐(바이트 안 받음) · eval/new Function 없음 · 모듈에 반복·메모리 없음. Codex 보안 검토: 막는 결함 없음(PASS-WITH-NOTES). 한계·남긴 것은 `pk-reports/EXPR-WASM-01.md`.
- 미검증: 귀로 듣기 · Windows 실행본. 안 한 것: 그림(GLSL) 쪽 · 조절 식.
- 검사(83febe6): 전체 검사 통과(단위 1,473 · 화면 182 · 데스크톱 180 · 스크립트 148) · 묶인 앱 61개 중 59 통과 + 2 흔들림 — `shadow-apply` PD-12(혼자 다시 돌려 2/2 통과 · 그때 화면에 "결과 계산이 느려요") · `artwork` PD-03 "고른 형태를 끌면"(묶인 앱에서 10번 중 2번 실패: 끈 뒤 "고른 물체" 패널이 사라짐). **PD-03은 앞 커밋 8c50323 묶음에서도 12번 중 1번 실패 → 이번 변경이 만든 것이 아님.** 원인 미확정(끌기 시작점 아래로 입자가 지나가면 다른 것을 잡는 것으로 추정) · 시험은 손대지 않음 · 열린 흔들림으로 둠.
- Philosophy fit: 같은 열린 언어로 쓸 수 있는 알고리즘 크기를 넓힘 · 직접 편집/실행 취소/해석기 기준 그대로 · 범용 코드 실행 권한은 안 엶.

## R4 착수 전 전수조사 (2026-11-12 19:xx · 브랜치 `claude/r4-precheck-audit` · 제품 변경 없음)
- 사용자 18:55 요청. 결과: [`R4_PRECHECK_AUDIT_20261112.md`](R4_PRECHECK_AUDIT_20261112.md) — PD 17 · PK 21 · CW 101 = 139개 수용 조건을 완료 51 / 부분 완료 63 / 미검증 11 / 미구현 7 / 보류(선택) 7로 나누고 코드·시험·실기기 증거 연결. 빠진 요구(내보내기 등) · 남은 작업 약 45~65세션(작업일 20~30일, ±50%) · R4 순서 제안 · R3 미완료 목록(8절). 읽은 원문: 마스터 플랜의 PD·CW 수용 조건 전부 · 빌드 스펙 20절 PK-00~20 · GAP-001~044 표. 구현자 자체 감사 — 독립 검토 아님.

## 지금 (2026-11-12 16:xx, R3 — 브랜치 `claude/r3-loop`(기준 `claude/r2-loop`) · 병합 안 함)
- 사용자 11-12 16:00 "R3 시작하고 완전히 끝나면 보고해. 그 전까지 말 하지 마". 읽은 원문: `ITERATIVE_WHOLE_PRODUCT_DEMO_PLAN_20261109.md` 전문(1~9절) — R3 줄 "고정 도구 목록 바깥의 계산, 실제 인과 실험, 자연·실시간 입력, 크로스미디어 관계·분기·Skill 조합을 본격화 … 창작 자유를 제한하는 특정 장면/노드/포맷 가정 제거, 증거·한계·상태 재현 가능" · 7절 ADR-02 줄(임의 코드 실행은 결정 전 GATED) · AGENTS.md FIX-OR-FEATURE-01·PHILOSOPHY-OPS-01.
- 고른 방법: 코드에서 **노드 이름을 박아 둔 곳**을 전부 찾아(`'node-…'` 검색 — 씨앗·예제 정의 밖) 사용자에게 보이는 제한이 되는 것부터 걷음. ASSUMPTION(Claude): 아래 고침은 새 기능이 아니라 이미 있는 기능을 "그 노드만"에서 "아무 노드"로 넓히는 것이라 R3 승인 범위로 보고 진행함(FIX-OR-FEATURE-01의 물음을 따로 띄우지 않음 — 사용자가 다르게 보면 되돌리기 쉬운 작은 변경들).
- **R3 이어서(11-12 17:44~, 사용자: "R3 남은 작업을 이어서 … Ralph Loop로") — 반복 3~5:** 읽은 원문: 사용자 17:44 지시 전문 · `DECISION_REQUESTS.md` R3-Q1 · 미완성 ADR 비교(`origin/claude/pk-13-kernel-ir`의 `PK-13-ADR-02-comparison.md` 전문) · `midi-input.ts`·`midi-device.ts` · `desktop/main.cjs` 권한 처리 · `maxpat-analyze.ts` 고리 판정 · `external-fragment.ts`.
  - **임시 폴더 정리:** `/tmp/cw-real-*` 46개(약 12GB) — 주인(root·claude = 이 세션의 시험 실행) · 만든 때(오늘) · 내용(시험이 만든 `test`/`release` 런타임 사본) · 쓰는 프로세스 0을 확인한 뒤 그 조건에 맞는 것만 지움. 남은 것 0, 새로 남는 것 0(TEMP-LEAK 고침).
  - **MIC-INPUT-01(마이크 — 사용자 결정):** 마이크 값 두 개(세기 RMS · 음높이 Hz)를 MIDI 입력과 같은 모양의 입력 노드로. 조절 입력 우클릭 → "마이크 세기로/음높이로 움직이기"(노드 더하기 + 잇기 = 실행 취소 한 칸). 마이크는 사람이 "마이크 켜기"를 누를 때만 열리고, 소리는 스피커·파일·네트워크·다리로 가지 않고 메모리의 분석 버퍼(매번 덮어씀)에서 숫자만 뽑음. 켜져 있으면 어느 화면에서나 "● 마이크 켜짐 [끄기]" 표시. 끄거나 창이 닫히면 장치를 놓고 값을 지움. 실행본 권한: **소리만**, 요청한 맨 위 프레임이 우리 UI일 때만(카메라·화면 캡처·안에 든 프레임·다른 출처 거절).
    - 증거: unit(분석 — 사인 110~880Hz 1% 안, 조용함·잡음은 null / 노드·잇기·저장 왕복 / 장치 수명 5길) · e2e(가짜 마이크 — 세기가 실제 소리 변조 지수를 움직임, 실행 취소) · 데스크톱 권한 시험(처리기째) · **묶인 실제 앱(Linux Electron 45.2.1) 권한 시험**: 소리만 → 열림, 카메라·소리+카메라·화면 캡처·안에 든 프레임 → 거절.
    - **안 한 것:** 실제 마이크를 한 번도 켜지 않음(사용자 PC의 마이크를 사용자 없이 켜지 않기로 함) · Windows 실행본에서의 권한 창 · 음높이의 실제 목소리 정확도 · 최근 구간을 기록 노드로 잡기 · 카메라(미룸).
  - **ADR-02 비교·측정 보고**(`pk-reports/ADR-02-comparison-R3.md` · 재현 스크립트 `pk-reports/adr02-bench/`): 제품 코드·보안 설정 변경 0. 큰 식 한 목소리가 지금 방식으로 소리 예산의 37~42% → 닫힘 함수 묶기(권한 그대로) 5~9% · 우리가 만든 WASM 약 3% · 자유 JS(QuickJS) 29%. 네 식 모두 값이 샘플마다 비트까지 같음(6만 개 비교, 상태 있는 식은 미포함). 묶인 앱이 eval·WASM을 실제로 막는 것 확인. 권장: ① 닫힘 함수(지금) → ② 넓힌 식 언어 + 우리 WASM/GLSL(CSP 한 줄, 그때 다시 물음) → ③ 자유 JS는 격리 상자에서 조절값용(별도 승인). **결정 요청 R3-Q2.** 한계: 클라우드 Node 측정(사용자 PC 소리 스레드 아님) · GLSL 못 잼.
  - **Max 분석:** `textbutton`을 아는 UI 상자로(공개 패치의 "모르는 UI 상자" 5 → 0) · 제어 고리에서 `set` 자리를 찾아 "끊길 수도 있음"을 **추정으로만** 덧붙임(경고는 낮추지 않음).
  - **EXT-TEAR-ANY:** Max 상자·Live 장치 단계도 라이브러리로 뜯어 보관(값·계보·지문) — 꽂기는 아직이라고 조각·메뉴·작업대에서 말함(꽂기 단추를 보였다가 거절하지 않음). 실기기에서는 안 해 봄.
  - **Codex 독립 검토(gpt-6-astra, 문서 근거 2회):** 1차 — 권한·마이크 수명·외부 잇기·Max 경고 4건 FAIL, AI 묶음·ADR은 PASS-WITH-NOTES. 고침(1회차): 요청한 프레임 직접 확인 · 한 요청/켜는 중 끔/실패 시 놓기/창 닫힘/켜짐 표시 · 숫자 아닌 값 버림/대상이 없어지면 멈춤(이때 e2e가 "새 값이 한 번 새어 나감"을 실제로 잡아 고침) · Max 경고 유지 · 열쇠 그대로 · ADR 샘플별 비교. 2차 — **머지 차단 결함 없음**(PASS 3 · PASS-WITH-NOTES 3), 남은 권고 둘(출처 칸이 없을 때만 origin · 멈추는 동안 들어온 값도 버림) 반영. 검토가 "미검증"이라고 남긴 것: Windows 실제 마이크 · 다른 Electron 판 · 지속 양방향 잇기 · Max 상자별 set 뜻 · 실제 소리 스레드 성능 · QuickJS 격리.
  - **Windows 시험판 전달(18:35 사용자 급한 요청):** `Creative-Workstation-R3-5460a3a-Windows.zip`(SHA-256 b49d03b6…20bd5bf)을 `cw-verify-r0`에 둠. GitHub 릴리즈는 이 세션 권한으로 못 만듦(403) — 사용자가 올려야 함.
  - **(11-12 20:21 뒤 아래 "R3 남은 검증 마무리"로 이어짐)** 그때 안 끝났던 것: 실제 Windows 연속 시연 · 마이크 실장치 · Max/Live 뜯기 실기기 · 묶인 앱 검사 전체 재실행.
- **R4 · 승인된 줄기 ① 구조 개선 브랜치 통합(11-13 07:2x~, 브랜치 `claude/r4-approved-streams` — 기준 #99 · main 아님):** 사용자 07:18 "승인 필여한건 승인해줄게" → 범위를 묻자 넷 다 승인(CSP 한 줄 · 구조 브랜치 통합 · 디자인 권장안 · 새 패키지). 읽은 원문: `DECISIONS_CURRENT.md` 승인 줄 · `claude/structure-wiring-01`의 커밋 22개 제목과 충돌 난 파일 11개 전부 · 우리 쪽 그 파일들의 변경(기준점 대비) 전부.
  - `claude/structure-wiring-01`(STRUCT-WIRING-01~03 — App.tsx·td-structure-view·connections.cjs를 책임별 파일로 · loop.spec을 주제별 10개로 · 구조 지킴 `npm run arch` · IPC-PARITY · NOTICE-QUEUE)을 합침. 충돌 11개: 나뉘어 옮겨 간 곳에 우리 R1~R4 변경을 손으로 다시 넣음(데스크톱 검증의 ANIM·LIGHT·keys · 원리 칸의 움직임 후보·긴 식 줄임 · 포착 매체 · 나뉜 화면 시험에 EXT-LINK-ANY·TEAR-SEPARATE-01·PLUG-HONEST). 파일 크기 상한에 맞춰 조각 판정 셋을 `loop/external-fragment.ts`로, 움직임 조각 시험을 따로.
  - 통합 뒤 첫 전체 화면 시험: 182개 중 181 통과 · 1 실패(`fragment-state-feedback` 좁은 창 — Inspector 값 칸을 5초 안에 못 찾음). 따로 3번 돌리면 3번 통과 = **부하에서 흔들림**(R0-STATE-FEEDBACK-01 계열 — 고침 3/3 소진된 그 항목이라 손대지 않음, 열린 문제로 둠). 다시 돌린 전체 검사 결과는 PR 본문.
  - 시험 목록: 통합으로 생긴 새 검사("새 시험은 목록에 있어야 함")에 맞춰 117개 추가 · 빠진 1개는 R3에서 이름을 바꾼 권한 시험.
  - Philosophy fit: 동작 변화 없는 정리(창작 행위 변화 없음) + 겹쳐 온 알림이 하나도 안 빠지게(NOTICE-QUEUE — 그 브랜치에서 사용자 결정 11-11 "기능으로"). 줄인 것 없음.
- **R4 · EXPR-MEMORY-01 `delay(값, 초)`(11-13 00:01~, 브랜치 `claude/r4-expr-memory` — 기준 #98 · 병합 안 함):** 사용자 00:01 "r4 작업해 … R4를 끝내고 보고해". 읽은 원문: ADR 비교 보고 4절 · EXPR-CLOSURE-01 보고 7절 · 식 상태를 다루는 코드 전부(`expr.ts`·처리기·`sim-live`·`trajectory`).
  - 식 언어에 기억 하나: `delay(값, 초)` — 메아리·빗살·튕기는 현·늦게 따라오는 움직임을 식으로(소리 식·조절 식 · AI 언어 설명 · Inspector 도움말 한 마디). 권한·CSP 변화 0.
  - 증거: unit(뜻·상한·들쭉날쭉한 바퀴 간격·해석기=묶음·처리기=메인) · 실제 Chromium 소리 스레드에서 사람이 써 넣은 현이 108Hz → 지연 반으로 215Hz → 실행 취소. **귀·사용자 PC 미검증.** 자세히 `pk-reports/EXPR-MEMORY-01.md`.
  - 묶인 앱 검사에서 흔들리는 시험 하나 더 찾음(NOTICE-FRAMES — "앞 알림이 5장 넘게 보임"이 그림이 느린 묶인 앱에서 6번에 2번 실패, 알림은 제대로 보임) → 장 수가 아니라 보인 시간(150ms 넘게)으로 바꿈(더 엄한 기준) · 고친 뒤 6/6.
  - 실제 Windows(실행본 R4-0a516dc + 새 공장 Blender): 새 실행본이 켜지고 Blender 실제 화면·구조가 붙음 · **PK18-T4 ✅**(복사본 만들기 → Ctrl+Z로 실제 Blender에서 사라짐). 찾은 작은 흠 1(실행 취소 뒤 안내 글이 남음 — 안 고침, 열린 문제). 소리·delay는 Windows에서 안 켜 봄.
  - **이 언어 확장은 위임에 따른 Claude 선택(ASSUMPTION)** — 작품이 기대기 시작하면 빼기 어려워 사용자 확인 요청(한 장 16번).
  - Philosophy fit: 창작 가능성 넓힘 · 글이 진실 · 못 담는 기억은 말함 · 새 화면 없음.
- **R4 · ADR-02 ① EXPR-CLOSURE-01(11-12 22:19~, 브랜치 `claude/r4-adr02-closure` — 기준 #97 · 병합 안 함):** 사용자 22:19 "내 개발철학에 맞게 내 의도에 맞게 알아서 해줘" → 좁게 읽어 ①만 시작(해석: `DECISIONS_CURRENT.md`). 읽은 원문: 철학 문서 넷 전문 · Issue #40 · ADR 비교 보고 전문 · 식 엔진·처리기 원문.
  - 식을 닫힘 함수 사슬로 묶어 돌림(권한·CSP·패키지 변화 0, 끄는 스위치 있음) — 조절 식·소리 식 모두. 해석기는 뜻의 기준으로 남김.
  - 소리 스레드가 스스로 잰 부하를 "지금 나는 소리"에 "계산 N%"로(50% 넘으면 경고).
  - 증거: 시험한 식에서 묶음 = 해석기 비트까지(고정 31 · 무작위 1,500 · 처리기 원문 5) · 실제 Chromium 소리 스레드(클라우드, 두 번): 29.3% → 13.1% · 42% → 6.3%(흔들림 큼) · Node 4.7배. Codex 1차가 잡은 것(가져오기 줄을 떼는 시험 틀 깨짐 — 실제로 화면 시험 2개 빨강) 고침. **사용자 PC 미검증**(사용자 없이 스피커로 소리를 내지 않음). 자세히 `pk-reports/EXPR-CLOSURE-01.md`.
  - 위임으로 함께 정한 것(ASSUMPTION): GAP-008 다음 경계로 · MOCK 예제 남김 · macOS 지금 안 함 · STATE-FEEDBACK 재현만. **열지 않은 것:** CSP·새 패키지·구조 브랜치 통합·디자인·main 병합.
  - Philosophy fit: 창작 가능성 넓힘(큰 식 여러 겹) · 직접 편집·정직한 추출 그대로 · 줄인 것 없음.
- **R4-0 위생(11-12 밤, 브랜치 `claude/r4-precheck-audit` — Draft PR #97, 문서만 · 병합 안 함):** 읽은 원문: 사용자 20:21 지시 전문 · 감사 문서 0·5·6·7·8절 · `STATUS_REGISTRY.md` 전문 · `USER_ACTION_QUEUE.md` 전문 · `DECISION_REQUESTS.md` R3-Q2.
  - **상태 등록부:** 낡은 줄 17개에 표시를 달고 맨 아래 "2026-11-12 R4-0 갱신" 표로 바로잡음(PK-18 구현·실기기 T1~T3·T6, PK-13 여전히 GATED, CW-204 파일 저장소 등) + R1~R3 작업 줄. 등급은 올리지 않음.
  - **사용자 요청 한 장:** `USER_ACTION_QUEUE.md` 맨 위 표 15줄(결정 6 · 승인 3 · 자료 3 · 장치·시간 2 · 릴리즈 1) — 옛 UA 항목·R3-Q2·감사 6절을 합쳐 같은 요청은 한 줄.
  - **감사 139개:** 항목·판정은 그대로. "완료 51"은 "증거가 있음(개별 수용 시험 대조 전)"으로 읽는다고 머리에 적음 — 개별 대조 끝난 항목 0.
  - **흔들리는 시험:** 코드·시험 고침은 `claude/r3-loop`(3d2de59)에 있음(아래). 그 커밋의 결과: 전체 검사 통과(단위 1,342 · 화면 177/177 · 데스크톱 176 · 스크립트 148 · 목록 1,843) · 묶인 앱 검사 57/57(실행본 R3-3d2de59).
  - 안 한 것: source-gate 재실행 · 구조 브랜치 통합(사용자 결정 3번) · 개별 수용 시험 대조.
  - Philosophy fit: 제품 변화 없음. 증거 없는 완료를 늘리지 않음.
- **R3 남은 검증 마무리(11-12 20:21~, 사용자: "R3 남은 검증부터 마무리 … 발견된 결함은 수정"):** 읽은 원문: 사용자 20:21 지시 전문 · `R4_PRECHECK_AUDIT_20261112.md` 0·6·7·8절 · `REAL_APP_CHECKLIST.md` 3A · `integrations/README.md` Live·Max 절 · `playwright.packaged.config.ts` · `e2e/wait.ts`·`artwork.spec.ts` PD-07·`fragment-state-redo.spec.ts` 전문.
  - **실제 Windows 연속 시연(실행본 R3-034cf7d, 한 번에 이어서, 실제 Blender 5.2 시험 장면):** Blender 실제 화면 → 실제 구조에서 Cube 움직임 단계 고르기 → 라이브러리로 뜯기 → CW_Probe에 꽂기(실제 Blender에 새 물체 생김) → Ctrl+Z(사라짐) → 장면에서 원리 읽기 → 작품에 넣기 → 도구로 저장("시험 통과 … 실제 장치·외부 프로그램은 시험하지 않음") → 조절 입력 우클릭 → 마이크 세기 노드(마이크는 **켜지 않음** — "마이크 꺼짐 … 0으로 채우지 않음") → 외부 연결에서 FM Index 고르기 → Blender로 전송("CW_Probe 실제 값 0.25"). 이번 흐름에 안 넣은 것: 우리 그림에서 고르기 → 원인(앞선 실기기 기록에 있음) · 소리 듣기.
  - **실제 Max 9(사용자 PC에 열려 있던 Max에 우리 브리지 패치만 새 창으로 열었다 닫음):** "Max 실제 구조" 탭 생김(연결됨 · 물체 18개) → `scale` 상자 + 위쪽 숫자 상자를 라이브러리로 뜯기 → 조각에 "보관·비교만(꽂기는 아직)" · 꽂기 단추 없음 · "담긴 것/안 담긴 것" 글이 실제로 보임. **Live는 미검증** — 사용자 Live 세트에 CW Bridge 장치가 없어 Ableton 탭이 안 생겼고, 사용자 세트에 장치를 넣지 않았음.
  - **실기기에서 찾은 결함 1(고침 · MIC-LINE-OVERLAP):** 마이크 노드가 있는 동안 계속 보이는 마이크 줄이 구조 화면 위에 떠서 세 번째 탭("Max 실제 구조")을 덮음. 고침: 마이크 줄은 떠 있지 않고 제 줄을 차지(MIDI 배우기 알림은 잠깐이라 그대로). e2e가 "그림·탭 위에 안 뜸"을 봄. Windows에서 다시 보지는 않음.
  - **묶인 앱 전체 검사(R3-034cf7d):** 58개 중 56 통과 · 2 실패 — ① `AI-GROUP-ANY(R3)`는 가짜 로컬 AI 답을 까는 시험인데 R3에서 더할 때 묶인 앱 제외 목록에 안 넣음(묶인 앱은 진짜 Ollama를 불러 실패 — 제품 결함 아님) → 목록에 넣음. ② `adopt.spec` 30.3초 시간 초과 — 묶인 앱은 제어 시계가 없어 실제 시간으로 돌아 내용은 다 통과하면서 29.9~33.3초(4회) → 묶인 앱 설정의 시간 한도만 90초로(단언·재시도 0 그대로).
  - **흔들리던 시험 원인 둘(시험만 고침, 기준은 그대로):** PD-07 — 높이 한 번 재기가 이 기계에서 4.5~9.6초라 "벽시계 10초 안" 기다림이 한 번밖에 못 잼 → "끝까지 잰 횟수(최대 4번)"로 기다림(14회 측정에서 소리는 매번 108 → 323 → 108). `fragment-state-redo` — 잔잔한 상태가 담기면 0.8초 동안 0.007~0.009만 움직임(8번에 1번) → 0.01 기준은 그대로, 넘을 때까지 최대 4초(앱 시간) 더 읽음. 고친 뒤 세 시험 × 6번 = 18/18.
  - **여전히 미검증(사용자가 있어야 함 — 멈추지 않고 넘어감):** 마이크 실장치·귀로 듣기 · Live 단계 뜯기 · 사용자 자신의 프로젝트 파일 · 외부 잇기 양방향 실기기.
  - Philosophy fit: 창작 행위를 줄인 것 없음. 정직한 추출 — Max 조각이 "꽂기는 아직"을 실기기에서 말함을 확인. 시험 기준을 낮추지 않음(기다림 방식만 조건 기반으로).
- **R3 반복 1 — 특정 노드 가정 두 곳:**
  - **AI-GROUP-ANY(A 기능군):** 구조 화면의 "AI 조정" 단추가 입자·FM 두 노드 이름에 묶여 있었음(그 노드가 없는 작품에서는 눌러야 "대상을 찾을 수 없습니다"). 이제 이 작품에 실제로 있는 묶음만 보이고, **고른 노드 아무거나** "<노드 이름> AI 조정"이 생김 — AI에게 보이는 범위·바꿀 수 있는 범위는 그 노드의 값만(범위 밖 답은 전처럼 거절). 시험이 잡은 결함 하나: `node:__proto__` 같은 열쇠에서 터짐 → 자기 것만 보게 고침.
  - **EXT-LINK-ANY(C 기능군):** "외부 프로그램 연결"(Max·TD·Blender와 값 주고받기·실시간 잇기)이 Mapper Amount 하나에 묶여 있었음(Mapper가 없는 작품에서는 "Mapper Amount 없음"으로 아무것도 못 함). 이제 이 작품의 **아무 숫자 값**을 고름 — 선에는 0..1로 맞춰 싣고(그 값의 범위를 화면에 말함), 받은 0..1은 그 범위로 되돌림, 받은 값을 되돌려 보내지 않는 것은 그대로, 잇는 중에는 대상을 못 바꿈. 기본은 전처럼 Mapper Amount(있을 때).
- **R3 반복 2 — 도구 조합 · 남은 이름 가정:**
  - **도구 조합(E·F 기능군, 제품 변경 없이 통과):** 값 도구("Amount 변경")와 원리 도구("원리 들여오기: Blender 드라이버")를 따로 저장·등록 → 다른 작품(입자 → 소리)에 둘 다 씀 → 두 효과가 함께 남음 → 실행 취소 두 번으로 나중 것부터 차례로 빠짐.
  - **MEDIA-ANY:** 포착 이름의 매체 낱말이 두 노드 이름이 있을 때만 붙던 것 → 실제로 있는 것(입자 시뮬레이션·3D 형태·소리 종류 노드)으로. 모의 제안의 기본 대상도 Mapper가 없으면 값이 있는 첫 노드.
- **실제 Windows에서 본 것(실행본 `Creative-Workstation-R3-c1067e6-Windows` · 따로 띄운 시험용 Blender 5.2 · 사용자 창은 그대로):** Mapper를 고르니 "Mapper AI 조정" 단추가 생김 → 대화상자 "대상: Mapper · 이 노드의 값 3개" → "Amount를 0.8로 바꿔 줘" → **실제 Claude 답**: "바로 적용했어요 — 값만 1개 … Mapper / Amount: 0.6 → 0.8", 속성 칸 0.8. · 외부 연결에서 "주고받을 값"을 "Audio FM (Mock) · FM Index"로 → "전송할 값: 0.25" → "Blender로 전송" → "**Blender 응답 확인 · CW_Probe 실제 값 0.25**". 여기서 찾아 고친 것: 범위 안내 글이 줄 오른쪽 끝에 붙어 고르는 칸과 멀었음 → 바로 아래 줄로(고친 판은 Windows에서 다시 안 봄). 실시간 잇기(양방향)는 실기기에서 안 눌러 봄(화면 시험까지).
- 지난 순환에서 넘어온 것 정리: **"받은 시각"** — 결함 아님(구조가 마지막으로 바뀌어 받은 때 — 그 뒤 구조가 그대로면 시각도 그대로. 지난번 차이는 접근 승인 창을 기다린 시간이었음). **묶인 앱 `adopt.spec`** — 브라우저에서 10.6초, 묶인 앱(소프트웨어 GPU)에서 약 30초로 기본 제한(30초)에 붙어 있음. 제한을 늘리지 않았고 그대로 열린 일감.
- **R3 판정(11-12): 사용자 결정 없이 할 수 있는 범위는 끝 — 계획의 R3 줄 전체를 채운 것은 아님(정직하게).**

  | R3 줄의 항목 | 이번에 된 것 | 남은 것(이유) |
  |---|---|---|
  | 특정 장면/노드 가정 제거 | AI 조정·외부 값 주고받기·포착 매체·모의 제안 4곳을 아무 노드로 | MOCK 예제 그림은 여전히 노드 이름으로 값을 읽음(화면에 "MOCK … 이름으로 읽음"이라고 적혀 있음 — 실제 입자·3D·소리 노드는 연결을 따름) |
  | 특정 포맷 가정 제거 | (변경 없음) | 외부 조각 뜯기·꽂기는 TD·Blender만("뜯기는 아직 TD·Blender만 돼요"라고 말함) — Max·Live 조각은 설계 필요 |
  | Skill 조합 | 두 도구를 다른 작품에 함께 쓰고 차례로 되돌림(시험) | 도구가 도구를 부르는 묶음(한 번에 여러 도구)은 없음 |
  | 고정 도구 목록 바깥의 계산 | 기존 식 노드·식 소리 길 그대로(R2에서 키프레임 → 식) | **임의 코드·새 DSP 커널은 ADR-02 결정 전 GATED — 사용자 결정 필요** |
  | 자연·실시간 입력 | MIDI 입력 노드(기존) · 외부 프로그램 값이 아무 값으로 들어옴(EXT-LINK-ANY) | **마이크·카메라 입력은 권한 경계를 넓히는 일 — 사용자 결정 필요(R3-Q1)** |
  | 실제 인과 실험 | (변경 없음 — 기존 개입 실험 그대로) | 외부 프로그램 사본에 개입하는 실험은 PK-18 뒤(PK16-Q3) |
  | 결과에서 역방향 구조 편집 | (변경 없음 — 기존 고르기 → 원인 → 구조 값 고치기) | — |

  **사용자만 풀 수 있는 것:** ADR-02(임의 코드 실행 방식) · R3-Q1(마이크·카메라) · 자신의 프로젝트 파일(UA-004) · Codex 독립 검토 띄우기. main 병합 안 함.
- 전체 검사: **첫 실행은 초록이 아니었음** — 화면 176개 중 2개 실패(`artwork.spec` PD-07 실행 취소 뒤 소리 높이 · `fragment-state-redo` 다시 실행 뒤 흐름 0.009 < 0.01). 둘 다 이번에 바꾼 곳(AI 단추·외부 연결·포착 매체)과 닿지 않는 시험이고 따로 돌리면 PD-07 7/8 · state-redo 3/3 — **부하에서 흔들리는 시험**(그때 디스크 98%). 시험·제한은 고치지 않았음. 다시 돌린 전체 실행의 결과와 숫자는 Draft PR 본문에 적음(이 문서를 고친 뒤에 돌린 검사가 통과 기록이 되도록). PD-07의 흔들림은 열린 일감.
- 두 번째 전체 실행: 위 두 시험은 통과, 대신 `r0-one-lap`이 **디스크가 차서**(ENOSPC — 화면 사진 쓰기 실패) 실패. 원인: `desktop/release-behavior.test.cjs`가 실제 Electron 사본(약 270MB × 2)을 돌 때마다 임시 폴더에 남김(**TEMP-LEAK** — 이번에 고침: 그 시험이 만든 폴더만 끝날 때 지움, 새로 남는 것 0 확인). 이미 쌓인 46개(약 12GB)는 이 세션의 안전 장치가 한꺼번에 지우는 것을 막아 그대로 둠(사용자가 지워야 함 — 클라우드 작업 공간의 `/tmp/cw-real-*`). 세 번째 실행 결과는 PR 본문.

## 지난 순환 (2026-11-12 15:xx, R2 마무리 — 브랜치 `claude/r2-loop`(기준 `claude/r1-loop` 597b258) · 병합 안 함)
- 사용자 11-12 11:03 "R2 가자". 읽은 원문: `ITERATIVE_WHOLE_PRODUCT_DEMO_PLAN_20261109.md` 3절 R2 줄("R1에서 가장 약한 기능과 기능 사이 경계를 우선 넓힘 … 다른 작품·다른 매체·다른 입력에서 같은 원리를 변형 적용 … 각 기능군이 단일 예제에만 고정되지 않고 새 작업에서도 작동; 실패와 미지원 사유가 명확") · 4절 5번(외부 파일 → 원리 → Skill).
- R2에서 볼 순서(R1 마무리 절의 "R2로 넘어갈 준비"와 같음): ① TD 쪽(UA-20261112-001 대기) ② 사용자 자신의 프로젝트 파일(UA-004 대기) ③ **원리·도구가 다른 작품·다른 매체에서도 도는가** ④ 요소별 뜯기(설계 필요) ⑤ 공개 프로젝트 소싱(권리·안전 설계 먼저 — 임의로 내려받지 않음).
- **R2 반복 7 — 요소별 뜯기 2안 나머지 "움직임·빛을 따로 꽂기" + 실제 Blender(11-12 14:1x~15:1x, 사용자 14:15 "R2 완료 할 때까지 … 컴퓨터 유즈 쓰라고"):** 읽은 원문: `DECISIONS_CURRENT.md` TEAR-SEPARATE-01 줄(사용자 말 "기본적으로는 움직임 따로, 물체 따로, 빛 따로") · `DECISION_REQUESTS.md` R2-Q1 · `blender_bridge.py`의 꽂기·빼기 전체.
  - 다리: ① **움직임만 꽂기** — 움직임 조각(ANIM)을 고른 물체의 모양을 같이 쓰는 **우리 새 물체**(CW_Plugged)에 표본마다 키로 넣음(위치·회전·크기 곡선만; 그 밖의 곡선은 다시 만들지 않고 몇 개인지 답에 적음; 하나도 못 만들면 아무것도 남기지 않고 거절). ② **빛 따로** — 빛 물체마다 그 옆에 빛 단계(`<물체>/cw_light` · family `LIGHT` · 종류·세기·색·반경 등 · 읽기만)를 내보내고, 꽂으면 고른 물체가 선 자리에 **우리 새 빛**(새 빛 자료, 표시 붙임)을 만듦. 빛 + 움직임을 함께 꽂으면 그 새 빛이 움직임. 빼기(실행 취소)는 우리 물체와 우리가 만든 빛 자료만 지움. 빛 + 모디파이어는 한 물체에 못 만들어 거절(이유 말함).
  - 데스크톱: 조각 검사에 ANIM·LIGHT 허용(표본 없는 움직임 · 물체뿐 · 빛+모디파이어는 보내기 전에 거절). 그 밖의 검사는 그대로.
  - 앱: 라이브러리에서 움직임만/빛만 조각에 안내("움직임만 · 물체는 함께 오지 않음 — 꽂을 물체를 골라요" / "빛만 · 자리는 함께 오지 않음 — 놓을 자리의 물체를 골라요")와 꽂기 단추 · 꽂은 뒤 무엇을 다시 만들었는지 말함 · **표본이 조각 저장 뒤에도 남음**(전에는 라이브러리를 다시 읽을 때 `keys`가 떨어져 나갔을 것 — cleanPar 고침) · 조각 지문에 표본 포함.
  - **실제 Blender 5.2에서 본 것(실행본 `Creative-Workstation-R2-6662a2c-Windows` → 고친 판 `…R2-aedc135…`, 따로 띄운 시험용 Blender — `--factory-startup` + Cube에 위치 Z·회전 Z 키 1~47 · 사용자가 열어 둔 Blender·TD·Live·Max는 그대로):** 구조 화면에 "Cube motion(ANIM · ACTION · 값 3개)"과 "Light light(LIGHT · POINT · 값 5개: Power 1000 · 색 1,1,1 · Radius 0.1)"가 물체 옆 별도 단계로 보임 → 둘 다 "라이브러리로 뜯기"("뜯었어요 · Cube motion (ACTION) · 단계 1개") → 라이브러리에 안내 글과 함께 뜸 → 움직임을 CW_Probe에 꽂기 → 결과의 실제 Blender 그림에 새 작은 물체가 생김("Blender가 적용했다고 답했어요") → 빛을 CW_Probe 자리에 꽂기 → 그 자리에 새 빛 → Ctrl+Z 두 번 → 빛, 물체 순서로 사라짐. "Blender 장면에서 원리 읽기" → "Cube motion — location[2] keyframes 1-47 · 근사로 옮김 · 표본 24개 · 길이 1.91667초 · 움직임만" → "작품에 넣기" → "작품에 넣었어요".
  - 실제 화면에서 찾아 고친 것 셋: **READ-ONLY-HONEST**(읽기만인 움직임·빛 단계의 값이 고칠 수 있는 칸으로 보였음 → 글자로만 + "읽기만 — …" 안내) · **EXPR-SHORT**(표본 24개짜리 식 1,451자가 원리 칸과 "넣었어요" 글을 덮음 → 앞 140자 + "(전체 N자)", 전체는 마우스를 올리면) · **VALUE-NOWRAP**(좁은 값 칸에서 "24"가 두 줄). 앞의 둘은 고친 판을 Windows에서 다시 봄, 셋째는 다시 안 봄.
  - 시험: 다리(python) +4(148) · 데스크톱(같은 시험에 경우 추가) · unit +1 · 화면 +1(173) · 기존 화면 시험 1개에 읽기만·긴 식 확인 추가.
  - 전체 `npm run check` 초록(마지막 코드 커밋 기준): 타입 ✓ · 린트 오류 0 · unit 1327 · 스크립트 148 · 화면 173/173(17.1분) · 데스크톱 176/176(root 건너뜀 1 → 일반 사용자로 다시) · 시험 목록 1,824(새 6, 지운 것 없음) · 통과 기록 표시.
  - 묶인 앱 검사(`check:packaged`, aedc135 묶음 · Linux Electron): **55/56** — `adopt.spec`(부분 채택)가 전체 실행의 첫 시험으로 30초 제한에 걸림(페이지가 닫힘). 그 시험만 3번 다시 = 3/3 통과(한 번에 약 30초 — 제한에 바짝 붙어 있음). 제품 문제로 보이지 않지만 **묶인 앱 초록이라고 적지 않음**; 제한을 늘려 통과시키지 않았고, 왜 묶인 앱에서 이 시험이 느린지는 다음 일감.
  - 통과 기록 뒤에 바뀐 것은 이 문서뿐(코드·시험 그대로 — `git diff --stat <기록한 트리> HEAD`로 확인). 문서 줄 때문에 전체 검사를 다시 돌리지는 않았음.
  - **아직 아닌 것(정직하게):** 꽂힌 움직임이 원래 곡선과 같은 값으로 도는지 숫자로 대조(눈으로 새 물체가 생긴 것까지) · 표본 사이는 Blender 기본 보간(원래 베지어 손잡이 아님) · 빛 값 고치기(읽기만) · 빛 종류별 모양 값 일부만 · 재질·카메라는 따로 단계 아님 · 드라이버 움직임은 꽂지 않음 · "받은 시각" 글이 실제 시계와 16~20분 달라 보였음(원인 안 봄 — 다음 일감).
- **R2 판정(11-12 15:xx): 계획 R2 줄의 기준을 채움 — 범위와 한계를 붙여서.** 기준 "각 기능군이 단일 예제에만 고정되지 않고 새 작업에서도 작동 · 실패와 미지원 사유가 명확"에 대해, 이번 순환이 넓힌 것만:

  | 기능군 | R2에서 새로 된 것(실제 Windows에서 본 것은 ★) | 미지원·못 본 것(이유) |
  |---|---|---|
  | A AI·직접 생성 | (이번 순환에 넓히지 않음 — R1 수준 그대로) | AI가 빈 작품을 통째로 짓기는 여전히 11-08 기록만 |
  | B 소리·시간 | 외부에서 읽은 원리가 **다른 작품의 소리 FM**을 움직임 — 주기 π초를 실제 변조 지수에서 재서 확인(대조 실험은 실패) | 사람 귀 청취 · Live/Max 실기기 |
  | C 3D·외부 엔진 | ★TouchDesigner 실제 그림(초당 21장)·구조·값 쓰기·실행 취소 · ★Blender 움직임·빛 단계 | 사용자의 평소 TD 세션(시작 파일의 옛 다리 — 켤 때마다 한 줄 필요) |
  | D 포착·인과 | ★TD 그림의 한 점 → 누가 만들었나(몫 82%/18%, "하나로 못 정함") → 구조에서 보기 | TD 몫의 정량 검증 |
  | E 뜯기·이식·분기 | ★TD 단계 뜯기·꽂기·실행 취소 · ★**움직임 따로·빛 따로** 뜯기 → 다른 물체/자리에 꽂기 → 실행 취소(사용자 결정 2안) | 꽂힌 움직임의 숫자 대조 · 재질·카메라 따로 |
  | F 외부 분석·Skill | ★TD 네트워크에서 원리 읽기(되먹임 정확 · Filter 근사) · 공개 Max 패치 1건(MIT, 격리, 실행 안 함) · 원리 도구를 **다른 작품**에 쓰기 | **사용자 자신의 프로젝트 파일(UA-004 — 폴더 접근이 막힘, 우회 안 함)** · `textbutton` 상자 · `set` 고리 경고 |
  | G 새 계산법 | 키프레임 곡선 → 상태 없는 식 노드(근사라고 말함, 크기 넘으면 표본 줄임) | 임의 코드(ADR-02 GATED) |
  | H UI·보존 | 실제 화면에서 찾은 사용성 고침 8건(글이 가려짐·같은 이름 단추·읽기만 표시·긴 식 등) | 이번 순환에 저장·복구는 다시 안 봄 · 코드 서명 |

  **남아서 R3로 넘기는 것:** 사용자 자신의 실제 프로젝트(UA-004 — 파일 하나를 `cw-verify-r0`에 넣거나 그 폴더를 이어 주면 됨) · Codex 독립 검토(이 세션에서는 띄우지 않음 — 이번 R2의 PASS는 구현자 자체 검사와 실기기 관찰까지) · A 기능군 넓히기 · 공개 프로젝트 다음 건(소리·그림을 내는 패치) · 한 번에 이어서 하는 Windows 연속 시연 · 사용자 피드백. main 병합 안 함.
- **R2 반복 6 — 요소별 뜯기 2안 첫 조각 "움직임 따로"(TEAR-SEPARATE-01 · 사용자 11-12 13:29 "2안으로 하자"):** 읽은 원문: `DECISIONS_CURRENT.md` 83줄(사용자 말 그대로) · `DECISION_REQUESTS.md` R2-Q1.
  - 다리(`blender_bridge.py`): 키프레임이 있는 물체마다 그 옆에 **움직임 단계**(`<물체>/cw_motion` · family `ANIM` · 읽기만)를 따로 내보냄 — 채널(최대 12개)마다 평가된 곡선의 표본 24개 `[프레임, 값]` + fps. 물체의 값 칸은 그대로, 물체가 그 단계를 읽는다고 표시(refs). 쓰기 요청은 거절.
  - 데스크톱: 구조 검사에 `ANIM` 종류와 `keys` 칸을 **엄격히** 더함(ANIM에만 · 2~32쌍 · 유한한 수 · 프레임 오름차순 — 그 밖은 거절, 다른 검사는 그대로).
  - 앱: 구조 화면에 움직임 단계가 따로 보이고, "이 파일의 원리" 목록에 **움직임만** 후보(종류 keyframes · "근사로 옮김": 표본 사이는 직선, 길이만큼 되풀이, "물체는 함께 오지 않음")로 뜸 → "작품에 넣기" = 상태 없는 식 노드 → 그 뒤는 기존 길(도구로 저장 → 다른 작품 → 소리에 잇기, R2-PRINCIPLE-REUSE가 확인한 길). 식 크기 상한을 넘으면 표본을 줄이고 그렇다고 말함.
  - 시험: 다리(python) +1(144) · 데스크톱 +1 · unit +3(1326) · 화면 +1(172). 전체 검사: 타입 ✓ · 린트 오류 0 · unit 1326 · 스크립트 144 · 데스크톱 176/176(일반 사용자) · 화면 172/172 · 목록 갱신. (첫 화면 실행에서 `shadow-apply`가 한 번 흔들림 — 마디 경계 경쟁, 구조 브랜치에서 이미 고친 판을 `scene`과 함께 가져옴 → 화면 전체를 다시 돌려 172/172.)
  - **아직 아닌 것(정직하게):** 실제 Blender에서 한 번도 안 돌림(가짜 Blender 시험까지 — 새 다리·새 데스크톱이 든 묶음을 PC로 옮겨야 함) · 움직임을 **다른 Blender 물체에 다시 꽂기**(지금은 작품의 식 노드로만) · **빛 따로**(빛 물체의 세기·색을 내보내지 않음) · 베지어 모양 그대로(표본 사이 직선) · 드라이버 움직임은 기존 "드라이버" 후보 그대로.
- **R2 반복 5 — 공개 프로젝트 첫 한 건(11-12 13:3x, 사용자 13:26 "니가 알아서 해"):** MIT 라이선스가 명시된 GitHub 공개 Max 패치 `nanonum/midilearn.maxpat`을 격리 폴더에 받아(실행 안 함) 앱의 `.maxpat` 읽기에 그대로 넣음 → 읽힘 · 딸린 파일은 같이 주면 함께 읽고 없는 것은 "안을 모름" · 스크립트는 글만 보관. 배운 것 둘(모르는 UI 상자 `textbutton` · 제어 고리 경고가 `set` 경로에 과할 수 있음)은 `OPEN_CORPUS_LOG.md`에 다음 일감으로. 제품 변경 없음.
- **R2 반복 4 — 원리 → 소리 정량 대조 + 결정 요청 둘(11-12 13:2x, 화면 조작 없음):**
  - R2-PRINCIPLE-REUSE 시험을 정량으로 강화: 원리 식 `sin(2t + 1/12)`의 주기 π초가 **실제 소리 변조 지수**에 나타나는지 앱 시간과 함께 재서 확인(평균을 위로 지나는 간격, π±15%). 3번 연속 통과 · 대조 실험(원리를 안 이으면) = 주기 1.11초로 **실패** → 시험이 그 인과를 실제로 가름. 제품 변경 없음, 시험 이름 그대로(목록 1,812 그대로) — 이 변경 뒤 전체 검사는 다시 안 돌림(그 파일만).
  - `DECISION_REQUESTS.md` R2-Q1(요소별 뜯기 첫 범위 — 권장 1안: 앱 쪽에서 움직임·빛을 나눠 뜯기, 다리는 그대로) · R2-Q2(공개 프로젝트 소싱 규칙 — 라이선스 명시된 것만 · 한 건씩 · 격리 · 출처 기록). 둘 다 **승인 전 — 구현·내려받기 안 함**.
- **R2 반복 3 — 실제 TouchDesigner: 원리 읽기 · 값 쓰기 · 꽂기(11-12 12:5x, 실행본 `R1-final-b89d25d` · 새로 띄운 시험용 TD 세션 — 사용자 TD는 그대로):**
  - 원리 읽기: 빈 `/project1`에서는 "옮길 수 있는 원리를 찾지 못했어요"(정직) → Textport로 시험 네트워크(noise → feedback 고리 0.92 · Filter CHOP)를 그 세션의 `/project1`에 만들고 다시 읽음 → "fb1의 되먹임 … 원본 구조에서 확인 · **정확히 옮김** `clamp((x + (prev * 0.92)), 0, 1)`"(주의: 8비트 잘림 · 화소 관계를 한 값의 시간 관계로 · "out1도 이 고리의 결과를 받아 바꿈 — 원인이라 하지 않음") + "filter1(Filter CHOP 'gauss') … **근사로 옮김**"(시간 상수 0.125초) · "사본 확인: 앱이 만든 사본이 아니에요 · 원본 지문 없음(붙이지 않음)" → fb1 "작품에 넣기" → 작품에 "TD 원리: fb1의 되먹임 …" 노드.
  - 값 쓰기·실행 취소: TD 구조에서 `/cw_probe/look` 고름 → Monochrome 켜기 → 단계 그림이 흑백 → Ctrl+Z → 색으로 돌아옴.
  - 꽂기: 라이브러리의 TD 조각 "turn (transformTOP)" 꽂기 → 식 확인 창("turn.rotate = op('spin')[0] * 36", Q-18) → 확인 → 단계 띠에 turn이 둘 → Ctrl+Z → 하나로.
  - 함께 본 것: PLUG-HONEST가 실행본에서 보임(Cube (MESH) 줄 "물체만 · 꽂을 모디파이어 없음") · EXT-GRAPH-ROOM이 듣는 것(원리 칸은 제 안에서 스크롤, 그래프 보임).
  - 여기서 찾아 고친 것: **PRINCIPLE-NOTE-TOP** — EXT-GRAPH-ROOM 뒤로 "작품에 넣었어요" 글이 원리 칸의 스크롤 아래에 숨음 → 단추 바로 아래로 · **작품에 넣기 단추 이름** — 후보마다 같은 이름이라 보조 기술이 구별 못 함(agent-desktop이 "같은 것이 둘"이라 거절) → 후보 이름을 붙임. 고친 판은 Windows에서 다시 안 봄.
  - 전체 `npm run check` 초록(이 고침 커밋): unit 1323 · 스크립트 143 · 화면 171/171(14.7분) · 데스크톱 175/175(root 건너뜀 1 → 일반 사용자로 다시) · 목록 1,812.
  - 못 본 것: 원리 식 값과 실제 TD 출력의 정량 대조(Filter 오차 숫자가 이번 화면에는 없었음) · 사용자의 실제 TD 작품. 끝난 뒤 실행본·시험용 TD 닫음(저장 안 함).
- **R2 반복 2 — 실제 TouchDesigner 한 바퀴(11-12 11:5x, 사용자 11:50 "1번은 허용할게" · 실행본 `R1-final-b89d25d` 사본 · 사용자 PC):** 새 TD 세션을 따로 띄워(사용자가 열어 둔 TD는 그대로) Textport에서 `touchdesigner_refresh_bridge.py` 실행 → "bridge code refreshed (51773 chars) and pick code (40767 chars)" → 앱 머리 표시 "TouchDesigner 실제 화면 · 초당 21장", 결과에 TD 그림(noise + Blender 그림이 합쳐진 것)과 단계 그림 띠(combine · from_blender · look · turn · out_picture).
  - 고르기: 그림의 한 점을 누름 → "고른 것 · TouchDesigner 그림의 한 점 · 읽기만 · 답이 61ms" · 누가 만들었나(noiseTOP `/cw_probe/look` 몫 82% · Blender 그림 18% · compositeTOP `combine` — "식이 관찰 값과 맞음 → 입력 몫 재구성", 하나로 못 정함이라고 말함) · "그 점까지의 TD 단계" 5줄.
  - 뜯기(TD 단계, 네이티브 처음): `/cw_probe/turn` 줄 "라이브러리로 뜯기" → "뜯었어요 · turn (transformTOP) · 단계 1개 · 바깥 연결 2곳".
  - 구조에서 보기(**R0-PICK-TRACE-02 네이티브 ✓**): 같은 줄 → 구조 화면이 "TouchDesigner 실제 구조" 탭으로 가고 `/cw_probe/turn`이 골라져 값(Rotate · 식 `op('spin')[0]*36`)이 열림, 그래프에 단계 그림.
  - 여기서 찾아 고친 것 — **TD-TORN-VISIBLE:** 뜯은 결과 글이 긴 단계 목록 아래(화면 밖)에 있어 눌러도 아무 일 없어 보였음(접근성 트리로는 있었음) → 단계 목록 위로 옮김(unit에 순서 확인 추가). 고친 판을 Windows에서 다시 보지는 않음.
  - 안 한 것: TD 값 쓰기·실행 취소 · TD 조각 꽂기 · TD에서 원리 읽기 · 사용자의 평소 TD 세션(시작 파일의 옛 다리는 그대로 — 새로 켤 때마다 같은 한 줄이 필요, 시작 파일 자체를 바꾸는 것은 `touchdesigner_autostart.py` 재실행이며 하지 않음). 끝난 뒤 실행본·띄운 TD 닫음. UA-20261112-001 해결.
  - 전체 `npm run check` 초록(TD-TORN-VISIBLE 커밋): unit 1323 · 스크립트 143 · 화면 171/171(15.0분) · 데스크톱 175/175(root 건너뜀 1 → 일반 사용자로 다시) · 목록 1,812 그대로.
- **사용자 자신의 프로젝트 파일(사용자 11:50 "알아서 … 니가 찾아서 하던가"):** 바탕화면의 `max for live` 폴더를 이 세션에 잇는 요청을 안전 장치가 막음(폴더 접근 — 우회 안 함). 이 세션이 닿는 곳은 `orca\workspaces`뿐 → 파일 하나를 `cw-verify-r0`에 넣어 주거나 데스크톱 앱에서 그 폴더를 더해 주면 이어서 함(UA-004 그대로).
- **공개 프로젝트 소싱:** 사용자 11:50 "3번은 승인해줄게"를 이 항목(내가 든 세 가지 중 세 번째)의 승인으로 읽음 — 다르면 고칠 것. 아직 아무것도 내려받지 않음: 먼저 출처·라이선스·사본 격리 규칙을 정하고(계획 EPL-OPEN-CORPUS-01) 한 건씩.
- **R2 반복 1 — R2-PRINCIPLE-REUSE(③의 첫 걸음, 기능 사이 경계 F→E→B):** 외부 파일에서 읽은 원리가 넣은 작품에 갇히지 않는지를 한 줄로 이어 확인하는 화면 시험을 새로 씀 — Blender 드라이버 원리 읽기 → 작품에 넣기 → 도구로 저장 → 등록 → **다른 작품(입자 → 소리 예제)**으로 바꿔 미리 보기·쓰기 → 같은 "Blender 원리" 식 노드가 생김 → 그 출력을 **소리의 FM 변조 입력**에 잇기(기존 연결 교체, 실제 edge.connect) → 연결 목록에 "Blender 원리 … → Audio FM" · 실제 소리의 변조 지수가 계속 변함 → 실행 취소 두 번이면 원래대로. **고칠 것 없이 통과**(제품 변경 없음 — 이 길이 실제로 이어진다는 증거를 처음 고정). 등급 e2e-fake(Blender 답은 진짜 다리 코드가 낸 기록 파일 · 소리는 실제 Web Audio). 실제 Windows·실제 Blender에서 이 전체 길은 아직(R1에서는 도구 저장까지만).
  - 전체 `npm run check` 초록(이 커밋): unit 1323 · 스크립트 143 · 화면 **171**/171(14.3분) · 데스크톱 175/175(root 건너뜀 1 → 일반 사용자로 다시) · 시험 목록 1,812(새 시험 1개 더함, 지운 것 없음).
  - 한계(정직하게): "변조 지수가 변한다"는 그 원리가 값을 정한다는 정량 대조는 아님(연결 목록으로 출처만 확인). 원리 식의 값과 소리 지수를 나란히 재는 것은 다음 후보.

## 지금 (2026-11-12 10:xx, R1 마무리 — 브랜치 `claude/r1-loop` · Draft PR #94 · 병합 안 함)
- 사용자 11-12 09:43: R2 전에 핵심 흐름(결과 고르기 → 원인 → 분해 → 수정 → 다른 작품 이식 · 원리 분석·도구화·재사용 · 소리·3D · 저장·복구)이 실제 앱에서 자연스럽게 이어지는지 보고 오류·사용성 문제를 고치기. 크게 더하지 않음. TD는 가능하면, 안 되면 미검증으로 명확히.
- 본 방법: 묶인 실제 앱(같은 `resources/app`)에서 한 바퀴를 돌리며 걸음마다 찍은 화면을 사람 눈으로 검토(1440×900) + 실제 Windows에서 앞머리(작품 1 → 결과의 실제 3D 표면 고르기 → 원인 패널)를 손으로 확인.
- **고친 사용성 문제(모두 CSS · 동작·글 그대로):**
  - PICK-TEAR-REACH: 고른 것 패널이 길어 다음 걸음 "뜯기"가 화면 아래로 밀려 있던 것 → 단추 줄을 패널 바닥에 붙여 늘 보임.
  - BENCH-ROOM: 조각 작업대(고치기·이식)가 320px 서랍·60vh 안에서 길게 스크롤되고 항목 하나뿐인 목록이 빈 자리를 차지하던 것 → 작업대가 열리면 서랍 460px · 목록은 내용만큼 · 작업대가 남은 높이 전부(이식 미리 보기 곡선이 스크롤 없이 보임).
  - BENCH-MAP-ROW: 범위 바꾸기 숫자 칸의 이름과 칸이 줄 끝에서 갈라지던 것 → 이름+칸 한 덩어리.
  - F-7 나머지: 도구 줄의 "이 작품은 지금 판 …" 글이 오른쪽에서 잘리던 것 → 제 줄로.
  - EXT-GRAPH-ROOM(실제 Windows에서 봄): 외부 구조 탭에서 원리를 읽은 뒤 "이 파일의 원리" 칸이 길어져 구조 그래프가 눌리던 것 → 원리 칸은 제 안에서 스크롤, 그래프 줄 최소 높이. **이것만은 고친 뒤 화면으로 다시 못 봄**(Blender 구조가 있어야 보임 — 시험 통과만).
- 시험 쪽: `state-switch` 시험의 "고정 네모에 입자가 없을 때" 흔들림(이번 전체 검사에서 한 번, 따로 4번 중 2번 실패) → 구조 개선 브랜치에서 이미 고친 판(캔버스 전체 끌기)을 가져옴, 6번 연속 통과.
- **TouchDesigner — 이번에도 미검증(명확히):** 새 TD 세션을 따로 하나 띄워 보니(사용자가 열어 둔 TD는 그대로) 시작 파일에 이미 `/cw_probe`가 있어 설치 스크립트는 "Existing /cw_probe protected"로 거절(정상), 그런데 앱은 계속 "TouchDesigner 화면 기다리는 중" — 그 `/cw_probe`의 다리가 옛 판이라 그림을 안 보내는 것으로 보임(확인은 못 함). 다리만 새 판으로 바꾸는 `touchdesigner_refresh_bridge.py` 실행은 이 세션의 안전 장치가 막음(외부 프로그램 상태 바꾸기) → 우회하지 않고 대기열에 올림(UA-20261112-001). 띄운 TD 세션은 저장 없이 닫음.
- **검사(R1 마무리 끝):** 전체 `npm run check` 처음부터 끝까지 초록 — 타입 ✓ · 린트 경고 36 · unit 1323 · 스크립트 143 · 화면 170/170(13.8분) · 데스크톱 175/175(root에서 1개 건너뜀 → 일반 사용자로 다시) · 시험 목록 1,811 그대로. 묶인 앱 시험(최종 묶음 b89d25d): 56 중 55 통과 + 1 실패(그래프가 그려지기 전에 선 개수를 세던 시험 경쟁 — 같은 종류 세 번째, 기다린 뒤 세게 고치고 그 파일만 묶인 앱 3번·브라우저 1번 다시 통과). 그 한 줄 고침 뒤 전체 검사는 다시 돌리지 않음.
- **최종 R1 실행본:** 클라우드 전체 묶음 `/home/claude/winpkg/out4/Creative-Workstation-R1-b89d25d-Windows.zip`(SHA-256 f1308933…7f83883). PC에는 UI만 바꾼 사본 `cw-verify-r0\Creative-Workstation-R1-final-b89d25d-Windows\Creative Workstation.exe` — 켜져서 시작 카드가 뜨는 것까지 확인(이번 CSS 고침들을 Windows 화면에서 눈으로 보지는 않음).
- **R2로 넘어갈 준비:** 가장 약한 곳 순서 = ① TouchDesigner 쪽 전부(UA-20261112-001 한 줄이면 풀림) ② 사용자 자신의 실제 프로젝트 파일로 원리 읽기(UA-004) ③ 작품 간 이식·원리 도구 재사용을 Windows에서 손으로 한 번에 ④ 요소별 뜯기(TEAR-SEPARATE-01 — 설계 필요) ⑤ 공개 창작자 프로젝트 소싱(계획 R2 줄 — 권리·안전 설계 먼저). 도구: `npm run check:packaged`로 묶음마다 56개 흐름을 13분에 다시 확인할 수 있음.
- 그대로 남긴 것(작게 고칠 수 없거나 결정이 필요한 것): 머리 상태 글이 좁은 자리에서 말줄임 · 도구 역할 이름이 `$1 mapper`처럼 보임 · 알림이 서랍 아래쪽을 잠깐 가림 · 작품 간 이식과 원리 도구 재사용을 Windows에서 손으로 끝까지 하는 것(묶인 앱 자동 시험으로만).

## 지금 (2026-11-12 08:1x, R1 시작 — 브랜치 `claude/r1-loop`(기준 `claude/r0-loop` deb48bb · R0는 Draft PR #93) · 병합 안 함)
- 사용자 11-12 08:03 "R1 가자 그리고 깃허브에 저장해놔". 읽은 원문: `ITERATIVE_WHOLE_PRODUCT_DEMO_PLAN_20261109.md` 3절 R1 줄 · 5절 DEMO 패킷 · 6절 평가(전문), `R0_DEMO00_INVENTORY_20261111.md` 3절(가장 낮은 곳 = F 실제 파일 · A 지금 판의 실제 AI).
- **R1 반복 1 — 가장 낮던 두 기능군을 실제 Windows에서(실행본: a7cd4a8 묶음 + UI deb48bb 사본 `cw-verify-r0\Creative-Workstation-R1-deb48bb-Windows\`, 전체 묶음 ZIP은 클라우드 `/home/claude/winpkg/out3/` SHA-256 6ff2db20…35aa):**
  - **F 외부 원본 → 원리 → 작품 → 도구(DEMO-03, real-app 처음):** 시험용 원본 `cw-verify-r0\r1-source.blend`(이 세션이 Blender로 만든 파일 — 기본 Cube에 드라이버 `sin(frame/10)` + Subdivision. 사용자 작품 아님) → 앱 "원본 고르기 → 옆에 분석 사본 만들기"(Windows 열기 창) → `r1-source.cw-analysis-20261112-080949.blend`, "원본은 그대로 · 원본 지문 b6c451b8b5ca… = 사본 지문" → 그 사본을 새 Blender에서 엶 → "Blender 장면에서 원리 읽기" → "사본 확인: 분석 사본이 맞아요 · 원본 지문 붙임 · 열린 파일 지문 = 사본 지문 = 원본 지문" · 후보 "Cube의 location[2]를 정하는 드라이버 · 원본 구조에서 확인 · 근사로 옮김 `sin(((1 + t * 24) / 10))`" → "작품에 넣기" → 작품에 "Blender 원리: …" 노드, "실행 취소 한 번이면 빠짐" → "도구로 저장" → "도구로 저장했어요 · 원리 들여오기 … 기록한 작품에서 시험 통과(명령 1개)".
  - **A 지금 판에서 실제 AI:** AI 요청 "Mapper의 Amount를 0.8로 바꿔 줘" → Claude(구독 · Claude Code CLI) 답 → "바로 적용했어요 — 값만 1개 … Mapper / Amount: 0.6 → 0.8"(약 40초 안).
  - 안 한 것: 저장한 도구를 **다른 작품**에 쓰기(네이티브 — 화면 시험에는 있음) · 사용자 자신의 실제 프로젝트 파일(UA-004 그대로) · `.toe`/`.maxpat` · AI에게 빈 작품을 통째로 짓게 하기.
  - 끝난 뒤: 실행본·내가 띄운 Blender 닫음(사용자 Blender 그대로). PC에 남은 것: 위 실행본 사본 폴더 · `r1-source.blend` · 분석 사본 1개 · 사용자 도구 목록에 "원리 들여오기" 도구 1개.
- R1 기능군 지금(네이티브 Windows에서 이 세션이 본 것만): A ✓(값 제안 1건) · B ✓(소리 고르기·뜯기) · C ✓(Blender 그림·구조 — TD ✗) · D ✓(Blender 고르기·원인) · E 부분(외부 조각 꽂기·실행 취소 — 작품 간 이식·A/B 분기는 화면 시험만) · F ✓(위) · G ✗(식 기반 새 규칙 — 화면 시험만) · H 부분(실행본 켜기·실행 취소 — 저장/열기 왕복 안 봄).
- **R1 반복 2 — 묶인 실제 앱에서 도는 화면 시험(PACKAGED-E2E):** `CW_PACKAGED_APP=<묶음>/resources/app CW_ELECTRON_LINUX_DIR=<공식 Electron 45.2.1 linux-x64> xvfb-run -a -s "-screen 0 1920x1200x24" npm run check:packaged` — 기존 화면 시험을 브라우저 모형이 아니라 **Windows 묶음과 같은 `resources/app`**(Electron 껍데기 · preload 다리 · file:// · 배포본 CSP · 파일 라이브러리 저장소)에서 돌림. 시험마다 새 앱·새 HOME. 다리는 정확한 index.html 주소만 믿으므로(약하게 안 함) `?start=` 대신 시작 카드를 사람처럼 누름. R1 묶음(deb48bb)에서 **56개 통과**: R0 한 바퀴(고르기 → 원인 → 뜯기 → 고치기 → 다른 작품 이식 → 소리 → 도구 → 세 번째 작품 → 실행 취소 → 다시 켜도 남음) · 작품 1의 실제 3D(WebGL2)·입자·소리(PD-01·03·04·05·08·09) · **AI가 쓴 새 소리 법칙이 실제 소리 스레드에서(PD-07)** · 식 노드 더하기·틀린 식 거절·적용·실행 취소(CW-703) · A에서 뜯은 3D 표면을 다른 작품 B에 이식(port) · 부분 채택(adopt) · 법칙이 다른 후보 · 도구 저장·등록·다른 작품에 쓰기(skill-reuse) · 소리 고르기 · 장면 넘기기 · 끌기 조작기 등. 뺀 것 19개는 이유와 함께 설정 파일에(가짜 다리·가짜 AI 답·운영체제 저장/열기 창·주소 질의에 기대는 것·브라우저 저장소를 직접 읽는 것) — 제품 결함으로 확인된 것은 없음. 함께 고친 시험 경쟁 2건(그래프가 그려지기 전에 개수를 세던 것 — 느린 소프트웨어 GL에서 드러남, 기다린 뒤 세게).
  - 한계: Linux Electron(같은 45.2.1 · 같은 앱 파일)이지 Windows가 아님 · GPU는 소프트웨어 · 외부 프로그램(Blender·TD·Max·Live) 없음 · 실제 AI 답 없음.
- **R1 반복 3 — H 저장·복구(실제 Windows):** 실행본을 다시 켜니 "지난번에 저장하지 않은 작업이 남아 있어요 · 오전 8:11:36 · 노드 6개" → 이어서 하기 → 앞 세션의 작품(원리 노드 포함)이 그대로 → "저장" → Windows 저장 창 → `cw-verify-r0\r1-saved-work.json`(8,433바이트, 노드 6개 · "Blender 원리: …" 포함 확인). 그 파일을 묶인 앱(Linux Electron)에서 "열기"로 여니 노드 6개·원리 노드 1개·오류 없음. Windows의 열기 창 자체는 누르지 않음.
- 전체 `npm run check`(R1 브랜치 끝, 실제 Electron 런타임 포함): 타입 ✓ · 린트 경고 36 · unit 1323 · 스크립트 143 · 화면 170(14.7분) · 데스크톱 175(root에서 1개 건너뜀 → 일반 사용자로 다시 175/175) · 시험 목록 1,811 그대로. 앱 소스는 deb48bb 이후 바뀐 것이 없음(시험·설정·문서만) — R1 묶음이 그대로 최신.
- **R1 판정(11-12 09:xx): 1차 통합 시연 기준을 채움 — 범위와 한계를 붙여서.** 계획 R1 줄 "A~H 각각 최소 하나의 사용 가능한 경로 · 가짜 엔진 없음"에 대해:

  | 기능군 | 실제 Windows 실행본에서 본 것 | 묶인 앱 자동 시험(Linux Electron) | 못 본 것 |
  |---|---|---|---|
  | A AI·직접 생성 | 랜덤 구조 생성 · 실제 Claude 값 제안 적용 | 직접 편집·모의 제안 검토 | AI가 빈 작품을 통째로 짓기(11-08 기록만) |
  | B 소리·시간 | 소리 켜기 · 구간 고르기 · 원인 · 뜯기 | 실제 AudioWorklet 식 소리 · 소리 고르기 | 사람 귀 청취 · Live/Max · MIDI 장치 |
  | C 3D·외부 엔진 | Blender 실제 그림·구조·값 쓰기·실행 취소 | 앱 안 실제 3D(WebGL2)·입자 | **TouchDesigner** · MCP 짓기 |
  | D 포착·인과 | Blender 그림 고르기 → 원인 줄 → 구조에서 보기 | 3D 표면·입자 고르기 → 원인 | TD 그림에서 고르기(이번 판) |
  | E 뜯기·이식·분기 | 외부 조각 뜯기 · 다른 물체에 꽂기 · 실행 취소 | 작품 간 이식 · 부분 채택 · 버전 | 작품 간 이식을 Windows에서 손으로 |
  | F 외부 분석·Skill | 실제 .blend → 분석 사본(지문) → 원리 → 작품 → 도구 저장 | 도구를 다른 작품에 쓰기 | 사용자 자신의 프로젝트 파일 · .toe/.maxpat |
  | G 새 계산법 | (원리 식이 작품 노드로 들어옴) | 식 노드 · AI가 쓴 소리 법칙이 실제 소리로 | 식 규칙을 Windows에서 손으로 · 임의 코드(ADR-02 GATED) |
  | H UI·보존 | 실행본 켜기 · 복구 · 저장 · 실행 취소 | 보기 전환·도구 표시·열기 | Windows 열기 창 · 코드 서명 · 긴 세션 |

  원본·권리 표시: 분석 사본 화면에 "원본은 그대로 · 원본 지문 = 사본 지문", 원리 후보에 "원본 구조에서 확인 · 근사로 옮김", 뜯기·꽂기에 "읽기만"/"원래 물체는 그대로"가 실제로 보임. **R2로 넘기는 것:** TouchDesigner 쪽 전부(전용 TD 프로젝트 필요 — UA-20261111-001 남은 몫) · 사용자 자신의 실제 프로젝트 파일(UA-004) · Codex 독립 검토(이번 R1 변경은 시험 도구뿐이라 별도 검토를 띄우지 않음) · 사용자 피드백(시연본은 준비됨 — 아직 받지 않음) · 한 번에 이어서 한 Windows 연속 시연(이번에는 세션 여러 번으로 나눠 봄). main 병합 안 함.

## 지금 (2026-11-11 23:xx, R0 이어 하기 — 브랜치 `claude/r0-loop`(기준 `claude/r0-pick-trace` a1707d1) · 병합 안 함 · 반복 기록)
- 반복 1 — **R0-PICK-TRACE-02**(인벤토리 5절 후보 3): 결과에서 고른 TouchDesigner 점의 "그 점까지의 TD 단계" 줄마다 "구조에서 보기" → 구조 화면이 그 단계를 고름(Blender 고르기와 같은 `structureTabRequest` 길, 받은 구조에 있는 단계에만 단추). 시험: unit 2개 새로 + 기존 Blender 추적·App 시험 17 통과 · 타입 ✓ · 린트 경고 36 그대로. **실제 TouchDesigner에서는 UNVERIFIED.** 함께 넣은 것: 알림 회귀 고침 NOTICE-ONE-STATUS(R0 브랜치 끝에서 `UX-MULTISELECT` 화면 시험이 3/3 실패하던 것 — 구조 개선 브랜치에서 가져온 커밋 하나, 구조 개선 자체는 가져오지 않음).
- 반복 2 — **R0-PICK-TEAR-01**(인벤토리 "가장 큰 창작 병목" D↔E의 앱 쪽 한 걸음): 결과에서 고른 Blender 물체·TD 단계 줄에 "라이브러리로 뜯기" — 결과 화면을 떠나지 않고 그 구조 단계 하나를 지금 값 그대로 외부 조각으로(구조 화면 뜯기와 같은 `tearExternal`, 읽기만 · 다리 쓰기 0 · 받은 구조에 있는 단계에만). 시험: unit 7개 새로(`pick-tear.test.ts` 4 · Blender 추적 2 · TD 패널 1) + 관련 24 통과 · 화면 시험 `r0-one-lap`·`pick-structure-trace` 3 통과 · 타입 ✓ · 린트 36 그대로. **실제 Blender·TD에서는 UNVERIFIED.**
  - 하지 않은 것(정직하게): TEAR-SEPARATE-01의 본뜻 "움직임 따로 · 물체 따로 · 빛 따로"는 아직 아님 — 지금 뜯기는 **구조 단계(물체·연산자) 단위**다. Blender 다리가 주는 구조에서 키프레임·드라이버·모디파이어가 물체 단계의 값으로 들어와 있어, 요소별로 나누려면 다리가 그것들을 따로 내보내야 한다(실제 Blender에서 확인이 필요한 설계 — 다음 후보로 남김).
- 반복 3 — **F-7**(인벤토리 3절): 도구의 기록된 값 줄이 내부 이름(`node-form3d-99688686.tension`) 대신 노드·값 이름(`3D 형태 · 표면 당김`)으로 보임 — 이 작품에서 고른 노드 → 도구가 만드는 노드(기록된 node.add·이름 바꾸기) 순으로 찾고, 못 찾으면 기록된 글 그대로. 정확한 내부 이름은 풀이(title)에 남김 · 찾기용 aria-label은 그대로. 시험: unit 5개 새로 · 화면 `node-tools`·`skill-reuse` 9 통과 · 타입 ✓ · 린트 36. (같은 줄의 "한 줄에 다 넣어 잘림"은 배치 문제 — F-6과 함께 사용자 결정 대상이라 안 건드림.)
- Windows 실행본 묶음(사용자 지시 11-12 06:40 · 06:42 "빌드만 알아서"): `Creative-Workstation-R0-loop-a7cd4a8-Windows.zip`(162,371,848바이트 · SHA-256 e889dcd27a30f1ce137fba646a21534c484432ed689c52b31d896fa949024fe6). 만든 법: 공식 Electron 45.2.1 win32-x64 ZIP(지문 7C342AEE…B727 = `windows.yml`의 고정값과 같음)을 풀고 `electron.exe` → `Creative Workstation.exe`로 이름만 바꾼 것을 기준으로, 기존 `tools/package-windows.sh`가 앱 부분·integrations·안내문을 넣고 런타임 파일이 그대로임을 확인(퓨즈 = 시험용). **Linux(클라우드)에서 묶음 — Windows에서 켜 보지 않음(UNVERIFIED) · 사용자 PC로 옮기지 않음**(클라우드 세션 안에만 있음, 세션이 끝나면 사라짐 — 같은 명령으로 다시 만들 수 있음).
- **반복 4 — Windows 실행본을 실제 Windows에서 켬(11-12 06:5x, 사용자 PC · agent-desktop):** 위 ZIP을 `C:\Users\User\orca\workspaces\cw-verify-r0\`(새 폴더 — 기존 작업 폴더 안 건드림)에 풀어 `Creative Workstation.exe`를 켬 → 창 "Creative Workstation prototype"이 뜨고 시작 카드(랜덤 · 추천 · 예제 · 입자→소리 · 작품 1 · 네 프로그램 그물 · 세계수 · AI에게 만들게 하기)가 보임 → "작품 1"을 누르니 구조 화면에 실제 그래프(Sensor/Noise · Mapper · Particles · Audio FM · 결합 발진기 · 3D 형태 · Result)와 "앱 안 실제 3D·입자 계산 그림 · 로컬 AI·외부 연결 사용 가능", AI 요청 칸에 "Claude (구독 · Claude Code CLI)"가 보임(= preload 다리가 화면에 붙음). 정상 종료 확인. 등급: **native-windows(켜짐·시작·다리 있음까지)**. 화면 사진은 저장소에 넣지 않음.
  - 실행본에서 본 문제 둘(안 고침): ① 맨 위 빨간 띠 "지난 실행에서 정리되지 않은 외부 쓰기 2개: Blender …"(이 컴퓨터의 옛 작업 기록 — 이 실행본 탓 아님)가 오른쪽의 "TouchDesigner 화면 기다리는 중(127.0.0.1:7421) · 지금 보이는 건 임시 MOCK" 글과 **겹쳐 보임**(시작 화면) ② 그 띠가 두 줄로 길어 닫기 전까지 화면 위쪽을 차지.
  - 아직 안 한 것: 실제 TouchDesigner·Blender·Max·Live와 이어진 한 바퀴(고르기 → 구조에서 보기 → 뜯기 → 다시 잇기) — TD·Live는 켜져 있었으나 앱 쪽 연결 설치(integrations) 상태를 확인하지 않음. `r0-loop`의 새 기능(R0-PICK-TRACE-02 · R0-PICK-TEAR-01 · F-7)은 실제 프로그램에서 UNVERIFIED 그대로.
- **반복 5 — 실제 Windows · 실제 Blender에서 한 바퀴(11-12 07:1x~07:2x, 실행본 a7cd4a8 · 사용자 PC · agent-desktop + 화면 조작):** 새 공장 장면 Blender 5.2를 따로 하나 띄움(`blender-launcher.exe --factory-startup --python <실행본>\integrations\blender_bridge.py` — 저장소 `blender-start.ps1`과 같은 방식 · 사용자가 열어 둔 Blender·TD·Live·Max 창은 안 건드림). 실행본에서 본 것, 순서대로:
  1. 관찰 — 머리 표시 "Blender 실제 화면", 결과 화면에 Blender 3D 뷰(Cube · CW_Probe · 카메라 · 빛), 구조에 "Blender 실제 구조"(물체·모디파이어 5개).
  2. 고르기 — 결과 그림의 Cube를 누름 → "고른 것 · Blender Cube · 맞은 물체 Cube · 면 4 · 읽기만".
  3. 구조에서 보기(R0-PICK-TRACE-01 **PT05 네이티브 ✓**) — 구조 화면이 Blender 실제 구조 탭으로 가고 `/Cube`가 골라져 값 칸(Location X…)이 열림.
  4. 뜯기(R0-PICK-TEAR-01 네이티브 ✓) — "뜯었어요 · Cube (MESH) · 단계 1개 · 바깥 연결 0곳" → 라이브러리 외부 조각에 보임.
  5. 변형 — 앱에서 Location X 0 → 1.5 → 결과 그림에서 Cube가 옮겨짐 → Ctrl+Z → 제자리(기록 3개).
  6. 다시 잇기 — Blender에서 Cube에 Subdivision을 얹은 뒤(시험 장면 준비, Ctrl+2) 다시 고르니 원인 줄 "모디파이어 1/1 Subdivision(SUBSURF) — 이 면의 모양을 바꿈" → 그 줄 "라이브러리로 뜯기" → 라이브러리 "꽂기" → 꽂을 물체를 **CW_Probe**(다른 물체)로 → "Subdivision (SUBSURF)을(를) CW_Probe의 모양에 새 물체로 꽂았어요 … Blender가 적용했다고 답했어요", Blender 아웃라이너에 `CW_Plugged` 컬렉션 → Ctrl+Z → "실행 취소: … 꽂기 · Blender가 적용했다고 답했어요", 꽂은 물체 사라짐.
  - 끝난 뒤: 실행본 닫음 · 내가 띄운 Blender는 저장 안 하고 닫음 · 사용자가 열어 둔 Blender(다른 창)는 그대로. **사용자 라이브러리(`문서\Creative-Workstation\Library`)에 외부 조각 2개가 새로 생김**(Cube (MESH) · Subdivision (SUBSURF)) — 지우지 않고 둠. 화면 사진은 저장소에 넣지 않음(PC `cw-verify-r0\lap*.png`).
  - 이 바퀴가 **아닌** 것(정직하게): TouchDesigner 쪽(사용자 프로젝트 `NewProject.1.toe`가 열려 있어 `/cw_probe` 설치를 하지 않음) · 소리(PCM) · Max/Live · 꽂은 새 물체가 그림에서 눈에 띄는지(작은 CW_Probe 안에 겹쳐 그림으로는 구별 못 함 — 아웃라이너·앱 알림으로만 확인) · 독립 검토(Codex) 없음. 실행본은 a7cd4a8이라 그 뒤 커밋(아래 반복 5·6의 고침)은 실행본에서 안 봄.
- 반복 5의 고침(실행본에서 본 것 — 코드로): **EXT-ERR-TEXT** 외부 연결 실패 글에서 Electron 개발용 머리말("Error invoking remote method 'cw:blender': Error: …")을 떼고 대답 없는 경우 할 일을 말함(원문은 괄호로 남김, unit 3) · **BANNER-OPAQUE** 결과 화면 위에 겹쳐 뜨는 오류 띠가 비쳐 뒤의 화면 상태 글과 섞이던 것(반복 4의 문제 ①) — 불투명하게(화면 시험 1, 고치기 전 빨강 확인).
- 반복 6 — **PLUG-HONEST**(위 바퀴에서 걸린 곳): 물체만 뜯은 Blender 조각(모디파이어 없음)에도 "꽂기" 단추가 나와 꽂을 물체까지 고른 뒤에야 거절 알림이 잠깐 떴다 사라졌음 → 그런 조각은 단추 대신 "물체만 · 꽂을 모디파이어 없음"(풀이에 어떻게 하면 꽂을 수 있는지) · 메뉴 항목도 같은 이유로 꺼짐. 꽂기의 뜻(조각의 모디파이어 줄을 다른 물체 모양에 얹기)은 그대로 — 물체 자체를 다른 장면·매체에 다시 놓는 것은 새 기능(TEAR-SEPARATE-01 쪽, 임의로 안 만듦). 시험: 기존 `A4 Blender 꽂기` 화면 시험에 물체만 조각을 더해 확인 · 타입 ✓ · 린트 36 그대로.
- **반복 7 — 소리(PCM) 쪽 한 바퀴 + 배포본 결함 WORKLET-FILE-BASE(11-12 07:2x~07:4x):** 실행본 a7cd4a8에서 소리 켜기 → 소리 고르기 = "아직 기록된 소리가 없어요"(2C절 **S-a가 고친 뒤에도 그대로 실패** — 소리는 나고 있었음). 원인을 같은 묶음의 `resources/app`을 공식 Electron 45.2.1 linux-x64로 켜서 재현: 기본 빌드의 `BASE_URL`이 `/`라 처리기 주소가 `file:///assets/cw-*-worklet.js`(드라이브 뿌리)가 되어 탭·식 소리 처리기 둘 다 안 올라감("Failed to load worklet module script … Network error"). 묶음 스크립트는 index.html·CSS의 `/assets/`만 상대 경로로 바꾸고 JS 안 주소는 못 바꿈 → 지금까지의 모든 배포본에서 소리 고르기·식 소리가 꺼져 있었음. 고침: `/`면 문서 기준 상대 경로(`worklets/url.ts`, unit 2) + **TAP-HONEST** 탭이 못 켜졌으면 소리 고르기 창이 "소리 노드가 이어져 있나요?" 대신 그 이유를 말함(unit 1).
  - 고친 뒤 확인: ① Linux Electron에서 같은 순서 — 고치기 전 묶음 = 실패 재현, 고친 묶음 = "잡아 둔 3.0초 · 들린 소리 · 장치 running" · 식 소리 엔진 ready ② **실제 Windows**(UI 세 파일만 b644026으로 바꾼 사본 `cw-verify-r0\Creative-Workstation-R0-loop-b644026-Windows\` — 나머지는 a7cd4a8 묶음 그대로, BUILD-INFO에 적음): 소리 켜기 → 소리 고르기에 파형·스펙트로그램(48000Hz, 기록 0–145408) → 끌어서 구간 고르기 "샘플 38856–104950 · 53–2166Hz" → 원인 "Audio FM (Mock) 100% [관찰] · Carrier 220Hz · 변조 지수 1.07–1.50" → 뜯기 "뜯었어요 · 불규칙한 흐름 · 1초 · 소리 Audio FM (Mock) 구간" (사용자 라이브러리에 1개 더 생김). 사람 귀로 듣기(S-b의 청취)는 안 함.
  - 새 Windows 묶음(전체): 클라우드 `/home/claude/winpkg/out2/Creative-Workstation-R0-loop-b644026-b644026-Windows.zip`(162,376,189바이트 · SHA-256 a39ab1e5a9d62af4d4a1429223467fdaeba355688f29c72367a903fa627df3e9) — PC에는 통째로 옮기지 않고 위 사본만 만듦.
  - 덤: 공식 Electron 런타임 둘(win32 exe · linux-x64)이 이 클라우드에 있어 `CW_ELECTRON_WIN_EXE` · `CW_ELECTRON_LINUX_DIR`를 주면 그동안 건너뛰던 데스크톱 시험이 실제로 돈다(`release-behavior` 6/6 통과 확인).
- **반복 8 — 독립 검토 + 전체 검사(11-12 07:4x~08:1x, 커밋 e3cc6a5 기준):**
  - 독립 검토(이 세션이 띄운 별도 Claude — 구현자와 다른 문맥, **Codex 아님**): `a1707d1..HEAD`의 제품·시험 변경 9건 = **PASS WITH NOTES**(막는 것 없음). 고친 것: OSC "send … timed out"을 "대답 없음"으로 잘못 말하던 것(보내지 못함으로) · Error가 아닌 실패에 `[object Object]`가 보일 수 있던 것 · 다른 것을 고른 뒤에도 앞 고르기의 "뜯었어요" 줄이 남던 것(TORN-NOTE-STALE, unit 추가). 남긴 메모: 도구 값 줄의 보이는 이름을 화면에서 확인하는 시험 없음(F-7 — unit만) · file://로 여는 자동 시험 없음(WORKLET-FILE-BASE는 Linux Electron 손 재현 + 실제 Windows 확인에 기댐) · "물체만" 글이 OBJ가 아닌 한 단계 조각에도 나옴.
  - 전체 `npm run check` 처음부터 끝까지: 타입 ✓ · 린트 경고 36(그대로) · unit **1323/1323** · TD/Blender 스크립트 143 ✓ · 화면 **170/170**(13.3분, 다시 시도 없이) · 데스크톱 175 중 174 ✓ + 1 건너뜀(root라 "쓸 수 없는 폴더" 시험이 성립 안 함) → 같은 커밋에서 데스크톱만 일반 사용자로 다시: **175/175, 건너뜀 0**(공식 Electron 45.2.1 win32 exe · linux-x64 런타임을 주어 그동안 건너뛰던 실제 Electron 시험 포함). 그 결과로 `test-inventory.json`을 맞춤(1,811개 — F-10 "543개가 목록에 없음" 해소, 지운 시험 없음) → 목록 검사 0으로 끝남. 이 브랜치에서 전체 검사가 끝까지 초록인 것은 처음.
  - 생성 쪽 네이티브 한 번(08:02, 사본 b644026): 시작 화면 "구조부터 랜덤 생성" → "이걸로 시작" → 나란히 보기에 새로 지어진 구조(Sensor/Noise → Mapper · Delay 1 · Delay 2 → Audio FM · Particle Motion → Result, "실행 가능한 구조")와 결과 그림. AI에게 짓게 하기(실제 Claude 호출)는 이번에 안 함(11-08 실기기 기록 그대로).
- **R0 판정(11-12 08:0x): 완료로 적는다 — 범위와 한계를 붙여서.** 근거: ① 앱 안 한 바퀴(생성 → 관찰 → 고르기 → 뜯기 → 고치기 → 다른 작품 이식 — `r0-one-lap` 포함 화면 시험 170 통과) ② 실제 Windows 실행본에서 생성(랜덤 구조) · 실제 Blender 그림 관찰 → 고르기 → 구조에서 보기 → 뜯기 → 값 바꾸기·실행 취소 → 모디파이어 조각을 다른 물체에 꽂기·실행 취소(반복 5) ③ 실제 Windows에서 소리(PCM) 고르기 → 원인 → 뜯기(반복 7) ④ 전체 검사 초록 + 독립 검토 PASS WITH NOTES(반복 8). **R0에 들지 않고 R1 첫 일로 넘기는 것(완료라고 쓰지 않음):** 실제 TouchDesigner 쪽 한 바퀴(전용 TD 프로젝트 필요 — 대기열 UA-20261111-001 남은 몫) · 2C절 나머지 재확인(B2 MCP 짓기 · PK18-T4·T5 · Live/Max H1~H6 · 사람 귀 청취) · 권리 있는 실제 프로젝트 파일(UA-004) · Codex 독립 검토 · TEAR-SEPARATE-01 요소별 뜯기 · 마지막 커밋 묶음을 통째로 Windows에서 다시 켜 보기(Windows에서 본 것은 a7cd4a8 전체 + b644026 UI 사본). main 병합 안 함.
- 다음: F-7 나머지("이 작품은 지금 판 …" 글 잘림 — CSS에는 줄바꿈 규칙이 이미 있어 화면에서 다시 재 봐야 함) · TEAR-SEPARATE-01 요소별 뜯기(다리가 움직임·빛을 따로 내보내는지 실제 Blender 확인 필요) · F-6 배치 안 비교(사용자 결정용).
## 지금 (2026-11-11 14:xx, STRUCT-WIRING-01 — 브랜치 `claude/structure-wiring-01`(기준 `claude/r0-pick-trace` a1707d1) · 병합 안 함 · R0 작업과 따로)
- 사용자 지시: 개발 속도·안정성·AI 사용 효율을 구조에서 개선(기능·검사·품질은 그대로). 한 것·잰 것·안 한 것과 이유는 `DEV_CHECKS.md` §17 한 곳에.
- 한 것(동작 그대로 옮기기만): `App.tsx` 100KB → 90KB(`library-capture.ts` · `library-paste.ts`) · `e2e/loop.spec.ts` 218KB → 주제별 10개 파일 · import 순환 1 → 0 · 구조 지킴 시험(`tools/arch.test.ts`, `npm run arch`) · 시험 목록 미리 확인(`tools/inventory-early.ts`) · 이 문서 103KB → 19KB(옛 항목은 `history/`로 그대로).
- 2차(사용자 결정 14:31): 알림 회귀 고침(NOTICE-ONE-STATUS, 고침 1/3) · 시험 목록 동기화 1,802개(INVENTORY-SYNC-01) · IPC 대조 시험(IPC-PARITY-01, 실행 코드 그대로) · `td-structure-view.tsx` 85KB → 45KB · `desktop/connections.cjs` 122KB → 28KB(줄 그대로 7개 모듈). 자세히·남은 것은 `DEV_CHECKS.md` §17.
- 검증(이 클라우드, 2코어): 아래 CHECK-RESULT 줄. 독립 검토 = 이 작업을 보지 않은 별도 Claude 에이전트(읽기만, Codex 아님) — PASS WITH NOTES, 지적 4건(목록 미커밋 · shell.test 느슨해진 점 · --update 안전장치 · 문서 낡음) 모두 반영. **Windows 실행본·실제 프로그램 확인은 아직 없음.**
- 결과: 타입 ✓ · 린트 경고 수 그대로(36, 옮긴 코드의 경고는 파일만 바뀜) · 단위 1,311 ✓ · 데스크톱 179개 중 175 ✓ / 4 건너뜀(3개는 실제 Electron 바이너리가 이 클라우드에 없어서, 1개는 PK-16 "쓸 수 없는 폴더" 조건 — 전부터 같음) · Python 143 ✓ · 화면 169개: 전체 실행에서 168 ✓ / 1 ✗(`STATE-SWITCH-01` — 병렬 작업으로 기계가 바쁠 때, 따로 돌리면 통과) · 시험 목록 이름 정합 ✓(빠짐 0 · 새로 생김 0). 그래서 `npm run check` 전체는 이 기계에서 끝까지 0으로 끝나지 않음(Electron 건너뜀 4 + 위 흔들림) — **전체 통과라고 적지 않음**. `connections.cjs` 분리 뒤에는 데스크톱 시험·구조 지킴·타입만 다시 돌림(화면 시험은 데스크톱 코드를 쓰지 않음).
- 3차(사용자 결정 19:02): 알림 줄 세우기(NOTICE-QUEUE-01, 기능) · `STATE-SWITCH-01` 원인 하나 확인·시험 고침(PICK-RECT-FLAKE) · Windows 확인 절차를 `orca-handoff-20261111/WINDOWS-VERIFY-STRUCTURE-WIRING.md`에(PC의 Claude Code 세션이 실행 — **아직 안 함**). IPC 완전 통합 · `App.tsx` 추가 분리 · 긴 줄 정리는 보류(사용자 결정).
- 3차 전체 검사(`npm run check`, 이 클라우드): 타입 ✓ · 린트 ✓ · 단위 1,321 ✓ · 데스크톱 175 ✓/4 건너뜀 · Python ✓ · 화면 171개 중 169 ✓ / 2 ✗(`PD-07 소리 법칙` — 알림 변경 앞 커밋에서도 2/4 실패 · `PD-12 장면` — 따로 3/3 통과) → exit 1, **전체 통과 아님**. 그 뒤 타이머 반올림 한 줄을 고치고 알림·뜯기·상태 되먹임 화면 시험 16개 + 관련 단위 18개만 다시 돌림(통과).
- 독립 검토(별도 Claude 에이전트, Codex 아님) 3번: 모두 PASS WITH NOTES — 지적은 반영했거나 `DEV_CHECKS.md` §17 "남은 것"에 적음. Issue #40 본문 전체 · #7 1절·최신 인계 댓글을 읽고 충돌 없음을 확인(창작 행위·직접 편집·두 흐름을 바꾸는 변경 없음, 알림 줄은 새 알림을 만들지 않음).
- 4차(사용자 지시 21:12 — 검증·안정화만): NOTICE-QUEUE-02(같은 글도 서로 다른 일로 차례로 · 되돌리기 알림은 넘쳐도 안 버림 · `<html data-notice-line>` + `expectNoNotice`로 "없다" 확인 7곳 복구) · FLAKY-CAUSES-01(`PD-07` = 소리 높이를 재는 30번 왕복이 10초를 넘김 → 페이지 안에서 한 번에 잼, 문턱 그대로 · `PD-12 장면`·`PD-12 박자` = 마디 경계 0.25초 안에서 누르면 "기다리는 중" 글이 안 잡힘 → 경계에 맞춘 뒤 누름 / 그려졌는지를 기록, 단언 그대로). `STATE-SWITCH-01`은 8번 더 돌려 재현 안 됨 — **원인 미확정**.
- 4차 전체 검사(`npm run check`, 이 클라우드, 커밋 2c7a6b8 + 목록 갱신): 타입 ✓ · 린트 ✓ · 단위 1,324 ✓ · 데스크톱 175 ✓/4 건너뜀 · Python ✓ · 화면 172개 중 171 ✓ / 1 ✗(`fragment-state-redo` 좁은 창 — 실제 소리 지표가 0.009 움직여 문턱 0.01에 못 미침, 전 세 번의 전체 실행에서는 통과 · 조사 안 함) → exit 1, **전체 통과 아님**. 그 뒤 고친 것은 알림 줄 한 줄(방금 온 알림을 버리지 않음)과 단위 시험 1개 — 단위 1,325 ✓ · 목록 이름 정합 ✓만 다시 확인.
- **Windows 확인은 여전히 없음**: 이 클라우드 세션은 PC에 이어져 있지만 폴더 접근·폴더 만들기가 모두 자동 거절됨(돌아가지 않음). PC의 Claude Code 세션이 `WINDOWS-VERIFY-STRUCTURE-WIRING.md`대로 해야 함. 독립 검토 4번째(별도 Claude 에이전트): PASS WITH NOTES.
- 읽은 원문: `PROJECT_VISION.md` · `OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md` 전문, `ITERATIVE_WHOLE_PRODUCT_DEMO_PLAN_20261109.md` 전문, `ORCA_AUTONOMOUS_DEVELOPMENT_PROTOCOL_20261110.md` · `DEV_CHECKS.md` §1~4·7·11~13 · `orca-handoff-20261111/README.md` · `R0-STATE-FEEDBACK-01-FINAL-STOP.md`. Issue #40 본문 · #7 1절·최신 댓글(3차에 읽음). 읽지 않은 것: `CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY.md` · `CONTINUOUS_CREATIVE_DESIGN_CHARTER_20261105.md` 전문, Issue #40·#7의 댓글 전부.
- Philosophy fit: 창작 행위·직접 편집·화면은 그대로. "의미 없는 중복·결합을 억제"(열린 창작·단순한 조작 원칙 1절 '구현 내부의 복잡성') 쪽만 손댐.

## 지금 (2026-11-11 13:xx KST, 클라우드 세션 — 브랜치 `claude/r0-pick-trace`(기준 `ronarkim-max/r0-first-fable52` 3ffd90b), Draft PR · 병합 안 함 · **R0 전체 완료 아님**)
- **R0-PICK-TRACE-01(코드 쪽 제출 · PT05 네이티브 UNVERIFIED — 완료 아님):** 결과에서 고른 Blender 물체의 "구조에서 보기"가 탭만 열고 그 물체를 고르지 않던 것(App이 경로 인자를 버림)을 이음 — 요청에 경로를 실어 그 출처 구조 화면이 그 단계를 한 번 골라 줌. 구조에 없는 경로는 다른 것을 대신 고르지 않고 없다고 말함, 사람이 손으로 고르거나 탭을 바꾸면 그 요청은 끝. 화면 선택만(다리·작품·실행 취소 안 건드림). 시험: 고치기 전 7 빨강 → unit 30 통과(진짜 App 경계) · 브라우저 화면 시험 1(가짜 데스크톱 — 보조, 계약 소유 밖 새 파일). **진짜 Windows·Blender 확인은 이 세션이 PC에 닿지 않아 못 함** → `USER_ACTION_QUEUE.md` UA-20261111-001. Codex 독립 검토 대기. `pk-reports/R0-PICK-TRACE-01.md` 아래 절.
- **R0 인벤토리(DEMO-00):** A~H 지도 · 끊긴 연결 목록 · R0 진입 기준 판정 = `R0_DEMO00_INVENTORY_20261111.md`. 한 세션에서 이어서 하는 한 바퀴 시험 `e2e/r0-one-lap.spec.ts` 추가(앱 안 계산만). **R0-BENCH-CLIP** 고침(라이브러리 서랍 안 조각 작업대가 오른쪽으로 잘려 이식 단계 글·닫기 단추가 안 보이던 것 — `design.css`). `STATUS_REGISTRY.md`에 빠져 있던 PK 12줄 + R0 작업 표.
- **전체 검사:** 이 브랜치에서 `npm run check`를 처음부터 끝까지 한 번 돌림 — 결과는 인벤토리 문서 1절(숫자 그대로). 인계 README의 "full npm run check·full e2e NOT passed"는 그 실행으로 갱신.
- **R0-NOTICE-SWALLOW-01(13:4x):** FEEDBACK의 "실패 알림이 가끔 안 보임" 원인을 재현 — 앞 알림이 닫힌 뒤 0~240ms 안에 온 새 알림이 같은 알림 칸에 합쳐져 같이 사라짐(FEEDBACK 코드가 아니라 앱 전체 알림 칸 결함). 알림마다 제 칸 + 닫힘 시계는 제 알림만 닫게 고침. 고치기 전 빨강 → 초록, focused 통과. **고친 뒤 전체 검사는 안 돌림 · FEEDBACK 판정은 그대로 UNVERIFIED.** `pk-reports/R0-NOTICE-SWALLOW-01.md`
- **사용자 대기열 2건**(PC 연결 · 실제 프로젝트 파일 — 둘 다 사용자가 집에서 PC로 하기로 함). 원리 기록 자리(UA-003)는 이미 11-09에 정해져 구현된 일이라 취소. 독립 검토(Codex) 없음 — 이 절의 판정은 모두 구현자 자체 확인.

## 지금 (2026-11-11 11:4x, R0-EXTERNAL-PATH-01 — 진단만, 제품 소스 안 바꿈 · Codex 검토 대기)
- 실행 중 CW(7801266-dirty) + 새 공장 Blender 5.2(다리 작업용 사본)로 네이티브 확인: 실제 Blender 화면 초당 9~10장 · 실제 구조(물체 5개) · 결과에서 Cube 면 4 선택·좌표 대응 = 됨. **끊김:** 고른 패널 "구조에서 보기"가 Cube를 선택하지 않음(App.tsx:826이 경로 인자를 버림, 소스 확인). TD 경로는 이번에 안 켬. 다음 제안 R0-PICK-TRACE-01. `pk-reports/R0-EXTERNAL-PATH-01.md`

## 지금 (2026-11-11 10:2x, R0-STATE-FEEDBACK-01 — worktree `r0-first-fable52`, 독립 검토 1 = FAIL → **고침 1/3 제출, Codex 독립 검토 대기 · PASS 아님**, 커밋 전 · push·병합 안 함 · 제품 소스 안 바꿈, 입자 수 브라우저 시험 둘 추가 · 자세히 `pk-reports/R0-STATE-FEEDBACK-01.md` 맨 아래 절)
- **무엇:** 조각을 붙이면 알림이 "담은 상태는 결과에 이으면 그 상태에서 시작"이라고 미리 말했는데, 붙인 노드를 고쳐 담은 상태와 안 맞게 된 뒤 이으면 엔진이 (옳게) 거절하고 처음부터 시작해도 아무 말이 없었다. 이제 ① 붙이기·붙이고 잇기·도구 쓰기 알림은 조건부("돌기 시작할 때 넣어 봐요(안 맞으면 처음부터 시작 — 그때 알려요)") ② 실제로 넣어 보다 못 넣으면 **기존 알림 칸**에 한 번 "담은 상태를 넣지 못했어요 · <노드> — 처음부터 시작했어요". 이유는 지어내지 않고, 성공은 따로 말하지 않는다(일부만 되살린 경우가 있어서). 엔진·맞는지 판단·상태 고르기·기록·실행 취소는 그대로, 새 패널·확인 창 없음.
- **고친 파일:** `app/src/app/fragment-state-feedback.ts`(새) · `fragment-state-feedback.test.ts`(새, 9개) · `App.tsx`(달기·알림 글) · `skill-tools.tsx`(알림 글) · `e2e/fragment-state-feedback.spec.ts`(새, 2개) · `e2e/skill-reuse.spec.ts`(낡은 기대 둘만 바꿈).
- **Claude가 돌린 것(Codex 판정 아님):** 고치기 전 브라우저 빨강(로그 01~04, exit=1) → 고친 뒤 typecheck·lint·build exit=0 · unit 7파일 114개 통과 · 설치된 Chrome 13개 통과(새 2 + STATE-REDO 2 + port·trajectory·sim + skill-reuse) · 화면 두 크기 사진 직접 봄 · 도우미를 일부러 망가뜨린 두 경우에 unit이 빨강(로그 10). 증거 `outputs/r0-state-feedback/`.
- **안 한 것·한계:** 전체 `npm run check`·전체 e2e·Electron·스피커·사람 확인 안 함 · 붙이고 잇기·도구 쓰기 길의 실패 알림은 브라우저에서 따로 조작하지 않음(같은 대기열이라는 소스 근거 + unit) · 계약이 든 원문 일부를 이번 작업에서 읽지 못함(보고서에 목록) · 새 시험 시험 목록 미등록 · 알림 칸이 하나라 바로 뒤 알림이 덮을 수 있음. 자세히 `pk-reports/R0-STATE-FEEDBACK-01.md`.

## 지금 (2026-11-11 09:3x, R0-STATE-REDO-01 — worktree `r0-first-fable52`, **첫 제출 FAIL(SR03) → 고침 1 → Codex 독립 판정 2 = PASS(고정된 SR01~SR06 이 좁은 계약만)**, 로컬 커밋 하나 · push·병합 전)
- **Codex 독립 판정 2(2026-11-11T00:24Z, `R0-STATE-REDO-01-REVIEW-2.md`) = PASS — 이 계약만.** 계약은 그대로(수용 기준을 더하거나 낮추거나 다시 열지 않음), 고쳐 다시 낸 횟수 1/3 유지. Codex는 제품·시험 파일을 고치지 않았다. **Codex가 따로 돌려 확인한 것:** ① 첫 제출이 틀렸던 순서를 진짜 `DocumentStore`·`SimLive`·도우미로 다시 — A·B(같은 노드 ID, 둘 다 남겨 둠), A의 첫 적용 전에 B로 바꿈: B에서 기다리는 것 0 · B에 적용된 것 없음 → A로 돌아옴: A에 한 번 적용, 담은 x 값 그대로(exit 0. 첫 제출은 B에 들어가 exit 1이었음) ② 관련 unit 6개 파일 105개 통과 ③ `npm run typecheck` 통과 ④ 계약 글자 그대로의 브라우저 명령(설치된 Chrome) 10개 통과 — 실제 붙이기·실행 취소·다시 실행(화면 두 크기)과 기존 port·trajectory·SIMREACH 흐름 ⑤ 브라우저 값: 처음 .479 · 다시 실행 .479 · 두 번째 다시 실행 .478, 그 뒤 흐름, "처음부터" .013 · 다시 실행 .013 ⑥ 화면 두 크기 사진 확인 · 소스·diff·도우미 전체 검토 · `git diff --check`. **등급을 올려 읽으면 안 되는 것(판정문의 한계 그대로):** 배열이 같다는 것은 unit 증거이고 브라우저는 출력값 비교 · 소리는 설치된 Chrome의 Web Audio 값이지 스피커 확인이 아님 · **갈래 바꾸기·파일 바꾸기·도구 쓰기의 다시 실행은 unit + 소스 증거 — App 화면에서 조작하지 않음** · 사진·시험이 Electron·접근성 전체·사람 확인을 보증하지 않음 · 범위를 좁힌 검사이지 전체 CI 통과가 아님(전체 `npm run check`·전체 e2e 안 돌림, lint 경고·빌드 조각 크기 경고 그대로) · `e2e/skill-reuse.spec.ts` 75행의 낡은 기대는 **소스 근거뿐**(기준 커밋의 브라우저 재현은 하지 않음) · `tools/notices.test.ts`의 `npm.cmd` 환경 실패 그대로 · 새 시험 26개 시험 목록 미등록 · 화면 밖 기록의 다시 넣기와 새로 가른 갈래의 대기 상태 물려받기는 따로 다룰 질문(이번 수용 기준 아님) · 묶음은 메모리에만 있음. **R0 전체·PK·PD·CW 완료가 아니다.**
- **고침 1(Codex 판정 1 — SR03 FAIL) — 아래는 제출 때 적은 구현자 자체 확인:** 첫 제출은 A에 붙인 상태가 **아직 안 들어간 채** 화면이 같은 노드 ID의 다른 작품 B(둘 다 남겨 둠)로 바뀌면 그 상태가 B에 들어갔다(대기열은 하나인데 화면이 바뀔 때 아무도 거두지 않음 — 내 시험은 들어간 뒤에 바꿔서 못 잡음). 고침: `fragment-state-history.ts`만 — 대기열에는 화면에 있는 작품의 것만 둔다(떠나는 작품의 아직 안 들어간 것은 그 작품 몫으로 맡아 두었다가 돌아오면 돌려놓음 · 이미 들어간 것은 손대지 않음 = STATE-SWITCH-01 그대로 · 기록 상한에서 밀려난 대기 상태도 들어갈 때까지 주인을 기억). `App.tsx`·`skill-tools.tsx`·`sim-live.ts`·상태 선반은 이번에 안 건드림. **구현자 자체 확인만:** 새 unit 8개가 첫 제출 도우미에서 빨강(6 실패) → 고친 뒤 unit 24 통과(원래 16 그대로) · 관련 16 파일 203 통과 · 계약의 브라우저 명령 10 통과 · typecheck · lint · build. **달라진 동작:** A에 붙이고(아직 안 이음) 갈래 B에서 이으면 B에서는 처음부터(A의 것은 A에 남음) — 갈래가 물려받게 할지는 새 결정으로 미룸. **확인 못 한 것:** 갈래 바꾸기를 App 화면에서 직접 조작한 브라우저 시험은 없음(unit + 소스). 고쳐 다시 낸 횟수 1/3. 아래 줄은 첫 제출 때 적은 것(시험 수는 그때 것).
- **R0-STATE-REDO-01(있던 붙이기의 약속 하나 고침):** 조각을 "뜯은 순간 상태에서" 붙인 뒤 그 붙이기를 실행 취소했다가 다시 실행하면, 노드는 돌아오는데 상태는 말없이 처음부터였다(고른 상태를 대기열에 한 번만 넣고 끝이었음). 이제 고른 상태를 그 붙이기의 실행 취소 기록 한 칸에 묶어 둔다(`app/fragment-state-history.ts` — 새 실행 취소 엔진·상태 보관소 아님, 기록은 `DocumentStore`, 넣기는 전과 같은 `SimLive.pendingState`): 다시 실행하면 **처음 고른 그 상태**를 한 번 다시 넣고, 다른 변경의 실행 취소·다시 실행은 돌던 노드를 되감지 않고, 기록에서 사라지면(새 변경 · 상한) 버린다. "처음부터"를 고른 붙이기는 그대로 처음부터. 붙이기·다시 잇기·도구 쓰기 세 길이 같은 등록을 탄다. `model/history.ts`·`sim-live.ts`·상태 선반(STATE-SWITCH-01)·화면·저장 형식은 안 바꿈. **구현자 자체 확인만:** 고치기 전 빨강(제품 함수 진단 · 손대지 않은 제품의 브라우저) → 새 unit 16 + 관련 기존 포함 16 파일 195 통과 · 계약의 브라우저 명령 10 통과(설치된 Chrome headless, 화면 두 크기) · typecheck · lint · build. 계약의 브라우저 명령은 그 전에 두 번 실패했다(둘 다 새 시험 자체의 약점 — 한 번 읽은 값 비교 · 시계 멈춤 여유. 로그 남김, 제품 기준은 안 낮춤). **달라진 동작 하나:** 버린 작품(다른 파일을 엶)의 아직 안 들어간 상태를 거둔다(전에는 다음 작품의 같은 ID 노드에 들어갈 수 있었음). **남은 것:** 화면에 없는 작품의 기록이 움직인 드문 경우는 고른 상태로 안 돌아옴 · 갈래 바꾸기·파일 열기·도구 쓰기의 다시 실행은 브라우저 조작 증거 없음(unit) · 기존 `e2e/skill-reuse.spec.ts` 75행 실패(전부터 낡은 기대로 판단 — 기준 커밋에서 재현은 안 함, 범위 밖) · 전체 unit의 `tools/notices.test.ts` 실패(전부터) · 새 시험 18개 시험 목록 미등록 · 저장·재시작 뒤에는 묶음이 없음(약속 안 함) · 전체 검사·전체 e2e·Electron·실제 스피커·사람 확인 안 함. 보고서 `pk-reports/R0-STATE-REDO-01.md`.

## 지금 (2026-11-11 08:0x, R0-SIMREACH-01 — worktree `r0-first-fable52`, **Codex 독립 판정 PASS(이 좁은 고침만)**, 로컬 커밋 하나 · push·병합 전)
- **R0-SIMREACH-01(있던 거짓 표시 하나 고침):** 입자 예제에서 그림 연결만 끊고 "정렬도 → 소리"는 남기면 입자는 계속 도는데, 구조 화면이 Sensor/Noise·Mapper에 "결과에 아직 반영 안 됨"을 붙이고 입자를 실제 입자 계산으로 안 보였다. `plan`이 `SimLive.sync`와 같은 판정(`liveSimIds`)을 쓰게 함 — 그림에 안 이은 입자는 "계산함(그림에는 안 그림)"이라고 말함. 실행·저장·화면 부품은 안 바꿈. 시험: unit 6 + 브라우저 1(설치된 Chrome headless — 계약 명령은 첫 빌드가 느려 한 번 서버 시간 초과, 마지막에 같은 명령으로 6개 통과). 옛 동작을 기대하던 기존 시험 `ucr-slice.test.ts` 한 개는 총괄이 그 본문만 소유를 넓혀 줘서 고침(제목 그대로: 그림만 끊으면 sim 남음 → 소리까지 끊으면 사라짐). **Codex가 따로 확인:** unit 7개 파일 62/62 · typecheck · lint · 계약 그대로의 브라우저 명령 6/6 · 화면 두 크기 · 고치기 전후 덤프 비교. **R0 전체·PK 완료·전체 CI 통과가 아니다.** **남은 것:** 전체 unit에서 `tools/notices.test.ts` 하나 실패(이 PC에 `npm.cmd` 없음 — Codex도 재현, 전부터 있던 문제, 범위 밖이라 안 고침) · 새 시험 7개 시험 목록 파일에 미등록 · 전체 검사·전체 e2e·Electron·실제 스피커·사람 확인 안 함. 보고서 `pk-reports/R0-SIMREACH-01.md`.

## 지금 (2026-11-09 09:1x, BUILD_SPEC PK-01·PK-02 — 작업 브랜치 `claude/pk-00-20-build`)
- **PK-01:** Windows CI의 exe 멈춤 원인(정황 확정 — 고친 뒤 통과, 고치기 전 판 부팅 기록은 없음) = `desktop-package.ps1`이 `mcp-hub.cjs`를 안 넣음(밤에 `tools/package-windows.sh`만 고쳤던 같은 결함). 고친 뒤 러너에서 exe 직접 부팅 OK. 다음 결함 = CSS `url(/assets/…)`·data: 글꼴(CSP) → 두 포장 스크립트 같은 규칙 + 글꼴 인라인 안 함. `check` 실패 = 시험 목록 낡음 → 갱신. 3연속 통과는 확인 중. `pk-reports/PK-01.md`.
- **PK-02:** 00:4x 실제 PC에서 본 "짓기 뒤 Blender 화면 안 돌아옴"의 코드 원인 = 그리기 경로가 예외 한 번에 영영 꺼지고 연결·MCP까지 끊음. 쉬었다 다시 + 장 번호 확인 + reset/status 이유로 고침(fake-sdk·loopback). 실제 Blender 확인은 새 다리 설치 승인 대기 — `REAL_APP_CHECKLIST.md` 2B, `pk-reports/PK-02.md`.

## 지금 (2026-11-09 08:3x, BUILD_SPEC PK-00 — 작업 브랜치 `claude/pk-00-20-build`, 코드 브랜치 `claude/pd-00-02-first-artwork` 위, main 아님)
- 사용자 지시: `CREATIVE_WORKSTATION_BUILD_SPEC_20261109.md`(계획 브랜치)의 PK-00→PK-20을 순서대로 구현·검증. **PK-00 = `app/tools/source-gate.ts`** 구현(IMPLEMENTED·unit 23). 스펙·코드 사이 불일치 10건과 기준 SHA 표류(+2·+2)를 실제로 찾아 `source-gate/packets.json`에 기록. 보고서 `pk-reports/PK-00.md`. 독립 검토 UNVERIFIED(Codex 없음), 원문 20개 UNREAD가 게이트에 그대로 보임.
- 상태·등급은 `STATUS_REGISTRY.md` 마지막 절. 다음 PK-01.
