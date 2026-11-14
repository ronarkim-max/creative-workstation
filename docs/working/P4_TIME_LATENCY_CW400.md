# P4 — 시간·지연·실시간 안전 (CW-400~408)

작성: Claude, 2026-11-07, 브랜치 `cw/p3-p7`. 칸마다 등급을 따로 적는다. **실제 장치 수치는 하나도 없다**(이 컨테이너에는 소리 장치·TD·Blender·센서가 없음).

## 읽은 원문
| 출처 | 등급 |
|---|---|
| archive 03 결정 로그: RT-01 → **DL-068 승인**(Fast Path + Shadow 준비 · 충돌 검사 · 실패 시 기존 유지) · TIME-01 → **DL-069 승인**(D+E: 변경별 적용 시점 + 공통 목표 시각 prepare/arm/activate/verify · 늦으면 원본 유지 · 손 입력을 늦추지 않음) · LAT-01 → **DL-070 승인** · PERF-01 → DL-071 방향 승인 | FULL_READ(해당 절) |
| archive 19(적용 시점·공통 시간축) 전문 | FULL_READ |
| DOMINO-008 전문(PR #58 a056bc9c) — 가지치기에서 TIME-01에 합침. 시간 층위 6개 표 · 사례 A/C · §10 반례(늦으면 몰래 다음 반복 금지) · T008-01~12 | FULL_READ |
| 코드: result-stage tick · audio-engine · history(gesture·getChangesSince·readKeys/writeKeys) · trace.ts · frame-times.ts | FULL_READ(해당 부분) |
| 외부 기법(차용, 원리만): GStreamer clock/running-time · Media Foundation presentation clock · TD Time Slicing · NTP/PTP식 offset+skew 최소제곱 · Ableton launch quantization | 원리만(문서 19가 이미 인용한 공식 문서 — 재열람 안 함) |

## 판정
| CW | 판정 | 한 것 | 등급 |
|---|---|---|---|
| 400 | DONE(계약) | `loop/time.ts`: 시계 9개에 이름(앱 실제·결과·소리 장치·바퀴·조절 틱·TD·Blender·벽시계·작품 위치). **같이 잰 짝이 있을 때만** 바꿈(구간 직선 맞춤 + 잔차 + ppm). 같이 잰 적 없는 시계·벽시계·끊김 넘어서는 빼지 않고 이유. 작품 위치는 반복 몇 번째(epoch)와 함께. 결과 화면이 매 바퀴 앱·결과·소리·바퀴 시계 짝을 적음(느린 바퀴·멈춤은 끊김으로 잡힘) | unit 10 + e2e(진짜 Web Audio 시계, 장치 없음) |
| 401 | DONE(앱 안 경로) | 노브 = 실제 gesture 경로 2000번 폭주: 마지막 값 도착 · 실행 취소 한 칸 · NaN 거절. 측정(이 컨테이너): 갱신 p95 0.20ms, 바퀴 계산 p95 0.34ms. 정적 검사: 결과 바퀴·소리 엔진이 닿는 모든 파일에 AI·fetch·eval·동적 import 없음 | unit |
| 402 | PARTIAL | `loop/shadow.ts`: 복사본에서 준비(명령·판정·계획) → 지금/경계/작품 시각/검토 뒤 arm → 바퀴가 닿으면 **준비 뒤 같은 곳이 바뀌었는지** 검사 후 기록에 적용(실행 취소 한 칸), 겹치면 conflict(사람 조작을 덮지 않음). 늦음 기본 = 취소(원본 유지), defer는 경계일 때만, asap은 고를 때만. 100회 섞기 시험. **없음**: UI 연결(AI 적용 경로 연결은 CW-701), 작업 스레드 컴파일, 오디오 callback 안 교체·xrun(코드 노드 P7 뒤 + 장치) | unit |
| 403 | CONDITIONAL(G3/G4) | 시계 짝 기록이 생겼으니 TD·Blender 왕복 시각을 넣을 자리는 있음. 실측(p50/p95·포토다이오드)은 사용자 PC | — |
| 404 | CONDITIONAL(G3) | 기존: 리미터·미터·NaN 격리. 장치 전환·ASIO/WASAPI·xrun은 사용자 PC | — |
| 405 | DONE(CPU 비용 모델 첫 조각) | 바퀴 비용 시험: 입자 300/1000/2000 · 조절+소리 · 계획. 결과 화면 기존 p95/느린 바퀴 표시 재사용(늘 보이는 UI 새로 안 만듦). GPU·인코드·10분/1시간 soak은 없음 | unit |
| 406 | PARTIAL | `loop/sensor-input.ts`: 원본 값 + 장치 시각 + 받은 시각, 뽑힘/다시 꽂힘 gap, 빠르기 변화, 범위 밖 표시(원본은 그대로), 순서 뒤바뀜·넘침 셈, 기록→재생 parity. 그래프는 effect `external-read` source를 바깥 입력으로 읽음(이름 고정 아님). **없음**: 실제 장치(Web Serial/MIDI — 권한·사용자 승인 G4), 화면 노드 카탈로그 | unit |
| 407 | PARTIAL | 읽기 등급 exact·interpolated·held·gap·unrecorded(편집용 보간은 원본과 분리). 기록 상한 넘침을 숨기지 않음. **없음**: 결과 기록(trace)·포착과의 연결, 명령·effect 로그 checkpoint(P5 CW-501과 함께) | unit |
| 408 | DONE(실측 병목 1개) | 측정 → 입자 2000개 단계 p95 7.7ms(바퀴의 46%). 이웃마다 하던 cos/sin을 입자마다 한 번 → **1.16ms**. 옛 코드와 비트까지 같은 상태(지문 고정). 조절 그래프·계획(p95 0.03~0.04ms)은 병목이 아니라 손대지 않음(기각 이유) | unit |

## 거짓·위험 없음 확인
- "준비됨 = 적용됨"으로 표시하는 곳 없음(표에 ready·target·committed 따로).
- 다른 시계 숫자를 빼는 곳: 새 코드에는 없음. 기존 `route-runner`는 Date.now 차이로 3초 창을 씀(표시·중복 제거 용도, 시간차 측정 아님) — 남김, OPEN_ISSUES 기술 위험에 적음.

## Philosophy fit
넓힘: 사람이 "다음 반복에·검토 뒤에·지금" 적용을 고를 수 있는 바탕(아직 UI 없음), 실제 장치 값을 같은 작품에 꽂을 자리(원본 보존). 줄인 것 없음: 늦으면 몰래 다음으로 넘기지 않음, 비박자 작품에 박자 강제 없음(경계는 아무 초 간격), 최적화는 결과 동일 확인 뒤에만.
