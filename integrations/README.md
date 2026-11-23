# CONNECT-001 — 실제 연결 시제품

이 연결은 고정된 시험 값의 왕복과 AI 제안 검토를 구현한다. 임의 Max/TD/Blender 작품의 전체 구조 편집·파일 호환·외부 Undo를 구현한 것은 아니다.

## 로컬 AI

기존 Ollama가 `127.0.0.1:11434`에서 실행되고 기존 `qwen3:4b-instruct` 모델이 있어야 한다. 앱은 모델을 다운로드하거나 cloud API를 호출하지 않는다. 모델은 초기 연결 검증용이며 최종 제품 모델로 확정하지 않았다. 요청할 변경을 적고 제안을 받은 다음 변경 검토에서 적용/거부한다. AI는 수치 매개변수만 제안할 수 있고 코드를 실행하지 않는다. 현재 32개 매개변수, 한 번에 8개 변경, 90초 응답 제한이다.

## Max 9

`creative_workstation.maxpat`를 Max에서 열고 **script start**를 누른다. 내장 Node for Max로 `127.0.0.1:7400`에서 `/cw/amount` OSC float를 받는다. 숫자 표시가 실제 Max 수신값이다. npm 설치는 필요 없다. **script stop** 또는 패치 종료로 수신을 중단한다. 현재 사용자 작품이나 오디오 장치로 연결하지 않는다.

### 양방향으로 잇기: Max (2026-11-04)

앱 "외부 연결"의 **Max 잇기 시작**: 우리 Mapper Amount가 바뀔 때마다 `/cw/amount`를 `127.0.0.1:7400`으로 보내고(위 숫자 상자에 표시), 패치 아래쪽 **`from_max` 숫자 상자**(0…1)를 Max에서 바꾸면 `max_receiver.js`가 `/cw/amount`를 `127.0.0.1:7413`으로 보내 앱 Mapper Amount가 따라간다. 받는 상자와 보내는 상자가 달라 고리가 생기지 않는다. 0…1 밖이면 Max 창에 알리고 보내지 않는다. 검증: 가짜 `max-api`로 실제 `max_receiver.js`를 돌려 실제 데스크톱 수신기와 왕복(앱→Max 표시, 표시 상자 메아리는 앱으로 안 감, `from_max` 0.25·1 도착, 2·NaN 거부) · 데스크톱 단위(7413, TD 7411과 독립) · 브라우저 e2e. 패치 파일은 기존 확인된 상자 형식 그대로 3개만 추가. **실제 Max에서는 아직 열어 보지 않았다.**

## TouchDesigner

새 전용 프로젝트에서 `touchdesigner_setup.py`를 Python Textport로 실행한다. `/cw_probe`만 새로 만들며 같은 이름이 있으면 거부한다. OSC In DAT는 `127.0.0.1:7401`에 바인딩하며 amount CHOP 값과 preview TOP의 빨간색 성분을 바꾼다. `creative_workstation.toe`에 수신 예제를 저장했다. 앱의 전송 완료 표시는 상대 수신 확인이 아니다.

### 꽂은 움직임 실시간 받기 (2026-11-03)

앱에서 라이브러리 움직임을 3D 물체에 꽂은 뒤 "꽂힌 것" 패널의 **TouchDesigner로 계속 보내기**를 켜면, 첫 3D 물체의 속도 배율(1 = 원래 속도, 0 = 멈춤, 상한 16)이 `/cw/motion` float로 초당 약 30번 `127.0.0.1:7401`에 간다. 결과 화면이 보일 때만 보내고, 꽂은 것을 다 빼면 저절로 멈춘다.

**보낼 것 고르기(3단계, 2026-11-04)**: 같은 패널의 "보낼 것"에서 채널을 고르면 고른 것만 한 번에(채널마다 한 통) 보낸다. 설치 스크립트가 `/cw_probe` 안에 같은 이름의 Constant CHOP을 만든다(`op('/cw_probe/wind')['wind']`처럼 읽기).

| 채널 | OSC 주소 | 범위 | 뜻 |
|---|---|---|---|
| 3D 물체 움직임 | `/cw/motion` | 0~16 | 첫 3D 물체에 꽂은 움직임의 속도 배율(기본, 예전과 같음) |
| 바람 | `/cw/wind` | 0~2 | MOCK 바람 센서(1 = 보통) |
| 입자 빠르기 | `/cw/particles` | 0~16 | 입자에 꽂은 움직임의 배율(꽂은 것이 없으면 1) |
| 소리 FM 세기 | `/cw/fm` | 0~16 | 결과에 이어진 첫 FM 소리에 꽂은 움직임의 배율(꽂았을 때만) |
| 멈칫 | `/cw/hesitate` | 0 또는 1 | 바람이 0.35 아래로 0.15초 넘게 머무는 동안 1(잡기의 멈칫 규칙과 같음) |
| 실제 소리 변조 지수 | `/cw/sound` | 0~20 | 앱의 실제 소리(Web Audio)가 지금 쓰는 FM 변조 지수 — 결과에 이어진 첫 FM 소리, 연결·Mapper·바람·꽂기가 그대로 반영(소리를 꺼도 값은 계산됨). 결과에 이어진 FM 소리가 없으면 보내지 않음 |

범위 밖·모르는 주소는 앱·데스크톱·TD 세 곳 모두에서 거절/무시한다. UDP라 "보냄"은 TD가 받았다는 뜻이 아니다. 실제 TouchDesigner에서는 아직 확인하지 않았다.

`touchdesigner_setup.py`를 새 전용 프로젝트에서 실행하면 `/cw_probe/motion` CHOP에 값이 들어오고, `/cw_probe/spin`(Speed CHOP)이 그 값을 시간에 따라 더해 회전량처럼 쓸 수 있다. 내 네트워크 어디서든 `op('/cw_probe/motion')['motion']`로 가져다 쓰면 된다.

- **주의**: 저장소의 `creative_workstation.toe`는 예전(`/cw/amount`만) 예제다. 움직임 받기는 스크립트로 새로 만든 프로젝트에서 쓴다.
- **검증 범위**: 앱→데스크톱 연결 다리→UDP 127.0.0.1:7401까지 실제 바이트 수신을 자동 시험으로 확인했고, TD 콜백의 값 걸러내기 로직은 가짜 TD로 확인했다. **사용자가 실제 Windows TouchDesigner에서 직접 확인함**(2026-11-03): 앱에서 세기를 조절하면 `/cw_probe/motion`의 값이 실시간으로 바뀌는 것을 눈으로 확인했다.

### 양방향으로 잇기: 우리 쪽 ↔ TouchDesigner 쪽이 서로 따라가기 (2026-11-03)

앱의 "외부 연결" 패널에서 **잇기 시작**을 누르면, 두 방향이 동시에 돈다.

- **우리 → TD**: Mapper의 Amount 값이 바뀔 때마다 `/cw/amount` float가 초당 최대 20번으로 눌러서 `127.0.0.1:7401`로 간다(값 0..1).
- **TD → 우리**: `/cw_probe`의 `from_td` CHOP(`value0`, 0..1)을 TouchDesigner 안에서 직접 바꾸면, `send_from_td`(Chop Execute DAT)가 `/cw/amount`를 `127.0.0.1:7411`로 보내고, 앱이 그 값을 받아 Mapper Amount에 바로 적용한다(결과 화면의 입자 속도가 바뀐다).
- **고리 방지**: TD에서 받은 값을 적용하는 바로 다음 한 번은 다시 내보내지 않는다. 또한 TD 쪽 받는 자리(`amount`)와 보내는 자리(`from_td`)가 서로 다른 CHOP이라, 설계상 받은 값을 그대로 다시 쏘지 않으므로 둘 다 켜 놓아도 끝없이 되지 않는다.
- **검증 범위**: 고리 방지·초당 제한 로직은 순수 단위 시험(`app/src/loop/td-link.test.ts`)으로, UDP 7411 수신·주소·바이트 검증은 데스크톱 단위 시험(`desktop/connections.test.cjs`)으로, 전체 흐름(끄면 못 켬·켜면 보냄·받으면 적용하고 안 돌려보냄·끄면 멈춤)은 가짜 연결 다리로 Playwright e2e 시험(`app/e2e/loop.spec.ts`)으로 확인했다. **ASSUMPTION — 아직 확인 못함**: `send_from_td`(Chop Execute DAT)의 "Value Change" 콜백이 실제 TouchDesigner에서 `from_td.value0`를 드래그했을 때 정말로 `onValueChange`를 부르는지는 이 샌드박스에서 TD 자체를 못 띄워서 확인할 수 없다. 사용자가 실제 TD에서 `from_td`의 값을 바꿔보고, `op('/cw_probe/send_from_td')`를 열어 "Value Change"가 켜져 있는지, 값이 바뀔 때 앱의 "외부 연결" 패널 메시지가 "TouchDesigner에서 받음 · …"로 바뀌는지 확인해야 한다.

### TouchDesigner의 실제 화면을 앱 결과 화면에 띄우기 (VISUAL-01, 2026-11-04)

목표: 결과 화면 = 외부 프로그램이 실제로 만든 결과(MOCK 아님). 순서는 "통로 먼저 → MOCK 교체"(사용자 선택).

- **TD 쪽**: `touchdesigner_setup.py`가 `/cw_probe` 안에 실제 TD 그림을 만든다 — `look`(Noise TOP, 속도가 우리 `amount`를 따름) → `turn`(Transform TOP, `spin`으로 회전) + **`from_blender`(Script TOP, Blender 실제 화면)** → `combine`(Composite TOP, screen) → **`out_picture`(Null TOP)**. **TD·Blender 결합(COMBINE-01, 2026-11-04)**: 앱이 Blender에서 받은 화면(7422)을 같은 TD 연결로 `CWB1`(uint16 너비·높이 + RGBA, 아래 줄부터)로 넘기고, TD의 `send_picture`가 쌓인 것 중 가장 새 장만 `from_blender`에 저장해 다시 굽게 한다(`from_blender_callbacks`의 `onCook`이 `copyNumpyArray`). 그래서 `out_picture` = TD와 Blender가 이어진 하나의 결과물이고, 이 결합 구조 전체가 TD 구조 화면·A안(고르기·뜯기·바꾸기·여기서부터 다시)에 그대로 잡힌다. Blender가 없으면 검정 → screen이라 TD 그림 그대로. TD가 못 따라오면 그 장은 버린다(지연 누적 없음). 앱 외부 연결의 "Blender 화면을 TD 안으로 보내기"로 끈다(기억). ASSUMPTION: TD 텍스처도 아래 줄부터라 그대로 복사 — 위아래가 뒤집혀 보이면 `from_blender_callbacks`의 `FLIP_ROWS = True`. `out_picture`에 들어가는 것이 앱 결과 화면에 그대로 나온다. 내 작업을 보려면 `out_picture`의 입력을 내 네트워크로 바꾸면 된다. `out_small`이 640×360으로 줄이고, `send_picture`(Execute DAT, 매 프레임 끝)가 JPEG로 바꿔 TCP `127.0.0.1:7421`로 보낸다(`CWF1` + 4바이트 길이 + JPEG). 앱이 없으면 1초마다 다시 시도, 앱이 느리면 프레임을 건너뛴다(쌓지 않음), 초당 최대 30장.
- **소리**: `tone`(Audio Oscillator, 높이가 `amount`를 따름) → `speaker`(Audio Device Out, **처음엔 꺼짐** — Active를 켜면 TD가 실제로 소리를 낸다).
- **앱 쪽**: 독립 실행 프로그램은 켜질 때 바로 `127.0.0.1:7421`에서 기다린다(루프백만, 종료 시 닫음). 그림이 오는 동안 결과 화면은 TD 그림이 MOCK을 덮고(비율 유지), 위 상태 표시가 "TouchDesigner 실제 화면 · 초당 N장", 머리 표시도 "TouchDesigner 실제 화면"으로 바뀐다. 1.5초 동안 안 오면 다시 기다리는 상태(임시 MOCK)로 돌아간다. TD 그림 위에서 고르기·뜯기는 아직 없다(결정 대기, `DECISION_REQUESTS.md` VISUAL-01-Q).
- **검증 범위**: 데스크톱 단위(쪼개져 오거나 붙어 오는 프레임, 잘못된 머리·크기·JPEG 표시 거부, 실제 루프백 TCP, 새 TD가 이전 연결 대체, 멈추면 닫힘) · 브라우저 e2e(가짜 연결 다리로 실제 JPEG 30장/초 → 그림 표시·화소 확인·MOCK 숨김·고르기 막힘·끊기면 복귀, 깨진 JPEG는 표시 안 함) · **설치 스크립트에서 꺼낸 `send_picture` 코드를 실제 Python으로 돌려 실제 Node 서버와 TCP 왕복**(앱보다 먼저 켜져도 재시도 후 연결, 60fps TD에서 초당 약 30장, 앱 종료·재시작 후 재연결, 145장 모두 온전). **실제 TouchDesigner 안에서는 아직 실행 안 해 봄** — TOP/CHOP 매개변수 이름(없으면 건너뛰고 Textport에 목록 출력), `saveByteArray`의 매 프레임 비용, Execute DAT 콜백 인자는 ASSUMPTION.

**화면 품질(2026-11-04)**: TD가 느려지면 앱 "외부 연결"의 **TouchDesigner 화면 품질**에서 낮음(320×180·초당 15장)/보통(640×360·30장)/높음(1280×720·30장)을 고른다. 우리 송신기와 우리 `out_small`만 바뀌고, 선택은 이 컴퓨터에 기억되며 TD가 다시 연결되면 다시 보낸다. 가짜 TD ↔ 실제 Node로 확인(낮음 → 초당 14장, 320×180).

**설치 스크립트 수정(2026-11-04 아침)**: Execute DAT·CHOP Execute DAT는 코드를 자기 글(text)에 담는다(`callbacks` 매개변수 없음). 예전 판은 실제 TD에서 그 줄에서 멈췄을 것이라 고쳤고, 문서 이름만 받는 엄격한 가짜 TD로 전체 실행을 확인했다.

**실패 격리(2026-11-04)**: 실제 TD에서 확인하지 못한 이름 때문에 구조·단계 그림·단계 보기 중 하나가 실패하면 그 기능만 꺼지고 Textport에 한 번만 `'…' switched off in this TouchDesigner: …`를 출력한다. 본 화면 전송은 계속된다(가짜 TD로 확인: Select TOP에 `top`이 없을 때, `pars()`가 실패할 때). Blender 그림도 같은 방식(실패 시 `CW bridge: picture switched off …` 한 번).

### TouchDesigner의 실제 생성 구조 보기 (읽기 전용, 2026-11-04)

같은 연결(7421)로 `send_picture`가 1초에 한 번, 바뀌었을 때만 `out_picture`에서 거슬러 올라간 TD 구조를 JSON으로 보낸다(`CWS1` + 길이 + JSON): OP 경로·이름·종류·위치, 연결(입력), 식 안의 `op('…')` 참조, 기본값에서 바뀐 매개변수(식 포함). 데스크톱이 모양을 엄격히 검증(정확한 키, 길이·개수 제한, OP 400개·매개변수 80개)한다. 앱 구조 자리에 **"TouchDesigner 구조 · 읽기 전용"** 탭이 생겨, 결과 화면 그림을 실제로 만드는 TD 네트워크를 보여 주고, OP를 고르면 매개변수·식과 그 OP를 만드는 모든 OP를 강조한다. 구조 보기 자체는 TD에 아무것도 쓰지 않는다. **값 바꾸기(TD-WRITE, 2026-11-04 승인)**: 앱 매개변수 표에서 고정 숫자·참거짓 값을 바꾸면 `CWC1 {"v":1,"set":{path,par,value}}`를 보내고, TD는 최신 스냅숏에 있는 경로 + 지금 constant 모드 + 글자가 아닌 매개변수일 때만 바꾼 뒤 바로 새 구조를 보낸다. 식은 덮어쓰지 않는다. 바꾸기 전 값은 앱이 기록해 앱의 실행 취소로 되돌려 보낸다. **꽂기(A4)**: 라이브러리 외부 조각의 "꽂기" → `CWC1 {"v":1,"plug":{id,root,ops}}`. TD는 `/cw_plugged/p_<id>`(우리 COMP) 안에만 단계를 다시 만들고, 바깥 입력은 우리 Select OP로 읽으며(첫 그림 입력 = 지금 결과), 우리 `/cw_probe/plug_<id>` → `out_picture`로 보여 준다. 원래 OP는 바꾸지 않는다. `{"v":1,"unplug":id}`(앱 실행 취소)는 out_picture의 원래 입력을 돌려놓고 우리 것만 지운다(가장 나중 것만). 구조 스냅숏은 Select OP가 읽는 대상도 따라간다. **여기서부터 다시(A5)**: 앱이 기록한 한 순간의 구조 → `CWC1 {"v":1,"branch":{id,root,ops}}`. TD는 최신 스냅숏 OP를 우리 `/cw_versions/v_<id>`에 `copyOPs`로 복사해 그 순간의 값만 넣는다(장치·네트워크 OP·COMP는 복사하지 않고 우리 Select로 원래 것을 읽음). `{"v":1,"view":"/cw_versions/v_<id>/out_picture"}`로 복사본을 결과 화면에, `{"v":1,"unbranch":id}`로 지운다. 앱→TD 명령은 256KB까지. 검증: 데스크톱 단위(정상 통과, 11가지 어긋난 모양 거부) · 가짜 TD 객체 모델로 설치 스크립트 코드를 돌려 실제 Node 서버와 TCP 왕복(구조 정확, 식 바꾸면 새 스냅숏, 프레임 계속) · 브라우저 e2e. TD 객체 API 이름(`inputs`, `pars()`, `mode`, `expr`, `isDefault`, `OPType`, `nodeX`)은 실제 TD 미확인. **각 단계의 실제 그림**: `send_picture`가 우리 `/cw_probe` 안의 `thumb_src`(Select TOP)를 체인의 TOP 하나씩 가리키게 하고 한 프레임 뒤 `thumb`(160×90)를 읽어 `CWT1`(경로 + JPEG)로 초당 최대 8장 보낸다. 앱의 TD 구조 카드에 그 OP가 지금 그리는 그림이 보인다(결과 → 실제 생성 단계를 눈으로 고르기). 가짜 TD로 경로-그림 짝이 모두 맞음(29장, 불일치 0), 본 화면 초당 약 29장 유지 확인. Select TOP의 `top` 매개변수 이름은 실제 TD 미확인. **단계 크게 보기**: 앱 TD 구조에서 TOP을 고르고 "결과 화면에서 이 단계 보기"를 누르면 같은 연결로 `CWC1`(`{"v":1,"view":경로 또는 null}`)을 보내고, TD는 **자기 최신 스냅숏에 있는 TOP 경로일 때만** 우리 `/cw_probe/view_src`(Select TOP, `out_small`의 입력)를 그 단계로 바꾼다. 사용자 네트워크는 바뀌지 않는다. TD가 다시 연결되면 앱이 원하는 단계를 다시 보낸다. 실제 Node `tdView` ↔ 가짜 TD 왕복: look → (스냅숏에 없는 경로 무시) → turn → 원래 결과.

## Blender 5.2

전용 새 장면에서 `blender_bridge.py`를 실행한다. 별도 실행 예:

```
blender --factory-startup --python integrations/blender_bridge.py
```

`CW_Probe` 시험 큐브를 만들며 기존 같은 이름의 물체가 있으면 중단한다. `127.0.0.1:7402`로 inspect/set만 받는다. Amount 0..1을 큐브 스케일 0.5..2.5에 매핑한다. 임의 코드/파일/물체 이름은 받지 않는다. 앱에서 Blender 상태 확인/전송으로 실제 응답을 확인한다. 장면을 다시 열면 수신을 다시 시작해야 한다. 로컬 문서 Undo는 외부 큐브를 되돌리지 않으므로 복구할 문서 값을 명시적으로 다시 전송한다.

### 양방향으로 잇기: Blender (2026-11-03)

앱 "외부 연결" 패널의 **Blender 잇기 시작**을 누르면 TouchDesigner와 같은 방식으로 두 방향이 돈다.

- **우리 → Blender**: Mapper Amount가 바뀔 때마다(초당 최대 20번) 기존 `set` 요청을 `127.0.0.1:7402`로 보낸다. Blender가 응답하므로 TD와 달리 **받은 것까지 확인된다**.
- **Blender → 우리**: `blender_bridge.py`가 매 틱(0.05초) `CW_Probe`를 살핀다. Blender 안에서 직접 바꾼 경우(뷰포트에서 S로 크기 조절 → `(크기-0.5)/2`, 또는 Object Properties > Custom Properties의 `cw_amount`)에만 `{"value": v}`를 `127.0.0.1:7412`로 보낸다. 앱이 보낸 `set`은 되돌려 보내지 않는다. 크기 0.5..2.5 밖은 무시한다(자르지 않음).
- **검증 범위**: 가짜 `bpy`로 브리지를 실제 UDP 위에서 돌려 "앱 set은 메아리 없음 · 속성 편집·크기 드래그는 전송 · 범위 밖/NaN 무시"를 확인했고, 실제 `desktop/connections.cjs` ↔ 실제 `blender_bridge.py`(가짜 `bpy`) 왕복(set 확인 0.3, Blender 쪽 편집 0.6 수신, 메아리 없음)을 확인했다. **실제 Blender 안에서는 아직 실행해 보지 않았다**(크기 조절 중 매 틱 값이 연속으로 나가는지 포함).

### Blender의 실제 화면 (VISUAL-01, 2026-11-04)

`blender_bridge.py`를 (화면 있는) Blender에서 실행하면, 앱이 켜져 있는 동안 첫 번째 3D 뷰를 오프스크린에 그려(가로 약 480, 뷰 비율, 색 관리 적용) 초당 최대 15장, 압축 없이 TCP `127.0.0.1:7422`로 보낸다(`CWR1` + 길이 + 가로·세로 + RGBA, 아래 줄부터). 파일은 쓰지 않는다. 장면이 멈춰 있어도 앱이 연결된 동안은 3D 뷰에 다시 그리기를 요청해 끊기지 않게 한다. 앱은 그림을 바로 세워 결과 화면에 띄우고, TD와 둘 다 오면 오른쪽 위 단추로 앞에 둘 화면을 고른다(기본 TD). 검증: 데스크톱(크기를 머리에서 바로 검사, TD 쪽에서는 거부, 실제 TCP 7422) · 가짜 `bpy`/`gpu`로 실제 브리지 코드 ↔ 실제 Node 서버(빠른 경로 초당 약 15장 480×270, 느린 대체 경로 값 변환 정확) · 브라우저(위아래 뒤집기 화소 확인, 크기 안 맞는 프레임 무시, 앞 화면 고르기). **ASSUMPTION**: `gpu.types.Buffer`의 버퍼 프로토콜 지원(없으면 느린 대체 경로), 실제 Blender의 `draw_view3d` 동작. **실제 Blender에서 실행 안 해 봄.**

### Blender의 실제 생성 구조 보기 (읽기 전용, 2026-11-04)

그림 연결(7422)로 1초에 한 번, 바뀌었을 때만 장면 스냅숏(`CWS1`)을 보낸다: 물체(종류·위치·회전·크기·사용자 속성, `_`로 시작하는 것 제외), 부모 관계, **모디파이어 순서**(Blender RNA로 읽은 편집 가능한 값), **드라이버 식과 그 드라이버가 읽는 물체**(TD의 `op()` 참조에 해당). 앱 구조 자리에 "Blender 구조 · 읽기 전용" 탭이 생긴다. 장면에는 아무것도 쓰지 않는다. 이름의 공백·특수문자는 경로에서 `_`로 바꾼다(겹치면 번호). 가짜 bpy ↔ 실제 Node 서버(엄격한 검증 통과, 값 바꾸면 새 스냅숏, 그림 계속)·e2e로 확인. 실제 Blender 미확인(`bl_rna.properties`, `animation_data.drivers` 등 Blender API 이름은 ASSUMPTION). 실패하면 한 번만 알리고 구조만 꺼진다.

로컬 수신기는 인증된 다중 사용자 서비스가 아니다. 같은 PC에서 실행되는 다른 프로세스도 시험 값에 접근할 수 있다. 인터넷/LAN 수신·방화벽 변경·서비스 등록은 사용하지 않는다.

**값 바꾸기(2026-11-04)**: 앱 Blender 구조 화면에서 물체의 사용자 속성(숫자·참거짓)과 모디파이어의 숫자·켜기/끄기 속성을 바꾸면 그림 연결(7422)로 `CWC1 {"v":1,"set":{path,par,value}}`. 브리지는 최신 스냅숏 경로만, 드라이버가 정하는 값·벡터·글자·범위 밖·타입 다름은 거절(조용히 맞추지 않음). 바꾸기 전 값은 앱이 기록해 앱 실행 취소로 되돌린다.

**Blender 꽂기(A4)**: 라이브러리 Blender 조각의 "꽂기"에서 장면 물체를 고르면 그림 연결(7422)로 `CWC1 {"v":1,"plug":{id,target,root,ops}}`. 브리지는 `CW_Plugged` 컬렉션에 target과 모양 데이터를 같이 쓰는 새 물체를 만들고(`cw_plug_id` 표시) 조각의 모디파이어를 순서대로 다시 만든다. 원래 물체는 바꾸지 않는다. `{"v":1,"unplug":id}`는 그 새 물체만 지운다.

**Blender 여기서부터 다시(A5)**: `CWC1 {"v":1,"branch":{id,root,ops}}`(앱이 기록한 한 순간) → 그 순간의 물체를 `CW_Versions/v_<id>`에 복사해 그 순간 값만 넣고 원래 오른쪽에 나란히 둔다(`cw_version_id` 표시). `{"v":1,"unbranch":id}`는 그 복사본과 컬렉션만 지운다. 스냅숏 벡터 값은 유효숫자 6자리.

**TD 값 → Blender(COMBINE-01 ②)**: 앱 TD 구조 화면에서 CHOP의 "Blender로 잇기"로 채널과 Blender 값을 고르면, 앱이 TD에 `CWC1 {"v":1,"watch":[{path,chan}]}`(최신 스냅숏의 CHOP만, 최대 8)를 보내고 TD `send_picture`가 매 프레임 `CWV1 {"v":1,"values":[…]}`로 지금 값(없으면 null)을 보낸다. 앱이 범위를 바꿔 바뀐 값만 Blender `set`으로 보낸다(Blender의 기존 거절 규칙 그대로). TD 쪽은 읽기만 한다. 구조 스냅숏의 CHOP에는 채널 이름 `chans`(최대 32)가 들어간다.

## Ableton Live · Max 9 — TD·Blender와 같은 연결 (2026-11-07, PD-08A 첫 판)

`live-max/` — 실제 Live·Max에서는 **아직 확인 전**(`docs/working/PD08A_LIVE_MAX_BUILD.md`).
- **Ableton Live 12(Max for Live 필요)**: `CW Bridge.amxd`와 `cw_live.js`·`cw_max_net.js`를 같은 폴더(예: User Library/Presets/MIDI Effects/Max MIDI Effect/Creative Workstation)에 두고, MIDI 트랙의 악기 앞에 올린다. 앱이 켜져 있으면 127.0.0.1:7423으로 저절로 붙어 세트의 실제 구조·실시간 값을 보내고, 앱의 값 바꾸기·새 MIDI 클립(빈 칸만)·노트 하나를 받는다. 새 빈 세트에서 시험(원래 곡 보호).
- **Max 9 단독**: `creative_workstation_bridge.maxpat`(같은 폴더에 `cw_max_patch.js`·`cw_max_net.js`)를 연다. 127.0.0.1:7424로 붙어 그 패치의 물체·연결·UI 값·소리 세기를 보내고, UI 물체 값 바꾸기를 받는다.
- 시험: `desktop/bridges.test.cjs`(진짜 스크립트 + 가짜 LiveAPI·가짜 max-api·가짜 패치, 진짜 데스크톱 포트) · `app/e2e/bridges.spec.ts`(화면, 가짜 데스크톱).
