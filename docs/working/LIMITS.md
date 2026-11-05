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
