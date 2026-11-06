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
| 1.13 | 식이 든 TD 조각(예: `absTime.seconds * 2`)과 내 스크립트를 부르는 식(예: `mod.x.y()`)이 든 조각을 꽂기 | 앞의 것은 식 그대로 움직임 · 뒤의 것은 그 순간 값으로 멈춰 있고 앱 알림에 "안전 목록 밖이라 … 값으로" · Textport에 오류 없음(Q-18) | |
| 1.12 | 화면이 느려지는지 | 느리면 "결과 계산이 느려요" / TD 상태 줄에 "버림" 표시 | |

## 2. Blender 연결 (설치: 새 장면에서 `integrations/blender_bridge.py` 실행)
| # | 해 볼 것 | 기대 | 결과 |
|---|---|---|---|
| 2.1 | 스크립트 실행 | 콘솔 오류 없음 | |
| 2.2 | 앱 결과 화면 | Blender 3D 뷰 그림이 보임(위아래 바름) | |
| 2.3 | 앱 Blender 구조에서 사용자 속성·모디파이어 값 바꾸기 | Blender에서 바뀜 · 실행 취소로 되돌아옴 | |
| 2.4 | Blender에서 같은 값을 손으로 바꾼 뒤 앱 실행 취소 | 덮지 않고 "changed in Blender since the app saw it" | |
| 2.5 | TD → Blender 잇기 만들기 | "Blender 구조에 보임"으로 바뀜(Q-22) | |
| 2.6 | Blender를 껐다 켜고 스크립트 다시 실행 | 잇기 값이 다시 들어옴 | |
| 2.7 | Blender 화면 → TD 합성(COMBINE-01) | TD 결과에 Blender 그림이 합쳐져 앱에 보임 | |
| 2.8 | 2.7에서 TD의 `/cw_probe/from_blender` 보기 | Blender 화면과 **위아래가 같음**(거꾸로면 from_blender_callbacks의 `FLIP_ROWS = True` — 알려 주면 기본값을 바꿈) · 색이 Blender 화면과 비슷함(Q-08) | |
| 2.9 | Blender 3D 화면 창 크기 바꾸기 | from_blender 그림 비율이 따라 바뀜, TD 멈추지 않음(Q-08) | |
| 2.10 | TD → Blender 잇기를 켜고 TD 값을 계속 움직이기 | Blender가 따라오는 느낌이 전보다 빠름 · Blender가 버벅이지 않음(작업 관리자에서 Blender CPU가 잇기 켜기 전과 크게 다르지 않음) · Blender 시스템 콘솔에 오류 없음(Q-15) | |

## 3. 앱만 (TD·Blender 없이도 됨)
| # | 해 볼 것 | 기대 | 결과 |
|---|---|---|---|
| 3.1 | 값을 바꾸고 저장하지 않은 채 앱을 강제로 닫고 다시 켬 | "지난번에 저장하지 않은 작업" → 이어서 하기 | |
| 3.2 | 실험 버전을 만들고 값 바꾼 뒤 3.1처럼 | 버전도 되살아남 | |
| 3.3 | 라이브러리 → 파일로 내보내기 → 지우기 → 파일에서 가져오기 | 되살아남 | |
| 3.4 | 소리 켜기 → 구조에서 소리 → 결과 연결 끊기 | 조용해지고 이유가 보임 | |
| 3.5 | 구조에서 노드 고르기 | Inspector에 "읽는 곳 · 결과까지" | |

## 4. 결과를 남기는 곳
GitHub Issue #7에 이 표를 복사해 결과 칸만 채우면 된다. Claude가 `STATUS_REGISTRY.md` 시험 등급을 real-app으로 올리고, 안 된 칸을 고친다.
