# PK-18 요청 — 거래 계약 v0 보완 · MCP 짓기 "됐는지 모름" · 타임라인 한 줄 (작업자 C2, 2026-11-09)

브랜치 `claude/pk-18-transactions`. 아래 없이도 PK-18 구현은 돈다(어댑터를 내 파일 안에 둠) — 들어가면 어댑터를 지운다.
근거 원문: BUILD_SPEC PK-18 · §16(A)4~6·(B) · ADR-05 · EXT-ACK-01·EXT-UNDO-01·CW-206·MCP-UNDO-01·MCP-COPY-01.

## A. 계약 `app/src/loop/external-transaction.ts` (총괄 소유)

지금 구현은 되돌리기를 **각자 거래(보상 거래)**로 만들어 계약의 `compensate` 사건을 쓰지 않는다. 이유가 아래 1·2번(계약 v0의 뜻 오류). 계약을 고치거나, `compensate`를 "같은 거래 안 되돌리기"가 아니라고 주석으로 못박아 주면 된다.

1. **[뜻 오류] 되돌리기를 거절당하면 `failed`로 끝남** — 그 프로그램이 되돌리기를 거절하면(CAS: 사람이 그새 바꿈) 원래 쓰기는 **아직 적용된 채**인데 거래가 `failed`가 되고, `compensate`는 `committed|unconfirmed`에서만 받으므로 다시 시도할 수 없다.
   ```diff
   -      return e.status === 'applied' ? to('compensated', '되돌림 확인') : e.status === 'rejected' ? to('failed', '되돌리기 거절') : to('unconfirmed', '되돌리기 답 없음 — 됐는지 모름')
   +      return e.status === 'applied' ? to('compensated', '되돌림 확인') : e.status === 'rejected' ? to('committed', '되돌리기 거절 — 쓴 값 그대로') : to('compensation-unconfirmed', '되돌리기 답 없음 — 됐는지 모름')
   ```
2. **[뜻 오류] 답 없는 되돌리기 뒤 관찰이 거꾸로 읽힘** — 지금은 `compensate-ack unknown → unconfirmed`라서, 나중 관찰에서 값이 `before`(= 실제로 되돌려짐)면 `observe`가 `failed("적용 안 됨")`로 읽는다. `TxPhase`에 `'compensation-unconfirmed'`를 더하고 `observe`에서: 값 = before → `compensated`, 값 = after → `committed`(되돌리기 안 됨), 그 밖 → `compensation-conflict`. `TxJournal.open()`에도 넣기.
3. **그 프로그램의 CAS 거절 = conflict** — 다리 넷이 모두 `changed in <앱> since the app saw it`로 거절한다. 지금은 `ack rejected → failed`라 "안 됨"과 "그새 바뀌어 덮지 않음"이 같은 단계. `ack` 사건에 `status: 'conflict'` 추가 → `to('conflict', …)`. (지금 어댑터: `external-tx.ts` `TxMeta.conflict` + 문구 판별 `PROGRAM_CAS`.)
4. **check의 "그 프로그램이 비교"** — 앱이 받은 구조가 우리 쓰기보다 오래됐거나 그 값이 구조에 없으면 앱은 비교할 수 없고, 그 프로그램이 적용 순간 `expect`로 비교한다. 지금은 `now[key] = expect`로 넘기고(계약 로그는 "쓰기 전 값 그대로") 누가 비교했는지는 `TxMeta.cas`에. 제안: `check` 사건에 `delegated?: string[]`(key 목록) → 로그 `쓰기 전 값 그대로(앱 n개 · 그 프로그램 expect m개)`.
5. **대상 종류 `'live-value'`** — 열린 프로그램의 살아 있는 값(파일 아님, 사람이 확인한 쓰기: TD-WRITE·EXT-ADOPT-Q). 지금 `'own-scope'`로 적음(ASSUMPTION, `ref: value:<path>.<par>`). `'user-file'`로 적으면 사본이 필요해 값 쓰기가 막힘(틀림 — 파일은 사람이 저장할 때만 바뀜).
6. **`abandon` 사건** — 보내기 전(`prepared|checked`)에 앱이 꺼진 거래는 보낸 것이 없는데 열린 채 남는다. `{ type: 'abandon'; at }` → `failed('보내기 전에 멈춤 — 보내지 않음')`, `applying` 이후에는 거절.
7. **`TxJournal.note(id, detail, at)`** — 단계를 바꾸지 않는 기록 한 줄(지금은 `TxMeta.notes`에 따로).

시험(계약 쪽에 더할 것): 되돌리기 거절 → committed → 다시 compensate 가능 · 답 없는 되돌리기 → 관찰 before → compensated / after → committed · ack conflict → conflict · abandon.

## B. `desktop/connections.cjs` · `app/src/app/connections.ts` (총괄 소유) — MCP 짓기 "어디까지 됐는지 모름"

허브(`mcp-hub.cjs`·`mcp_hub.py`, 내 파일)는 이제 보낸 뒤 시간 초과·허브 멈춤·도구 호출 뒤 끊김에 `{ ok:false, unknown:true, error:'… 보낸 뒤라 그 프로그램에서 어디까지 됐는지 몰라요' }`, 단계 짓기 중간 죽음에 `{ ok:false, unknown:true, done, maybe:[이름…] }`를 준다. `mcpBuild`·`mcpUndo`·`mcpBuildSteps`가 이것을 지금 `'rejected'`로 넘김 → 앱이 문구로 알아봄(`external-tx.ts` `classifyBuild`). 고칠 것:

```diff
 async function mcpBuild(input) {
-  exactKeys(input, ['build'], 'MCP build');
+  exactKeys(input, Object.hasOwn(input ?? {}, 'opId') ? ['build', 'opId'] : ['build'], 'MCP build');
+  if (Object.hasOwn(input, 'opId') && (typeof input.opId !== 'string' || !/^[\w|#:.>\-/ ]{1,200}$/.test(input.opId))) throw new TypeError('opId must be a short id');
+  const op = input.opId ? { opId: input.opId } : {};
 ...
-  const r = await theHub().request({ server: t.server, tool: t.tool, args: { [t.arg]: code }, timeout: 300 }, t.server === 'td' ? 960000 : 320000);
+  const r = await theHub().request({ server: t.server, tool: t.tool, args: { [t.arg]: code }, timeout: 300, ...op }, t.server === 'td' ? 960000 : 320000);
 ...
   if (ok) return { status: 'applied', … };
+  if (r.unknown) return { status: 'unknown', detail: String(r.error || '').slice(0, 3000), ms, build: input.build, ...extra };
   return { status: 'rejected', … };
```
- `mcpBuildSteps`: `hub.request({ server, steps, timeout: 30, ...op }, …)`, `if (r.unknown) return { status: 'unknown', detail: \`${r.done ?? 0}단계까지 지음 · 그다음은 됐는지 몰라요 · ${String(r.error || '').slice(0, 3000)}\`, ms, build };` (`op`를 인자로 넘김)
- `mcpUndo`: 같은 `opId`·`unknown` 처리(되돌리기 거래 id).
- `connections.ts`: `mcpBuild?(input: { build: string; opId?: string }): Promise<{ status: 'applied' | 'rejected' | 'unknown'; … }>` · `mcpUndo` 같게 · `mcpStatus` 답의 `hub`에 `notice?: string; late?: { id: number; at: number; ok: boolean; opId?: string; server: string; text: string }[]`.
- preload/main: 입력을 그대로 넘기는지만 확인(키 검사는 connections.cjs `exactKeys`).
- 이게 들어가면 내 쪽: `external-edits.ts` `buildExternal` 운반을 `(id) => x.mcpBuild!({ build, opId: id })`로, `send(c,false)`의 `mcpUndo`도 `opId` — 같은 거래를 다시 보내도 허브가 다시 짓지 않음(`mcp_hub.py` opId 재생, 시험 `test_same_op_id_is_not_built_twice`). `classifyBuild`는 옛 데스크톱용으로 남김.
- 시험(desktop, 총괄): `mcp-build-picture.test.cjs`의 가짜 uv가 답을 안 주게 해서 `mcpBuild` → `status:'unknown'` · Max 단계 중간 끊김 → `unknown`+`done`.

## C. 결과 쪽 표시 한 줄 — `app/src/app/td-structure-view.tsx` 130행(소유 표에 없음 → 총괄 판단)

구조 화면 시간 막대의 앱 사건 표시(기존 자리, 새 패널 아님)에 확인 안 된 것을 보이게:
```diff
-<span key={`e-${k}-${e.at}`} className="td-mark" title={`${new Date(e.at).toLocaleTimeString()} ${EVENT_KIND[e.kind].name} · ${e.label}`} …
+<span key={`e-${k}-${e.at}`} className={`td-mark${e.unconfirmed ? ' unconfirmed' : ''}`} title={`${new Date(e.at).toLocaleTimeString()} ${EVENT_KIND[e.kind].name} · ${e.label}${e.tx ? ` · ${externalTx.describe(e.tx)}` : ''}`} …
```
(`externalTx`는 `./external-tx.ts`에서. CSS `.td-mark.unconfirmed { outline: 1px dashed currentColor }` 정도 — 모양은 PK-19 몫.)
지금 보이는 자리(내 파일 안): 실행 취소 단추 설명(`undoLabel` — "확인 안 됨 — 어디까지 지었는지 몰라요"), 실행 취소·다시 실행 결과 알림(onError/onNote), 다시 켰을 때 한 번 알림(`previousRunNotice` → onError), 값 바꾸기·꽂기 결과 글(`describeResult` — 보내기 전에 멈춘 충돌은 "그새 바뀌어 보내지 않았어요 … 앱이 본 a → 지금 b").

## D. 시험 목록(`app/test-inventory.json`, 총괄)
새 시험: vitest `src/app/external-tx.test.ts` 10개 · node `desktop/mcp-hub.test.cjs` 4개 · python `integrations/tests/test_mcp_hub.py` 4개(이름은 PR 본문).

승인(총괄 2026-11-09): A 1~7 계약 v0.1에 반영(+시험 3) · B opId·unknown(connections.cjs mcpBuild/mcpUndo/mcpBuildSteps·connections.ts) + external-edits가 거래 id를 opId로 · C 시간 막대 확인 안 됨 표시(td-structure-view·design.css) · D 시험 목록은 통합 전 전체 검사 때.
