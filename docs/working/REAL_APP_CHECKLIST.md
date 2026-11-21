# 실제 프로그램 확인 목록 (Windows · TD · Blender) — E5-REAL-APP-01

품질 감사 Q-09 / 패킷 5 대응(2026-11-05, Claude 작성). 지금까지의 시험은 **가짜 TD·Blender 위에서 진짜 스크립트를 돌린 것**까지다(`STATUS_REGISTRY.md`의 시험 등급 loopback). 그 시험은 이제 저장소·CI에 있다(`DEV_CHECKS.md` §5: fake-sdk·loopback) — 이 목록은 그것이 **못** 보는 것만 사람이 본다. 이 목록을 실제 프로그램에서 한 번 지나가면 등급이 **real-app**이 된다.
- 한 번에 다 하지 않아도 된다. 칸마다 **된다 / 안 된다 / 못 해 봄**만 적고, 안 되면 화면 사진이나 TD Textport · Blender 콘솔에 나온 글을 붙여 주면 Claude가 고친다.
- 원래 작품을 보호하기 위해: **새 전용 TD 프로젝트 · 새 Blender 장면**에서 한다(설치 스크립트는 `/cw_probe`가 이미 있으면 거부함).

## 0. 적어 둘 것
| 항목 | 값 |
|---|---|
| Windows 버전 | |
| TouchDesigner 버전(빌드 번호) | |
| Blender 버전 | |
| 앱 브랜치·커밋 | `claude/loop-c` · (패키지 만들 때 커밋) |

## 1. TouchDesigner 연결 (설치: `integrations/touchdesigner_setup.py`를 새 프로젝트 Textport에서 실행)
| # | 해 볼 것 | 기대 | 결과 |
|---|---|---|---|
| 1.1 | 설치 스크립트 실행 | Textport에 오류 없음, `/cw_probe` 생김 | |
| 1.2 | 앱을 켬 | 결과 화면이 "TouchDesigner 실제 화면 · 초당 N장" | |
| 1.3 | 앱 구조 → TouchDesigner 구조 | TD 네트워크가 보이고 OP마다 작은 그림 | |
| 1.4 | 앱에서 고정 값 하나 바꾸기 | TD에서 그 값이 바뀜 · 앱에 실패 표시 없음 | |
| 1.5 | 앱 실행 취소 | TD 값이 원래대로 | |
| 1.6 | **TD에서 같은 값을 손으로 바꾼 뒤** 앱에서 실행 취소 | 앱이 덮지 않고 "changed in TouchDesigner since the app saw it" 안내(Q-01) | |
| 1.7 | TD를 잠깐 멈추고(또는 끄고) 앱에서 값 바꾸기 | 3초 뒤 "결과 불명 … 성공으로 치지 않고 '확인 안 됨'으로 남겼어요"(Q-02) · TD를 다시 켜면 구조를 받아 정리 | |
| 1.8 | 라이브러리 외부 조각 꽂기(식이 든 조각) | 꽂기 전에 식 목록 확인 → 확인하면 `/cw_plugged`에만 생김 | |
| 1.9 | 여기서부터 다시(복사본) | `/cw_versions`에 복사본 · 원래 OP 그대로 | |
| 1.10 | 보낼 것 고르기에 "실제 소리 변조 지수" + 소리 켜기 | `/cw_probe/sound` CHOP 값이 소리 표시의 변조 지수와 함께 움직임 | |
| 1.11 | 구조 화면으로 가서 Mapper Amount를 0으로 | 소리가 순수한 음으로 · TD `sound` 0(구조 화면을 보는 동안에도) | |
| 1.13 | 식이 든 TD 조각(예: `absTime.seconds * 2`)과 내 스크립트를 부르는 식(예: `mod.x.y()`)이 든 조각을 꽂기 | 앞의 것은 식 그대로 움직임 · 뒤의 것은 그 순간 값으로 멈춰 있고 앱 알림에 "안전 목록 밖이라 … 값으로" · Textport에 오류 없음(Q-18) | **통과 2026-11-07 01:57 (Claude, 실제 TD 2025.33230)**: /cw_probe/look에 tx=`absTime.seconds * 2`, ty=`mod.cw_helper.f()`(시험용 text DAT) → 뜯기 → 꽂기 전 "실행되는 식 4개" 확인 창 → 꽂힌 것: tx는 EXPRESSION 그대로, ty는 CONSTANT 0.3 + 앱 알림 "식 1개(look.ty)는 안전 목록 밖이라 … 그때 값으로" · errors() 빈 값 · 실행 취소로 빠짐. 시험용 식·DAT는 되돌림 |
| 1.12 | 화면이 느려지는지 | 느리면 "결과 계산이 느려요" / TD 상태 줄에 "버림" 표시 | **부분 확인 2026-11-07 (Claude)**: 상태 줄 기준 TD 그림 초당 15장 → FPS-QUANT 고친 뒤 약 27장("보통·30장" 설정), Blender 9장(다리가 50ms마다 다시 그리기를 요청해 10장이 상한 — TASKS FPS-QUANT). 밤새 쓰는 동안 "느려요"·"버림" 표시는 못 봄. 느낌(버벅임)은 사람이 봐야 함 · 화면 메모리는 `tools/soak.mjs`로 400초 안 늘어남 |

## 2. Blender 연결 (설치: 새 장면에서 `integrations/blender_bridge.py` 실행)
| # | 해 볼 것 | 기대 | 결과 |
|---|---|---|---|
| 2.1 | 스크립트 실행 | 콘솔 오류 없음 | 됨 (2026-11-06) |
| 2.2 | 앱 결과 화면 | Blender 3D 뷰 그림이 보임(위아래 바름) | 그림은 뜸(고친 뒤) ✓ · 위아래 바름 ✓(2026-11-07 Claude 직접 확인) · 프레임 초당 3장 → 10장(2026-11-07 고침, Blender 최소화 때도 10장) · 화질 480폭 → 960폭(2026-11-07 고침, 실제 앱에서 또렷해짐 ✓, 초당 10장 유지) |
| 2.3 | 앱 Blender 구조에서 사용자 속성·모디파이어 값 바꾸기 | Blender에서 바뀜 · 실행 취소로 되돌아옴 | 바뀜 ✓ · 실행 취소로 안 돌아옴 ✗ (2026-11-06) → **고침 확인 ✓ (2026-11-07 Claude가 실제 앱에서: Subdivision Levels 0→2→실행 취소→0, cw_amount 0.505→0)**. 원인: 그림이 흐르는 동안 구조가 앱에 안 가서 앱이 옛 값을 보였음 + 옛 Blender가 포트를 쥐고 있어 새 Blender가 안 붙음 |
| 2.4 | Blender에서 같은 값을 손으로 바꾼 뒤 앱 실행 취소 | 덮지 않고 "changed in Blender since the app saw it" | 됨 (2026-11-06) |
| 2.5 | TD → Blender 잇기 만들기 | "Blender 구조에 보임"으로 바뀜(Q-22) | 처음엔 "보내는 중(적용 확인 전)"에서 안 풀리고 값이 안 닿음 ✗ · TD 범위/Blender 범위 값을 고치자 갑자기 적용됨(두 번 같은 일). Blender 쪽 수동 검증은 정상. 사용자 요구: **기본으로 다 적용되게**(ROUTE-SEEN) → **고침 확인 ✓ (2026-11-07 Claude 실제 앱: TD motion 상수 1 → 앱 재시작 뒤 손 안 대고 Subdivision Levels 1, "Blender 구조에 보임")**. 원인: TD는 값이 바뀔 때만 보내는데 다시 보내기가 TD 값이 올 때만 돌았음 + Blender 구조가 그림에 밀려 멈춤 |
| 2.6 | Blender를 껐다 켜고 스크립트 다시 실행 | 잇기 값이 다시 들어옴 | 잇기 줄은 그대로 남음 ✓ · 값은 확인 못 함: **시험 조건이 안 맞았음**(저장 안 하고 껐다 켜서 새 장면에 Subdivision이 없었음 — 받을 곳이 없으니 안 닿는 게 맞음). 다시 하려면 Blender 파일을 저장해 두거나 Subdivision을 다시 추가한 뒤 |
| 2.7 | Blender 화면 → TD 합성(COMBINE-01) | TD 결과에 Blender 그림이 합쳐져 앱에 보임 | 됨 ✓ (2026-11-07 Claude 직접 확인: TD 결과에 Blender 격자·큐브가 합쳐져 보이고 from_blender 단계 그림에 Blender 화면) |
| 2.8 | 2.7에서 TD의 `/cw_probe/from_blender` 보기 | Blender 화면과 **위아래가 같음**(거꾸로면 from_blender_callbacks의 `FLIP_ROWS = True` — 알려 주면 기본값을 바꿈) · 색이 Blender 화면과 비슷함(Q-08) | 위아래 같음 ✓ · 색 비슷함 ✓ (2026-11-07 Claude 직접 확인, 합성된 결과에서 큐브·카메라 위치 비교) |
| 2.9 | Blender 3D 화면 창 크기 바꾸기 | from_blender 그림 비율이 따라 바뀜, TD 멈추지 않음(Q-08) | 됨 ✓ (2026-11-07 Claude: 3D 화면을 Ctrl+Space로 크게 → from_blender 비율이 넓게 바뀌고 TD 단계 그림 계속 움직임) |
| 2.10 | TD → Blender 잇기를 켜고 TD 값을 계속 움직이기 | Blender가 따라오는 느낌이 전보다 빠름 · Blender가 버벅이지 않음(작업 관리자에서 Blender CPU가 잇기 켜기 전과 크게 다르지 않음) · Blender 시스템 콘솔에 오류 없음(Q-15) | |

## 2B. PK-02 Blender MCP 짓기 뒤 그림 복귀 (2026-11-09 추가 — 실행본 367fc09 이후 + 같은 커밋의 `integrations/blender_bridge.py`를 Blender에 다시 설치)
| # | 할 것 | 통과 기준 |
|---|---|---|
| B2-1 | Blender 켜고 앱 결과에 Blender 화면이 보이게 → 외부 연결 "뒤에서 짓기" → 시험 짓기 · Blender 장면(11-21부터 — 전에는 세계수 시험) | 짓기 줄에 "새 그림 들어옴(장 N→M)" · 결과 화면에 새 장면 |
| B2-2 | 짓기 동안 Blender 콘솔 | "picture paused … trying again" 이 나와도 뒤에 "works again" · 연결 끊김 없음 |
| B2-3 | 짓기 → 실행 취소 → 짓기 30번(MCP world tree 30회) | 매번 새 장 · 포트 사용 중/메모리 증가 없음(Blender 메모리 처음·끝 적기) |
| B2-4 | 장면 직접 바꾸기(Blender 위 장면 목록) | 새 장면 그림으로 바뀜 · 구조도 새 장면 |
| B2-5 | Blender 최소화 / 다른 창으로 가림 | 가림: 그림 계속 · 최소화: 빈 화면이면 "창이 가려지거나 최소화" 이유가 보이고 다시 보이면 돌아옴 |
| B2-6 | 짓기 중 Blender를 강제로 끄기(포트 끊기) | "연결이 끊겼어요" · Blender 다시 켜면 스스로 이어짐 |
| B2-7 | 무거운 Geometry Nodes(자람 값 크게) | 초당 장수·앱 안 지연 기록(상한 아님) |
| B2-8 | 그림이 오는 동안 File > Open으로 **다른 저장 파일**(사본) 열기 → 그다음 File > New | 결과 그림이 새 파일로(앱 다시 켜지 않음) · 구조가 새 파일 물체로 · 콘솔 "another file was opened … still serving" · 저장 파일에는 CW_Probe가 **생기지 않음**(New에는 생김) · 열기 전에 보낸 값 고치기는 "opened another file" 거절 |
| B2-9 | 짓기 없이 Blender 최소화 3초 이상 | 결과 화면 상태 줄에 네 상태(실행·연결·새 장·표시) + "최소화된 동안은 그림이 멈춰요" · 다시 띄우면 돌아오고 줄이 사라짐 · timerIdle이 0 px인지 까만 장인지 기록 |
| B2-10 | Blender 강제 종료 뒤 결과 화면 | "Blender 실행 모름(…구별하지 못해요)" — '꺼짐'이라 단정하지 않음 |

## 2C. 실제 PC 검증 2026-11-09 (REAL-APP-INSTALL-01, Claude가 agent-desktop + 화면 조작으로 — 사용자 외출 중) — 실행본 **295eff8**(전체 로컬 CI 통과 SHA)
설치·백업: 새 실행본은 `문서\Creative-Workstation\real-app-test-295eff8\`(공식 Electron 45.2.1, ZIP SHA-256 f536625f…). 시작 전에 옛 CW만 닫고 `backup-20261109-before\`에 userData.tar(설정·라이브러리, 캐시 뺌)·documents-core.tar(link-token·시작 .toe·Library·projects·max·max-rules·tree·renders)·ableton-cw-bridge(옛 amxd·js) + SHA256SUMS + RESTORE.txt. `mcp`·`mcp-trial`은 크기 때문에 백업 안 함(앱이 읽기만). 사용자 선택: 저장 안 한 옛 TD·Blender는 저장 없이 닫고 새 창에서.
| # | 확인 | 결과 | 근거 |
|---|---|---|---|
| W1 | ZIP 풀어 켜기 | ✅ | 부팅 기록 main-start→…→renderer-check(bridge true, root 1) · 첫 화면·글꼴 정상 |
| W2 | 실패 주입(사본 `fault copy with space` · 별도 프로필): 공백 경로 차가운 켜기 / 같은 프로필 다시 / 켠 뒤 강제 종료 → 다시 | ✅ ✅ ✅ | 세 경우 모두 부팅 단계 끝까지 · 잠금·프로필 안 망가짐. 단 "창이 막 만들어진 순간" 끊기는 시점을 못 맞춤 → **UNVERIFIED** |
| W3 | ui/index.html 없음 | ✅ | 멈춤 없이 이름 있는 오류 상자(ERR_FILE_NOT_FOUND + 고칠 곳) |
| W4 | mcp-hub.cjs 없음 | ❌ → 고침 ✅ | 보통 모드: 오류 상자 → 확인 → **프로세스 3개(main·gpu·network)가 창 없이 남음**(다음 켜기가 단일 실행 잠금에 막힘) · 진단 모드: 상자도 없이 남음. 고침 6e2bd92(시작 중 예외 = 기록 → 이유 상자 → 끝냄). 사본에 같은 고침을 넣어 실기기 재확인: 두 모드 모두 확인 뒤 프로세스 0개 |
| W5 | 실행 권한 거부(icacls, W5-ACL-01 승인 14:3x — 사본 폴더 exe만) | ✅ | 14:44 `fault copy with space\Creative Workstation.exe`에 현재 사용자 RX 거부 → 켜기: 운영체제가 "액세스가 거부되었습니다"로 거절 · 5초 뒤 그 사본의 프로세스 0개 · 부팅 기록 없음(앱이 시작조차 안 됨 = 앱 결함 아님) → 거부 지움 → **icacls 전후 같음(True)** → 다시 켜기 renderer-check까지 정상 → 끄기 뒤 프로세스 0개. 앱 안 '이름 있는 오류'는 운영체제가 먼저 막아 나올 자리가 없음(CI의 ACCESS_DENIED 판정과 같은 결과) |
| B-a | 새 다리 Blender(공장 장면, `--factory-startup --python` 새 실행본 다리) → 결과 화면 | ✅ | "Blender 실제 화면 · 초당 10장" |
| B-b (PK-06) | 결과 화면에서 큐브 누르기 | ✅ | "고른 것 · Blender Cube" · 읽기만 · 맞은 물체 Cube 면 4(원래 메시 면, 같은 장면) · 재질 Material 셰이더 노드 2개 "어느 노드인지 아직 몰라요" · 그 장 51ms 전·프레임 1·원근·맞은 자리 (1, -0.574, 0.601) — 큐브 앞면 x=1과 맞음 |
| B-c (PK-06) | 빈 바닥 누르기 | ✅ | "모름 · 그 자리에는 Blender 표면이 없어요" — 지어내지 않음 |
| B2-9 | Blender 최소화 5초 | ✅(그림 유지) | 최소화 중에도 초당 9장 실제 그림 · 멈춤 문구 안 나옴(나올 일이 없음) |
| B2-10 | Blender 강제 종료 | ✅ | "Blender 실행 (모름 — 꺼졌는지 다리만 멈췄는지 구별 못 해요)" · "기다리는 중 · 임시 MOCK" |
| B2-6 | 다시 켜면 스스로 이어짐 | ✅(앱이 보이면) | 다리: connected, 5798장 보냄, 실패 0 · 앱: Blender가 전체 화면으로 덮는 동안 화면이 10분 넘게 '기다리는 중'에 멈춤 → 앱을 앞으로 가져오자 곧 초당 10장. **결함: 가려진 창의 렌더러 타이머가 멈춤 → 그물·탭·잇기도 멈춤** → 고침 f1366d8(backgroundThrottling false) · 실기기 재확인 **UNVERIFIED**(다음 실행본) |
| B-q | Blender 종료 때 "Blender has stopped working" | 우리 탓 아님 | 옛 다리·새 다리·**다리 없는 공장 Blender**까지 모두 agent-desktop 닫기에서 같은 null 실행 예외(Python 프레임 없음) — Blender 5.2.2/닫는 방식 문제 |
| B2-1~4·7·8 | MCP 짓기 뒤 그림 복구·장면 바꾸기·무거운 GN·다른 파일 열기 | 못 해 봄 | 다음 |
| T-a | TD(시작 파일이 연 `Desktop\NewProject.1.toe`, 저장 안 함)에 새 다리를 메모리에서만 갈아 끼움(touchdesigner_refresh_bridge.py) | ✅ | "bridge code refreshed (50457 chars) and pick code (28168 chars)" · 결과 화면 = TD 합성(Blender 그림 합쳐짐) + 단계 띠 |
| T-b (PK-07) | TD 합성 그림에서 큐브 자리 누르기 | ✅ | 실제 사슬 out_picture ← combine(screen) ← turn·from_blender ← look · 몫 Blender 64% / noise 36%(재구성) · combine 관찰값 (0.62,0.51,0.68) = screen 식 1-(1-0.40)(1-0.38…) 손 계산과 맞음 · "하나로 못 정함" · "TD 답은 고른 장보다 86ms 뒤" |
| T-c (PK-07→06) | "Blender에서 이어 고르기" | ✅ | TD 점 → Blender Cube 면 4 — 최종 합성의 한 점에서 그것을 만든 Blender 물체까지 |
| L·M | Live·Max(PK-03 H1~H6) | 진행 중 | 테스트 장치 사본 `User Library\…\Creative Workstation\CW Bridge test 295eff8\`(옛 장치·js는 그대로, 백업 있음) |
| B2-1 | MCP 짓기(세계수 시험) — 실패 경로 | ✅ | "못 지었어요 · Blender MCP add-on is not enabled in this Blender" · 그 뒤에도 새 그림 들어옴(장 14112→14113) — 실패해도 그림 안 깨짐. 성공 경로는 공장 장면에 MCP 애드온이 꺼져 있어 **UNVERIFIED**(켜도 되는지 사용자에게 물음) |
| S-a (PK-08) | 소리 켜기 → 소리 고르기 | ❌ → 고침 | 소리는 남("실제 소리 · Audio FM · Carrier 220Hz · 변조 지수 1.37")인데 "아직 기록된 소리가 없어요". 원인: 탭·식 소리 처리기를 blob: URL로 올림 → 배포본 CSP(script-src 'self')가 막음(브라우저 시험은 CSP 없이 돌아 통과). 고침 5e7f06c(처리기를 앱 파일로 + 화면 시험도 같은 CSP) · 실기기 재확인은 다음 실행본 → **11-12 실행본 a7cd4a8에서 다시 실패**(원인이 하나 더: 처리기 주소가 file:///assets/… — WORKLET-FILE-BASE) → 고침 b644026 → **실제 Windows에서 됨 ✓**(11-12 07:36, UI만 바꾼 사본: 파형·스펙트로그램 · 구간 고르기 · 원인 · 뜯기) |
| TEAR-SEPARATE-01 (R2, 11-12) | 실제 Blender 5.2: 움직임 단계·빛 단계가 구조에 따로 → 뜯기 → 다른 물체에 꽂기 → Ctrl+Z · 움직임 원리 → 작품에 넣기 | ✅ (실행본 R2-6662a2c · 고친 판 aedc135) | 꽂힌 움직임의 숫자 대조는 안 함 · 읽기만 표시·긴 식 줄이기는 고친 판에서 다시 봄 |
| R3 AI-GROUP-ANY · EXT-LINK-ANY (11-12) | 실제 Windows: 고른 노드(Mapper) AI 조정 → 실제 Claude 답 적용 · 주고받을 값을 FM Index로 → Blender로 전송 | ✅ (실행본 R3-c1067e6) | "CW_Probe 실제 값 0.25" 확인 · 실시간 잇기 양방향은 실기기에서 안 눌러 봄 |
| R3 연속 시연 (11-12 20:2x) | 실제 Windows 한 번에: Blender 단계 뜯기 → 꽂기 → Ctrl+Z → 원리 → 작품에 넣기 → 도구 저장 → 마이크 노드(안 켬) → FM Index → Blender 전송 | ✅ (실행본 R3-034cf7d) | 결함 1개 찾음(마이크 줄이 Max 탭을 덮음 → 고침, Windows 재확인 안 함) · 고르기→원인·소리는 이번 흐름에 없음 |
| R3 EXT-TEAR-ANY Max (11-12) | 실제 Max 9 + 브리지 패치: Max 실제 구조 → scale+숫자 상자 뜯기 → "보관·비교만(꽂기는 아직)", 꽂기 단추 없음 | ✅ (실행본 R3-034cf7d) | 패치는 우리 브리지 패치뿐(사용자 패치 아님) |
| R3 EXT-TEAR-ANY Live | Live 장치 단계 뜯기 | **미검증** | 사용자 세트에 CW Bridge가 없어 Ableton 탭 없음 — 사용자 세트를 건드리지 않음 |
| R3 MIC-INPUT-01 실장치 | 마이크 켜기 → 숫자 움직임 → 끄기 · 권한 창 | **미검증** | 사용자 없이 마이크를 켜지 않음 |
| S-b | 소리 고르기 실제 출력·신호 분석·사람 청취 | 못 해 봄 | S-a 고친 실행본에서 |
| PK18-T1 | TD /cw_probe/amount 값 앱에서 0.55→0.7 → Ctrl+Z → Ctrl+Shift+Z (PK18-REAL-01 승인 14:3x) | ✅ | 셋 다 TD 구조에 그대로 반영(0.7→0.55→0.7) · "TouchDesigner가 적용했다고 답했어요". 작업 기록의 거래 3개 committed는 화면 글로만 봄(기록 파일 직접 확인 안 함) |
| PK18-T2 | 앱 0.8 → TD Textport에서 사람이 0.3 → 앱 Ctrl+Z | ✅ | TD 0.3 그대로(덮지 않음) · 앱 "그새 바뀌어 보내지 않았어요 … 앱이 본 0.8 → 지금 0.3 · 기록은 그대로예요" |
| PK18-T3 | TD Textport `time.sleep(15)`로 TD 멈춘 동안 앱에서 0.45 보냄 | ✅(앱 재시작 알림은 안 봄) | "결과 불명: 3초 안에 답하지 않았어요 … 확인 안 됨으로 남겼어요" → TD가 깨어나 0.45 적용 → 구조가 다시 오자 실행 취소 이름에서 "(적용 확인 안 됨)"이 사라짐(정리됨). 앱 껐다 켜면 한 번 알림은 미검증 |
| PK18-T6 | 값 0.61 Enter 두 번 빠르게 | ✅ | Ctrl+Z 한 번에 0.45로 돌아감 = 기록 하나(두 번 보내지 않음). 짓기 단추 두 번은 미검증 |
| PK18-T4 (1차, 18:04) | Blender '이 순간부터 다시 · 복사본으로' → Ctrl+Z | ❌→결함 찾음·고침 | 둘 다 "결과 불명: 3초 안에 답 없음"(앱은 정직하게 '적용 확인 안 됨'으로 남김 ✅). Blender 콘솔에서 추적: 다리 타이머가 13:01쯤부터 죽어 있었음(UDP 요청이 소켓에 쌓인 채 · 구조 멈춤 · 그림은 그리기 처리기로 계속). **원인:** 앱이 켠 Blender는 콘솔이 없어 `print(..., flush=True)`가 OSError(22) → `Breaker.ok()`의 한 줄이 틱마다 실패 → fails 3284까지 쌓임 → `0.5*2**(fails-1)` OverflowError → 마지막 지킴 밖 → Blender가 타이머 지움. 고침 4cf58fd(print 절대 안 던짐·ok 먼저 0·지수 상한) + 692f45f(tick 전체 지킴), python 142 통과. 시험 Blender에는 같은 고침을 콘솔에서 걸어 되살림(UDP 응답 확인 ✅). 고친 실행본으로 T4 다시 |
| PK18-T4 (2차) | 같은 것, 고친 다리로 | 미검증 | 되살린 뒤 '복사본으로'를 눌렀지만 Blender에 복사본이 안 생기고 앱 구조도 13:01 그대로 — 295eff8 실행본·옛 다리 조합에서 더 파지 않고 새 실행본·새 Blender로 다시 |
| PK18-T4 (3차, 11-13 새 실행본 R4-0a516dc · 새 공장 Blender 5.2) | '이 순간부터 다시 · 복사본으로' → Ctrl+Z | ✅ | "Blender가 적용했다고 답했어요" · 구조 6 → 11개(복사본) → Ctrl+Z 뒤 다시 6개(받은 시각 갱신). 남은 흠: 실행 취소 뒤에도 "복사본을 원래 옆에 만들었어요 … 실행 취소로 되돌리기" 글이 그대로 남음(구조·Blender는 되돌아감) — 안 고침 |
| PK18-T5 | 짓기 중 MCP 끊기 | 못 해 봄 | 다음 |
| 사고 2 | 18:05 Blender를 앞으로 가져오려 `open_application`을 써 **Blender 두 번째 인스턴스**가 켜짐(그 다리가 옛 Blender에 'handover' 요청을 보냄 — 옛 타이머가 이미 죽어 있어 처리 안 됨, 콘솔에서 읽어 버림) → 바꾼 것 없이 Ctrl+Q로 닫음. **TD·Blender는 open_application 금지 — agent-desktop 창 id로만** |
| 사고 | 14:47 TD를 앞으로 가져오려 `open_application`을 썼더니 **TD 두 번째 인스턴스가 시작 파일(CW_Start)로 켜짐** → 그 창만 File > Quit(저장 묻지 않음, 바꾼 것 없음)으로 닫음. 원본·시험 TD는 그대로. 앞으로 TD는 agent-desktop 창 id로만 앞으로 |
| Live 준비 | 빈 세트 트랙1에 CW Bridge test 295eff8, 트랙3에 Auto Filter(H1~H6 대상) · 앱 Ableton 연결 확인(템포 120) | 준비됨 | H1~H6은 `live-soak.cjs`가 든 새 실행본(b21b23f CI 중)으로 |

## 3. 앱만 (TD·Blender 없이도 됨)
| # | 해 볼 것 | 기대 | 결과 |
|---|---|---|---|
| 3.1 | 값을 바꾸고 저장하지 않은 채 앱을 강제로 닫고 다시 켬 | "지난번에 저장하지 않은 작업" → 이어서 하기 | |
| 3.2 | 실험 버전을 만들고 값 바꾼 뒤 3.1처럼 | 버전도 되살아남 | **통과 2026-11-07 01:59 (Claude, Windows 실행본 e005cd8)**: B 실험에서 Mapper Amount 0.6085 → 창 X로 닫기(강제 종료는 이 연결에서 못 함) → 다시 켜기 → 이어서 하기 → "버전 1개도 되살렸어요" · B 실험의 Amount 0.6085 그대로, A 원본 0.6. 참고: 되살리기 카드의 시각은 A(원본)가 마지막으로 바뀐 때(1:55)라 B만 바꿨으면 더 이르게 보임 |
| 3.3 | 라이브러리 → 파일로 내보내기 → 지우기 → 파일에서 가져오기 | 되살아남 | **통과 2026-11-07 03:06 (Claude, 실행본 5ef9a10 이후)**: 7개 내보내기(Windows 저장 창, `Downloads\cw-library-test-0305.json` 123KB — 시험 파일로 남겨 둠) → 사용자 항목을 건드리지 않으려고 오늘 밤 만든 시험 조각 1개만 지움 → 가져오기 → "1개 가져왔어요 · 이미 있는 것 6개 건너뜀", 지운 조각이 되살아남 |
| 3.4 | 소리 켜기 → 구조에서 소리 → 결과 연결 끊기 | 조용해지고 이유가 보임 | |
| 3.5 | 구조에서 노드 고르기 | Inspector에 "읽는 곳 · 결과까지" | 됨 ✓ (2026-11-07 Claude: Sensor/Noise 고르니 "읽는 곳 … 결과까지 Sensor/Noise → Mapper → Audio FM → Result") |

## 3A. Ableton Live · Max 9 (2026-11-08 추가 — 앱 판 85ccdfc 이후, Claude가 PC 화면으로 확인할 순서)
먼저: Live의 옛 CW Bridge 장치를 지우고 User Library → Presets → MIDI Effects → Max MIDI Effect → Creative Workstation → CW Bridge를 MIDI 트랙에 다시 넣기(장치 화면 클릭은 Claude가 못 함 — Max for Live 창이 앞에 와 화면이 막힘).
| # | 확인 | 기대 |
|---|---|---|
| L1 | Ableton 탭이 생기고 "다른 프로그램(none)" 알림이 더 안 뜸 | 새 장치(role live)로 붙음 |
| L2 | 작품 → Live 클립 · Arrangement 4마디(빈 자리 / 겹치는 자리) | 빈 자리에만 생김, 겹치면 이유와 거절 |
| L3 | 작품 소리 → 오디오 트랙 새 클립 | 문서/Creative-Workstation/renders에 WAV, Live에서 들림 |
| L4 | Live MIDI 드럼 클립 → 리듬 가져오기 → 3D Push 잇기 → 같은 리듬으로 새 클립 | 측정/해석/모름 글, 원래 클립 그대로, 새 클립 타이밍이 원래와 같음 |
| L5 | Live 노브 → 작품 입력 → 3D에 잇기 → Live에서 노브 돌리기 | 앱 목록 값이 따라오고 3D가 움직임, Live 끄면 "안 옴" |
| L6 | 최근 10초 기록 잡기 | 기록 노드, 다시 돌려도 같은 움직임 |
| M1 | Max: 숫자 → * 0.5 → mtof 같은 상자 사슬 → 우리 식으로 | 식 노드, Max 패치는 그대로 |
| M2 | 우리 식 → 새 Max 패치 창 | 새 창에 flonum → expr → flonum, 원래 패치 안 바뀜(닫을 때 저장 묻지 않아야 함 — 새 창은 저장 안 함 선택) |
| A1 | AI(Claude 구독 CLI): 버전 합치기 → "Claude에게 보정안 받기" | 새 버전이 생기고 원래 그대로 |

### 3A 결과 (2026-11-08 13:35~14:05 KST, Claude가 사용자 PC에서 agent-desktop·화면 조작으로 — 새 Live 세트, 실행본 0684141 + 아래 고친 [js])
| # | 결과 | 근거 |
|---|---|---|
| L1 | ✅ | 새 CW Bridge를 트랙 2에 넣자 Ableton 탭 생김, "다른 프로그램" 알림 없음 |
| L2 | ✅(고친 뒤) | 처음엔 Arrangement가 "watch needs 0..8 targets"로 실패 → **원인: Max 옛 [js](SpiderMonkey)는 모든 객체에 `watch()`가 있어 `cmd.watch`가 늘 참** → 자기 키만 보게 고침(cw_live.js·cw_max_patch.js, 시험이 같은 조건을 흉내 내어 옛 코드에서 실패 재현). 고친 뒤 1마디부터 새 클립(노트 33개) · 같은 자리 다시 → "overlaps … not overwritten" 거절 |
| L3 | ✅ 파일·클립 / ⏳ 귀로 듣기 미룸 | renders에 48kHz 8초 WAV, 오디오 트랙에 클립, Live가 분석(.asd). **WAV가 너무 셈(RMS 0.75)** → 렌더 볼륨을 화면과 같은 0.2로 고침(실행본에는 아직 안 들어감) |
| L4 | ✅ | 측정/해석/모름 글 · Live 리듬 노드 · 3D Push 잇기 · 같은 리듬 새 클립 → **Producer Pal로 두 클립 노트를 따로 읽어 박자 위치 32개 모두 같음**(길이·세기도 같고 높이만 3D에서) · 원래 클립 그대로. 두 번 누르면 "invalid project" 개발자 글 → "이미 이어져 있어요"로 고침 · 이름 "CW · CW ·" 겹침 고침 |
| L5 | ✅(노브 대신 Producer Pal로 값 바꿈) | Reverb Predelay → 작품 입력 → 3D Twist 잇기 → Live에서 값 바꾸자 앱 0.259 → 0.964 → 0.259 따라옴. Live가 바쁜 2초 동안 "안 옴" 잠깐. 값 글이 0.2589765787124634처럼 길게 보임(다듬기 남음). "Live 끄면 안 옴"은 시험 세트를 지키려고 안 함 |
| L6 | ✅ / 확인할 것 | 기록 노드 생김 "값 30개 · 6.8초 · 끊김 0번" — 10번/초면 약 68개여야 함 → **받는 빈도가 낮음(LIVE-INPUT-RATE)** |
| M1 | ✅(14:30 고친 뒤) | **원인(실제 Max 9.0에서 실험 패치로 확인): [js]·[v8] 둘 다 상자 글을 못 읽음**(`getboxattr('text')` = null, `boxtext` 없음). 옛 코드는 종류 이름 `*`만 보내 인자 없음 = Max 기본 0 → `x * 0`. 고친 뒤: 상자 글을 **저장된 .maxpat에서** 자리·종류로 맞춰 읽음 → `(440 * pow(2, ((x * 0.5) - 69) / 12))`. 저장 안 된 상자·저장 전 바뀜은 표시하고 **옮기기를 거절**(말없이 추측하지 않음). `*~`(times~)·`ezdac~` 같은 별칭·UI도 바르게 |
| M2 | ✅(14:37) | 원인: Max 9.0의 [js] `new Patcher`는 창을 못 띄움(visible이 false로 남음, 실험 패치로 확인). 고친 뒤: 앱이 `문서/Creative-Workstation/max-rules/`에 **새 .maxpat 파일**(덮지 않음)을 쓰고 운영체제로 엶 → 실제 Max에 새 창 `…Max_계산_0_5_mtof…` · 입력 60 → **46.2493**(우리 식과 같은 값) · 원래 패치 그대로 |
| A1 | ⏸ | PD-11 전 멈춤 요청으로 이번엔 안 함 |
- 함께 본 것: Max 콘솔에 **"연결됨(7424)"이 수십 번 되풀이(MAX-RECONNECT-STORM)** — 같은 브리지 창이 세 개 열려 서로 다투던 흔적일 수 있음. 다시 보기.

### 3A-PK03. Live 쓰기 멈춤(LIVE-HANG) 다시 보기 (2026-11-09 추가 — 새 `cw_live.js`를 CW Bridge.amxd 옆에 두고, **새 빈 시험 세트**·트랙 2·장치 하나만)
| # | 할 것 | 통과 기준 |
|---|---|---|
| H1 | 구조에서 Live 보내기 노드를 직접 만들어(받는 노브와 다른 노브) 2번/초 10분 | Live 응답 있음 · 앱 `abletonLiveWrites stats`의 maxTickMs·snapshots 적기 |
| H2 | 4번/초 → 10번/초 각 10분(시험 조건 — 영구 상한 아님) | 멈춤 0 · forcedSnapshots 0 |
| H3 | 같은 노브를 받기·보내기 둘 다(예전 두 번 멈춤) | 멈춤 0 — 멈추면 maxTickMs와 함께 기록, 같은 노브 금지는 그대로 |
| H4 | 쓰는 중 그 노브를 사람이 MIDI 컨트롤러·자동화로 같이 움직임 | 멈춤 0 · 멈춘 뒤 restore가 사람 값을 덮지 않음 |
| H5 | 그물 멈추기 | 우리가 넣은 값만 원래대로(사람이 바꾼 값은 그대로) · 원래 세트 파일 안 바뀜 |
| H6 | 쓰는 중 앱 끄기 | Live에 늦은 값이 안 들어감(쓰기 끔) |
통과하면 `app/src/loop/mesh.ts` `LIVE_WRITE_SAFE`를 켜는 결정을 사용자에게(그 전에는 끈 채).
- **시험 도구(총괄 2026-11-09 14:3x):** 포장본은 원격 디버깅을 거절하고 그물의 Live 쓰기는 꺼져 있어 H1~H4·H6의 "N번/초 계속 쓰기"를 화면으로 못 만든다 → `desktop/live-soak.cjs`: 환경 변수 `CW_LIVE_SOAK={"path":"/live/t<트랙>/d<장치>","par":"p<번호>","hz":2,"minutes":10,"label":"H1"}`가 있을 때만 main이 같은 Live 다리(abletonSet·trace id)로 값을 보내고 5초마다 답을 기다리는 stats로 Live 응답 시간을 잰다(4초 넘으면 '답 없음'). 기록 = `문서\Creative-Workstation\live-soak\<label>-<시각>.jsonl`(새 파일). **앱 그물 경로(LIVE_MIN_MS·1% 거르기·그물 판 거절 글·MESH-RESTORE 알림)는 이 도구로 시험되지 않음** — 그 칸은 따로 적는다. 제품 기본값·LIVE_WRITE_SAFE는 그대로.

## 4. 결과를 남기는 곳
GitHub Issue #7에 이 표를 복사해 결과 칸만 채우면 된다. Claude가 `STATUS_REGISTRY.md` 시험 등급을 real-app으로 올리고, 안 된 칸을 고친다.
