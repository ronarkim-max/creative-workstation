"""PD-MCP-PORT-01 결과물 5: integrations/pd-port/maxpat2pd.py(.maxpat → .pd/FUDI) 시험.
등급: 변환 규칙(글만 비교) — 결과 .pd를 진짜 Pd 엔진에서 열어 소리를 재는 것은 B·C 몫(보고의 engine_checked가 늘 False인지도 본다)."""
import hashlib
import importlib.util
import json
import pathlib
import subprocess
import sys
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location('maxpat2pd', ROOT / 'integrations' / 'pd-port' / 'maxpat2pd.py')
m2p = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(m2p)
FIX = ROOT / 'app' / 'src' / 'loop' / 'fixtures' / 'maxpat' / 'A-irregular.maxpat'


def box(i, text, x=0, y=0, cls='newobj', **kw):
    b = {'id': f'obj-{i}', 'maxclass': cls, 'patching_rect': [x, y, 60, 22]}
    if text is not None:
        b['text'] = text
    b.update(kw)
    return {'box': b}


def cord(a, o, b, i):
    return {'patchline': {'source': [f'obj-{a}', o], 'destination': [f'obj-{b}', i]}}


def patch(boxes, lines):
    return {'patcher': {'boxes': boxes, 'lines': lines}}


def run(p, **kw):
    c = m2p.Converter(m2p.load_db(), **kw)
    return c.convert(p), c.report


def lines_of(text):
    return [ln for ln in text.split('\n') if ln]


def check_indices(test, text):
    """캔버스마다 connect 번호가 그 캔버스 상자 안에 있는가(#N canvas…#X restore는 부모에서 1개)."""
    stack = [0]
    for ln in lines_of(text)[1:]:
        if ln.startswith('#N canvas'):
            stack.append(0)
        elif ln.startswith('#X restore'):
            stack.pop()
            stack[-1] += 1
        elif ln.startswith('#X connect'):
            a, _, b, _ = (int(v) for v in ln[11:-1].split())
            test.assertTrue(a < stack[-1] and b < stack[-1], ln)
        elif ln.startswith('#X declare'):
            pass
        elif ln.startswith('#X '):
            stack[-1] += 1


class Maxpat2Pd(unittest.TestCase):
    def test_sine_chain_converts_with_same_box_order(self):
        text, rep = run(patch([box(1, 'cycle~ 440'), box(2, '*~ 0.2'), box(3, 'dac~')], [cord(1, 0, 2, 0), cord(2, 0, 3, 0), cord(2, 0, 3, 1)]))
        self.assertEqual(lines_of(text), ['#N canvas 0 50 1000 800 12;', '#X obj 0 0 osc~ 440;', '#X obj 0 0 *~ 0.2;', '#X obj 0 0 dac~ 1 2;',
                                          '#X connect 0 0 1 0;', '#X connect 1 0 2 0;', '#X connect 1 0 2 1;'])
        self.assertFalse(rep['engine_checked'])
        self.assertTrue(any('cycle~' in w['text'] and 'RESETS phase' in w['text'] for w in rep['warnings']), 'cycle~→osc~ 뜻 차이를 보고')

    def test_unconverted_box_keeps_its_place_and_cords(self):
        text, rep = run(patch([box(1, 'cycle~ 220'), box(2, 'gen~'), box(3, 'dac~')], [cord(1, 0, 2, 0), cord(2, 0, 3, 0)]))
        ls = lines_of(text)
        self.assertEqual(ls[2], '#X obj 0 0 max/gen~;')
        self.assertIn('#X connect 0 0 1 0;', ls)
        self.assertIn('#X connect 1 0 2 0;', ls)
        self.assertTrue(ls[-1].startswith('#X text'), '설명 주석은 모든 상자·선 뒤(번호가 흔들리지 않게)')
        self.assertEqual([u['max'] for u in rep['unconverted']], ['gen~'])
        check_indices(self, text)

    def test_signal_into_right_inlet_drops_scalar_argument(self):
        text, rep = run(patch([box(1, 'cycle~ 1'), box(2, 'cycle~ 440'), box(3, '*~ 0.5')], [cord(2, 0, 3, 0), cord(1, 0, 3, 1)]))
        self.assertIn('#X obj 0 0 *~;', lines_of(text))
        self.assertTrue(any('argument removed' in w['text'] for w in rep['warnings']))
        text2, _ = run(patch([box(1, 'cycle~ 440'), box(2, '*~ 0.5')], [cord(1, 0, 2, 0)]))
        self.assertIn('#X obj 0 0 *~ 0.5;', lines_of(text2), '왼쪽만 신호면 인자 유지')

    def test_locals_messages_and_dsp(self):
        text, rep = run(patch([box(1, 'r #0_x'), box(2, '1 3, 0 260', cls='message'), box(3, ';\rdsp start', cls='message'), box(4, 'a, b; c', cls='comment'), box(5, 't b i')], []))
        ls = lines_of(text)
        self.assertIn('#X obj 0 0 receive $0_x;', ls)
        self.assertIn('#X msg 0 0 1 3 \\, 0 260;', ls)
        self.assertIn('#X msg 0 0 \\; pd dsp 1;', ls)
        self.assertIn('#X text 0 0 a \\, b \\; c;', ls)
        self.assertIn('#X obj 0 0 trigger b f;', ls)

    def test_libraries_only_when_allowed(self):
        p = patch([box(1, '1 10, 0 200', cls='message'), box(2, 'line~'), box(3, 'dac~')], [cord(1, 0, 2, 0), cord(2, 0, 3, 0)])
        text, rep = run(p)
        self.assertIn('#X obj 0 0 max/line~;', lines_of(text))
        self.assertIn('cyclone/line~', rep['unconverted'][0]['why'])
        text, rep = run(p, libs=['vanilla', 'cyclone'])
        ls = lines_of(text)
        self.assertEqual(ls[1], '#X declare -lib cyclone;')
        self.assertIn('#X obj 0 0 cyclone/line~;', ls)
        self.assertEqual(ls[-1], '#X obj 0 0 declare -lib cyclone;', '[declare] 상자는 맨 끝(번호 0이 아님)')
        self.assertIn('#X connect 0 0 1 0;', ls)
        self.assertEqual(rep['needs_declare'], ['cyclone'])
        check_indices(self, text)

    def test_cords_beyond_known_pd_outlets_are_dropped_and_reported(self):
        text, rep = run(patch([box(1, 'tapin~ 1000'), box(2, 'tapout~ 250')], [cord(1, 0, 2, 0)]))
        self.assertNotIn('#X connect 0 0 1 0;', lines_of(text))
        self.assertEqual(len(rep['dropped_cords']), 1)
        self.assertIn('#X obj 0 0 delwrite~ $0-dl 1000;', lines_of(text))
        self.assertIn('#X obj 0 0 delread4~ $0-dl 250;', lines_of(text))

    def test_subpatch_and_fudi_mode(self):
        sub = {'boxes': [box(10, None, cls='inlet'), box(11, '* 2'), box(12, None, cls='outlet')], 'lines': [cord(10, 0, 11, 0), cord(11, 0, 12, 0)]}
        p = patch([box(1, 'p double', patcher=sub), box(2, 'print')], [cord(1, 0, 2, 0)])
        text, _ = run(p)
        ls = lines_of(text)
        self.assertIn('#N canvas 0 50 640 480 double 0;', ls)
        self.assertIn('#X restore 0 0 pd double;', ls)
        check_indices(self, text)
        fudi, rep = run(patch([box(1, 'cycle~ 440'), box(2, 'dac~')], [cord(1, 0, 2, 0)]), fudi=True)
        self.assertEqual(lines_of(fudi), ['obj 0 0 osc~ 440;', 'obj 0 0 dac~ 1 2;', 'connect 0 0 1 0;'])
        _, rep = run(p, fudi=True)
        self.assertIn('--fudi', rep['unconverted'][0]['why'])

    def test_ops_for_common_patch_control_layer(self):
        """B의 공통 조작 계층(runTx) 연산 꼴: create{id,kind,text,x,y,canvas?}·connect{from,outlet,to,inlet}. 하위 패치가 맨 앞이어도."""
        sub = {'boxes': [box(10, None, cls='inlet'), box(11, '* 2'), box(12, None, cls='outlet')], 'lines': [cord(10, 0, 11, 0), cord(11, 0, 12, 0)]}
        text, _ = run(patch([box(1, 'p double', patcher=sub), box(2, 'print')], [cord(1, 0, 2, 0)]))
        ops = m2p.pd_to_ops(text)
        self.assertEqual(ops[0], {'op': 'create', 'id': 'c0_0', 'kind': 'obj', 'text': 'pd double', 'x': 0, 'y': 0})
        self.assertEqual([o['canvas'] for o in ops[1:6]], ['c0_0'] * 5)
        self.assertEqual(ops[-1], {'op': 'connect', 'from': 'c0_0', 'outlet': 0, 'to': 'c0_1', 'inlet': 0})
        ids = [o['id'] for o in ops if o['op'] == 'create']
        self.assertEqual(len(ids), len(set(ids)))
        for o in ops:
            if o['op'] == 'create':
                self.assertRegex(o['id'], r'^[A-Za-z_][A-Za-z0-9_.-]{0,63}$')
                self.assertNotRegex(o['text'], r'(^|[^\\]);')
            else:
                self.assertIn(o['from'], ids)
                self.assertIn(o['to'], ids)
        full = m2p.pd_to_ops(run(json.loads(FIX.read_text(encoding='utf-8')))[0])
        self.assertGreater(len(full), 90, '물체+선 90개 넘는 패치도 연산 목록 하나(한 거래 = 한 번 부름)')

    def test_real_fixture_and_original_protection(self):
        before = hashlib.sha256(FIX.read_bytes()).hexdigest()
        text, rep = run(json.loads(FIX.read_text(encoding='utf-8')))
        check_indices(self, text)
        self.assertGreater(len(rep['converted']), 20)
        self.assertTrue(rep['unconverted'])  # gen~·poly~·bpatcher·js 등은 정직하게 못 옮김
        with tempfile.TemporaryDirectory() as d:
            r = subprocess.run([sys.executable, '-I', str(ROOT / 'integrations' / 'pd-port' / 'maxpat2pd.py'), str(FIX), '-o', str(FIX)], capture_output=True, text=True)
            self.assertNotEqual(r.returncode, 0)
            out = pathlib.Path(d) / 'x.pd'
            out.write_text('keep')
            r = subprocess.run([sys.executable, '-I', str(ROOT / 'integrations' / 'pd-port' / 'maxpat2pd.py'), str(FIX), '-o', str(out)], capture_output=True, text=True)
            self.assertNotEqual(r.returncode, 0)
            self.assertEqual(out.read_text(), 'keep')
        self.assertEqual(hashlib.sha256(FIX.read_bytes()).hexdigest(), before)

    def test_poly_ports_drop_number_and_order_x_by_number(self):
        # PD-FIX-02: Max [in N]/[out~ N] 번호 → Pd는 인자 없는 inlet/outlet~ + x 순서. 원래 x 순서가 번호와 다르면 x를 맞추고 보고.
        p = patch([box(1, 'in 2', 200, 10), box(2, 'in~ 1', 10, 10), box(3, 'in 3', 100, 10), box(4, 'out~ 1', 10, 200), box(5, '*~', 10, 100)],
                  [cord(2, 0, 5, 0), cord(5, 0, 4, 0)])
        text, rep = run(p)
        ls = lines_of(text)
        self.assertEqual(ls[1:6], ['#X obj 100 10 inlet;', '#X obj 10 10 inlet~;', '#X obj 200 10 inlet;', '#X obj 10 200 outlet~;', '#X obj 10 100 *~;'])
        self.assertEqual(sorted((m['max'], m['x_from'], m['x_to']) for m in rep['port_moves']), [('in 2', 200, 100), ('in 3', 100, 200)])
        self.assertTrue(any('original x not kept' in w['text'] for w in rep['warnings']))
        # 이미 번호 순서면 x 그대로, 옮김 없음
        text2, rep2 = run(patch([box(1, 'in 1', 10, 10), box(2, 'in 2', 90, 10)], []))
        self.assertEqual(lines_of(text2)[1:3], ['#X obj 10 10 inlet;', '#X obj 90 10 inlet;'])
        self.assertEqual(rep2['port_moves'], [])
        # 같은 x 두 개는 1 띄워 순서를 확정, 빠진 번호는 경고
        text3, rep3 = run(patch([box(1, 'out 3', 50, 10), box(2, 'out 1', 50, 10)], []))
        self.assertEqual(lines_of(text3)[1:3], ['#X obj 51 10 outlet;', '#X obj 50 10 outlet;'])
        self.assertTrue(any('gaps' in w['text'] for w in rep3['warnings']))

    def test_broken_maxpat_reports_json_error_not_traceback(self):
        # PD-FIX-03: 깨진 .maxpat → 종료 코드 2 + 보고 JSON {ok:false, error{code,message}} (stdout·--report), .pd는 쓰지 않음
        conv = ROOT / 'integrations' / 'pd-port' / 'maxpat2pd.py'
        broken = ROOT / 'app' / 'src' / 'loop' / 'fixtures' / 'maxpat' / 'broken.maxpat'
        with tempfile.TemporaryDirectory() as d:
            out, rep = pathlib.Path(d) / 'b.pd', pathlib.Path(d) / 'b.json'
            r = subprocess.run([sys.executable, '-I', str(conv), str(broken), '-o', str(out), '--report', str(rep)], capture_output=True, text=True)
            self.assertEqual(r.returncode, 2)
            self.assertNotIn('Traceback', r.stderr)
            self.assertFalse(out.exists())
            j = json.loads(rep.read_text(encoding='utf-8'))
            self.assertEqual((j['ok'], j['error']['code']), (False, 'bad-json'))
            self.assertEqual(json.loads(r.stdout)['error']['code'], 'bad-json')
            for body, code in (('[1, 2]', 'no-patcher'), ('{"patcher": {"boxes": [{"box": {"id": "a"}}], "lines": [{"patchline": {}}]}}', 'bad-structure')):
                f = pathlib.Path(d) / 'x.maxpat'
                f.write_text(body)
                r = subprocess.run([sys.executable, '-I', str(conv), str(f)], capture_output=True, text=True)
                self.assertEqual(r.returncode, 2, r.stderr)
                self.assertNotIn('Traceback', r.stderr)
                self.assertEqual(json.loads(r.stdout)['error']['code'], code)


if __name__ == '__main__':
    unittest.main()
