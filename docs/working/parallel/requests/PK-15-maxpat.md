# 요청 PK-15 → 총괄: `.maxpat` 분석 사본·읽어 들이기 · 새 패치로 내보내기 · 라이브러리 자리 · 화면 입구 · 원리 기록 출처 칸 · 다리 파일 경로

작성: 작업자 C3(PK-15) · 2026-11-09 · **C4·C5가 고침(같은 날 14:3x)** — 사용자 결정 2026-11-09 13:59(PK16-Q1~Q3 · STATE-DEFAULT-01)과 통합된 PK-16(b)(작업자 B3 `desktop/source-intake.cjs`)에 맞춰 1·2·3절을 바꾸고 6·7절을 더함.
브랜치 `claude/pk-15-maxpat`(통합 9ed0340 merge 뒤).
근거: BUILD_SPEC §15-1 "사용자 원본을 **읽기 전용·해시**로 보존하고 별도 분석 사본 생성" · §15-8 "기존 원본 A는 해시로 변화 없음 확인" · §15.2 "데이터베이스를 새로 4개 만들지 않는다" · §16(A)-1 "사용자 원본이면 기본 사본" · PK-18 계약 v0.1(user-file = 승인 + 사본 먼저) ·
**PK16-Q1 = 앱이 사본을 직접 열지 않음(사람이 엶) · PK16-Q2 = 사본은 원본과 같은 폴더(덮지 않음) · PK16-Q3 = 사본 개입 실험은 PK-18 실기기 T1~T6 뒤** — 총괄 지시(14:17)로 .maxpat 사본에도 같게 적용.
분석 엔진은 내 파일(`app/src/loop/maxpat-*.ts`)에 다 있고 시험됨(unit 39). 아래는 **총괄·B3·D2 소유 파일**이라 고치지 않고 요청한다. 원본 .maxpat에 쓰는 길은 없음(`MAXPAT_WRITE_ENABLED = false`), 사본 실험도 꺼짐(공용 `EPL_SOURCE_EXPERIMENTS = false`).

## 1. 분석 사본·읽기 — **PK-16(b) `desktop/source-intake.cjs`를 넓힘**(새 통로를 따로 만들지 않음)
옛 안(C3: 앱 폴더 `maxpat-intake`에 지문 이름 사본)은 **PK16-Q2와 달라 버림** — 사본은 원본 옆이어야 상대 이름으로 찾는 추상화·poly~ 목소리·gen 파일이 원본처럼 찾아진다.
B3의 `source-intake.cjs`(지금 B3 worktree `pk-16b-intake`, 통합 전)가 이미 하는 것: 사람이 운영체제 열기 창에서 원본을 고름 → 원본 sha256(읽기만) → 같은 폴더에 `<이름>.cw-analysis-YYYYMMDD-HHMMSS[-n]<확장자>`(COPYFILE_EXCL — 덮지 않음) → 사본 sha256 → 원본 다시 재서 그대로인지 → 기록(앱 데이터 폴더). **앱은 그 프로그램에서 파일을 열지 않음(Q1).** .maxpat은 여기에 두 가지만 더하면 된다:
```js
// source-intake.cjs
const ALLOWED = new Map([['.blend', 'blender'], ['.toe', 'touchdesigner'], ['.maxpat', 'max'], ['.maxhelp', 'max']]);
const MAXPAT_MAX = 4_000_000, NEIGHBOR_MAX = 1_000_000, NEIGHBORS_MAX = 64;
// createSourceIntake(...) 반환 묶음에 하나 더 — 기록한 사본만 읽음(기록에 없는 경로는 읽지 않는다는 B3 규칙 그대로)
readMaxpat: safe(async (input) => {
  if (!input || typeof input !== 'object' || Object.keys(input).some((k) => k !== 'id' && k !== 'want')) return { status: 'rejected', detail: '{id, want}만' };
  const r = store.get(String(input.id)); if (!r || r.app !== 'max') return { status: 'unknown-id' };
  const st = await fs.promises.stat(r.copyPath); if (!st.isFile() || st.size > MAXPAT_MAX) return { status: 'rejected', detail: '4 MB보다 커요' };
  const bytes = await fs.promises.readFile(r.copyPath);                        // 사본(읽기만) — 원본은 다시 열지 않음
  const sha = crypto.createHash('sha256').update(bytes).digest('hex');
  if (sha !== r.copySha256) return { status: 'copy-changed', detail: '사본이 기록 뒤 바뀜(누가 Max에서 저장?) — 새 사본을 만들어 주세요' };
  const dir = path.dirname(r.copyPath), bundle = {};                          // Q2: 사본 폴더 = 원본 폴더 → 이웃 이름이 그대로
  for (const want of (Array.isArray(input.want) ? input.want : []).slice(0, NEIGHBORS_MAX)) {
    if (typeof want !== 'string' || !/^[\w.~ -]{1,120}\.(maxpat|gendsp|js|json|txt)$/i.test(want) || want.includes('..')) continue;   // 이름만(경로 아님)
    if (want.includes('.cw-analysis-')) continue;                               // 우리 사본끼리 섞지 않음
    try { const p = path.join(dir, want), s = await fs.promises.stat(p); if (s.isFile() && s.size <= NEIGHBOR_MAX) bundle[want] = await fs.promises.readFile(p, 'utf8'); } catch {}
  }
  return { status: 'read', name: path.basename(r.originalPath), text: bytes.toString('utf8'), sha256Bytes: sha, record: r, bundle };
}),
```
- main.cjs 열기 창 filters에 `{ name: 'Max patch', extensions: ['maxpat', 'maxhelp'] }` · IPC `cw:source-intake-read-maxpat` · preload `sourceIntakeReadMaxpat` ·
  connections.ts `sourceIntakeReadMaxpat?(input: { id: string; want: string[] }): Promise<{ status: string; detail?: string; name?: string; text?: string; sha256Bytes?: string; record?: IntakeRecord; bundle?: Record<string, string> }>`.
- 앱 쪽 흐름(내 코드, 있음): `intakeMaxpat(text, name)` → `analysis.deps`의 `missing` 이름을 `want`로 다시 → `intakeMaxpat(text, name, bundle)`. 원리 기록의 `sourceArtifactHash`는 `sha256Bytes`(디스크 바이트) — 앱 글 지문과 다르면 `compareRuntimeOnIntake`가 그렇다고 말함(줄바꿈·BOM).
- 소리 파일(.wav 등)은 **안 읽음**(지금 분석은 "있음/없음"만). `.amxd`는 넣지 않음(바이너리 머리 — 형식 확인 전).
- 시험(제안, B3의 `source-intake.test.cjs`에 더함): 임시 폴더 A.maxpat·voice.maxpat → 사본이 같은 폴더·덮지 않음·원본 바이트/시각 그대로 · readMaxpat이 기록한 사본만 · `../x.maxpat`·절대 경로·`.cw-analysis-` 이름 `want` 무시 · 사본이 바뀌면 copy-changed · 4 MB 넘으면 거절.
- **Q1 주의(Max에서만 다른 점)**: Max는 파일을 열어도 지금 패치가 닫히지 않지만, 지시대로 똑같이 "사람이 엶"으로 둔다 — 분석은 파일에서 하므로 Max가 열 필요가 없다. 실행 중 비교(R3)를 할 때만 사람이 사본을 Max에서 열고, 열린 패치가 사본인지는 PK-16 `checkIntake`로 확인(내 `compareRuntimeOnIntake`, 7절 필요).

## 2. `desktop/connections.cjs` — `maxNewPatchFromText` (새 파일만, **열지 않음**)
`fragmentToMaxpat()`가 만든 글을 기존 `maxNewPatch`와 같은 폴더(`max-rules`)에 **새 파일**로(wx) 쓴다. 원본에는 쓰지 않는다.
**바꾼 점(C4·C5): 운영체제로 열지 않는다**(옛 안은 열었음). PK16-Q1의 뜻(앱이 사람 작업 중인 프로그램 창을 대신 열지 않음)을 새 패치에도 같게 — 경로를 돌려주고 화면은 "폴더에서 보기"(`shell.showItemInFolder`)만. 여는 것은 사람.
```js
async function maxNewPatchFromText(input) {
  exactKeys(input, ['text', 'name'], 'Max new patch from fragment');
  if (typeof input.text !== 'string' || input.text.length > 512 * 1024) throw new TypeError('text must be a .maxpat text under 512 KiB');
  let doc; try { doc = JSON.parse(input.text); } catch { throw new TypeError('text is not JSON'); }
  if (!doc || typeof doc.patcher !== 'object' || !Array.isArray(doc.patcher.boxes)) throw new TypeError('not a Max patcher');
  // 같은 maxRulesDir · stamp · flag 'wx'(덮지 않음) — maxOpener는 부르지 않음. 반환 { status: 'written', path }
}
```
- **주의(안전)**: 조각에 `js`·`node.script`·`loadbang`이 있으면 사람이 Max에서 열 때 돈다(자기 패치를 여는 것과 같음). 화면은 "이 조각에 스크립트 N개 — 열면 Max에서 돔"(앱이 `analysis.code`의 script-file 수로 알림).
- 새 패치는 기본으로 **담은 상태**를 가진다(STATE-DEFAULT-01): 조각 밖 preset 상자는 조각 안 상자의 칸만 남겨 함께, gen~ 상자의 @Param 글 그대로. 화면에 "처음부터로 내기"(`fragmentToMaxpat(f, v, 'fresh')`)를 같이 둔다.

## 3. `app/src/loop/library.ts`(D2 소유 — 저장 형식 변경은 총괄 승인) — `maxpats` 칸
라이브러리 저장본에 선택 칸 `maxpats: MaxpatLibraryEntry[]`(옛 저장본은 없으면 `[]`). 항목은 **조각을 새 .maxpat 글로** 담고(출처 SHA-256·상자 id·담은/못 담은 것), 다시 읽을 때 `readMaxpatLibraryEntry()`가 그 글을 `parseMaxpat`로 다시 검사 → 깨진·조작된 항목은 버림.
**바꾼 점**: 원리 기록은 `knowledge?: MaxpatKnowledge[]`(배열, 최대 `MAX_KNOWLEDGE` — `ExternalItem.knowledge`와 같은 규칙) — 하나씩 PK-16 `cleanKnowledge`로 확인(실험 기록 없는 EXPERIMENT_SUPPORTED 등은 버림). 별도 검사기 없음.
```ts
maxpats: MaxpatLibraryEntry[]   // LibraryState 새 칸, 선택
// readLibrary: maxpats = Array.isArray(raw.maxpats) ? raw.maxpats.map(readMaxpatLibraryEntry).filter(Boolean).map((r) => r!.entry) : []
// addMaxpat(s, e) / removeItem·renameItem이 maxpats도 봄
```
- 크기: 항목 하나 512 KiB 상한(`MAXPAT_ENTRY_MAX_CHARS`) — 전체 상한은 D2.

## 4. 화면 입구(총괄 / PK-19) — `td-structure-view.tsx` Max 탭
"Max 파일 읽기(원본 옆에 사본 — 원본은 그대로)" 단추 하나 → 1절 pick → readMaxpat → 분석 → 기존 `TdStructureView`에 `toStructure(analysis, 패치)`를 **파일 보기**로(다리의 실행 중 구조와 섞지 않음, `compareRuntimeOnIntake`로 차이·어느 파일이 열렸나) · 상자를 고르면 `ruleFromMaxpat`·`compareRule` 100개·`intervene`을 기존 MaxRuleTaker 자리에 · "조각으로" → `tearMaxpat` → 3절 · "새 Max 패치로" → 2절(경로 + 폴더에서 보기) · gen 상자면 "식 소리로 꽂기"(`genFromBox` → `transplantGenOps`, 기본 담은 @Param / "처음부터" 고르기). 모든 꽂기는 기존 `store.dispatch` 한 거래(실행 취소 한 칸).
- 근거 등급 글자(`GRADE_SAYS`) 그대로: 파일에 적힘 / 우리가 짜 맞춤 / 모름. 등급 낱말은 앱 공통 `EvidenceGrade`(UNAVAILABLE = 모름).
- B3가 PK-16(b) 때문에 지금 `td-structure-view.tsx`를 맡고 있음 — 이 절은 그 뒤에.

## 5. `app/test-inventory.json` — 새 시험 이름(통합 때)
`src/loop/maxpat-source.test.ts` 5 · `maxpat-analyze.test.ts` 9 · `maxpat-rule.test.ts` 10 · `maxpat-capability.test.ts` 15 (이름은 PR 본문).

## 6. (새) `app/src/loop/blend-toe-knowledge.ts`(PK-16 · B3 소유) — 원리 기록 출처 칸에 'max'
같은 `KnowledgeRecord`를 쓰려면 출처 종류만 넓히면 된다. 지금은 내 파일에서 `MaxpatKnowledge = Omit<KnowledgeRecord, 'origin'> & { origin: MaxpatOrigin }`로 맞춰 두었고(cleanKnowledge가 그대로 받음 — 시험), 아래가 들어가면 그 별칭을 `KnowledgeRecord`로 바꾸고 `principleNode`·`applyPrinciple`을 그대로 쓴다(내 `transplantRuleOps`는 그때 지움).
```ts
export type SourceApp = 'blender' | 'touchdesigner' | 'max'
// PrincipleCandidate.kind에 'maxpat-chain' | 'gen' 추가 · KnowledgeRecord.origin.where에 patcher?: string; boxes?: string[] 추가(선택)
// principleNode: n.label = `${({ blender: 'Blender', touchdesigner: 'TD', max: 'Max' } as const)[rec.origin.app]} 원리: …` · tags도 같은 표(from-max)
```
- 시험: 기존 PK-16 시험 그대로 + Max 기록 하나가 `principleNode`로 "Max 원리:" 노드가 됨.

## 7. (새) 다리 파일 경로 — `desktop/connections.cjs` `validateTdStructure` 먼저, 그다음 내 `cw_max_patch.js`
`compareRuntimeOnIntake`는 열린 패치의 파일 경로(`patcher.filepath`)가 필요하다. 다리는 이미 그 값을 읽지만(저장본 글 비교용) 앱에 보내지 않는다. 지금 `validateTdStructure`가 `exactKeys(['v','root','ops'])`라 다리에 칸을 더하면 **구조 전체가 거절**된다 → 순서: ① connections.cjs가 선택 칸 `file`(문자열 ≤ 1024)을 받게 ② 그 뒤 내가 다리에 `file: String(this.patcher.filepath || '')`를 더함(실기기 R3에서 확인). 경로에는 사용자 폴더 이름이 들어감 — 앱 안에서만 쓰고 기록·보고에 넣지 않음.

## 하지 않은 것(일부러)
- `external-fragment.ts`의 `ExternalItem.source`에 'max'를 더하지 않음 — TD·Blender 조각은 다리 스냅숏(TdOp) 모양이고, Max 파일 조각은 입구 번호·하위 패치·코드·preset을 담아야 해서 그 모양에 넣으면 잃는다. 대신 3절(같은 라이브러리, 다른 칸) — 원리 기록은 같은 모양·같은 검사기.
- 다리가 저장 파일을 앱으로 보내기: 크기 제한(CWC1 틀)·Max 스레드 부담 — 파일은 데스크톱이 읽는다(1절).
- 사본에 개입하는 실험(값 바꿔 보고 재기): `planMaxpatWrite(target 'copy')`로 거래 계획만 — PK16-Q3에 따라 PK-18 실기기 T1~T6 전에는 켜지 않음.
