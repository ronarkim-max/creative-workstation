# ONE-GRAPH-01 계약 — 구조 하나로(통합 그래프 모델 + 편집) · 2026-11-22

> 사용자(11-22): "구조 탭에 … 우리 구조랑 터치 디자이너 구조랑 맥스 … 블렌더 구조랑 다 따로따로 있는데 이걸 하나로 합칠 수 없나? 따로따로 보는 기능도 있고 하나로 합치는 기능도 있으면 좋은데 … 내가 원하는 대로 노드끼리 연결을 바꾸면서 … 블렌더에 의해서 터치 디자이너가 바뀌는 게 있고 또 맥스에 의해서 블렌더가 바뀌는 게 있고 … 이 연결된 걸 내가 자유자재로 바꿀 수 있는 그런 게 됐으면 좋겠어."
>
> 역할: B1 = 모델·편집(`app/src/model/one-graph.ts`, 브랜치 `claude/one-graph`) · B2 = 화면(`claude/one-graph-ui`)이 이 계약대로.
> **바뀐 점은 이 문서 맨 위 "계약 변경" 절에만 적는다.** 이름을 바꾸거나 빼지 않고 칸을 더하기만 한다.

## 계약 변경(B1 → B2)
- **(자리 바뀜 — 중요)** 파일은 `app/src/loop/one-graph.ts`(형식·`buildOneGraph`·`onlyProgram`·`findPort`·id 함수) + `app/src/loop/one-graph-edit.ts`(`canConnect`·`planOneEdit`·`OneEdit`). model 층에 두면 그물 받기·보내기 노드(loop/mesh.ts readNode·writeNode)·TD 되돌림(loop/td-back.ts)·구조 형식(loop/td-structure.ts TdStructure)·GN 형식(loop/blend-sidecar.ts)을 다시 적어야 해서(중복 잇기 엔진 = OPEN-CREATIVE-SIMPLE 위반) loop 층에 둠. app 층(B2)은 둘 다 import 가능. 이름·형식은 위 계약 그대로.
- (더하기) `canConnect(g, from, to, input?)` — 넷째 인자(선택)를 주면 TD → Blender 잇기 8개 상한까지 미리 봄.
- (더하기) `onlyProgram(g, program)` — 따로 보기(그 프로그램 노드와 그 사이 선만).
- (더하기) `OneGraph.flows` — 프로그램 → 프로그램으로 실제로 가는 길(앱 그래프 안 노드를 거쳐도 한 줄). "합친 보기"에서 앱 중계 노드를 접어 그릴 때 씀. 편집은 여전히 `edges`의 id로.
- (더하기) `OneNode.binds` · `OneNode.role` — 앱 노드 중 바깥 프로그램 값 하나를 가리키는 노드(받기·보내기·잇기 끝)가 가리키는 바깥 노드·포트.
- (더하기) `OnePort.synthetic` — 앱 받기·보내기 노드의 `@ext` 포트(작품 문서에는 없는, 바깥 값과의 묶음을 그리는 자리).
- (더하기) `OnePort.writable` / `OnePort.readable` — 바깥 프로그램 값 포트에서 앱이 실제로 쓸·읽을 길이 있는가(없으면 canConnect가 거절하고 이유를 말함).
- (더하기) `OneEdge.kind`('wire'|'ref'|'bind'|'value'|'picture'|'name') — 선 모양 고르기용.
- (더하기) `OneGraphInput` 선택 칸: `blendGroups` · `pdGraphs` · `tdBackNames` · `stream`.

## 형식(코드 = 정본 `app/src/model/one-graph.ts`)
```ts
export type Program = 'app' | 'td' | 'max' | 'blender' | 'pd' | 'live'
export type OnePort = { id: string; name: string; dir: 'in' | 'out'; kind: 'value' | 'picture' | 'sound' | 'mesh' | 'any'; synthetic?: true; writable?: boolean; readable?: boolean }
export type OneNode = { id: string; program: Program; label: string; type: string; path: string; ports: OnePort[]; group?: string; editable: boolean
  role?: 'read' | 'write' | 'route-end' | 'source' | 'pseudo'; binds?: { node: string; port: string } }
export type OneEdge = { id: string; from: { node: string; port: string }; to: { node: string; port: string }; program: Program | 'cross'; via: string; editable: boolean; why?: string; kind?: 'wire' | 'ref' | 'bind' | 'value' | 'picture' | 'name' }
export type OneFlow = { id: string; from: { node: string; port: string }; to: { node: string; port: string }; via: string; through: string[] /* 거친 앱 노드 id */ }
export type OneGraph = { nodes: OneNode[]; edges: OneEdge[]; flows: OneFlow[]; missing: { program: Program; why: string }[] }
export interface OneGraphInput {
  project: Project
  td?: ExtStructure | null; max?: ExtStructure | null; blender?: ExtStructure | null; live?: ExtStructure | null  // = loop/td-structure TdStructure (structureStores.<src>.get()?.structure)
  blendGroups?: Record<string /*내장 장면 노드 id*/, { ref: GnRef; group: GnGroupShape }[]>  // 사이드카가 읽어 준 GN·재질 그룹(loop/blend-sidecar GnGroup과 같은 모양)
  pdGraphs?: Record<string /*trackId*/, PdGraph>  // 앱 안 Pd가 돌려준 구조(없으면 패치 글에서 추정)
  tdBackNames?: string[]  // TD가 /cw/td 로 보내는 이름들(tdBackValues)
  stream?: { on: boolean }  // 앱 신호 → TD 내보내기가 켜졌나(세션 상태)
}
export function buildOneGraph(input: OneGraphInput): OneGraph
export type OneEdit = { type: 'connect'; from: End; to: End } | { type: 'disconnect'; edge: string } | { type: 'retarget'; edge: string; end: 'from' | 'to'; to: End }
export function planOneEdit(g: OneGraph, e: OneEdit, input: OneGraphInput): { ok: true; ops: Op[]; note: string } | { ok: false; why: string }
export function canConnect(g: OneGraph, from: End, to: End): { ok: boolean; why?: string; via?: string }
```
**쓰는 법(B2):** 입력 = `{ project: store.getSnapshot().document, td: structureStores.td.get()?.structure, max: …max, blender: …blender, live: …ableton, tdBackNames: [...tdBackValues 이름], stream: { on }, blendGroups, pdGraphs }`.  `const r = planOneEdit(g, edit, input); if (r.ok) store.dispatch(transaction(r.ops, r.note))` — 기존 문서 편집기 한 번 = 실행 취소 한 칸(`app/editing.ts transaction`). 바깥 원본 파일은 건드리지 않음(바깥으로 가는 값은 기존 중계기가 그대로 보냄).

## id 규칙
| 무엇 | 노드 id | 포트 id |
|---|---|---|
| 앱(작품) 노드 | `app:<노드 id>` | 작품 포트 id 그대로 · 받기/보내기/잇기 끝 노드에는 `@ext`(synthetic) 하나 더 |
| 음악 트랙(앱) | `app:@track:<trackId>` | out `beat` · in `mod:<moduleId>:<param>` |
| 앱 신호 내보내기 | `app:@stream` | out `sig:<채널>` |
| TD·Max·바깥 Blender·Live 연산자/물체 | `<program>:<path>` | in `wire:<i>` · out `wire` · out `chan:<이름>`(CHOP) · in `par:<이름>`(값 쓰기) · out `val:<이름>`(값 읽기) |
| TD가 보내는 값 | `td:/cw/td` | out `chan:<이름>` |
| Pd 상자 | `pd:<trackId>:<번호>` | in `in:<i>` · out `out:<i>` |
| 내장 Blender GN·재질 노드 | `blender:gn:<장면 노드 id>:<object>/<modifier>/<group>[/<material>]:<노드 이름>` | in `in:<index>` · out `out:<index>` |

## 이어진 길 목록(인벤토리 — 지금 앱에 실제로 있는 것만)
| via | 방향 | 작품 안 정체(정본) | 있는 곳 | 합친 그래프 선 | 편집 |
|---|---|---|---|---|---|
| `internal`(app) | 앱 노드 → 앱 노드 | `composition.edges` | model/commands.ts edge.connect/disconnect | 앱 포트 ↔ 앱 포트 | **예** — edge.connect / edge.disconnect(고쳐 잇기 = 끊기+잇기 한 거래) |
| `mesh` | 바깥 값 → 앱 받기 노드 | source 노드 `external` + 태그 mesh(MESH-01 readNode) — TD CHOP 채널 · Max UI 값 · Blender 값 · Live 값 | loop/mesh.ts · app/mesh-runner.ts | `<program>:<path>`.`chan:`/`val:` → `app:<받기>`.`@ext` | **예** — 잇기 = node.add(readNode)+edge.connect · 끊기 = node.remove(받기 노드, 그 선들 같이) · 고쳐 잇기 = 같은 id로 node.remove+node.add+앱 쪽 선 다시 |
| `mesh` / `maxSend` | 앱 보내기 노드 → 바깥 값 | external 노드 effects external-write(writeNode) — TD 값(td-par, 상수 값만 · 식은 안 덮음) · Max 숫자 상자(`maxSend`) · Blender 값 · Live 값 | 같은 곳 | `app:<보내기>`.`@ext` → `<program>:<path>`.`par:` | **예**(같은 꼴). Live로 보내기는 LIVE-HANG 때문에 첫 그물이 만들지 않음 — 사람이 직접은 가능(경고 글) |
| `mesh` (바깥 → 바깥) | 프로그램 A 값 → 프로그램 B 값 | 받기 노드 + 보내기 노드 + 앱 선 하나(법칙 없이 0..1 그대로 — 사람이 사이에 식을 넣음) | 같은 곳 | flows 한 줄 | **예** — 잇기 = 위 둘 + edge.connect 한 거래 |
| `route` | TD CHOP 채널 → 바깥 Blender 값 | mapping 노드(잇기 id) + TD 채널 external 노드 + Blender 값 external 노드(UCR-FORMAT-Q) | model/links.ts · app/route-runner.ts | `td:<chop>`.`chan:` → `app:<ext-td-…>`.`@ext`, `app:<ext-bl-…>`.`@ext` → `blender:<obj>`.`par:` + 그 사이 앱 선 | **예** — TD 채널 → 바깥 Blender 값 잇기는 link.route.add · 끊기 = link.route.remove · 고쳐 잇기 = 지우고 같은 설정으로 다시 |
| `blenderToTd` | 바깥 Blender 화면(또는 내장 장면 렌더) → TD `/cw_probe/from_blender` | `pictures.blenderToTd`(켜고 끔) | model/links.ts · EMBED-TO-TD-01 | `blender:<root>`.`wire` → `td:…/from_blender`.`wire:0`(picture) | **예** — 끊기·잇기 = link.blenderToTd.set(이 한 쌍만) |
| `stream` | 앱 신호 → TD `/cw_probe/<채널>` Constant CHOP(OSC /cw/<채널>) | 작품에 없음(세션 켜고 끔 · loop/stream.ts SIGNAL_CHANNELS 고정 8개) | app/stream-ui.tsx | `app:@stream`.`sig:<ch>` → `td:/cw_probe/<ch>`.`wire:0` | **아니오** — 채널이 고정·작품 밖(외부 연결 판에서 켜고 끔) |
| `tdBack` | TD가 계산해 보낸 값(OSC /cw/td/<이름>) → 앱 받기 노드 | 받기 노드 external `{td, '/cw/td', chan}`(TD-BACK-01) | loop/td-back.ts | `td:/cw/td`.`chan:<이름>` → `app:<받기>`.`@ext` | **예**(mesh 받기와 같은 꼴) |
| `pdRecv` | TD가 보낸 값 → 앱 안 Pd `[r cw_td_<이름>]` | Pd 패치 글 안 이름(이름으로 이어짐) | loop/td-back.ts pdTdNames | `td:/cw/td`.`chan:<이름>` → `pd:<t>:<i>`.`in:0`(kind name) | **아니오**(선) — Pd 상자 글을 고쳐야 바뀜(이름 잇기) |
| `blendLink` (in) | 음악 트랙 박 → 내장 Blender GN 입력 | `blend.links.inputs`(BLEND-EMBED-01) | model/blend.ts · app/blend-link-run.ts | `app:@track:<t>`.`beat` → `app:<장면>`.`gn:<obj>:<input>` | 끊기·고쳐 잇기 **예**(blend.links 통째 바꾸기) · 새 잇기는 기존 잇기 판(소스 종류 고르기가 필요) |
| `blendLink` (out) | 내장 Blender 잰 값(면적·높이…) → 음악 모듈 값 / Pd `[r 이름]` | `blend.links.outputs`(target moduleId 'pd' = Pd [r param]) | 같은 곳 · model/music-pd.ts PD_LINK_MODULE | `app:<장면>`.`m:<obj>:<measure>` → `app:@track:<t>`.`mod:…` 또는 `pd:<t>:<i>`.`in:0` | **예** — 잇기(잰 값 → Pd [r 이름]) · 끊기 · 고쳐 잇기 = blend.links |
| `maxSend`·`mesh`(잰 값 → 바깥) — BLEND-MAX-01 11-23 | 내장 Blender 잰 값(사이드카가 실제로 평가한 지금 값) → 바깥 프로그램 값(Max 숫자 상자 등) | 보내기 노드 + `app:<장면>`.`m:<obj>:<measure>` → 보내기 `in` 앱 선(사이에 식을 끼워도 됨) | loop/mesh.ts `upstreamBlendMeasures`·`meshStep(…, blendNow)` · app/mesh-runner.ts `blendMeasuresNow` | `app:<장면>`.`m:…` → `app:<보내기>`.`in` + bind → `max:<상자>`.`par:value` | **예** — 기존 'write' 잇기(node.add 보내기 + edge.connect) · 끊기·고쳐 잇기 · 값이 안 왔으면 보내지 않음(사용자 결정 11-23 ①(가)) |
| `internal`(pd) | Pd 상자 → Pd 상자 | 트랙 `pd.patch`의 `connect a o b i;` | model/music-pd.ts | `pd:<t>:<a>`.`out:<o>` → `pd:<t>:<b>`.`in:<i>` | **예** — music.set(패치 글에 connect 더하기/빼기) · 앱이 만든 Pd 패치만 |
| `internal`(gn) | 내장 Blender GN·재질 노드 소켓 → 소켓 | 사이드카 장면(작품에는 편집 기록 blend.edit) | model/blend.ts SidecarEdit link/unlink | `blender:gn:…`.`out:<i>` → `blender:gn:…`.`in:<i>` | **예** — blend.edit link ↔ unlink(되돌리는 짝 정확) · 안쪽 그룹(읽기만)은 아니오 |
| `internal`(td) | TD 선 · 참조 | TD 구조(snapshot) | loop/td-structure.ts | `wire` 선 · `ref` 선 | **아니오** — TD-WRITE는 값만 허락(EXT-ADOPT-Q: OP·선 더하기·빼기 금지) |
| `internal`(max) | Max 패치 선 | Max 구조(cw_max_patch.js 스냅숏) | 같은 형식 | `wire` 선 | **아니오** — 앱에서 Max 선을 바꾸는 길 없음(값 쓰기만) |
| `internal`(blender 바깥) | 부모·수정자 차례·드라이버 참조 | 바깥 Blender 구조 | 같은 형식 | `wire`/`ref` 선 | **아니오** — 바깥 Blender는 값만(BLEND-ALL-01 기본 꺼짐) |
| `internal`(live) | Live 트랙 → 장치 | Live 구조 | 같은 형식 | `wire` 선 | **아니오** |

## 빈 곳(FIX-OR-FEATURE-01 — 만들지 않고 적어 둠. 고치려면 사용자에게 "코드로/새 기능으로" 물음)
1. **TD 선·OP 바꾸기**: 바깥 TD 네트워크의 선을 앱에서 바꾸는 길 없음(값만). → canConnect `ok:false`.
2. **Max 패치 선 바꾸기**: Max 선 더하기·빼기 길 없음(값 쓰기만, Max MCP 연결 미정). → `ok:false`.
3. **바깥 Blender 구조 편집**: 바깥 Blender는 값만(내장 장면은 GN 선까지 됨).
4. **TD 값(일반 매개변수) 읽기**: 받기는 TD CHOP 채널(또는 /cw/td 되돌림)만 — TD 매개변수 값은 읽어 오는 길이 없음(쓰기만).
5. **TD 그림(TOP) → 앱/Blender 그림**: 그림 길은 Blender → TD 하나뿐. 그 밖의 그림(picture)·소리(sound)·메시(mesh) 프로그램 사이 잇기는 없음 → `ok:false`.
6. **앱 신호 내보내기(stream)**: 채널이 고정 8개·세션 설정이라 선으로 바꿀 수 없음.
7. **Pd [r cw_td_이름] ← TD**: 이름으로만 이어짐 — 선 끊기·잇기는 Pd 상자 글 고치기로.
8. **음악 박 → 내장 GN 새 잇기**: 소스 종류(박·재료·확률)를 고르는 판이 필요해 합친 그래프에서는 끊기·고쳐 잇기만.
9. **Pd 상자 입·출구 수**: 앱 안 Pd가 돌려준 구조(pdGraphs)가 없으면 패치 글에서 추정(이어진 곳 + 아는 상자) — 추정이라고 표시(`OneNode.type`에 '(추정)').
