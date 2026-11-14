# 크기·개수 상한 목록 (LIMITS) — 왜 있고, 넘으면 어떻게 되고, 언제 바꾸나

품질 감사 Q-29 대응(2026-11-05, Claude 작성). 모든 상한은 **지금 구현의 안전·성능을 위한 임시 값(ASSUMPTION)**이며 창작의 영구 한계가 아니다. 상한에 닿으면 **말없이 자르지 않고** 알리는 것이 원칙(아래 "넘으면" 칸).

## 작품·라이브러리 (이 컴퓨터 저장소 localStorage, 보통 창당 5~10MB)
| 상한 | 값 | 위치 | 이유 | 넘으면 | 바꿀 조건 |
|---|---|---|---|---|---|
| 작품 파일 크기 | 2 MiB | `model/session.ts` MAX_PROJECT_BYTES | 손상·악성 파일로 앱이 멈추지 않게 | 열기 거절 + 이유 | 큰 자산을 파일 밖(자산 저장소)으로 뺄 때 |
| 작품 JSON 깊이 | 64 | `model/session.ts` | 깊은 중첩으로 인한 멈춤 방지 | 열기 거절 | 거의 바꿀 필요 없음 |
| 라이브러리 잡은 것 | 200개 | `loop/library.ts` MAX_ITEMS | localStorage 크기 | 잡기 거절 + "지우고 다시" · 읽을 때 넘은 것은 원래 기록을 `cw.library.v1.unreadable`에 보관하고 경고(Q-05) | Q-05 근본: 데이터베이스 + 자산 저장소(파일 기반) |
| 라이브러리 외부 조각 | 200개 | 같음 | 같음 | 같음 | 같음 |
| 이름 / 태그 / 태그 수 | 120자 / 40자 / 16개 | `loop/library.ts` | 화면·저장 크기 | 이름·폴더 입력 칸은 그 길이에서 더 칠 수 없음 · 태그를 줄이면 "넘는 것은 줄였어요" 알림 | 필요 시 |
| 외부 조각 OP 수 | 120 | `loop/external-fragment.ts` MAX_EXTERNAL_OPS | 한 번 뜯기의 저장 크기 | 뜯기 거절 + 이유 | 자산 저장소 |
| 조각 썸네일 | 64 KiB(글자) | 같음 MAX_THUMB_CHARS | 저장 크기 | 썸네일만 빼고 저장 · 조각의 "담긴 것 · 안 담긴 것"에 "작은 그림 없음" 표시 | 자산 저장소 |
| 라이브러리 가져오기 파일 | 16MB | `loop/library.ts` MAX_LIBRARY_FILE_CHARS | 잘못된 파일로 멈춤 방지 | 거절 + 이유 | 자산 저장소 |
| 자동 저장 버전 | 32개 | `app/recovery.ts` MAX_SAVED_VERSIONS | localStorage 크기 | 최근 32개만 + 알림 | 자산 저장소(Q-05 근본) |
| 자동 저장 | 작품 1개 + 직전 작업 1개 | `app/recovery.ts` | 한 컴퓨터·한 창 기준 | 저장 실패하면 경고(파일로 저장 권함) | 여러 창·여러 작품 복구가 필요할 때 |

## 외부 연결 (같은 컴퓨터 127.0.0.1만)
| 상한 | 값 | 위치 | 이유 | 넘으면 | 바꿀 조건 |
|---|---|---|---|---|---|
| 잇기(TD→Blender 등) 수 | 8 | `model/links.ts` MAX_LINK_ROUTES, `loop/routes.ts` | 앱 중계의 프레임당 작업량 | 더하기 거절 | 중계를 앱 밖(빠른 길)으로 옮길 때(Q-15) |
| 곡선 점 / 부드럽게 | 8 / 5 | `model/links.ts` | 편집 화면 단순성 | 더하기 거절 | Mapping 펼침 다음 단계 |
| 그림 한 장(TD JPEG) | 4 MiB | `desktop/connections.cjs` maxFrameBytes | 메모리 폭주 방지 | 그 프레임 버림 + 연결 끊고 다시 기다림 | 고해상도 필요 시(Q-23 측정 뒤) |
| 구조 스냅샷 | 2 MiB | 같음 maxStructureBytes | 같음 | 그 스냅샷 버림 | 큰 TD 네트워크 실제 측정 뒤 |
| Blender → TD 원본 그림 | 1280×1280 RGBA | `integrations/touchdesigner_setup.py` _BLENDER_MAX | 복사 비용 | 그 프레임 버림 | GPU 공유 경로(Q-08/Q-23) |
| 앱 → 프로그램 명령 / 답 | 명령 크기 상한 · 답 4 KiB | `desktop/connections.cjs` | 잘못된 입력 방지 | 명령은 보내기 전 거절, 답은 버림(결과 불명) | 필요 시 |
| 답 기다리기 | 3초 | `PICTURE.ackWaitMs` | 사람이 기다릴 수 있는 시간 | "결과 불명"(기록은 확인 안 됨으로, 다음 구조에서 맞춰 봄) | 실제 앱에서 느리면 |
| 화면 버림·지연 표시 기준 | 버림 1장 이상 / p95 50ms | `app/src/app/external-picture.tsx` | 문제일 때만 알림 | 상태 줄에 표시 | 사용자 피드백 |
| 결과 바퀴 느림 기준 | p95 50ms 또는 최근 300바퀴 중 10개 | `app/src/loop/frame-times.ts` | 소리·TD 값이 늦어지는 때 | "결과 계산이 느려요" | 사용자 피드백 |
| TD 화면 초당 장수 | 30 | `touchdesigner_setup.py` MAX_FPS | CPU·네트워크 | 그 이상은 건너뜀 | 화면 품질 선택(낮음/보통/높음) |
| Blender 패킷 | 8 KiB · 한 번에 16개 | `integrations/blender_bridge.py` | Blender 화면 멈춤 방지 | 남은 것은 다음 틱 | 필요 시 |
| TD/Blender 잇기 UDP 패킷 | 256 B | `desktop/connections.cjs` | 짧은 값만 | 버림 | 필요 시 |
| TD 순간 기록 | 300개 | `loop/td-structure.ts` MAX_MOMENTS | 메모리 | 오래된 것부터 빠짐(타임라인에 보임) | 기록 예산 설계(Issue #40 확정 결정) |
| TD로 보내는 실제 소리 변조 지수 | 0~20 | `desktop/connections.cjs` SIGNAL_CHANNELS · TD LIMITS | 소리 엔진 상한(MAX_INDEX)과 같음 | 데스크톱 거절 · TD 무시 | 소리 상한이 바뀔 때 |
| 꽂은 움직임 배율 | 16 | `desktop/connections.cjs` MOTION_MAX | TD 값 폭주 방지 | 잘라서 보냄 | 필요 시 |

## 매체 다리 계약 — Blender → 데스크톱 → TD 그림 (Q-08, 2026-11-06)
지금 실제로 있는 **한 길**(COMBINE-01)의 규약을 한곳에 적었다. 새 엔진·새 틀이 아니라 이미 도는 것을 드러낸 것이다. 범용 다리(소리·센서·이벤트·임의 방향)는 아직 아니다(아래 "아직").
| 항목 | 지금 규약 | 어디서 지키나 | 시험(등급) |
|---|---|---|---|
| 틀 | Blender→데스크톱 `CWR1`, 데스크톱→TD `CWB1` + uint32 길이 + uint16 폭·높이(빅엔디언) + 점들 | `blender_bridge.py` send_frame · `connections.cjs` forwardBlenderToTd · `touchdesigner_setup.py` _read_commands | loopback "Blender→TD" |
| 점 형식 | RGBA 8비트 4채널, 빈틈 없이(줄 끝 채움 없음). 길이 = 4 + 폭×높이×4가 아니면 버림 | 세 곳 모두 길이 확인 | fake-sdk BlenderPicture · loopback |
| 크기 | 16..1280 × 16..1280. 폭 480 고정, 높이는 Blender 3D 화면 비율. 화면 크기가 바뀌면 **다음 그림부터** 새 크기 | Blender capture · 데스크톱 FrameParser · TD _apply_blender_picture | loopback(270 → 480 높이) |
| 줄 방향 | 아래 줄부터(Blender GPU 읽기 그대로). TD도 아래 줄부터라고 **가정**해 그대로 복사(`FLIP_ROWS = False`, ASSUMPTION). 뒤집혀 보이면 TD의 from_blender_callbacks에서 True | `touchdesigner_setup.py` | 우리 쪽 줄 순서 보존만 fake-sdk·loopback. **진짜 방향은 real-app 2.7** |
| 색 | Blender 3D 화면을 색 관리 켠 채(`draw_view3d` 7번째 인자 True) 그린 표시용 색(보통 sRGB). TD는 받은 8비트 그대로. 선형 색·HDR 아님 | `blender_bridge.py` capture | 미확인 — real-app |
| 투명(alpha) | Blender가 준 값 그대로 넘김. TD에서는 composite `screen`으로 합치므로 alpha는 합성에 쓰이지 않음 | `touchdesigner_setup.py` combine | 넘김만 시험(255 유지) |
| 시간 | 그림에 **시각·번호 없음**. "가장 새 것이 이긴다"만 약속. Blender 초당 15장(PICTURE_FPS) | — | 없음(아래 "아직") |
| 밀림(backpressure) | 세 곳 모두 "가장 새 것만": Blender는 앞 것이 덜 나갔으면 이번 것 안 그림 · 데스크톱은 TD 쪽 소켓에 남은 게 있으면 버리고 `dropped`+1 · TD는 한 번에 여러 장 와 있으면 마지막 것만 쿡 | `ready()` · `sendLatest` · `newest_picture` | fake-sdk(TD 마지막 것만) · loopback(sent 증가) |
| 버퍼 수명 | 그림마다 새 바이트. TD는 from_blender에 마지막 좋은 그림 하나를 저장(`cw_frame`)해 두고 쿡할 때 복사. 틀린 그림은 저장을 바꾸지 않음 | `_apply_blender_picture` | fake-sdk |
| 끄기 | 앱의 "Blender → TD" 끄기 = 데스크톱이 넘기지 않음(Blender 화면은 앱에 계속 보임) | `blenderToTd({on})` | loopback |
| 실패 | 틀린 길이·크기 → 그 그림만 버림(마지막 좋은 그림 유지) · 한도 넘는 길이 선언 → 틀이 깨진 것으로 보고 연결 끊고 다시 기다림 · Blender 쪽 오류 → 그 Blender에서 그림만 끄고 한 번 알림 · 연결 끊김 → Blender가 1초마다 다시 붙음 | 세 곳 | fake-sdk · loopback(다시 연결) |
| 지연 예산 | 정하지 않음(측정 전). 지연 표시는 TD 화면 기준(p95 50ms)뿐 | — | 없음 — Q-15/Q-23 |

**아직(이 계약이 약속하지 않는 것):** 그림 시각·번호(늦은 그림과 버린 그림을 구분하려면 필요 — 틀을 바꾸는 일이라 Windows 실제 시험 뒤에) · GPU 공유(복사 없음) · 소리·센서·이벤트 다리 · TD→Blender 그림 · 사용자 임의 TD 파일에서 받는 곳 고르기 · 진짜 방향·색 확인(real-app 2.7).

## 지연 예산 — TD 값 → Blender 잇기 (Q-15 · LAT-01 첫 조각, 2026-11-06)
LAT-01 D(승인 DL-070)는 **추정·측정·더해진 기다림을 따로 밝히라**고 한다. 그래서 칸마다 근거 등급을 적었다: **코드로 셈**(상수에서 나온 최대치, 재지 않음) · **loopback 측정**(가짜 프로그램 위 진짜 스크립트, 이 컴퓨터) · **미확인**(진짜 TD·Blender에서만 알 수 있음). 물리 출력(화면 빛)까지의 지연은 재지 않았다.
| 구간 | 지금 | 근거 | 바꿀 수 있는 곳 |
|---|---|---|---|
| TD 채널 값 바뀜 → TD가 보냄 | 다음 TD 프레임 끝(60fps면 최대 약 17ms). 그 프레임에 앞 그림이 덜 나갔으면 한 프레임 더 | 코드로 셈 · 진짜 TD 미확인 | `touchdesigner_setup.py` onFrameEnd(값이 그림 뒤에 줄 섬) |
| TD → 데스크톱 → 앱 화면(잇기 계산: 범위·곡선·똑같이↔새롭게·부드럽게) → 데스크톱 | 같은 컴퓨터 TCP + Electron IPC 두 번. 앱이 바쁘면 늘어남 | 미측정 | 잇기를 앱 밖(데스크톱)으로 옮기는 빠른 길 — 같은 계산을 두 곳에 두지 않는 방법이 정해진 뒤(아래 "아직") |
| 데스크톱 → Blender가 적용 | 값이 계속 흐르는 동안 **10ms마다** 확인(전에는 50ms). 조용하다 처음 온 값은 최대 50ms | **loopback 측정**(값 40개, 60/s, 3번): 지금 p50 6~7ms · p95 11~27ms / 전 p50 25~28ms · p95 48~49ms. 진짜 Blender 타이머 정밀도·CPU는 미확인(확인 목록 2.10) | `blender_bridge.py` FAST_TICK_SECONDS · FAST_FOR_SECONDS |
| 사람 눈에 보임(Blender 화면 → 앱) | Blender 다시 그리기 요청 50ms마다 + 그림 초당 15장(PICTURE_FPS) → 최대 약 67ms 더 | 코드로 셈 | PICTURE_FPS(그림 크기·복사 비용과 맞바꿈) |
| 밀림 | 흐르는 값은 답 없이 보냄(빠른 길). Blender는 한 번 확인에 온 것을 차례로 다 적용하고 마지막 값이 남음 · TD 그림은 가장 새 것만 | 코드 · fake-sdk | — |

**아직:** 값에 시각이 없다(그래서 "늦은 값"을 화면에 표시 못 함 — RT-01 D의 timestamped 빠른 길은 틀을 바꾸는 일이라 Windows 시험 뒤) · 잇기 중계가 앱 화면(React) 안에 있음 · 실제 장치·물리 출력 측정(LAT-01 C)은 없음 · 지연을 앱에서 사람에게 보여 주기(잇기마다 "지금 얼마나 늦나")는 시각이 생긴 뒤.

## 소리 (Web Audio, REAL-AUDIO-01)
| 상한 | 값 | 위치 | 이유 | 넘으면 |
|---|---|---|---|---|
| 음량 | 0.5 + 리미터 | `app/audio-engine.ts` MAX_VOLUME | 귀·스피커 보호 | 더 커지지 않음 |
| 동시 소리 | 8 | `loop/fm.ts` MAX_VOICES | CPU | 9번째부터 소리 안 남 + 소리 표시에 "N개는 목소리 상한 넘어 안 냄" |
| 변조 지수 / 깊이 | 20 / 8000 Hz | `loop/fm.ts` | 귀 보호·앨리어싱 | 잘라서 냄 |

## 원칙
- 새 상한을 만들면 이 표에 한 줄 더한다(이유·넘으면·바꿀 조건).
- "넘으면"이 "말없이 자름"이면 고칠 대상이다.
- 상한을 높이는 것은 사용자 승인 대상이 아니다(되돌리기 쉬움). 단, 저장 형식을 바꾸는 큰 변경(데이터베이스·자산 저장소)은 설계 제안 → 승인.
