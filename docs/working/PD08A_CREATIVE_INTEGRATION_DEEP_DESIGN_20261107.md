# PD-08A / Creative Integration — Ableton·Max 철학 기반 심화 설계 (2026-11-07)

> 상태: **PROPOSED / DISCUSSION DRAFT**. 사용자 2026-11-07 후속 요청: "좀 더 구체적으로 구상을 해보자 내 철학에 맞게". 아래는 구현 권고안이며 아직 사용자 세부 승인이나 실제 동작 검증이 아니다. **기존 PD-08A 우선순위와 PD-00~15/CW 원문·기각 결정을 변경하지 않는다.**
>
> 목표: 연결 기능을 늘리는 게 아니라 **DAW/Max에서 실제로 생긴 음악적 현상·알고리즘·관계를 포착 → 구조·특성·상태·시간을 구분 → 자유 변형 → 원래 DAW나 다른 매체에 재조립하는 창작 가능성을 연다.** Ableton에서 작곡·편곡·믹싱하고 우리 제품에서 생성/발견·관계 변형하며 왕복한다. 독립 창작 앱을 Ableton의 단순 외장 이펙터로 축소하지 않는다.

## 1. 철학에서 도출한 구현 불변식

1. **한 작품, 여러 작업 환경:** Live Track/Clip/Device와 Max patch를 현재 Artwork/Structure/Result 안의 *외부 포트/참조*로 다룬다. 새로운 DAW 모드, Max 모드, 별도 라이브러리/그래프를 독립 제품으로 추가하지 않는다. 실제 실행 주체/소유자는 각 원래 앱에 남는다.
2. **재료의 계층을 혼동 금지:** 오디오 샘플·MIDI 이벤트·음향/리듬 특징·상태 변동·실제 공개된 생성 규칙·AI가 추정한 관계를 각각 다른 표현으로 두되 같은 Fragment/Closure 및 타입·Mapping 계약으로 결합. Live에서 VST 소리를 관찰했다는 이유로 VST 내부 DSP 원리를 알아낸 것처럼 표시하지 않는다.
3. **절차 강제 없음:** Live에서 Clip으로 시작/우리 Result에서 현상 잡기/Max 노드 선택/AI 새 법칙 요청 등 어느 입구로도 작업 가능. 첫 동작은 선택→끌어다 연결(또는 '여기로 보내기')이면 충분. 복잡한 inspector는 필요할 때만.
4. **양방향은 단순 왕복이 아님:** Live 오디오의 amplitude/groove가 3D 법칙을 바꾸고, 3D 상태가 Live 필터/클립의 **생성 관계**를 다시 바꿀 수 있어야 한다. 단순 공유 노브 테스트와 인과·상태 변경 테스트를 별개로 둔다. 피드백은 명시된 fixed-delay Bridge 기본, 부하 의존 최신값은 옵션.
5. **실험 자유와 원본 불변:** Live Set/Max 패치 원본 변경은 외부 효과다. 샌드박스 Set/복제 클립/별도 트랙/새 패치에서 먼저 실험, 유효성/원본/권한/버전/Undo 경계 명시. 사용자 동의 없이 기존 Automation·트랙·패치를 덮어쓰거나 재설정 금지. 미학적 평가·취향 수렴을 기본으로 사용하지 않는다.
6. **기존 코어 재사용:** TYPE-01·STATE-01·TRAJ-01/02·CUT-01/02·MAP-01/02·BIND-01·LOOP-01·BRANCH-01·TIME-01·LAT-01·UCR의 동일 자료구조/명령/분기를 사용. 연결용 새 객체/저장 형식/독립 엔진 증식을 방지.

## 2. 사용자 경험: 하나의 '외부 요소'를 일반적인 그래프 요소처럼
- Ableton에서 사용자가 MIDI 클립, 오디오 클립, 트랙 출력, 노브, 장치를 선택하거나 M4L bridge에서 '이 요소 열기'를 실행 → Creative Workstation의 구조에 **원격 포트 카드**(이름·지금 받을 수 있는 입력/출력·소유 앱)로 나타남.
- 포트를 다른 노드/결과로 끌어다 꽂으면 동일한 Mapping 객체가 생성되고 실제 신호/Clip 작업을 연결. **단순한 기본**(타입이 맞는 경우 값·beat/초 변환·명시된 범위), 원치 않는 자동 음계/리듬 정량화/매핑 미학 변경 금지.
- 사용자가 Result에서 그 소리의 특정 변화나 Live MIDI 패턴을 잡으면 **기존 Capture + Closure**가 결과 파일/타이밍/이벤트/가용한 실제 원본 구조/추정 후보를 구분해 제시. 직접 측정/부분 추출/AI 모델 재발명 중 어떤 표현을 쓸지 **선택 이후** 바꿀 수 있음. 첫 포착 시 대화형 마법사나 새 모드 금지.
- 원본 그래프 및 Live 내부 구조의 **접근 가능성**이 다름을 표기: CW native node=source/코드, Max opt-in patch=공개한 patch와 내부, Live MIDI Clip=notes/velocity/timing, audio clip=샘플/warp/automation metadata, VST instrument=Live에 공개된 parameter + 오디오 결과(내부 DSP 추정만 가능).
- Live에서의 변경은 관찰/다른 파라미터 조작/새 Clip 작성/원본 덮어쓰기로 **권한을 구분**. 기본은 관찰·새 클립/트랙·Preview; 외부 기존 데이터 교체는 변경 미리보기 뒤 명시적 실행. Undo는 Creative Workstation과 Live에 각각 독립 기록; '완전 원자적 전역 Undo'라고 주장 금지.

## 3. 한 논리 인터페이스, 세 종류의 실행 경로
1. **Live 제어·클립 (가장 빠른 코어):** M4L bridge가 Live Object Model의 live.path/live.object/live.observer, Clip note API, ClipSlot/Track create MIDI/audio clip을 호출한다. 로컬 통신(UDP OSC 또는 Node for Max/IPC)으로 창작 그래프에 연결. 비실시간 API와 오디오 callback 완전 분리. 편집 대상 identity는 Live Set/track/clip/device/parameter 경로 + 현재 세션 revision/capability로 확인, 오래된 ID의 재사용 차단. Live 'Copy LOM Path'(Live 12에서 제공)를 대상 연결 보조 수단으로 사용 가능. 노드/트랙을 자동 대량 삽입하지 않는다.
2. **재생 시 정밀 제어:** M4L에서 Live 파라미터의 audio-rate 리모트 제어는 live.remote~ 등 공식 DSP 경로 이용. **중요: live.remote~ 연결 중 대상의 기존 Automation은 비활성화될 수 있고 원래 설정값/Undo가 갱신되지 않는다**. 따라서 '관찰' ↔ '임시 점유 모듈레이션' ↔ '영구 새 클립/오토메이션 커밋'을 명확히 구분하며, 원래 Automation과 우리 외부 제어가 동시에 같은 파라미터의 최종값을 소유한다고 표시하지 않는다. disconnect 시 제어권 해제. 실제 sample accuracy는 M4L audio thread 내부 신호에만 해당하며, 외부 앱 네트워크 이벤트가 sample-accurate하다고 오기 금지.
3. **실제 오디오 경로:** (a) MIDI/Control→Live 내부 synth/Max DSP가 Live audio thread에서 실행되도록 하는 host-native/Max-for-Live DSP 방식(가능한 operator subset만, source 유지·안전 stage/commit), (b) 앱이 생성한 WAV를 새 Live 오디오 클립에 삽입, (c) 네이티브 엔진/Win ASIO와 Live VST3 effect/instrument의 RT-safe IPC(shared memory/ringbuffer)로 arbitrary PCM 스트림 왕복. **세 경로를 동일 기능이라고 하지 않는다**. VST3를 반드시 첫 구현으로 고정하기보다 **Max 내 DSP 배치 vs VST3 브리지**의 지연/표현 범위/개발 부담을 실측하여 보완적으로 사용. 독립 엔진을 대체하지 않는다.
4. **Standalone Max:** 기존 7400 OSC 시험 재사용. Max patch의 노드·추출 가능한 입출력·상태의 공개는 사용자가 지정한 inlet/outlet/opt-in subpatch부터. Max 안에서 생성한 함수/패치를 그대로 가져올 수 있는 부분과 외부 연결로 남을 부분을 구분. M4L와 Max는 *공통 논리 포트 계약*을 공유하되 각각 별도의 capability 및 배치/런타임을 가진다.

## 4. 시간/매핑/피드백 계약
- Musical beat/phase/tempo (Link), Live arrangement/song position (LOM), audio sample frame/host DSP (오디오 bridge), 우리 simulation tick, monotonic event timestamp를 혼동하지 않는다. 각 값에 어떤 시계를 기준으로 하는지, 변환된 시간·지연·신뢰 구간을 기록.
- Link는 BPM·박자 phase를 공유할 뿐 Arrangement 위치를 직접 공유하지 않는다. 전역 pause/seek/loop/재시작/마디 경계 적용은 LOM+타임베이스와 정확히 역할 분리.
- `event=(origin,clock,time,kind,value,revision)`과 `port=(dataType,unit,rate,domain,owner,read/write,latency,provenance)` 같은 **기존 typed graph 포트의 외부 변형만 추가**. 메시지 송수신용 별도 작품 상태 복제 금지.
- 리듬 통계·Feature→Live 파라미터는 물리적으로 호환되는 단위 변환만 자동. 미적 의미 변환(밀리고 당기는 리듬→입자 지연/필터 컷오프)에는 *보이는 Mapping 관계*와 직접 조절 범위·곡선·결합방식 제공.
- 두 시스템이 동일 파라미터에 쓰기 시합하면 **single writer / explicit takeover / 합성 가능한 별도 modulation 입력** 중 지원 가능한 방식만 활성화. Live Automation 손실·불명시 priority 금지.
- `audio→feature→particle_state→Live FM modulation→audio`에 닫힌 루프가 있으면 도메인 전환 때 고정 지연을 명시. GPU/AI/네트워크 완료를 audio thread에서 기다리지 않음. 놓친 deadline은 직전값 유지+gap/latency 표기.

## 5. 작품 기반 창작 시나리오 4개
### S1. Live 드럼 패턴에서 '머뭇거림'을 꺼내 다른 현상을 만든다
1. Live MIDI drum clip을 선택. MIDI note start/velocity/duration/probability를 원자료로 읽고 beat/tempo 기반 이벤트로 가져온다. 오디오 드럼일 때는 sample file 또는 녹음된 출력에서 onset/energy 특성을 **분석**한다. MIDI가 없는 audio를 실제 MIDI 원본으로 주장 금지.
2. (d_i=t_i-Q(t_i)) (그리드 대비 박자 시차), inter-onset interval, velocity/intensity, repetition/condition을 계산하고 특성 신호로 표시. 이 특성을 만드는 생성 알고리즘은 **추정/재발명 후보**로 AI·사용자가 수정할 수 있음. 원본 실제 생성 원리와 다르게 표시.
3. 그 **불규칙성/정지/변화율**을 입자 가속 또는 FM modulator index에 Mapping. 원본 MIDI 클립이 바뀌면 추출 snapshot을 자동 덮어쓰지 않고 link/read/재추출/독립 분기 상태를 사용자가 확인.
4. 새로운 인과 관계를 돌리고 독립 branch에서 다른 해석법을 실험 → 마음에 든 변화만 Live 새 MIDI clip/parameter control 및 CW 조각으로 남김.
**새 창작 가능성:** Groove 복사뿐 아니라 드럼의 시간적 성질을 시각/소리 생성 법칙으로 다시 만든다.

### S2. Live 이펙트 후처리 오디오가 입자를 움직이고, 입자가 다시 사운드를 변조
- Live 음향 출력 경로에 사용자가 명시적으로 삽입한 Audio Bridge 이후의 실제 PCM을 분석. 삽입 전 sample/Clip 원본과 이 지점의 처리 완료된 음향을 구분.
- (E(t)=\mathrm{feature}(x_{\rm Live}(t))); (p_{n+1}=F(p_n,E_n)); (m(t)=G(p(t))); Live synth target (\theta(t)=M(m(t-\tau))).
- \(\tau\)는 임의로 감춘 것이 아니라 도메인 경계/실측 지연 및 선택된 fixed-delay 기준. 원래 Live automation의 점유·해제 동작을 명시.
- 간단한 드래그로 연결 가능해야 하고, 필요하면 스펙트럼/feature/피드백 gain/지연/확률 분포까지 펼쳐 정밀 제어. 결과를 녹음하거나 새 소리로 고정할 수 있지만 원본 law(또는 측정/추정)의 별도 참조를 보존.
**새 창작 가능성:** 오디오에 반응하는 영상/입자가 다시 악기의 내부 변화에 영향을 미치는 동적인 창작 관계.

### S3. 우리 AI가 새 계산 법칙을 발명하고 Ableton에 음악 재료로 넘긴다
- AI가 사용자의 "불규칙하지만 반복되는 생성 관계" 요청에 실제 원시 계산/상태/시간 법칙을 창작 → CW 코드/graph에 검증/직접 편집.
- MIDI notes, CC, discrete event, rendered audio, 고속 param signal 중 해당 표현을 사용자가 대상에 직접 연결; Live에서 **새 clip/새 track**으로 출력. 실행 불가 법칙도 CW에 보존. 생성된 Live 결과를 다시 선택→포착→변형 가능.
- Live LiveAPI가 제공하지 않는 plugin 내부 DSP를 AI가 아는 것처럼 편집하지 않는다. 공개 파라미터만 직접 제어하고 나머지는 청취 결과 기반의 별도 후보로 표시.
**새 창작 가능성:** 정해진 시퀀서·Arpeggiator 밖의 연산 자체를 만들어 실제 곡 편집에 사용.

### S4. Max patch와 구조/계산 규칙을 교환
- Max에서 사용자가 공개한 subpatch/inlet/outlet/parameter/state를 CW 외부 포트에 연결 → CW 결과 선택/Closure로 보존·새 코드 연산자와 결합 → 제약 맞으면 Max patch로 내보내고, 안 맞으면 외부 실행 링크로 남김. 단순 OSC 값 수신 증명과 임의 패치 원본 변환 성공을 명확히 분리.
- 독립 Max와 M4L는 사용 가능한 오디오/입출력/LOM/배포 범위가 다르므로 수단을 무조건 통일하지 않는다.

## 6. UI와 상태
- **기본 UI:** 기존 Result/Structure/Inspector 유지. 한 외부 요소 선택 → 작은 카드에 앱 이름, 정확한 트랙/클립/파라미터/소스 범위, 사용 가능한 포트, 연결상태(연결/관찰/실제 제어/저장된 클립), 원본/추정 배지. 누르면 실제 소리/클립이 있는 곳을 가리키고 관련 CW 구조가 밝아짐. 우클릭에서 포착/이어서 연결/잠깐 끊기/원본 보기. 외부 앱에서도 소규모 M4L bridge로 '선택 보내기'.
- **깊은 편집:** Mapping/최종값, event timing, 현재 제어권/자동화 영향, 실제 로컬/외부 latency, 추출 의존성, 코드, 원본·추정·로그, Clip/Set 외부 쓰기 diff 순차 공개. 사용자가 만든 사용자 정의 메핑/조작기 저장 허용. 기본 패널/메뉴를 매 앱마다 복제 금지.
- **저장:** Live Set 참조(프로젝트/트랙/클립 ID 재연결 검증), 우리 Closure/Linerage, audio/sample snapshot은 별도, 연결/권한/원본 경계/상태를 저장. Live 파일 이동·클립 삭제 때 다른 것으로 침묵 재바인딩 금지.

## 7. 구현 순서 (현재 PD08A A0~A7을 실제 창작 결과 중심으로 다듬는 제안)
1. **A0/1 (Sonnet Medium):** 실제 Live·M4L 설치/버전 검사, M4L 소형 bridge(amxd), 트랙/클립/선택 Parameter read+observe+write, 외부 포트 표시. 먼저 Live knob→CW graph→Live parameter **한 번의 사용자 행동** 확인.
2. **A2 (Sonnet Medium):** Live MIDI Clip 읽기/새 클립 생성 및 get_all_notes_extended/add_new_notes, Audio Clip file_path/read/clip creation, Session+Arrangement 둘 다 사용자 Set 사본으로 실검. Clip source/probability/velocity/beat 보존.
3. **A3 (Opus High 설계, Sonnet 구현):** S1 리듬 현상 Closure → particle/FM 법칙 재이식 → 신규 Live Clip/parameter, 파생 규칙을 직접 수정 가능한 첫 제품 증명. 기존 PD08 generative relationship 재사용.
4. **A4/5 (Opus High 결정 게이트):** Max DSP-in-host 방식과 네이티브/VST3 공유메모리 방식의 3요소(일반성·RT 안전·외부 의존) 비교, 각 대표 오디오 path smoke test. 가능한 경로로 S2 완수하고 Link/arrangement/host-sample clock 경계·고정 지연 측정.
5. **A6 (Sonnet 구현 + Opus architecture):** 기존 Max OSC 7400을 타입화/subscribe/ack, 사용자 opt-in patch published ports, S4 인수. Max 내부 임의 patch import는 PD13 범위로 남겨 지원/미지원 표기.
6. **A7:** S1~S4 및 Live+CW+Max 실제 통합 시험, UI/Undo/Save/Reopen/track deletion/autoclip overwrite protection, MIDI/44.1k/48k sample rates, restart/disconnect, xrun & latency. 실패를 무효화·Mock으로 숨기지 않음.

**조기 납품 판정:** 하나의 실제 Live MIDI clip에서 리듬 특성·생성 원리를 구별해 CW 3D/사운드 법칙에 사용하고 새로운 Live Clip을 만드는 **S1 끝까지**가 가장 우선. A1 수신만으로 "연동 완성" 아님. 실시간 오디오/Max 깊은 패치 수정을 뒤에 별도 정직한 게이트로 분리.

## 8. 열어 두어야 할 결정 (승인 아님)
- **D-1:** 사용자가 원한다면 외부 소리/Clip의 어떤 영역까지 실시간 기록·분석할지. 기본은 비침해, 짧은 소급 버퍼는 오디오 경로와 권한·예산 측정 후.
- **D-2:** CW origin 소리 일부를 M4L host DSP에 실행시킬 포터블 subset vs VST3 audio bridge를 언제 어떤 작업 기준으로 병행할지. 벤치마크 전 확정 금지.
- **D-3:** Live 기존 parameter 자동화에 우리 변화를 어떤 제어 방식으로 **보여줄지**. M4L remote takeover, 별도 modulation 대상, clip automation commit 지원을 능력별로 조사하고 한 화면의 정확한 뜻으로 분리.
- **D-4:** 여러 Live 인스턴스/Set, 서로 다른 오디오 샘플레이트와 과금/권한을 가진 환경까지 언제 확장할지. 첫 실앱 vertical slice를 지연시키지 않는다.

## 9. 공식 구현 근거 및 정본
- Ableton Live M4L/API: https://help.ableton.com/hc/en-us/articles/5402681764242-Controlling-Live-using-Max-for-Live
- Live LOM Clip (note/audio path/warp): https://docs.cycling74.com/apiref/lom/clip/
- Live LOM ClipSlot (new MIDI/audio clip): https://docs.cycling74.com/apiref/lom/clipslot/
- Live LOM Track (Arrangement clip creation): https://docs.cycling74.com/apiref/lom/track/
- live.observer (main thread/deferred notification): https://docs.cycling74.com/reference/live.observer
- live.remote~ (audio-rate control and automation disable): https://docs.cycling74.com/reference/live.remote~
- Max for Live integrated limitations: https://docs.cycling74.com/userguide/m4l/live_limitations/
- Node for Max bundled in M4L devices (conditional implementation): https://docs.cycling74.com/legacy/max8/vignettes/03_n4m_projects_devices
- Ableton Link limitations: https://help.ableton.com/hc/en-us/articles/209776125-Link-features-and-functions-FAQ
- 내부 원본: docs/working/OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md, docs/archive/23~26, docs/archive/16~21, Issue #40/CUT·FRAG·MAP, PR #61 PD08 and PD13, docs/working/PD08A_ABLETON_MAX_INTEGRATION_20261107.md, docs/working/CONNECT001.md. 구체 코드 구현 전 최신 working branch를 대조한다.
