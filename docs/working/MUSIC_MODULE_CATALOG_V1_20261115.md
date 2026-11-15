# 르네트테이블 음악 모듈 카탈로그 v1 — Claude 구현용

2026-11-15 KST · [멀티트랙 스텝 시퀀서 구현 명세](MUSIC_STEP_SEQUENCER_V1_20261115.md)

목표는 스텝 시퀀서로 쓴 패턴에서 드럼·베이스·화음·질감 제작을 실제로 할 수 있는 모듈을 갖추는 것이다. 각 행은 독립 모듈 또는 공통 실행기 안의 명시된 모드다. 여러 채널이 같은 코드로 충분하면 하나의 타입과 모드로 구현한다. 1A의 결과부터 통합하고, 1B까지 각 모듈의 실제 동작을 확인하면 v1 카탈로그 범위가 완성된다. 이 카탈로그에 있는 수치·초기 옵션은 구현 기본안이다.

[DSP 심화 명세와 MOD-01~06](MUSIC_MODULE_DSP_ACCEPTANCE_20261115.md)의 기능 검증을 적용한다. 모듈별 프리셋 확장·블라인드/정밀 청취·성능 튜닝은 후속이다.

[The Grid·Chassis 동작 재현 명세](MUSIC_GRID_CHASSIS_PARITY_20261115.md)가 케이블·입출력·버스·보이스 동작을 정의한다. 순서형 체인용 v1 카탈로그의 모듈 수와 패칭 동등성은 별도로 판정한다.

[Chassis 랙 디자인과 34개 공식 모듈 대응표](MUSIC_CHASSIS_RACK_DESIGN_20261115.md)에서 패널 조작·입출력과 모듈별 인수 기준을 확인한다. 기존 v1 모듈은 아래 카탈로그의 책임이며 케이블로 실행되는 랙의 인수는 새 명세에서 확인한다.

## 1. 타입과 기본 운용

- **N = 음표 이벤트**. pitch, velocity, id, start/end를 처리한다. 변형 모듈은 출력 음의 ID를 원본과 충돌하지 않게 파생하고 note-off도 책임진다.
- **T = 순간 트리거**, **G = 지속 게이트**, **C = 제어 신호**, **A = 오디오**. 제어 포트는 단위/범위와 음수 허용 여부를 적고 A는 스테레오 지원 여부를 적는다. N/T/G 변환이 필요하면 명시적 변환을 제공한다.
- 체인 기본은 N → 노트 FX → 악기 → A 이펙트 → 믹서다. C는 매핑으로 파라미터에 들어가고 연결을 확인할 수 있다. 오디오 출력이 있는 모듈에는 바이패스 때 입력을 통과시키는지, 발음이 멎는지 명시한다. 악기 바이패스는 음소거와 기존 노트 해제를 기본으로 한다.
- 매핑 가능한 모듈은 파라미터 ID·단위·기본값·범위·매핑 스케일과 스무딩을 제공한다. 샘플 선택, 토글과 같은 열거형 값에는 연속 변조값을 더하지 않는다. 드래그·자동화 값 범위·변조 동작을 실제 편집 진입점에서 시험한다.
- 모든 샘플·프리셋·테스트 소리는 직접 만든 생성음 또는 재배포 조건을 확인한 파일을 사용한다. 상용 프리셋, 매뉴얼 문장, 독점 UI 리소스는 구현 입력으로 복제하지 않는다. 각 차용의 출처·방식·차이를 프로젝트의 차용 기록부에 넣는다.

## 2. v1A — 첫 통합 슬라이스

| 항목 | 참조 | 입력 → 출력 / 기본 조작 | 핵심 구현과 완료 기준 |
|---|---|---|---|
| **2-오퍼레이터 FM 음원** | 기존 FM, Bitwig FM-4, Chassis fracas | N/G·C → A. 음정·ratio·index·amp ADSR, velocity 감도 | 기존 앱의 FM이 주파수 변조인지 위상 변조인지 코드 기준으로 표시하고 같은 의미를 유지한다. note-off에서 release. 화음은 서로 독립인 보이스. index 변화 및 note-off를 PCM으로 확인. |
| **원샷 샘플러** | Bitwig Sampler, Chassis coupe | N/T·C → A. WAV 선택, 시작/끝, 속도/피치, reverse, 게인·팬, 원샷/게이트 | 디코딩은 실시간 경로 밖. 범위가 뒤집히거나 파일이 없으면 명시 상태. 시작/끝·reverse를 작은 비대칭 샘플로 입증. 패키징 환경과 프로젝트 재열기에서 자산 검증. |
| **기본 오실레이터 신스** | Chassis ton, Bitwig Polymer/Grid | N/G·C → A. sine/triangle/saw/pulse, 펄스폭·튜닝·ADSR | 기존 기본 발진기 우선 사용. 톱니/펄스의 상단 대역 에일리어싱을 확인한다. 1-보이스/화음에서 음높이와 ADSR 시간을 검사. |
| **AD / ADSR** | Bitwig Grid | T 또는 G → C. attack/decay, ADSR의 sustain/release | AD는 트리거, ADSR은 게이트. 재트리거와 release 중 재발음에서 시작값 정책을 정의. 출력 0~1과 단계 길이를 시험. 같은 코드로 악기 내·외부에서 쓴다. |
| **LFO** | Bitwig LFO, Chassis qmod | C/선택 G·T → C. sine/triangle/square, 동기분할/Hz, depth, phase reset | 템포 동기와 자유 주파수, 단극/양극. note reset은 옵션. 속도 변경 때 위상 연속 기본. FM index에 연결해 파형과 실제 소리 변화를 확인. |
| **필터** | Bitwig Grid SVF 계열, Chassis foudre의 필터 역할 | A·C → A. LP/HP/BP, 주파수·Q | 기존 Biquad 또는 동등한 검증된 필터를 우선 사용. 모드·샘플레이트·상한에서 안정성. 사인 스윕과 저/고역 에너지 비로 비교. |
| **트랙 믹서 및 마스터** | Chassis brin/tresse/sortie, Bitwig Tool·mixer | 복수 A → A. gain, pan, mute/solo, meter, 마스터 레벨 | 트랙 추가에 따라 입구가 함께 증가한다. 동일한 pan law와 mute/solo 의미를 사용. 클리핑 전 미터 지점과 기존 출력 보호 위치를 명시. 오프라인/라이브가 같은 믹싱 경로를 사용. |
| **노트 전조·길이·필터** | Bitwig Note Transpose, Note Length, Note Filter | N → N. 반음/옥타브, 지정 길이, 음정·벨로시티 범위 통과/차단 | 전조 전 매핑한 note-off도 따라간다. 서로 다른 세 동작을 노트 변형 군으로 제공한다. 각 효과의 삽입·바이패스에서 예상 note list를 검사. |

## 3. v1B — 기본 세트를 넓히는 모듈

| 항목 | 참조 | 입력 → 출력 / 기본 조작 | 핵심 구현과 완료 기준 |
|---|---|---|---|
| **FM 퍼커션** | Chassis fracas | T/N·C → A. 피치, FM ratio, 인덱스, 진폭·인덱스 감쇠, 선택 피치 드롭/노이즈 | v1A FM 커널을 재사용한다. 각 트랙/인스턴스로 여러 보이스. 킥·메탈 햇·스네어 프리셋의 감쇠와 스펙트럼이 구별된다. 레퍼런스의 피드백 소음 전체 동등성은 별도 추가다. |
| **디튠드 소우** | Chassis scie, Bitwig Swarm | N·C → A. 발진 수, cents 디튠, 폭, ADSR | 1~8 스택 초기안. 동일 피치에서 스택 수에 따른 레벨 급증을 제어하고, 모노 합산/스테레오 폭과 beat frequency를 확인. |
| **멀티슬라이스 샘플러** | Chassis coupe | N/T·C → A. 한 파일 여러 영역, 슬라이스 번호, 구간별 역재생·피치·레벨 | v1A 원샷 경로 재사용. 각 스텝에서 번호를 고를 수 있게 하고, 파일 1개를 메모리에 공유한다. 자동 체인·탐색 브라우저는 확장 항목. |
| **Note Repeat** | Bitwig Note Repeats | N → N. 박 분할 또는 ms 간격, 반복 수/게이트, 벨로시티 감쇠, 확률 | 입력 음에서 생성하는 유한 반복, 시드 고정, Stop이나 원본 해제 후 미래 예약 폐기. 스텝 ratchet과 조합될 때 출력이 예상 수치와 일치. Euclidean 모드는 후속. |
| **아르페지에이터·코드 배치** | Bitwig Arpeggiator·Multi-note | N → N. up/down/up-down, 속도·길이, 상대 인터벌 기반 코드 | 입력 음의 수와 정렬 정책을 명시. hold/release와 다음 이벤트의 소유권을 시험한다. 제시한 순서와 실제 출력 note list를 대조한다. |
| **Scale Quantizer** | Chassis gamme의 스케일 역할, Bitwig 음정 도구 | N 또는 음정 C → 같은 타입 출력. 루트, 스케일, nearest/up/down, 바이패스 | 12음 기본. 후보 음정과 동률 규칙을 명시. note-off 유지, 코드의 각 음을 독립 처리. 프로젝트 전역 강제 보정은 기본 비활성. |
| **Sample & Hold / 랜덤** | Chassis atelier/vanne, Bitwig Random | T/C → C. trigger마다 값 보관 또는 시드 난수, 범위·양극 | 입력 연결이면 보관, 입력 없는 난수는 명시 모드. 도중 시크와 재열기에서 같은 시드를 사용한 결과를 시험한다. |
| **Clock Divide/Multiply·Gate Repeat** | Bitwig Grid Clock Divide/Gate Repeat | T/G → T/G. 정수 비율, reset, pulse 폭 | master beat 기준에서 분주·배속과 경계 정렬. 소규모 트리거 변형 모듈로 제공하고 별도 시퀀서 UI는 만들지 않는다. |
| **VCA·매핑 유틸리티** | Chassis vanne/qmap, Bitwig Grid | A/C·C → A/C. level, attenuvert, offset, slew, 하나 이상 파라미터에 매핑 | 단위·양극 여부와 역방향 변조를 명시. rate가 다른 신호는 문서에 정의한 정책을 따른다. 타깃 삭제 후 dangling mapping 처리. |
| **Envelope Follower** | Chassis sillage, Bitwig Audio Sidechain | A → C/G. attack/release·threshold, envelope/gate | 입력의 레벨을 제어값으로 추출. 정해진 테스트 신호로 attack/release와 threshold를 검증하고 사이드체인 덕킹 예제를 제공. |
| **딜레이** | Bitwig Delay+, Chassis ruban의 타이밍/톤 역할 | A·C → A. beat/ms, 피드백, mix, 선택 ping-pong, 반복 필터 | impulse의 반복 위치와 피드백 감쇠가 맞는지 확인. 지연 변경 시 스무딩/페이드 기본. ruban 특유의 BBD 모델은 확장 항목. |
| **드라이브·클리퍼** | Chassis pli, Bitwig distortion 계열 | A·C → A. drive, soft/hard, wet/dry, output gain | 입출력 전달곡선과 레벨 매칭. 극단의 수치에서 NaN/폭음, dry 상태, 바이패스 차이 확인. 오버샘플링 유무와 에일리어싱 명시. |
| **리버브** | Chassis nef의 초기 반사/잔향 분리 | A·C → A. pre-delay, decay, damping, mix | 간단한 스테레오 구조부터. 임펄스 이후 첫 반사, 대역별 감쇠, 유한 tail, 과입력 안정성 대조. nef의 두 엔진을 전량 복제하는 단계는 후속. |
| **센드·리턴** | Chassis envoi, Bitwig mixer | 트랙 A → 공유 스테레오 A → Return. 송출량과 리턴 레벨 | 딜레이/리버브를 여러 트랙이 한 인스턴스로 공유. v1은 기본 post-fader 한 버스. dry, wet, mute/solo와 루프 생성 방지를 테스트. |

## 4. 다음 차례의 레퍼런스 목록

기존과 가까운 동작의 후보를 남긴다. 먼저 v1 모듈을 실제 음악에 써 본 뒤 아래에서 필요한 순서로 확장한다.

| 묶음 | 동작을 참고할 모듈 | 구현 핵심 |
|---|---|---|
| 합성 심화 | Chassis corde, frappe / Bitwig FM-4, Polymer | 시간에 따라 움직이는 웨이브테이블, 물리/모달 퍼커션, 4-오퍼레이터 매트릭스, 필터 토폴로지. 알리아싱과 CPU를 별도 계측. |
| 샘플링 | Chassis coupe, bac / Bitwig Sampler | 한 버퍼 내 다중 헤드 체인·순환, 파형 기반 로컬 탐색·미리 듣기, 키/벨로시티 존. |
| 피치·필터 FX | Chassis biais, crible, essaim, foudre | Hz 단위 주파수 이동, 캐리어/모듈레이터 필터뱅크 보코더, 다중 공진, 공진 루프 내 드라이브. |
| 딜레이·스펙트럼·다이내믹 | Chassis ruban, nef, trame, presse | BBD식 delay time/대역 연동, early/late reverb, STFT 효과, 분할 대역 양방향 다이내믹. tail과 지연 보상·부하를 개별 검증. |
| 모듈레이션·공간 | Chassis quatre/qmod/qmap·tresse / Bitwig modulator | XY/곡선 값 매핑, 다중 동기 변조 출력, 스테레오 공간 위치에 따른 레벨·팬. |
| 시퀀싱 확장 | Chassis grille/volet/xarrange / Bitwig Launcher·Grid | 리듬 맵과 전환, 게이트 곡선, 멀티패턴 런처는 스텝 시퀀서 v1 이후. |

## 5. 모듈 공통 인수

1. UI에서 삽입한 인스턴스의 실제 입력→출력과 단위 시험의 모듈이 동일하다. 합성·이펙트는 PCM 또는 스펙트럼, 노트 FX는 이벤트 목록, 매핑은 파라미터 값과 최종 출력을 확인한다.
2. 샘플레이트 44.1/48kHz, 1~복수 보이스, bypass, Stop, 모듈 제거·Undo, 범위 끝, 파일 재열기. 시간 기반 모듈은 박 길이와 실시간 설정 둘을 시험한다.
3. 모듈 실행에서 실패해도 작품이 열리고 오류와 해당 연결이 보인다. 특정 장치가 죽었을 때 다른 트랙 재생과 기존 프로젝트 편집이 가능한지 검증한다.
4. 하나 이상의 샘플 프로젝트에서 다음 네 조합의 신호나 소리가 바뀌는 핵심 동작을 시험한다. 조합은 **원샷 드럼+FM 베이스**, **폴리 화음+필터/LFO**, **슬라이스+스텝 락**, **FM 퍼커션+딜레이/리버브 센드**다.
5. 가능한 모듈은 기존 Web Audio/DSP 경로를 공유한다. 연산과 복사 비용까지 포함한 프로파일에서 실제 한계가 확인되면 해당 블록만 Rust 후보로 남긴다.

## 읽은 참고 원문

- [Lux Cache Chassis 매뉴얼](https://luxcache.com/chassis/manual) — buses, voices, sampling, sequencing, effects, mixing, utility.
- [Bitwig Note FX](https://www.bitwig.com/userguide/latest/note_fx/) — Stepwise, Arpeggiator, Multi-note, Note Repeats, Note Filter·Length·Transpose.
- [Bitwig The Grid](https://www.bitwig.com/the-grid/) · [Grid 모듈 참조](https://www.bitwig.com/userguide/bws44-504/grid_modules/).
- [Bitwig Synth](https://www.bitwig.com/userguide/latest/synth/) · [Modulators](https://www.bitwig.com/userguide/latest/modulator/) · [Delay](https://www.bitwig.com/userguide/bws44-504/delay/).
