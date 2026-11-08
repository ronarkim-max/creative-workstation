# 외부 전문 도구 MCP·Tripo·vork 도입 및 기존 계획 개편안 (2026-11-07)

> **요청:** "MCP 종류들이랑 포크랑 ... 트리포 ... 추가해가지고 계획 짜줘. ... 변경되는 부분은 수정해주고. 변경 안 되면 놔둬도 되고."
>
> **결정/권한:** Blender MCP를 **계획에 추가**하는 것 = 사용자 직접 확정. TouchDesigner/Ableton/Max MCP, Tripo, vork를 **계획상 조사·선정·실제 시연 게이트에 포함**하는 것도 이번 요청으로 반영. **특정 라이브러리/서비스/모델을 즉시 설치·유료 호출·배포·main 병합한다는 승인이 아니다.** 이 문서는 선택 후보와 구현 계획, 기존 계획에 대한 변경 지침. 상태 = PLAN UPDATED / TOOLS NOT INSTALLED OR TESTED. 날짜/출처/계정·OS·버전 차이에 따른 capability는 실앱 시험 전에 재확인한다.

## 1. 구분부터: MCP / Tripo / vork는 같은 종류가 아니다

1. **MCP = AI가 외부 도구를 호출하는 *제어·조작 경로*.** AI가 Blender 장면을 탐색·수정하고, TD OP를 만들고, Live MIDI clip을 편집하고, Max patch를 읽고 구성하는 기능을 전문 앱이 제공한 API로 수행. 사용자의 작품 그래프, 데이터, 실제 저지연 센서/오디오 스트림을 대신하지 않는다.
2. **Tripo = 3D 모델 자산 생성 서비스.** 텍스트/이미지(멀티뷰)→mesh/material/texture 등 생성 결과를 Blender 또는 우리 Asset/Result로 가져옴. 이미 `ahujasid/mcp-for-blender`의 `generate_3d`에서 Tripo를 제공한다. 추가 Tripo MCP/Blender addon은 기능 비교 후에만 채택. Tripo 모델 자체는 원래 생성 AI 내부의 조작 가능한 Geometry Nodes 원본이 아님.
3. **vork = agent-native headless 3D/VFX GPU renderer/scene-program runtime**, MCP가 아니라 Rust/Slang/Vulkan/Metal 기반 코드 작성·렌더·검사·수정 루프용 실행기. 자체 UI 없음; 2026-11-06 research-preview v0.1.0. 사용자 Windows에서는 지원 NVIDIA GPU/레이 트레이싱 Vulkan 드라이버를 확인. 소스 공개 ≠ 무제한 배포 가능한 오픈소스; LICENSE와 vendor/binary/예시 자산 조건 확인 전 번들 금지.
4. **기존 작품 철학과 공존:** Creative Workstation(Artwork/UCR/Result↔Structure/Closure/Fragment/Branch) 중심, 여러 외부 앱은 선택적으로 사용하는 외부 포트/자산 공급자/실행기. '프로그램 수가 많아져서 자유'가 아니라 기존 그래프의 *규칙/결과/상태*가 자유롭게 변형·옮겨지는 것이 목적. AI뿐 아니라 사람의 직접 창작도 동등.

## 2. 현재 확인한 프로젝트/버전 — 공식과 커뮤니티 구분

| 범주 | 공개 소스 | 근거/제품 위치 | 후보 판정 |
|---|---|---|---|
| Blender MCP (community) | https://github.com/ahujasid/mcp-for-blender | Blender Python 코드 실행, scene/viewport inspect, asset import, `generate_3d` (Tripo 등). 공식 Blender Foundation 제품은 아님. | **사용자 지정 필수 평가 후보**. Blender scene inspect/edit/verify 1st vertical slice |
| Blender MCP (official lab) | https://www.blender.org/lab/mcp-server/ ; https://projects.blender.org/lab/blender_mcp | Blender Foundation Lab MCP, **Blender 5.1+**, Python scene inspection/edit. 공식 페이지는 LLM Python 코드 실행이 안전장치 없이 동작한다고 경고. | 비교 대상. official이라는 이유로 무조건 채택/안전 보장 금지 |
| TouchDesigner MCP | https://github.com/TouchDesigner/TDMCP ; https://docs.derivative.ca/MCP | Derivative **공식 public beta**, TD 2025.33230+, OP/DAT/GLSL/params/outputs/cook error/TD undo. Shared Use License, **서버 컴포넌트 제품 재배포 금지**. | 기존 TD OSC에 더하는 AI 제작/검사 경로 |
| Ableton MCP candidate A | https://github.com/windmonarch/AbletonMCP | community, Windows/macOS, Live 12.2.7+, Python/Claude Code. Live 트랙·MIDI·장치·클립·재생 등. | 사용자 Live 12.3 **문서상 호환**. 먼저 실앱 능력/안전 확인 |
| Ableton MCP candidate B | https://producer-pal.org/ ; https://producer-pal.org/installation/other-mcp | M4L device + MCP/REST, Live **12.3+**, Live 12.3은 일부 API 기능(clip automation 쓰기, Simpler sample load, Library search 등) 제한. | **실무 우선 비교 후보**. MCP 외 REST로 앱 자체에서 명령 가능, Live 12.3 capability 표 필수 |
| Ableton MCP candidate C | https://github.com/idx3d/ableton-mcp-extension | Live Extensions SDK 방식, **12.4.5 베타** 조건. | 미래 후보, 사용자 Live 강제 베타 업그레이드 금지 |
| Max MCP candidate A | https://github.com/ersatzben/maxmsp-mcp | Max9/V8, patch inspect, create, wire, subpatch, 구조편집; fork/community. | 실제 Windows/Max9 시험 후 채택 |
| Max MCP candidate B | https://github.com/signalcompose/maxmcp | C++ Max external + Node/WebSocket; README의 배포/빌드 안내에 **arm64 macOS 중심**. | 대안. 사용자 Windows에서 호환성을 당연시 금지 |
| Tripo official plugin | https://github.com/Tripo-Developer/tripo-3d-for-blender | Tripo API로 text/image/multiview→Blender 모델 import. | Blender MCP `generate_3d`보다 선택적 고급 옵션이 유의미할 때만 |
| Tripo official MCP | https://github.com/Tripo-Developer/tripo-mcp | **alpha**, Tripo Blender addon과 결합한 생성/가져오기 기능. | Blender MCP로 가능하면 **중복 설치 금지** |
| vork | https://github.com/voyager-so/vork ; https://voyager.so/blog/what-is-vork | source-available research preview; agents write scene/Slang shader, GPU render, inspect and revise. Blender integration source exists. no full GUI, limitations/driver/redistribution. | 실험적 scene-program/render 백엔드 연구, **핵심 엔진 대체 아님** |

## 3. 변경/유지 결정 표 — 원래 계획을 어떻게 수정할 것인가

| 기존 계획/가정 | 새 결정 | 변경 이유/실제 구현 |
|---|---|---|
| **직접 Blender OSC/Blender Python 브리지를 하나하나 구축해 AI 장면 편집** | **변경:** AI가 Blender를 검사·조작하는 경로는 Blender MCP(커뮤니티/공식 Lab) 후보를 먼저 시험·재사용. 기존 OSC/사용자 직접 조작 경로는 유지 | 검증된 기능을 중복 개발하지 않고 AI의 장면 생성·수정·관찰/오류 재시험에 투자. 우리 graph↔원본/Closure 매핑은 직접 구현 |
| **TD OP/노드 조작·AI 기술자 전부 직접 구현** | **변경:** TDMCP를 우선 검증하고 가능한 동작은 공식 MCP 재사용. 기존 TD OSC/CHOP/영상 신호 유지 | 기능 구현 시간 감축. TDMCP 라이선스상 우리 제품에 묶어 재배포하지 말고, 사용자가 설치한 TD component를 연결하는 형태로 설계 |
| **PD-08A A1/A2: 전용 M4L bridge로 Live의 모든 clip/device CRUD를 구현** | **변경:** A0에서 Producer Pal(M4L/REST/MCP), windmonarch(AbletonMCP)의 현재 Live 12.3 실동작/권한/범위/라이선스를 비교. 가능한 비실시간 AI clip/track/device 작업은 채택된 기존 bridge로 호출. 부족한 Live API만 작은 **CW-specific M4L connector**로 보완 | duplicate `.amxd`/LOM 작업 감소. **우리 작품 그래프의 이벤트·양방향 observe·특정 parameter 연속 제어·Clip provenance/원본/권한**은 별도 adapter로 보장. MCP 하나로 항상 realtime control이 가능하다고 오기 금지 |
| **Max A6: 모든 패치 구조 편집을 직접 새로 구현** | **변경:** Max9 MCP fork를 patch AI inspect/build/edit용으로 실사. 기존 localhost:7400 OSC는 음악/값/실시간 상태 브리지로 보존 | 구조 편집에는 기존 공개 도구를 활용하되 patch→CW closure/graph extraction은 별도 참조/변환 구현 |
| **3D 모델 자산을 AI/Blender 스크립트로 매번 생성** | **추가:** Tripo는 선택적 AI 3D mesh 생성 공급자, Blender MCP `generate_3d` 사용을 **1순위 경로**로 검증. 3D 모델 자동 설치·유료 호출은 사전 비용/프롬프트/전송 동의 | 빠른 실제 scene 제작에 기여. 결과 모델↔생성 프롬프트/버전/권리/원본/AI 추정 법칙을 분리해서 Asset Registry에 기록 |
| **자체 GPU 3D 렌더/시뮬레이션 알고리즘만 사용** | **추가(대체 아님):** vork 실험적 renderer 후보. 특정 고유 셰이더/scene-program/오프라인 shot에서 agent 작성→GPU render→이미지 검증을 별도 A/B | 프로그래밍 자유도는 매력적. 아직 연구 프리뷰, VRAM/장치/성능/제한/라이선스 불확실. 자체 engine·Blender·TD 유지 |
| **PD-08 생성 관계 변환, PD-09 branch, PD-12 RT/audio/Sensor, 기본 Result/Structure** | **유지:** 기존 제품 본체가 해결해야 하는 고유 기능. MCP/Tripo/vork가 대신할 수 없음 | 외부 UI 제어와 *실제 창작 원리의 다른 매체 이식*은 다른 문제. 기존 시간·라그·경계·Closure 정책 유지 |

## 4. 수정된 전체 구조 (기능이 아니라 역할로 나누기)

```text
사용자 작업 / AI 의도 (하나의 Artwork, Result ↔ Structure)
                │
                ├── 제작·편집 Control Plane: 기존 AI Tool Registry / Capability Router
                │    ├── Blender MCP adapter (scene inspect/create/edit/render verification)
                │    ├── TDMCP adapter (TD network/GLSL/inspect)
                │    ├── Ableton MCP/M4L/REST adapter (Live track/clip/device AI edit)
                │    ├── Max MCP adapter (patch/subpatch inspect/create/edit)
                │    └── Tripo adapter (선택적 paid model generation; Blender MCP 기본 경로)
                │
                ├── 고속/지속적 Real-Time Data Plane: 기존 typed graph/clock/latency
                │    ├── TD·Max·Blender OSC/IPC/observer (기존 것 활용)
                │    ├── Live MIDI + M4L DSP/param observe + Link + PCM bridge (계획 유지)
                │    └── CW 자체 DSP/GPU/sensor runtime 및 작품 관계/상태
                │
                └── Render/Artifact Plane: 공통 asset/result/provenance
                     ├── Blender / TD 렌더·실제 매체
                     ├── Tripo baked mesh/texture 결과
                     └── vork procedural scene/code + GPU offline/preview render (평가 후보)
```

**핵심:** 별도 MCP 전용 UI 4개·에이전트 4개·오디오 스트리밍 MCP를 만들지 않는다. 하나의 사용자 명령/포트/작품-결과를 근거로 실제 사용 가능 도구를 선택. AI가 MCP를 쓸 수 있는 것과 독립 워크스테이션이 직접 MCP client를 내장하는 것은 다른 작업이며, **외부 Claude/Codex MCP 연결 성공 → 우리 앱 자체 실행 성공**이라고 승격 금지.

## 5. 단계별 개발 패킷/성공 판정

### P-MCP-00 (PD-07/CW-700~707): 범용 도구 연결·증거·권한
- Claude Code/Codex에 먼저 단일 후보 MCP 연결, remote tool listing, capability, read/write, session identity, project/revision, retry/timeout/approval, disabled/error 처리 기록. **한 번에 하나의 전문 앱에서 의미 있는 사용자 작업 완료**.
- 제품 내부 AI의 MCP client 경로는 동일 UCR command/AI capability tool registry로 들어와야 하며 앱의 별도 tool schema/agent 중복 방지. 시범 CLI 연결과 본체 내장 진행을 구분.
- 사전 승인: 임의 Python/DAT/Max code, 파일 삭제, network egress, 유료 asset gen, 설치, render 연산 예산, 외부 원본 쓰기. Apply 전 diff+대상 재확인, 후속 readback+undo/rollback 경계.
- 검증: 실제 앱 결과 캡처/patch/scene, 실패/오래된 ID/다른 파일 열림/수동 편집 간섭, session 폐쇄, 무한 tool-call 상한, API 비용/네트워크 출처. Claude Opus High (설계·보안·선정), Sonnet Medium (adapter/검증).

### P-MCP-BLENDER (PD-07 연결 시범 → PD-13/CW-104): **사용자 확정 채택 계획**
- 사용자 Windows Blender 설치판과 Community MCP vs Blender Lab MCP를 **capability, 유지·보안, 라이선스, viewport/readback, Tripo 연계** 1회 비교. 실제 사용자 환경에서 이득 없는 중복 MCP 설치 금지.
- 복사한 빈 scene: AI가 scene inspect→작품에 필요한 object/modifier/material/animation 생성→render/viewport 확인→사용자 직접 수정→재검사. 우리 작품 그래프의 object/state/revision과 연결하고 실제 3D Result를 표시.
- 원본을 침범하지 않고 Blender 외부 Undo와 CW 자체 Undo/Branch는 경계 표시. Blender source code 재사용/자체 엔진으로 오인 금지.

### P-TRIPO (PD-07 시연, PD-13 세부·Assets): 선택적 3D 공급자
- 첫 경로는 **Blender MCP 내 `generate_3d` Tripo**. 다른 Tripo official addon/MCP는 필요한 기능이 실제 부족할 때만 추가. 텍스트 또는 참조 이미지 → 모델 generation job → GLB 등 결과/텍스처 검증 → Blender scene 배치 → CW Asset/Result 등록.
- UI는 '3D 요소 생성' 등 기존 창작 제스처를 사용; 서비스·예상 크레딧/과금·외부 업로드·생성 결과 라이선스 확인만 사용자에게 보여줌. API key local secure store, 비용 한도, 재시도 중복 과금 방지, cancel(요청 취소와 실제 서비스 취소 구분), 출처/프롬프트/seed(지원 시)/모델 버전 추적.
- Tripo 결과물의 mesh를 그대로 조형·변형/decimate/rig/animate 가능하되 **Tripo 모델의 비공개 생성 알고리즘을 추출했다고 주장하지 않음**. 새 조각/해석 규칙은 별도 새 구조로 제작.

### P-TDMCP (PD-13/CW-102/103, 핵심 TD 작업은 기존 PD 유지)
- TD 2025.33230+에서 `TDMCP.tox` 공식 베타 사용. 안전한 복사본에서 noise CHOP/TOP→GLSL/feedback chain 구성→이미지/OP readback→TD Undo와 CW 외부 상태 확인. 2026 공개 license에 따라 .tox/도구 **우리 재배포물에 포함하지 않기**.
- 기존 7401 OSC/TD CHOP 실시간 값·영상 경로 재사용; MCP는 그래프 편집/일반 제어. 기존 고속/저지연 IO의 성능·결과를 회귀검증.

### P-ABLETON-MCP (PD-08A A0~A3에 **앞당겨 반영**, PD-13 심화)
- 실제 Live 12.3/M4L 여부 먼저 검사. `Producer Pal`(Live 12.3+, M4L/REST/MCP), `windmonarch/AbletonMCP`(12.2.7+) 후보 각각 트랙·클립·노트/automation·parameter observe·장치·original/Undo·Windows에서 **같은 테스트**. 12.3 지원 제한을 표에 명시. 결함/비허용 라이선스/설치 실패 시 **기존 직접 M4L LOM 최소 커넥터**로 이어간다.
- **A1/A2 변경:** 전용 큰 M4L CRUD 브리지를 무조건 먼저 개발하지 않는다. 통과한 MCP/REST 기능을 통해 새 MIDI/Audio Clip·Live 파라미터를 실제로 조작. 부족한 observe/live control 및 자기 앱의 typed port/authority/schema를 소규모 M4L/LOM bridge에서 구현.
- **A3~A5 유지:** Live 실제 음악을 창작 재료로 가져오고, FM/particle 생성 관계를 다시 Live에 적용하는 양방향 S1~S3. MCP로 PCM을 운반하지 않는다. low-latency MIDI/event/Link, native DSP/VST3 (또는 M4L host DSP) audio는 기존 별도 RT 안전 계획대로.
- 첫 인수: 4마디 Live MIDI clip → CW 리듬 특징/재발명 Closure → 입자/FM 관계 변형 → Live 새 clip, 트랙/클립 이동·재생/정지/재연결/Undo 확인. AI가 Live를 조작했다고 끝내지 않는다.

### P-MAX-MCP (PD-08A A6, PD-13/CW-106)
- Max9/Windows에서 `ersatzben/maxmsp-mcp` 실사, alternate `signalcompose/maxmcp`는 macOS arm64 빌드 제약 먼저 확인. AI가 opt-in patch를 읽고 subpatch/patchline/객체/속성을 편집, 녹음/실제 출력과 source diff/Max Undo 확인.
- 기존 7400 OSC+M4L bridge는 실시간 미디어·파라미터 연결에 유지. Max MCP로 임의 MSP patch의 DSP state/source가 CW로 완전 이식된다고 오기 금지.

### P-VORK (PD-07 agent research → PD-12/PD-13 experimental render adapter; **프로덕션 채택 유보**)
- 첫 게이트: Windows GPU/driver/VRAM/hardware-RT Vulkan, license 및 API/CLI, build dependency, official `vork help limits` 확인. 설치·실행 예산 승인 후 별도 안전 샘플 장면과 렌더 실험.
- Agent가 자체 CW 생성 관계(예: 자연/입자 상태)를 **scene parameter·shader/program**으로 표현→vork render preview→이미지 검사→사용자/AI 변경→second render. source/scene/시간/asset/render/transform 재현 가능 여부·실행 비용·이슈/한계를 측정. 특정 작업에서 Blender/TD/자체 엔진보다 이점 있는 경우에만 쓰는 *opt-in render backend*.
- 현재 실험 단계. **vork가 실시간 오디오+GPU 물리 시뮬레이션+도구 UI를 곧바로 대신한다고 가정 금지**, 불투명/volume/fog 지원, 처리속도, licensing 확인. 작동 불가 GPU에서는 render adapter disabled+Blender/TD/자체 실행기 fallback, 기존 PD-12 핵심 GPU·DSP 계획을 대체하지 않는다.

## 6. 변경 최소화·중복 방지 체크리스트
- [ ] 실제 MCP 후보가 담당 가능한 **AI 편집**을 먼저 검증하고 이미 되는 기능의 직접 구현 제거/축소. 단, 기존 OSC/LOM/PCM/Link·CW 원본 보존 정책은 제거하지 않음.
- [ ] 같은 사용자 명령을 **하나의 Artwork/UCR Tool Intent → Capability+Permission+Provider 선택 → 실제 외부 readback** 경로로 수행. 앱마다 AI agent/UI/프로토콜 추가 금지.
- [ ] Blender MCP 내 Tripo 이미 지원: 별도 Tripo MCP/Addon 무조건 설치 금지. 비용·소유·이력·고유 결과물만 Asset로 등록.
- [ ] VORK를 **MCP로 잘못 분류하지 않고** 선택적 GPU renderer/scene-program runtime으로 등록. 자체 엔진 대체·번들 금지.
- [ ] 다른 app 프로젝트·잘못된 ID·원본 변경·undo 불일치/트랙 삭제/파일 이동·악의적 프롬프트·remote arbitrary code/소스 유출·API double charge·Render VRAM crash 반례 검사.
- [ ] 실제 Windows Live/Max/TD/Blender 각각 real-app evidence와 CW Artwork/Result/Closure가 연결된 하나의 작품을 검증. Mock/코드 테스트와 완제품 완료 엄격 구분.

## 7. 작업 순서/소유자/수용 게이트
1. **PD-07:** 공통 AI tool intent/capability 승인/독립 MCP 연결 검증; Blender MCP+Tripo 1개 창작 사례 시연. 기존 PD-07 본질적 '없는 연산 만들어내기'에 지연이 생기면 이 단계는 시범 수준으로 엄격히 제한.
2. **PD-08A (PD-08 직후):** Ableton MCP/REST vs M4L 재사용 판단 **A0**→조기 Live clip/control 구현 **A1/A2**→Max MCP proof in A6. 원래 긴급 Live 연동 순서 유지.
3. **PD-12:** 자체 DSP/오디오/GPU/저지연 본체 구현. vork는 병렬 조건부 GPU 실험일 뿐 본체 게이트 지연 금지.
4. **PD-13:** Blender MCP/Tripo asset, TDMCP, Max MCP, Ableton MCP 심화 활용·사용자 AI 전문 기술자 실앱 결과. 각 MCP를 외부 지원(설치/버전/권한) 형태로 연결하며 라이선스에 맞춰 배포 결정.
5. **PD-14:** UI/설치/업데이트/라이선스/외부 의존 시 복구·fallback/장시간/performance/실제 사용성/통합 인수.
- 권고: **Opus High** 아키텍처/채택 vs 직접 구현·보안/코드 실행/라이선스/RT; **Sonnet Medium** 제품용 adapter/테스트/실앱 작업. 실험 가치를 넘어서는 AI·서비스 중첩 호출/모드 증식 금지.

## 8. 관련 기존 원문과 외부 출처
- 마스터: `docs/working/MASTER_EXECUTION_PLAN_20261106.md`; `docs/working/CW_SOURCE_ROUTING_MATRIX_20261107.md`; `docs/working/PD08A_ABLETON_MAX_INTEGRATION_20261107.md`; `docs/working/PD08A_CREATIVE_INTEGRATION_DEEP_DESIGN_20261107.md`; `docs/working/CONNECT001.md`; `prompts/CLAUDE_FULL_PRODUCT_HANDOFF_20261107.md`. 기존 archive 11~13, 16~26, `OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md`, AI-PRO 및 외부 도구 통합 결정·승인/유예/기각 근거를 반드시 재확인.
- 오픈소스/공식: `ahujasid/mcp-for-blender` README `generate_3d`/Tripo https://github.com/ahujasid/mcp-for-blender ; Blender Lab https://www.blender.org/lab/mcp-server/ ; Derivative https://docs.derivative.ca/MCP ; Ableton candidates https://github.com/windmonarch/AbletonMCP , https://producer-pal.org/installation/other-mcp ; Max https://github.com/ersatzben/maxmsp-mcp , https://github.com/signalcompose/maxmcp ; Tripo https://github.com/Tripo-Developer/tripo-mcp , https://github.com/Tripo-Developer/tripo-3d-for-blender ; Vork https://github.com/voyager-so/vork , https://voyager.so/blog/what-is-vork .

## 9. Claude 검토 — 철학·기존 계획·실제 구현과 대조 (2026-11-07 22:40 KST, Claude Opus 5.5)

읽은 원문: 이 문서 전문 · 마스터 플랜 PD-07/PD-08A/PD-12/PD-13 항목 · PD08A 실행 정본·심화 설계 전문 · 라우팅 표 변경분 · `AGENTS.md`(PHILOSOPHY-OPS-01·비용 규칙) · `claude/pd-00-02-first-artwork` 브랜치의 실제 코드(PR #65, f610882). 1~8절의 방향(MCP = AI 편집 경로, 실시간 데이터 경로·자체 엔진·Closure는 유지, 도구마다 UI·에이전트 만들지 않음)은 철학과 맞아 **그대로 둔다.** 아래만 고치거나 더한다.

### 9.1 실제 상태와 다른 서술 — 바로잡음(사실)
- **PD-08A A1/A2는 "아직 안 만든 큰 M4L CRUD"가 아니다.** 이미 있는 것: `CW Bridge.amxd`(cw_live.js + cw_max_net.js), Max 단독 패치 브리지 — TD·Blender와 같은 연결 모양(구조 CWS1·값 CWV1·답 CWK1·명령 CWC1). **사용자 PC의 실제 Live 12 Suite·Max 9에서 확인함(2026-11-07 20:05~20:30):** Live 구조 탭 · 새 MIDI 클립(4마디·노트 33개) 생성 · Operator 값 앱→Live·Live→앱 · "그사이 바뀜" 거절 · 실행 취소 · Max 패치 구조·선·값 바꾸기·실행 취소. 그 뒤 **S1 첫 조각**(Live MIDI 클립 읽기 → 리듬 노드 → 잇기 → 같은 리듬으로 새 클립)은 가짜 Live까지만(실앱 대기). 그러므로 §3·§5의 "A1/A2 변경"은 **"이미 있는 작은 커넥터를 버리거나 MCP로 갈아타지 않는다 — MCP 후보는 AI 편집 범위를 넓히는 추가 경로로 비교한다"**로 읽는다.
- 사용자 PC 버전(실제 화면에서 본 것): **Ableton Live 12 Suite(12.4.7 업데이트 대기 표시)** · **Max 9**(9.2.1 업데이트 알림) · **Blender 5.2** · TouchDesigner(버전 미확인). §2·§5의 "사용자 Live 12.3" 가정은 실기기로 다시 확인할 것 — 12.4.x면 Producer Pal의 12.3 제한 표가 일부 해당 없을 수 있고, idx3d(12.4.5 베타 조건)도 후보에서 빠지지 않을 수 있다. Blender Lab MCP(5.1+)는 5.2와 문서상 맞음.

### 9.2 충돌 — 규칙을 우선하고 게이트로 둠
1. **Tripo는 사용량 과금(API 크레딧)이다 → 지금 규칙 "API 종량제 금지"(AGENTS.md)와 부딪힌다.** 계획에는 남기되 상태를 **BLOCKED-COST(사용자 승인 전 호출·키 발급·결제 금지)**로 둔다. Blender MCP `generate_3d`도 Tripo/Hyper3D 키·크레딧을 쓰면 같은 게이트. 무료 체험 크레딧이라도 키 복사·외부 이미지 업로드는 승인 대상.
2. **앱 안 AI가 MCP를 쓰려면 지금의 안전 설정을 바꿔야 한다.** 2026-11-07 사용자 선택("구독 CLI로 연결")으로 앱은 Claude Code CLI를 `--permission-mode plan`(도구 쓰기 없음)·빈 임시 폴더·고정 인자로 부른다. MCP 도구를 쓰게 하면 그 AI가 바깥 프로그램을 직접 바꾸게 되므로 **새 권한 게이트**(어떤 MCP 서버·어떤 도구만·쓰기 전 미리보기·몇 번까지)를 사용자 승인 후 연다. 그 전까지는 §4의 말대로 "외부 Claude Code에서 MCP 시험"과 "앱 내장"을 섞지 않는다.
3. **임의 코드 실행 MCP(ahujasid `execute_blender_code`, TDMCP의 Python/DAT, Max JS)는 지금 브리지의 "허용된 명령만" 원칙보다 넓다.** 첫 수직 슬라이스는 **읽기·검사 도구부터**, 쓰기는 복사본 장면/패치에서, 임의 코드 도구는 사용자 승인 뒤. 공식 Lab 문서의 경고(안전장치 없음)를 그대로 화면에 알린다.
4. **설치는 모두 승인 대상**(AGENTS: 새 설치·서비스 금지): Blender MCP addon·uv/uvx, Producer Pal `.amxd`, windmonarch Remote Script, maxmsp-mcp, TDMCP `.tox`, vork 빌드. §5의 "A0에서 실제 Live에서 비교"는 설치 승인을 받은 뒤 시작한다.

### 9.3 빠진 것 — 더함(철학 표 기준)
- **직접 편집 자유·되돌리기:** AI가 MCP로 바꾼 것도 우리 구조 탭(TD·Blender·Ableton·Max 실제 구조)에 보여야 하고, **외부 변경 기록(external history)**에 "AI가 MCP로 바꿈 — 무엇을·전 값"으로 남아 사람이 같은 자리에서 고치거나 되돌릴 수 있어야 한다(조용히 바뀐 외부 상태 금지). MCP 서버가 바꾼 값은 우리 "그사이 바뀜" 검사에 걸리므로, 같은 값을 두 길로 쓰는 경우(MCP 쓰기 + 우리 브리지 쓰기)는 **한 번에 한 쪽만 쓰는 규칙**(심화 설계 4절 single writer)을 따른다.
- **두 작업 흐름:** MCP·Tripo는 의도 중심 작업을 빠르게 하는 도구일 뿐, 무목적 실험의 필수 경로나 판정 기준이 되지 않는다(실험은 지금처럼 우리 그래프만으로도 됨).
- **정직한 추출:** MCP로 읽은 장면·패치 = "그 프로그램이 공개한 구조", Tripo 모델 = "구운 결과(생성 원리 모름)", vork 장면 코드 = "AI가 쓴 우리 쪽 원본". 이 세 등급을 Asset/Closure의 출처 칸에 구분해 적는다(§5에 일부 있음 — 공통 규칙으로 올림).
- **중복 방지 반대 방향:** 이미 있는 우리 브리지 기능(값 바꾸기·클립 만들기·구조 읽기)을 MCP로 **다시** 만드는 것도 중복이다. 비교 결과 MCP가 더 낫지 않으면 지금 것을 유지한다.

### 9.4 바꾸지 않은 것
§1 구분 · §2 후보 표(버전 재확인 메모만 9.1에) · §4 구조 그림 · §5 패킷 순서 · §6 체크리스트 · §7 작업 순서. PD-07 핵심("없는 연산을 AI가 만든다")·PD-12 자체 엔진·PD-08A A3~A5는 원문대로.

### 9.5 사용자 승인 대기 목록(한 번에 묻기)
Tripo 과금·키(BLOCKED-COST) · 앱 내장 AI의 MCP 도구 권한 · 각 MCP 설치(Blender·Ableton 후보 2개·Max·TD) · 임의 코드 실행 도구 허용 범위 · vork 설치/빌드·GPU 시험.

### 9.6 사용자 답 (2026-11-08 08:50 KST — 위 9.5 승인 대기에 대한 답, 원문 선택지 그대로)
| 질문 | 사용자 선택 |
|---|---|
| Tripo 과금 | **계속 막아 두기** — BLOCKED-COST 유지(무료 경로: 자체 3D·Blender) |
| 앱 내장 AI의 MCP 도구 권한 | **제안만 유지** — AI는 구조 제안 → 앱이 돌려 봄 → 사람이 적용. 앱 안 AI가 MCP로 바깥 프로그램을 직접 바꾸지 않음 |
| MCP 설치 | **Blender 공식 Lab MCP · Ableton MCP 후보 2개 비교(Producer Pal · windmonarch) · Max·TouchDesigner MCP 모두 허락** — 시험 파일·시험 Live 세트·복사본 장면에서 먼저, 임의 코드 실행 도구는 9.2-3대로 읽기·검사부터 |
| vork 설치·빌드 | **지금 설치 허용** — 별도 폴더, GPU 시험까지 |
- 같은 날 사용자 지시: PC 앱 조작은 Vercel Labs agent-desktop 우선(CLAUDE.md · 스킬 agent-desktop-first). agent-desktop MCP가 사용자 PC Claude 앱에 연결됨(1.2.0, 08:48 확인).

### 9.7 실제 설치·시험 결과 (2026-11-08 08:50~09:25 KST, 사용자 PC Windows · agent-desktop + 명령창, 시험 폴더 `Documents/Creative-Workstation/mcp-trial`)
모두 **시험 파일·복사본**에서. 사용자 원본(기존 Blender 설정·Live 세트·Max 패치)은 건드리지 않음. 시험 클라이언트는 우리가 쓴 작은 MCP 클라이언트(공식 `mcp` 파이썬 SDK) — AI 사용량 안 씀.
| 대상 | 판·출처(검증) | 설치 방식 | 실제로 확인한 것 | 막힌 것·발견 |
|---|---|---|---|---|
| **Blender Lab MCP** | add-on `mcp-1.0.3.zip`(GPL-3.0) + 서버 `blender-1.0.3.mcpb`(projects.blender.org, Windows curl) | **따로 떼어 둔 Blender 사용자 폴더**(`BLENDER_USER_RESOURCES=mcp-trial/blender-user`)에 `blender --command extension install-file` — 평소 Blender 설정 그대로 | Blender 5.2.2 백그라운드 `--command blender_mcp`(localhost:9876) ↔ 서버(stdio) ↔ 시험 클라이언트: **도구 26개**, 장면 읽기(get_objects_summary·get_object_detail_summary), 코드 실행으로 물체 추가·이름·위치 바꾸기, **복사본으로 저장**(`mcp-test-after.blend`) · 원래 시험 파일 그대로 | ① `execute_blender_code`는 **안전장치 없음**(공식 경고 그대로; weak_sandbox는 sys.exit 등 몇 개만 막음) ② **중간에 오류가 나도 이미 한 변경은 남음**(되돌리기 없음 — 우리 쪽 단일 작성자·Undo 경계가 필요하다는 근거) ③ add-on 기본값 Auto Start 켜짐 → 평소 Blender에 넣으면 켤 때마다 코드 실행 서버가 뜸(그래서 분리 폴더) ④ 백그라운드 모드는 화면 캡처·대화형 Undo 없음(GUI 모드 시험은 남음) |
| **TDMCP** | 1.1.56(.tox sha256 = 공식 TDMCP.json 일치), Shared Use License(재배포 금지) | 새 TD 프로젝트에 `.tox` 넣고 **시험 프로젝트로 저장**(`td-test/mcp-test.1.toe`) | TD 2025.33230(최소 요구 그대로) · 서버 **localhost:13316, 인증 켠 채로** 시작 확인(textport 로그) · 매개변수 확인 | ① **기본값 "Auto-accept deletion"(Yolomode) 켜짐** → 시험본에서 끔 ② 클라이언트 연결은 TD 안 **동의 창("Allow full control")** 을 사람이 눌러야 함 = 권한 부여 → **사용자 승인 대기** ③ 인증을 잠시 끄고 시험하려던 시도는 자동 안전 판정이 막음 → 하지 않음(옳은 판단) ④ TD는 접근성 트리가 없어 agent-desktop으로 못 누름 → 그 단계만 화면 클릭(computer use) |
| **maxmsp-mcp**(ersatzben, MIT) | GitHub main | 저장소 복사 → `npm install`(socket.io) · `uv venv`+requirements(파이썬 3.12는 uv가 받음) · 데모 패치 **복사본** `demo-cw-autostart.maxpat`(loadbang→delay→script start 추가) | Max 9 node.script가 localhost:5002 · 서버 연결 · **도구 32개** · 패치 읽기 · 물체 2개 추가 · 선 잇기 · 연결 읽기 · 신호 안전 검사 · 지우기 · 다시 읽어 없어진 것 확인 | ① 임의 코드 실행 도구 없음(구조 도구만) ② 고치는 곳은 **MCP js가 들어 있는 그 패치** — 사용자 패치에 쓰려면 그 패치에 장치를 넣어야 함(옵트인) ③ Max Undo에 남는지 **미확인** ④ Windows 방화벽이 Node.js 네트워크 허용을 물음 → **사용자 판단 대기**(localhost 시험에는 필요 없음) |
| **Ableton: windmonarch AbletonMCP**(MIT) | GitHub main | Remote Script를 `User Library/Remote Scripts/AbletonMCPLocal`에 복사(파일만) | 코드 읽기: localhost:9877만 · 임의 코드 실행 없음 | Live 환경설정에서 Control Surface 고르기·시험 세트 필요 → **미시험** |
| **Ableton: Producer Pal**(MIT, 상표 주의) | v2.5.0 `.amxd`(MIDI effect) | `User Library/Presets/MIDI Effects/Max MIDI Effect/Producer Pal (test)/`에 복사(파일만) | REST(localhost:3350 `/api/tools`)로 MCP 없이도 시험 가능함을 문서로 확인 | 시험 Live 세트에 장치 넣기 필요 → **미시험**. 현재 Live에 저장 안 된 `Untitled*` 세트가 열려 있음 |
| **vork** | v0.2.0(SHA256SUMS 일치) | 공식 설치 스크립트 대신 **휴대용 폴더**로 풀기(사용자 PATH 안 바꿈) | `vork --version`·`help limits`·`init` 됨 | **렌더 불가: GTX 1660 SUPER는 하드웨어 레이 트레이싱 없음 → "unsupported GPU"**. 장면 작성·도움말만. 렌더하려면 RTX급 GPU(새 비용) 또는 원격 GPU |

### 9.8 이어서 확인 (2026-11-08 09:30~10:05 KST, 사용자 답: 방화벽은 사용자가 '허용' · TD 동의 허락 · Live Untitled 세트 버림)
- **TDMCP 확인됨(인증 켠 채):** 우리 시험 클라이언트가 표준 OAuth(브라우저 → TD 동의 창 → localhost 콜백)로 연결 → **도구 26개** · `create_operator`로 noiseTOP·nullTOP 생성 · 화면에 보임 · `get_errors`가 "입력 없음" 정확히 보고 · **TD Ctrl+Z 두 번 → 상태 줄 "Undid: MCP create_operator"** · 다시 읽으니 `/project1` 비어 있음. 서버 끄고 시험 프로젝트 저장. 동의는 실행마다 새로 물음(토큰을 메모리에만 둠).
- **Live:** 원래 Live가 밤새 **응답 없음(CPU 14시간)** → 사용자 답대로 `Untitled*` 버리고 강제 종료 → 다시 켤 때 Live 12.4.7 자동 업데이트가 설치되던 중이라 끝날 때까지 기다림 → 새 세트.
- **windmonarch AbletonMCP 확인됨:** 환경설정 Control Surface **2번 칸**에 AbletonMCPLocal(1번 칸 사용자 MIDI Mix 그대로) → **도구 72개** · 세션 읽기 · MIDI 트랙·클립·노트 2개 만들기 · 트랙 정보 읽기 · **undo 도구 3번 → 트랙 수 4로 돌아옴**. 노트 내용 다시 읽기는 이 시험에서 안 함.
- **Producer Pal 확인됨:** `.amxd`를 MIDI 트랙 1에 넣음(실수로 두 번 들어가 둘째는 포트 충돌 "Error" → 지움) → REST `localhost:3350` **도구 22개** · Live 세트 읽기 · 트랙 만들기 · 클립+노트 3개 · **노트 그대로 다시 읽힘**(`v100 n/4 C3 1|1 / E3 1|2 / G3 1|3`) · Live Ctrl+Z 3번(클립·이름·트랙 따로)으로 원래대로. 장치의 "Finish installation…"(Remote Script 설치 안내)은 누르지 않음 — 자동화 봉투 읽기 등 일부 기능용.
- **두 후보 비교(같은 시험, 사실만):**
| | windmonarch | Producer Pal |
|---|---|---|
| 들어가는 곳 | Remote Script(Live 환경설정 칸 하나) | M4L 장치(세트 안 트랙에) |
| 호출 | MCP(stdio) → localhost:9877 | MCP 또는 **REST**(localhost:3350, MCP 없이도) |
| 도구 수 | 72 | 22(대신 경로 문법 하나로 여러 개를 한 번에) |
| 이번 확인 | 만들기 + undo 도구 | 만들기 + **노트 되읽기** + Live Undo |
| 우리 쪽 의미 | 세트와 무관하게 늘 켜짐 | 세트에 장치를 넣은 곳에서만(옵트인 — 우리 CW Bridge와 같은 모양) |
| 라이선스 | MIT | MIT(이름은 상표 — 포크하면 다른 이름) |
- **정리:** 지금 PC에 남아 있는 것: Live 환경설정 2번 칸 AbletonMCPLocal(매 Live 실행 때 localhost:9877 열림 — 원하면 None으로 되돌림), User Library의 두 후보 파일, 시험 폴더. 백그라운드 Blender MCP는 끔. TD 서버 끔. Max 시험 패치는 열려 있음.
