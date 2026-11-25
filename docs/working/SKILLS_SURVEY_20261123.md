# 스킬 조사 — Blender·TD·Max/MSP·Pure Data·find-skills (2026-11-23, SKILLS-01)

사용자 지시(11-23 08:18, SKILLS-ADDONS-01 원문은 CLAUDE.md): 분야별 Claude Code 에이전트 스킬과 find-skills를 조사해 가장 좋은 것을 들인다.
조사 방법: `gh search repos`·`gh search code --filename SKILL.md`(bpy.data · maxpat · genexpr · `#X obj` · touchdesigner · find-skills), WebSearch, awesome-claude-skills 류 목록, Anthropic 디렉터리 플러그인 검색. 후보는 `/home/claude/dl/skills-src/`(새 빈 폴더)에 `git clone --depth 1`로 받아 읽고(스크립트 실행 안 함), 다 쓴 뒤 지웠다. 별·커밋 날짜는 2026-11-23 GitHub 검색 API 값.

**판단 근거 등급**: ✔실측 = 이 VM에서 직접 돌려 확인(bpy 5.3.0) · ✔문서 = 공식 문서/소스와 대조 · ○읽음 = 내용을 읽고 판단(재지 않음).

## 1. 비교 표

### Blender

| 후보 | ★ / 최근 push | 라이선스 | 내용 품질(근거) | 우리 작업 맞음 | 결정 |
|---|---|---|---|---|---|
| [EL4CTEO/blender-skills](https://github.com/EL4CTEO/blender-skills) | 2701 / 11-21 | MIT | **Blender 5.2/5.3 전용**, 28 스킬. 5.x API 변경 표에서 표본 38개를 진짜 bpy 5.3.0으로 돌려 **모두 맞음**(✔실측: compositor_effects, Boolean FLOAT/EXACT/MANIFOLD, `mod.properties.inputs`, dict 접근 TypeError, 내장 looptools 연산자, slotted action, Principled Thin Wall·Dispersion, GN GridSolvePoisson·XPBDSolver·ForEach·Closure/Bundle·ImportSPZ…). 측정값 표(태양 색·W/m², 안개 Koschmieder, PBR 반사율)에 출처 명시. 옛 API는 "옛 → 새" 표에만 나옴 | 높음 — GN·재질·빛·렌더·시간대·날씨·애니·애드온·헤드리스 = 작품 짓기와 다리 그대로 | **들임 15개**(아래 2절). 스크립트 제외 |
| [arjun988/blender-skills](https://github.com/arjun988/blender-skills) | 4655 / 11-06 | MIT | 94 스킬이지만 대부분 장르·화풍 조언(“anime-style”, “genre-shooter”…), SKILL.md에 bpy 코드 0개(○읽음), 4.x 언급, `BLENDER_EEVEE_NEXT`·`use_auto_smooth` 안내 문서 | 낮음 — 게임 에셋 화풍 위주 | 표만 |
| [achimala/dream-loop](https://github.com/achimala/dream-loop) | 2507 / 09-09 | MIT | 이미지 생성 목표 그림 → 반복 맞추기. **유료 이미지 생성 API(fal) 전제**(○읽음) | 비용 규칙과 충돌 | 안 들임 |
| [mromidev/claude-blender-skills](https://github.com/mromidev/claude-blender-skills) | 189 / 10-25 | MIT | 영상용 애니 워크플로 + 스크립트. `use_nodes = True` 9곳·`action.fcurves` 2곳 — 5.x에서 틀리거나 지원 중단(✔실측: bpy 5.3에 `action.fcurves` 없음) | 중간 | 표만 |
| [powerhouse90/Blender-Superskill](https://github.com/powerhouse90/Blender-Superskill) | 28 / 04-26 | MIT | 참조 그림 기반 저폴리 모델링 규율(접촉면 수치 확인 — 좋은 생각), Codex 대상, 오케스트레이터 스크립트 전제(○읽음) | 낮음~중간 | 표만(다음 후보: 접촉면 수치 확인 규칙) |
| [capybala18/capybala-bpy-skill](https://github.com/capybala18/capybala-bpy-skill) | 12 / 09-16 | MIT | 45MB(에셋), 헤드리스 bpy | — | 크기 때문에 안 받음 |
| [carson-katri/geometry-script](https://github.com/carson-katri/geometry-script) | 390 / 11-16 | GPL-3.0 | GN을 파이썬 글로 짓는 API의 스킬 | 생각은 맞음(식 기반) | GPL — 표만 |
| [NousResearch/hermes-official-plugins `blender`](https://github.com/NousResearch/hermes-official-plugins) | 791 / 11-21 | MIT | Blender Lab MCP 워크플로 + **Blender·애드온 내려받기·설치 안내**(카탈로그 설명) | 우리 MCP와 같은 계열 | 설치 지시 때문에 표만 |

### TouchDesigner (대상 TD 2025)

| 후보 | ★ / 최근 push | 라이선스 | 내용 품질(근거) | 우리 작업 맞음 | 결정 |
|---|---|---|---|---|---|
| [8beeeaaat/touchdesigner-mcp](https://github.com/8beeeaaat/touchdesigner-mcp) 플러그인 스킬 | 639 / 10-31 | MIT | "TD API를 짐작하지 말고 살아 있는 TD에서 탐침" 사다리, 계열(family)을 `td.OP.__subclasses__()`로 읽는 법, cook 모델, `findChildren(depth=)`는 정확히 그 깊이(함정), 오류 표가 비어도 콜백 예외는 안 보임, 측정 전 재생 상태 확인 등 **정직한 확인 규율**(○읽음 + ✔문서: COMP `create`/`loadTox` 서명 일치) | 높음 — 우리 정직·검증 원칙과 같음. 도구 이름은 그 MCP 것이라 메모로 대응 | **들임 4개**: td-fundamentals·td-python-api·td-debug·td-perf |
| [rheadsh/audiovisual-production-skills](https://github.com/rheadsh/audiovisual-production-skills) | 45 / 06-25 | MIT | td-python·td-glsl·td-glsl-vertex·**td-pops**(TD 2025 GLSL POP). td-pops 함수 이름은 공식 'Write GLSL POPs'와 맞음(✔문서). td-glsl은 `vP/vN/vColor`(GLSL TOP 아님)·`TDUVMap/TDDefaultCoord`(문서에 없음) 틀림, td-python은 `opType.GEO`·`op.td.run()` 틀림(✔문서) | 높음 — GLSL TOP·POP 지식(tidewell 커스틱·입자) | **들임 3개**(틀린 곳 메모 붙임): td-python·td-glsl·td-pops. td-glsl-vertex는 다음 후보 |
| [NousResearch/hermes-official-plugins `touchdesigner`](https://github.com/NousResearch/hermes-official-plugins) | 791 / 11-21 | MIT | twozero MCP(40404) 전용, 250KB 참고 문서(pitfalls 32개 — 경험 기반, 좋아 보임) | 중간 — 도구가 twozero 전제 | 표만(다음 후보: `references/pitfalls.md` 단독 들이기 — 항목별 공식 대조 필요) |
| [niklazhallberg/touch-designer-skill](https://github.com/niklazhallberg/touch-designer-skill) | 4 / 09-26 | MIT | Embody+Envoy MCP·macOS 전제, 스스로 고쳐 쓰고 **commit+push** 하라는 성장 규칙, 참고 문서는 근거 등급 표시(○읽음) | 낮음 — mac·자동 push | 안 들임 |
| [ktnkv/td-skills](https://github.com/ktnkv/td-skills) | 1 / 11-20 | MIT | .tox 패치 규약(이름·SemVer·Promote tox 번들) | 낮음 | 표만 |
| [satoruhiga/touchdesigner-skill](https://github.com/satoruhiga/touchdesigner-skill) · [j19950310/TouchDesignerNodeAgentSkills](https://github.com/j19950310/TouchDesignerNodeAgentSkills) | 6 · 3 | 없음 | — | — | 라이선스 없음 — 표만 |
| Anthropic 디렉터리 'TouchDesigner MCP'(Michael Slain) | — | — | MCP 서버만(스킬 없음) | — | 사용자가 카드로 설치 가능(우리는 설치 안 함) |

### Max/MSP (대상 Max 9)

| 후보 | ★ / 최근 push | 라이선스 | 내용 품질(근거) | 우리 작업 맞음 | 결정 |
|---|---|---|---|---|---|
| [taylorbrook/MAX-MSP_CC_Framework](https://github.com/taylorbrook/MAX-MSP_CC_Framework) | 51 / 11-18 | MIT | 9 에이전트 스킬 + 참고 문서. 참고 문서는 줄마다 근거 등급([bundle]/[confirmed]/[observed]/[notes]), Max 9.2·9.2.1 변경을 설치본과 대조, gen~ codebox 함정(선언 순서·hoist·탭 문자 등 — 원인 미분리라고 스스로 밝힘)(○읽음). 에이전트 스킬은 그 저장소 파이썬 엔진·물체 DB 전제, **macOS 전용** | 높음(지식) / 낮음(엔진) | **참고 문서 4개만 들임** + 우리 입구 SKILL.md(`max-msp-reference`) |
| [mttfshr/agent-skills `max-msp`](https://github.com/mttfshr/agent-skills) | 0 / 11-22 | **없음** | maxpat JSON 직접 쓰기 규율·gen~/jit.gen codebox·pfft~ — 날짜·Max 9 관찰 표시, 품질 좋아 보임(○읽음) | 높음 | 라이선스 없음 — **표만**(저자에게 라이선스를 물으면 1순위 후보) |
| [signalcompose/MaxMCP](https://github.com/signalcompose/MaxMCP) 스킬 | 49 / 07-14 | Signal compose Fair Trade(자체) | patch-guidelines·max-techniques | — | 허용 라이선스 아님 — 표만 |
| [robenkleene/Dotfiles](https://github.com/robenkleene/Dotfiles) maxmsp·maxmsp-javascript | 10 / 11-22 | 없음 | — | — | 표만 |
| [bbb-max-externals/maxforge](https://github.com/bbb-max-externals/maxforge) | 1 / 11-19 | MIT | 자체 DSL·외부 객체 전제 | 낮음 | 표만 |
| [zapperment/max-py-lang-skill](https://github.com/zapperment/max-py-lang-skill) | 4 | 없음 | M4L | — | 표만 |

### Pure Data (대상 Pd 0.5x)

| 후보 | ★ / 최근 push | 라이선스 | 내용 품질(근거) | 우리 작업 맞음 | 결정 |
|---|---|---|---|---|---|
| [DashWieland/pdharness](https://github.com/DashWieland/pdharness) `skills/pure-data` | 0 / 10-25 | MIT | "들을 수 없으니 렌더해서 재라"는 틀, `#X connect` 색인(주석도 셈), 실행 순서, 메시지 상자 `$0` = 0(✔문서: Pd 0.56.5 소스 `m_binbuf.c`), `\$` 이스케이프, `-batch` 렌더·`soundfiler` 정규화 함정, 객체별 측정값("verified 0.56.2")(○읽음) | 높음 — 앱 Pd 길(pd-mcp·pd-lite)과 검증 원칙 | **들임** `pure-data` |
| [damagethundercat/puredata-skills](https://github.com/damagethundercat/puredata-skills) | 0 / 05-22 | MIT | 빌더·린터 **스크립트 중심**, 참고 문서는 짧음(17KB) | 중간 — 스크립트 빼면 얕음 | 표만 |
| [BorisMolch/pd-vibe](https://github.com/BorisMolch/pd-vibe) | 7 / 03-05 | GPL-2.0 | — | — | GPL — 표만 |
| [shortwavlabs/agent-skills `plugdata-patch`](https://github.com/shortwavlabs/agent-skills) | 8 / 11-17 | 없음 | plugdata 대상 | — | 표만 |

### find-skills

| 후보 | 라이선스 | 판단 | 결정 |
|---|---|---|---|
| [vercel-labs/skills `skills/find-skills`](https://github.com/vercel-labs/skills) (★40485, 11-17) | MIT | 검색 → 품질 확인(설치 수·출처·별) → 제시 흐름은 좋음. 그러나 `npx skills add … -g -y`로 **확인 없이 전역 설치**하라는 지시 — 설치 승인 규칙과 충돌 | 생각만 빌려 **저장소용 `find-skills`를 새로 씀**(안 먼저·설치 안 함·라이선스·정확성 확인) |
| Anthropic 디렉터리 'AI Skills'(zizi-skills, community) — `find-skills` 포함 | 디렉터리 심사 | 일반 소프트웨어 작업 스킬 묶음 | 사용자가 플러그인 카드로 따로 설치 가능(우리는 안 함) |
| Anthropic 디렉터리 'Skill Discovery'(Surenode) | 디렉터리 심사 | 이 컴퓨터에 깔린 스킬 목록 조사 | 같음 |
| 기타 find-skills 사본(GitHub 코드 검색 25건 이상, 대부분 vercel 사본) | 섞임 | — | 표만 |

## 2. 들인 것 (`.claude/skills/`)

| 폴더 | 원본 | 비고 |
|---|---|---|
| blender-core · blender-scene-setup · blender-geometry-nodes · blender-pbr-materials · blender-texturing · blender-lighting-lookdev · blender-rendering · blender-time-of-day · blender-weather-fx · blender-simulation · blender-animation · blender-addon-development · blender-pipeline-automation · blender-asset-qa · blender-environment-kits | EL4CTEO/blender-skills | SKILL.md + references. **scripts/ 전부 뺌** → 본문의 스크립트 명령은 여기서 안 됨(메모). 규칙·값·API 표는 그대로 씀 |
| td-fundamentals · td-python-api · td-debug · td-perf | 8beeeaaat/touchdesigner-mcp | 이름 바꿈·`allowed-tools` 뺌·도구 이름 대응 메모 |
| td-python · td-glsl · td-pops | rheadsh/audiovisual-production-skills | 알려진 틀린 곳 메모 |
| pure-data | DashWieland/pdharness | pdverify/pdbuild 없음 메모 |
| max-msp-reference | taylorbrook/MAX-MSP_CC_Framework(references 4개) | 입구 SKILL.md는 우리가 씀 |
| find-skills | 우리가 씀(vercel-labs 생각 차용) | |
| renat-tools | 우리가 씀 | PC 설치 Blender 확장·TD 팔레트 — 확장 소스·공식 문서에서 확인한 이름만 |
| rust-anything (11-25 추가 · `.agents/skills/`에도 같은 사본 — Codex용) | erkamyaman/rust-anything v4.1.0(MIT) | `whole-app.md` 뺌(전면 재작성 금지) · `go --agent`·`enable` 막는 메모 · MCP는 예시 파일만. 안전 검토·VM 시험: `RUST_ANYTHING_ADOPTION_20261125.md` |

각 들인 폴더에 `SOURCE.md`(URL·커밋·원 경로·뺀 것·우리가 확인한 것) + `LICENSE.txt`(원문 그대로). 원본 SKILL.md 본문은 고치지 않았다(맨 위에 "르네트 사본" 메모 한 단락만 더함).

## 3. PC에서도 같은 스킬

PC의 Claude Code는 **저장소 체크아웃 안의 `.claude/skills/`를 프로젝트 스킬로 읽는다.** 그래서 이 가지(`claude/skills`, 병합 뒤에는 그 가지)를 PC에서 받아 두면 따로 설치 없이 같은 스킬이 쓰인다. 사용자가 `~/.claude/skills`에 따로 깐 스킬·플러그인 스킬도 함께 뜬다 — 고르는 법은 `find-skills`.

## 4. 다음 후보(이번에 안 함)

- mttfshr/agent-skills max-msp: 라이선스가 생기면 1순위.
- hermes TD `references/pitfalls.md`: 항목별로 TD 2025 공식 문서와 대조한 뒤 단독 들이기.
- rheadsh td-glsl-vertex(GLSL MAT): 3D 장면을 TD에서 직접 그릴 때.
- EL4CTEO 스크립트(qa_check·gn_builder 등): 실행 코드라 별도 승인 필요 — 들이면 asset-qa가 자동 검사로 쓰임.

## 5. 출처(조사 중 본 페이지)

- 공식: [Write GLSL POPs](https://docs.derivative.ca/Write_GLSL_POPs) · [GLSL POP](https://docs.derivative.ca/GLSL_POP) · [Write a GLSL TOP](https://docs.derivative.ca/Write_a_GLSL_TOP) · [COMP Class](https://docs.derivative.ca/COMP_Class) · [RayTK](https://t3kt.github.io/raytk/) · [RayTK Getting Started](https://t3kt.github.io/raytk/guide/getting-started/) · [mediapipe-touchdesigner](https://github.com/torinmb/mediapipe-touchdesigner) · [PoST](https://derivative.ca/community-post/asset/post-touchdesigner-post-processing-component/72891) · [TDMorph](https://derivative.ca/community-post/asset/tdmorph/73268)
- Blender 확장 소스(이름 확인용, 받은 뒤 지움): [nickberckley/bool_tool](https://github.com/nickberckley/bool_tool) · [mio3io/mio3_uv](https://github.com/mio3io/mio3_uv) · [Leonardo-Pike-Excell/node-arrange](https://github.com/Leonardo-Pike-Excell/node-arrange) · [blender/blender-addons](https://github.com/blender/blender-addons)(cell fracture·looptools·extra objects 마지막 애드온 판; projects.blender.org 확장 저장소는 이 VM 프록시가 막음)
- 목록·레지스트리: [ComposioHQ/awesome-claude-skills](https://github.com/ComposioHQ/awesome-claude-skills) · [travisvn/awesome-claude-skills](https://github.com/travisvn/awesome-claude-skills) · [skills.sh find-skills](https://skills.sh/vercel-labs/add-skill/find-skills) · [hermes touchdesigner-mcp 소개](https://hermes-agent.nousresearch.com/docs/user-guide/skills/optional/creative/creative-touchdesigner-mcp) · [MaxMCP 스킬 소개](https://www.claudepluginhub.com/skills/signalcompose-maxmcp-plugins-maxmcp/max-resources) · [plugdata-patch](https://www.skills.sh/shortwavlabs/agent-skills/plugdata-patch)
