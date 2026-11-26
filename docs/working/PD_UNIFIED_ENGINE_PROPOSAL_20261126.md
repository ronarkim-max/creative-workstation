# Renat Table × Pure Data 완전 통합 설계 제안 (RUE)
작성: 2026-11-26 · 상태: PROPOSAL / REVIEW ONLY · 구현 승인 아님
대상: ronarkim-max/creative-workstation
RUE(Renat Unified Engine)는 가칭이며 제품명 변경을 제안하는 것이 아니다.

## 0. 사용자 의도와 목표
사용자 원문: "우리 프로그램이랑 퓨어데이터를 하예 하나로 합치는거 구상해봐".
목표는 Pd를 외부 프로그램처럼 조작하거나 내장 악기 한 종류로 사용하는 데 그치지 않고, Pd 객체와 Renat의 자체 노드·시퀀서·수학·센서·시각화가 하나의 창작 그래프에서 직접 연결되는 환경을 만드는 것이다. 일반 사용자는 엔진 차이를 몰라도 되고, 전문가와 AI는 객체 수준까지 뜯어보고 수정할 수 있어야 한다. 기존 창작 철학(결과/구조 보기, 원리 설명, 분기, 미리보기, Undo)을 유지한다. Blender/TouchDesigner/Cardinal 등 타 엔진을 폐기하거나 모두 한 프로세스로 합치자는 뜻은 아니다.

## 1. 현행 코드에서 확인한 사실
main 기준 다음 파일의 일부를 직접 확인했다. 최신 작업 브랜치와 실제 실행 결과는 Claude가 별도로 확인해야 한다.
- [engine/puredata-lite/README.md](../../engine/puredata-lite/README.md): Pd 0.56.5(f009fd8), libpd(ba0dc63), C 래퍼를 native/WASM으로 빌드. 사인 시험 native/wasm 최대 차 1e-6 미만이라는 문서 기록(독립 재검증 아님). BSD-3 계열 고지 유지. WASM에서는 netsend/netreceive/pd~ 등이 빠짐.
- [engine/puredata-lite/pd_engine.c](../../engine/puredata-lite/pd_engine.c): libpd_init_audio(0, 2, rate), FUDI 명령, 구조 JSON, float 콜백. 같은 수신 이름은 마지막 값으로 덮어쓰고 큐 크기는 제한됨. 사용자 패치와 MCP 캔버스 경계 및 전체 패치 Undo의 기존 의미를 고려해야 함.
- [app/src/worklets/pd-kernel.ts](../../app/src/worklets/pd-kernel.ts): 트랙별 WASM Pd 인스턴스, 64 샘플 단위 렌더/캐시, 스테레오 출력, cw_pitch/vel/gate 및 cw_out_* 경로. 동일 패치 또는 FUDI append에서 상태 유지, 나머지 수정은 인스턴스 재구성 가능성. 실시간과 WAV 경로가 같은 커널을 사용한다는 소스 설명.
- app/src/loop/pd-latency.ts: 내부 수신→출력 샘플 지연을 측정하며 장치/메인 스레드 경계까지 측정한 것은 아님.
- integrations/pd-mcp, integrations/mcp_hub.py, .claude/skills/pure-data/SKILL.md: 기존 AI 조작/검증 자산. 무조건 폐기하지 않는다.
현재 상태는 '이미 내장된 Pd'이고, 이를 객체·신호·시간·상태 차원에서 더 깊이 통합한다는 제안이다.

## 2. 통합 깊이의 대안
| 수준 | 방식 | 제안 |
|---|---|---|
| 1 | 외부 Pd + MCP/CLI | 호환 경로로 유지 |
| 2 | libpd 내장, 트랙별 래퍼 | 기존 기반/대조군 |
| 3 | 통합 UI에 Pd 개별 객체 노출 | 필수 |
| 4 | 공통 그래프 IR, 실행 계획, 샘플 시계, 프로젝트 상태 | 목표 |
| 5 | 필요한 C 래퍼/객체/소스 내부만 수정 | 입증된 필요에 한해 |
| 6 | Pd 전체 Rust 재작성 | 기본적으로 반대: 호환성·검증·유지보수 부담 |
대안 A: 기존 Pd 컨테이너를 유지하고 양방향 포트를 확장. 대안 B: 공통 IR + Pd 실행 영역(섬) + Renat 실행 영역을 컴파일해 동일 오디오 시계에서 스케줄링. 대안 C: Pd DSP 스케줄러를 중심으로 Renat 오디오 노드를 Pd 외부 객체로 편입. 대안 D: Pd 내부 DSP graph ABI까지 포크/재설계. B를 초기 선호안으로 두되 Claude는 C/A가 낫다면 근거와 함께 반대할 것. 개별 Pd 노드가 UI에 있다는 것과 개별 Pd 노드를 독립적으로 호출할 수 있다는 것은 별개다. libpd는 일반적으로 패치 DSP 단위로 실행되므로 섬 분할, 다채널 경계, 외부 객체, 스케줄 순서, 피드백의 의미를 먼저 검증한다.

## 3. 목표 아키텍처
```mermaid
flowchart TD
 U[Renat UI / AI / Code Mode] --> G[Canonical Graph IR]
 G --> V[Validate / Typecheck / Compile]
 V --> S[Execution plan / Sample clock / Transactions]
 S --> P[Pd DSP regions - libpd C]
 S --> R[Renat DSP / Rust kernels]
 S --> E[Event / control engine]
 S --> X[Async GPU / Blender / other engines]
 P <-->|Audio buffers / typed events| R
 P <-->|Timestamped messages| E
 E <-->|Bounded async bridge| X
 S --> O[Audio output / offline render / trace]
```
원칙: 하나의 사용자 그래프·프로젝트 데이터와 시간 계약. 내부 런타임은 여러 실행 영역일 수 있다. Rust core는 후보이며 기존 WebAudio/WASM 배포 및 native Rust 경로와 비교 후 채택. FFI 자체가 성능을 보장하지 않는다. GPU/AI/외부 앱은 오디오 callback 안에서 기다리지 않는다.

## 4. Graph IR 및 신호 타입
노드 ID/포트 ID/버전/객체 종류/생성 인자/속성/연결/실행 영역/상태 정책/시간 단위/지연/권한을 명시한다. 원본 Pd 텍스트와 알 수 없는 객체/GUI/서브패치 등은 보존해 round-trip 정보 손실을 최소화한다. Pd 동작을 해석하지 못한 경우 지원하지 않는 기능으로 표시한다.
| 타입 | 예시 |
|---|---|
| audio | 채널별 PCM/샘플 버퍼 |
| control | 값/보간된 제어 신호 |
| event | bang, trigger, MIDI, sample offset 및 순번 |
| message | float, symbol, list, selector+atoms 등 |
| matrix/texture/geometry | 버퍼 또는 소유권 있는 리소스 핸들 |
| state | 시뮬레이션/창작 상태 |
도메인간 변환은 명시적 어댑터(FFT/RMS, sample-and-hold, interpolation, resample, event→signal 등). Raw 원본과 타임스탬프 보존. 일반 UI에서 연속 신호의 기본 보간 정책을 유지하되 낮은 DSP 수준에서는 명시적 변경 허용. 이벤트와 연속 제어를 분리하고, 동일 샘플 이벤트 실행 순서와 hot/cold inlet, trigger, send/receive, dollar-zero namespace, abstractions, tables, delay, block~ 및 feedback의 Pd 의미를 보존한다.

```mermaid
flowchart LR
 A[Renat 수학/센서] --> B[명시적 control→audio]
 B --> C[osc~]
 D[Renat sequencer] --> E[vline~]
 C --> F[*~]
 E --> F
 F --> G[Renat audio bus]
 F --> H[FFT/RMS adapter]
 H --> I[Visual simulation]
 I -->|명시적 다음 tick/지연| A
```

## 5. 양방향 I/O 및 Pd 확장
기존 0 input/2 output 제약을 검토해 필요한 다채널 PCM input/output, float/bang/symbol/list/typed messages, 샘플 오프셋 및 순서 보존 큐, 넘침 정책과 관측성을 도입한다. 큐에서 최종값만 보관하는 최적화는 연속 파라미터에 한해 선택하고 이벤트는 잃지 않도록 한다. real-time 경로에서는 미리 할당한 버퍼/경계 ABI/검증된 capacity를 사용한다. Pd 영역 사이의 샘플 단위 피드백은 일반 64-sample 블록 경계만으로 성립하지 않을 수 있으므로 동일 영역으로 합치거나 explicit delay 또는 지원 불가로 처리한다.
Renat 전용 Pd 객체 후보: rn.param~, rn.clock~, rn.sequence~, rn.sensor~, rn.field~, rn.expression~, rn.geometry, rn.texture, rn.memory, rn.ai. 객체명 가칭. AI/GPU/외부 작업은 비동기 요청/결과 큐와 timeout/cancel/버전 태그를 사용한다. .pd 파일에서 독립 Pd로 열 때 Renat 객체는 별도 확장 설치가 필요하다는 사실을 표시한다.

## 6. UI/창작 구조
공통 객체 검색창, 포트 타입/단위 표시, 연결 설명, 상태 관측, 오류 위치 표시. 기존 결과/구조 View에서 사용자 악기→모듈→Pd 객체→소스/수식(가능한 객체만)으로 탐색한다. 모든 Pd 객체를 수식으로 자동 역변환한다는 주장은 하지 않는다. 이미 만든 Renat/Pd 프로젝트를 그대로 열고, 기존 엔진 선택/외부 제어 경로를 보존한다. Pd 객체 라이브러리·메타데이터는 실제 버전 및 허용 라이선스에 기반한다.

## 7. 공통 시간·실시간·상태·Undo
기존 prepare→arm→commit 및 샘플 시계와 결합. 48kHz에서 Pd 기본 64 샘플은 약 1.333ms의 계산 단위이며 장치 왕복 지연과 동일하지 않다. 블록에 이미 계산된 샘플이 있다면 일반 메시지는 소급 적용할 수 없다. 정확한 타이밍은 미리 예약한 signal/event 처리 또는 지원 가능한 경로로 구현하고, 다른 경로는 보장 범위 표시.
오디오 콜백에서는 lock/동적 할당/파일/네트워크/AI 호출 금지 원칙. 실제 기존 구현이 이를 어기는지 조사. 그래프 수정은 off-thread 준비, 검증, 예약 commit, 필요한 경우 짧은 crossfade, 실패시 old graph 유지. 상태 이전은 지원 노드만; opaque Pd 객체 전체 상태의 자동 직렬화는 가정하지 않는다. crossfade는 위상·레벨·피드백·지연 및 CPU headroom을 고려하고, 안전한 fallback 제공. Undo는 프로젝트 구조와 런타임 상태의 복원 범위를 구분한다.
```mermaid
sequenceDiagram
 participant UI
 participant Builder
 participant Audio
 UI->>Builder: graph patch / revision
 Builder->>Builder: validate and prepare
 Builder->>Audio: arm prepared revision
 Audio->>Audio: commit at safe boundary
 Audio-->>UI: actual sample / result
```

## 8. AI 통합
공통 Graph API: inspect, list schemas, create/connect/set/delete, propose diff, preview, validate, apply, rollback, measure, explain. AI는 객체별 지원 범위를 조회하고 공통 그래프에서 작업한다. 기존 MCP/FUDI/CLI/Code Mode를 보존하고 내부 API로 연결하는 adapter를 검토. MCP→Code Mode 전환의 기존 회귀 경험을 고려해 비교 시험 전에는 조작 경로 우열을 단정하지 않는다. 검증된 실제 렌더/신호를 근거로 생성, 분석, 최적화 및 원인 설명. 향후 자기개선형 AI는 승인된 모듈/워크플로우를 버전 관리하여 축적할 수 있다. 모델 재학습, 월드모델, AI 자동 자기변경은 이번 통합의 필수 의존성이 아니고 별도 제안이다.

## 9. 선택적 그래프 최적화
사용자 그래프와 실행 계획 분리. 상수 접기, 중간 버퍼 제거, 안전한 연산 결합, SIMD, 독립 영역 병렬화, 변경된 영역만 컴파일, 검증된 경우에만 GPU. Pd의 상태/수치/이벤트 순서/랜덤/피드백 의미를 유지해야 한다. 모든 Pd 객체를 Rust로 번역하거나 임의 결합하지 않는다. 그래프 최적화가 의미를 바꾸면 원본 실행을 사용한다. 작은 실시간 그래프는 GPU 전송 오버헤드가 더 클 수 있다.

## 10. 구현 후보 단계 (승인 후 별도 진행)
P0: 최신 브랜치·설계 결정·기존 테스트/벤치/실행 경로 조사 및 중복 작업 조정. A/B/C/D 최소 실험과 선택 기준 정리.
P1: 기존 경로 유지하면서 PCM I/O 및 timestamped typed events, 테스트.
P2: 공통 IR + Pd 객체 스키마 + round-trip + UI 탐색.
P3: 혼합 그래프 컴파일러/실행 영역/공통 sample clock/feedback 경계 계약.
P4: native Rust/C FFI vs WASM의 실행/배포 비교, 적합한 쪽으로 확장(필요 시 병렬 prototype). 기존 C DSP 보존.
P5: Renat custom Pd objects, 공통 AI Graph API와 MCP/Code Mode adapter.
P6: 안전한 hot swap, 상태 정책, Undo, 오류 격리 및 offline parity.
P7: 성능 측정 후 선택적 optimizer, 외부 라이브러리·라이선스·배포.
최소 의미 있는 PoC: Renat sequencer → Pd oscillator/envelope → Renat DSP/effect → Pd filter/delay → Renat audio output + 분석값→visual node. 저장/다시 열기, AI edit, 실시간/WAV, 지원되는 이벤트 순서 및 양방향 오디오 확인. 이 경로만으로 모든 Pd 객체 호환을 선언하지 않는다.

## 11. 검증 및 수용 조건 (수치 목표는 리뷰 후 확정)
기존 경로를 대조군으로 두고 동일 입력/seed/sample rate/버퍼/프로젝트에서 비교한다.
- 기능: 양방향·다채널, 다양한 메시지, 순서, 피드백/블록 경계, 상태, .pd round-trip/지원 제외 목록, 프로젝트 마이그레이션/Undo, 기존 기능 회귀.
- 오디오: 표본 오차/위상/스펙트럼/이벤트 sample error, RT vs offline 결과(허용 오차 명시), silence/NaN/클리핑/실패 주입.
- 성능: CPU p50/p95/p99, callback deadline miss/xrun, memory, copy/bridge count, graph compile/swap time, 장치 포함 loopback 및 내부 구간 지연 구별. Windows 실기기 및 macOS 지원 경로 구별. 소형/대형/혼합 그래프 테스트.
- AI: 같은 과제를 기존 MCP, Code Mode, 새 API로 시행; 성공률, 실제 렌더 검증, wall time, tool calls, token 비용, 복구/Undo, 실패 분류. 결과가 나쁘면 기존 경로 유지.
- 배포: Pd/libpd BSD 고지, 외부 객체 라이선스 별도, WASM에서 지원 안 되는 객체 및 native 코드 신뢰/격리/권한, Windows 및 기존 ZIP 경로 회귀.
- 객관적 결과 없이 속도 향상률, 완전 호환, 무중단, sample-accurate 등을 확정하지 말 것. 사용자의 귀로 듣기/실장치 확인은 별도.

## 12. Claude에게 요청하는 독립 리뷰
이 문서는 개발 지시가 아니다. 프로젝트 최신 코드와 문서, 진행 중인 브랜치/PR을 확인해 다음을 답해 달라.
1. 지금 구현과 겹치는 것, 이미 완료된 것, 사실 오류, 기술적으로 불가능하거나 비효율적인 주장.
2. A/B/C/D 및 다른 대안을 사용자 체감/창작 자유/AI 조작성/실시간/호환/개발비/유지보수 기준으로 비교. 가장 좋은 구조 및 이유.
3. Pd 객체의 실행 의미, 샘플 시간, 피드백, 블록 크기, audio I/O, 인스턴스 격리, state transfer, cross-domain 변환, 실시간 안전에 대한 구체적 구현 방법. 직접 노드 호출이 불가능하면 정직하게 설명.
4. Rust/native vs WASM, FFI/버퍼/스케줄러, 기존 앱 배포, 타 엔진과 충돌, 외부 객체 라이선스/보안 검토. Rust 전환이 선행 필요인지 독립 단계인지.
5. 실질적 창작 능력 향상과 비용 대비 가치. 기존 방식만으로 가능한 사례와 통합해야 가능한 사례를 분리.
6. 최소 PoC, 대조군/시험 기준, 우선순위, 단계별 난이도/공수 범위와 선행조건, 실패 시 rollback. 진행 중인 작업과 병렬화 가능 여부 및 충돌 파일.
7. 각 항목을 ACCEPT / REVISE / REJECT / UNKNOWN으로 구분하고 근거 파일·라인/커밋·시험 결과(있으면)를 명시. 의견과 검증된 사실을 구별.
8. 결론: 지금 도입/부분 도입/나중 도입/폐기 중 하나를 권고하고 이유. 사용자 승인 필요 사항을 끝에 정리.
코드 변경, 기존 결정 수정, 브랜치 병합, 패키지 설치, 구현 착수는 하지 않는다. 리뷰만 하고 결과를 사용자에게 돌려준다. 이미 진행 중인 개발을 중단시키지 않는다.

## 13. 참고
- upstream Pd: https://github.com/pure-data/pure-data
- libpd: https://github.com/libpd/libpd
- plugdata(유사한 엔진 재사용 사례, 라이선스/설계 동일하다는 뜻 아님): https://github.com/plugdata-team/plugdata
- 기존 Renat 코드 링크는 1절 참조.
