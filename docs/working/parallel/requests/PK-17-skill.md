# PK-17-skill — 도구(Skill) 재사용: 총괄 확인·작은 연결 (작업자 B4, 2026-11-09)

PK-17 코드는 `app/src/loop/skill.ts`·새 `skill-evidence.ts`·새 `skill-apply.ts`(+시험)와 `app/src/app/skill-tools.tsx` 안에 있다.
아래가 없어도 지금 그대로 동작한다(새 칸은 라이브러리 `cleanSkills`가 이미 남기므로 `library.ts` 변경 없음 · 저장 형식 `model/**` 변경 없음).

## (0) **결함(데이터 잃음, 급함): 앱을 다시 켜면 저장한 도구가 모두 사라짐** — `app/src/app/library-backend.ts`(소유 미지정 → 총괄)
원인: LIB-STORE-Q(CW-204)로 라이브러리를 IndexedDB/파일로 옮긴 뒤, 켤 때 읽은 것과 지금 것을 맞추는 `mergeLibraries`가
`{ version, items, externals }`만 돌려준다 → **`skills`(도구)와 `controls`가 버려짐**. 다음 저장 때 그 빈 상태가 저장소에 써져 영영 잃는다.
재현(e2e, 이 세션): `/?start=example`에서 Mapper Amount 바꾸기 → 도구로 저장 → IndexedDB에 skills 있음(확인) → `page.goto('/?start=example')` → 도구 고르기 칸 없음.
PK-10까지는 도구를 다시 켜서 쓰는 시험이 없어 드러나지 않았다. 내 e2e는 그래서 앱 안에서 작품을 바꾼다(명령 검색 "예제로 시작").
```ts
// library-backend.ts mergeLibraries — 도구·조절도 같은 규칙(저장소 것 + 이번 실행에서 그 전에 더한 것, ID가 없는 것만)
export function mergeLibraries(stored: LibraryState, current: LibraryState): LibraryState {
  const ids = new Set(stored.items.map((i) => i.id)), ext = new Set(stored.externals.map((i) => i.id))
  const sk = new Set((stored.skills ?? []).map((s) => s.id))
  const skills = [...(current.skills ?? []).filter((s) => !sk.has(s.id)), ...(stored.skills ?? [])]
  const controls = stored.controls ?? current.controls   // controls 모양(LibraryState.controls)에 맞게 — ID가 있으면 skills처럼
  return { version: 1, items: [...current.items.filter((i) => !ids.has(i.id)), ...stored.items], externals: [...current.externals.filter((i) => !ext.has(i.id)), ...stored.externals], ...(skills.length ? { skills } : {}), ...(controls ? { controls } : {}) }
}
```
시험(총괄): `library-backend.test.ts`에 "저장소의 skills·controls가 merge 뒤에도 남음" · e2e: 도구 저장 → `page.goto` → 도구 고르기에 그 도구(그 뒤 `skill-reuse.spec.ts`의 작품 바꾸기를 `page.goto('/?start=example')`로 되돌려도 됨).

## (1) 소유 확인: `app/src/app/skill-tools.tsx`
PARALLEL_PLAN 4절 어느 작업자 목록에도 없고, 스펙 PK-17 "파일" 줄에 있다(`app/src/app/skill-tools.tsx`). 새 패널을 만들지 않으려고 기존 도구 자리를 고쳤다.
총괄이 이 파일을 PK-17 소유로 보지 않으면 이 PR의 그 파일 변경을 총괄 커밋으로 옮겨 달라(내용 그대로 — 카드·미리 보기·시연으로 더하기·판 표시).

## (2) 외부 프로그램 상태를 실제 연결 상태로 — `app/src/app/App.tsx`
지금 `skill-tools.tsx`는 `window.creativeConnections`가 없으면 모든 외부 프로그램을 'not-connected', 있으면 'unknown'으로 보고(→ 미리 보기가 막고 사람이 "없이 더하기"를 고름).
App이 이미 가진 연결 상태(TD·Blender 그림 상태, Live/Max 다리 상태)를 넘기면 붙어 있을 때 막지 않는다.
```tsx
// App.tsx (792줄 근처) — SkillTools에 prop 하나
<SkillTools … external={{ td: tdConnected ? 'connected' : 'not-connected', 'td-par': tdConnected ? 'connected' : 'not-connected', blender: blenderConnected ? 'connected' : 'not-connected', ableton: 'unknown', max: 'unknown', midi: midiReady ? 'connected' : 'unknown' }} />
```
`skill-tools.tsx` 쪽은 `external?: Partial<Record<Program, ExternalStatus>>` prop을 받아 `externalStatus()` 대신 쓰면 된다(그 한 줄은 승인되면 내가 넣음).
시험: jsdom에서 prop 'connected'면 TD 노드가 있는 도구의 미리 보기 data-ok=true.

## (3) PK-16 원리 기록을 라이브러리에 남기기 — `app/src/app/td-structure-view.tsx`("이 파일의 원리", PR #78 통합분)
지금 [작품에 넣기]는 `recordOf`로 만든 `KnowledgeRecord`를 식 노드로만 넣고 **기록은 버린다** → 도구로 저장해도 근거 등급을 옮길 곳이 없어 카드가 "등급 모름"(지어내지 않음).
`skill-tools.tsx`는 이미 라이브러리 외부 조각의 `knowledge` 칸(PK-16 (c))을 읽어 `withEvidence(…, { records })`로 등급을 그대로 옮기고, 저장할 때
`linkPrinciples`로 그 기록의 `linkedSkillRevisions`에 `도구@판`을 더해 같은 칸에 다시 쓴다. 남은 것은 넣을 때 기록을 그 칸에 두는 것:
```ts
// td-structure-view.tsx — 작품에 넣기 성공 뒤(library를 prop으로 받거나 App이 onKnowledge 콜백으로)
const ext = library.state.externals.find((e) => e.source === read.meta.app && e.file === read.meta.file) // 같은 원본의 외부 조각
// 없으면 원리 기록만 담는 외부 조각 하나(구조 스냅숏 없이) — 또는 App이 정한 자리. cleanKnowledge가 다시 확인함
library.commit({ ...library.state, externals: library.state.externals.map((e) => e === ext ? { ...e, knowledge: [...(e.knowledge ?? []), rec].slice(-16) } : e) })
```
시험: 넣기 → 도구로 저장 → 카드 원리 줄 등급 = SOURCE_VERIFIED+RECONSTRUCTED(unit은 이미 `skill-reuse.test.ts` "들여온 원리"가 기록이 있을 때를 확인).

## (4) 붙인 조각의 출발 상태(STATE-DEFAULT-01) — `App.tsx` 한 줄
도구로 조각을 붙이면 `previewSkill`이 라이브러리의 그 조각 항목(lineage)에서 뜯은 순간 상태를 찾아 `stateFor`(새 노드 → 기록)를 낸다(도구에 상태를 복사하지 않음).
결과 바퀴 장부에 넣는 길은 App의 `simLive.pendingState`(조각 붙이기 `assembleFragment`와 같은 길)라 prop 하나:
```tsx
<SkillTools … onPendingState={(m) => { for (const [id, snap] of m) simLive.pendingState.set(id, { snap, apply: applyState as never }) }} />
```
없으면 지금처럼 처음부터이고 알림이 "조각 상태는 처음부터(앱 연결 대기)"라고 말함. 시험: e2e `skill-reuse.spec.ts`에 쓴 뒤 알림 "뜯은 순간 상태에서" 확인 한 줄(반영되면 내가 넣음).

## (5) PK-15 Max에서 옮긴 식 노드에 원리 표시 — `app/src/loop/maxpat-capability.ts`(C 소유 → 총괄 경유)
PK-16 `applyPrinciple`은 넣는 식 노드에 `principle:<principleId>` 태그를 달아 도구가 그 원리 기록을 찾는다(`skill-evidence principleIdsOf`).
PK-15 `transplantRuleOps`·`transplantGenOps`는 `['from-maxpat', 'structure'|'gen']`만 달아 **Max에서 옮긴 규칙을 도구로 저장해도 원리 줄이 생기지 않는다**(등급을 지어내지는 않음 — 빠질 뿐).
```ts
// maxpat-capability.ts — 선택 인자 하나(없으면 지금과 같음)
export function transplantRuleOps(rule: MaxpatRule, o: { id: string; from?: …; to?: …; at?: …; principleId?: string }): Op[] {
  … n.tags = ['from-maxpat', 'structure', ...(o.principleId ? [`principle:${o.principleId}`.slice(0, 120)] : [])]
// transplantGenOps도 같은 모양(o.principleId) — 부르는 쪽은 maxpatKnowledge(…).principleId / genKnowledge(…).principleId를 넘김
```
그리고 Max 원리 기록이 라이브러리에 남아야(요청 PK-15-maxpat 3절 `maxpats`/외부 조각 칸) 화면 도구가 그 등급을 옮긴다 — 지금 `skill-tools.tsx`는 `externals[].knowledge`를 읽음.
Max 기록이 다른 칸에 들어가면 그 칸도 읽도록 내가 한 줄 더함(`records = [...externals.knowledge, ...maxpats.knowledge]`).
시험(이미 있음): `skill-reuse.test.ts` "들여온 원리(PK-15 .maxpat)" 2개 — 표시가 있으면 카드 등급 = Max 기록 그대로(EXPERIMENT_SUPPORTED 없음)·출처 max 파일·기록에 도구@판·C에서 같은 식, 표시가 없으면 원리 줄 없음.

## 시험 목록(test-inventory.json에 더할 이름)
- `src/loop/skill-reuse.test.ts` — describe 8 · it 27
- `e2e/skill-reuse.spec.ts` — "조각 재조립 방법을 도구로: B에서 저장 · 재현 확인 · 등록 → C에서 미리 보기(범위 다시 맞춤) → 쓰기 → 실행 취소 한 번"

## 반영 상태(총괄, 2026-11-09 18:4x)
- (0) 반영(이전 커밋 — `mergeLibraries`가 skills·controls를 id로 합침 + 시험).
- (1) `skill-tools.tsx`는 PK-17 소유로 봄(PR #83 그대로 통합).
- (2) **보류** — 앱에 "지금 TD·Blender가 실제로 붙어 있음"을 말할 정직한 신호가 없음(마지막 구조·그림 기록뿐). 그걸로 'connected'라 하면 지어낸 상태. 지금 'unknown'은 미리 보기를 막고 사람이 고르게 하는 안전 쪽. 다리 생존 신호 자리가 생기면 다시.
- (3) **보류 — 사용자 질문(FIX-OR-FEATURE-01)**: 원리 기록을 둘 라이브러리 자리가 지금 외부 조각뿐이고 조각에 원본 파일 칸이 없음 → 어느 조각에 붙일지 못 정함. "원리 기록만 담는 빈 조각"은 라이브러리 화면을 바꾸는 새 기능.
- (4) 반영(938f828 — App이 `onPendingState`를 넘김). e2e 알림 확인 줄은 아직.
- (5) 반영(938f828 — `principleId` 선택 인자, 시험이 손으로 태그 붙이던 것을 실제 인자로 바꿈). 화면에서 Max 규칙을 옮기는 쪽이 이 인자를 넘기는 것은 PK-15 후속.
- (3) **갱신(2026-11-11):** 위 "보류"는 낡음 — 그 뒤 사용자가 "코드로"로 정해 반영됨(커밋 메시지 "PK-17 요청 (3) 사용자 '코드로'": 원리 기록을 라이브러리 원리 칸에, 화면은 그대로).
