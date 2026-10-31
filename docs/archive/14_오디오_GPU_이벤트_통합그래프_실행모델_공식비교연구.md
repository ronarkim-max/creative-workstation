# 14 — 오디오·이벤트·GPU·센서 통합 그래프 실행 모델: 공식 문서 비교 및 설계 후보 (ENGINE-01)

- 작성: 2026-10-29
- 상태: **사용자 승인 전 연구 및 추천안.** DL-065 독립 재구현 주전략과 기존 GUI/API/CLI/AI 스킬 원칙은 유지. 이 문서의 C안과 구현 상세는 **사용자가 아직 승인하지 않음**.
- 목적: 하나의 창작 환경에서 Max형 샘플 정확 오디오/이벤트 처리, TouchDesigner형 GPU·3D·실시간 영상, 센서 신호와 AI 재구성을 연결하면서 지연/드롭아웃/자유 확장을 실제로 검증 가능한 구조로 설계.

## 1. 공식 선례와 원문

| 기술·제품 | 공식 문서 | 확인된 원리 / 적용 경계 |
|---|---|---|
| Cycling '74 Max | https://docs.cycling74.com/userguide/scheduler/ | 고/저 우선순위 이벤트, Overdrive, 오디오 스레드에서 스케줄링 시 RT 작업이 지연되면 드롭아웃 가능. |
| Max Preferences | https://docs.cycling74.com/userguide/preferences_and_settings/ | Audio I/O Vector·Signal Vector 개별 설정, Scheduler in Audio Interrupt, 샘플 정확한 스케줄링 조건. |
| TouchDesigner Cook | https://docs.derivative.ca/Cook | 출력에서 요구된 노드만 계산하는 pull/cook 방식. 모든 노드 매 프레임 무조건 계산이 아님. |
| TD Audio Device Out CHOP | https://docs.derivative.ca/Audio_Device_Out_CHOP | 영상 프레임이 느리면 오디오 버퍼가 고갈되어 끊길 수 있으며 별도 프로세스 제안도 있음. |
| TD Performance Monitor | https://docs.derivative.ca/Performance_Monitor | GPU TOP cook 시간은 GPU 작업 완료 시간과 다를 수 있음(비동기). |
| JUCE AudioProcessorGraph | https://docs.juce.com/develop/classjuce_1_1AudioProcessorGraph.html | 오디오 노드·연결·processBlock, 여러 변경을 묶는 async rebuild 가능. JUCE가 다매체 통합 엔진 전체를 제공한다는 뜻은 아님. |
| GStreamer Sync | https://gstreamer.freedesktop.org/documentation/additional/design/synchronisation.html | 시계·버퍼 타임스탬프·세그먼트 정보를 이용해 오디오/비디오 출력 타이밍 맞춤. |
| GStreamer Clocks | https://gstreamer.freedesktop.org/documentation/application-development/advanced/clocks.html | 공통 pipeline clock, running time, latency compensation의 명시적 모델. |
| wgpu Buffer | https://docs.rs/wgpu/latest/wgpu/struct.Buffer.html | GPU→CPU 데이터 접근은 비동기 map, GPU 사용 종료까지 기다릴 수 있어 오디오 콜백에서 동기 readback 금지 설계 근거. |
| TouchDesigner Time Slicing | https://docs.derivative.ca/Time_Slicing | 프레임 사이 생략된 연속 데이터를 time slice로 표현·보간하는 실제 사례. 사용자 일반 노브에서 Raw Step 노출하지 않는 DL-046 계열 UI 원칙과 구별: 내부 원본 데이터 보존이 필요. |
| VCV Rack change log | https://github.com/VCVRack/Rack/blob/v2/CHANGELOG.md | 오디오 엔진과 오디오 스레드 간 동기화 비용을 줄이기 위해 처리 구조를 바꾼 사례. 제품별 전역 아키텍처의 정답은 아님. |

## 2. 개별 처리 영역과 필수 제약

1. **Audio domain**: 고우선순위, 작은 블록, 샘플 기준 타임스탬프, RT 콜백에서 무제한 할당·잠금·파일 I/O·AI 실행·GPU 동기 대기 금지. 미리 준비된 명령 큐와 버퍼/노드 실행 계획 사용.
2. **Event / Control domain**: MIDI·OSC·센서·버튼·타이머·AI 명령에 발생 시간·수신 시간·단위/좌표계/유효범위 메타데이터를 기록. 오디오 반영 시 목표 샘플 시각으로 매핑, 영상 반영 시 목표 프레임/발표 시각으로 매핑.
3. **GPU / video / 3D domain**: 프레임 의존 pull/cook 평가, GPU 명령 제출과 실제 실행/완료 분리. 텍스처의 CPU readback에는 지연·복사/동기 비용이 있음. GPU 작업을 오디오 콜백에서 기다리지 않는다.
4. **Sensor / external device domain**: 원본 값과 타임스탬프 보존, 기본 조작 UI에서는 부드러운 보간 제공, 적절한 resampling·smoothing·calibration, 누락/지터/드리프트 진단. 물리 출력의 정지/Fail-safe는 Undo와 별도.
5. **AI / UI domain**: 작업 계획 생성·스키마 검색·변경안 컴파일·테스트·승인/Undo. RT 처리는 건드리지 않고 계획/정상상태 snapshot에만 반영. GUI와 CLI 권한 검사를 동일 API로 통과.

## 3. 설계 후보 비교 — 아직 미승인

| 안 | 구조 | 장점 | 단점/검증 위험 |
|---|---|---|---|
| A. 단일 전역 실행 루프 | 오디오/이벤트/영상 노드를 하나의 프레임 루프에서 실행 | 단순 mental model | GPU 프레임 지연이 오디오에 전파, 시간 해상도 다름, 실시간 중단 위험; 비추천 |
| B. 완전 별개 엔진+통신 | 별도 오디오/영상 패치 프로그램이 OSC/IPC로 상호 제어 | 각 엔진 독립 구현 쉬움, 분리 배포 쉬움 | 외부 연동에서 벗어나기 어렵고 그래프 공유·자율적 직접 편집·지연 최소화가 어려움 |
| **C. 공통 논리 그래프+영역별 실행기** | 하나의 작품 모델/선택/AI 명령; 컴파일/실행 시 오디오·이벤트·GPU·센서 영역으로 분리, 경계 Bridge가 명시적으로 시간/형식 변환 | **추천. 사용자 UX 통합, 내부 RT 안전, 모듈 생성/버전/비교의 공통 모델** | 컴파일러/지연·변환/교차 피드백 검증/Hot Swap 구현 복잡 |
| D. 계층적 독립 서브그래프 | 작은 패치/매체별 네트워크를 상위 구성 그래프에 배치 | 팀/라이브러리·AI 스킬 재사용 유리 | 깊은 다매체 편집이 단절되거나 subgraph 경계를 관리해야 함. C 위에 계층화 기능으로 결합 가능 |

**제안:** C를 기본 실행 구조로 검토하고, 사용자 승인된 그룹·계층·폴딩 원칙을 D식 서브그래프로 제공. 이는 코드 언어/그래픽 API/오디오 라이브러리 확정과 별개.

## 4. 추천 공통 구조(기술적 가설)

```text
UI Result/Structure, Agent/CLI/Skills
           │ typed commands / schema / revisions / authorization
       Artwork Model (stable object IDs, nodes, ports, links, time, units)
           │ validated Compile Graph (domain partition / type checking)
   ┌───────┼────────────┬───────────────┐
   │ Audio │ Event/Ctrl │ GPU/Video/3D  │ Sensor/I/O
   │ RT    │ timestamp  │ frame/pull/GPU│ timestamp
   └───┬───┴─────┬──────┴───────┬───────┘
       └──── Domain Bridges (convert/rate/latency/buffers) ────┘
                 │ time-aware outputs / capture / diagnostics
```

- `NodeDefinition`: 행동/입출력 타입, 유닛, 평가 주기/영역, version, parameter schema, code origin, safety permissions. AI 생성 모듈도 동일 등록 계약.
- `PortContract`: 데이터 타입과 domain(audio/control/event/texture/geometry), 샘플률/프레임률, 단위, 채널/포맷, mutable 여부, readback/latency 의미.
- `BridgeNode`: 범용 자동 변환이 아닌 **검증된 구체 변환**(control→sample interpolation, audio→envelope/spectrum, event→timestamped audio action, GPU texture→async readback, sensor→calibration). UI에서 간편한 연결은 허용하되 내부 실행계획에 사용된 Bridge는 확인 가능하게 하고 손실/지연 표시.
- `ClockService`: 정확한 시간축과 clock source 추상화. 라이브 오디오 사용 시 오디오 장치 샘플 clock을 주요 참조로 쓰는 것이 후보이며, 외부 동기/LTC/PTP/오프라인에서는 변경 가능하도록 분리. **'모든 영역이 동일한 샘플에서 동시에 계산된다'는 보장하지 않는다.** timestamp와 latency report, drift measurements 필요.
- `ExecutionPlanner`: 그래프 타입검사, 순환 의존성/명시 Delay 분석, 자원·권한 검증, RT safe compile plan 생성, 출력에 필요한 부분만 계산, 도메인 사이 큐·버퍼 할당.
- `Runtime`: 오디오 콜백에는 preallocated 실행 계획과 lock-free/RT-safe communication 사용(정확한 자료구조는 테스트로 결정), GPU는 비동기 완료를 처리, 센서는 타임스탬프 보존.
- `Safe Update`: AI·GUI 수정은 edit model에 먼저 반영→비 RT 스레드에서 컴파일/검증→조건을 만족하면 안전 경계에서 실행 그래프 교체. 필요시 DSP crossfade·쉐이더 old-good 유지·실패 시 원상태 유지/rollback. 실시간 원자성·무중단은 기능별 검증해야 하고 완전 보증하지 않는다.

## 5. 피드백/지연·자율성 설계의 명시적 한계

- **Audio→Video**: 파형/에너지/스펙트럼 등은 집계해 프레임에 연결 가능. 분석 윈도우, 추적 지연 발생.
- **Video/GPU→Audio**: 이미지 픽셀·GPU 시뮬레이션을 다시 소리로 쓸 수 있지만 동기 CPU readback은 RT 금지; 비동기 readback/지연 허용, CPU 측 동등 계산, 사전 계산/오프라인 처리 중 선택. 낮은 레이턴시를 무조건 약속하지 않는다.
- **양방향 피드백**: 동일 시각 0-delay 순환 그래프는 일반적으로 계산 순서를 정의할 수 없음. 명시적 상태·Delay·프레임/샘플 경계가 필요하고 오디오/영상 간 피드백에도 타이밍 정책 필요.
- **오디오 우선**: 공연·녹음 중 GPU 미리보기 드롭은 허용하되 오디오 끊김을 방지하는 스케줄 정책 후보. 실물 장치의 긴급 정지는 별도 하드웨어 안전 경로가 필요.
- **AI 자율성**: 스킬에 없어도 AI가 새 노드·DSP·셰이더·스키마/UI/Bridge 초안을 생성 가능하되 신설 노드의 realtime-safe 증명 또는 테스트를 통과하기 전 실시간 출력 투입을 제한. 새 바이너리 코드 실행은 샌드박스·권한·리소스와 연동. '모든 언어/모든 API' 무제한 보장은 하지 않는다.

## 6. 첫 검증을 위한 수직 슬라이스

`simulated sensor/noise + timestamp → mapping/control → sine/FM oscillator + shader-generated geometry/texture → synchronized audio and visual output`.

필수 실험: (1) GUI와 CLI가 동일 장면 만들기/조회/수정/Undo, (2) 단순 센서/오디오/영상 연결 편집, (3) frame drop을 인위적으로 발생시켜도 audio xrun 없음 목표, (4) GPU readback의 실제 지연/자원 비용 측정, (5) 오디오 재생 중 AI 새 노드 생성/검증/안전한 swap, (6) Feedback cycle 오류·명시 Delay 허용, (7) 원본 센서 이벤트/타임스탬프 보존, (8) 스킬 등록/버전 고정/AI 편집, (9) 주요 부품 read/write/직렬화 및 라이선스 확인.

평가 로그: 샘플/프레임 이벤트 시간과 wall-clock 비교, audio xrun 및 callback max/p99, GPU actual duration과 frame pacing, bridge latency 분포, 오디오→영상 및 영상→오디오 end-to-end delay, 그래프 변경 시 끊김, 메모리/복사량, AI/API 작업 성공률, 프로젝트 저장/재오픈 손실. 수치 임계값·특정 스택·실행모드·clock default 정책은 아직 미정.

## 7. 다음 사용자 결정

- **ENGINE-01 C안을 채택할지**: 사용자에게는 통합 창작 그래프/결과뷰와 구조뷰; 내부는 audio/event/GPU/sensor domain 실행기+명시적 Bridge+공통 clock metadata. D식 계층형 patch는 보조 기능(이미 승인된 계층 UI 원칙과 합치).
- 채택 뒤 **ENGINE-02**: 연결 시 변환/시간지연을 (A) 자동 삽입 후 시각적으로 표시, (B) 수동 Bridge 노드만 허용, (C) 단순 변환만 자동·의미 손실 및 지연 큰 변환은 의도 확인하는 방식 중 선택. UI에서 추가 복잡도 최소화 및 AI/CLI에서 변환 노출 정도가 핵심.


## ENGINE-02 재검토 기록(2026-10-29) — UCR 제안, 미승인
- 사용자: 공통 그래프 이상으로 **소리·영상·3D·센서가 하나의 결과물을 형성하고 지연이 작아야 함**을 강조. Max/TD 각기 별도 클론으로 만들어 나중에 OSC/IPC로 억지로 결합하는 방식보다 하나의 작품 상태/compilation/clock/output을 갖는 내부 native runtime이 유리할 수 있음.
- 기존 C안은 공통 artwork graph+domain-specific engine; 새 **UCR**은 이를 강화해 **공통 scene/output, presentation scheduling, latency optimization, user-facing Max-like/TD-like authoring facades**를 핵심 계약으로 추가. 사용자가 아직 어느 안도 승인하지 않았으며 실제 엔진 미구현.
- 별도 상세 `15_단일작품_통합실행_저지연_아키텍처_재검토.md`.
