# 차용·라이선스 기록부 (BORROWING LEDGER)

품질 감사 Q-26 대응(2026-11-05, Claude 작성). PR #49 철학 "전문가 기술을 조사·차용·변형·재발명" — **연구 선례 ≠ 채택 승인 ≠ 재배포 권리**. 이 표는 무엇을 어디서 빌렸고 배포할 때 무엇을 지켜야 하는지 한곳에 모은다.
※ Claude는 변호사가 아님. 아래 "배포 전 확인"은 법률 검토 대신이 아니라 확인할 목록.

## 1. 앱에 묶여 배포되는 코드 (`app` 실행 의존, 개발용 제외)
| 패키지 | 라이선스 | 지킬 것 |
|---|---|---|
| react · react-dom · scheduler · use-sync-external-store | MIT | 저작권 고지 + 라이선스 글 포함 |
| @xyflow/react · @xyflow/system · classcat · zustand | MIT | 같음 |
| immer | MIT | 같음 |
| d3-color · d3-dispatch · d3-drag · d3-interpolate · d3-selection · d3-timer · d3-transition · d3-zoom | ISC | 같음 |
| d3-ease | BSD-3-Clause | 같음 + 이름을 홍보에 쓰지 않음 |
| quickjs-emscripten-core 0.32.0 · @jitl/quickjs-singlefile-browser-release-sync 0.32.0 (QuickJS — Bellard·Gordon, 감싼 것 Jake Teton-Landis) | MIT | 같음. **쓴 곳**: 자유 코드 격리 상자(`app/src/app/js-box-*.ts`, JS-BOX-01 — ADR-02 ③ 사용자 승인). **바꾼 것**: 우리 쪽은 상자 규칙(바깥 기능 없음·걸음/기억 상한·읽고 승인한 글만 값이 나감)만 — 엔진은 그대로(새로 만들었다고 하지 않음). 11-14 CW-705 검사에서 이 표에 빠져 있던 것을 찾아 더함(고지 파일에는 `tools/notices.ts`가 이미 넣고 있었음) |
| **PD-11 화면 교체(2026-11-08, UI-OSS-01)** — 아래 6개 + 글꼴 2개 | | |
| react-aria-components 1.22.1 (Adobe) | Apache-2.0 | 고지 + 라이선스 글. **쓴 곳**: `app/src/app/hint.tsx` 툴팁(TooltipTrigger·Tooltip·Focusable). **바꾼 것**: 재질 배경·12px·450ms 지연, 안의 단추는 우리 native 단추 그대로(접근성 이름 유지). 메뉴·분절 버튼은 기존 시험의 역할(menuitemradio·aria-pressed)이 바뀌어 이번엔 안 씀 |
| cmdk 1.1.1 (+ @radix-ui 몇 개 끌려옴) | MIT | 같음. **쓴 곳**: `command-palette.tsx` 목록·걸러내기·화살표 이동만. 창·움직임·모양은 우리 것(cmdk의 Radix Dialog 안 씀) · 명령은 앱에 실제로 있는 것만 |
| motion 14.10.1 | MIT | 같음. **쓴 곳**: 보기 분절 버튼의 미끄러지는 손잡이(layoutId 스프링), 명령 검색 나타남/사라짐. `MotionConfig reducedMotion="user"` |
| lucide-react 1.70.0 | ISC | 같음. **쓴 곳**: 위쪽 줄·패널 머리줄(`panel-icon.tsx`)·결과 도구 레일·명령 검색 아이콘. 1.5px 선(absoluteStrokeWidth) 14~17px |
| sonner 2.0.8 (+ client-only) | MIT | 같음. **쓴 곳**: `notices.tsx` — 알림의 자리·쌓임·움직임만, 안의 내용은 예전 Toast 그대로(role=status·같은 닫힘 시간) |
| pretendard 1.3.9 (Pretendard Variable, 길형진) | OFL-1.1 | 글꼴 파일을 앱에 넣음(dynamic subset, `main.tsx`) — OFL 글 동봉, 글꼴만 따로 팔지 않음, 이름 "Pretendard"는 예약 이름이라 바꾼 글꼴엔 쓰지 않음(우리는 바꾸지 않음) |
| @fontsource/jetbrains-mono 5.3.0 (JetBrains) | OFL-1.1 | 같음(400·500) |
- 고지 도구(`tools/notices.ts`) 보강(PD-11): pretendard는 라이선스 글이 `dist/LICENSE.txt`에 있어 그 폴더도 봄 · 라이선스 파일을 싣지 않은 작은 MIT 패키지 2개(client-only, react-remove-scroll-bar)는 package.json의 `license: MIT`로 표준 MIT 글을 만들고 "만든 글"이라고 밝힘(원문 파일 아님 — 배포 전 원 저장소의 글로 바꾸면 더 좋음).
- 생성: `cd app && node tools/notices.ts > THIRD_PARTY_NOTICES.txt` (19개, 시험 `tools/notices.test.ts`가 직접 의존 전부·라이선스 글 있음을 확인).
- **배포 전 할 일**: 이 고지 파일을 패키지에 넣기(아직 패키지 스크립트에 없음).
- 데스크톱 런타임 Electron(MIT, 안에 Chromium 등 고지 `LICENSES.chromium.html`): `desktop-package.ps1`·`tools/package-mac.sh`가 런타임 압축을 통째로 풀어 고지 파일이 같이 들어감 — **배포 전 실제 패키지 안에 있는지 확인**.
- 개발 도구(Playwright Apache-2.0, TypeScript Apache-2.0, Vite·Vitest·oxlint·jsdom·fast-check MIT)는 배포물에 들어가지 않음.

## 2. 생각·규격만 빌린 것 (코드 복사 없음)
| 무엇 | 출처 | 우리 쪽 | 위치 |
|---|---|---|---|
| FM 합성 | J. Chowning, JAES 1973 | 반송파·변조파 비율·변조 지수 식만, 구현은 Web Audio | `app/src/loop/fm.ts` |
| Web Audio API | W3C 표준(브라우저 내장) | OscillatorNode·GainNode·Analyser·리미터 | `app/src/app/audio-engine.ts` |
| mulberry32 난수 | 공개(퍼블릭 도메인으로 널리 쓰임) | 결정적 바람 신호 | `app/src/loop/signal.ts` |
| 3-way 병합 | diff3 생각(공통 조상 기준) | 노드·값 단위로 새로 구현 | `app/src/loop/merge.ts` |
| OSC 1.0 | opensoundcontrol.org 규격 | 최소 인코딩(float 하나) | `desktop/connections.cjs` |

## 2b. 코드에 쓴 알려진 알고리즘·기법 (CW-705, 2026-11-14 — 코드 주석에만 있던 것을 모음)
CW-705 "같은 유명 알고리즘을 새 발명이라 포장하지 않고, 활용 결과가 사용자가 실제로 조작할 수 있는 구조인지 확인한다". 마지막 칸 = 사람이 그 결과를 실제로 고치는 자리(노드·값·식). 시험 `app/tools/ledger.test.ts`가 위치 파일이 있는지, 코드에서 출처를 밝힌 이름이 이 표에 다 있는지 본다.

| 무엇 | 출처 | 우리가 바꾼 것(새 발명이라 하지 않음) | 사람이 고칠 자리 | 위치 |
|---|---|---|---|---|
| 국소 정렬 입자 무리 | Vicsek et al., PRL 75, 1995 | 이웃 평균 방향으로 coupling만큼 · 바깥 힘(force)이 빠르기를 바꿈 · 정렬도를 출력으로 | Particles 노드의 Count·Speed·Coupling·Noise · force 입력 · 정렬도 출력 | `app/src/loop/particles.ts` |
| 결합 발진기 | Kuramoto 1975(네트워크 형태) | 입자 무리의 정렬 법칙을 소리·박동으로 옮김(관계 이식) · 이웃 그래프로 결합 | 결합 발진기 노드의 Count·Coupling K·Spread·Center·Noise | `app/src/loop/oscillators.ts` |
| 구면 메시 분할 | icosphere(널리 쓰이는 정이십면체 분할) | 꼭짓점 균일 구 — 변위 상태를 얹는 바탕 | 3D 형태 노드의 Detail·Radius | `app/src/loop/form3d.ts` |
| 메시 위 파동 | 그래프 라플라시안(Taubin 1995) · 질량-용수철(Provot 1995) | 매끈하게 하는 대신 진동하게 · 반-암시 오일러 · 하위 단계 | 3D 형태 노드의 Tension·Stiffness·Damping·Push gain·Swarm gain·Spin · push·pulse·twist·field 입력 | `app/src/loop/form3d.ts` |
| 작은 식 언어 파싱 | Pratt 1973 연산자 우선순위 · Max [expr]·TD 식 | 노드 안의 식 글(우리 문법·상한) | 식 노드·식 소리·식 그림의 식 글 | `app/src/model/expr.ts` |
| 이름 붙인 상태 · 지연 | Max gen~ History·[delay] · Faust `@` · Karplus & Strong 1983 | 식 안에서 `이름 = 식;`·`delay(…)` · 상한 있음 | 식 글 | `app/src/model/expr.ts` |
| 해석기 미리 풀기 | 닫힘 함수 사슬(Feeley & Lapalme 1987) | 식 → 함수 사슬(같은 결과 — 시험이 견줌) | (식 글 그대로) | `app/src/model/expr.ts` |
| 샘플 단위 식 합성 | bytebeat(Viznut 2011) · gen~/codebox · SuperCollider 한 줄 합성 | 우리 식 언어로 · 소리 스레드에서 | 식 소리 노드의 식 글 | `app/src/loop/expr-voice.ts` |
| 되풀이 감지 | 자기상관 음높이 추정(Rabiner 1977) | "되풀이되는가"만 봄 | (판단 표시용) | `app/src/loop/expr-voice.ts` |
| 식 → WebAssembly | WebAssembly 1.0 바이너리 형식(W3C) · 후위 순회 | 손으로 짠 최소 모듈(식만 · 바깥 기능 없음) | 식 소리 노드의 식 글 | `app/src/model/expr-wasm.ts` |
| 소리 구간 몫 | BSS Eval 사영 분해(Vincent·Gribonval·Févotte 2006) | 실제 각 목소리 신호가 있으니 그대로 사영 | (고른 구간 — 판단 표시용) | `app/src/loop/audio-selection.ts` |
| 시계 사이 관계 | GStreamer clock/base-time · Media Foundation · TD Time Slicing · NTP/PTP offset+skew | 결과·소리·화면·외부 시계를 나눠 기록 | 적용 시점(다음 박·마디) 고르기 | `app/src/loop/time.ts` |
| 내용 지문 | FNV-1a 32비트 | 같은 원본인지 견주는 데만(암호학적 보증 아님이라고 적음) | — | `app/src/loop/closure.ts` |

## 3. 외부 프로그램과 잇는 스크립트 (사용자 컴퓨터의 그 프로그램 안에서 돎)
| 스크립트 | 쓰는 API | 라이선스 위험 | 상태 |
|---|---|---|---|
| `integrations/touchdesigner_setup.py` | TD 공개 Python API(td 모듈) | TD는 상용 — 우리는 사용자 설치본의 공개 API만, 디컴파일·재배포 없음 | 문제 확인 안 됨 |
| `integrations/blender_bridge.py` | Blender Python API(bpy) | **Blender 공식: bpy를 쓰는 스크립트를 공개(배포)하면 GPL 호환 라이선스로 공유해야 함** ([blender.org](https://www.blender.org/?p=658)). 앱 본체는 TCP/UDP로만 이야기하는 별도 프로그램 | **결정: 이 스크립트만 GPL-3.0-or-later**(2026-11-05 승인, 파일 머리 SPDX) · 배포 때 GPL 전문 동봉 |
| `integrations/max_receiver.js` · `creative_workstation.maxpat` | Max 공개 API(Node for Max / max-api) | Max는 상용 — 사용자 설치본 API만 | 문제 확인 안 됨 |
- clean-room 원칙 유지: Blender 소스 코드 복사 없음, TD·Max 디컴파일 없음(DL-065).

## 4. 아직 없는 것
- 저장소 전체 라이선스(LICENSE 파일) 없음 — 공개·배포 방식이 정해질 때 사용자 결정.
- ~~이미지·폰트: 앱은 시스템 글꼴만 사용~~ → PD-11부터 Pretendard·JetBrains Mono 글꼴 파일을 앱에 넣음(1절 표). 이미지는 여전히 없음.

## 4c. PD-11 조작·모양 차용 (코드 아님)
- **ScrubNumber·노브**(`app/src/app/param-controls.tsx`): Ableton·Houdini Value Ladder의 "숫자 위에서 끌기 = 값, Shift 미세, 눌러서 입력" + React Aria `useMove`의 원리(움직인 만큼만 더함 — 누른 자리로 튀지 않음). `react-knob-headless`(MIT)는 React 19 미지원이라 코드 없이 원리만(270° 호·세로 끌기). 값은 우리 문서 저장소 제스처 길만 씀(끌기 한 번 = 실행 취소 한 칸).
- **분절 버튼·재질·Spotlight**: Apple HIG(segmented control, materials, Spotlight 한 줄 검색) — 모양 원리만. **F3 검색**: Blender. **아래 정보 줄**: Ableton Info View. **노드 단자 고리·연결 가능 단자만 밝히기**: TouchDesigner·VCV 관례 + 우리 매체 색.
- 레퍼런스 22장(사용자 제공): 원리만 차용(거의 검은 바탕·머리카락 선·번호 붙은 이름표·링 노브), 그림 파일은 앱에 넣지 않음.

## 4b. 조작 방식 차용 (코드 아님)
- **VCV Rack 선 다루기(EDGE-VCV, 2026-11-07, 사용자 요청 "VCV에서 선 연결하는 방식을 훔쳐오자")** — 차용한 원리: 꽂힌 선의 끝(플러그)을 집어 다른 입력에 꽂으면 옮겨지고, 빈 곳에 놓으면 빠진다. 근거: VCV Rack 변경 기록(git.kx.studio VCVRack/Rack CHANGELOG — Ctrl+클릭 선 복제(1.0), 입력 쌓기(2.5), 포트 메뉴) + 일반 사용법. **코드·그림은 가져오지 않음**(React Flow의 다시 잇기 기능 위에 우리 명령 `edge.disconnect`+`edge.connect` 한 거래로 독립 구현). 바꾼 점: 찬 단일 입력에 옮겨 꽂으면 교체(VCV 2.5는 쌓아 더함 — 우리 입력은 단일/여럿 결합 정책이 명시라 단일은 교체), 종류가 다른 입력에도 꽂히되 구조 판정이 이유를 말함(실행 불가 구조 보존 원칙), 모든 조작 실행 취소 한 번. 아직 안 한 것: Ctrl+끌기로 선 복제, 포트에 마우스를 올리면 이어진 선 밝히기, 선 색.

## 5. 결정 요청 (사용자, 아직 묻지 않음 — `DECISION_REQUESTS.md`)
- **LICENSE-BLENDER-Q**: 배포할 때 `blender_bridge.py`를 어떤 라이선스로? 권장: **그 스크립트만 GPL 호환 라이선스(GPL-3.0-or-later 또는 MIT 같은 GPL 호환 허용형)로 따로 공개**, 앱 본체는 네트워크로만 잇는 별도 프로그램으로 유지. 배포 전에만 필요(지금 개발은 영향 없음). 되돌리기 비쌈(공개 후).

- **PD-12 MIDI 배우기(2026-11-09, Claude):** 원리 차용 — Ableton Live·Max·TouchDesigner의 "MIDI Map/Learn"(조절기를 고르고 하드웨어 노브를 돌리면 묶임). 코드 차용 없음, 표준 Web MIDI API(W3C)만 씀. 우리 식: 묶음이 보이는 노드·선으로 남고(숨은 매핑 표 아님), 실행 취소 한 칸, 받은 그대로 기록.
