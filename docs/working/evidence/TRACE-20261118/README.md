# TRACE-01 — 결과에서 원인 구조 추적(내장 Blender · 음악 잇기 · 식 그림 레이어)

고른 3D 물체에서 실제 구조(모디파이어 차례·가리키는 물체·Geometry Nodes 그룹·재질·부모·인스턴스)와 음악 잇기까지 한 사슬로 보이고, 줄마다 근거 등급을 자동으로 붙인다.
원인 하나를 잠시 끄면(사이드카가 한 요청 안에서 끄고 재고 되돌림) 3D 대표 값·뷰포트 그림·소리의 차이가 한 번에 나온다. 작품은 바뀌지 않는다.

- **확정(구조)**: Blender 데이터·작품 잇기에서 직접 읽은 연결.
- **측정**: 실제로 평가했거나 꺼 보고 잰 것. "변화 없음"도 측정이다.
- **추정**: 이름·개수·같이 움직임만으로 짐작한 것. 원인이라고 하지 않는다.

## 재현

```sh
# 진짜 Blender(bpy 모듈)로 장면 다섯을 그 자리에서 만들고 재서 JSON으로(있는 파일은 덮어쓰지 않음)
node docs/working/evidence/TRACE-20261118/measure.mjs /tmp/trace-measurements.json
# 사이드카 trace 요청 시험(진짜 Blender)
python3 -m unittest integrations/tests/test_blender_trace.py
# 묶인 앱(Linux Electron) + 진짜 Blender + 같은 음악 엔진 — 화면 길
cd app && CW_ELECTRON_LINUX_DIR=<electron> CW_BLENDER_SIDECAR=<bpy python> xvfb-run -a npx playwright test -c playwright.blend-real.config.ts -g TRACE-01
```

장면은 `app/e2e/assets/blend/make_trace_scenes.py`가 만든다(가림 · 컬렉션 인스턴스 · GN 인스턴스 두 가지 · GN 없는 모디파이어 더미 · 두 겹 GN). 정답표는 설계로 정했다: 가려진 물체를 겨누면 가린 물체가 정답이다.

## 잰 것

| 항목 | 값 | 파일 |
|---|---|---|
| 고르기 정답표(장면 5 · 카메라 11 · 원근·직교) | Blender 광선 24/24 · 앱 뷰포트 계산 24/24 · 묶인 앱 화면에서 누름 24/24 | `measurements.json` `totals` · `e2e-real.json` `picks` |
| 물체 구조 줄 | 모디파이어 차례, Array가 가리키는 물체, 재질, 부모 두 단계, 메시 데이터 공유, 컬렉션 인스턴스, 안쪽 그룹까지 | `measurements.json` `scenes.*.objectsTraced` |
| 꺼 보기 | 후보 30개를 실제로 끄고 잼 · 매번 장면이 처음과 같음 · 장면 파일 지문 그대로 | `totals.ablatedCandidates` · `restoredAfterEveryAblation` · `filesUnchanged` |
| 등급(꺼 본 뒤) | 확정 14 · 측정 32 · 추정 3 | `totals.chainGradesAfterAblation` |
| 예제 작품에서 원인 하나(LeafGrow 노드) 끄기 | 면적 1.621 → 40.513 · 뷰포트 칸 19.8% 달라짐 · FM 지수 5.109 → 12.000 · 한 마디 소리 차이 RMS 0.0946 | `e2e-real.json` `cross` |
| 예제 작품 전부 꺼 보기 | 22줄 측정(바뀜 19 · 변화 없음 3) · 0.97초 · 메시 지문·편집 기록 그대로 | `e2e-real.json` |
| 식 그림 레이어 기여 | 바탕 100%·색 차이 38.0% · 더하기 레이어 100%·7.2% · 불투명도 0 레이어 0% | `measurements.json` `pictureLayers` |

## 한계

- Object Info 기본(모양만 가져옴)으로 찍은 인스턴스는 Blender 평가가 원본 물체를 알려 주지 않는다. 그 경우 고른 결과에 원본이 비고, 가리키는 물체는 구조 줄로, "그 물체의 모양일 가능성"은 추정 줄로만 나온다. 'As Instance'와 컬렉션 인스턴스는 원본이 측정으로 나온다.
- 꺼 보기 후보는 그 모디파이어의 맨 위 그룹의 입력·노드·연결이다. 안쪽 그룹은 그룹 노드 하나로 끈다. GN이 아닌 모디파이어(Array 등)와 재질은 구조 줄만 있고 꺼 보지 않는다. 재질 노드를 꺼도 메시는 그대로라 "변화 없음"으로 나온다(색은 재지 않는다).
- "변화 없음"은 지금 값에서의 측정이다. 입력 값이 기본값과 같으면 그 연결을 꺼도 그대로다.
- 뷰포트의 원근 시점 고르기는 화면에서 깊이를 보간한다. 카메라에 걸친(뒤로 넘어가는) 면은 자르지 않고 버린다. 정답표 24개에서는 Blender 광선과 같았다.
- 같이 움직임(관찰) 줄은 다섯 장면에서 한 번도 나오지 않았다. 계산은 단위 시험으로만 확인했다.
- 소리 차이는 내보내기와 같은 엔진으로 한 마디를 그려 비교한 값이다. 스피커 출력과 사람 청취는 포함하지 않는다.
- 범위는 내장 Blender 장면 하나와 그 장면의 음악 잇기, 그리고 앱 안 식 그림 레이어다. 외부 네 앱을 가로지르는 사슬은 만들지 않는다.
- 진짜 Blender는 Linux의 bpy 5.3.0이다. Windows 배포본의 `blender.exe`로는 돌리지 않았다.

**Implemented by** Claude · **Reviewed by** 독립 검토 전 · **Verified with** Linux bpy 5.3.0, 묶인 Linux Electron, 앱의 오디오 DSP(오프라인 렌더) · **Remaining risks** Windows 배포본, 사람 눈·귀 확인, 사람이 만든 실제 작업 파일 · **Approval pending** 없음(새 칸은 ASSUMPTION — CURRENT_STATE)
