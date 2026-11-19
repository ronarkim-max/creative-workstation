# COMBINE-20261118 — 복잡한 프로젝트에서 원리 하나만 분리 · 세 프로그램 조각 결합 (ISOLATE-01 · COMBINE-01)

노션 체크리스트 8절 ⚪ "복잡한 Max·TD·Blender 프로젝트에서 사람이 원하는 원리를 정확히 분리한다"와 10절 ⚪ "서로 다른 프로그램의 임의 구조를 결합해 실제 실행 가능한 새 도구로 만든다"를 실제 코드로 잰 기록. 수치는 `measurements.json`(`app/tools/combine-measure.ts`가 냄).

## 무엇을 쟀나

| 줄 | 잰 것 | 결과 |
|---|---|---|
| 복잡한 Blender GN에서 원리 하나만 | 새로 지은 GN 프로젝트 3개(그룹 노드 114·130·146개, 수학 노드 74·85·96개 — 결과 6~8개가 노드를 나눠 씀 · Scene Time을 쓰는 결과 7개 · 어디에도 안 닿는 방해 사슬 · 노이즈 장식). 결과 21개 각각을 **결과 노드로** 또 **Frame 이름으로** 골라 잘라 냄 → 지을 때 적은 정답과 견줌 → 잘라 낸 spec으로 **진짜 Blender 5.3.0이 새 .blend**를 짓고 원래 파일과 같은 입력 5묶음에서 평가 | 노드 집합 21/21 · 입력 21/21 · 시간 21/21 · Frame으로 21/21 · 값 105/105 **차 0**(원래 복잡한 파일 대 잘라 낸 새 파일, 둘 다 진짜 Blender) · 방해 노드가 들어간 것 0 · 평균 14.1노드만 남김 |
| 복잡한 Max 패치에서 원리 하나만 | 새로 지은 패치 3개(상자 101·128·164개 — 출력끼리 나눠 쓰는 갈래 9 · 하위 패치 19 · 이름 길 s/r 7 · 방해 사슬·metro·counter·설명·판). 출력 27개를 **출력 상자로**, 하위 패치 19개를 **이름으로** 골라 잘라 냄 → 정답과 견줌 → 새 .maxpat을 다시 읽어 우리 Max 뜻 모형으로 입력 8개 계산 · 남긴 상자를 하나씩 빼 보기 | 출력 27/27 · 하위 패치 이름 19/19 정답과 같음 · 새 패치 독립 실행 판정 46/46 '가능' · 값 차 0 · 남긴 상자 하나씩 빼면 모두 계산이 깨지거나 값이 바뀜(46/46) · 방해 상자가 들어간 것 0 |
| 세 프로그램 조각 → 한 도구 | 위 Max 패치의 출력 사슬 하나(Max 뜻 그대로 옮긴 식) + 위 GN 프로젝트의 결과 하나(입력 하나 수학 사슬) + 르네트 식 하나를 이어 붙임. 잇기 전에 단위 검사(mm → cm · rad → deg는 사이에 배율 식 노드를 보이게 넣음, 차원이 다르면 거절). 작품 안 결과 바퀴(controlAt)로 실행한 값 대 **조각마다 원래 쪽 계산**(Max = 뜻 모형, Blender = 진짜 bpy가 원래 복잡한 파일에서, 르네트 = 식)을 차례로 넣은 값 | Max → Blender → 르네트 7/7(상대 차 최대 1.9e-6 — Blender 한 자리 실수) · 차례 바꿔 르네트 → Blender → Max 7/7(6.97e-12) · 차원 다름 2건 거절(Hz → s, ratio → cm) |
| 도구로 저장·재조합 | 결합한 사슬을 기존 도구(skill) 경로로 저장 → 등록(사람만) → 다른 작품의 다른 ID 노드에 다시 씀 → 조각 하나(르네트 식) 고침 → 실행 취소 | 등록됨 · 역할 후보가 그 작품의 다른 노드 · 식 노드 5개 글이 같음 · 고친 식이 들어감 · 실행 취소 두 번이면 처음 작품과 글자까지 같음 |

## 범위와 한계 (과장 금지)

- **프로젝트는 모두 이 측정을 위해 새로 지은 것**이다(사용자 작품·사람이 만든 실제 복잡한 작품 아님). 정답은 짓는 쪽(`make_complex_gn.py` · `app/src/loop/principle-complex.fixture.ts`)이 지을 때 적은 인자를 거슬러 센 것 — 앱의 잘라내기 코드와 따로 짰지만 같은 개발 에이전트가 썼다(독립된 사람의 검증 아님).
- **"사람이 원하는 원리"는 고르는 법 두 가지로만**: 결과 하나(값을 받는 자리) 또는 사람이 붙인 이름(Blender Frame 라벨 · Max 하위 패치 `p 이름`). "그 원리"를 자연어로 고르거나 이름 없는 구조 안의 뜻을 찾는 것은 아니다. Frame 안에서 끝이 둘 이상이면 고르지 않고 이유를 말한다.
- **Blender는 값 소켓의 수학 노드·그룹 입력·Scene Time만** 거슬러 간다. 형상·필드·벡터·다른 노드에서 오는 값은 지어내지 않고 거절한다(그래서 이번 프로젝트의 "결과"는 수학 사슬 끝의 숫자다). 잘라 낸 Blender 파일은 새 그룹(격자를 그 값만큼 올림)이다 — 원래 형상 구조까지 옮기지는 않는다.
- **Max 값은 우리 Max 뜻 모형**(실제 Max 실행 아님). 잘라 낸 새 .maxpat을 실제 Max에서 열어 보지 않았다(PC 몫). Max 쪽은 선을 모든 입구로 거슬러 가지만 값 대조는 왼쪽 입구 한 줄 사슬(walkChain)이 받는 꼴에서만 했다.
- **TouchDesigner는 범위 밖**(.toe는 닫힌 형식 — 파일만으로 못 읽고 못 지음).
- 결합한 도구의 조각은 **보통 식 노드**다(새 엔진 없음). Max·Blender 조각은 옮긴 식(RECONSTRUCTED 표지)이며, 위 대조는 이 측정의 입력 7개에서만 했다. Blender 조각은 입력 하나(x)인 수학 사슬만 받는다(gn-rule). 결합 단추는 따로 없다 — 화면에서는 기존 길(Max 파일 → 작품에 넣기 · GN → 계산 원리 가져오기 · 식 노드)로 놓고 잇고 "도구로 저장"; 측정은 같은 명령(`combineOps`)을 코드로 보냈다.
- 참고 수치 `changesValue`(GN 남긴 노드를 하나씩 끊었을 때 이 입력들에서 값이 바뀌는 수)는 clamp·min·max가 막혀 일부 노드가 이 입력에서 영향이 없음을 보일 뿐 — **빼도 된다는 뜻이 아니다**(연결로는 모두 결과에 닿음, 정답과 같음).

## 다시 재기

```sh
# 1) 복잡한 GN 프로젝트 3개를 진짜 Blender로 지음(빈 작업 폴더 · bpy 5.3.0) — .blend는 저장소에 넣지 않음(다시 지으면 같음: 씨앗 고정)
mkdir /tmp/cgn && python3 -I docs/working/evidence/COMBINE-20261118/make_complex_gn.py /tmp/cgn /tmp/cgn-answers.json
# 2) 측정
cd app && node tools/combine-measure-entry.ts --gn /tmp/cgn-answers.json --dir /tmp/cgn --blender /usr/local/bin/python3 --out /tmp/measurements.json
# 3) 시험
npx vitest run src/loop/principle-isolate.test.ts src/loop/cross-combine.test.ts tools/combine-measure.test.ts
CW_BPY_PYTHON=/usr/local/bin/python3 python3 -m unittest integrations/tests/test_gn_from_spec.py
npx playwright test e2e/principle-isolate.spec.ts
```
