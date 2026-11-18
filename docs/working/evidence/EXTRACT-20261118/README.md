# EXTRACT-20261118 — 원리 추출·해체·내보내기 측정 (PRINCIPLE-MAP-01 · PRINCIPLE-EXPORT-01)

노션 체크리스트 8절(작동 원리 추출)·10절(구조 해체와 재조합)의 빈 줄 넷을 실제 코드로 잰 기록. 수치는 `measurements.json`.

## 무엇을 쟀나

| 줄 | 잰 것 | 결과 |
|---|---|---|
| 입력·처리·출력·상태·시간 관계 자동 추출 | 새로 만든 프로젝트 22개(르네트 작품 7 · Max 패치 7 · Blender GN 8)의 노드 141개 역할을 미리 적은 정답과 견줌 · 제한 규칙 · 되먹임 고리 · 출력마다 어느 입력·시간·기억에서 오나 | 141/141 · 제한 22/22 프로젝트 · 고리 22/22 |
| 외부 의존·빠진 요소 · 독립 실행 판정 | 일부러 빠뜨린 것 11개(없는 소리 파일 · 없는 js · 없는 이미지 · 지운 링크 라이브러리 · 빈 그룹 노드 · 입력 장치 · 네트워크 수신 · 바깥 프로그램 · MIDI · 없는 장면 사본) | 11/11 검출 · 판정(가능/불가/모름) 22/22 |
| 입력·시간·되먹임·제한을 독립 조각으로 | 바깥 것이 없는 르네트 작품 5개를 조각(작업대 형식 ruleJson + Closure)으로 나누고, 조각 + 잘린 연결만으로 다시 지어 실제 결과 바퀴로 돌림 | 구조 글자까지 같음 5/5 · 출력 81개 표본 차 0 · 조각 18개 모두 따로 돎 · 대조(연결 하나 빼기)는 달라짐 |
| 재조합한 구조를 원하는 대상으로 내보내기 | 식 5개 × 입력 6개: (가) 진짜 Blender 5.3.0이 새 .blend를 짓고 제품 사이드카로 다시 읽어 평가 (나) 새 .maxpat을 다시 읽어 Max 뜻 모형으로 계산 | Blender: 구조 같음 5/5 · 값 30/30(최대 차 5.0e-6 — 사이드카가 좌표를 소수 5자리로 내는 탓) · Max 모형: 30/30 차 0 · TD: 안 됨(파일만으로 못 지음) |

## 범위와 한계 (과장 금지)

- **정답은 개발 에이전트가 적었다.** 역할 정의(`app/src/loop/principle-map.ts` 머리말)에 따라 미리 적은 것이고, 독립된 사람이 검증하지 않았다. 첫 측정에서 분류기가 틀린 셋(결합 발진기를 입력으로 · 내장 Blender 장면을 출력으로 · 식 소리를 출력으로)은 분류기를 고쳤다.
- **"임의 프로젝트"가 아니라 "새로 만든 22개"다.** 사용자 작품·복잡한 실제 Max/TD/Blender 프로젝트로 잰 것이 아니다. Max 물체는 우리가 아는 목록에 있는 것만 뜻을 붙이고 그 밖은 '모름'이다. TouchDesigner(.toe)는 이 지도에 없다(기존 `PrincipleTaker`가 따로 읽음).
- **Max 역할은 '짜 맞춤'(RECONSTRUCTED)** — Max 물체 설명에 따른 우리 해석이고 실제 Max 실행에서 잰 것이 아니다. Max 내보내기도 실제 Max에서 돌려 보지 않았다(다시 읽어 우리 모형으로 계산). 실제 Max 확인은 PC 몫으로 남음.
- **조각 나누기는 르네트 작품만** 작업대 조각으로 만든다. Max·GN은 묶음(어느 노드가 어느 조각인지)까지만 보인다. 화면에서 조각을 라이브러리에 담는 단추는 없다(따로 돌려 보기만 — 라이브러리 항목은 움직임 기록이 있어야 해서 App 쪽 연결이 필요).
- **내보내기는 식 하나(x → 값)** — 이어 붙인 식 사슬을 한 식으로 합친 것까지. 시간(t)·기억(prev·delay)·조건·반복은 옮기지 않고 이유를 말한다. Blender는 한 자리 실수라 끝자리가 다르고, 0으로 나누기·음수 제곱근 같은 곳은 Blender의 "안전한" 계산과 값이 다를 수 있다(견준 입력에는 없음).
- 독립 실행 '가능'은 "기대는 파일·객체가 안에 있거나 같이 받음"이라는 뜻이다. 실제로 다른 기계에서 열어 본 것이 아니다.

## 다시 재기

```sh
# 1) 새 GN 프로젝트 8개를 진짜 Blender로 짓고 제품 사이드카로 읽음(빈 작업 폴더 필요 · bpy 5.3.0)
mkdir /tmp/gnp && python3 docs/working/evidence/EXTRACT-20261118/make_gn_projects.py /tmp/gnp app/src/loop/principle-gn.fixture.json
# 2) 측정(--blender = bpy가 깔린 python)
cd app && node tools/extract-measure-entry.ts --gn src/loop/principle-gn.fixture.json --blender /usr/local/bin/python3 --out /tmp/measurements.json
# 3) 시험
npx vitest run tools/extract-measure.test.ts src/app/principle-map-panel.test.tsx
python3 -m unittest integrations.tests.test_gn_from_spec integrations.tests.test_blender_sidecar
npx playwright test e2e/principle-map.spec.ts
```

**Implemented by** Claude(갈래 B) · **Reviewed by** 없음(독립 검토 전) · **Verified with** Node 22 · vitest · Playwright(Chrome) · bpy 5.3.0(Linux) · 제품 사이드카 · 실제 결과 바퀴(`runOutputs`) · **Remaining risks** 위 한계 전부 · 실제 Max/TD · Windows 배포본 · **Approval pending** 도구 자리의 "원리 지도" 칸과 역할 낱말(ASSUMPTION)
