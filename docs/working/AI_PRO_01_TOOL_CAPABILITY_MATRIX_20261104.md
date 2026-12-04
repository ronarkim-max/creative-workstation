# AI-PRO-01 — 연결 후보/플러그인 생태계 전체 매트릭스

**상태:** RESEARCH INVENTORY + PROPOSED PRIORITY (구현·승인 아님). 2026-11-04 대화에서 언급한 모든 도구와 기본 의도를 남김. 링크는 확인할 공식/원개발자 진입점이며 전체 연동을 검증한 것이 아니다.

## DAW vs Blender/Max/TouchDesigner 확장

| 범주 | 확장 방식 | 사용자가 얻는 것 | 워크스테이션 연동 시 주의 |
|---|---|---|---|
| DAW | VST3, AU, M4L, 샘플/악기 라이브러리 | 준비된 이펙트/악기 | 플러그인 라이선스, DAW 전용 동작, 호환성 |
| Blender | Add-on/Extensions, Python, Geometry Nodes, 에셋 | 모델/애니메이션/렌더 작업 가속 | API context, 파일 저장, 렌더/뷰포트 구분 |
| Max | Packages, Externals, gen~, 패치 | DSP 객체/작업 구조 자체를 생성 | 신호 그래프·오디오 안전·패치 저장/소유권 |
| TouchDesigner | .tox, Custom OP, Python, GLSL | GPU 노드 컴포넌트와 실시간 장면 | cook/성능, 클럭, 화면과 구조 사이의 차이 |

정량적 의존도 자료 없음: “DAW/Blender 중~높음, Max/TD 낮음~중간”은 **정성적 판단**이며 전공/프로젝트별 차이가 큼. 예: Blender ND/Node Arrange/Ucupaint, Max FluCoMa/bach/Spat, TD 사용자 제작 .tox. Max의 `vst~`와 TD의 `Audio VST CHOP`은 플러그인과 연계 사례지만 완전한 호환 보장 아님.

## 최초 제안 핵심 8개

| 대상 | 우리에게 필요한 전문성 | 연결 후보(아직 완전 검증 아님) | 잠정 |
|---|---|---|---|
| Max/MSP/Jitter | DSP, 소리/이벤트/영상 패치 | JS Patcher, OSC, MIDI, Node for Max | 1 |
| TouchDesigner | 실시간 비주얼, 생성형 그래픽 | Python, OSC, TDMCP, Spout | 1 |
| Blender | Geometry Nodes, 모델/애니메이션/렌더 | bpy, USD, glTF, 별도 bridge | 1 |
| Ableton Live | DAW 프로젝트·음악 제작·VST | Max for Live/Live API, MIDI, Link | 1 |
| Houdini | 절차적 생성·유체·입자 | Houdini Engine/HAPI, Python | 2 |
| Unreal Engine | 3D 인터랙션·가상 공간 | Remote Control API/OSC 등 | 2 |
| REAPER | 오디오 편집 자동화/렌더 | ReaScript/OSC | 2 |
| OBS Studio | 영상 합성·녹화·송출 | obs-websocket | 2 |

## 추가 후보 (분류별 전체)

| 분류 | 프로그램 | 연결 가치 | 기본 연결 후보 |
|---|---|---|---|
| 사운드 | SuperCollider | 외부 제어 가능한 오디오 서버, 신시시스·알고리즘 | OSC→scsynth |
| 사운드 | Pure Data | 경량 모듈러 DSP, 패치 임베딩 | libpd/OSC/MIDI |
| 사운드 | VCV Rack | 모듈러 CV/Eurorack | MIDI/오디오, 지원 제품 버전별 VST |
| 사운드 | Bitwig Studio | 모듈레이션·시퀀싱 | Controller API/확장 |
| 사운드 | Furnace Tracker | 칩튠·레트로 시퀀싱 | 파일 교환/별도 브리지; 원격 제어 범위 확인 필요 |
| 3D | Rhino + Grasshopper | 수학적 형상·파라메트릭 구조 | Rhino.Compute, Grasshopper 연산 |
| 3D | Unity | 3D/게임 엔진과 인터랙션 | C# 스크립트/자체 브리지 |
| 3D | Godot | 개방적 실시간 3D/물리 | GDScript/C#/네트워크 |
| 3D | Substance 3D Designer | 노드형 절차적 재질 | Python/Automation Toolkit |
| 3D | Substance 3D Painter | 3D 표면 텍스처 페인팅 | Python API/에셋 교환 |
| 영상·공연 | vvvv gamma | 데이터플로 비주얼/실시간 인터랙션 | OSC/네트워크 인터페이스 |
| 영상·공연 | Notch Builder | GPU 기반 실시간 VFX | OSC/Spout/관련 API |
| 영상·공연 | Resolume Arena | VJ/프로젝션·공연 영상 | OSC/MIDI |
| 영상·공연 | DaVinci Resolve | 편집·컬러·미디어 후반 작업 | Python/Lua 스크립팅 |
| 영상·공연 | Fusion | 노드 합성·VFX | 스크립팅/렌더 교환 |
| 영상·공연 | QLab | 무대 큐·음향/영상/조명 | OSC, macOS 운영 제약 |
| AI·제어 | ComfyUI | 이미지/영상 생성 모델 그래프 | HTTP/WebSocket |
| AI·제어 | openFrameworks | C++ 센서/제너러티브 아트 | 자체 라이브러리/프로토콜 |
| AI·제어 | Processing | 프로토타이핑·생성 그래픽 | Java/네트워크 |
| AI·제어 | TouchOSC | 태블릿/모바일 제어 UI | OSC/MIDI |
| AI·제어 | Chataigne | 프로그램·하드웨어 간 데이터 라우팅 | OSC/MIDI/모듈 지원 |

총 후보는 **핵심 8개 + 추가 21개(단 Rhino+Grasshopper는 한 묶음으로 계산)**. 목록은 배제되지 않은 연구 후보이며 일괄 연결/구매/설치 승인은 없다.

## 연결 유형은 반드시 구분

| 타입 | 기술 예 | 가능한 것 | 기술만으로 불가능한 것 |
|---|---|---|---|
| Control/event | OSC/MIDI/WebSocket/Link | 노브·선택·시간·트리거 | 내부 그래프 전체 읽기/Undo 보장 |
| Audio signal | ASIO/WASAPI, 오디오/플러그인 라우팅 | 신시·DSP 실시간 연결 | 노드 인과/상태 보존 자동 증명 |
| Video frames | Spout/NDI/텍스처 공유/TCP frame | 실시간 비주얼 | 시각 요소의 의미/생성 노드 추론 증명 |
| Scene/assets | USD/glTF/메시 API | 3D 물체·장면 교환 | 시간·상태 완전 재현/편집 의존성 |
| Compute/jobs | Python/REST/워커 | 생성·시뮬레이션·렌더 잡 | 항상 즉시 반응하는 RT 보장 |
| Project edit | 전용 SDK·MCP·스크립트 | 노드·코드·파라미터 실편집 | 자동 품질 검증/사용자 의도 충족 보장 |

## 모델이 전문 툴을 다루는 법

**도구 연결**: 명령을 보내는 것만으로 “AI 전문가”가 되지 않는다. 기능 discovery, 버전/스키마 검증, 코드/구조 생성, 실제 상태 조회, 실행/샘플 검사, 재검증, 산출물 보존이 함께 있어야 한다.

**공식 선례와 참고 링크**
- Derivative TDMCP 설명·기능·라이선스: https://docs.derivative.ca/MCP
- TDMCP 공개 소스/릴리스: https://github.com/TouchDesigner/TDMCP
- Blender Python API(예시 버전 4.5): https://docs.blender.org/api/4.5/
- Max Patcher JS API: https://docs.cycling74.com/apiref/js/patcher/
- 3D-Agent docs: https://3d-agent.com/docs
- BlenderWorld 3D 에이전트 결과: https://blenderworld.github.io/
- OSWorld 2.0: https://epoch.ai/benchmarks/osworld-2

## 실제 개발 상태와 충돌 방지

**PR #43**은 Max/TD/Blender의 자체 브리지, 실시간 교환, TD/Blender 프레임·구조, 일부 제한된 변경/복사·Undo를 이미 개발(주로 mock/stub 검증)했다. 이 목록에 등장한 “추가 API”를 이유로 해당 브리지를 제거하거나 다시 만들면 안 된다. PR 설명의 “실제 TD에서 일부 움직임 확인”과 나머지 기능 “실앱 미검증”을 구분한다.

사용자 목표는 앱 외부 도구를 무수히 붙이는 것이 아니라 **서로 다른 전문 엔진에서 만들어진 현상이 하나의 편집 가능한 인과·시간·상태 네트워크를 형성하는 창작 방식**이다.

## 후보 평가에서 추가 조사할 체크리스트

공식 라이선스/상업 배포, 호스팅 방식(별도 프로세스 vs 임베딩), 무료/유료, API 버전 안정성, 프로젝트 단위/노드 단위 읽기 범위, 안전한 쓰기 범위, 타임스탬프·클럭, RTT/프레임/CPU/메모리, Undo/원본 보존, 그래프 역추적, 개발자 SDK/커뮤니티 품질, 테스트가 실제 앱에서 돌 수 있는지.

**잠정 순서:** 기존 PR #43 실제 사용성·안정성 검증 → TD 전문 자율 제작 파일럿 → Blender/Max 공통 계약 확대 → 필요한 다른 프로그램 순. 기능 확대 여부는 계측 결과로 결정.
