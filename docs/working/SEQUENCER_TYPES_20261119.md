# 시퀀스 종류 · 시퀀서 출력 (SEQ-TYPES-01 · SEQ-OUT-01) — 2026-11-19

사용자 원문(11-19 22:16): "그리고 우리가 만든 시퀀서가 우리 프로그램에 있는 뭐 블렌더라던가 퓨어 데이터라던가 맥스라던가 터치 디자이너라던가 이런 거랑 다 연결이 되게 우리가 만든 시퀀서도 그렇게 했으면 좋겠고, 시퀀서가 단순히 스텝 시퀀서만 있는 게 아니라 미디 시퀀스도 찍을 수 있고 이런 식으로 여러 가지 시퀀스를 넣자."

## 기존 방식 조사(짧게 · CREATIVE_TECHNOLOGY_RESEARCH 원칙 — 원리만 빌림, 값·파일·그림 없음)
출처: 각 제품 공개 설명서의 일반 개념(이번에 웹을 새로 찾지 않고 알려진 사실로 적음 — 세부는 확인 필요).
| 제품 | 시퀀스 단위 | 빌린 원리 |
|---|---|---|
| Elektron(Digitakt·Octatrack) | 트랙마다 스텝 + 파라미터 락 · 트리그 조건 · 스텝마다 마이크로 타이밍 | 이미 스텝 쪽에 있음(락·조건·확률·오프셋) — 그대로 둠 |
| Bitwig Studio | 클립(노트 편집기) · 노트마다 확률·반복(Operators) · 자동화 클립 · 모듈레이터 | 클립과 곡선 레인을 같은 트랙에 겹쳐 둠 · 레인을 아무 값으로 보냄 |
| Ableton Live | MIDI 클립(피아노롤 · 퀀타이즈 · .mid 가져오기/내보내기) · 클립 엔벨로프 | 피아노롤 기본 조작(그리기·끌기·늘이기·Ctrl+D·Q) · 클립 길이 되풀이 |
| VCV/Cardinal · Max · Pd | CV/게이트 신호, OSC/FUDI 메시지 | 출력 = Gate · Pitch · Velocity · Note · CV 다섯 가지 |

## 정한 것(설계)
- 트랙마다 `seq`: `step`(기본 · 기존 그대로) | `clip`(MIDI 클립). 바꿔도 다른 쪽 데이터는 지우지 않음(되돌아가면 그대로).
- 클립: `length`(틱) 되풀이 · 음 = 시작 틱(마이크로 타이밍 그대로)·길이·음높이·세기. 음표 효과 체인(옮기기·스케일·화음·아르페지오…)을 스텝처럼 거침.
- CV 레인: 트랙마다 8개까지 · 점(hold/linear/smooth) · `param`이 있으면 앱 안 모듈 값을 움직임(계획기 lock), 없으면 출력 전용.
- 클립 음·레인 값은 **계획기(planRange) 안** → 실시간 재생과 WAV 내보내기가 같은 함수(기존 약속 그대로).
- 출력(`music.outs`): 트랙의 Note/Gate/Pitch/Velocity 또는 레인 → Blender(앱 안 · 3D 잇기에서 'Seq out · 이름'으로 고름) · TouchDesigner(OSC 7401) · Max(OSC 7405) · Pd(FUDI — 결합 PD-01 전이라 'no-adapter', 지어내지 않음).
- 시각: 출력은 '지금 들리는 틱'(출력 시각표로 매끄럽게)으로 10ms마다 — 받는 앱 도착은 모름(UDP), 화면에 보낸 순간의 늦음(late ≤…ms)을 그대로 보임.

## ASSUMPTION(사용자 확인 전)
- SEQ-LANE-HOLD: 레인이 쥔 값은 멈춰도 마지막 값에 남음(작품 값은 안 바뀜).
- 화면 낱말(Step/MIDI · Grid · Bars · Q · Dup · Del · Vel · Import/Export · CV lanes · Outputs · Target · Out only)과 자리 — 포크 T 디자인 개편 규칙(짧은 낱말·원어 용어)에 맞춤.
- 피아노롤 기본 음역 48..71(▲▼로 옥타브), 그리기 기본 세기 100, Grid Off일 때 기본 길이 240틱.
- 출력 주소 `/cw/seq/<이름>`(영문 소문자·숫자·_), Max 포트 7405(AI-XBUILD-01과 같은 신호 포트), TD 7401.

## FX-11 시퀀서 출력 → 앱 안 Pd(2026-11-26 · 사용자 13:3x "모두 코드로")
- 재현(고치기 전 실패): `e2e/seq-out-pd.spec.ts` — 출력 앱 Pd를 고르고 재생해도 'Pd: 결합 대기', Pd 패치의 `[r cw_seq_…]`에 값이 안 옴(데스크톱 seq 다리가 'no-adapter'로 0개).
- 고침: 'Pd' 출력은 데스크톱으로 보내지 않고 **기존 Pd 다리**(`musicTransport.pdSend` → 처리기 `pd-send` → 그 트랙 Pd의 `[r 이름]` — 3D 면적 → Pd 잇기와 같은 길)로 작품의 모든 앱 안 Pd 트랙에(`app/seq-out-pd.ts`). 받는 이름 `[r cw_seq_<출력 이름>]` · note는 세기 `[r cw_seq_<이름>_vel]`을 먼저, 음 `[r cw_seq_<이름>]`을 나중에(Pd 관례 — 방아쇠 값을 마지막에, 스킬 pure-data '오른쪽에서 왼쪽' 원칙) · Pd 트랙이 없으면 보내지 않고 "앱 안 Pd 트랙이 없어요". 화면 표시 = `앱 안 Pd [r cw_seq_<이름>]`.
- 시험: 단위 `src/app/seq-out-pd.test.ts` 2 · e2e `e2e/seq-out-pd.spec.ts`(진짜 Pd wasm: Gate 0/1·Note 음·세기가 Pd를 거쳐 `[s cw_out_…]`로 돌아옴 · 보낸 수 > 0).
- 한계(정직하게): 시각은 다른 앱 출력과 같은 10 ms 화면 타이머 · 들리는 틱 기준 — Pd 트랙 소리와 샘플 단위로 맞지 않음(C-40과 같은 한계). WAV 내보내기에는 이 값이 안 들어감(FX-12 실시간 녹음으로 남김). 바깥(따로 켠) Pd 프로그램으로 FUDI를 보내는 길은 아직 없음(데스크톱 'no-adapter' 그대로).

### FX-11 검토 11-26 뒤
- `musicTransport.pdSend`가 처리기에 실제로 보냈는지 돌려줌(처리기 없음·수 아님 → false) · `pdSeqAdapter`는 실제로 넘긴 메시지만 셈(`sent`) — Pd 트랙이 있어도 처리기가 없으면 `no-processor`·보낸 수 0(예전: `ok`·목록 전체를 셈) · 출력 칸 보낸 수 = `sent`.
- args 뜻 시험: 실제 `SeqOutPlayer`가 만든 음 켬 `[음, round(세기×127)]`·끔 `[음, 0]` → Pd에는 `cw_seq_<이름>_vel` 먼저, `cw_seq_<이름>` 나중. 시험 `src/app/seq-out-pd.test.ts` 4(옛 코드 3 실패) · e2e `seq-out-pd.spec.ts`(진짜 Pd wasm — Pd가 받은 값이 돌아옴) 통과.
