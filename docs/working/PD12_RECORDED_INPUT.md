# PD-12 조각 — 바깥 입력을 받은 그대로 기록 → 결정적 작품 재료 (GAP-007)

작성: Claude(Opus 5.5), 2026-11-08 새벽 KST. 판정: **PARTIAL(조각)** — PD-12 전체(실행기·Fast Path/Shadow Runtime·GPU)는 아님.

## 읽은 원문
마스터 플랜 PD-12 구현·완료 조건·COMPLETENESS GAP-004/007("일반 센서 입력 기본 보간과 raw timestamp 원본 보전") · 기존 `loop/sensor-input.ts`(CW-406/407 계약 — 원래 값·시각 보존, hold/linear + 등급, 기록/재생 같음) · DOMINO-004 5절(재생 불가·기록 필요 구분).

## 한 것
| 무엇 | 등급 |
|---|---|
| Live 값(PD-08A A3 입력)을 받은 그대로 최근 2분 보관(값 · 받은 시각 ms) | unit |
| "최근 10초 기록 잡기" → **기록 노드**(material `recording` = SensorRecording 모양: 값·받은 시각·끊김·넘친 수 그대로) | unit + e2e |
| 읽기: 작품 시계 → 기록 시간(빠르기·되풀이는 사람이 고르는 값), 사이 값 마지막 값/직선(보간) 고름, **끊김·기록 밖은 0 + 등급**(exact/interpolated/held/gap/unrecorded — 지어내지 않음) | unit |
| 기록 노드는 결정적(effect pure·reads-time): 바깥 입력 노드(needs-record)와 달리 다시 돌리기·나란히 재기·소리 파일 그리기에 같은 결과 | unit |
| 저장·다시 열기 원본 그대로, 이상한 기록(시각이 거꾸로 등)은 열기에서 거절 | unit |

## 정직
- 시계는 앱이 값을 **받은** 단조 시각(Live 쪽 시각이 아님 — 네트워크·10번/초 간격이 섞임). Live song time과 맞춘 것 아님(A5).
- 실제 센서 장치(Web MIDI·Serial·카메라)는 사용자 승인·PC 뒤(G4) — 지금 입력원은 Live 값.
- 범위가 뒤집힌(이 값을 0으로 > 1로) 입력은 기록에서 작은 쪽→큰 쪽으로 펴짐(뒤집힘은 이어 쓸 때 식으로).

## Philosophy fit
넓힘: Live에서 사람이 손으로 돌린 노브 움직임이 그대로 작품의 재료(반복·빠르기·다른 매체에 잇기)가 됨. 정직한 추출: 받은 값·시각 원본 보존, 보간·끊김을 등급으로. 줄인 것 없음.
