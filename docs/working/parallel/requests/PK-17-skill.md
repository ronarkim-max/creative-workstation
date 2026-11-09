# PK-17-skill — 도구(Skill) 재사용: 총괄 확인·작은 연결 3가지 (작업자 B4, 2026-11-09)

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

## (3) PK-16 원리 기록을 도구에 잇기 — `requests/PK-16-source-analysis.md` (c) 뒤
(c)로 외부 조각에 `knowledge: KnowledgeRecord[]`가 생기면, App이 라이브러리의 그 기록들을 `SkillTools`에 넘기고 저장할 때
`withEvidence(…, txs, { records })`로 근거 등급을 그대로 옮긴다(지금은 기록이 없어 카드에 "등급 모름"으로 정직하게 나옴).
등록할 때 `linkPrinciples(records, skill)`로 원리 기록의 `linkedSkillRevisions`에 `도구@판`을 더해 같은 칸에 다시 저장(§15.2 — 출처는 하나, 링크만).

## 시험 목록(test-inventory.json에 더할 이름)
- `src/loop/skill-reuse.test.ts` — describe 6 · it 22
- `e2e/skill-reuse.spec.ts` — "조각 재조립 방법을 도구로: B에서 저장 · 재현 확인 · 등록 → C에서 미리 보기(범위 다시 맞춤) → 쓰기 → 실행 취소 한 번"
