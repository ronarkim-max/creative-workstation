# cyclone·ELSE를 앱 안 Pd에 함께 짓기 (PD-LIBS-01)

사용자 결정 11-25 14:55: "Cyclone·ELSE를 앱 안 Pd에 함께 빌드". 앱 안 Pd(`app/src/worklets/pd/pd-lite.wasm`, AudioWorklet)는 동적 로딩이 없어서
외부 물체를 쓰려면 같은 C로 함께 지어야 한다. 같은 C가 네이티브 `pd-host`·`pd-serve`(MCP·dsptest 계측 주인)에도 들어간다 — 두 길의 물체 집합은 같다.

## 1. 무엇을 넣었나

| 라이브러리 | 고정 커밋(받는 곳: `engine/puredata-lite/sources.sh`) | 넣은 클래스 | 뺀 것 |
|---|---|---|---|
| cyclone (porres/pd-cyclone) | `397dc797c4a9977d5badddae9bdbf22be5e700cf` | **219** (Makefile `*.class.sources` 전부에서 아래를 뺀 것 — `zl.*` 31개 갈래 포함) | 4 |
| ELSE (porres/pd-else) | `d55f1ae5c6e286634ef3f60dc3c4fe39af938583` | **350** (CMake와 같은 `Source/Control`·`Audio`·`Extra/Aliases`의 *.c에서 아래를 뺀 것) | 30 |

- 정확한 목록: `engine/puredata-lite/libs/libs-objects.json`(빌드가 만듦 — 클래스·뺀 것과 이유). 짓기 기록(파일·setup 함수·이름 바꾼 기호·크기): 빌드 폴더 `libs-manifest.json`.
- 요청의 우선 집합은 모두 들어감: `cyclone/cycle~`·`cyclone/line~`·`gate`·`switch`·`gate~`·`selector~`·`play~`·`record~`·`peek~`·`poke~`·`index~`·`wave~`·`scale`·`zl`(+`zl.len` 등)·`coll`(파일 없이)·`counter`·`phasewrap~`·`train~`·`triangle~`·`rampsmooth~`·`slide~`·`sah~` …,
  ELSE 발진기(`saw~`·`square~`·`tri~`·`sine~`·`bl.saw~`·`bl.square~`·`bl.tri~`·`pulse~`·`imp~`·`wavetable~`·`fm~`·`pm~`…)·필터(`lowpass~`·`highpass~`·`bandpass~`·`resonant~`·`svfilter~`·`moog~`·`lop2~`·`biquads~`·`eq~`·`comb.filt~`·`allpass.filt~`…)·엔벨로프(`adsr~`·`asr~`·`envgen~`·`decay~`·`glide~`·`slew~`·`lag~`…).
- **Max에 있고 cyclone에도 없는 것**: `buffer~`·`groove~`(cyclone은 Pd 배열 `[array define]`·`[table]`을 씀 — `play~`·`record~`·`peek~`·`poke~`가 배열 이름을 받음). objects.json `alternative`에 적힌 대로.

## 2. 이름 규칙 (`engine/puredata-lite/libs/pd_libs.c`)

- 모든 물체는 `<lib>/<이름>`으로 만든다(`cyclone/cycle~`·`else/adsr~`) — 바깥 Pd에서 폴더 경로로 쓰는 이름과 같다(정적 링크에는 Pd의 파일 경로 이름 붙이기(m_class.c `class_loadsym`)가 없어 여기서 더함).
- 앞 이름 없는 `cycle~`·`adsr~`도 된다. **단 vanilla(또는 앞 라이브러리)에 이미 있는 이름은 덮지 않는다**: Pd `class_new`는 같은 이름이 오면 옛 것을 `<이름>_aliased`로 바꾸는데,
  그 자리를 되돌리고 새 것은 `<lib>/<이름>`으로만 둔다 → `[line~]`·`[clip~]`·`[snapshot~]`·`[pow~]`는 늘 vanilla, cyclone 판은 `cyclone/line~`처럼. 순서 vanilla → cyclone → ELSE.
  objects.json은 늘 접두를 쓴다(그대로).
- 대문자 옛 Max 이름(`Line~`·`Append`·`Uzi` …)은 cyclone setup이 스스로 만든다(쓰면 cyclone이 "please use [cyclone/…]" 안내를 찍음).
- `cls`(구조 JSON의 클래스 이름): 대부분 접두 없는 이름(`cycle~`). `zl.*`는 같은 정적 변수를 나눠 써 마지막 갈래 이름이 보일 수 있다(동작은 같음 — 방법표가 같다).

## 3. 라이선스 (법률 자문 아님 — 배포 전 사람 확인)

판정은 `engine/puredata-lite/libs/build_libs.py`가 **파일마다**(그 파일 + 끌어오는 라이브러리 안 머리 파일) 읽어 한다:
- `GNU General Public`·`GNU Lesser`·`LGPL`·`GPL`·"GNU license" 표시가 있으면 뺀다. ELSE `LICENSE/About the Licenses.txt`가 GPL이라 적은 물체(`beat~`·`sfont~`·`giga.rev~`·`conv~`·`lua`·`circuit~`)도 뺀다.
  같이 묶는 공유 파일(cyclone `shared/`, ELSE `Source/Shared/*.c`·`libsamplerate`·`fftease`)에 GPL 표시가 있으면 짓기를 멈춘다.
- 결과: GPL로 뺀 것 — cyclone `listfunnel`(파일 머리 GPL-2.0+) · ELSE `osc.route`("GNU license") · `fdn.rev~`(GPL-2.0+, Tom Schouten) · `beat~`·`conv~`·`giga.rev~`(About 목록). C++ 큰 묶음(`sfz~` BSD-2·`plaits~` MIT·`sfont~` GPL·`circuit~` GPL)은 C 목록 밖이라 처음부터 없음.
- 넣은 것의 라이선스: Pure Data·libpd BSD-3 · cyclone BSD-3(`LICENSE.txt`) · ELSE 대부분 WTFPL v2(`License.txt`), 대역 제한 발진기 `bl.*` BSD-2(About), libsamplerate BSD-2(Erik de Castro Lopo), FFTease MIT 꼴(`pvretune~`).
  모두 앱과 함께 바이너리로 배포 가능한 허용 라이선스 — 조건은 **저작권 고지와 라이선스 글을 함께 넣는 것**.
- 고지: `engine/puredata-lite/libs/THIRD_PARTY_NOTICES.txt`(`libs/notices.py`가 고정 커밋 소스의 라이선스 파일 원문 + 물체 파일 머리의 저작권 줄 + 뺀 목록으로 만듦, wasm 빌드 때 갱신).
  앱 배포본 고지(`app/tools/notices.ts` → `tools/package-windows.sh`가 `THIRD_PARTY_NOTICES.txt`로 넣음)에 붙는다 — 시험 `app/tools/notices.test.ts`가 Pd·libpd·cyclone·ELSE 글이 있는지 본다.
- **사람 확인 남음**: ① 물체 파일 머리에 다른 저작자가 적힌 곳(고지 파일 "물체 파일 머리" 절 — 기계로 모은 줄)이 모두 같은 허용 라이선스인지 ② ELSE `LICENSE BSD` 글의 저작자 줄이 "sfizz contributors"라 bl.*에 맞는 저작자 줄은 파일 머리를 따름.

## 4. 소스를 고친 곳 / 뺀 다른 이유

원본 받은 폴더는 고치지 않는다. 짓기 때만(빌드 폴더 `patched/`에 사본):
- cyclone `coll.c`: 만들 때 파일 읽기 스레드를 기본으로 켜고(`COLLTHREAD 1`) 스레드가 뜰 때까지 `sched_yield`로 기다린다. 앱 안 Pd는 상자를 오디오 처리기 안에서 만들고 스레드가 없어
  그대로면 멈춘다 → 기본 0(Max `[coll]`처럼 바로 읽기, 두 판 모두), wasm은 `@threaded 1`도 끔. 그 밖의 동작 그대로.
- `-D`만(소스 그대로): wasm에서 cyclone `shared.h`가 모르는 대상의 바이트 순서(`SHARED_HIOFFSET=1 LOWOFFSET=0`, wasm32는 little-endian), coll 스레드 함수의 `pthread_exit`.
- 두 라이브러리가 같은 이름의 전역 기호를 가진 곳(ELSE 46개: `cartopol_setup`·`tanh_new` 등)은 nm으로 찾아 ELSE 쪽을 `-Dx=cwelse_x`로 이름만 바꿔 짓는다(자동).
- `pd_libs.c`: ELSE `[note.out]` 등이 부르는 `sys_putmidibyte`(libpd에 없음)를 vanilla `[midiout]`과 같은 `outmidi_byte` 길로 · wasm에서 `sched_yield` 정의(새 WASI 가져오기를 만들지 않음 — 가져오기 목록은 전과 같음).
- `pd_engine.c`: cyclone setup이 시작 때 찍는 안내 30여 줄("[cyclone/clip~] is deprecated …")을 콘솔에서 버림 — 바깥 Pd는 그 물체를 처음 쓸 때 한 번 보이는데 정적 링크는 시작 때 다 나와 오류 검사(dsptest lint)를 덮음. 안내 내용은 objects.json semantic_diff 몫.
- `exclude.txt`(이유 적힘): 화면 위젯(GUI) 물체 — `knob`·`button`·`keyboard`·`pad`·`pic`·`note`·`messbox`·`popmenu`·`function`·`bicoeff`·`numbox~`·`scope~`(두 라이브러리)·cyclone `comment`·ELSE `mouse`(앱 안 Pd에는 Tk 캔버스가 없음, 앱 UI가 그 몫) ·
  따로 받아야 하는 라이브러리 — ffmpeg(`sfload`·`sfinfo`·`play.file~`·`streamin~`), opus·vorbis·Ableton Link(`pdlink`·`pdlink~`·`streamout~`) · 스레드 `messcoll` · 라이브러리 이름표 물체(`cyclone`·`else` — 정적 링크에 없는 설치 폴더를 읽음) ·
  **원본 결함 2개**(wasm에서 만들 때 함수 꼴 불일치로 멈춤을 11-25 확인): ELSE `slew2~`(class_new는 float 2개인데 함수는 symbol+float 2개)·`osc.format`(float 하나인데 함수는 인자 없음).
- `sys_vgui`로 편집 창을 여는 물체(`coll`·`table`·`seq`·`funbuff`·`prob`·`mtr`·`capture`·ELSE `fonts`·`keycode` …)는 넣었다: libpd에는 Tk가 없어 그 글은 stderr로 버려지고 나머지 동작은 그대로.

## 5. 크기

| 무엇 | 전 | 후 | 늘어남 |
|---|---|---|---|
| `app/src/worklets/pd/pd-lite.wasm` | 1,056,335 B | 2,426,005 B | +1.37 MB(앱 JS에는 base64로 실려 약 +1.83 MB) |
| 네이티브 `pd-serve` | 1,295,440 B | 4,691,944 B | +3.4 MB(-O2, strip 안 함) |
| 라이브러리 오브젝트(wasm) | — | cyclone 0.94 MB · ELSE 3.28 MB(링크 전, 링크 때 안 쓰는 함수는 빠짐) | |

- 앱 묶음 상한: 저장소에 바이트 상한 시험은 없다(`tools/arch-budget.json`은 소스 파일 크기만, wasm 제외). 확인한 것: 엔진 새 인스턴스(`pdEngine` = wasm 인스턴스 + `pde_init`, 569 setup 포함) 5회 — 전 0.9~12.8 ms, 후 5.0~26.3 ms(이 VM, 잡음 큼).
  앱은 Pd 트랙을 새로 지을 때 처리기 안에서 이것을 한 번 한다(`pd-kernel.ts`) — 블록 1.33 ms보다 긴 것은 전에도 같았고(수 ms) 몇 ms 더 늘었다. **위험으로 기록**: 트랙을 지을 때 한 번 놓침이 더 잦을 수 있음(실기 미확인). 줄이는 길: 모듈 인스턴스를 미리 데워 두기·setup을 필요한 라이브러리만(다음 계획 7).
- 같은 C: 시험 13개의 측정값이 wasm과 네이티브에서 **같은 수**(`app/tools/pd-libs.test.ts`, `PD_LIBS_SERVE`로 네이티브도).

## 6. 확인(진짜 엔진)

- 상자 만들기: 넣은 569 클래스 전부 `<lib>/<이름>`으로 wasm(앱 파일)·네이티브 pd-serve에서 ok 1 (`pd-libs.test.ts` (a)).
- 이름 규칙: `[line~]`은 vanilla(출구 1), `[cyclone/line~]`은 cyclone(출구 2) (b).
- 측정(dsptest `analysis.ts`, 48 kHz·블록 64, wasm = 네이티브 같은 값):

| 물체 | 측정 |
|---|---|
| `cyclone/cycle~ 440` | 주 성분 440.04 Hz(16384점 FFT 칸 2.93 Hz 안) · 봉우리 1.0 |
| `cycle~ 220`(접두 없이 = cyclone) | 220.02 Hz |
| `cyclone/line~` "0" → "1 100" | 50 ms 0.5000 · 150 ms 1 |
| `cyclone/scale 0 127 0 1` | 63.5 → 0.5 |
| `cyclone/zl len` · `cyclone/zl.rev` | 1 2 3 4 → 4 · 1 2 3 → 첫 값 3 |
| `cyclone/coll`(파일 없이) | store 7 0.25 → 7 → 0.25 |
| `cyclone/counter 0 10` | bang 3번 → 2 |
| `cyclone/selector~ 2 2` | 둘째 입력 700 Hz 통과 |
| `else/saw~ 220` | 220.02 Hz · 2배음/기본 0.49(톱니 1/2) |
| `else/lowpass~ 1000`(잡음) | −3 dB 996 Hz |

- objects.json: cyclone·ELSE 칸마다 `pd.lib_engine`(엔진 PROBE — 만들어짐·입출구·신호 여부·verified_by) — `integrations/pd-port/lib_engine_check.py --serve <libs pd-serve> --write`.
  137칸 중 만들어지지 않는 18칸: ELSE **abstraction**(.pd 패치라 C가 아님: `lop.bw~`·`meter~`·`out~`·`count`·`drunkard`·`list.seq`·`makenote2`·`iterate`·`presets`·`trig2bang~`·`spectrograph~`), 뺀 GUI·ffmpeg(`knob`·`numbox~`·`scope~`·`play.file~`), 없는 이름(`cyclone/buffer~`).
  examples[].verified는 건드리지 않았다(다른 갈래가 채우는 중).
- 기존 시험 유지: `pd-engine`·`pd-latency`·`pd-dsptest`·`pd-dsptest-engine`·`pd-bridge`·`pd-select`·`ai-xbuild-pd`·`music-worklet`·`artwork-tidewell(-project)`·`arch`·`pd02~pd10` 19파일 131개 통과, node `patch-control`·`pd-app-tx`·`pd-bridge` 21개(libs pd-serve로) 통과.
  바꾼 시험 하나: dsptest "못 만든 상자" 예제가 Max 이름 `cycle~`를 썼는데 이제 만들어지므로 `groove~`(cyclone에도 없음)로.

## 7. 실시간 안전

- 라이브러리 setup은 `pde_init`에서 한 번(오디오 블록 밖). `pde_render`·블록 길에 할당·블로킹을 더하지 않았다.
- 물체 자신의 처리 함수는 그 라이브러리 C 그대로(vanilla 물체와 같은 처지). 상자를 만들 때(오디오 처리기 안 `pde_fudi`) 메모리를 잡는 것은 vanilla 상자와 같다.
- 위험(남음): 함수 꼴이 맞지 않는 **메서드**가 있으면 wasm은 그 메시지를 받을 때 멈춘다(trap) — 만들기는 569개 전부 확인했지만 메시지마다는 대표만. 원본 결함 2개(위)가 그런 예.

## 8. 빠진 것 · 다음 계획

1. ELSE abstraction 342개(.pd): 앱 처리기에는 파일이 없다 → 읽기 전용 메모리 파일(WASI `path_open` 대역에 abstraction 글을 실음) 또는 Pd 로더 갈고리로 넣기. 라이선스는 ELSE와 같음(WTFPL). 네이티브 pd-serve는 경로만 더하면 됨.
2. 대문자 옛 이름·`cyclone` 이름표 안 연산자(`!-`·`!/`·`==~`·`%~`·`+=~` 등 — `cyclone_lib.c`)를 setup 없이 생성자만 따로.
3. 메서드 꼴 불일치 기계 검사(class_addmethod 인자 꼴 ↔ 함수 원형을 소스로 대조) — wasm 멈춤 예방.
4. GUI 물체를 앱 UI와 잇기(knob·keyboard 값 ↔ 앱 조작) — 새 기능이라 FIX-OR-FEATURE로 사용자에게 먼저 묻기.
5. ffmpeg·opus·Link 물체 — 라이선스(ffmpeg LGPL/GPL)와 크기 때문에 지금은 뺌. 넣으려면 사용자 결정.
7. 시작 비용 줄이기: 처리기 밖에서 인스턴스를 미리 만들어 넘기기, 또는 패치에 쓰인 라이브러리만 setup(지금은 둘 다 늘 setup).
6. Windows: 같은 C를 MinGW/MSVC로 pd-serve 짓기(미확인) · 바깥 PC Pd에 cyclone·ELSE 설치는 사용자 승인 대상(그대로).

짓기: `bash engine/puredata-lite/build.sh wasm` → `cp <OUT>/pd-lite.wasm app/src/worklets/pd/` · 네이티브 `OUT=/home/claude/pd-native-libs bash engine/puredata-lite/build-serve.sh`(공유 `/home/claude/pd-native`는 덮지 말 것) · 라이브러리 없이: `PD_LIBS=0`.
