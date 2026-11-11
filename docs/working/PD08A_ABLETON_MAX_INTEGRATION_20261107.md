# PD-08A — Ableton Live·Max 긴급 양방향 창작 연동 (2026-11-07)

**위치:** PD-08 완료 직후, PD-09 이전에 실행할 독립 제품 납품 패킷. 기존 PD-00~15 및 CW-101개를 삭제/재번호화하지 않는다. **사용자 직접 요구:** "Pd08번 다음에 급하게 에이블톤이랑 맥스 연결하는 플랜을 넣어야해 ... 특히 에이블톤." 우선순위는 사용자 지시, 아래 구현 방식은 **PROPOSED**. 실제 상태(2026-11-07 22:40): A1·A2 일부 구현·**사용자 PC 실앱 일부 확인**, S1 첫 조각은 가짜 Live까지 — `MCP_TRIPO_VORK_INTEGRATION_REVISION_20261107.md` §9.1 · 코드 PR #65 `docs/working/PD08A_LIVE_MAX_BUILD.md`. PD-13의 외부 호환성 심화/AI 기술자와 중복하지 않는다.

## 0. 제품 목표와 사용자 행동
우리 프로그램은 독립 다매체 창작 엔진으로 남고 Ableton은 실제 작곡·편곡·믹싱·클립 작업의 호스트로 사용한다. 사용자는 (1) 우리 프로그램에서 만든 자연/입자/수학적 생성 규칙으로 Live 악기·이펙트·MIDI·오디오를 제어하고 (2) Live에서 선택한 클립/트랙/소리/파라미터를 우리 프로그램에 실제 입력·창작 재료로 보내며 (3) MIDI/오디오 생성 결과를 Live 클립/Arrangement에 반영하고 (4) Max 패치에서도 같은 데이터를 왕복·수정한다. 연결은 별도 복잡한 패널 여러 개가 아니라 **외부 장치/작품을 포트 하나로 보고 필요 시 펼치는 방식**. 기술이 단순값 전송을 넘어서는 PD-08의 생성 규칙 변환·Closure·출처/구조 연동을 훼손하지 않는다.

**핵심 정책:** 각 시스템의 실제 소유권 유지(Live 클립/장치 = Live, 우리 그래프/Closure = 우리 프로그램). 외부 상태 읽기를 완전한 DSP 원본/내부 플러그인 구조 획득으로 과장하지 않는다. Sample/audio/MIDI/parameter/clip metadata/관찰된 반응/추정된 관계를 구분. Live 외부 수정은 우리 Undo가 자동 원상복구할 수 있다고 표시하지 않음.

## 철학 기반 심화 설계안 (2026-11-07 / 사용자 후속 구상)

- [PD08A_CREATIVE_INTEGRATION_DEEP_DESIGN_20261107.md](PD08A_CREATIVE_INTEGRATION_DEEP_DESIGN_20261107.md) — **구상 초안 / 미승인**. S1 Live MIDI 드럼의 리듬 성질 포착→CW 입자/FM 생성 관계→새 Live clip, S2 Live 처리 오디오↔시각 상태↔Live 악기 피드백, S3 AI 새 법칙→Live MIDI/audio, S4 Max patch opt-in 포트. 동일 Closure/Mapping/Branch·권한/출처/시간 계약 재사용. **A1 단순 연결 테스트를 제품 완료로 취급하지 않으며 S1 실앱 완주 우선**.
- 공식 Live API 제약: M4L live.remote~의 외부 실시간 제어는 대상 Live automation을 비활성화할 수 있으므로 **관찰/임시 점유/새 클립·오토메이션 적용을 분리**한다. Live 외부 원본 구조의 원인 관찰과 AI 추정 모델을 혼동하지 않는다. 구현 방향으로 확정하려면 실앱 검증과 관련 미결정을 거친다.
- A4의 VST3 방식이 단일 강제 경로는 아니다. **M4L 호스트 내 DSP와 네이티브 VST3 IPC를 실제 작업·성능·자율성 기준으로 비교**하고 필요한 경로만 채택한다. 본문 A0~A7 기존 권고·수용조건은 이 자료가 구현 전 추가 검토하게 한다.

## 2026-11-07 MCP 도입으로 변경된 구현 전략 — 반드시 선행 검토

**[MCP·Tripo·vork 외부 툴 채택/기존 계획 개편](MCP_TRIPO_VORK_INTEGRATION_REVISION_20261107.md) §3/§5**를 먼저 읽는다. 특히 **A0에서 Producer Pal(12.3+ M4L+MCP/REST; 12.3에 일부 API 제한) 및 windmonarch/AbletonMCP(12.2.7+)를 실제 Windows Live 12.3에서 비교**한다. 실제 트랙·클립·파라미터 CRUD가 가능한 경로는 재사용하여 중복 M4L 구현을 줄이고, 기존 A1의 독자적 'M4L bridge.amxd'는 **관찰/정밀 제어/typed port/authority 및 미지원 기능에 필요한 최소 구현**으로 범위를 조정한다. A2의 MIDI 노트/클립/오디오 생성도 기존 API/REST/MCP가 충분하면 재사용한다. 후보의 실앱/라이선스/원본 보호 조건에 실패하면 직접 M4L/LOM adapter로 되돌아간다. **(Claude 검토 §9: 그 직접 adapter `CW Bridge.amxd`는 이미 있고 실앱 일부 확인됨 — 버리지 않고, MCP는 AI 편집 범위를 넓히는 추가 경로로 비교. 설치는 사용자 승인 뒤.)** 외부 Claude Code MCP 연결 성공과 우리 앱 내부 직접 AI tool client 구현 성공은 별도 증거. **A3~A5의 생성 관계 왕복·시간/Latency·실시간 MIDI/PCM/VST3·M4L DSP는 MCP로 대체 금지. A6 Max9 patch AI 편집은 기존 Max MCP 후보 우선 평가하고 OSC 실제 제어 브리지는 그대로 둔다.** 이 절은 아래 초기 A0~A7 원문보다 이후의 실행 우선순위이며, 변경되지 않은 수용조건은 모두 보존한다.

## 1. 기술 연결 구조 — 역할 분리
```text
Creative Workstation (Artwork Graph / UCR / UI / AI)
 ├─ Control/Event Bridge <-> Max for Live 디바이스 (Live API: 관찰·설정·클립/파라미터)
 │                              └─ Ableton Live 12.x (Track/Clip/Device/Arrangement)
 ├─ MIDI/Event Bridge <-> M4L 장치 또는 가상 MIDI 포트 <-> Live MIDI 악기
 ├─ Audio Engine <-> [후속: VST3 instrument/effect bridge + shared memory IPC] <-> Live audio chain
 │                └─ [빠른 대안: WAV/AIFF 렌더 -> Live에 오디오 클립 생성]
 ├─ Sync Bridge <-> Ableton Link (tempo/beat/phase; optional start-stop)
 │                └─ Live API song time/clip position 관찰 (특정 타임라인 위치)
 └─ Existing Max Bridge <-> standalone Max 9 patch (OSC 7400 loopback, existing proof)
```
- **제어 및 구조 API:** Max for Live(M4L)의 공식 Live Object Model(LOM) + `live.path`, `live.object`, `live.observer` 우선. 외부 앱과 M4L 사이의 제어 메시지는 로컬 IPC/OSC, 타입/단위/시간/출처를 가진 정해진 프로토콜. 장치 로드/삭제·사용자 트랙 변경에 따라 live ID가 달라질 수 있으므로 매 재연결 시 경로·현재 Live 오브젝트 재검증. 클립 미존재/쓰기 불가·freeze/입출력 제약은 capability matrix로 표시.
- **M4L 호환:** Live Suite 또는 Standard+Max for Live 추가 제품에서 공식 지원. 다른 에디션일 때는 제한을 명시하고 MIDI 포트/렌더 기반으로 빠른 양방향 연동을 먼저 검증, M4L 경로의 모든 기능을 보장하지 않는다.
- **음향:** OSC/Node for Max/JavaScript 이벤트 경로는 *오디오 샘플 스트리밍용이 아님*. 빠른 완성 MVP는 **파일 렌더/클립 삽입 + MIDI/파라미터 양방향 실시간**. 안정적인 **오디오 실시간 왕복**은 native DSP와 **VST3 플러그인 브리지**를 별도 단계에서 제작한다. VST3 플러그인 콜백은 lock-free 링버퍼/공유 메모리, sample-rate/채널/블록 크기 계약, underflow/overflow 처리, bypass 안전성을 갖출 것. WSL2/웹 Web Audio와 Windows Live ASIO를 자동 공유한다고 가정 금지. 가상 오디오 케이블 등은 사용 가능한 환경의 임시 선택지일 뿐 기본 아키텍처로 강제하지 않는다.
- **동기화:** Ableton Link는 tempo/beat/phase 동기용. start/stop은 양쪽 옵션이 켜져야 공유되며 **Arrangement Song Position을 전달하지 않는다**. 재생 위치/클립 위치는 별도 LOM 관찰. Link 참여 앱 사이 템포 변경 경합·Live 템포 automation 우회/덮어쓰기 가능성 안내. 동기 보정은 실측, 막연한 sample-accurate 보장 금지.
- **Max 단독:** 기존 `integrations/creative_workstation.maxpat`, `integrations/max_receiver.js`와 `docs/working/CONNECT001.md`의 127.0.0.1:7400 수치 전송/read-back을 기반으로 확장. Max9 고유 patch observer/edit bridge(선택/지정된 object 및 사용자 패치 권한 한정)와 M4L 연동 어댑터는 목적이 다른 별도 구성이다. 사용자의 기존 패치/Live Set 무단 덮어쓰기 금지.
- **보안·견고성:** 로컬 loopback 기본, control/data 및 MIDI/audio 분리, 버전 handshake, device identity, requestId/ack, timeout/retry(비멱등 생성 명령 무조건 재실행 금지), bounded queue, rate-limit, stale revision, 포트 충돌 검출. audio callback에서 network/디스크/AI/GUI 대기 금지. 긴급 연결은 동작 중 강제 변경 없이 수동 disconnect/bypass·복구 가능해야 한다.

## 2. PD-08A 실행 순서 — 실제 사용 가능한 결과부터
| Sub | 사용자에게 전달할 실제 기능 | 구현 및 실앱 검증 게이트 |
|---|---|---|
| **A0 현황/기반 확인** | 연결 가능한 Ableton/Max 표시, 지원/불가 설명 | 사용자 PC Live 버전·에디션·M4L 사용 가능 여부, Live 실실행/Max9, 기존 7400 포트/bridge, 현재 오디오 엔진을 검사. 공식 LOM의 실제 Live 12.3 지원 여부는 메서드별 테스트. Mock/loopback과 실앱 분리. |
| **A1 Live 양방향 control** | 앱에서 Ableton 연결 → 현재 트랙·클립·장치·파라미터 읽고 선택·변경; Live 노브를 움직이면 앱에도 반영 | 작은 Max for Live bridge.amxd. LOM get/set/observe, OSC/IPC ack·schema. 재선택/삭제/재시작에도 stale ID로 다른 대상 변경 금지. 임의 VST 내부 구조를 읽는다고 주장 금지. |
| **A2 MIDI·Clip·Arrangement** | 생성된 음악을 Live 악기로 연주하고, MIDI 노트·소리 파일을 Live Session/Arrangement 클립으로 전송 | Live MIDI event 경로, 클립 생성/노트 삽입(LOM), 생성 WAV 렌더→Session/Arrangement 오디오 클립(`ClipSlot.create_audio_clip`/`Track.create_audio_clip`) 실제 시험. 중복 실행 시 중복 클립 방지·이름/타임포지션 충돌 미리보기·Undo 경계. |
| **A3 Live → 창작 엔진 피드백** | Live가 내는 MIDI/노브/클립 이벤트·분석용 실제 오디오를 입력으로 받아 우리 생성 법칙을 다시 변화 | M4L의 MIDI/param/clip listener; 오디오 입력은 아래 A4의 audio bridge가 준비되기 전에는 명시적인 녹음·렌더·파일 경로로 제공. 내용의 실제 입출력과 metadata만 받은 경우 구분. |
| **A4 양방향 실시간 오디오** | 우리 소리를 Live에서 Instrument/Effect처럼 듣고, Live 오디오를 우리 프로그램으로 보내 처리해 되돌려 받음 | Native engine + VST3 bridge 설치/로드, duplex PCM, 채널/샘플레이트 변경, 5분 이상 연속 재생, 끊김/지터/드롭아웃 기록, 중단·복구/비연결 바이패스, 외부 원음과 처리음 A/B. DSP 경계와 RT 안전 계측. |
| **A5 시간·정밀도** | Live BPM/박자와 우리 재생 일치, 특정 마디에서 모듈레이션/클립 적용 | Link 페이즈/비트/tempo, 선택적 start-stop; LOM 위치 읽기/별도 seek와 구분. TIME-01 prepare→arm→commit, LAT-01 측정 오디오 loopback/대기시간 보정, 재생/정지/tempo 변경/seek/세션 재오픈 테스트. |
| **A6 Max 전문 제어 확장** | Max 패치의 입력/출력/파라미터를 고르고 왕복 연결, 일부 패치 결과를 작품 재료로 사용 | 기존 Node for Max OSC에서 타입화된 메시지 + ACK + 양방향 subscribe + opt-in object export로 확장. M4L 내장 Max 패치와 단독 Max의 차이를 실앱 검증. 사용자 패치 변경·원본 구조 import/export는 PD-13 심화와 경계 지정. |
| **A7 제품 통합 인수** | 한 작품에서 앱→Live→앱→Max→앱→Live를 연결하고 저장·재오픈·재연결·되돌리기 구분 | 아래 UAT-LIVE-01 통과. 실패 시 경로별 capability(지원/부분/불가)·진짜 에러와 복구 방법 보고. 합격 전까지 전체 "Ableton 연동 완료" 표기 금지. |

**납품 우선순위:** A0→A1→A2→A3를 조기 사용 가능 버전으로 먼저, A4/A5/A6는 필요한 엔진·재생 실측과 병행, A7은 마지막. PD-08 직후 첫 완성은 **Live로의 실질적인 양방향 창작 + Clip 반영**이며 오디오 실시간 완전 왕복은 미완성이라면 반드시 별도 표기. A4가 막혔다고 A1/A2를 사용자에게 제공하지 않는 방식은 금지.

## 3. 필수 통합 UAT-LIVE-01
1. Live의 MIDI/Audio Track과 신규 M4L Bridge를 **원본 Live Set을 보존한 복사본**에서 실행. 앱에서 Live 선택 트랙/장치·사용자가 바꾸는 parameter를 읽고 Live에서 앱 생성 노트/모듈레이션을 실제 듣기.
2. 앱의 자연/입자 관계 → Live synth 필터/매개변수 + MIDI. 결과 4마디를 MIDI Clip으로 남기고 생성 PCM은 오디오 클립으로 Session 및 Arrangement 각각 삽입 후 확인. note-on/off, 채널/벨로시티/타이밍, 실제 wav 내용/경로 확인.
3. Live에서 바꾼 clip/MIDI/param/Audio(해당 단계 지원 경로) → 우리 그래프의 입력/관계에 반영 → 결과/Closure/Structure/저장·Undo에서 provenance와 실데이터 경계 확인.
4. standalone Max9 패치로 그 중 한 관계/모듈레이션을 보내 변경한 값을 우리 프로그램에 왕복 반영(ACK/readback 확인). 동일 신호를 단순 복사한 테스트와 **생성 규칙 자체를 다른 관계로 바꾼** PD-08 테스트를 별도 실행.
5. Live 재시작/Set 재오픈/트랙 삭제 및 이동/장치 교체/연결 끊김/포트 점유/템포 변경/stop/seek/다른 sample rate에서 잘못된 대상 변경 없음·원본 변조 없음·복구 가능. 테스트 결과는 recorded/fake/loopback/real-Live/real-Max/real-audio 등급으로 분리.

## 4. 중복 방지와 기존 출처
- **PD-08:** 생성 관계의 도메인 전환·상태/시간/규칙 편집. **PD-08A:** 그 관계를 Live/Max *실제 작업 환경에서 왕복 사용*하도록 하는 연결 제품. **PD-13:** 모든 외부 전문 앱 깊은 원본 호환·AI 기술자 고도화, 사용자 파일의 원본 구조 읽기/변환 등 전체.
- **필독:** `docs/working/MASTER_EXECUTION_PLAN_20261106.md` PD-08/PD-13, `CW_SOURCE_ROUTING_MATRIX_20261107.md` PD-08/13, `docs/working/CONNECT001.md`, `integrations/README.md`, `integrations/max_receiver.js`, `integrations/creative_workstation.maxpat`, `docs/archive/16_스마트_매체간_연결_단위_시간_변환_UX_연구.md`, `docs/archive/17_다중_파라미터_모듈레이션_자동화_AI수정_합성정책_연구.md`, `docs/archive/19_변경적용시점_공통시간축_교차매체_동기화_UX_연구.md`, `docs/archive/20_저지연_출력_실측동기화_캘리브레이션_연구.md`, `docs/working/USER_REQUIREMENTS_INTERVIEW.md` 17라운드, Issue #40 / PR #61 / #65. 원본·승인/보류 구분.
- **공식 확인 자료(2026-11-07):** [Ableton M4L/LIVE API](https://help.ableton.com/hc/en-us/articles/5402681764242-Controlling-Live-using-Max-for-Live), [Live 12 M4L](https://www.ableton.com/en/live-manual/12/max-for-live/), [LOM Song](https://docs.cycling74.com/apiref/lom/song/), [LOM Track](https://docs.cycling74.com/apiref/lom/track/), [LOM ClipSlot](https://docs.cycling74.com/apiref/lom/clipslot/), [LOM Clip](https://docs.cycling74.com/apiref/lom/clip/), [Ableton Link](https://ableton.github.io/link/). 문서에 존재하는 API와 실제 Live 12.3 사용자 PC에서 작동한 기능을 구분.
- **실행 담당 권고:** 아키텍처/Live API 가능성·RT 경계·권한 등은 Claude Opus High로 설계/검토. 범위가 확정된 M4L bridge/IPC/clip 작업·단위/E2E는 Claude Sonnet Medium, 실제 Live/Max/오디오 시험은 Windows 호스트 실앱에서 수행. 기존 소스/코드/과금/설치/권한/main 병합 제약 준수.
- **인계/증거:** Implemented by, Reviewed by, Tested with(실제 Live 판본, MIDI/Audio/Max), 수정/실행 코드, UAT 결과, 연결 플로/로그, 재현 Clip/Audio/프로젝트 파일, 실측 latency/xrun, Remaining risks, 사용자 승인 대기. UAT 미완료 시 NOT COMPLETE.
