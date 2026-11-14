# PK-16-source-analysis — .blend/.toe 분석을 앱에서 부르는 길 · 분석 사본 · 원리 보관 자리 (작업자 B3, 2026-11-09)

PK-16(EPL-01)의 다리 쪽 읽기(`analyze`)와 앱 해석(`blend-source.ts`·`toe-source.ts`·`blend-toe-knowledge.ts`)은 작업자 파일 안에 다 있다.
사람이 실제로 쓰려면 총괄 파일 네 곳이 필요하다. 아래가 없어도 PK-16 쪽 코드·시험은 그대로 돈다(아무것도 켜지지 않음).
쓰기는 하나도 없다 — (b)의 복사도 **새 파일 하나를 만드는 것**이지 원본을 고치지 않는다.

## (a) IPC: 다리에 `analyze` 묻기 — `desktop/connections.cjs` · `main.cjs` · `preload.cjs` · `app/src/app/connections.ts`
왜: 스펙 PK-16 "read-only/source copy intake, depsgraph/source mapping, OP/state snapshot". 다리는 CWC1 `{"v":1,"analyze":{…},"ack":id}`에
CWK1 data로 답한다(Blender: `blender_bridge.py` PictureSender.run / TD: `touchdesigner_setup.py` `_analyze`). 답은 최대 200 KiB(다리가 줄이고
`limits.trimmed`로 말함) — `PICTURE.ackMaxBytes` 256 KiB 안.

`desktop/connections.cjs` (tdPick 옆):
```js
/** PK-16 (EPL-01): 열린 파일(분석 사본)의 실제 생성 구조를 읽기만. 답 data는 app/src/loop/{blend,toe}-source.ts가 다시 확인. */
const ANALYZE_NAME = /^[\w .:\/#-]{1,128}$/;
// exactKeys는 모든 키가 있어야 함 → 선택 키는 "이것 말고는 없음"만 확인
const onlyKeys = (obj, keys, name) => { if (!isPlainObject(obj)) throw new TypeError(`${name} must be an object`); for (const k of Object.keys(obj)) if (!keys.includes(k)) throw new TypeError(`${name} has unexpected field "${k.slice(0, 64)}"`); };
function blenderAnalyze(input) {
  onlyKeys(input, ['only', 'samples'], 'Blender analyze');
  const only = input.only ?? null, samples = input.samples ?? null;
  if (only !== null) {
    onlyKeys(only, ['objects', 'trees'], 'Blender analyze only');
    for (const k of ['objects', 'trees']) if (only[k] !== undefined && (!Array.isArray(only[k]) || only[k].length > 64 || !only[k].every((s) => typeof s === 'string' && ANALYZE_NAME.test(s)))) throw new TypeError(`only.${k} must be names`);
  }
  if (samples !== null && (!Number.isInteger(samples) || samples < 1 || samples > 256)) throw new RangeError('samples must be 1..256');
  if (blenderPicture.health().state === 'disconnected') return Promise.resolve({ status: 'not-connected', detail: '' });
  return blenderPicture.request({ v: 1, analyze: { ...(only ? { only } : {}), ...(samples ? { samples } : {}) } }, 8000);
}
function tdAnalyze(input) {
  onlyKeys(input, ['root'], 'TD analyze');
  const root = input.root ?? null;
  if (root !== null && (typeof root !== 'string' || root.length > STRUCTURE_LIMITS.path || !TD_PATH.test(root))) throw new TypeError('root must be a TD path');
  return tdPicture.request({ v: 1, analyze: root ? { root } : {} }, 8000);
}
```
+ exports에 `blenderAnalyze, tdAnalyze` · `main.cjs` 채널 표에 `['cw:blender-analyze', 'blenderAnalyze'], ['cw:td-analyze', 'tdAnalyze']` ·
`preload.cjs`에 `blenderAnalyze: p => ipcRenderer.invoke('cw:blender-analyze', p), tdAnalyze: p => ipcRenderer.invoke('cw:td-analyze', p)` ·
`app/src/app/connections.ts` CreativeConnections에:
```ts
blenderAnalyze?(input: { only?: { objects?: string[]; trees?: string[] }; samples?: number }): Promise<{ status: string; detail?: string; data?: unknown }>
tdAnalyze?(input: { root?: string }): Promise<{ status: string; detail?: string; data?: unknown }>
```
(8초: 큰 파일에서 Blender 한 타이머 안 읽기 시간 — real-app 4에서 잼. 넘으면 데스크톱 기존 규칙대로 'unknown'.)
시험(총괄): `desktop/bridges.test.cjs`류 loopback — 가짜 다리가 CWK1 data를 돌려주면 그대로 넘김, 잘못된 only/root 거절, 연결 없음 not-connected.

## (b) 분석 사본 만들기·원본 해시 — 새 `desktop/source-intake.cjs`(총괄) + IPC `cw:source-intake`
왜: 스펙 §15-1 "사용자 원본을 읽기 전용·해시로 보존하고 별도 분석 사본 생성", REAL-APP-INSTALL-01 "시험용 사본에서만". Blender 안에서 해시하면
큰 .blend에서 Blender 메인 스레드가 멈춤 → 데스크톱(Node, 비동기)이 한다. 결과 `IntakeRecord`는 `blend-toe-knowledge.ts checkIntake`가 씀.
```js
// desktop/source-intake.cjs — 원본은 읽기만(createReadStream). 사본은 앱 사용자 데이터 폴더 아래 새 이름(덮지 않음, wx).
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const ALLOWED = new Set(['.blend', '.toe']);
function sha256(file) { return new Promise((ok, no) => { const h = crypto.createHash('sha256'); fs.createReadStream(file).on('data', (b) => h.update(b)).on('end', () => ok(h.digest('hex'))).on('error', no); }); }
async function makeAnalysisCopy(originalPath, dir, now = Date.now()) {
  const ext = path.extname(originalPath).toLowerCase();
  if (!ALLOWED.has(ext)) throw new TypeError('only .blend or .toe');
  const st = await fs.promises.stat(originalPath); if (!st.isFile()) throw new TypeError('not a file');
  const originalSha256 = await sha256(originalPath);
  await fs.promises.mkdir(dir, { recursive: true });
  const copyPath = path.join(dir, `${path.basename(originalPath, ext)}.cw-analysis-${now}${ext}`);
  await fs.promises.copyFile(originalPath, copyPath, fs.constants.COPYFILE_EXCL); // 같은 이름이 있으면 실패(덮지 않음)
  const copySha256 = await sha256(copyPath);
  return { originalPath, originalSha256, copyPath, copySha256, copiedAt: now };
}
async function recheckOriginal(record) { return { ...record, originalShaNow: await sha256(record.originalPath) }; }
module.exports = { makeAnalysisCopy, recheckOriginal, sha256 };
```
사람이 파일을 고르는 것은 기존 열기 대화상자(`dialog.showOpenDialog`, 사람이 고름). 사본을 **Blender/TD에서 여는 것**은 지금 사람이 직접(File > Open) —
앱이 열린 Blender의 파일을 바꾸면 사람의 지금 장면이 닫히므로 별도 결정 거리(아래 질문 Q1). 링크 라이브러리·그림 같은 딸린 파일은 복사하지 않는다
(분석이 `found`로 보고 — '//' 상대 경로는 사본 폴더 기준이 되므로 **사본은 원본과 같은 폴더에 두는 편이 정확**: Q2).
시험(총괄): 임시 폴더에서 원본 해시 = 사본 해시, 원본 mtime·바이트 불변, 같은 이름 있으면 실패, 다른 확장자 거절.

## (c) 원리 보관 자리 — `app/src/loop/external-fragment.ts`(소유 미지정 → 총괄) · `library.ts`(D2)
왜: §15.2 "기존 Library에 typed records를 확장, DB 새로 만들지 않음". 외부 조각(ExternalItem)이 그 원리를 낳은 구조이므로 같은 항목에 붙인다.
```ts
// ExternalItem에 선택 칸 하나(옛 항목은 없음 — 저장 형식은 그대로 읽힘)
  /** PK-16 EPL-01: 이 구조에서 찾은 원리(근거 등급·대안·권리). blend-toe-knowledge.ts cleanKnowledge로 다시 확인 */
  knowledge?: import('./blend-toe-knowledge.ts').KnowledgeRecord[]
// cleanExternal 끝 return에:
    ...(Array.isArray(o.knowledge) ? { knowledge: o.knowledge.map(cleanKnowledge).filter((k): k is KnowledgeRecord => k !== null).slice(0, 16) } : {}),
```
시험: 저장→다시 읽기 왕복, 손으로 EXPERIMENT_SUPPORTED를 붙인 기록은 버림(`cleanKnowledge`가 이미 거절 — `blend-toe-knowledge.test.ts`).

## (d) 화면 — `app/src/app/td-structure-view.tsx`(총괄) 의 "Max 계산 → 우리 식"(MaxRuleTaker) 옆에 같은 모양 한 칸
"이 파일의 원리" 목록: `blendCandidates`/`toeCandidates` 결과마다 claim · 근거 등급 · exact/approximate · notes · 대안, [작품에 넣기] = `applyPrinciple`
(기존 store.dispatch, 실행 취소 한 칸), [도구로 저장] = 기존 Skill 저장 길(`skillFromOps`). 새 패널·새 모드 없음. 경계(`blendBoundary`/`toeBoundary`)는
같은 칸 아래 접힘. e2e: 가짜 다리 답(이 PR의 fixture 두 개)으로 목록 → 넣기 → 실행 취소.

## 사용자에게 물을 것(총괄 경유)
- **Q1 앱이 사본을 Blender/TD에서 열어도 되나?** 권장: 지금은 사람이 직접 연다 — 앱이 열면 사람이 작업 중인 장면이 닫힘(되돌리기 비쌈). 나중에 별도 Blender를
  배경으로 띄워 사본만 여는 길(`blender -b 사본`)이 낫지만 그것은 새 실행 방식(설치·성능 확인 필요).
- **Q2 사본을 어디에?** 권장: 원본과 같은 폴더(`이름.cw-analysis-<시각>.blend`) — '//' 상대 링크·그림이 원본처럼 찾아짐. 단 원본 폴더에 새 파일이 생김.
  대안: 앱 데이터 폴더(원본 폴더를 안 건드리지만 상대 링크가 "없음"으로 보일 수 있음 — 분석이 그렇게 말함).
- **Q3 사본 실험(EPL_SOURCE_EXPERIMENTS)을 언제 켤까?** 권장: PK-18 real-app T1~T6 통과 뒤, 사본 대상(kind 'copy')만, 사람이 누를 때만.

반영(I2, 2026-11-09): **(a)** `connections.cjs` `blenderAnalyze`·`tdAnalyze`(읽기만, 8초, 요청 모양 그대로 — 단 `only` 이름 검사는 `\w` 대신 "제어 문자 없는 1~128자"(`/^[^\u0000-\u001f\u007f]{1,128}$/u`): 한국어 물체 이름이 거절되지 않게, 이름은 다리가 비교만 함) + `main.cjs` 채널 2 · `preload.cjs` 2 · `connections.ts` 타입 2 · `shell.test.cjs` IPC 56→58 · 시험 `connections.test.cjs` "PK-16 blenderAnalyze·tdAnalyze: 잘못된 …"·"PK-16 분석 답(CWK1 data)을 그대로 넘김 …"(진짜 TCP 가짜 다리). **(c)** `loop/external-fragment.ts` `ExternalItem.knowledge?`(cleanKnowledge로 하나씩 확인, 최대 16 — 옛 항목은 칸 없음) · 시험 `external-fragment.test.ts` "PK-16 외부 조각의 knowledge 칸 …". **(d)** `td-structure-view.tsx` `PrincipleTaker`("이 파일의 원리" — TD·Blender 실제 구조 탭 위: 후보마다 claim·근거 등급·정확/근사(+Filter는 실제 출력과 잰 오차)·주의·대안, [작품에 넣기] = `applyPrinciple` 한 트랜잭션, 경계는 접힘. 도구로 남기기는 기존 "도구 → 방금 한 것 → 도구로 저장"을 가리킴 — 새 저장 길 없음) · e2e `app/e2e/principle-taker.spec.ts`(TD: 읽기 → 넣기 → 실행 취소 · Blender: 값 사슬·애드온 노드 대안·연결 없음 이유).
**(b) 분석 사본(`source-intake.cjs`·`cw:source-intake`)은 반영하지 않음 — PENDING**: Q1(앱이 사본을 Blender/TD에서 열까 — 열면 사람이 작업 중인 장면이 닫힘)·Q2(사본 위치 — 원본 폴더에 새 파일이 생김 vs 상대 링크가 "없음"으로 보임)가 사용자 답 전. 지금은 사람이 이미 열어 둔 장면·네트워크를 읽기만 하고, 원본 지문(`sourceArtifactHash`)은 `null`(지어내지 않음 — 화면이 "원본 지문 없음"이라고 말함). knowledge 칸을 화면에서 외부 조각에 붙이는 길은 아직 없음(칸만 — 뜯기와 원리의 대응을 짐작하지 않음).

반영(B3 이어받은 작업자, 2026-11-09 — 사용자 13:59 PK16-Q1·Q2 답 뒤, 총괄 05:18 지시로 이 PK가 직접): **(b)** `desktop/source-intake.cjs`(새, 위 초안과 다른 점: 사본은 앱 데이터 폴더가 아니라 **원본 옆**(Q2) · 같은 이름이면 실패가 아니라 다음 이름 · 원본을 다시 재서 복사 중 바뀌었는지 · 기록 JSON · check는 기록 경로만 해시) + `main.cjs` IPC 3(`cw:source-intake-pick/list/check`) · `preload.cjs` 3 · `connections.ts` 타입 3 · `td-structure-view.tsx` 사본 줄·확인 줄 · `shell.test.cjs` 1 · `source-intake.test.cjs` 7. 앱은 사본을 열지 않음(Q1). `connections.cjs`는 바꾸지 않음. 자세히: `pk-reports/PK-16.md` 2차 절.
