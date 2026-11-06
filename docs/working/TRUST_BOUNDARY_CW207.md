# 신뢰 경계 표 (CW-207, 감사 Q-18 나머지)

작성: Claude, 2026-11-07, 기준 `claude/loop-d` 9ed4b230 코드 읽기 + 시험. 상태: **표 = 사실(코드·시험 근거), 제안 = PROVISIONAL(승인 전)**.

| 경계 | 지금 지키는 것 | 근거 | 남은 위험 | 판정 |
|---|---|---|---|---|
| 화면(렌더러) → 컴퓨터 | sandbox · contextIsolation · nodeIntegration 끔 · 새 창·이동·webview 막음 · 권한 요청 모두 거절 · 네트워크는 앱 폴더 안 파일·blob·data만 · CSP(connect-src 'none') | `desktop/main.cjs` 13~66행, `tools/package-windows.sh` CSP 검사 | — | 양호 |
| 화면 → 데스크톱 기능(IPC) | 정해진 20개 이름만 · 그 창·맨 위 틀·시작 파일에서 온 것만(`assertTrustedFrame`) · 모양 검사(`exactKeys` 등) | main.cjs 70~84행 · **새 시험 `desktop/trust.test.cjs`**: 20개 모두 엉뚱한 값 18종 → 모양 오류나 상태, 2초 안, 전역 안 더럽힘 | 시험은 "연결 안 됨" 상태에서 — 연결된 뒤 모양 검사는 기존 `connections.test.cjs`가 확인 | 양호 |
| TD 안 식 실행 | 안전 목록(Python ast) 밖은 값으로 + 알림(TD-EXPR-Q) | EXPR-SAFE-01(fake-sdk·loopback, real-app 1.13 자가 확인) | 진짜 TD 문법 차이 | 양호(자가 확인) |
| 받는 데이터 크기 | 그림 4MB · 구조 2MB · 작은 그림 512KB · 날 그림 1280² · 답 4KB · 보내는 명령 256KB, 넘으면 연결 끊음 | `PICTURE` 상수 · FrameParser 시험 | — | 양호 |
| **이 컴퓨터의 다른 프로그램 → 데스크톱 포트(7421 등)** | 127.0.0.1만 받음 | `connections.cjs` 750~767행 | **인증 없음.** 이 컴퓨터의 아무 프로그램이 먼저(또는 나중에) 붙으면 **원래 TD 연결을 끊고 자리를 차지**함(`if (client) client.destroy()`): 가짜 구조·그림을 보이고, 사람이 고친 값·꽂은 조각(식 포함)을 받아 감 | **열린 위험** |
| 라이브러리·작품 파일 | 엄격한 모양 검사, 그림은 `data:image/jpeg`만, 큰 파일 거절 | CW-202·CW-205 시험 | — | 양호 |

## 제안 (승인 필요 — 바로 하지 않음)
**PORT-TOKEN-Q**: 데스크톱이 켤 때마다 임의 비밀 값을 만들어 사용자 폴더의 작은 파일에 두고, TD·Blender 시작 스크립트가 그 값을 읽어 처음 붙을 때 보내게 할까? 값이 틀린 연결은 받지 않고, 이미 있는 연결을 끊지도 않는다.
- 얻는 것: 다른 프로그램이 연결을 가로채지 못함.
- 드는 것: TD·Blender 스크립트를 바꿔야 하고(시작 파일 다시 설치), **실제 TD·Blender에서 다시 확인**해야 함(real-app). 파일 하나를 사용자 폴더에 씀.
- 권장: 예, 다만 Windows 실제 확인(P1) 묶음과 함께 — 따로 하면 사용자가 두 번 다시 설치해야 함.
