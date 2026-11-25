# integrations/pd-port — Max → Pure Data 이식 자료 (PD-MCP-PORT-01, 작업자 A)

정본 가이드: `docs/working/PD_MCP_PORT_GUIDE_20261125.md`. 기능 대응표: `docs/working/PD_MCP_FEATURE_MAP_20261125.md`.

| 파일 | 무엇 | 쓰는 쪽 |
|---|---|---|
| `objects.json` | Max↔Pd 객체 호환 DB(기계 판독, 정본) — Max 물체 하나당 한 항목 | B(공통 계층 연결 전 검사·변환), C(검증 예제), AI Skill(`skill/`), `maxpat2pd.py` |
| `objects.schema.json` | 위 DB의 JSON Schema(2020-12) | 시험 `integrations/tests/test_pd_port_objects.py` |
| `skill/SKILL.md` | Pd용 AI 조작 Skill 초안 | AI(Claude Code·Codex) |
| `check_names.py` | 소스 트리를 새로 받았을 때 `name_check` 다시 재기(`--write`) — 이름만 | 관리 |
| `LIBS.md` · `lib_engine_check.py` | 앱 안 Pd에 함께 지은 cyclone·ELSE(무엇·라이선스·크기·빠진 것) · objects.json 칸을 엔진에서 만들어 `pd.lib_engine`에 적기 | 모두 |
| `maxpat2pd.py` | `.maxpat` → `.pd`/FUDI 변환기(작은 부분집합, DB 사용, 못 바꾸는 상자는 표시) | B·C(진짜 엔진에서 돌려 확인) |

## objects.json 읽는 법
- `port_rules[]`(SEMPORT-04): 변환기가 쓰는 **이웃을 보는 이식 규칙**의 기억 — `id`(보고 `semantic.items[].rule`과 같음) · `level` · `rule` · `conditions`(성립 조건) · `counterexamples`(옛 규칙이 틀린 실례·측정) · `evidence{engine,tests,checked_at,grade}` · `revalidate_on`. 시험 `test_port_rules_recorded_with_same_level_conditions_and_existing_evidence`가 코드와 기억이 어긋나면(등급·없는 규칙·없는 근거 시험) 실패. MCP `pd_port_maxpat` 답의 `rules`가 이것을 싣고, 엔진 판이 근거 판과 다르면 `revalidate`에 적음.
- `objects[]`: `id`(Max 이름) · `max{function,inlets[],outlets[],args[],messages[],attributes[],dsp}` · `pd{vanilla,text,cyclone,else,inlets,outlets}` · `match`(exact/near/partial/none) · `semantic_diff[]{text,basis}` · `alternative` · `examples[]{desc,max,pd_fudi,verified}` · `io_basis` · `sources[]` · `name_check{vanilla,cyclone,else}`.
- `pd.text`: Pd 상자 글 틀. `{인자이름}`은 Max 인자(`max.args[].name`) 값으로 채운다. `$0-` 이름은 지역 이름(abstraction마다 다름).
- `semantic_diff[].basis`: `source`(그 커밋 C 소스를 읽어 확인) · `doc`(공식 참고 문서·도움말) · `belief`(모형 지식 — **확인 전에는 믿지 말 것**).
- `name_check`: `name_check_commits`의 pure-data / pd-cyclone / pd-else 소스 트리에서 그 이름(도움말 파일·`class_new`)이 있는지 기계로 확인한 결과. `null` = 그 칸이 비었음. (이름이 있다는 것만 — 동작이 같다는 뜻 아님.)
- `objects.json`이 정본이다(처음 한 번 만든 생성 스크립트는 저장소에 두지 않음 — 고칠 때 이 파일을 직접 고치고 시험을 돌린다).
- `max_doc_io`: Max MCP에 딸린 Max 참고 문서 요약(`docs.json`)의 입출구 수 — `max.inlets/outlets`를 맞대 볼 기준(기본 인자 기준이라 개수가 바뀌는 물체는 다름). 11-25에 이것으로 18개를 고침.
- `io_basis: engine` — pd-serve PROBE/CANON으로 잰 입출구 수·신호 여부(11-25, 102개). `belief` = 아직 안 잼(vanilla 상자 하나 틀이 없음). 다시 재기: `cd app && node tools/pd-dsptest/verify-db.ts --write`.
- `examples[].verified`: 진짜 엔진에서 돌린 것만 `true` + `verified_by`(엔진·커밋·증거) + `verified_level`(`intent` 의도 측정 / `signal-finite` / `structure`). 못 한 것은 `engine_note`(cyclone/ELSE 엔진 없음·파일 필요). 시험이 `verified_by` 없는 `true`를 거절한다. 증거: `engine-check/db-engine-check.json`.
- `engine-check/`: 엔진 확인 결과(DB·변환기 `convert-check.json`·9절 과제 `bench.json`). `wintest/`: PC 진짜 Pd 시험 패치와 ps1.

## 주의
- cyclone·ELSE: **앱 안 Pd(wasm)·pd-serve에 함께 지었다**(PD-LIBS-01, 사용자 11-25 14:55 결정) — cyclone 219·ELSE 350 클래스, 뺀 것(GPL·GUI·외부 라이브러리)과 라이선스·크기는 [LIBS.md](LIBS.md). 칸마다 엔진 PROBE 결과 = `pd.lib_engine`(`lib_engine_check.py`). ELSE abstraction(.pd)은 아직 없음. 바깥 PC Pd에 설치하는 것은 여전히 사용자 승인 대상.
- cyclone 물체 중 vanilla와 이름이 같은 것(`line~`·`clip~`·`snapshot~` 등)은 반드시 `cyclone/` 접두로 쓴다(이 DB는 늘 접두를 씀).
- ELSE는 물체마다 라이선스가 다르다(`pd-else/LICENSE/`).

## maxpat2pd.py 쓰기
```
python3 -I integrations/pd-port/maxpat2pd.py 패치.maxpat -o 패치.pd --report 보고.json [--libs vanilla,cyclone,else] [--fudi]
```
- 상자 순서 = Max 상자 순서(번호가 같음). **사건 순서(SEMPORT-01):** 제어 출구 갈래(2개 이상)는 Max 차례(받는 입구 자리 — 오른쪽→왼쪽, 같으면 아래→위)로 펼친 `[t a …]`를 모든 Max 상자 뒤에 넣음(번호는 Max 상자 다음) · `--order none` = 옛 동작(선 차례 — 비교 기준선). 보고 `event_order`·`semantic`(항목마다 exact/conditional/approximate/unsupported + 이유 + 근거, 전체 = 가장 약한 것). 진짜 엔진 대조: `app/tools/semport.test.ts`. 못 옮긴 상자는 `max/<이름>`(Pd에서 점선 상자 — 선은 붙어 있음) + 보고 `unconverted[].why`.
- `--ops`: 공통 조작 계층(B `desktop/patch-control.cjs`의 `runTx`) 연산 JSON `{ops:[create…, connect…]}` — 한 거래로 보냄. 11-25 B 가지 0dda1198의 `shapeErrors`로 세 fixture(99·68·13 연산) 모두 오류 0 확인(엔진 적용은 아직).
- `--fudi`: 앱 안 Pd 캔버스에 바로 넣는 문장(`obj …;`·`connect …;`) — 하위 패치는 못 옮김으로 보고.
- 보고의 `evidence`는 RECONSTRUCTED, `engine_checked`는 늘 false — 결과 `.pd`를 진짜 Pd에서 열고 소리를 재는 것은 B·C.
- 설계 메모는 파일 맨 위 docstring.
