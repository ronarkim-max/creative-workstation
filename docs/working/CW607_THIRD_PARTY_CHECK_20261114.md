# CW-607 제3자 확인 절차 — "결과만 복제한 데모가 아니다"를 저장 파일로 가리기 (2026-11-14 밤)

원문(감사표 CW-607): 원본 포착과 이식된 생성 원리, 새로운 도구가 각기 실제 코드/graph로 남고 결과 출력만 복제한 데모가 아니라는 사실을 제3자가 검증할 수 있다.

## 무엇을 만들었나
- `app/src/loop/generation-proof.ts` — 작품 파일만 보고 노드마다 **무엇으로 값을 내나**를 가린다: 규칙(종류·식·자유 코드·매개변수) / 뜯어 온 기록의 재생(material — 계산 규칙이 아니라 기록값) / 바깥 프로그램 값 / 결과. 바퀴마다 계산되는지(runs)·결과에 닿는지(used)는 공통 실행 계약(`executionContract`, 결과 바퀴 `SimLive.step`과 같은 목록 — 4차 재검토 때 대조 시험 생김)에서 그대로 가져온다. 다른 작품에서 옮겨 온 노드는 붙일 때 단 `lineage:` 꼬리표(원래 작품 id·노드·조각 지문 FNV-1a)를 보인다. 도구(Skill)로 쓴 노드도 같은 꼬리표가 붙는다(`skill-evidence.ts lineageOf`).
- 명령줄: `node app/tools/cw.ts origin <작품.json> [--json]` — 앱 없이 같은 함수(시험: `tools/cw.test.ts` "origin --json은 앱의 generationProof와 똑같다").
- 시험 `src/loop/cw607-generation.test.ts`: 작품 1의 3D 표면 규칙을 다른 작품에 옮기고 저장·다시 읽어도 옮긴 노드는 모두 규칙 · 기록 재생 0 · 꼬리표에 원래 작품 id / 기록 재생 노드는 규칙으로 세지 않음.

## 제3자가 하는 순서(사람 · 다른 AI 모두)
1. 앱에서 R0 한 바퀴(고르기 → 뜯기 → 다른 작품에 이식 → 도구 저장 → 세 번째 작품에 도구 쓰기)를 하고 각 작품을 파일로 저장한다. 사람 없이 같은 흐름은 `app/e2e/r0-one-lap.spec.ts`.
2. 각 파일에 `node app/tools/cw.ts origin <파일> --json`.
3. 확인할 것: 옮겨 온 노드(`lineage`가 있음)의 `how`가 `rule`이고 `detail`에 종류·매개변수(또는 식·자유 코드 글)가 있다 · `transplantedReplay`가 0이다(기록값을 그대로 튼 노드가 아님) · `runs`/`used`가 예(결과 바퀴가 실제로 계산하고 결과에 닿음).
4. 파일을 직접 열어 그 노드의 `params`·`code`·`js`를 고쳐 다시 열면 결과가 바뀌는지(`node app/tools/cw.ts describe <파일>`의 관찰 범위) — 결과만 복제한 것이면 바뀌지 않는다.

## 이것이 말하지 않는 것(정직한 범위)
- 규칙 노드라도 원래와 **같게** 도는지는 작업대의 재현 등급(PK-09 EXACT/BOUNDED/DIVERGED/UNVERIFIED)이 따로 말한다. 여기는 "규칙이 남았나"까지.
- 꼬리표의 지문은 같은 원본에서 왔는지 비교용이지 암호학적 보증이 아니다(closure.ts 주석 그대로).
- 바깥 프로그램(TD·Blender·Max·Live) 쪽 생성 구조는 그 프로그램 안에 있다 — 이 도구는 바깥 값 노드를 "바깥 값"이라고만 가린다(실기기 증거는 요청 표 10·11·29).
- **실제 제3자(사람)가 해 본 기록은 아직 없다** — 감사표의 "제3자 검증"은 그 사람이 해 봐야 닫힌다.

읽은 원문: 감사표 CW-607 줄 전문 · `e2e/r0-one-lap.spec.ts` 머리 주석 · `loop/closure.ts` lineage 주석 · `loop/cut.ts` lineageTag.
Philosophy fit: 정직한 추출(실제 생성 구조 / 기록 재생 / 바깥 값을 구분)을 넓힘 — 줄인 것 없음.
