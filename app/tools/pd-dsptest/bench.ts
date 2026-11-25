/**
 * PD-MCP-PORT-01 결과물 8 — 가이드 9절 과제를 우리 Pd MCP(desktop/pd-mcp-server.cjs의 도구 처리기, 같은 백엔드)로 실제로 하고 잰다.
 *   node tools/pd-dsptest/bench.ts [--write]     (app/ 에서. --write면 integrations/pd-port/engine-check/bench.json)
 * - 도구 부름: createServer().callTool(이름, 인자) — stdio MCP 서버가 부르는 것과 같은 처리기(여기서 센 수 = MCP 도구 부름 수).
 *   stdio JSON-RPC 왕복 지연은 따로 진짜 서버 프로세스를 띄워 잰다(stdioLatency).
 * - 소리 확인: **실행 중인 그 엔진**(pd-serve)에서 바로 그림(RENDER) → dsptest 검사기(judge). 사본·재구성 아님.
 *   MCP 도구 목록에는 아직 그리기·판정 도구가 없다 → AI가 하려면 dsptest CLI 부름 1번이 더 든다(verifyCalls로 따로 셈).
 * - CPU: pd-serve 자식 /proc/<pid>/stat utime+stime 차이(ms) · RSS: /proc/<pid>/status VmRSS · node 자신 process.cpuUsage/rss.
 * - 토큰: AI를 이 안에서 부르지 않으므로 잴 수 없음 → 대신 도구 답 바이트(respBytes)를 적는다(AI가 읽는 양의 대리값).
 * 파일은 --write일 때 결과 JSON 하나만 쓴다(패치·원본은 안 씀).
 */
import { execFileSync, spawn } from 'node:child_process'
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ampNear, peaks, spectrum, stats } from './analysis.ts'
import { judge, registerCheck, type CheckSpec } from './checks.ts'
import { lint } from './introspect.ts'

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, '../../..')
const require = createRequire(import.meta.url)
// oxlint-disable-next-line no-explicit-any
type Any = any
const { createServer } = require(resolve(ROOT, 'desktop/pd-mcp-server.cjs')) as { createServer: () => Any }
const r3 = (v: number) => Math.round(v * 1000) / 1000
const SR = 48000

/** 화음: 주어진 주파수들이 모두 최대 성분 대비 minDb 위, absent는 아래 */
registerCheck('chord', (c, x) => {
  const sp = spectrum(x.sig(c.signal, c.skip), x.sr, 16384), top = Math.max(...peaks(sp, -120, 8).map((p) => p.amp), 1e-12), min = (c.minDb as number) ?? -12
  const db = (f: number) => r3(20 * Math.log10(ampNear(sp, f) / top + 1e-12))
  const have = (c.hz as number[]).map(db), gone = ((c.absent as number[]) ?? []).map(db)
  const ok = have.every((d) => d > min) && gone.every((d) => d < -40)
  return { pass: ok, measured: { presentDb: have, absentDb: gone }, reason: ok ? `음 ${(c.hz as number[]).map(Math.round).join('·')}Hz 있음${gone.length ? `, ${(c.absent as number[]).map(Math.round).join('·')}Hz 꺼짐` : ''}` : `화음 불일치 ${JSON.stringify({ have, gone })}` }
})
registerCheck('finite', (c, x) => { const s = stats(x.sig(c.signal, c.skip)); const ok = !s.nan && !s.inf && !s.silent; return { pass: ok, measured: { rms: r3(s.rms), peak: r3(s.peak), clipped: s.clipped }, reason: ok ? `유한·소리 있음(피크 ${r3(s.peak)}, |x|≥1 ${s.clipped}샘플 — 원본 Max 패치가 풀 스케일)` : '무음 또는 NaN' } })
registerCheck('band', (c, x) => { const sp = spectrum(x.sig(c.signal, c.skip), x.sr, 16384); let tot = 0, inb = 0; sp.mag.forEach((m, k) => { const e = m * m, hz = k * sp.binHz; tot += e; if (hz >= (c.lo as number) && hz <= (c.hi as number)) inb += e }); const share = tot ? inb / tot : 0; return { pass: share >= (c.minShare as number), measured: { share: r3(share) }, reason: `${c.lo}–${c.hi}Hz 띠 에너지 몫 ${r3(share)}` } })
registerCheck('domRange', (c, x) => { const d = peaks(spectrum(x.sig(c.signal, c.skip), x.sr, 16384), -120, 1)[0]; const ok = !!d && d.hz >= (c.lo as number) && d.hz <= (c.hi as number); return { pass: ok, measured: { dominantHz: r3(d?.hz ?? 0) }, reason: `주 성분 ${r3(d?.hz ?? 0)}Hz` } })
registerCheck('amp', (c, x) => { const s = stats(x.sig(c.signal, c.skip)); const ok = Math.abs(s.peak - (c.peak as number)) <= ((c.tol as number) ?? 0.01); return { pass: ok, measured: { peak: r3(s.peak), rms: r3(s.rms) }, reason: `피크 ${r3(s.peak)}` } })

const procStat = (pid: number) => { const f = readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1]!.split(' '); return ((+f[11]! + +f[12]!) * 1000) / 100 } // ms (USER_HZ 100)
const procRss = (pid: number) => +(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, 'utf8'))?.[1] ?? 0)

type Task = { name: string; guide: string; run: (t: Ctx) => Promise<{ ok: boolean; dsp?: Any; notes?: string[]; errors?: number; recovered?: number }> }
type Ctx = { call: (name: string, args?: Any) => Promise<Any>; render: (sec: number) => Promise<Record<string, Float32Array>>; check: (sigs: Record<string, Float32Array>, checks: CheckSpec[]) => Any; verifyCalls: () => void; srv: Any }

const code = {
  fm: `const m=obj('osc~ 200'),i=obj('*~ 200'),c=obj('+~ 1000'),car=obj('osc~'),g=obj('*~ 0.2'),d=obj('dac~');
connect(m,0,i,0);connect(i,0,c,0);connect(c,0,car,0);connect(car,0,g,0);connect(g,0,d,0);connect(g,0,d,1);dsp(1)`,
  poly: `const r=obj('r notes',10,10),p=obj('poly 4 1',10,40),pk=obj('pack 0 0 0',10,70),rt=obj('route 1 2 3 4',10,100),o=obj('*~ 0.15',10,200),d=obj('dac~',10,230);
connect(r,0,p,0);connect(p,0,pk,0);connect(p,1,pk,1);connect(p,2,pk,2);connect(pk,0,rt,0);
for(const k of range(4)){const v=obj('pd v'+k,10+90*k,140);const C={canvas:v};
 const a=obj('inlet',10,10,C),u=obj('unpack 0 0',10,40,C),mt=obj('mtof',10,70,C),os=obj('osc~',10,100,C),dv=obj('/ 127',90,70,C),pk2=obj('pack 0 10',90,100,C),ln=obj('line~',90,130,C),mul=obj('*~',10,160,C),ou=obj('outlet~',10,190,C);
 connect(a,0,u,0,C);connect(u,0,mt,0,C);connect(mt,0,os,0,C);connect(u,1,dv,0,C);connect(dv,0,pk2,0,C);connect(pk2,0,ln,0,C);connect(os,0,mul,0,C);connect(ln,0,mul,1,C);connect(mul,0,ou,0,C);
 connect(rt,k,v,0);connect(v,0,o,0)}
connect(o,0,d,0);connect(o,0,d,1);dsp(1)`,
  granular: `const ph=obj('phasor~ 20'),cs=obj('cos~'),a=obj('*~ -0.5'),b=obj('+~ 0.5'),nz=obj('noise~'),sh=obj('samphold~'),dep=obj('*~ 150'),base=obj('+~ 800'),os=obj('osc~'),w=obj('*~'),g=obj('*~ 0.5'),d=obj('dac~');
connect(ph,0,cs,0);connect(cs,0,a,0);connect(a,0,b,0);connect(nz,0,sh,0);connect(ph,0,sh,1);connect(sh,0,dep,0);connect(dep,0,base,0);connect(base,0,os,0);connect(os,0,w,0);connect(b,0,w,1);connect(w,0,g,0);connect(g,0,d,0);connect(g,0,d,1);dsp(1)`,
  feedback: `const r=obj('r trig'),m=msg('1 \\\\, 0 0 10'),vl=obj('vline~'),nz=obj('noise~'),bu=obj('*~'),sum=obj('+~'),dw=obj('delwrite~ fb 1000'),dr=obj('delread~ fb 100'),fb=obj('*~ 0.5'),g=obj('*~ 0.3'),d=obj('dac~');
connect(r,0,m,0);connect(m,0,vl,0);connect(vl,0,bu,1);connect(nz,0,bu,0);connect(bu,0,sum,0);connect(sum,0,dw,0);connect(dr,0,fb,0);connect(fb,0,sum,1);connect(sum,0,g,0);connect(g,0,d,0);connect(g,0,d,1);dsp(1)`,
  fft: `const ar=obj('array define mask 1024',200,10),nz=obj('noise~',10,10),sp=obj('pd spec',10,60),d=obj('dac~',10,110);
const C={canvas:sp};const bl=obj('block~ 1024',10,10,C),i=obj('inlet~',10,40,C),f=obj('rfft~',10,70,C),t1=obj('tabreceive~ mask',120,70,C),mr=obj('*~',10,100,C),mi=obj('*~',60,100,C),inv=obj('rifft~',10,130,C),sc=obj('*~ 0.000976562',10,160,C),o=obj('outlet~',10,190,C);
connect(i,0,f,0,C);connect(f,0,mr,0,C);connect(f,1,mi,0,C);connect(t1,0,mr,1,C);connect(t1,0,mi,1,C);connect(mr,0,inv,0,C);connect(mi,0,inv,1,C);connect(inv,0,sc,0,C);connect(sc,0,o,0,C);
connect(nz,0,sp,0);connect(sp,0,d,0);connect(nz,0,d,1);send('mask',0,...range(43).map(()=>1));dsp(1)`,
  big: `let prev=obj('osc~ 440',10,10);const h=obj('*~ 0.5',10,25);connect(prev,0,h,0);prev=h;for(const k of range(997)){const n=obj('*~ 1',10+(k%40)*60,40+Math.floor(k/40)*30);connect(prev,0,n,0);prev=n}const d=obj('dac~',10,900);connect(prev,0,d,0);connect(prev,0,d,1);dsp(1)`,
}

const TASKS: Task[] = [
  { name: 'FM 신디', guide: '기본 FM 신디사이저', async run(t) {
    const r = await t.call('pd_run_code', { code: code.fm }); const s = await t.render(1); t.verifyCalls()
    const v = t.check(s, [{ kind: 'fm', fc: 1000, fm: 200, n: 2, minDb: -40 }, { kind: 'healthy', signal: 'out0' }]); return { ok: r.ok && v.pass, dsp: v } } },
  { name: '폴리포닉(poly 4 + 하위 패치 목소리 4)', guide: '복잡한 폴리포닉 신디사이저', async run(t) {
    const r = await t.call('pd_run_code', { code: code.poly })
    for (const n of [60, 64, 67]) await t.call('pd_send_message', { receiver: 'notes', atoms: [String(n), '100'] })
    const a = await t.render(0.6); t.verifyCalls()
    const v1 = t.check(a, [{ kind: 'chord', hz: [261.626, 329.628, 391.995], skip: 0.1 }, { kind: 'healthy', signal: 'out0', maxDc: 0.02 }])
    await t.call('pd_send_message', { receiver: 'notes', atoms: ['64', '0'] }) // 음 끄기 → 목소리 놓임
    const b = await t.render(0.6); t.verifyCalls()
    const v2 = t.check(b, [{ kind: 'chord', hz: [261.626, 391.995], absent: [329.628], skip: 0.1 }])
    return { ok: r.ok && v1.pass && v2.pass, dsp: { chord: v1, noteOff: v2 }, notes: [`생성 연산 ${r.generatedOps}개(목소리 하위 패치 4개 포함) = 도구 부름 1번`] } } },
  { name: '그래뉼러(낟알 20/s, 낟알마다 음높이 무작위)', guide: 'Granular Synthesizer', async run(t) {
    const r = await t.call('pd_run_code', { code: code.granular }); const s = await t.render(2); t.verifyCalls()
    const v = t.check(s, [{ kind: 'density', grainsPerSec: 20, tolPct: 15 }, { kind: 'domRange', lo: 600, hi: 1000 }, { kind: 'healthy', signal: 'out0' }]); return { ok: r.ok && v.pass, dsp: v } } },
  { name: '피드백 지연 고리(100ms·이득 0.5)', guide: '피드백 기반 사운드 생성', async run(t) {
    const r = await t.call('pd_run_code', { code: code.feedback }); await t.call('pd_send_message', { receiver: 'trig', atoms: ['bang'] })
    const s = await t.render(3); t.verifyCalls()
    const v = t.check(s, [{ kind: 'decay', minT60: 0.7, maxT60: 1.4 }, { kind: 'healthy', signal: 'out0' }]); return { ok: r.ok && v.pass, dsp: v } } },
  { name: 'FFT 스펙트럼 처리(rfft~ 마스크 저역 2kHz, block~ 1024)', guide: 'FFT 기반 Spectral Processing', async run(t) {
    const r = await t.call('pd_run_code', { code: code.fft })
    const notes = [`1차 pd_run_code: ok=${r.ok} ${r.ok ? '' : `— ${JSON.stringify(r.errors)} (사전 검사 결함: Pd가 inlet~의 class를 'inlet'으로 알려 바깥 [pd] 입구를 제어로 셈 — patch-control.cjs syncParent)`}`]
    if (!r.ok) { // 같은 패치를 .pd 글로 열기(LOAD — 연결 사전 검사 없음, 엔진이 판단) — 결함 우회로 DSP만 재기
      const pdText = ['#N canvas 0 50 450 300 12;', '#X obj 200 10 array define mask 1024;', '#X obj 10 10 noise~;', '#N canvas 0 50 450 300 12;', '#X obj 10 10 block~ 1024;', '#X obj 10 40 inlet~;', '#X obj 10 70 rfft~;', '#X obj 120 70 tabreceive~ mask;', '#X obj 10 100 *~;', '#X obj 60 100 *~;', '#X obj 10 130 rifft~;', '#X obj 10 160 *~ 0.000976562;', '#X obj 10 190 outlet~;',
        '#X connect 1 0 2 0;', '#X connect 2 0 4 0;', '#X connect 2 1 5 0;', '#X connect 3 0 4 1;', '#X connect 3 0 5 1;', '#X connect 4 0 6 0;', '#X connect 5 0 6 1;', '#X connect 6 0 7 0;', '#X connect 7 0 8 0;', '#X restore 10 60 pd spec;', '#X obj 10 110 dac~;', '#X connect 1 0 2 0;', '#X connect 2 0 3 0;', '#X connect 1 0 3 1;', ''].join('\n')
      const l = await t.call('pd_restore_patch', { text: pdText }); await t.call('pd_send_message', { receiver: 'mask', atoms: ['0', ...Array(43).fill('1')] }); await t.call('pd_set_dsp', { on: true })
      notes.push(`2차 pd_restore_patch(.pd 글) ok=${l.ok} 상자 ${l.objects} 연결 ${l.connections}`)
    }
    const s = await t.render(3); t.verifyCalls()
    const v = t.check({ out0: s.out0!, in: s.out1! }, [{ kind: 'filter', type: 'lowpass', cutoffHz: 2015, tolPct: 15, input: 'in', output: 'out0', skip: 0.1 }, { kind: 'finite', signal: 'out0' }])
    notes.push('창 없음·겹침 1(사각 블록) — 블록 경계 불연속은 남음(−3dB·8배 감쇠로만 판정)')
    return { ok: v.pass, dsp: v, errors: r.ok ? 0 : 1, recovered: r.ok ? 0 : (v.pass ? 1 : 0), notes } } },
  { name: '대규모 1000상자·1000연결(신호 사슬)', guide: '다수의 객체와 연결', async run(t) {
    const r = await t.call('pd_run_code', { code: code.big }); const st = await t.call('pd_get_state', {})
    const t0 = performance.now(); const s = await t.render(1); const renderMs = performance.now() - t0; t.verifyCalls()
    const v = t.check(s, [{ kind: 'sine', hz: 440, tolHz: 1 }, { kind: 'healthy', signal: 'out0' }])
    return { ok: r.ok && st.objects === 1000 && st.connections === 1000 && v.pass, dsp: { ...v, renderMsPer1s: r3(renderMs), realtimeFactor: r3(1000 / renderMs) }, notes: [`엔진 다시 읽기: 상자 ${st.objects} · 연결 ${st.connections} · 거래 ${r.ms}ms`] } } },
  { name: '같은 짓기를 낱개 도구로(상자 200·연결 199)', guide: '대규모 — 낱개 부름 비교(공개 MCP 방식)', async run(t) {
    let prev = (await t.call('pd_create_object', { type: 'osc~', args: ['440'], x: 10, y: 10 })).created?.[0] ?? 0, ok = true
    const st0 = await t.call('pd_get_state', {}); prev = st0.objects - 1
    for (let k = 0; k < 199; k++) { await t.call('pd_create_object', { type: '*~', args: ['1'], x: 10, y: 40 + k }); await t.call('pd_connect', { source_id: prev, source_outlet: 0, target_id: prev + 1, target_inlet: 0 }); prev++ }
    const st = await t.call('pd_get_state', {}); ok = st.objects === 200 && st.connections === 199
    return { ok, notes: [`상자 ${st.objects} · 연결 ${st.connections}`] } } },
  { name: '실시간 파라미터 수정(소리 나는 중 주파수·이득)', guide: '실시간 파라미터 수정', async run(t) {
    const r = await t.call('pd_run_code', { code: `const f=obj('r freq'),o=obj('osc~ 440'),g=obj('*~ 0.25'),d=obj('dac~');connect(f,0,o,0);connect(o,0,g,0);connect(g,0,d,0);connect(g,0,d,1);dsp(1)` })
    const a = await t.render(0.5); t.verifyCalls(); const v1 = t.check(a, [{ kind: 'sine', hz: 440 }])
    const t0 = performance.now(); await t.call('pd_set_value', { receiver: 'freq', value: 880 }); const setMs = performance.now() - t0
    const b = await t.render(0.5); t.verifyCalls(); const v2 = t.check(b, [{ kind: 'sine', hz: 880 }])
    const g = await t.call('pd_get_graph', {}); const gi = g.objects.find((o: Any) => o.text === '*~ 0.25').i
    const e = await t.call('pd_edit_object', { ref: gi, text: '*~ 0.1' }); const c = await t.render(0.5); t.verifyCalls()
    const v3 = t.check(c, [{ kind: 'sine', hz: 880 }, { kind: 'amp', peak: 0.1, tol: 0.002, signal: 'out0', skip: 0.01 }])
    return { ok: r.ok && v1.pass && v2.pass && e.ok && v3.pass, dsp: { before: v1, afterSet: v2, afterEdit: v3, setValueMs: r3(setMs) }, notes: ['osc~는 고치지 않아 위상·연결 유지(제자리 글 고치기: *~만 다시 만듦)'] } } },
  { name: '오류 삽입 → 진단 → 복구', guide: '오류를 삽입한 패치의 진단 및 복구', async run(t) {
    // 사람이 가져온 고장 패치(이름 오타 · 지연 없는 신호 고리 · dac~ 안 이어짐)를 연다
    const broken = '#N canvas 0 50 450 300 12;\n#X obj 10 10 oscc~ 440;\n#X obj 10 40 +~;\n#X obj 10 70 *~ 0.25;\n#X obj 10 100 dac~;\n#X obj 150 10 osc~ 220;\n#X connect 0 0 1 0;\n#X connect 1 0 2 0;\n#X connect 2 0 1 1;\n#X connect 4 0 1 0;\n'
    await t.call('pd_restore_patch', { text: broken }); let errors = 3
    const st = await t.call('pd_get_state', {}); const log = await t.call('pd_log', {})
    const text = (await t.call('pd_save_patch', {})).text; t.verifyCalls() // dsptest inspect 1번(진단)
    const issues = lint(text, log.text, { objects: (await t.call('pd_get_graph', {})).objects })
    const found = { failed: st.broken.map((b: Any) => b.text), lint: issues.map((i) => `${i.kind}@${i.path}`) }
    // 복구 한 거래: 오타 상자 글 고치기 · 고리 끊기 · 출력 잇기
    const fix = await t.call('pd_apply', { ops: [{ op: 'edit', ref: 0, text: 'osc~ 440' }, { op: 'disconnect', from: 2, outlet: 0, to: 1, inlet: 1 }, { op: 'connect', from: 2, outlet: 0, to: 3, inlet: 0 }, { op: 'connect', from: 2, outlet: 0, to: 3, inlet: 1 }, { op: 'dsp', on: true }] })
    const s = await t.render(1); t.verifyCalls()
    const v = t.check(s, [{ kind: 'chord', hz: [440, 220], minDb: -3 }, { kind: 'healthy', signal: 'out0' }])
    const text2 = (await t.call('pd_save_patch', {})).text, after = lint(text2, (await t.call('pd_log', {})).text)
    // 사전 검사가 막는 잘못(신호→제어 연결 · 없는 이름) — 엔진 그대로인지
    const before = (await t.call('pd_save_patch', {})).text
    const bad = await t.call('pd_apply', { ops: [{ op: 'create', id: 'm', text: 'metro 100' }, { op: 'connect', from: 0, outlet: 0, to: 'm', inlet: 0 }, { op: 'create', text: 'notanobject~' }] }); errors += 2
    const same = (await t.call('pd_save_patch', {})).text === before
    const recovered = (fix.ok && v.pass && after.length === 0 ? 3 : 0) + (!bad.ok && same ? 2 : 0)
    return { ok: recovered === errors, errors, recovered, dsp: v, notes: [`진단: ${JSON.stringify(found)}`, `복구 거래 ok=${fix.ok} · 복구 뒤 점검 ${after.length}건`, `사전 검사 거절: ${JSON.stringify(bad.errors).slice(0, 200)} · 패치 바이트 그대로=${same}`] } } },
  { name: 'Max 패치 변환(ref/b FM 비브라토 .maxpat → maxpat2pd --ops → pd_apply)', guide: '기존 Max 패치의 Pd 변환', async run(t) {
    const dir = mkdtempSync(join(tmpdir(), 'bench-')), out = join(dir, 'b.json')
    execFileSync('python3', ['-I', resolve(ROOT, 'integrations/pd-port/maxpat2pd.py'), resolve(ROOT, 'app/e2e/assets/ref/b/patch.maxpat'), '--ops', '-o', out], { stdio: 'pipe' }); t.verifyCalls() // 변환 CLI 1번
    const ops = JSON.parse(readFileSync(out, 'utf8')).ops
    const r = await t.call('pd_apply', { ops: [...ops, { op: 'dsp', on: true }] }); const s = await t.render(2); t.verifyCalls()
    const v = t.check(s, [{ kind: 'domRange', lo: 330, hi: 550 }, { kind: 'finite', signal: 'out0' }, { kind: 'band', lo: 330, hi: 550, minShare: 0.95 }])
    // 큰 것: tidewell_fdn(229상자) — 못 옮긴 상자(max/…)가 든 연산 묶음을 사전 검사가 어떻게 다루나
    const out2 = join(dir, 't.json'); execFileSync('python3', ['-I', resolve(ROOT, 'integrations/pd-port/maxpat2pd.py'), resolve(ROOT, 'integrations/artworks/tidewell/max/tidewell_fdn.maxpat'), '--ops', '-o', out2], { stdio: 'pipe' })
    await t.call('pd_clear_canvas', {}); const r2 = await t.call('pd_apply', { ops: JSON.parse(readFileSync(out2, 'utf8')).ops })
    return { ok: r.ok && v.pass, dsp: v, notes: [`ref/b 연산 ${ops.length}개 한 거래 ok=${r.ok}`, `tidewell_fdn 연산 → ok=${r2.ok} phase=${r2.phase} 오류 ${(r2.errors ?? []).length}건 예: ${JSON.stringify((r2.errors ?? []).slice(0, 2)).slice(0, 220)}`] } } },
]

async function stdioLatency(n = 50) {
  const child = spawn(process.execPath, [resolve(ROOT, 'desktop/pd-mcp-server.cjs')], { stdio: ['pipe', 'pipe', 'ignore'] })
  let buf = ''; const waits = new Map<number, (v: Any) => void>()
  child.stdout.on('data', (d) => { buf += d; let k; while ((k = buf.indexOf('\n')) >= 0) { const m = JSON.parse(buf.slice(0, k)); buf = buf.slice(k + 1); waits.get(m.id)?.(m) } })
  let id = 0; const rpc = (method: string, params: Any) => new Promise<Any>((res) => { const i = ++id; waits.set(i, res); child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: i, method, params }) + '\n') })
  await rpc('initialize', {}); const list = await rpc('tools/list', {})
  const lat: number[] = []
  for (let k = 0; k < n; k++) { const t0 = performance.now(); await rpc('tools/call', { name: 'pd_get_state', arguments: {} }); lat.push(performance.now() - t0) }
  const t0 = performance.now(); const big = await rpc('tools/call', { name: 'pd_run_code', arguments: { code: code.fm } }); const runCodeMs = performance.now() - t0
  child.stdin.end(); lat.sort((a, b) => a - b)
  return { tools: list.result.tools.length, getStateMs: { p50: r3(lat[n >> 1]!), p95: r3(lat[Math.floor(n * 0.95)]!), max: r3(lat[n - 1]!) }, runCodeFmMs: r3(runCodeMs), runCodeOk: !JSON.parse(big.result.content[0].text).ok === false }
}

async function main() {
  const write = process.argv.includes('--write'), results: Any[] = []
  for (const task of TASKS) {
    const srv = createServer(), pid = srv.pd.child.pid as number
    await srv.callTool('pd_init', {})
    let calls = 0, verify = 0, bytes = 0, rMs = 0, rSec = 0; const lat: number[] = []
    const ctx: Ctx = {
      srv,
      async call(name, args = {}) { calls++; const t0 = performance.now(); const r = await srv.callTool(name, args); lat.push(performance.now() - t0); bytes += r.text.length; try { return JSON.parse(r.text) } catch { return { ok: false, text: r.text } } },
      async render(sec) { const t0 = performance.now(); const { left, right } = await srv.pd.render(Math.round((sec * SR) / 64) * 64); rMs += performance.now() - t0; rSec += sec; return { out0: left, out1: right } },
      check: (sigs, checks) => { const v = judge(sigs, SR, checks); return { pass: v.pass, verdicts: v.verdicts.map((d) => `${d.kind}: ${d.pass ? '통과' : '실패'} — ${d.reason}`), measured: v.verdicts.map((d) => d.measured) } },
      verifyCalls: () => { verify++ },
    }
    const cpu0 = procStat(pid), ncpu0 = process.cpuUsage(), t0 = performance.now()
    let res: Any
    try { res = await task.run(ctx) } catch (e) { res = { ok: false, notes: [`예외: ${(e as Error).message}`] } }
    const wall = performance.now() - t0, cpu = procStat(pid) - cpu0, nc = process.cpuUsage(ncpu0), rss = procRss(pid)
    lat.sort((a, b) => a - b)
    results.push({ task: task.name, guide: task.guide, ok: res.ok, toolCalls: calls, verifyCalls: verify, wallMs: Math.round(wall), latencyMs: lat.length ? { mean: r3(lat.reduce((s, x) => s + x, 0) / lat.length), max: r3(lat[lat.length - 1]!) } : null,
      respBytes: bytes, renderMsPerAudioSec: rSec ? r3(rMs / rSec) : null, pdServeCpuMs: r3(cpu), nodeCpuMs: r3((nc.user + nc.system) / 1000), pdServeRssKb: rss, nodeRssKb: Math.round(process.memoryUsage().rss / 1024), errors: res.errors ?? 0, recovered: res.recovered ?? 0, dsp: res.dsp ?? null, notes: res.notes ?? [] })
    await srv.close()
    console.error(`${res.ok ? 'PASS' : 'FAIL'} ${task.name} — 부름 ${calls}+${verify} · ${Math.round(wall)}ms`)
  }
  const stdio = await stdioLatency()
  const out = { at: new Date().toISOString(), commit: execFileSync('git', ['-C', ROOT, 'rev-parse', '--short', 'HEAD']).toString().trim(), host: `VM Linux · node ${process.version}`, engine: 'pd-serve (Pd 0.56.5 f009fd8 + libpd ba0dc63) — 실행 중 엔진에서 RENDER', stdio, results }
  if (write) writeFileSync(resolve(ROOT, 'integrations/pd-port/engine-check/bench.json'), JSON.stringify(out, null, 1) + '\n')
  console.log(JSON.stringify(out, null, 1))
}
await main()
