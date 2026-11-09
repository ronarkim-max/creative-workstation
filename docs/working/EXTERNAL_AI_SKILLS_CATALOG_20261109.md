# 외부 창작 프로그램 AI 전문 스킬 활용 정책 (2026-11-09)

**상태:** 사용자 요청에 따른 계획 추가. 각 제품/스킬의 실제 설치·호환성·작동 검증과 별개.
**관련 문서:** [마스터 실행 계획](MASTER_EXECUTION_PLAN_20261106.md) · [외부 프로그램 역할 분담](EXTERNAL_TOOL_ROLE_DEDUP_20261108.md) · [MCP 도입](MCP_TRIPO_VORK_INTEGRATION_REVISION_20261107.md) · [공개 프로젝트 학습](COMMUNITY_PROJECT_ACQUISITION_EPL_20261109.md).

## 1. 사용자 지시 및 적용 규칙
- Blender 조작 시 이미 사용자 PC에 설치했다고 보고된 **Blender Skills: 94 Specialized Skills for Blender Artists** 중 실제 작업과 관련된 전문 스킬을 우선 찾아 참고한다. 스킬을 알아서 선택하고 읽은 뒤, 설치되어 있다고 보고된 기존 Blender MCP 및 실제 Blender API로 작업한다.
- TouchDesigner, Max/MSP/Jitter, Ableton Live도 동일한 skill-aware 방식으로 한다: 사용자 의도 → 앱/버전/대상 프로젝트 관찰 → 관련 전문 스킬 선택 → 기존 MCP/API 실행 → 실제 프로그램에서 결과 검증 → 사용 스킬·실행 증거·실패 기록.
- **스킬은 지식·작업 절차, MCP는 조작 경로**다. 스킬 자체가 앱 실행·연결 성공이나 창작 기법의 원리 학습을 증명하지 않는다. OSC, MIDI, 오디오, 실시간 동기화 및 CW 고유 작품 그래프는 별도.
- **스킬이 있는 기능만 창작 가능하다고 제한하지 않는다.** 스킬이 없거나 미흡하면 공식 API/문서를 조사하고 새로운 노드·스크립트·코드를 제작·검증한다. 기존 창작 철학, Result↔Structure/Fragment/Closure/Branch, 원본 보존/Undo/사용자 직접 정밀 편집 우선.
- 사용자 진술: 네 프로그램의 **MCP는 모두 이미 설치**. 따라서 새 스킬 적용을 위해 MCP 재설치·기존 연결/포트 변경·설정 덮어쓰기를 하지 않는다. Blender 스킬 설치 역시 USER_REPORTED이고 여기서 PC 직접 검증은 하지 않았다.

## 2. 확인한 프로젝트 및 설치 안내
| 앱 | 기술 자료/스킬 | Claude Code 스킬 설치 방법 | 주의 |
|---|---|---|---|
| Blender | [arjun988/blender-skills](https://github.com/arjun988/blender-skills), 94종 소개 | Claude Code: /plugin marketplace add arjun988/blender-skills → /plugin install blender-skills@arjun988 (사용자 설치 완료 보고) | 실제 설치 개수/버전/호환 미검증 |
| TouchDesigner | 제작사 공식 [TDMCPSkills](https://github.com/TouchDesigner/TDMCPSkills), 전문 스킬 19개 | Claude Code: /plugin marketplace add TouchDesigner/TDMCPSkills → /plugin install tdmcp-skills@touchdesigner | **플러그인이 MCP도 자동 등록**하므로 기존 TDMCP와 중복 검사. 스킬만 설치하려면 기존 TDMCP 컴포넌트의 Install For=Claude Code, Install Scope=user, Install Skills 버튼 사용 |
| Max/MSP | [ersatzben/maxmsp-mcp](https://github.com/ersatzben/maxmsp-mcp)의 maxmsp 전문 스킬 | Windows 터미널: npx skills add ersatzben/maxmsp-mcp --skill maxmsp -g -a claude-code | 해당 MCP의 객체 배치·툴 사용 규칙에 특화. 현재 설치된 MCP와 동일 구현/도구명인지 확인 |
| Ableton Live | [Korben00/ableton-producer-skills](https://github.com/Korben00/ableton-producer-skills), 14개 음악제작 스킬 | Windows 터미널: npx skills add Korben00/ableton-producer-skills -g -a claude-code | **Ableton Extension SDK beta 의존**. 기존 Ableton MCP·Producer Pal과 동일 기능/인터페이스라고 가정 금지 |
| Max 참고 | [taylorbrook/MAX-MSP_CC_Framework](https://github.com/taylorbrook/MAX-MSP_CC_Framework), 패치/Gen~·외부 객체 프레임워크 | 전체 프레임워크 macOS 전용. Windows에서는 검증된 독립 SKILL.md 지식만 선택적으로 이식 | 실앱 검증 없는 통째 설치·실행 추천하지 않음 |

두 슬래시 명령은 Claude Code 대화창, npx 명령은 Windows 터미널/PowerShell에서 실행한다. 별도 에이전트의 설치 방법·성공 여부는 혼동하지 않는다. 설치 전 타사 소스 안전성 검토와 기존 스킬 충돌 보호 필요.

## 3. AI가 Blender 조작할 때 필수 루프
1. 작업 대상을 실제 Blender에서 읽는다. 버전, 파일, 선택, 데이터블록·modifier·Geometry Nodes·연결·드라이버 등 현재 구조와 원본을 확인한다.
2. 작업 목표에 맞는 94종 중 **관련된 몇 개만** 스킬 내용과 참조를 읽어 절차/금지사항/검사 지침을 적용한다. 모든 스킬을 무조건 불러오지 않는다.
3. 기존 MCP와 실제 Blender Python/노드 API로 변경. 파괴적 조작·임의 코드 실행·외부 자산 접근은 권한과 복사본/Undo 정책 준수.
4. 실제 앱에서 결과를 관찰하고, 가능한 경우 저장→재열기, 링크·Geometry Nodes 평가, 오류, 렌더/viewport를 검증한다. 결과가 다르면 재검토/수정.
5. 사용 스킬 ID/버전/출처, 실제 수정/검사 증거, 원본과 추정의 차이, 남은 문제를 CW의 기존 기록/지식·Skill Studio/EPL 파이프라인과 연결한다. 단순히 스킬을 읽고 작업한 것을 학습 완료로 표시하지 않는다.

## 4. 다른 앱도 동일한 원칙
- TouchDesigner: TDMCPSkills에서 OP family/GLSL/성능/레이아웃 지침을 선택 → 기존 TDMCP로 실제 TOP/CHOP/POP/SOP/DAT, cook errors, 저장/재열기 검사.
- Max: Max 특유의 message/signal, inlet/outlet 순서, patchlines, subpatch, Gen~·feedback/DSP 안전 규칙을 검사 → 기존 Max MCP로 패치 작업 → 실제 Max 9에서 소리·안전·구조 재검증.
- Ableton: 드럼·MIDI·클립·device·FX 등 음악 제작 스킬은 관련 과제에 활용. 해당 패키지가 요구하는 SDK가 없으면 스킬의 runner 실행 단계를 강제하지 않고 **이미 존재하는 Live MCP/LOM/M4L**의 지원 기능과 실제 가능 작업을 검사해 조작. Live Set은 복사본 사용.
- 작업에 스킬이 없는 경우도 사용자의 의도와 창작 가능성을 우선해 새 코드/알고리즘을 개발할 것.

## 5. 구현 출처 및 수용 조건
- **PD-07, PD-13 / CW-100~110, CW-700~707:** 기존 AI tool registry/전문 앱 실행기에서 skill metadata, 적합성·버전·허가·호환성 선택과 실앱 검사 경로 연결. 기존 MCP 연결 훼손 금지.
- **PD-08A:** Ableton/Max 음악 작업에서 스킬(절차)과 실제 조작 API/실시간 데이터 경로 분리. Live12.3/Max9 샘플 프로젝트 한 개씩 재현.
- **PD-10 / CW-605·606:** Skill Studio에서 외부 스킬 판본, 참조, 승인·호환·실행 결과를 기록. 타사 스킬과 자체 분석·검증으로 만든 스킬을 구분.
- **PK-13~17 / EPL-01:** 커뮤니티 실제 창작 프로젝트는 저작권/보안에 따라 합법 수집·정적분석→격리 실행→원리 실험→실제 생성·검증 가능한 기법/Fragment/Closure 추출. 외부 스킬은 보조 지식.
- **완료 게이트:** Blender에서 스킬 선택+실제 MCP 편집+출력 검증, 스킬 없는 요청도 새로운 코드/절차로 수행 가능한지 검증, TD/Max/Live별 실제 성공과 실패 경계 보고, 기존 MCP/원본 보존 확인. 실사용 검증 전 DONE 표시 금지.

**현재 사실 구분:** 사용자는 Blender 스킬 설치 완료와 네 MCP 설치를 보고했다. 다른 스킬 설치 및 실제 기능 검증은 이 문서를 만들었다는 이유로 완료되지 않는다. 신규 비용/권한/설치/제품 라이선스/기존 MCP 재구성/main 병합을 승인하는 문서가 아니다.
