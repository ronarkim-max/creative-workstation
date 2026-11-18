# Cardinal을 개조해 우리 시퀀서·랙 엔진으로 — 1단계 조사·설계·실측 (CARDINAL-01, 2026-11-18)

상태: **1단계(되는지 확인)만 끝남.** 제품 화면·기존 시퀀서·기존 랙은 그대로다. 새 엔진 길은 검증될 때까지 나란히 둔다.
앱 라이선스 변경(LICENSE·THIRD_PARTY_NOTICES·대응 소스 안내)은 **main 병합 전 사용자·변호사 최종 확인** 게이트다. 지금은 바꾸지 않았다.

## 0. 사용자 원문 (결정 순서대로)

- 23:10 "VCV보다는 카디널을 쓰는 게 나은가? 만약에 카디널을 쓴다고 일단 가정을 하고, 카디널도 블렌더처럼 그 백그라운드에서 따로 돌리는 걸로 하자. 그리고 우리가 만들어 놓은 시퀀서 있잖아. 시퀀서랑 렉 기능. 이거를 다 카디널로 다시 만들자. 그러면은 또 카디널이 있는 거를 우리가 가져올 수도 있고, 우리가 개발할 수도 있고 그런 거잖아. 더 좋을 것 같아."
- 23:11 "아니야. 생각해보니까 카디날을 뒤에서 따로 돌릴 필요가 없고, 카디날 소스가 오픈 소스니까 그걸 개조해가지고 우리만의 시퀀서 렉으로 만들자. 그냥 뒤에서 백그라운드에서 돌릴 필요 없어. 그냥 새로 만들면 돼. 개편시키면 돼. 우리 방식대로."
- 23:12 (질문: Cardinal 코드를 개조해 우리 앱 안에 넣으면 앱 전체가 GPL 조건을 따라야 할 가능성이 큼 — 변호사 확인 필요) 답: **"GPL 괜찮음 — 개조해서 합치기"**

→ 결론: 별도 프로세스(사이드카)는 하지 않는다. **Cardinal/Rack 엔진과 모듈 DSP를 우리 앱 안(AudioWorklet)으로 가져와 우리 방식으로 개조**한다. Cardinal의 NanoVG 화면은 쓰지 않고, 화면은 우리 React 랙 화면이 맡는다.

## 1. VCV Rack vs Cardinal

| 항목 | VCV Rack Free | Cardinal | 근거 |
|---|---|---|---|
| 코드 라이선스 | GPL-3.0-or-later + "VCV Rack Non-Commercial Plugin License Exception" + 상업 라이선스 선택 | GPL-3.0-or-later. 들어 있는 모듈은 GPLv3+와 맞는 것만(GPLv3-only 불가) | `src/Rack/LICENSE.md`, Cardinal `README.md`·`docs/LICENSES.md` |
| 그래픽 | Component Library 그래픽 CC BY-NC 4.0, Core 모듈 디자인 CC BY-NC-ND 4.0, "VCV" 이름은 상표 | 모듈마다 다름(GPL·CC-BY-SA·CC-BY-NC-ND·개별 허락) — 표 `docs/LICENSES.md` ARTWORK 절 | 같은 곳 |
| 한 덩어리로 묶기 | 플러그인을 따로 받아 붙이는 구조(온라인 라이브러리) | Rack + 모듈 90여 묶음 + 도구를 **한 바이너리**로 정적 빌드 | Cardinal `README.md` |
| 창 없는 빌드 | 없음(앱) | `make HEADLESS=true` | `docs/BUILDING.md` |
| 원격 조작 | 없음 | OSC(기본 UDP 2228): `/hello`·`/host-param`·`/param h:moduleId i:paramId f:value`·`/load b:압축 패치`·`/screenshot` — 모듈 더하기·케이블 명령은 없음(패치 통째 보내기) · 헤드리스는 켜짐이 기본 · **모든 주소에서 받음, 인증 없음** | `docs/OSC-REMOTE-CONTROL.md`, `src/CardinalCommon.cpp` |
| 웹(wasm) | 없음 | emscripten으로 CardinalNative 웹판 | `docs/BUILDING.md` Web assembly 절 |
| 온라인 접속 | 로그인·라이브러리 동기화 | 빼 놓음("no phone-home") | Cardinal `README.md` |
| 판 | — | 26.02(태그 8aa0fc7, 소스 HEAD 0a530b7을 읽음) | git |

우리 목적(엔진과 모듈 코드를 가져와 개조)에는 **Cardinal이 낫다.** 이미 Rack을 "정해진 판의 정적 라이브러리"로 쓰는 법이 정리돼 있고, 모듈 라이선스가 GPLv3+와 맞는 것만 들어 있으며, 온라인 기능이 빠져 있다.

## 2. 1단계 실측 — 무엇이 실제로 됐나

근거: `docs/working/evidence/CARDINAL-20261118/` (README·`measurements.json`·`patch-bass.txt`) · 코드 `engine/cardinal-lite/`.

- **Cardinal 소스**: `GIT_LFS_SKIP_SMUDGE=1 git clone --depth 1`로 받고, 서브모듈은 필요한 것만 받았다(`src/Rack` 8c6f41b, `plugins/Fundamental` 5931591, Rack의 `dep/simde` dd0b662). Rack의 `dep/pffft`는 bitbucket이라 이 환경에서 못 받았다.
- **릴리스 바이너리**: 26.02 `Cardinal-linux-x86_64-26.02.tar.gz`(1,113,893,699바이트, sha256 657df0be…ec25)와 `Cardinal-win64-26.02.zip`(1,146,920,345바이트, sha256 03407f81…cb26)를 받았다. 하지만 바뀐 방향(앱 안으로 개조)에서는 쓰지 않는다. 배포에 묶지 않았고 저장소에도 넣지 않았다.
- **엔진 개조 최소판(cardinal-lite, 네이티브 g++)**:
  - Rack의 진짜 엔진 머리(`engine/Module.hpp`·`dsp/*`·`simd/*`, simde 위)에 Fundamental의 **VCO·VCF·VCA·ADSR·LFO·Mixer 모듈 코드를 손대지 않고** 그대로 컴파일했다. 각 파일에서 `…Widget` 위까지의 DSP 구조체만 잘라 넣는다.
  - 화면(위젯·NanoVG)·Engine 스레드·json은 빼고, 그 자리를 작은 구현(`rack_lite.cpp`)으로 채웠다. Module::config·processBypass는 Rack과 같은 뜻이고, 케이블 한 걸음(`Cable_step`)·연결 표시(`Port_setConnected`)·프레임 차례(케이블 → 모듈)는 Rack `src/engine/Engine.cpp`을 그대로 따랐다.
  - **우리 시퀀서 자리**: 0번 모듈 `SeqModule`이 게이트(V)·V/oct를 프레임 단위 사건으로 낸다(Cardinal Host CV/MIDI 자리).
- **결과**(패치 VCO 톱니 → VCF(LFO가 차단 주파수를 흔듦) → VCA ← ADSR, 시퀀서 8분음표 16개, 48 kHz 4초):
  - 블록 1·128·4096으로 그린 WAV가 **바이트까지 같다**(fnv1a cb38a4765277f57c). 같은 패치를 두 번 그려도 같다(난수 고정 씨앗).
  - 음높이는 V/oct대로다. 네 음 65.4/98.0/130.8/77.8 Hz 기대에 측정 66.9/99.4/132.2/78.0 Hz — 자기상관 정수 지연 해상도 안, ±3% 기준 통과.
  - 게이트가 끝나면 릴리스 뒤 조용하다(RMS 0.0000). 전체 RMS 0.0761, 피크 0.368.
  - 속도: 60초 소리를 8.33초에 그렸다(약 7.2배 실시간). 2코어에 부하 12인 상태에서 모듈 5개짜리 패치다.
- **minBlep**: Rack `minBlepImpulse`는 pffft FFT를 쓴다. pffft를 못 받아 같은 알고리즘을 배정밀도 직접 DFT로 구현했다. 수치는 float 반올림 차이만 있을 것으로 추정하며, pffft판과 비교는 안 했다.
- **WebAssembly**:
  - 클라우드에 `clang 18`·`wasm-ld`는 있다. 하지만 wasm용 C/C++ 표준 라이브러리(sysroot: emscripten 또는 wasi-sdk)가 없어서, 모듈 하나(VCA) 컴파일에서 `features.h`를 못 찾고 멈췄다.
  - **새 설치는 하지 않았다.** 설치 승인 요청을 요청표에 넣었다.
  - Rack은 simde로 SIMD를 감싸고, Cardinal도 웹판에서 `-msimd128`을 쓴다(`Makefile.base.mk`). 그래서 wasm SIMD로 옮기는 길은 이미 있다.

## 3. 권장 설계 — 앱 안 Rack 엔진(wasm) + 우리 화면

```
우리 시퀀서(트랙·스텝·락·확률)  ──사건(프레임, 게이트·V/oct·CV)──▶  AudioWorklet 안 Rack-lite wasm
                                                                   (Rack 엔진 차례 그대로 · Cardinal 모듈 DSP)
우리 React 랙 화면  ──패치 편집(모듈·케이블·값, 실행 취소)──▶  같은 패치 자료(Rack patch.json과 같은 칸)
WAV 내보내기 / 3D·그림 잇기  ◀──  같은 wasm을 오프라인으로(블록만 다름)
```

1. **엔진**: `engine/cardinal-lite`를 wasm으로 빌드해 지금 음악 AudioWorklet 안에서 돈다.
   - 모듈 DSP는 Cardinal 원본을 그대로 쓰고, 고치는 것은 우리 패치로 남긴다(개조 기록).
   - 오프라인 WAV는 **같은 wasm 같은 차례**로 돌린다. 지금의 "실시간 = WAV 같은 코드" 약속은 이렇게 지킨다. 블록 크기와 무관하게 같은 결과가 나오는 것은 1단계에서 네이티브로 확인했다. wasm에서 같은 확인을 다시 해야 한다.
2. **시퀀서 → 엔진**: MIDI가 아니라 **프레임 정확한 사건**(게이트·V/oct·CV·클록)을 0번 시퀀서 모듈로 넣는다. 지금 음악 엔진의 샘플 정확 예약(1,902음 목표·실제 프레임 일치)과 같은 정밀도를 유지하기 위해서다. Cardinal Host MIDI 모듈 길은 바깥 MIDI 장치용으로 둔다.
3. **패치 자료**: 우리 작품 안 랙 자료를 Rack `patch.json`과 같은 칸으로 둔다(`modules[{id, plugin, model, params[{id,value}]}]`, `cables[{outputModuleId, outputId, inputModuleId, inputId}]`).
   - 화면 편집은 지금처럼 명령·실행 취소 한 칸으로 한다.
   - Rack `.vcv`와 서로 옮길 수 있게 한다. Cardinal에서 만든 패치를 가져오고 우리 패치를 Cardinal에서 열 수 있다.
4. **화면**: Cardinal 패널 그림은 **쓰지 않는다.**
   - 우리 React 랙 화면이 모듈 정보(파라미터 이름·범위·단자 이름 — `configParam`/`configInput`에서 나옴)를 읽어 그린다.
   - 모듈마다 다른 그래픽 라이선스(CC BY-NC-ND 등, Cardinal에만 준 허락)를 피하는 길이기도 하다.
5. **우리 34개 모듈**: 지금 TS DSP는 지우지 않는다. 같은 일을 하는 Cardinal 모듈이 검증되면 사용자 확인 뒤 하나씩 은퇴시킨다. 대응 후보(기능 기준, 소리 비교 전이라 모두 추정):

| 우리 모듈 | 하는 일 | Cardinal 후보(묶음 · 코드 라이선스) |
|---|---|---|
| ton 네 파형 · scie 톱니 떼 | 발진기 | Fundamental VCO/WTVCO (GPL-3.0+) · Befaco · Bogaudio |
| foudre 두 겹 필터 · biais 주파수 밀기 | 필터·주파수 이동 | Fundamental VCF · surgext 필터·효과 · Bogaudio |
| sortie·brin·tresse·envoi 출력·믹서·센드 | 믹싱 | Fundamental Mixer/VCMixer · MindMeld (GPL-3.0+) · Bogaudio |
| ruban 버킷 메아리 | BBD 지연 | ChowDSP (GPL-3.0+) |
| nef 배 안 잔향 | 잔향 | Valley Plateau (GPL-3.0+) |
| presse 세 띠 압축 | 압축 | Bogaudio · surgext |
| crible 체 보코더 | 보코더 | surgext 보코더 |
| grille XY 드럼 지도 | 드럼 패턴 | Valley Topograph (GPL-3.0+) |
| frappe 두드림 공명 · fracas 네 FM 북 | 타악 합성 | AudibleInstruments(별도 허락 — 아래 4절) · WSTD-Drums · Befaco |
| gamme 여덟 양자화 | 양자화 | Fundamental Quantizer |
| qmod·qmodp·quatre·liasse·qmap | 조절기·매핑 | Fundamental LFO/ADSR/Random · stoermelder · Bogaudio |
| sillage 두 엔벨로프 팔로워 | 팔로워 | Bogaudio · Befaco |
| volet·xtrack·xarrange·clavier·keys | 시퀀싱·건반 | 우리 시퀀서가 맡음(Cardinal SEQ3·ImpromptuModular는 참고) |
| corde·coupe·bac·essaim·pli·trame·atelier·vanne | 그 밖 | 후보를 소리 비교로 찾음(Sapphire·Venom·Bidoo 등) |

6. **우리 모듈 개발**: Rack `Module`(process·configParam…) 규칙으로 C++ 모듈을 쓰면 같은 wasm에 들어간다. 화면은 모듈 정보로 자동으로 그린다. 지금 TS 모듈도 같은 규칙으로 옮길 수 있다.

## 4. 라이선스 정리 (법률 판단 아님 — 변호사 확인 필요)

- **엔진·모듈 코드**: Rack·Cardinal·Fundamental 등은 GPL-3.0-or-later다. Cardinal 스스로 "정적 라이브러리로 묶으므로 가장 엄한 코드 라이선스가 최종 바이너리에 적용된다"고 적는다(`docs/LICENSES.md`). 우리 앱 안(같은 wasm·같은 배포본)에 넣으면 **앱(적어도 그와 결합된 저작물)이 GPLv3 조건을 따라야 할 가능성이 크다.** 조건은 배포할 때 대응 소스 제공·같은 라이선스·저작권 표시 등이다.
  - 사용자는 23:12에 이를 받아들였다("GPL 괜찮음 — 개조해서 합치기").
  - 실제 LICENSE 변경·고지는 main 병합 전 사용자·변호사 확인 게이트로 둔다.
- **Rack의 예외 조항**: "Non-Commercial Plugin License Exception"은 Rack에 *링크되는 무료 플러그인*을 위한 것이다. 우리처럼 엔진 자체를 개조해 넣는 경우를 덮지 않는 것으로 읽힌다(판단 아님).
- **모듈마다 다른 것**: Cardinal 목록에는 GPLv3+와 맞는 코드만 있다. 다만 **AudibleInstruments(Mutable Instruments)는 "Custom — 허락받아 사용·배포"**(`docs/LICENSE-PERMISSIONS.md`)라서, 그 허락이 Cardinal에 준 것인지 우리에게도 미치는지 확인이 필요하다. 쓰기 전 따로 묻는다.
- **그래픽**: Rack Component Library는 CC BY-NC 4.0, Core 모듈 디자인은 CC BY-NC-ND 4.0, VCV 로고·이름은 상표다. 모듈 패널은 CC-BY-NC-ND 등 섞여 있고 일부는 Cardinal에만 준 허락이다. → **우리 화면은 이 그림을 쓰지 않는다.** 모듈 이름에 "VCV"를 쓰지 않는다.
- **대응 소스 안내**: Blender와 같은 방식으로 한다(`BLENDER_EMBED_LICENSE_20261117.md`). 배포본에 쓴 Cardinal 판·우리 개조 패치·빌드 방법을 둔다. 이번 1단계는 배포본에 아무것도 묶지 않았다.

## 5. 남은 위험

- **wasm 빌드 도구**: 설치 승인이 필요하다(요청표). 승인 전에는 네이티브 기준 수치까지만 낼 수 있다.
- **실시간 성능**: 네이티브 약 7배 실시간(모듈 5개)이다. wasm SIMD는 보통 네이티브보다 느리다. 16트랙·64보이스 목표(요청표 35)는 wasm에서 따로 재야 한다.
- **판 고정**: Cardinal 26.02·Rack 8c6f41b 고정이다. 바꿀 때는 같은 시험을 다시 돌린다.
- **AudibleInstruments 허락 범위**: 위 4절.
- **기존 엔진과 두 길이 함께 있는 기간의 복잡도**: 은퇴는 사용자 확인 뒤에 한다.
- **minBlep**: pffft와 직접 DFT의 수치 차이를 아직 안 쟀다.

## 6. 단계

1. **(이번, 끝)** 엔진·모듈 개조 최소판 — 블록 크기와 무관하게 같고, 반복해도 같고, 음높이가 맞는 기준 수치.
2. **wasm** (설치 승인 뒤): 같은 코드를 AudioWorklet에 넣는다. 우리 시퀀서 트랙 하나 → Rack 패치 → 실시간 소리와 같은 wasm 오프라인 WAV가 같은지(바이트) 확인한다. 네이티브 기준과 차이도 잰다.
3. **랙 화면**: 우리 React 랙 화면이 Rack 패치를 보이고 고친다(모듈 정보로 자동 패널, 케이블, 실행 취소). `.vcv` 가져오기·내보내기를 붙인다.
4. **모듈 넓히기**: 위 대응표대로 소리를 비교하며 늘린다.
5. **기존 TS 엔진 은퇴**: 사용자 확인 뒤에 한다.

## 2단계 결과 — CARDINAL-WASM-01 (11-18 밤, 포크 Q)
사용자 승인 원문(11-18 23:15 AskUserQuestion): wasi-sdk 사용 "승인 (권장)" — 클라우드 작업 폴더에만.
- **엔진 한 벌**: `engine/cardinal-lite/lite_engine.hpp`(패치 읽기·0번 시퀀서·프레임 차례·그리기). 네이티브 `host.cpp`와 wasm `wasm_api.cpp`가 같이 씀. 바꾼 뒤 네이티브 결과 지문 그대로(cb38a4765277f57c).
- **wasm**: `build-wasm.sh`(wasi-sdk 34, `-O2 -ffp-contract=off -fno-exceptions`, simde 스칼라 — simd128은 다음). 반응기(main 없음) · `cl_*` 내보냄 · WASI 가져오기는 JS가 빈 것으로 채움(환경 없음·시계 0·파일 없음 → 결정적).
- **앱 연결**: 트랙에 `cardinal: { patch }`(새 칸 — `model/music-cardinal.ts`가 검사). 그래프에서 그 트랙 rack = `{ engine: 'cardinal', patch }` → `worklets/cardinal-kernel.ts`의 `withCardinal`이 트랙마다 원래 랙 커널과 카디널 커널을 고름(music-dsp는 안 건드림). 실시간 처리기(cw-music)와 WAV(music-render) 둘 다 같은 조립.
- **wasm 싣기**: 배포본 CSP는 `connect-src 'none'`이라 fetch 못 함 → vite 플러그인 `cwWasmB64`가 wasm 바이트를 앱 JS 안 base64 글로(`'wasm-unsafe-eval'`은 이미 있음). 메인 스레드가 컴파일(WAV용), 처리기에는 **바이트**를 보내 처리기에서 컴파일(모듈을 보내면 처리기에서 풀리지 않아 messageerror — 실측).
- **빌드 결과를 저장소에 둠**: `app/src/worklets/cardinal/cardinal-lite.wasm`(GPL-3.0-or-later 소스에서 빌드한 바이너리). 앱이 돌려면 필요해서 넣었고, 대응 소스는 저장소 밖(Cardinal 26.02 0a530b7 · Rack 8c6f41b · Fundamental 5931591 + 이 폴더 스크립트). **main 병합 전 요청표 65(앱 라이선스·대응 소스 안내) 게이트**.
- **화면**: 트랙 머리에 "카디널" 단추(켜고 끔, 실행 취소 한 칸) — ASSUMPTION CARDINAL-TRACK(새 종류 하나, 낱말·자리 임시). 패치 편집 화면은 다음(3단계, 우리 랙 화면).
- **수치**: `evidence/CARDINAL-WASM-20261118/` — 네이티브↔wasm 최대 차 0.000131(SNR 83dB, libm 차이) · wasm 블록 1·128·4096 바이트 같음 · 앱 WAV 블록 64~512 바이트 같음 · 60초 3.44초(17.4배).
- **ASSUMPTION**: 모노 마지막 음 우선 · 세기(velocity) 안 씀(CARDINAL-VEL) · 놓을 때 V/oct 유지 · 패치는 글(module/param/cable/out/seed)만.
- **다음 단계**: ① 3단계 랙 화면(우리 React 랙이 카디널 패치를 보이고 고침) ② 모듈 더 넣기(라이선스 확인된 것) ③ 폴리·세기·MIDI 2.0 ④ simd128 ⑤ 배포본 대응 소스 안내(요청표 65) ⑥ 기존 34개 모듈 은퇴는 사용자 확인.
