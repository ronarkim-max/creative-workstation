# 요청 PK-15 → 총괄: `.maxpat` 읽어 들이기(데스크톱, 읽기만 + 분석 사본) · 새 패치로 내보내기 · 라이브러리 자리 · 화면 입구

작성: 작업자 C3(PK-15) · 2026-11-09 · 브랜치 `claude/pk-15-maxpat`(기준 ee42a67).
근거: BUILD_SPEC §15-1 "사용자 원본을 **읽기 전용·해시**로 보존하고 별도 분석 사본 생성" · §15-8 "기존 원본 A는 해시로 변화 없음 확인" · §15.2 "데이터베이스를 새로 4개 만들지 않는다" · §16(A)-1 "사용자 원본이면 기본 사본" · PK-18 계약 v0.1(user-file = 승인 + 사본 먼저).
분석 엔진은 내 파일(`app/src/loop/maxpat-*.ts`)에 다 있고 시험됨(unit 33). 아래는 **총괄·D2 소유 파일**이라 고치지 않고 요청한다. 모두 읽기 또는 **새 파일만**(wx) — 원본 .maxpat에 쓰는 길은 없음(`MAXPAT_WRITE_ENABLED = false`, 바꾸는 것은 사용자 결정).

## 1. `desktop/connections.cjs` + `main.cjs` + `preload.cjs` + `app/src/app/connections.ts` — `maxpatIntake` (읽기만)
사람이 고른 파일 하나를 읽고, 같은 폴더의 **이름이 맞는** 이웃 파일만(추상화·목소리 패치·gen·스크립트) 같이 읽어 앱에 넘긴다. 원본 폴더에는 아무것도 쓰지 않는다.
```js
// connections.cjs
const MAXPAT_MAX = 4_000_000, NEIGHBOR_MAX = 1_000_000, NEIGHBORS_MAX = 64;
const maxpatIntakeDir = () => require('node:path').join(require('node:os').homedir(), 'Documents', 'Creative-Workstation', 'maxpat-intake');
/** main이 dialog.showOpenDialog로 사람이 고른 경로를 넣는다(렌더러는 경로를 정하지 못함) */
async function maxpatIntake(input, chosenPath /* main이 대화상자로 받은 것 */) {
  exactKeys(input, ['want'], 'maxpat intake');           // want: 렌더러가 분석에서 찾은 이웃 이름 목록(최대 64) — 첫 부름은 []
  const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
  if (!chosenPath || !/\.(maxpat|maxhelp|amxd)$/i.test(chosenPath)) return { status: 'rejected', detail: '.maxpat 파일을 골라 주세요' };
  const st = fs.statSync(chosenPath); if (!st.isFile() || st.size > MAXPAT_MAX) return { status: 'rejected', detail: '파일이 아니거나 4 MB보다 커요' };
  const bytes = fs.readFileSync(chosenPath);                // 읽기만
  const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');   // 디스크 바이트 지문(BOM·줄바꿈까지)
  const dir = path.dirname(chosenPath), name = path.basename(chosenPath);
  // 분석 사본(§15-1): 원본 옆이 아니라 앱 폴더에, 지문 이름으로, 있으면 덮지 않음
  const copyDir = maxpatIntakeDir(); fs.mkdirSync(copyDir, { recursive: true });
  const copy = path.join(copyDir, `${sha256.slice(0, 12)}-${name.replace(/[^\w가-힣.-]+/g, '_')}`);
  try { fs.writeFileSync(copy, bytes, { flag: 'wx' }); } catch (e) { if (e.code !== 'EEXIST') throw e; }
  const bundle = {};
  for (const want of (input.want || []).slice(0, NEIGHBORS_MAX)) {
    if (typeof want !== 'string' || !/^[\w.~ -]{1,120}\.(maxpat|gendsp|js|json|txt)$/i.test(want) || want.includes('..')) continue;   // 이름만(경로 아님)
    const p = path.join(dir, want);
    try { const s = fs.statSync(p); if (s.isFile() && s.size <= NEIGHBOR_MAX) bundle[want] = fs.readFileSync(p, 'utf8'); } catch {}
  }
  return { status: 'read', name, text: bytes.toString('utf8'), sha256Bytes: sha256, copy, bundle };
}
```
- IPC `cw:maxpat-intake` → main이 `dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: 'Max patch', extensions: ['maxpat', 'maxhelp'] }] })`로 경로를 받아 `maxpatIntake(input, path)`. 두 번째 부름(이웃 받기)은 같은 경로를 main이 기억해 씀(렌더러가 경로를 못 바꿈).
- `connections.ts`: `maxpatIntake?(input: { want: string[] }): Promise<{ status: 'read' | 'rejected' | 'cancelled'; name?: string; text?: string; sha256Bytes?: string; copy?: string; bundle?: Record<string, string>; detail?: string }>`
- 앱 쪽 흐름: `intakeMaxpat(text, name)` → `analysis.deps`에서 `missing`인 이름을 `want`로 다시 부름 → `intakeMaxpat(text, name, bundle)`.
- 소리 파일(.wav 등)은 **안 읽음**(크고, 지금 분석은 "있음/없음"만 필요) — `want`에 넣지 않는다. 있음 확인만 필요하면 `exists` 목록을 따로(후속).
- 시험(제안, `desktop/maxpat-intake.test.cjs` — 내가 써도 됨, 승인되면): 임시 폴더에 A·voice.maxpat → 읽기 + 분석 사본 생김 + 원본 mtime·sha 그대로 · `../x.maxpat`·절대 경로 `want` 무시 · 4 MB 넘는 파일 거절 · 사본이 이미 있으면 덮지 않음.

## 2. `desktop/connections.cjs` — `maxNewPatchFromText` (새 파일만)
`fragmentToMaxpat()`가 만든 글을 기존 `maxNewPatch`와 같은 폴더(`max-rules`)에 **새 파일**로(wx) 쓰고 운영체제로 연다. 원본에는 쓰지 않는다.
```js
async function maxNewPatchFromText(input) {
  exactKeys(input, ['text', 'name'], 'Max new patch from fragment');
  if (typeof input.text !== 'string' || input.text.length > 512 * 1024) throw new TypeError('text must be a .maxpat text under 512 KiB');
  let doc; try { doc = JSON.parse(input.text); } catch { throw new TypeError('text is not JSON'); }
  if (!doc || typeof doc.patcher !== 'object' || !Array.isArray(doc.patcher.boxes)) throw new TypeError('not a Max patcher');
  // (같은 maxRulesDir · stamp · wx · maxOpener — maxNewPatch와 같은 몸통)
}
```
- **주의(안전)**: 조각에 `js`·`node.script`·`loadbang`이 있으면 Max가 열 때 그 패치가 돈다(사용자가 자기 패치를 여는 것과 같음). 그래서 열기는 사람이 누를 때만, 단추 옆에 "이 조각에 스크립트 N개 — 열면 Max에서 돔"(앱이 `analysis.code`의 script-file 수로 알림).

## 3. `app/src/loop/library.ts`(D2 소유 — 저장 형식 변경은 총괄 승인) — `maxpats` 칸
라이브러리 저장본에 선택 칸 `maxpats: MaxpatLibraryEntry[]`를 더한다(옛 저장본은 없으면 `[]`). 항목은 **조각을 새 .maxpat 글로** 담고(출처 SHA-256·상자 id·담은/못 담은 것·원리 기록), 다시 읽을 때 `readMaxpatLibraryEntry()`가 그 글을 `parseMaxpat`로 다시 검사 → 깨진·조작된 항목은 버림(별도 검사기 없음). 모양·읽기는 `maxpat-capability.ts`에 있고 시험됨(`PK-15 라이브러리 항목 …`).
```ts
// library.ts LibraryState
maxpats: MaxpatLibraryEntry[]   // 새 칸, 선택
// readLibrary: maxpats = Array.isArray(raw.maxpats) ? raw.maxpats.map(readMaxpatLibraryEntry).filter(Boolean).map((r) => r!.entry) : []
// addMaxpat(s, e) / removeItem·renameItem이 maxpats도 봄
```
- 크기: 항목 하나 512 KiB 상한(`MAXPAT_ENTRY_MAX_CHARS`) — localStorage 몫을 넘지 않게 D2가 전체 상한을 정함.
- 원리 기록(KnowledgeRecord §15.2)은 그 항목 안 `knowledge`로(새 저장소 아님). Skill·Generator 링크는 비어 있음(PK-17).

## 4. 화면 입구(총괄 / PK-19) — `td-structure-view.tsx` Max 탭
"Max 파일 읽기(읽기만)" 단추 하나 → 1번 → 분석 → 기존 `TdStructureView`에 `toStructure(analysis, 패치)`를 **파일 보기**로(다리의 실행 중 구조와 다른 탭/표시 — 섞지 않음, `compareRuntime`으로 차이 줄) · 상자를 고르면 `ruleFromMaxpat` 결과·`compareRule` 100개·`intervene` 기여를 기존 MaxRuleTaker 자리에 · "조각으로" → `tearMaxpat` → 3번 · "새 Max 패치로" → 2번 · gen 상자면 "식 소리로 꽂기"(`transplantGenOps`). 모든 꽂기는 기존 `store.dispatch` 한 거래(실행 취소 한 칸).
- 근거 등급 글자(`GRADE_SAYS`)를 그대로 보임: 파일에 적힘 / 우리가 짜 맞춤 / 모름.

## 5. `app/test-inventory.json` — 새 시험 이름(통합 때)
`src/loop/maxpat-source.test.ts` 5 · `maxpat-analyze.test.ts` 9 · `maxpat-rule.test.ts` 10 · `maxpat-capability.test.ts` 9 (이름은 PR 본문).

## 하지 않은 것(일부러)
- `external-fragment.ts`의 `ExternalItem.source`에 'max'를 더하지 않음 — TD·Blender 조각은 다리 스냅숏(TdOp) 모양이고, Max 파일 조각은 입구 번호·하위 패치·코드·preset을 담아야 해서 그 모양에 넣으면 잃는다. 대신 3번(같은 라이브러리, 다른 칸).
- `cw_max_patch.js`(다리)는 바꾸지 않음: 저장 파일은 데스크톱이 직접 읽는 편이 크기 제한(CWC1 틀)·Max 스레드 부담이 없음. 실행 중 비교는 다리의 기존 구조 스냅숏(⟨저장 전⟩ 표시)으로 충분(`compareRuntime`).
