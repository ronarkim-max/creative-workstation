---
name: max-msp-reference
description: Max/MSP/Jitter/gen~ 지식 참고(Max 9·9.2). .maxpat를 글로 쓰거나 고칠 때, gen~ codebox(GenExpr)를 쓸 때, Max 콘솔 오류를 풀 때, trigger·int 잘림·MC applyvalues·poly~·jit.expr @cache 같은 조용한 실패를 피할 때, Max 9.2 새 물체·v8 API를 쓸 때 쓴다. 르네트의 Max 다리(integrations/live-max, max_receiver.js, maxmsp-mcp)와 작품 Max 쪽 작업에 쓴다.
---

# Max/MSP 참고 (르네트 입구)

이 폴더의 `references/` 네 파일은 taylorbrook/MAX-MSP_CC_Framework(MIT)의 지식 문서를 그대로 들인 것이다(SOURCE.md). 그 프레임워크의 에이전트 스킬들은 그 저장소의 파이썬 엔진·물체 DB를 불러야 돌아가서 들이지 않았다 — 이 SKILL.md는 우리가 쓴 입구다.

## 언제 무엇을 읽나

| 할 일 | 읽을 파일 |
|---|---|
| 패치 제어 논리·MC·poly~·Jitter·UI 상자에서 조용히 틀리는 것을 피하기 | `references/proven-forms.md` |
| Max 콘솔 오류 글(`No such object`, `doesn't understand`, gen~ 컴파일 실패 등) 원인·고침 | `references/troubleshooting.md` |
| gen~ codebox / `.gendsp` / `mc.gen~` 코드 쓰기 | `references/genexpr-rules.md` |
| Max 9.2·9.2.1 새 물체·메시지·v8(fetch·http·WebSocket·MaxFFT) | `references/max-9.2-changes.md` |

## 읽을 때 지킬 것

- **근거 표시를 본다.** 각 줄의 `[bundle]`(Max 안 문서에서 읽음) · `[confirmed]`(Max에서 사람이 확인) · `[observed]`(보였으나 따로 확인 안 됨) · `[notes]`(릴리스 노트만 — Max에서 시험 전에는 믿지 말 것)를 그대로 믿음 정도로 쓴다. 르네트 결과 보고에도 같은 구분(실제/추정)을 쓴다.
- **본문의 엔진 이름은 여기 없다.** `ObjectDatabase`·`validate_patch`·`add_gen()`·`CLAUDE.md` 규칙 같은 말은 원 프레임워크 것이다. 같은 확인은 Max 안 참조 문서(refpage·help 패치)나 살아 있는 Max에서 한다.
- **경로가 macOS 기준이다.** `C74/` = `/Applications/Max.app/Contents/Resources/C74/`. 르네트 PC는 Windows라 Max 설치 폴더 아래 같은 `resources/C74/...` 구조를 **직접 찾아 확인**한다(경로를 짐작하지 않음).
- **패치를 열어 보지 않고 '된다'고 하지 않는다.** .maxpat JSON은 Max가 열 때만 틀린 곳(없는 물체·끊긴 선)이 드러난다. 르네트 다리로 Max에 지었으면 `get_objects_in_patch` 같은 읽기로 다시 확인하고, 소리는 신호 안전(`check_signal_safety`)부터.
- 원본 보호: 사용자 패치를 고칠 때는 사본에서, 고친 뒤 diff가 의도한 것만인지 본다(proven-forms의 "no global apply_layout" 줄과 같은 뜻).

## 함께 쓸 것

- 르네트 Max 다리 코드: `integrations/live-max/`, `integrations/max_receiver.js`, 허브 `integrations/mcp_hub.py`(maxmsp-mcp 구조 도구만 허락).
- 도구·확장 쓰는 법 총괄: `renat-tools` 스킬. 다른 스킬 고르기: `find-skills` 스킬.
