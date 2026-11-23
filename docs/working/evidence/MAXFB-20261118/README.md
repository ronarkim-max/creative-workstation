# MAXFB-20261118 — Max 되먹임 고리를 그림·3D 구조로 옮기기 (MAX-FEEDBACK-01)

노션 체크리스트 9절 "Max 피드백 구조를 영상·3D 구조로 이식한다"를 실제 코드로 잰 기록. 수치는 `measurements.json`.

## 무엇을 쟀나

새로 만든 `.maxpat` 15개(`app/src/loop/max-feedback.fixture.ts` — 실제 Max가 저장한 파일이 아님)에서 되먹임 고리를 찾아(기존 `findLoops`) 점화식으로 읽고, 두 곳으로 옮겨 걸음마다 견줬다.

| 옮긴 곳 | 어떻게 실제로 돌렸나 | 결과 |
|---|---|---|
| 그림: 입력 식 → **되먹임 식 노드**(상태 식, 프레임마다 한 걸음) → **식 그림**(x = 되먹임 값) → 결과의 그림 레이어 | 작품에 명령 한 묶음으로 넣고 **실제 결과 바퀴**(`SimLive.step`, 1/30초)를 60걸음 — 되먹임 식 노드의 값과 식 그림이 받은 x를 기준 수열과 견줌 + 값이 다른 두 걸음의 그림 화소(16×9)가 다른지 | 옮긴 9개 × 입력(첫 걸음 두드림·고정값·사인 — 입력 없는 고리는 1판) = 21판 · 최대 차 0 · 화소 21/21 따라감 |
| 3D: Blender Geometry Nodes **Simulation Zone**(상태 D칸 = 밀어 넣는 기억) | `gn_feedback_from_spec.py build`가 **진짜 Blender 5.3.0**(bpy)으로 새 .blend를 짓고, `run`이 프레임 1..60을 차례로 평가해 메시 높이(= 값)를 읽음 | 27판(위 입력 + 그룹 입력 x에 사람이 준 값 0.25) · 최대 차 9.3e-7(Blender는 한 자리 실수) · 27판 모두 Simulation Zone 노드로 지어짐 |
| 옮기지 않은 것 | 받는 꼴이 아닌 고리 6개 | 6/6 미리 적은 이유로 거절(지연 없는 신호 고리 · 고리 안의 모르는 상자 `onepole~` · 곱하는 수가 바깥에서 바뀜 · 탭 둘 · 정수/실수 섞임 · send~/receive~) |

옮긴 9개: 빗 필터 꼴 `y[n] = x[n] + g·y[n−D]`(g 0.9/0.5/−0.7 · D 100/33.3/400 ms → 3/1/12걸음) · 가두기 낀 고리 `x + clip(1.6·y[n−D], −1, 1)` · 빼기 꼴 `x − 0.8·y[n−D]` · 합친 뒤 곱하는 꼴 `0.6·(x + y[n−D])` · 제어 셈 `[i] ↔ [+ 1]` · 5에서 3씩 `[i 5] ↔ [+ 3]` · 줄어듦 `[f 1.] ↔ [* 0.85]`.

## 기준 수열이 무엇인가 (과장 금지)

- 기준은 **Max 뜻 모형**(`simulateLoop` — 파일의 상자와 선을 한 걸음씩 따라 도는 계산)이다. **실제 Max를 돌려 잰 값이 아니다**(등급 RECONSTRUCTED). 읽은 점화식(`readFeedback` → `runEq`)과는 다른 코드 길이고, 손으로 적은 정답 함수와도 같음을 단위 시험이 본다 — 그래도 셋 다 같은 사람이(개발 에이전트) Max 물체 설명에 따라 쓴 해석이다. 실제 Max 대조는 PC 몫으로 남음.
- 그림 쪽 최대 차가 정확히 0인 것은 기준과 결과 바퀴가 같은 배정밀도 계산을 같은 순서로 하기 때문이다(독립된 구현이 우연히 맞은 것이 아니라, 옮긴 식이 같은 점화식이라는 뜻).
- **받는 꼴은 좁다**: 신호 = `tapin~ → tapout~ 한 탭 → (*~ 수 · +~ · -~ · clip~ lo hi)들 → tapin~` 한 줄 고리, 제어 = 저장 상자(`f`·`i`) ↔ `[+ 수]`/`[* 수]`. 필터·여러 탭·바깥에서 바뀌는 계수·send~/receive~·하위 패치를 넘는 고리·gen~ History는 옮기지 않는다(gen~은 기존 `genToExpr`가 식 소리로 옮김 — 이 길과 별개).
- **잃는 것**(화면과 `measurements.json`의 `lost`에 함께 적힘): 지연의 단위 — ms(소리 샘플) → 프레임(30장/초 기준, 한 프레임보다 짧은 차이는 사라짐 · 33.3 ms와 66.7 ms는 1·2걸음으로 반올림) · 소리 자체(값의 움직임만 옮김) · 바깥 입력의 내용(옮긴 쪽 입력에 사람이 새로 이음) · 제어 고리의 걸음 때(두드릴 때마다 → 프레임마다).
- 식 쪽의 곱하기 고리 처음 값은 "아직 0이면 처음 값에서"로 옮긴다 — 값이 정확히 0이 되면 처음 값에서 다시 시작한다(Blender 쪽은 Simulation Zone의 처음 상태라 그렇지 않음).
- 화면에서 3D 쪽은 spec(JSON) 내려받기까지다. .blend를 짓는 것은 `gn_feedback_from_spec.py build`를 따로 돌려야 하고, 내장 Blender 장면으로 바로 들여오는 길은 없다. Simulation Zone은 프레임을 차례로 밟아야 값이 이어진다(건너뛰면 Blender가 다시 계산).
- 그림 식(`x * sin(u·2π) * …`)과 입력 식(2초마다 두드림)은 넣을 때의 기본값(ASSUMPTION) — 셋 다 보통 식 노드라 사람이 고친다. 미적 판단은 하지 않았다.
- Linux의 bpy 5.3.0에서 쟀다. Windows 배포본의 묶인 Blender로는 돌리지 않았다.

## 다시 재기

```sh
cd app
node tools/maxfb-measure-entry.ts --blender /usr/local/bin/python3 --out /tmp/maxfb.json   # --blender = bpy가 깔린 python
npx vitest run src/loop/max-feedback.test.ts tools/maxfb-measure.test.ts
cd .. && python3 -m unittest integrations.tests.test_gn_feedback_from_spec
cd app && npx playwright test e2e/max-feedback.spec.ts
```

**Implemented by** Claude(갈래 E) · **Reviewed by** 없음(독립 검토 전) · **Verified with** Node 22 · vitest(실제 결과 바퀴 SimLive · 실제 식 그림 계산) · Playwright(Chrome) · bpy 5.3.0(Linux) · **Remaining risks** 실제 Max 대조 없음 · 받는 꼴이 좁음 · Windows 배포본 · 사람이 만든 실제 패치 · **Approval pending** "되먹임 고리 옮기기" 칸의 자리·낱말과 기본 입력·그림 식(ASSUMPTION)
