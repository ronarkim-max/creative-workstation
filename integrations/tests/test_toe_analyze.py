"""PK-16 .toe 원본 분석(EPL-01) 시험 — fake-sdk 등급(가짜 TD 위에서 진짜 touchdesigner_setup.py·td_pick.py를 바꾸지 않고 실행).

네트워크(사람이 만든 작품의 사본이라고 가정, /project1): 되먹임 흔적(noise1 → comp1 add ← level1(opacity 0.92) ← fb1 Feedback TOP,
Target = comp1), CHOP 거르기(noise_chop → filter1 Filter CHOP 'halfbox' 0.25초 — 가짜 TD가 문서 뜻대로 '지난 샘플 평균'을
따로 계산한 값), Text DAT 스크립트, 영상 파일(없음)·그림 파일(있음), 개인(보호) COMP, 우리 /cw_probe.
확인하는 것: 실제 구조(연결 순서·식·참조·Target TOP·기본값인 핵심 파라미터·CHOP 샘플·DAT 글) · 읽기만(파라미터·연결·쿡 그대로) ·
보호 COMP 안은 안 봄 · 없는 파일 표시 · .toe 파일을 직접 읽지 않음 · 앱 해석(app/src/loop/toe-source.ts)과 같은 답 파일.
확인하지 못하는 것: 진짜 TD의 Channel.vals·Par.bindExpr·isPrivacyActive·project.folder·Filter CHOP 실제 계산(A-PK16-TD, real-app).
"""
import json
import math
import os
import pathlib
import random
import tempfile
import types
import unittest

from fake_td import FakeTD

SETUP = pathlib.Path(__file__).resolve().parents[1] / 'touchdesigner_setup.py'
FIXTURE = pathlib.Path(__file__).resolve().parents[2] / 'app' / 'src' / 'loop' / 'toe-source.fixture.json'
RATE = 60


def halfbox(xs, n):
    """가짜 TD의 Filter CHOP 'Left Half Box'(문서: 지난 샘플만, 같은 무게) — 우리 번역(한 극 저역 통과)과 따로 계산."""
    return [sum(xs[max(0, i - n + 1):i + 1]) / len(xs[max(0, i - n + 1):i + 1]) for i in range(len(xs))]


def network(tmp):
    td = FakeTD()
    td.run_text(SETUP.read_text(encoding='utf-8'), td.root, str(SETUP))
    g = td.run_dat('/cw_probe/send_picture')
    g['project'] = types.SimpleNamespace(folder=tmp, name='garden.cw-analysis-20261109-142005.toe')
    p = td.root.create('baseCOMP', 'project1')
    noise = p.create('noiseTOP', 'noise1')
    noise.par.period = 4.0
    fb = p.create('feedbackTOP', 'fb1')
    level = p.create('levelTOP', 'level1')
    level.par.opacity = 0.92
    comp = p.create('compositeTOP', 'comp1')
    comp.par.operand = 'add'
    out = p.create('nullTOP', 'out1')
    fb._in, level._in, comp._in, out._in = [noise], [fb], [noise, level], [comp]
    fb.par.top = 'comp1'
    fb.par.reset  # noqa: B018 - a default-valued key parameter (sent with default: True)
    noise.nodeX, fb.nodeX, level.nodeX, comp.nodeX, out.nodeX = 0, 200, 400, 600, 800
    rng = random.Random(7)
    xs, v = [], 0.0
    for _ in range(120):
        v += rng.uniform(-0.1, 0.1)
        xs.append(round(v, 6))
    nchop = p.create('noiseCHOP', 'noise_chop')
    filt = p.create('filterCHOP', 'filter1')
    filt._in = [nchop]
    filt.par.type, filt.par.width, filt.par.widthunit, filt.par.effect = 'halfbox', 0.25, 'seconds', 1.0
    ys = halfbox(xs, int(round(0.25 * RATE)))
    for o, vals in ((nchop, xs), (filt, ys)):
        o.chans = (lambda vals=vals: [types.SimpleNamespace(name='chan1', vals=list(vals))])
        o.rate, o.numSamples, o.start = RATE, len(vals), 0
    filt.par.timeslice = False
    lagged = p.create('mathCHOP', 'scale1')
    lagged._in = [filt]
    lagged.par.gain = 1.0
    lagged.par.gain.expr = "op('filter1')['chan1'] * 2"
    script = p.create('textDAT', 'notes')
    script.text = "def onCook(scriptOp):\n    scriptOp.clear()\n"
    movie = p.create('moviefileinTOP', 'movie1')
    movie.par.file = 'media/clip.mov'
    pic = p.create('moviefileinTOP', 'still1')
    os.makedirs(os.path.join(tmp, 'media'), exist_ok=True)
    with open(os.path.join(tmp, 'media', 'still.png'), 'wb') as f:
        f.write(b'png')
    pic.par.file = 'media/still.png'
    secret = p.create('baseCOMP', 'secret')
    secret.isPrivate = secret.isPrivacyActive = True
    inner = secret.create('noiseTOP', 'hidden_noise')
    inner.par.period = 9.0
    for o in (noise, fb, level, comp, out, nchop, filt):
        o.totalCooks = 10
    return td, g


def state(td):
    """읽기만인지 볼 상태: 모든 OP의 파라미터 값·식·모드, 연결, 쿡 수, 우회."""
    out = {}
    for path, o in sorted(td.ops.items()):
        out[path] = (o.OPType, [i.path for i in o._in if i is not None], sorted((k, repr(p._val), p._expr, str(p.mode), p.isDefault) for k, p in o._pars.items()),
                     o.cooks, o.bypass, o.alive)
    return out


class Analyze(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix='pk16-toe-')
        self.td, self.g = network(self.tmp)

    def ask(self, item=None):
        self.g['_acks'].clear()
        self.g['_ack']({'v': 1, 'analyze': {}, 'ack': 'z1'}, self.g['_analyze'](item or {}))
        body = json.loads(self.g['_acks'][-1][8:])
        self.assertEqual((body['ack'], body['status']), ('z1', 'applied'), body.get('detail'))
        return body['data']

    def ops(self, data):
        return {o['path']: o for o in data['ops']}

    def test_feedback_loop_and_its_parts_are_read_as_they_are(self):
        ops = self.ops(self.ask())
        fb = ops['/project1/fb1']
        pars = {p['name']: p for p in fb['pars']}
        self.assertEqual(pars['top']['value'], {'op': '/project1/comp1'}, 'Feedback TOP의 Target TOP(OP 값)')
        self.assertIn('/project1/comp1', fb['refs'])
        self.assertTrue(pars['reset']['default'], '기본값이어도 알고리즘을 정하는 값은 보냄')
        self.assertEqual(ops['/project1/comp1']['inputs'], ['/project1/noise1', '/project1/level1'], '연결 순서 그대로')
        self.assertEqual({p['name']: p['value'] for p in ops['/project1/level1']['pars']}['opacity'], 0.92)
        self.assertEqual({p['name']: p['value'] for p in ops['/project1/comp1']['pars']}['operand'], 'add')
        self.assertEqual(ops['/project1/fb1']['cook'], {'total': 10.0})

    def test_open_project_file_name_is_reported(self):
        data = self.ask()
        self.assertEqual((data['folder'], data['file']), (self.tmp, 'garden.cw-analysis-20261109-142005.toe'), 'PK-16 (b): 앱이 폴더 + 이름으로 사본인지 확인')

    def test_chop_filter_with_its_samples_and_expressions_with_references(self):
        ops = self.ops(self.ask())
        f = ops['/project1/filter1']
        self.assertEqual({p['name']: p['value'] for p in f['pars'] if p['name'] in ('type', 'width', 'widthunit', 'effect')},
                         {'type': 'halfbox', 'width': 0.25, 'widthunit': 'seconds', 'effect': 1.0})
        self.assertEqual((f['rate'], f['samples'], f['chans'][0]['name'], f['chans'][0]['n']), (RATE, 120, 'chan1', 120))
        self.assertEqual(len(ops['/project1/noise_chop']['chans'][0]['vals']), 120)
        gain = next(p for p in ops['/project1/scale1']['pars'] if p['name'] == 'gain')
        self.assertEqual((gain['mode'], gain['expr']), ('expression', "op('filter1')['chan1'] * 2"))
        self.assertIn('/project1/filter1', ops['/project1/scale1']['refs'])
        self.assertIn('def onCook', ops['/project1/notes']['text'])

    def test_protected_comp_is_named_but_never_looked_into(self):
        data = self.ask()
        ops = self.ops(data)
        self.assertEqual(data['protected'], ['/project1/secret'])
        self.assertTrue(ops['/project1/secret']['private'])
        self.assertNotIn('pars', ops['/project1/secret'])
        self.assertFalse([p for p in ops if p.startswith('/project1/secret/')], '안의 OP는 하나도 없음')
        asked = self.ask({'root': '/project1/secret'})
        self.assertEqual(asked['unknown']['code'], 'protected')

    def test_missing_file_is_said_and_found_file_is_not(self):
        data = self.ask()
        self.assertIn({'code': 'file-missing', 'path': '/project1/movie1', 'par': 'file', 'value': 'media/clip.mov'}, data['unsupported'])
        self.assertEqual(self.ops(data)['/project1/still1']['files'], [{'par': 'file', 'value': 'media/still.png', 'found': True}])

    def test_reading_changes_nothing_in_td(self):
        before = state(self.td)
        for item in ({}, {'root': '/project1'}, {'root': '/'}):
            self.ask(item)
        self.assertEqual(state(self.td), before)
        self.assertFalse([o for o in self.td.created if o.path.startswith('/project1') and o.path not in before], '새 OP 없음')

    def test_our_own_and_system_comps_are_skipped(self):
        data = self.ask({'root': '/'})
        self.assertIn('/cw_probe', data['skipped'])
        self.assertFalse([o for o in data['ops'] if o['path'].startswith('/cw_probe')])

    def test_bad_root_no_code_and_failure_is_rejected_not_switched_off(self):
        self.assertEqual(self.ask({'root': 'project1'})['unknown']['code'], 'bad-request')
        self.assertEqual(self.ask({'root': '/nope'})['unknown']['code'], 'no-root')
        real = self.g['_pick_module']
        self.g['_pick_module'] = lambda: types.SimpleNamespace(analyze=lambda *a: (_ for _ in ()).throw(RuntimeError('odd TD')))
        self.assertIn('analyze failed', self.g['_analyze']({}))
        self.g['_pick_module'] = real
        self.assertEqual(self.ask()['kind'], 'toe', '다음 요청은 다시 됨(꺼지지 않음)')

    def test_the_command_goes_through_the_real_reader(self):
        self.g['_acks'].clear()
        body = json.dumps({'v': 1, 'analyze': {}, 'ack': 'r1'}).encode()
        import struct
        self.g['_inbuf'] += b'CWC1' + struct.pack('>I', len(body)) + body
        self.g['select'] = types.SimpleNamespace(select=lambda *a: ([], [], []))
        self.g['_read_commands']()
        ans = json.loads(self.g['_acks'][-1][8:])
        self.assertEqual((ans['ack'], ans['status'], ans['data']['root']), ('r1', 'applied', '/project1'))

    def test_size_budget(self):
        data = self.ask({'maxBytes': 4000})
        self.assertIn('trimmed', data['limits'])
        self.assertLessEqual(len(json.dumps(data, separators=(',', ':')).encode()), 4000)


class AnalyzeFixture(unittest.TestCase):
    def test_fixture_is_what_td_answers(self):
        tmp = tempfile.mkdtemp(prefix='pk16-toe-')
        td, g = network(tmp)
        g['_acks'].clear()
        g['_ack']({'v': 1, 'ack': 'f'}, g['_analyze']({}))
        got = json.loads(g['_acks'][-1][8:])['data']
        got['folder'] = 'C:/cw-analysis/garden_copy'
        if os.environ.get('CW_WRITE_PK16_FIXTURE') == '1':
            FIXTURE.write_text(json.dumps(got, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
        self.assertEqual(json.loads(FIXTURE.read_text(encoding='utf-8')), got)


if __name__ == '__main__':
    unittest.main()
