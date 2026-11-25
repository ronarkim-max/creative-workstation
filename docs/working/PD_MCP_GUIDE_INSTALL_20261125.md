# PD-MCP-PORT-01 결과물 10 — Pd MCP 설치·사용 가이드 (VM/WSL · Windows)

정본 가이드: [PD_MCP_PORT_GUIDE_20261125.md](PD_MCP_PORT_GUIDE_20261125.md). 결과·한계: [PD_MCP_RESULTS_20261125.md](PD_MCP_RESULTS_20261125.md). 엔진·도구 표: [PD_ENGINE_RUN_20261125.md](PD_ENGINE_RUN_20261125.md) · DSP 검증: [PD_DSP_TEST_20261125.md](PD_DSP_TEST_20261125.md).
유료 LLM API 필요 없음 — 구독 Claude Code/Codex가 MCP 또는 CLI로 부른다. 새 시스템 패키지 없음(gcc·node 22·python3만).

## 1. 무엇이 있나(한 그림)
```
AI(Claude Code·Codex) ─ MCP  desktop/pd-mcp-server.cjs (stdio, 도구 34)  ─┐
                     ─ CLI  desktop/pd-cli.cjs (연산 JSON·스크립트 한 줄)  ─┼─ runTx(desktop/patch-control.cjs: 사전 검사·미리 보기·적용·되돌림)
                     ─ API  require('desktop/pd-mcp-server.cjs').createServer ┘        └─ Pd 어댑터 → pd-serve(진짜 Pd 0.56.5, 앱과 같은 C)
소리 판정: app/tools/pd-dsptest/cli.ts (verify·probe·inspect) — 같은 엔진 C(wasm 또는 pd-serve INTROSPECT)
```

## 2. VM / Linux / WSL 설치
1. 엔진 짓기(약 25초, 소스는 `/home/claude/ext`에 고정 판으로 받음, 산출물은 저장소 밖):
   ```
   OUT=/home/claude/pd-native bash engine/puredata-lite/build-serve.sh     # → /home/claude/pd-native/pd-serve
   ```
   주의: `/home/claude/pd-native`는 여러 갈래가 같이 쓴다 — 다른 판이 필요하면 `OUT=/home/claude/pd-native-<이름>`으로 따로 짓고 `PD_SERVE=` 로 가리킨다(옛 판으로 덮으면 INTROSPECT가 사라짐).
2. 앱 의존(`app/node_modules`)이 있어야 dsptest(TS)가 돈다(`cd app && npm ci`, 이미 있으면 생략).
3. 확인: `node --test desktop/patch-control.test.cjs`(진짜 엔진 시험) · `cd app && node tools/pd-dsptest/cli.ts report`.

## 3. MCP 등록
- Claude Code(같은 기계): 
  ```
  claude mcp add renat-pd -e PD_SERVE=/home/claude/pd-native/pd-serve -- node /절대경로/desktop/pd-mcp-server.cjs
  ```
  Codex: `~/.codex/config.toml`에 `[mcp_servers.renat-pd] command = "node"  args = ["/절대경로/desktop/pd-mcp-server.cjs"]  env = { PD_SERVE = "/home/claude/pd-native/pd-serve" }`.
- Renat Table 앱 안에서는 따로 등록하지 않는다: 앱 AI 부름의 `cw` 서버(`desktop/ai-mcp*.cjs`, claude/pd-integ)가 `pd_apply`·`pd_run_code` 등을 같은 `runTx`로 이어 준다(상태표 6행).
- 도구 고르는 법: 조회·한두 개 고치기 = 낱개 도구(`pd_get_graph` `pd_edit_object` `pd_set_value` …), 여러 상자 = `pd_apply {ops}` 또는 `pd_run_code {code}`(한 번에 거래 하나, 실패하면 되돌림), 되돌리기 = `pd_undo`/`pd_redo`. 실측: 1000상자+1000선 = 부름 1번(68ms), 같은 것을 낱개로 200상자 = 401번(699ms).

## 4. CLI·Code Mode 예
연산 JSON(`fm.json`):
```json
{"ops":[{"op":"create","id":"m","text":"osc~ 200"},{"op":"create","id":"i","text":"*~ 200"},{"op":"create","id":"c","text":"+~ 1000"},
 {"op":"create","id":"o","text":"osc~"},{"op":"create","id":"g","text":"*~ 0.2"},{"op":"create","id":"d","text":"dac~"},
 {"op":"connect","from":"m","outlet":0,"to":"i","inlet":0},{"op":"connect","from":"i","outlet":0,"to":"c","inlet":0},{"op":"connect","from":"c","outlet":0,"to":"o","inlet":0},
 {"op":"connect","from":"o","outlet":0,"to":"g","inlet":0},{"op":"connect","from":"g","outlet":0,"to":"d","inlet":0},{"op":"connect","from":"g","outlet":0,"to":"d","inlet":1},{"op":"dsp","on":true}]}
```
```
node desktop/pd-cli.cjs --render 1 --save fm.json        # 거래 요약 + RMS/Peak + 끝난 .pd 글(파일은 안 씀)
node desktop/pd-cli.cjs --dry fm.json                    # 미리 보기만(엔진 안 바뀜)
```
Code Mode 스크립트(`poly.js` — MCP `pd_run_code`와 같은 꼴, 격리 프로세스에서 연산만 만듦):
```js
const r = obj('r notes'), p = obj('poly 4 1'), pk = obj('pack 0 0 0'), rt = obj('route 1 2 3 4'), o = obj('*~ 0.15'), d = obj('dac~')
connect(r,0,p,0); connect(p,0,pk,0); connect(p,1,pk,1); connect(p,2,pk,2); connect(pk,0,rt,0)
for (const k of range(4)) { const v = obj('pd v'+k); const C = { canvas: v }
  const a = obj('inlet',10,10,C), u = obj('unpack 0 0',10,40,C), m = obj('mtof',10,70,C), s = obj('osc~',10,100,C), x = obj('*~',10,160,C), out = obj('outlet~',10,190,C)
  connect(a,0,u,0,C); connect(u,0,m,0,C); connect(m,0,s,0,C); connect(s,0,x,0,C); connect(x,0,out,0,C)  // (실측 판은 velocity → line~ → *~ 오른쪽까지)
  connect(rt,k,v,0); connect(v,0,o,0) }
connect(o,0,d,0); connect(o,0,d,1); dsp(1)
```
소리 판정(같은 C 엔진): `cd app && node tools/pd-dsptest/cli.ts verify 패치.pd 명세.json` — 명세 예 `{"seconds":2,"checks":[{"kind":"fm","fc":1000,"fm":200,"n":2},{"kind":"healthy"}]}`. 점검: `cli.ts inspect 패치.pd [--native]`(DSP 순서·끊긴 입구·고리·객체별 신호/CPU).
Max 패치 옮기기: `python3 -I integrations/pd-port/maxpat2pd.py 원본.maxpat --ops -o ops.json` → `pd_apply` 또는 `pd-cli.cjs ops.json`(원본은 읽기만).
객체 찾기: `integrations/pd-port/objects.json`에서 Max 이름(`id`)으로 — `io_basis:"engine"`·`examples[].verified_level`이 엔진으로 확인된 것.

## 5. Windows
- **MCP 엔진(pd-serve)은 Windows용으로 지어 본 적 없음**(Linux gcc만 확인). 지금 Windows에서 쓸 길: (a) WSL/VM에서 위 2–3절 그대로(Claude Code를 WSL 안에서) (b) 앱 안 Pd(wasm, claude/pd-integ — 신호→제어 사전 검사는 못 함) (c) PC의 진짜 Pd 0.57로 **검증만**:
- PC 진짜 Pd 시험(설치 없음 — 이미 있는 Pd만):
  1. `integrations/pd-port/wintest/`의 `*.pd` 4개와 `run-wintest.ps1`을 `%USERPROFILE%\Documents\Creative-Workstation\pd-wintest`로 복사
  2. `powershell -ExecutionPolicy Bypass -File "$env:USERPROFILE\Documents\Creative-Workstation\pd-wintest\run-wintest.ps1"` (pd.com을 못 찾으면 `-PdCom "C:\Program Files\Pd\bin\pd.com"`)
  3. 생긴 `sine440.wav fm.wav lowpass.wav delay.wav`(+`wintest-log.txt`)를 VM으로 가져와 `cd app && node tools/pd-dsptest/wintest-analyze.ts <wav 폴더>` → 패치마다 판정(종료 0 = 모두 통과). 기대값은 `--vm`으로 미리 봄(VM 4/4 통과).
  - 패치 규칙(PC에서 배움): `-batch`도 `; pd dsp 1`이 있어야 그림 · writesf~에는 `open/start/stop`만(bang 금지) · 패치 글은 ASCII만(앱 wasm 길이 ASCII만 받음).
- Max MCP(ersatzben 갈래)는 PC에 이미 있음 — 이 가이드는 그것을 바꾸거나 지우지 않는다.

## 6. 안전
- 서버·CLI는 패치 파일을 쓰지 않는다(읽기만; 저장은 `pd_save_patch` 글로 받음). Code Mode는 `node --permission` 따로 프로세스(파일 쓰기·자식 프로세스 막힘, 128MB, 2초) — 네트워크는 Node가 못 막음(구독 AI가 쓴 스크립트만 받는 전제, ASSUMPTION PD-CODE-ISO).
- `pd_probe_object`는 상자를 잠깐 진짜로 만든다(`[netreceive]`면 그 순간 포트를 엶).
- cyclone·ELSE·External 설치/빌드는 사용자 승인 뒤에만.
