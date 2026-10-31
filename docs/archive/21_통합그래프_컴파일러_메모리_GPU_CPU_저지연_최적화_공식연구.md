# PERF-01 — 통합 그래프 컴파일러·메모리·GPU↔CPU 지연 최적화 (공식 자료 비교 / 미승인)

- 작성: 2026-10-30, 한국 시간.
- **채택 DL-070:** 사용자가 직전 LAT-01 **D**를 `ㄱㄱ`로 승인. 드라이버·엔진의 지연 추정 + 수동 출력경로 프로필 + 필요시 오디오 전기 루프백·포토다이오드 등을 통한 실제 출력 실측, 반응/동기/오프라인 실행 목표 분리. **프로그램과 실측은 아직 없음.**
- **이 문서 PERF-01은 비교 연구이며 미승인.** UCR 전체/구체 백엔드/IR 구조와 특정 라이브러리 확정이 아님.

## 1. 문제 정의

MAX형 DSP·이벤트·TouchDesigner형 실시간 이미지·3D/센서 기능을 독립 재구현(DL-065)해도, 엔진이 무조건 빨라지지는 않는다. 저지연과 하나의 결과물을 동시에 얻으려면 다음 지표를 분리한다.

1. `latency_end_to_end` (센서/수동 입력→DAC/화면/조명 실제 출력)
2. `skew_inter_media` (동일 작품 사건의 실제 출력 시각 차이)
3. `jitter_p50_p95_p99`, 드리프트, xrun, 미스드 프레임, AI 변경 활성화 지연
4. CPU DSP callback worst-case/deadline, GPU frame critical path, GPU→CPU readback 지연
5. 메모리 피크, 복사 횟수 및 바이트, 컴파일·전환 비용, 누적 상태/피드백 변경 영향

**저지연과 매체 간 0-skew는 같은 목표가 아니다.** Interactive fast path에 임의 대기 지연을 추가하지 않고, 동기 그룹에만 calibration + late policy(DL-069/070)를 사용. 실제 수치를 측정하기 전 수치 보장을 만들지 않는다.

## 2. 공식 선례: 어떤 원리가 검증되어 있는가

| 공식 선례 | 확인된 내용 | 우리에 적용하는 범위 및 주의 |
|---|---|---|
| JUCE `AudioProcessorGraph` | `UpdateKind::async`로 연속 변경의 재구축을 모으고 `none/rebuild` 가능 | AI 노드 100개 생성시 매번 그래프를 재빌드하지 않고 transaction 후 compile; JUCE를 최종 채택한 것은 아님 |
| Unity URP Render Graph | 사용하지 않는 렌더 패스 제거, 렌더패스 병합, 자원 중복 회피·GPU queue 동기 관리 | 이미지 영역 GPU 패스 컴파일·버퍼 수명 분석; 오디오 영역에도 그대로 적용하는 것은 부적절 |
| Unity Render Graph Viewer | 그래프의 리소스 생존 구간/패스·접근 표시 | AI/사용자가 병목 구조를 설명·이해할 수 있는 성능 Inspector |
| Vulkan sync examples | compute→graphics/graphics→compute 종속, semaphores/barriers·queue ownership 조건 | 독립 작업은 병렬 실행, 의존성만 기다리되 과도한 fence와 race를 피함 |
| D3D12 메모리 aliasing/placed resources | 물리 메모리의 생존 구간별 재활용 가능하나 aliasing barrier와 invalidation 책임 | GPU VRAM 용량 절감, 상태·피드백 버퍼는 임의 재사용 금지 |
| wgpu `Buffer::map_async` | GPU가 끝날 때까지 CPU 읽기용 mapping이 비동기 완료되고 매핑 중 GPU 접근 제한 | 오디오 callback에서 동기 GPU readback 금지 |
| NVIDIA CUDA 메모리 | pinned memory는 비동기 전송에 유용하지만 host mapped zero-copy가 discrete GPU에서 일반적으로 빠르지 않음 | 'zero-copy=무조건 빠름' 가정 금지; 플랫폼·크기별 벤치마크 필요 |
| Windows low-latency audio | WASAPI/ASIO/드라이버·버퍼·하드웨어 조건에 따라 실제 지연 달라짐 | 앱 내부 실행 예산과 물리 IO 지연을 분리하여 계측 |

## 3. 아키텍처 후보 비교 (아직 미승인)

- **A. 직관적인 per-node 직접 실행:** 그래프 편집 구조를 그대로 매 블록/프레임 실행. 구현은 쉬우나 불필요한 변환·버퍼·호출 과다.
- **B. 고정 사전 컴파일:** typed 연결 그래프에서 domain별 DAG/feedback segment, 실행 순서, 자원 수명, 제어 속도를 compile. 효율과 예측성 좋으나 동적 변경 재컴파일 비용.
- **C. 공격적 GPU/CPU 공유·모든 연산 융합:** 복사와 버퍼를 최소화하려고 하되 하드웨어 종속, GPU stall/오디오 deadline 실패, 개발 난이도 및 디버깅 위험.
- **D. 비용/지연 인식 적응형 컴파일러 (추천):** B 중심 + 의미 유지가 가능한 경우에만 GPU 패스 fusion, dead branch pruning, memory lifetime reuse, selective async transfer/zero-copy, 병목 추정/측정에 따른 실행 위치 선택. Fast Path/Shadow Runtime·타임라인 정책 유지. 사용자가 raw control/미학적으로 중요한 경로를 고정할 수 있게 한다.
- **E. 모든 매체를 완전 분리 프로세스로 실행:** isolate 강점 있으나 IPC 지연/동기비용, 하나의 저지연 작품 지향엔 기본으로 비권장; 신뢰하기 어려운 코드·장치 어댑터에는 선택적 격리 가능.

**추천 D**는 B 기반의 선택적 C와 E의 격리성을 일부 결합하는 연구 제안이며, 자동 실행 영역 변경이 작품 의미/시간 정밀도와 충돌하지 않도록 명시적인 semantic contract가 필요하다.

## 4. 세 수준을 분리한 데이터 모델

1. `Authoring Graph`(유저가 편집하는 원본 구조): 노드/포트/연결/모듈/스킬/매체에 따른 typed contract, unit, rate, latency tolerance, state/feedback, stable ID. GUI와 AI CLI 동일 구조.
2. `Typed Intermediate Representation`: 검증된 중간 표현. 읽기·쓰기 종속성, pure vs stateful, sample/control/frame/event domain, CPU/GPU residency, latency budget, buffer lifetime, feedback/delay, permissions, debug provenance. 특정 IR 표준 선택 미정.
3. `Execution Plans`: audio RT block schedule / event timestamp schedule / GPU render+compute frame passes / sensor IO; domain bridge의 down/up-sample 및 timestamps, async buffering, deadline/late policy. 같은 authored graph라도 하드웨어/출력 정책별 plan 생성 가능.

Compile/optimization은 원본 구조를 파괴하지 않는다. 변경 시 Shadow Plan에서 build/test/prewarm 후 안정적인 경계에서 publish(DL-068/069). DSP RT callback은 allocations, locks, IO, GPU wait, compilation을 수행하지 않는다.

## 5. 핵심 최적화, 기술적 경계 및 실패 조건

### A. 그래프 비용 절감
- 쓰이지 않는 계산/렌더 pass 제거. 다만 외부 IO/상태 변경/event 등 **관찰 가능한 부작용이 있는 노드**는 단순 '출력 미연결' 이유로 제거하지 않는다.
- 같은 계산의 common-subexpression reuse는 `pure + deterministic + same time/state/seed` 조건에서만. stateful randomness/feedback 복제나 공유는 소리가 달라질 수 있다.
- compatible GPU image passes의 선택적 fusion; render debugger·정확한 효과 재현에 필요한 경계 유지. 오디오의 임의 DSP 합성도 수치·상태·샘플 지연 변화를 검증하지 않고 fusion하지 않는다.
- 연결 자동 변환은 필요시에만 실제 실행; typed unit-map·normalization·interpolation을 의미 보존하도록 명세.

### B. 메모리/전송
- 오디오: 사전 할당 scratch/buffer pool, 필요한 오디오 블록만 전달, bounded queue, 지연/오버플로 정책, RT 밖에서 구 plan 자원 정리.
- GPU: 렌더그래프 기반 자원 생존 구간 분석, transient target 재사용/aliasing(+barrier/fence), 피드백/멀티프레임 상태의 영속적 target은 별도 보존.
- GPU→GPU texture path는 가능하면 GPU 메모리에 계속 두고, CPU로 돌아오지 않게 한다. 동일 GPU 내부라고 'zero latency'를 뜻하지 않음.
- GPU→audio: 전부 readback 금지? **금지는 아님**. 선택 (1) 전송하지 않고 CPU와 GPU가 동일한 `pure kernel` 또는 사전 샘플된 제어 상태를 각각 계산, (2) GPU에서 scalar/feature reduction 후 작은 timestamped result만 비동기 readback, (3) 원본 texture/particle 전체가 필요한 예술 표현이면 비동기 버퍼 + latency contract를 명시, (4) 불허 지연이면 offline 혹은 CPU 대체 알고리즘. 제어 신호가 '원본 전체 데이터'를 정말 필요로 하는지 사용자가 정하게 함.
- 'Mapped pinned host memory / unified memory / zero-copy'는 플랫폼 및 접근 패턴에 따라 느릴 수 있어 실제 GPU+CPU 구간을 측정해 선택한다.

### C. low-latency 핵심 원칙
- RT 오디오 callback이 GPU fence/map/readback을 기다리면 설계 실패로 간주한다.
- GPU에서 수신한 마지막 timestamped 값이 오래되었다면 hold/interpolate/predict/fallback을 명확히 선택하고 **신선도·나이·지연** 표시.
- 생성 규칙을 여러 매체가 공유하는 `Shared Procedural Kernel`은 의미가 있을 때 선택; 모든 동적 GPU 시뮬레이션을 무손실 CPU 병렬 재실행할 수 있다고 전제하지 않는다.
- 미디어 간 엄격한 시점 동기(DL-069/070)는 경로별 실제 latency 예산을 별도로 적용하고, 반응 우선 연결을 무조건 지연시키지 않는다.

## 6. 사용자·AI의 실행 비용 Inspector 제안
- 연결/노드 선택 → 처리 영역(Audio/CPU/GPU), 실제 source→sink 예상/측정 지연, 새로 생긴 buffer·copy, last timestamp, jitter, graph compile revision, bottleneck과 안전한 대안 표시.
- AI 제안: '이 GPU 시뮬레이션의 위치 전체 대신 충돌 밀도만 60fps 제어값으로 변환하면 전송량을 줄일 가능성' — **이런 변형은 실제 예술적 의미가 달라지므로 절대 무단 적용 금지**.
- UI는 기본 저밀도 상태, 문제 생길 때 inspector/details만 펼침(DL-040). AI가 설명·검색·변형 비교할 수 있게 graph plan과 profiler log를 JSON으로 읽을 수 있어야 함.

## 7. 첫 수직 슬라이스와 측정 실험
1. `Sensor/Noise → Mapping → FM synthesis (48k) + GPU particles/visual`를 단일 작품으로 생성. GUI/AI CLI 동일 편집 가능 여부 검사.
2. 각 A/B/B+D 후보 실행 계획을 비교: 고정 그래프, GPU 패스 과다, 긴 texture/particle readback, shader 재컴파일/그래프 구조 변경, GPU overload/driver reset, audio callback jitter 유발 등.
3. 비교 항목: `Audio callback p50/p95/p99/max/deadline misses + xrun`, `GPU frame time p50/p95/p99 + missed frames`, `sensor→DAC/display physical output`, `inter-media skew/jitter/drift`, `CPU/GPU memory`, `copy byte count + wall time`, `graph compile/recompile + activation latency`, `semantic/audio/video output equivalence`.
4. '최적화됨' 판단은 기능 동등/의도 보존 + 실제 지연·자원 이득이 동시에 관찰된 경우에만. 특정 ms·fps 임계값은 하드웨어·작업 요구 확인 후 승인. 모든 로그는 하드웨어·드라이버·프로젝트 리비전·컴파일 옵션과 연결.
5. AI-generated nodes 100개 burst / noisy sensor / long-running feedback / invalid shader / no GPU readback mode / overloaded GPU를 지속 시험. A/B 결과와 CPU/GPU trace/profile을 예술적 결과 비교와 분리.

## 8. 다음 사용자 결정

**PERF-01 D를 기반 아키텍처 방향으로 채택할지** 결정 요청. 성능 최적화 알고리즘 선택을 AI에게 무조건 맡기거나 GPU/CPU 영역 이동을 자동 적용할 권한까지 포함하는 승인으로 해석하지 않음.  UCR 전체 채택/개별 백엔드 라이브러리·언어·IR/RT lock-free queue 구현·지연 SLA는 별도 결정.

## 9. 공식 출처 (2026-10-30 확인)
- JUCE `AudioProcessorGraph`: https://docs.juce.com/master/classjuce_1_1AudioProcessorGraph.html
- Unity URP Render Graph 소개: https://docs.unity3d.com/kr/6000.0/Manual/urp/render-graph-introduction.html
- Unity Render Graph Viewer: https://docs.unity3d.com/kr/6000.0/Manual/urp/render-graph-view.html
- Vulkan synchronization examples: https://docs.vulkan.org/guide/latest/synchronization_examples.html
- Vulkan async compute: https://docs.vulkan.org/tutorial/latest/Advanced_Vulkan_Compute/08_Asynchronous_Compute/02_concurrent_execution.html
- wgpu Buffer map_async: https://docs.rs/wgpu/latest/wgpu/struct.Buffer.html
- NVIDIA CUDA memory, pinned mapped: https://docs.nvidia.com/cuda/cuda-programming-guide/02-basics/understanding-memory.html
- Microsoft D3D12 aliasing: https://learn.microsoft.com/en-us/windows/win32/direct3d12/memory-aliasing-and-data-inheritance
- Microsoft D3D12 fences: https://learn.microsoft.com/en-us/windows/win32/direct3d12/important-changes-from-directx-11-to-directx-12
- Microsoft Windows low-latency audio: https://learn.microsoft.com/en-us/windows-hardware/drivers/audio/low-latency-audio


## 10. DL-071 승인 상태 (2026-10-30)
- 사용자 `ㄱㄱ`로 앞선 **PERF-01 D(비용·지연 인식 선택적 최적화)**를 방향 수준에서 승인.
- 컴파일러/스케줄러에서 저지연·리소스 최적화를 추구하되 출력·시간·상태·파라미터 노출의 의미를 바꾸지 않는 조건이 우선이며, 근사/데이터 축약은 사용자 검토 대상.
- **미확정:** UCR 전체 아키텍처, typed IR 실제 형식, 언어/라이브러리, 벤치마크, 수치 목표, 소프트웨어 구현.
- 사용자가 같은 턴에 프로젝트 목적·방향 재점검을 요청하여, 기존 승인 철학과 현재 개발 수단/목표 구분을 `22_프로젝트_목적_예술적방향_개발판단기준_리마인드.md`에 별도로 기록.
