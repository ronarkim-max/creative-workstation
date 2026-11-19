# PHYS2MAX-20261118 — Blender 물리 관계를 Max 신호 구조로 다시 짓기 (PHYS-TO-MAX-01)

노션 체크리스트 9절 "Blender 물리 관계를 Max 신호 구조로 재구성한다"를 실제 코드로 잰 기록. 수치는 `measurements.json`, 지은 패치는 `maxpat/`.

## 무엇을 했나

1. **장면**: `integrations/blender-embed/phys_scenes.py`가 새 .blend 12개를 짓는다(개발 에이전트가 손으로 적은 물리 — 사용자 파일 아님). 물리는 모두 Geometry Nodes **Simulation Zone** 안의 수학 노드로 적혀 있다:
   감쇠 스프링(Delta Time · 반암시적 오일러) · 공기 저항 낙하 + 바닥(곱해 더하기·최댓값) · 비선형 진자(sin, 높이는 −L·cos) · 바깥 힘으로 흔드는 진동자(장면 프레임 + 그룹 입력 x) · 이어진 두 질량(상태 4개) · 펄스로 채우는 새는 적분기(바닥 나머지·작다·clamp) · Value·Reroute로 돌려 적은 스프링.
   받지 않아야 할 5개: Cloth 모디파이어 · 리지드바디 · 점마다 움직이는 구간(위치 필드) · 벡터 상태 · 무작위 값.
2. **읽기**: `integrations/blender-embed/gn_sim_read.py read`가 진짜 Blender 5.3.0(bpy)으로 파일을 **스크립트를 돌리지 않고** 열어 노드·연결·처음 값을 꺼낸다 → `app/src/loop/phys-to-max.ts readSimPhysics`가 상태마다 "다음 값 = 식"(상태 방정식)을 짓는다. 공유 노드는 공유로 둔다.
3. **짓기**: `systemToMaxpat` → 새 .maxpat. 맨 위 `[flonum x] → [sig~] → [gen~] → [snapshot~ 50] → [flonum y]`, gen~ 안에 상태마다 `[history 이름 처음값]`, 노드마다 gen 연산 상자(+ − * / min max < > sin cos abs floor clamp), Delta Time = `[elapsed]→[> 0]→[* 1/fps]`, 프레임 = `[elapsed]→[+ 시작]`, x = `[in 1]`. gen~의 한 샘플 = Blender 한 프레임.
4. **견주기**(240프레임): (가) 진짜 Blender가 프레임을 차례로 밟아 계산한 메시 높이 (나) 읽은 식 그대로 (다) 지은 .maxpat 글을 **다시 파싱해** gen 상자를 선 따라 돈 **Max 뜻 모형**.

## 결과

| | |
|---|---|
| 옮김 | 7/7 (9판 — 진동자는 x = 0 · 0.3 · −0.5) |
| Blender ↔ Max 뜻 모형 | 최대 차 **1.48e-6**(진자, 진폭 1.5 — 상대 1.5e-6) · 나머지 ≤ 1.0e-6 |
| 읽은 식 ↔ Max 뜻 모형 | 0(같은 배정밀도 계산을 같은 순서로 — 두 코드 길이 같은 식에 닿았다는 뜻) |
| 거절 | 5/5 미리 적은 이유로(Cloth 모디파이어 · 리지드바디 · 점마다 다른 물리 · 벡터 상태 · 무작위 값) |
| gen 상자 수 | 13~24개(상태 1~4개) |

비교가 실제로 일하는지: 패치의 `* -9`를 `* -8`로 바꾸면 Blender와의 차가 1e-2를 넘는다(`phys-to-max.test.ts`). 스프링은 손으로 적은 오일러 정답과도 1e-12 안(TS) · 진짜 bpy 값과 1e-5 안(Python 시험).

## 과장 금지 — 한계

- Max 쪽 값은 **실제 Max에서 돌린 것이 아니다**(RECONSTRUCTED). gen 연산의 뜻(history는 다음 샘플에 적힘 · 빈 오른쪽 입구는 인자 · 0 나누기 0 · elapsed 0부터)은 개발 에이전트가 gen 설명을 보고 적은 해석이다. 실제 Max 9에서 패치를 열어 같은 값이 나오는지는 PC 몫으로 남음.
- 받는 꼴은 좁다: Simulation Zone 하나 · 실수 상태 · 수학 노드(산술·비교·sin·cos·abs·바닥 나머지·곱해 더하기·clamp) · Value · Reroute · Delta Time · 장면 프레임 · 그룹 입력 x · 나가는 값은 Set Position Offset의 Z 하나. Blender 물리 엔진(Cloth·Soft Body·Fluid·리지드바디)은 풀이가 Blender 안에 있어 옮기지 않는다. 점마다 다른 물리(필드)·벡터 상태·무작위도 거절.
- 잃는 것(각 장면 `lost`): 걸음의 때(프레임 → 샘플 — Max에서 들으면 물리 시간이 샘플 속도로 빨라짐, dt 상수는 그대로) · 도형(Max 쪽은 값만) · 정밀도(float32 → 64비트, 상수는 같은 float32가 되는 가장 짧은 십진수로 적음) · Simulation Zone의 캐시·Skip.
- 화면 버튼은 없다: 지금은 `node app/tools/phys2max-measure-entry.ts` 길이다(앱 안 Blender 장면에서 바로 내보내는 길은 남음).
- 장면 12개는 개발 에이전트가 만들었고 사람이 만든 실제 작품 파일로는 재지 않았다. Linux bpy 5.3.0에서만 쟀다.

## 다시 재기

```sh
cd app
node tools/phys2max-measure-entry.ts --blender /usr/local/bin/python3 --frames 240 \
  --fixture-out src/loop/phys-to-max.fixture.json \
  --maxpat-dir ../docs/working/evidence/PHYS2MAX-20261118/maxpat \
  --out ../docs/working/evidence/PHYS2MAX-20261118/measurements.json
```
