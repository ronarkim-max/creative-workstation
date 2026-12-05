'use strict';
/**
 * W2-AI(마스터 플랜 3절 B · 사용자 12-02 "구조 탐색은 읽기+후보까지"): SEMPORT-07·08 구조 탐색·개입(app/tools/pd-struct-explore.ts)을 앱 안 Code Mode에서.
 * 새 API 층 없음 — 기존 등록부에 동사만:
 *  - 읽기 pd.struct.explore · pd.struct.intervene (여기 STRUCT_CAPS → cm-write WRITE_CAPS): 따로 Node 프로세스(tools/pd-struct-cli.ts — pd_render_check와 같은 꼴)가
 *    오프라인으로 그려 재기만(작품·앱 Pd 트랙·오디오 스레드 안 건드림 · 작품 파일은 안 씀, pd-serve 그리기는 임시 .fudi만 씀). 공통 정책 checkCall('pd_struct_*')를 지남(cm-policy).
 *  - 쓰기는 후보까지만: pd.struct.stage(cm-candidates CAND_CAPS — 탐색 후보의 Pd 글을 pd_apply 연산으로 낮춰 같은 후보 거래 · 채택 = 실행 취소 한 칸). 바로 넣는 길 없음.
 * 정직: 성질 축은 소리 둘(무게중심·시간 변화) · 미학 점수 없음 · 개입 결과는 "이 시험에서 영향을 지지"만(답 basis에 그대로).
 */
const path = require('node:path');
const fs = require('node:fs');
const { execFile } = require('node:child_process');
const C = require('./cm-contract.cjs');

const CLI = path.join(__dirname, '..', 'app', 'tools', 'pd-struct-cli.ts');
const GENOME = { type: 'object', required: ['base', 'stages'], properties: { base: { type: 'number', minimum: 1, maximum: 20000 }, stages: { type: 'array', maxItems: 4, items: { type: 'object', required: ['kind'], properties: { kind: { type: 'string', enum: ['delayfb', 'lop', 'ring', 'clip'] } } } } } };
const base = (o) => Object.freeze({ version: '1.0.0', app: 'pd', effect: 'read', ownership: 'pd:engine-copy', rollback: 'none', routes: ['native'], thread: 'worker', provenance: 'app:w2-struct', outputSchema: { type: ['object', 'array', 'string', 'number', 'null'] }, limits: { timeoutMs: 120000, maxBytes: 400000 }, ...o });

const STRUCT_CAPS = Object.freeze([
  base({ id: 'pd.struct.explore', tool: 'pd_struct_explore',
    inputSchema: { type: 'object', additionalProperties: false, required: ['budget'], properties: { budget: { type: 'integer', minimum: 1, maximum: 96 }, seed: { type: 'integer', minimum: 0, maximum: 1e9 }, mode: { type: 'string', enum: ['struct-map-elites', 'struct-random', 'param-only'] }, bins: { type: 'array', minItems: 2, maxItems: 2, items: { type: 'integer', minimum: 2, maximum: 12 } } } },
    lower: (a) => ({ op: 'explore', ...a }),
    example: 'const a = await tools.call("pd.struct.explore", { budget: 48, seed: 1 })  // a.data.cells[] = { genome, principle, rules, patch, desc }',
    description: 'Pd 생성 구조(되먹임 지연·저역·링 변조·자르기를 어디에 몇 단) 탐색 — 진짜 Pd로 오프라인 그려 두 소리 성질 격자에 칸마다 하나(미학 점수 없음 · 무음도 남김). 후보마다 Pd 글·바뀐 생성 원리. 작품은 안 바뀜(읽기)' }),
  base({ id: 'pd.struct.intervene', tool: 'pd_struct_intervene',
    inputSchema: { type: 'object', additionalProperties: false, required: ['genome'], properties: { genome: GENOME, tol: { type: 'number', minimum: 0.001, maximum: 1 }, bases: { type: 'array', maxItems: 4, items: { type: 'number', minimum: 1, maximum: 20000 } } } },
    lower: (a) => ({ op: 'intervene', ...a }),
    example: 'const iv = await tools.call("pd.struct.intervene", { genome: a.data.cells[3].genome, bases: [220, 55] })',
    description: '고른 구조 후보의 현상을 사본에서 단마다 빼기·상수화로 개입해 영향(이 시험에서 지지 — 필요충분 원인 아님)·재현(PCM 지문)·현상을 지키는 가장 작은 단 묶음(원리, Pd 글 포함)·다른 원천에 끼운 결과. 작품은 안 바뀜(읽기)' }),
]);
const READ_IDS = new Set(STRUCT_CAPS.map((c) => c.id));
const available = () => (fs.existsSync(CLI) ? true : '구조 탐색기(app/tools/pd-struct-cli.ts)가 없는 설치');

/** 따로 프로세스로 한 번(표준 입력 JSON → 한 줄). Electron이면 Node로 돌게(cm-sandbox·main.cjs와 같은 env) */
function runCli(input, { timeoutMs = 115000, cli = CLI } = {}) {
  const node = process.env.CW_NODE || process.execPath;
  const env = { ...process.env, ...(process.versions.electron && !process.env.CW_NODE ? { ELECTRON_RUN_AS_NODE: '1' } : {}) };
  return new Promise((resolve) => {
    const child = execFile(node, [cli], { cwd: path.dirname(path.dirname(cli)), env, timeout: timeoutMs, killSignal: 'SIGKILL', maxBuffer: 16 << 20 }, (err, stdout, stderr) => {
      if (err && err.killed) return resolve({ ok: false, error: `시간 상한 ${timeoutMs}ms 넘음 — budget을 줄여요` });
      try { return resolve(JSON.parse(String(stdout).trim().split('\n').pop())); } catch { return resolve({ ok: false, error: `구조 탐색기를 못 돌림: ${String(stderr || (err && err.message) || stdout).trim().split('\n').slice(-2).join(' ').slice(0, 300)}` }); }
    });
    child.stdin.end(JSON.stringify(input));
  });
}
async function exec(cap, lowered) {
  const r = await runCli(lowered);
  return r && r.ok ? C.ok(null, 'native', r) : C.failed(null, 'native', C.CODES.TOOL_ERROR, String((r && r.error) || '답 없음'), false);
}

/**
 * 탐색 후보의 Pd 글(.pd — '#N canvas' + '#X obj x y 글;' + '#X connect a o b i;')을 pd_apply 연산으로(후보 거래가 받는 꼴). 그 밖의 줄은 거절(지어내지 않음).
 * dx = 사람 패치와 안 겹치게 오른쪽으로 옮김.
 */
function pdTextOps(patch, dx = 400, tag = require('node:crypto').randomBytes(4).toString('hex')) {
  if (typeof patch !== 'string' || !patch.trim() || patch.length > 200000) throw new Error('patch = 탐색 답의 Pd 글(200 KB까지)');
  // 1차 검토 D1: 후보마다 같은 $0 이름(지연선 $0-fb<단>)이 한 캔버스($0 하나)에 겹치면 지연선을 함께 써 잰 구조와 다르게 돎 — 이 후보의 $0 이름에 고유 꼬리(-c<무작위 8자>)
  const own = (t) => t.replace(/(\\?\$0-)([A-Za-z0-9_]+)/g, `$1$2-c${tag}`);
  const ops = []; let n = 0;
  for (const raw of patch.split(/;\s*\n|;\s*$/).map((l) => l.trim()).filter(Boolean)) {
    let m;
    if (/^#N canvas\b/.test(raw) && n === 0 && !ops.length) continue;
    if ((m = /^#X obj (-?\d+) (-?\d+) (.+)$/s.exec(raw))) { ops.push({ op: 'create', id: `s${n++}`, text: own(m[3]), x: Number(m[1]) + dx, y: Number(m[2]) }); continue; }
    if ((m = /^#X connect (\d+) (\d+) (\d+) (\d+)$/.exec(raw))) { const [a, o, b, i] = m.slice(1).map(Number); if (a >= n || b >= n) throw new Error(`없는 상자를 잇는 줄: ${raw}`); ops.push({ op: 'connect', from: `s${a}`, outlet: o, to: `s${b}`, inlet: i }); continue; }
    throw new Error(`후보 글로 못 옮기는 줄(상자·선만 받음): ${raw.slice(0, 80)}`);
  }
  if (!n) throw new Error('상자가 없는 글');
  return ops;
}

module.exports = { STRUCT_CAPS, READ_IDS, available, exec, runCli, pdTextOps, CLI };
