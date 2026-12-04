"""touchdesigner_setup.py 시험 — fake-sdk 등급(가짜 TD 위에서 진짜 스크립트를 바꾸지 않고 실행).

확인하는 것: 우리 스크립트의 논리 — 만드는 것, 거절하는 것, 남의 것을 건드리지 않는 것, 보내는 답.
확인하지 못하는 것: 진짜 TD의 파라미터 이름·모드·쿡·GPU·JPEG (real-app 등급, REAL_APP_CHECKLIST.md).
    python3 -m unittest discover -s integrations/tests -v
"""
import json
import pathlib
import struct
import unittest

from fake_td import FakeTD

SETUP = pathlib.Path(__file__).resolve().parents[1] / 'touchdesigner_setup.py'


def build():
    td = FakeTD()
    td.run_text(SETUP.read_text(encoding='utf-8'), td.root, str(SETUP))
    return td


class Setup(unittest.TestCase):
    def test_builds_probe_with_known_parameters_only(self):
        td = build()
        self.assertIn('/cw_probe ready', td.ui.status)
        # KNOWN에 없는 파라미터 이름을 썼다면 setp가 건너뛰고 Textport에 알린다 — 하나도 없어야 한다
        self.assertFalse([p for p in td.printed if 'skipped' in p], td.printed)
        made = {o.path: o.OPType for o in td.created}
        for path, typ in {'/cw_probe': 'baseCOMP', '/cw_probe/receive_amount': 'oscinDAT', '/cw_probe/sound': 'constantCHOP',
                          '/cw_probe/out_picture': 'nullTOP', '/cw_probe/send_picture': 'executeDAT', '/cw_probe/from_blender': 'scriptTOP'}.items():
            self.assertEqual(made.get(path), typ, path)
        self.assertTrue(all(p.startswith('/cw_probe') for p in made), '/cw_probe 밖에는 아무것도 만들지 않는다')

    def test_wiring_and_safe_defaults(self):
        td = build()
        f = td.find
        self.assertEqual([i.name for i in f('/cw_probe/out_picture').inputs], ['combine'])
        self.assertEqual([i.name for i in f('/cw_probe/combine').inputs], ['turn', 'from_blender', 'from_app'])
        self.assertEqual([i.name for i in f('/cw_probe/out_small').inputs], ['view_src'])
        self.assertEqual(f('/cw_probe/view_src').par.top.eval(), f('/cw_probe/out_picture'))
        self.assertIs(f('/cw_probe/speaker').par.active.val, False, '소리는 꺼진 채로 시작')
        self.assertIs(f('/cw_probe/send_picture').par.frameend.val, True)
        self.assertEqual(f('/cw_probe/receive_amount').par.port.val, 7401)
        self.assertEqual(f('/cw_probe/receive_amount').par.localaddress.val, '127.0.0.1')
        self.assertIn('def onValueChange', f('/cw_probe/send_from_td').text)
        self.assertEqual(td.refused_wires, [], '다른 망 사이 선을 쓰지 않음(진짜 TD는 안 이음)')

    def test_fake_td_like_real_td_never_wires_across_networks(self):
        # FAKE-TD-NET-01: 진짜 TD(PC 11-22 · TD-REAL-WIRE-01)는 부모가 다른 OP 사이 선을 오류 없이 그냥 안 잇는다 — 가짜도 같게
        td = FakeTD()
        a, b = td.root.create('baseCOMP', 'a'), td.root.create('baseCOMP', 'b')
        x, y, z = a.create('noiseTOP', 'x'), b.create('nullTOP', 'y'), b.create('nullTOP', 'z')
        y.inputConnectors[0].connect(x)
        x.outputConnectors[0].connect(z)
        self.assertEqual((y.inputs, z.inputs), ([], []), '다른 망: 안 이어짐')
        self.assertEqual(td.refused_wires, [('/a/x', '/b/y', 0), ('/a/x', '/b/z', 0)])
        y.inputConnectors[0].connect(z)
        self.assertEqual(y.inputs, [z], '같은 망: 이어짐')
        reader = b.create('selectTOP', 'x_in')
        reader.par.top = '/a/x'
        self.assertIs(reader.par.top.eval(), x, '다른 망은 Select TOP으로 읽음')

    def test_every_text_the_setup_writes_is_valid_python(self):
        texts = {o.path: o.text for o in build().created if o.text}
        self.assertEqual(set(texts), {'/cw_probe/receive_callbacks', '/cw_probe/send_from_td', '/cw_probe/from_blender_callbacks', '/cw_probe/send_picture', '/cw_probe/pick_code', '/cw_probe/bridge_refresh'})  # CW-BRIDGE-HOME: 시작 파일의 다리 새로 고침
        self.assertEqual(texts['/cw_probe/pick_code'], (SETUP.parent / 'td_pick.py').read_text(encoding='utf-8'), 'PK-07 고르기 코드는 td_pick.py 그대로')
        for path, text in texts.items():
            compile(text, path, 'exec')  # 문법만(from_blender_callbacks는 TD 안의 numpy가 필요해 실행하지 않음)

    def test_second_run_is_refused_and_changes_nothing(self):
        td = build()
        before = len(td.created)
        with self.assertRaises(RuntimeError):
            td.run_text(SETUP.read_text(encoding='utf-8'), td.root, str(SETUP))
        self.assertEqual(len(td.created), before)


class Receive(unittest.TestCase):
    def setUp(self):
        self.td = build()
        self.g = self.td.run_dat('/cw_probe/receive_callbacks')
        self.osc = lambda address, args: self.g['onReceiveOSC'](None, 0, '', b'', 0, address, args, '')

    def value(self, name):
        return self.td.find('/cw_probe/' + name).par.value0.val

    def test_sound_in_range_is_taken(self):
        self.osc('/cw/sound', [7.5])
        self.assertEqual(self.value('sound'), 7.5)
        self.assertEqual(self.td.find('/cw_probe').fetch('last_sound'), 7.5)

    def test_sequencer_link_beat_and_note_are_taken(self):
        # SEQ-LINK-01(2026-12-04): 앱 시퀀서 출력 /cw/seq/beat(게이트 0/1)·/cw/seq/note(음높이 0..1) → seq_beat·seq_note CHOP
        self.osc('/cw/seq/beat', [1.0])
        self.osc('/cw/seq/note', [0.3])
        self.assertEqual(self.value('seq_beat'), 1.0)
        self.assertEqual(self.value('seq_note'), 0.3)
        self.osc('/cw/seq/beat', [2.0])  # 범위 밖은 버림
        self.assertEqual(self.value('seq_beat'), 1.0)

    def test_sound_bands_are_taken(self):
        # BAND-LINK-01: 앱 소리 크기·대역 /cw/band/level·low·mid·high(0..1) → band_* CHOP
        for n, v in (('level', 0.4), ('low', 0.9), ('mid', 0.2), ('high', 0.05)):
            self.osc('/cw/band/' + n, [v])
            self.assertEqual(self.value('band_' + n), v)
        self.osc('/cw/band/low', [1.5])  # 범위 밖은 버림
        self.assertEqual(self.value('band_low'), 0.9)

    def test_world_timeline_values_are_taken(self):
        # WORLD-TIME-01: 앱의 월드 타임라인(초·박·템포·재생 중)이 /cw_probe의 world_* CHOP으로
        for address, name, v in (('/cw/world/seconds', 'world_seconds', 12.5), ('/cw/world/beat', 'world_beat', 25.0), ('/cw/world/bpm', 'world_bpm', 96.0), ('/cw/world/playing', 'world_playing', 1.0)):
            self.osc(address, [v])
            self.assertEqual(self.value(name), v)
        self.osc('/cw/world/bpm', [999.0])  # 범위 밖은 버림(자르지 않음)
        self.assertEqual(self.value('world_bpm'), 96.0)
        self.osc('/cw/world/other', [1.0])
        self.assertIsNone(self.td.find('/cw_probe/world_other'))

    def test_out_of_range_and_odd_values_are_ignored_not_clamped(self):
        for address, args in (('/cw/sound', [20.5]), ('/cw/amount', [1.5]), ('/cw/amount', [float('nan')]), ('/cw/amount', [True]),
                              ('/cw/amount', [0.1, 0.2]), ('/cw/other', [0.5]), ('/cw/amount', ['0.5'])):
            self.osc(address, args)
        self.assertEqual(self.value('sound'), 0.0)
        self.assertEqual(self.value('amount'), 0.0)


class Picture(unittest.TestCase):
    """send_picture DAT의 명령 처리(소켓 없이 함수 직접 호출)."""

    def setUp(self):
        self.td = build()
        self.g = self.td.run_dat('/cw_probe/send_picture')
        snap = self.g['_snapshot'](self.td.find('/cw_probe/out_picture'))
        self.snap = {o['path']: o for o in snap['ops']}
        self.g['_snapshot_paths'].update(self.snap)

    def test_snapshot_follows_wires_and_expression_references(self):
        for name in ('out_picture', 'combine', 'turn', 'look', 'from_blender', 'spin', 'amount', 'motion'):
            self.assertIn('/cw_probe/' + name, self.snap)
        look = self.snap['/cw_probe/look']
        self.assertIn('/cw_probe/amount', look['refs'])
        self.assertEqual({p['name']: p['mode'] for p in look['pars']}['period'], 'expression')
        self.assertNotIn('/cw_probe/speaker', self.snap, '그림에 이어지지 않은 것은 구조에 없다')

    def test_snapshot_keeps_bridge_motion_spin_when_picture_is_rewired(self):
        # MESH-TD-PROBE-01(PC 11-25): out_picture가 사람 망에 이어져도 그물(meshChoice)이 쓰는 motion·spin은 구조에 남는다
        snap = self.g['_snapshot'](self.td.find('/cw_probe/speaker'))
        paths = {o['path'] for o in snap['ops']}
        self.assertIn('/cw_probe/motion', paths)
        self.assertIn('/cw_probe/spin', paths)
        motion = next(o for o in snap['ops'] if o['path'] == '/cw_probe/motion')
        self.assertTrue(any(p['name'] in ('const0value', 'value0') for p in motion['pars']))

    def test_person_wires_and_unwires_in_td_show_in_the_next_snapshot(self):
        # EXT-EDIT-IN-01(가이드 P0-01): 사람이 TD 창에서 선을 잇고 끊은 것이 다음 구조 스냅숏에 그대로 — 새 OP · 몇 번 단자 · 끊긴 OP는 빠짐
        snap = lambda: {o['path']: o for o in self.g['_snapshot'](self.td.find('/cw_probe/out_picture'))['ops']}  # noqa: E731
        probe, out = self.td.find('/cw_probe'), self.td.find('/cw_probe/out_picture')
        before = out.inputs[0]
        cross, extra = probe.create('crossTOP', 'person_cross'), probe.create('noiseTOP', 'person_noise')
        cross.inputConnectors[1].connect(extra)  # 0은 비우고 1에만(정해진 두 입력 TOP)
        out.inputConnectors[0].connect(cross)
        s = snap()
        self.assertIn('/cw_probe/person_cross', s)
        self.assertIn('/cw_probe/person_noise', s)
        self.assertEqual(s['/cw_probe/person_cross']['inputs'], ['/cw_probe/person_noise'])
        self.assertEqual(s['/cw_probe/person_cross']['at'], [[0, 1]], '빈 단자 0을 건너 1번에 이어진 것')
        self.assertNotIn('at', s['/cw_probe/out_picture'], '단자 k에 k번째 선이면 예전 모양 그대로')
        cross.inputConnectors[0].connect(before)  # 0에도 이음
        self.assertNotIn('at', snap()['/cw_probe/person_cross'])
        self.assertEqual(snap()['/cw_probe/person_cross']['inputs'], [before.path, '/cw_probe/person_noise'])
        cross.inputConnectors[1].disconnect()  # 끊음 → 그림에 안 이어진 OP는 구조에서 빠짐
        s = snap()
        self.assertNotIn('/cw_probe/person_noise', s)
        self.assertEqual(s['/cw_probe/person_cross']['inputs'], [before.path])

    def test_value_edit_with_expect(self):
        apply_set = self.g['_apply_set']
        look = '/cw_probe/look'
        self.assertIs(apply_set({'path': look, 'par': 'resolutionw', 'value': 800, 'expect': 1280}), True)
        self.assertEqual(self.td.find(look).par.resolutionw.val, 800)
        stale = apply_set({'path': look, 'par': 'resolutionw', 'value': 640, 'expect': 1280})
        self.assertIn('changed in TouchDesigner', stale)
        self.assertEqual(self.td.find(look).par.resolutionw.val, 800, '오래된 기대값이면 덮어쓰지 않는다')

    def test_value_edit_refusals(self):
        apply_set = self.g['_apply_set']
        self.assertIn('expressions are never overwritten', apply_set({'path': '/cw_probe/look', 'par': 'period', 'value': 1}))
        self.assertIn('latest snapshot', apply_set({'path': '/cw_probe/speaker', 'par': 'active', 'value': True}))
        self.assertIn('latest snapshot', apply_set({'path': '/cw_probe/look', 'par': 'bad name', 'value': 1}))
        self.assertIn('no such parameter', apply_set({'path': '/cw_probe/look', 'par': 'notapar', 'value': 1}))
        self.assertIn('type does not match', apply_set({'path': '/cw_probe/look', 'par': 'resolutionw', 'value': float('inf')}))

    def fragment(self, expr="op('n1').par.period * 2"):
        return {'id': 'frag-1', 'root': '/lib/t1', 'ops': [
            {'path': '/lib/n1', 'name': 'n1', 'type': 'noiseTOP', 'family': 'TOP', 'x': 0, 'y': 0, 'inputs': [],
             'pars': [{'name': 'period', 'mode': 'constant', 'value': 3.0}]},
            {'path': '/lib/t1', 'name': 't1', 'type': 'transformTOP', 'family': 'TOP', 'x': 200, 'y': 0, 'inputs': ['/lib/n1'],
             'pars': [{'name': 'rotate', 'mode': 'expression', 'expr': expr}, {'name': 'notapar', 'mode': 'constant', 'value': 1}]},
        ]}

    def test_plug_builds_only_in_our_folder_and_unplug_restores(self):
        out = self.td.find('/cw_probe/out_picture')
        originals = {p: dict((k, (v._val, v._expr)) for k, v in o._pars.items()) for p, o in self.td.ops.items()}
        self.assertIs(self.g['_apply_plug'](self.fragment()), True)
        self.assertEqual([i.path for i in out.inputs], ['/cw_probe/plug_p_frag_1'])
        comp = self.td.find('/cw_plugged/p_frag_1')
        self.assertEqual(comp.fetch('prev'), '/cw_probe/combine')
        t1 = comp.op('t1')
        self.assertEqual([i.name for i in t1.inputs], ['n1'])
        self.assertEqual(t1.par.rotate.expr, 'op("n1").par.period * 2', '조각 안 참조는 조각 안 이름으로')
        self.assertEqual(comp.op('n1').par.period.val, 3.0)
        self.assertTrue(any('could not be rebuilt' in p for p in self.td.printed), '없는 파라미터는 건너뛰고 알린다')
        for path, pars in originals.items():  # 원래 있던 OP의 값은 하나도 안 바뀜(out_picture 입력만 바뀜)
            if path in self.td.ops:
                self.assertEqual(pars, dict((k, (v._val, v._expr)) for k, v in self.td.ops[path]._pars.items() if k in pars), path)
        self.assertIs(self.g['_apply_unplug']('frag-1'), True)
        self.assertEqual([i.path for i in out.inputs], ['/cw_probe/combine'])
        self.assertIsNone(self.td.find('/cw_plugged/p_frag_1'))
        self.assertIsNone(self.td.find('/cw_probe/plug_p_frag_1'))

    def test_plug_never_runs_expressions_off_the_safe_list_but_sets_their_value_and_says_so(self):
        # Q-18 근본(사용자 선택 2026-11-06 "값으로 넣고 알리기"): 안전 목록 밖 식은 TD에서 실행하지 않고 그때 값으로
        for k, expr in enumerate(("__import__('os').system('x')", "mod('x').run()", "op('a').par.x + eval('1')", "ui.messageBox('a','b')",
                                  "mod.myscript.wave(absTime.seconds)", "op('t').destroy()", "me.__class__", "[x for x in range(9)]")):
            frag = self.fragment(expr)
            frag['id'] = 'f%d' % k
            frag['ops'][1]['pars'][0]['value'] = 12.5
            result = self.g['_apply_plug'](frag)
            self.assertIsInstance(result, tuple, expr)
            self.assertIs(result[0], True)
            self.assertIn('1 expression(s) not on the safe list were set as their recorded value: t1.rotate', result[1])
            rotate = self.td.find('/cw_plugged/p_f%d/t1' % k).par.rotate
            self.assertEqual((rotate.expr, rotate.val), (None, 12.5), expr)  # 식은 넣지 않음(실행 안 됨), 그때 값
            self.assertIs(self.g['_apply_unplug']('f%d' % k), True)
        ack = []
        self.g['_acks'].clear()
        self.g['_ack']({'ack': 'q1'}, (True, 'note'))
        ack = json.loads(self.g['_acks'][0][8:])
        self.assertEqual((ack['status'], ack['detail']), ('applied', 'note'))

    def test_safe_list_keeps_ordinary_td_expressions(self):
        safe = self.g['_safe_expr']
        for expr in ("op('n1').par.period * 2", "absTime.seconds * (0.15 + op('amount')[0])", "min(1, op('motion')[0].eval() / 2)",
                     "math.sin(absTime.frame / 60) * 0.5 + 0.5", "me.time.frame % 100", "parent().par.Speed.eval()",
                     "tdu.rand(me.digits) if me.digits else 0", "op('a')['chan1'] > 0.5 and 1 or 0", "round(op('x').par.tx, 2)",
                     "op('a')[0] ** 2", "math.pow(op('a')[0], 3)"):
            self.assertIs(safe(expr), True, expr)
        for expr in ("__import__('os')", "mod.x.y()", "op('a').run()", "op('a').destroy()", "me._x", "eval('1')", "open('f')",
                     "lambda: 1", "[1 for _ in 'ab']", "op('a').par.x.val.__class__", "'x' * 9999", "", "1 +", "getattr(me, 'x')",
                     "project.save()", "op('a').copy(op('b'))", "f(**{})", "9**9**9", "2 ** op('a')[0]", "pow(9, 99999999)", "(1,) * 99999999"):
            self.assertIs(safe(expr), False, expr)
        # 설치 스크립트가 직접 쓰는 식(우리 것)도 모두 목록 안
        for o in self.td.ops.values():
            for par in o._pars.values():
                if par._expr is not None:
                    self.assertIs(safe(par._expr), True, par._expr)

    def test_plug_twice_and_bad_requests_are_refused(self):
        self.assertIs(self.g['_apply_plug'](self.fragment()), True)
        self.assertIn('already exists', self.g['_apply_plug'](self.fragment()))
        self.assertEqual(self.g['_apply_plug']({'id': 'x y', 'root': '/a', 'ops': []}), 'bad plug request')
        no_top = self.fragment()
        no_top['root'] = '/lib/none'
        no_top['id'] = 'other'
        self.assertIn('does not end in a TOP', self.g['_apply_plug'](no_top))

    def test_ext_state_plug_shows_in_structure_under_its_id_and_replug_is_refused(self):
        # EXT-STATE-01: 앱은 다시 연 작품의 '꽂은 조각'이 TD에 있는지 구조의 /cw_plugged/p_<id> 경로로 가린다 —
        # 꽂으면 out_picture에서 거슬러 오르는 구조에 그 경로가 들어오고, 같은 id로 다시 꽂기(복원)는 덮지 않고 거절, 빼면 사라짐.
        snap = lambda: [o['path'] for o in self.g['_snapshot'](self.td.find('/cw_probe/out_picture'))['ops']]
        self.assertFalse(any(p.startswith('/cw_plugged/p_frag_1') for p in snap()))
        self.assertIs(self.g['_apply_plug'](self.fragment()), True)
        self.assertTrue(any(p.startswith('/cw_plugged/p_frag_1/') for p in snap()), snap())
        self.assertIn('already exists', self.g['_apply_plug'](self.fragment()))
        self.assertIs(self.g['_apply_unplug']('frag-1'), True)
        self.assertFalse(any(p.startswith('/cw_plugged/p_frag_1') for p in snap()))

    def test_bind_choices_fill_outside_inputs(self):
        frag = self.fragment()
        frag['ops'][0]['inputs'] = ['/lib/src_a']            # n1 had no inputs; give it an outside one
        frag['ops'][1]['inputs'] = ['/lib/src_b']            # t1: one outside input
        frag['bind'] = {'/lib/n1|0': '/cw_probe/look', '/lib/t1|0': 'none'}
        self.assertIs(self.g['_apply_plug'](frag), True)
        comp = self.td.find('/cw_plugged/p_frag_1')
        reader = comp.op('n1').inputs[0]
        self.assertEqual((reader.OPType, reader.par.top.val), ('selectTOP', '/cw_probe/look'), '사람이 고른 자리를 읽음')
        self.assertEqual(comp.op('t1').inputs, [], '"none"이면 비워 둠')
        self.assertIs(self.g['_apply_unplug']('frag-1'), True)
        default = self.fragment(); default['id'] = 'frag-2'
        default['ops'][1]['inputs'] = ['/lib/src_b']
        self.assertIs(self.g['_apply_plug'](default), True)
        second = self.td.find('/cw_plugged/p_frag_2').op('t1').inputs[0]
        self.assertEqual(second.par.top.val, '/cw_probe/combine', '고르지 않으면 전처럼: 첫 그림 입력 = 지금 결과')

    def test_bind_refuses_our_own_output_chain_and_bad_shapes(self):
        for bind, why in (({'/lib/t1|1': '/cw_probe/out_picture'}, 'not allowed'), ({'/lib/t1|1': '/cw_plugged/p_x/a'}, 'not allowed'),
                          ({'/lib/t1|1': '/cw_probe/plug_p_x'}, 'not allowed'), ({'nopipe': 'none'}, 'bad bind'), ({'/lib/t1|1': 'rm -rf'}, 'not allowed'), ([1], 'bad bind')):
            frag = self.fragment(); frag['bind'] = bind
            before = set(self.td.ops)
            self.assertIn(why, self.g['_apply_plug'](frag), bind)
            self.assertEqual(set(self.td.ops), before, '거절된 꽂기는 아무것도 만들지 않음')

    def test_branch_copies_into_our_folder_with_that_moments_values_and_unbranch_removes(self):
        moment = [dict(o) for o in self.snap.values()]
        look = next(o for o in moment if o['path'] == '/cw_probe/look')
        look['pars'] = [p for p in look['pars'] if p['name'] != 'resolutionw'] + [{'name': 'resolutionw', 'label': 'W', 'value': 640, 'mode': 'constant'}]
        turn = next(o for o in moment if o['path'] == '/cw_probe/turn')
        turn['pars'] = [{'name': 'rotate', 'label': 'Rotate', 'value': 0, 'mode': 'expression', 'expr': "op('spin')[0] * 99"}]
        moment.append({'path': '/cw_probe/gone', 'pars': []})
        originals = {p: dict((k, (v._val, v._expr)) for k, v in o._pars.items()) for p, o in self.td.ops.items()}
        self.assertIs(self.g['_apply_branch']({'id': 'm-1', 'ops': moment}), True)
        comp = self.td.find('/cw_versions/v_m_1')
        self.assertIsNotNone(comp)
        self.assertEqual(comp.op('look').par.resolutionw.val, 640, '그 순간의 값은 복사본에만')
        self.assertEqual(self.td.find('/cw_probe/look').par.resolutionw.val, 1280, '원본은 그대로')
        self.assertEqual(comp.op('turn').par.rotate.expr, 'op("spin")[0] * 99', '식은 복사본 안 이름으로')
        self.assertEqual([i.path for i in comp.op('out_picture').inputs], [comp.op('combine').path], '복사본끼리 연결 유지')
        self.assertEqual(comp.fetch('root'), comp.op('out_picture').path)
        self.assertTrue(any('1 step(s) no longer exist' in p for p in self.td.printed), '없어진 단계는 알림')
        for path, pars in originals.items():
            self.assertEqual(pars, dict((k, (v._val, v._expr)) for k, v in self.td.ops[path]._pars.items() if k in pars), path)
        self.assertIn('already exists', self.g['_apply_branch']({'id': 'm-1', 'ops': moment}))
        self.g['_apply_view'](comp.fetch('root'))
        self.assertEqual(self.td.find('/cw_probe/view_src').par.top.val, comp.fetch('root'), '복사본을 볼 수 있음')
        self.assertIs(self.g['_apply_unbranch']('m-1'), True)
        self.assertIsNone(self.td.find('/cw_versions/v_m_1'))
        self.assertEqual(self.td.find('/cw_probe/view_src').par.top.val, '/cw_probe/out_picture', '보던 복사본을 지우면 원래 결과로')
        self.assertEqual(self.g['_apply_unbranch']('m-1'), 'this version no longer exists')

    def test_branch_does_not_run_recorded_expressions_off_the_safe_list_unless_they_are_the_originals_own(self):
        # Q-18: 전에는 "여기서부터 다시"가 앱 기록의 식을 검사 없이 TD 복사본에 넣었다(꽂기만 검사) — 기록이 바뀌었으면 그대로 실행됨
        moment = [dict(o) for o in self.snap.values()]
        turn = next(o for o in moment if o['path'] == '/cw_probe/turn')
        turn['pars'] = [{'name': 'rotate', 'label': 'Rotate', 'value': 0, 'mode': 'expression', 'expr': "__import__('os').system('x')"}]
        result = self.g['_apply_branch']({'id': 'm-2', 'ops': moment})
        self.assertIsInstance(result, tuple)
        self.assertIn('not on the safe list were not applied', result[1])
        self.assertIn('turn.rotate', result[1])
        copy = self.td.find('/cw_versions/v_m_2/turn').par.rotate
        self.assertEqual(copy.expr, self.td.find('/cw_probe/turn').par.rotate.expr, '복사본은 원래 OP의 지금 식 그대로(사람의 것)')
        self.assertNotIn('__import__', copy.expr)
        # 원래 OP의 지금 식과 똑같으면 목록 밖이어도 그 사람의 식이므로 그대로(이미 TD에서 돌고 있는 것)
        self.td.find('/cw_probe/turn').par.rotate.expr = "mod.helpers.spin(op('spin')[0])"
        snap = self.g['_snapshot'](self.td.find('/cw_probe/out_picture'))
        self.g['_snapshot_paths'].clear(); self.g['_snapshot_paths'].update(o['path'] for o in snap['ops'])
        moment = [dict(o) for o in snap['ops']]
        self.assertIs(self.g['_apply_branch']({'id': 'm-3', 'ops': moment}), True)
        self.assertEqual(self.td.find('/cw_versions/v_m_3/turn').par.rotate.expr, 'mod.helpers.spin(op("spin")[0])')

    def test_branch_never_copies_device_operators(self):
        speaker = self.td.find('/cw_probe/speaker')
        self.g['_snapshot_paths'].add(speaker.path)
        self.assertIs(self.g['_apply_branch']({'id': 'm-2', 'ops': [{'path': '/cw_probe/look', 'pars': []}]}), True)
        self.assertIsNone(self.td.find('/cw_versions/v_m_2/speaker'), '장치 출력은 복사하지 않음(소리가 두 번 나지 않게)')

    def test_ack_messages(self):
        self.g['_ack']({'ack': 'a1'}, True)
        self.g['_ack']({'ack': 'a2'}, 'changed in TouchDesigner since ...')
        self.g['_ack']({}, True)  # ack가 없으면 답도 없다
        bodies = []
        for message in self.g['_acks']:
            self.assertEqual(message[:4], b'CWK1')
            self.assertEqual(struct.unpack('>I', message[4:8])[0], len(message) - 8)
            bodies.append(json.loads(message[8:]))
        self.assertEqual(bodies, [{'v': 1, 'ack': 'a1', 'status': 'applied', 'detail': ''},
                                  {'v': 1, 'ack': 'a2', 'status': 'rejected', 'detail': 'changed in TouchDesigner since ...'}])

    def test_view_only_switches_our_select_to_a_snapshot_path(self):
        self.g['_thumb_paths'][:] = [p for p, o in self.snap.items() if o['family'] == 'TOP']
        view = self.td.find('/cw_probe/view_src').par.top
        self.g['_apply_view']('/cw_probe/look')
        self.assertEqual(view.val, '/cw_probe/look')
        self.g['_apply_view']('/cw_probe/speaker')  # 구조에 없는 것은 무시
        self.assertEqual(view.val, '/cw_probe/look')
        self.g['_apply_view'](None)
        self.assertEqual(view.val, '/cw_probe/out_picture')



def picture(width, height, mark=0):
    """Q-08 그림 몸통: uint16 폭·높이 + RGBA 줄(아래 줄부터). 줄 r의 점 = (r%256, r//256, mark, 255)."""
    rows = b''.join(bytes((r % 256, r // 256, mark, 255)) * width for r in range(height))
    return struct.pack('>HH', width, height) + rows


class FakeScriptOp:
    """from_blender Script TOP의 onCook이 쓰는 것만(fetch·copyNumpyArray)."""

    def __init__(self, frame):
        self.frame, self.copied = frame, []

    def fetch(self, key, default=None, search=True):
        return self.frame if key == 'cw_frame' else default

    def copyNumpyArray(self, array):
        self.copied.append(array)



class PausedPump(unittest.TestCase):
    """TD-PAUSED-SYNC: 타임라인이 멈추면 onFrameEnd가 안 불린다(real TD 2026-11-07) → op.TDResources 기준 run()으로 계속.
    가짜 run은 예약만 쌓는다. 확인 못 함: 진짜 TD에서 멈춘 채 값·구조·그림이 앱에 오는지(real-app)."""

    def setUp(self):
        self.td = build()
        self.td.with_run = True
        self.g = self.td.run_dat('/cw_probe/send_picture')
        self.ticks = 0
        real = self.g['onFrameEnd']
        def counted(frame=None):
            self.ticks += 1
            return real(frame)
        self.g['onFrameEnd'] = counted

    def fire(self):
        script, args, kw = self.td.runs.pop(0)
        self.assertEqual(script, 'args[0](args[1])')
        self.assertIs(kw['delayRef'], self.td.root)  # op.TDResources: 멈추지 않는 시간
        args[0](*args[1:])

    def test_starts_once_and_ticks_only_while_paused(self):
        self.g['onStart'](); self.g['onStart']()
        self.assertEqual(len(self.td.runs), 1, '펌프는 하나만')
        self.fire()
        self.assertEqual(self.ticks, 0, '재생 중에는 onFrameEnd가 하므로 펌프는 기다리기만')
        self.assertEqual(len(self.td.runs), 1)
        self.td.time.play = False
        self.fire(); self.fire()
        self.assertEqual(self.ticks, 2, '멈춘 동안은 펌프가 대신 보낸다')

    def test_old_copy_stops_when_replaced_or_deleted(self):
        self.g['onStart']()
        self.td.find('/cw_probe/send_picture').store('cw_pump', 'someone-else')  # 다시 설치한 새 글
        self.td.time.play = False
        self.fire()
        self.assertEqual(self.ticks, 0)
        self.assertEqual(self.td.runs, [], '옛 펌프는 멈춘다')

    def test_without_run_frame_callbacks_still_work(self):
        self.td.with_run = False
        g = self.td.run_dat('/cw_probe/send_picture')
        g['onStart']()
        self.assertIsNone(g['_pump_token'])


class PictureRate(unittest.TestCase):
    """FPS-QUANT: 60fps TD에서 "초당 30장"이 실제로 30장 가깝게 나가는지(가짜 시계·가짜 소켓, fake-sdk). real-app: 앱이 15장/초로 보였음."""

    def test_sixty_fps_td_sends_about_thirty_pictures_per_second(self):
        import types as _t
        td = build()
        g = td.run_dat('/cw_probe/send_picture')
        clock = {'t': 100.0}
        g['time'] = _t.SimpleNamespace(monotonic=lambda: clock['t'], strftime=__import__('time').strftime)
        sent = []

        class Sock:
            def send(self, data):
                sent.append(bytes(data[:4]))
                return len(data)
        g['_s'], g['_connected'] = Sock(), True
        g['_read_commands'] = lambda: True
        g['_next_structure'] = 1e9  # 구조는 이 시험에서 빼고 그림만
        g['_optional'] = lambda feature, fn, *a: None if feature in ('step pictures', 'structure', 'watch') else fn(*a)
        for _ in range(120):  # 2초, 60fps
            g['onFrameEnd']()
            clock['t'] += 1 / 60
        pictures = sent.count(b'CWF1')
        self.assertGreaterEqual(pictures, 58, '2초에 거의 60장(초당 30)')
        self.assertLessEqual(pictures, 61, '초당 30을 넘지 않음')

class BlenderPicture(unittest.TestCase):
    """Q-08 매체 다리 계약(Blender → TD 그림)의 TD 쪽. 계약: docs/working/LIMITS.md "매체 다리 계약"."""

    def setUp(self):
        self.td = build()
        self.g = self.td.run_dat('/cw_probe/send_picture')
        self.target = self.td.find('/cw_probe/from_blender')

    def test_valid_picture_reaches_from_blender_and_cooks_with_rows_in_order(self):
        import numpy
        self.g['_apply_blender_picture'](picture(480, 270))
        width, height, rgba = self.target.fetch('cw_frame')
        self.assertEqual((width, height, len(rgba)), (480, 270, 480 * 270 * 4))
        self.assertEqual(self.target.cooks, 1, '받자마자 한 번 쿡')
        # Script TOP 콜백을 진짜 numpy로 실행(TD 자체는 아님): 모양 (높이, 폭, 4) uint8, 줄 순서 그대로(FLIP_ROWS=False)
        cb = self.td.run_dat('/cw_probe/from_blender_callbacks')
        self.assertIs(cb['FLIP_ROWS'], False)
        op_ = FakeScriptOp((width, height, rgba))
        cb['onCook'](op_)
        (array,) = op_.copied
        self.assertEqual((array.shape, array.dtype, array.flags['C_CONTIGUOUS']), ((270, 480, 4), numpy.uint8, True))
        self.assertEqual(list(array[0, 0]), [0, 0, 0, 255])
        self.assertEqual(list(array[269, 479]), [269 % 256, 1, 0, 255])
        cb['FLIP_ROWS'] = True  # 사용자가 TD에서 뒤집힘을 보면 켜는 스위치가 실제로 뒤집는지
        cb['onCook'](op_)
        self.assertEqual(list(op_.copied[1][0, 0]), [269 % 256, 1, 0, 255])
        cb['onCook'](FakeScriptOp(None))  # 아직 그림이 없으면 아무것도 하지 않음

    def test_wrong_size_or_length_is_dropped_and_keeps_the_last_good_picture(self):
        good = picture(16, 16, mark=7)
        self.g['_apply_blender_picture'](good)
        for bad in (picture(15, 16), picture(16, 1281)[:4] + bytes(16 * 1281 * 4), good[:-1], good + b'\0', struct.pack('>HH', 1281, 16)):
            self.g['_apply_blender_picture'](bad)
        self.assertEqual(self.target.fetch('cw_frame')[2], good[4:], '틀린 것은 버리고 마지막 좋은 그림 유지')
        self.assertEqual(self.target.cooks, 1)

    def test_of_several_waiting_pictures_only_the_newest_is_used(self):
        import socket
        app, td_side = socket.socketpair()
        self.addCleanup(app.close)
        self.addCleanup(td_side.close)
        td_side.setblocking(False)
        self.g['_s'] = td_side
        for mark in (1, 2, 3):
            body = picture(32, 18, mark)
            app.sendall(b'CWB1' + struct.pack('>I', len(body)) + body)
        self.assertIs(self.g['_read_commands'](), True)
        self.assertEqual(self.target.fetch('cw_frame')[2][2], 3, '가장 새 그림')
        self.assertEqual(self.target.cooks, 1, '밀린 그림을 하나씩 쿡하지 않음')
        too_big = 4 + 1280 * 1280 * 4 + 1
        app.sendall(b'CWB1' + struct.pack('>I', too_big))
        self.assertIs(self.g['_read_commands'](), False, '한도 넘는 길이는 연결을 끊음(틀이 깨진 것)')

class OldBridgeFromApp(unittest.TestCase):
    """TD-FROMAPP-01(PC P49 11-25 Textport: 'app picture' switched off — op('from_app') None): 다리 새로고침은 코드만
    바꾸므로 FOUR-01 전에 만든 cw_probe에는 from_app이 없다. 앱 그림이 오면 우리 다리 안에만 만들어 받는다."""

    def test_missing_from_app_is_added_inside_our_bridge_and_receives_the_picture(self):
        td = build()
        td.find('/cw_probe/from_app').destroy()
        g = td.run_dat('/cw_probe/send_picture')
        g['_apply_blender_picture'](picture(32, 18, 4), 'from_app')
        made = td.find('/cw_probe/from_app')
        self.assertIsNotNone(made, '우리 다리 안에 다시 만듦')
        self.assertEqual(made.fetch('cw_frame')[2][2], 4)
        self.assertEqual(made.cooks, 1)
        self.assertEqual(made.par.callbacks.eval(), td.find('/cw_probe/from_blender').par.callbacks.eval())

class AppPicture(unittest.TestCase):
    """FOUR-01: 앱의 실제 3D·입자 그림(CWA1)이 from_app으로 가서 Blender 그림과 섞이지 않고 따로 쿡된다(같은 모양·한도)."""

    def test_app_and_blender_pictures_go_to_their_own_script_tops(self):
        import socket
        td = build()
        g = td.run_dat('/cw_probe/send_picture')
        app, td_side = socket.socketpair()
        self.addCleanup(app.close)
        self.addCleanup(td_side.close)
        td_side.setblocking(False)
        g['_s'] = td_side
        for magic, mark in ((b'CWA1', 5), (b'CWB1', 9), (b'CWA1', 6)):
            body = picture(32, 18, mark)
            app.sendall(magic + struct.pack('>I', len(body)) + body)
        self.assertIs(g['_read_commands'](), True)
        a, b = td.find('/cw_probe/from_app'), td.find('/cw_probe/from_blender')
        self.assertEqual(a.fetch('cw_frame')[2][2], 6, '앱 그림은 가장 새 것')
        self.assertEqual(b.fetch('cw_frame')[2][2], 9, 'Blender 그림은 Blender 것')
        self.assertEqual((a.cooks, b.cooks), (1, 1))
        app.sendall(b'CWA1' + struct.pack('>I', 4 + 1280 * 1280 * 4 + 1))
        self.assertIs(g['_read_commands'](), False, '한도 넘으면 끊음')

    def test_swarm_and_surface_channels_are_received_within_limits(self):
        td = build()
        cb = td.run_dat('/cw_probe/receive_callbacks')
        cb['onReceiveOSC'](None, 0, '', b'', 0, '/cw/swarm', [0.7], None)
        cb['onReceiveOSC'](None, 0, '', b'', 0, '/cw/surface', [9.0], None)  # 한도 4 넘음 → 버림
        self.assertAlmostEqual(td.find('/cw_probe/swarm').par.value0.val, 0.7)
        self.assertEqual(td.find('/cw_probe/surface').par.value0.val, 0.0)

class Autostart(unittest.TestCase):
    """ZERO-TOUCH-CONNECT(TD): 한 번 실행하면 TD가 켜질 때 /cw_probe가 있는 시작 파일로 열리게(fake-sdk).
    확인 못 함: 진짜 TD가 모드 2를 Custom File로 읽는지·켤 때 onStart가 도는지(real-app)."""

    def run_autostart(self, td, home):
        import os
        import types
        saved = []

        class Project:
            name, folder = 'NewProject.toe', 'C:/Users/User/Desktop'

            def save(self, path):
                saved.append(path)
                self.folder, self.name = os.path.dirname(path), os.path.basename(path)
                return True

        class Prefs(dict):
            saves = 0

            def save(self):
                Prefs.saves += 1
        prefs = Prefs({'general.startupfilemode': 0, 'general.startupfilename': ''})
        td.ui.preferences = prefs
        path = str(SETUP.parent / 'touchdesigner_autostart.py')
        g = td.globals_for(td.root)
        g['project'] = Project()
        g['__file__'] = path
        old = os.environ.get('HOME'), os.environ.get('USERPROFILE')
        os.environ['HOME'] = os.environ['USERPROFILE'] = home
        try:
            exec(compile(open(path, encoding='utf-8').read(), path, 'exec'), g)
        finally:
            for key, value in zip(('HOME', 'USERPROFILE'), old):
                if value is None:
                    os.environ.pop(key, None)
                else:
                    os.environ[key] = value
        return g, saved, prefs

    def test_install_in_a_new_project_makes_the_start_file_and_sets_the_preference(self):
        import os
        import tempfile
        td = FakeTD()
        with tempfile.TemporaryDirectory() as home:
            g, saved, prefs = self.run_autostart(td, home)
            cw = os.path.join(home, 'Documents', 'Creative-Workstation')
            self.assertIsNotNone(td.find('/cw_probe'), '없던 /cw_probe를 만듦')
            self.assertIsNone(td.find('/cw_session'), '시작 파일은 TD가 틀로만 써서(real-app) 따로 장치가 필요 없다')
            self.assertTrue(saved[0].startswith(os.path.join(cw, 'CW_Start_')) and saved[0].endswith('.toe'), '먼저 시작 파일로 저장(늘 새 이름: 덮어쓰기 묻는 창 없음)')
            self.assertTrue(saved[1].startswith(os.path.join(cw, 'projects', 'NewProject_')), '지금 작업은 바로 새 파일로(시작 파일을 덮지 않게)')
            self.assertEqual(prefs['general.startupfilemode'], 2)
            self.assertEqual(prefs['general.startupfilename'], saved[0])
            self.assertEqual(type(prefs).saves, 1)


# ---------------------------------------------------------------- PK-07 결과 고르기 (fake-sdk: 가짜 TD 위 진짜 다리·td_pick 코드)
def bright(level, alpha=1.0):
    return lambda u, v: (level, level, level, alpha)


def read_in(td, source, where=None, name='show_in'):
    """where(기본 /cw_probe) 안 Select TOP name(top = source 경로)을 만들거나 다시 씀 — 다른 망의 그림을 읽는 진짜 TD 방법."""
    where = where or td.find('/cw_probe')
    reader = where.op(name) or where.create('selectTOP', name)
    reader.par.top = source.path
    return reader


def ops_state(td, skip=()):
    """사람이 볼 수 있는 상태: 기본값이 아닌 파라미터·입력·우회. (가짜는 읽기만 해도 Par를 만들어 두므로 기본값은 뺀다.)"""
    return {p: (dict((k, (v._val, v._expr)) for k, v in x._pars.items() if not v.isDefault), [i.path for i in x.inputs], x.bypass)
            for p, x in td.ops.items() if not p.startswith(skip or ('\0',))}


class Pick(unittest.TestCase):
    """PK-07: 앱이 TD 그림의 한 점을 고르면 TD가 무엇이 그 점을 만들었는지 답한다(읽기만).
    확인하는 것: 우리 따라가기 논리(사슬·합성 식 검사·몫·번짐·시간·Render Pick 표·보호·오래됨·장면 바뀜·답 모양).
    확인 못 함(real-app): TD의 sample/numpyArray 좌표 방향(A1)·Transform 회전 방향(A2)·Crop 단위(A3)·Render Pick 열 이름(A4·A6)."""

    def setUp(self):
        self.td = build()
        self.g = self.td.run_dat('/cw_probe/send_picture')
        self.td.images['/cw_probe/look'] = bright(0.4)
        self.td.images['/cw_probe/from_blender'] = lambda u, v: (0.5, 0.5, 0.5, 1.0) if u < 0.5 else (0.0, 0.0, 0.0, 1.0)
        self.td.images['/cw_probe/from_app'] = bright(0.0)
        self.n = 0

    def ask(self, u, v, age=0, view=None, frame=7, extra=None):
        self.n += 1
        self.g['_acks'].clear()
        item = {'frameId': frame, 'u': u, 'v': v, 'ageMs': age}
        if view is not None:
            item['view'] = view
        item.update(extra or {})
        self.g['_start_pick']({'v': 1, 'pick': item, 'ack': 'p%d' % self.n})
        return self.answer()

    def answer(self):
        if not self.g['_acks']:
            return None
        body = json.loads(self.g['_acks'][-1][8:])
        self.assertEqual(body['ack'], 'p%d' % self.n)
        return body

    def steps(self, data):
        return {s['path']: s for s in data['steps']}

    def user_net(self, *made):
        """사람 네트워크 /project1 안에 OP들을 만든다(보이게 하려면 show)."""
        project = self.td.root.op('project1') or self.td.root.create('baseCOMP', 'project1')
        ops = {}
        for typ, name in made:
            ops[name] = project.create(typ, name)
        return project, ops

    def show(self, o):
        """사람 그림 o를 앱 결과로: 진짜 TD는 다른 망 사이 선을 잇지 않으므로(TD-REAL-WIRE-01) /cw_probe 안 Select TOP
        'show_in'(top = o 경로)을 out_picture에 잇는다 — 조수정 tidewell_in과 같은 모양(FAKE-TD-NET-01)."""
        out = self.td.find('/cw_probe/out_picture')
        reader = read_in(self.td, o)
        out.inputConnectors[0].connect(reader)
        self.assertEqual(out.inputs, [reader], '같은 망 선은 이어짐')
        self.settle()

    def settle(self):
        """사람이 네트워크를 바꾼 지 오래됨(고른 장은 그 뒤 것) — 바꾼 직후 고르기는 '장면 바뀜'으로 따로 시험"""
        self.g['_note_shape'](self.g['_snapshot'](self.td.find('/cw_probe/out_picture')), -1e9)

    def test_two_sources_composite_screen_fits_the_formula_and_shares_add_up(self):
        a = self.ask(0.25, 0.5)
        self.assertEqual(a['status'], 'applied')
        d = a['data']
        self.assertNotIn('unknown', d)
        self.assertEqual((d['frameId'], d['uv'], d['shown']), (7, [0.25, 0.5], '/cw_probe/out_picture'))
        s = self.steps(d)
        combine = s['/cw_probe/combine']
        self.assertEqual((combine['role'], combine['operand'], combine['check']), ('blend', 'screen', 'fits'), '식(screen)으로 관찰 값이 나옴')
        shares = [s[p]['share'] for p in ('/cw_probe/turn', '/cw_probe/from_blender', '/cw_probe/from_app')]
        self.assertAlmostEqual(sum(shares), 1.0, places=3)
        self.assertGreater(shares[1], shares[0], 'Blender 0.5가 TD 0.4보다 더 기여')
        self.assertEqual(shares[2], 0.0, '앱 그림은 검정 — 기여 없음')
        blender = s['/cw_probe/from_blender']
        self.assertEqual((blender['role'], blender['hyp'], blender['flipRows']), ('from-blender', False, False))
        self.assertAlmostEqual(blender['weight'], shares[1], places=3)
        look = s['/cw_probe/look']
        self.assertEqual((look['role'], look['map']), ('source', 'computed'), '회전(turn)을 거슬러 실제 자리로')
        self.assertEqual(s['/cw_probe/turn']['check'], 'fits', '회전은 색을 바꾸지 않음: 회전 전 자리의 값과 같음')
        self.assertEqual(s['/cw_probe/out_picture']['check'], 'fits')
        # TD 좌표: v는 아래에서 위(앱 v 0.5 → TD 0.5), 앱 0.2 → TD 0.8
        d2 = self.ask(0.75, 0.2)['data']
        self.assertEqual(self.steps(d2)['/cw_probe/out_picture']['uv'], [0.75, 0.8])
        self.assertEqual(self.steps(d2)['/cw_probe/from_blender']['share'], 0.0, '오른쪽 절반은 Blender 그림이 검정')

    def test_alpha_over_hides_the_lower_input_and_half_alpha_splits(self):
        combine = self.td.find('/cw_probe/combine')
        combine.par.operand = 'over'
        self.td.images['/cw_probe/look'] = bright(0.4, 1.0)
        s = self.steps(self.ask(0.25, 0.5)['data'])
        self.assertEqual(s['/cw_probe/combine']['check'], 'fits')
        self.assertEqual(s['/cw_probe/from_blender']['share'], 0.0, '위 입력 알파 1이면 아래는 가려져 기여 없음')
        self.td.images['/cw_probe/look'] = bright(0.2, 0.5)  # 미리 곱한 알파(TD over 식)
        s = self.steps(self.ask(0.25, 0.5)['data'])
        self.assertEqual(s['/cw_probe/combine']['check'], 'fits')
        self.assertGreater(s['/cw_probe/from_blender']['share'], 0.4, '알파 0.5: 아래 입력이 반쯤 보임')
        self.td.images['/cw_probe/from_app'] = bright(0.0, 0.0)  # 투명한 검정
        combine.par.swaporder = True  # 순서를 바꾸면 위아래가 바뀐다(마지막 입력이 위)
        s = self.steps(self.ask(0.25, 0.5)['data'])
        self.assertEqual(s['/cw_probe/combine']['check'], 'fits')
        self.assertEqual(s['/cw_probe/turn']['share'], 0.0)

    def test_crop_in_fraction_units_is_followed_and_other_units_are_not(self):
        project, o = self.user_net(('noiseTOP', 'grad'), ('cropTOP', 'crop'))
        self.td.images['/project1/grad'] = lambda u, v: (u, 0.0, 0.0, 1.0)
        o['crop'].inputConnectors[0].connect(o['grad'])
        for name in ('cropleftunit', 'croprightunit', 'cropbottomunit', 'croptopunit'):
            setattr(o['crop'].par, name, 'fraction')
        o['crop'].par.cropleft, o['crop'].par.cropright, o['crop'].par.cropbottom, o['crop'].par.croptop = 0.5, 1.0, 0.0, 1.0
        self.show(o['crop'])
        s = self.steps(self.ask(0.5, 0.5)['data'])
        grad = s['/project1/grad']
        self.assertEqual((grad['map'], grad['uv'][0]), ('computed', 0.75), '자른 그림의 가운데 = 원래 그림의 0.75')
        self.assertEqual(s['/project1/crop']['check'], 'fits')
        o['crop'].par.cropleftunit = 'pixels'
        s = self.steps(self.ask(0.5, 0.5)['data'])
        self.assertEqual(s['/project1/grad']['map'], 'moved')
        self.assertTrue(s['/project1/grad']['hyp'], '단위가 fraction이 아니면 자리를 모른다고 표시')

    def test_render_top_3d_pick_reports_geometry_path_and_instance_and_rests_afterwards(self):
        project, o = self.user_net(('renderTOP', 'render1'),)
        self.td.images['/project1/render1'] = bright(0.6)
        self.td.scene['/project1/render1'] = lambda u, v: {'path': '/project1/tree/branch3', 'instance': 3, 'tx': 1.5, 'ty': 2.0, 'tz': -0.5, 'depth': 0.42} if u < 0.5 else None
        self.show(o['render1'])
        d = self.ask(0.25, 0.25)['data']
        r = self.steps(d)['/project1/render1']
        self.assertEqual(r['role'], 'render')
        self.assertEqual((r['pick']['path'], r['pick']['instance'], r['pick']['position'], r['pick']['depth']), ('/project1/tree/branch3', 3, [1.5, 2.0, -0.5], 0.42))
        pick_in = self.td.find('/cw_probe/pick_in0')
        self.assertEqual(pick_in.numRows, 1, '답을 읽은 뒤 표는 머리줄만(더 고르지 않음)')
        render_pick = self.td.find('/cw_probe/pick_render0')
        self.assertEqual(render_pick.par.rendertop.val, '/project1/render1')
        self.assertEqual(render_pick.par.strategy.val, 'always')
        self.assertTrue(all(p == '/' or p.startswith('/cw_probe') or p.startswith('/project1') for p in self.td.ops), '우리 COMP 밖에는 만들지 않음')
        miss = self.steps(self.ask(0.75, 0.25)['data'])['/project1/render1']['pick']
        self.assertIsNone(miss['path'], '물체 없는 곳(배경)은 경로 없음')

    def test_render_pick_answer_a_cook_later_and_other_column_name(self):
        project, o = self.user_net(('renderTOP', 'render1'),)
        self.td.scene['/project1/render1'] = lambda u, v: {'path': '/project1/geo1', 'instance': 0}
        self.td.pick_columns = [('geopath' if c == 'path' else c) for c in self.td.pick_columns]
        self.td.path_column = 'geopath'
        self.show(o['render1'])
        self.td.pick_ready = False
        self.assertIsNone(self.ask(0.5, 0.5), 'Render Pick DAT 답이 아직 없으면 기다림')
        self.td.pick_ready = True
        self.g['_pick_tick']()
        r = self.steps(self.answer()['data'])['/project1/render1']
        self.assertEqual(r['pick']['path'], '/project1/geo1', '열 이름이 path가 아니어도 /로 시작하는 칸(A4)')
        self.td.pick_ready = False
        self.ask(0.5, 0.5)
        for _ in range(self.g['PICK_TRIES']):
            self.g['_pick_tick']()
        r = self.steps(self.answer()['data'])['/project1/render1']
        self.assertIn('no answer', r['pick']['none'], '답이 끝내 없으면 없다고(지어내지 않음)')
        self.assertEqual(self.g['_picks'], [])

    def test_feedback_then_bloom_follows_the_spread_light_to_its_source_and_stops_at_time(self):
        project, o = self.user_net(('noiseTOP', 'spot'), ('feedbackTOP', 'fb'), ('compositeTOP', 'mix'), ('bloomTOP', 'bloom'))
        self.td.images['/project1/spot'] = lambda u, v: (1.0, 0.9, 0.6, 1.0) if 0.68 <= u < 0.72 else (0.0, 0.0, 0.0, 1.0)
        self.td.feedback['/project1/fb'] = bright(0.05)
        o['fb'].par.top = '/project1/bloom'
        o['mix'].par.operand = 'add'
        o['mix'].inputConnectors[0].connect(o['spot'])
        o['mix'].inputConnectors[1].connect(o['fb'])
        o['bloom'].inputConnectors[0].connect(o['mix'])
        self.show(o['bloom'])
        d = self.ask(0.6, 0.5)['data']
        steps = d['steps']
        bloom = self.steps(d)['/project1/bloom']
        self.assertEqual(bloom['role'], 'spread')
        self.assertAlmostEqual(bloom['spreadFrom'][0], 0.7, delta=0.03, msg='밝은 원천 쪽으로')
        spots = [s for s in steps if s['path'] == '/project1/spot']
        source = max(spots, key=lambda s: sum(s['rgba'][:3]))
        self.assertGreater(source['rgba'][0], 0.9, '번짐을 거슬러 원천의 밝은 점에 닿음')
        self.assertTrue(source['hyp'], '번짐을 거슬러 간 것은 추정')
        self.assertIsNone(source['weight'])
        fb = [s for s in steps if s['path'] == '/project1/fb'][0]
        self.assertEqual(fb['role'], 'time')
        self.assertIn('/project1/bloom', fb['note'], '되먹임 대상(앞 장들)을 밝힘')
        self.assertFalse(any(s['from'] == steps.index(fb) for s in steps), '시간을 거슬러 따라가지 않음')

    def test_changed_operator_path_after_the_clicked_picture_is_unknown(self):
        self.g['_note_shape'](self.g['_snapshot'](self.td.find('/cw_probe/out_picture')), 0.0)
        self.assertIsNone(self.g['_shape_at'], '처음 본 모양은 바뀜이 아님')
        self.assertNotIn('unknown', self.ask(0.25, 0.5, age=400)['data'])
        project, o = self.user_net(('noiseTOP', 'renamed'),)
        self.td.images['/project1/renamed'] = bright(0.3)
        self.td.find('/cw_probe/turn').inputConnectors[0].connect(read_in(self.td, o['renamed']))  # 사람이 그 사이 연결을 바꿈(Select 경유)
        d = self.ask(0.25, 0.5, age=400)['data']
        self.assertIn('network changed', d['unknown'])
        self.assertNotIn('steps', d, '바뀐 뒤에는 옛 장의 원인을 지어내지 않음')
        self.td.find('/cw_probe/look').par.resolutionw = 999  # 값만 바뀐 것은 모양 바뀜이 아님
        self.g['_shape_at'] = -1e9
        self.assertNotIn('unknown', self.ask(0.25, 0.5, age=400)['data'])

    def test_old_picture_other_stage_and_protected_network_are_unknown_with_reasons(self):
        self.assertIn('s old', self.ask(0.25, 0.5, age=2500)['data']['unknown'])
        self.assertIn('the app shows /cw_probe/look', self.ask(0.25, 0.5, view='/cw_probe/look')['data']['unknown'])
        project = self.td.root.create('baseCOMP', 'vendor')
        inner = project.create('noiseTOP', 'secret')
        self.td.images['/vendor/secret'] = bright(0.9)
        project.isPrivate = project.isPrivacyActive = True
        self.show(inner)
        s = self.steps(self.ask(0.25, 0.5)['data'])
        self.assertEqual(s['/vendor/secret']['role'], 'protected')
        self.assertIsNone(s['/vendor/secret']['rgba'], '보호된 COMP 안은 읽지 않음')
        self.assertNotIn('/vendor/secret', self.td.samples)
        self.td.find('/cw_probe/view_src').par.top = '/vendor/secret'
        self.settle()
        self.assertIn('private', self.ask(0.25, 0.5)['data']['unknown'])
        project.isPrivacyActive = False  # 사람이 잠시 열어 둠
        self.assertNotIn('unknown', self.ask(0.25, 0.5)['data'])

    def test_bad_requests_missing_code_and_superseded_picks(self):
        for bad in ({'u': 1.0, 'v': 0.5}, {'u': True, 'v': 0.5}, {'u': float('nan'), 'v': 0.5}, {'frameId': -1}, {'frameId': 1.5}, {'ageMs': -3}, {'view': 3}):
            item = {'frameId': 1, 'u': 0.5, 'v': 0.5, 'ageMs': 0}
            item.update(bad)
            self.n += 1
            self.g['_acks'].clear()
            self.g['_start_pick']({'v': 1, 'pick': item, 'ack': 'p%d' % self.n})
            self.assertEqual((self.answer()['status'], self.answer()['detail']), ('rejected', 'bad pick request'), bad)
        project, o = self.user_net(('renderTOP', 'render1'),)
        self.show(o['render1'])
        self.td.pick_ready = False
        self.assertIsNone(self.ask(0.5, 0.5))
        first = self.n
        self.g['_start_pick']({'v': 1, 'pick': {'frameId': 2, 'u': 0.4, 'v': 0.5}, 'ack': 'second'})  # 새 고르기가 이김: 앞 것은 '바뀜'으로 답함
        bodies = [json.loads(m[8:]) for m in self.g['_acks']]
        self.assertEqual(len(bodies), 1, '새 것은 아직 기다림')
        self.assertEqual(bodies[0]['ack'], 'p%d' % first)
        self.assertIn('newer pick', bodies[0]['data']['unknown'])
        self.td.find('/cw_probe/pick_code').text = ''
        self.n += 1
        self.g['_acks'].clear()
        self.g['_start_pick']({'v': 1, 'pick': {'frameId': 1, 'u': 0.5, 'v': 0.5}, 'ack': 'p%d' % self.n})
        self.assertIn('refresh_bridge', self.answer()['detail'])

    def test_a_broken_pick_answers_rejected_once_and_the_bridge_keeps_going(self):
        broken = 'def trace(*a, **k):\n    raise ValueError("boom")\ndef protected_by(o):\n    return None\n'
        self.td.find('/cw_probe/pick_code').text = broken
        self.n += 1
        self.g['_acks'].clear()
        self.g['_guarded_pick']({'v': 1, 'pick': {'frameId': 1, 'u': 0.5, 'v': 0.5}, 'ack': 'p%d' % self.n})
        self.assertEqual(len(self.g['_acks']), 1, '한 번만 답')
        self.assertEqual(self.answer()['status'], 'rejected')
        self.assertIn('boom', self.answer()['detail'])
        self.assertNotIn('pick', self.g['_off'], '고르기를 영영 끄지 않음')

    def test_reading_never_changes_the_persons_operators(self):
        project, o = self.user_net(('renderTOP', 'render1'),)
        self.show(o['render1'])
        self.ask(0.5, 0.5)  # 우리 pick_in/pick_render가 처음 생기는 것은 빼고 비교
        before = ops_state(self.td, ('/cw_probe/pick_',))
        for u in (0.1, 0.5, 0.9):
            self.ask(u, 0.5)
        after = ops_state(self.td, ('/cw_probe/pick_',))
        self.assertEqual(before, after, '고르기는 읽기만(우리 pick_in/pick_render 밖 아무것도 안 바뀜)')


class Contrib(unittest.TestCase):
    """PK-07 우회 실험: 사본(/cw_probe/lab_N)에서만, 사람이 요청할 때만(앱이 저절로 보내지 않음). 원본은 읽기만."""

    def setUp(self):
        self.td = build()
        self.g = self.td.run_dat('/cw_probe/send_picture')
        self.td.images['/cw_probe/look'] = bright(0.4)
        self.td.images['/cw_probe/from_blender'] = bright(0.5)
        self.td.images['/cw_probe/from_app'] = bright(0.0)
        snap = self.g['_snapshot'](self.td.find('/cw_probe/out_picture'))
        self.g['_snapshot_paths'].update(o['path'] for o in snap['ops'])

    def state(self):
        return ops_state(self.td)

    def test_without_blender_on_a_copy_measures_its_share_and_leaves_the_original(self):
        before = self.state()
        result = self.g['_contrib']({'u': 0.25, 'v': 0.5, 'target': '/cw_probe/from_blender'})
        self.assertIs(result[0], True)
        r = result[2]
        self.assertEqual(r['kind'], 'without', 'Script TOP은 복사하지 않고 읽음 → 끊어서 비교')
        self.assertTrue(r['copyMatches'], '사본이 원래 그림과 같은 값(실험의 바탕이 맞음)')
        self.assertGreater(r['delta'], 0.2, 'Blender를 빼면 그 점이 어두워짐')
        self.assertEqual(self.state(), before, '원본 그대로, 사본은 지워짐')
        self.assertFalse([p for p in self.td.ops if '/lab_' in p])

    def test_bypass_a_step_in_the_copy_and_refusals(self):
        r = self.g['_contrib']({'u': 0.25, 'v': 0.5, 'target': '/cw_probe/turn'})[2]
        self.assertEqual(r['kind'], 'bypass')
        self.assertFalse(self.td.find('/cw_probe/turn').bypass, '원본은 우회되지 않음')
        self.assertIn('target must be', self.g['_contrib']({'u': 0.25, 'v': 0.5, 'target': '/cw_probe/speaker'}))
        self.assertIn('cannot be bypassed', self.g['_contrib']({'u': 0.25, 'v': 0.5, 'target': '/cw_probe/out_picture'}))
        self.assertIn('bad experiment', self.g['_contrib']({'u': 2, 'v': 0.5, 'target': '/cw_probe/turn'}))
        self.assertFalse([p for p in self.td.ops if '/lab_' in p])

    def test_a_step_in_another_network_read_through_a_select_is_bypassed_in_the_copy(self):
        # FAKE-TD-NET-01: 진짜 TD에서 사람 그림(/project1)은 /cw_probe 안 Select TOP으로만 들어온다. 사본의 Select가 원본을 계속 읽으면
        # 사본에서 원본 단계를 우회해도 그림이 그대로라 '기여 없음'으로 잘못 답한다 → 사본 Select는 복사된 단계를 읽어야 한다.
        project = self.td.root.create('baseCOMP', 'project1')
        spot, lvl = project.create('noiseTOP', 'spot'), project.create('levelTOP', 'lvl')
        self.td.images['/project1/spot'] = bright(0.6)
        lvl.inputConnectors[0].connect(spot)
        self.td.find('/cw_probe/out_picture').inputConnectors[0].connect(read_in(self.td, lvl))
        self.g['_snapshot_paths'].update(o['path'] for o in self.g['_snapshot'](self.td.find('/cw_probe/out_picture'))['ops'])
        before = self.state()
        result = self.g['_contrib']({'u': 0.25, 'v': 0.5, 'target': '/project1/lvl'})
        self.assertIs(result[0], True, result)
        r = result[2]
        self.assertEqual(r['kind'], 'bypass')
        self.assertTrue(r['copyMatches'])
        self.assertAlmostEqual(r['delta'], 0.0, places=3, msg='Level(값 그대로)을 우회해도 같음')
        r = self.g['_contrib']({'u': 0.25, 'v': 0.5, 'target': '/project1/spot'})[2]
        self.assertEqual(r['kind'], 'bypass')
        self.assertTrue(r['copyMatches'])
        self.assertGreater(r['delta'], 0.5, '다른 망의 원천을 사본에서 우회하면 그 점이 어두워짐(사본 Select가 사본을 읽음)')
        self.assertEqual(self.state(), before, '원본 그대로(사람 Select의 top도), 사본은 지워짐')
        self.assertFalse([p for p in self.td.ops if '/lab_' in p])

    def test_the_app_never_sends_an_experiment_by_itself(self):
        # 다리에는 길이 있지만, 앱 코드(app/src)에 contrib을 보내는 곳이 없어야 한다(PK-18 전 — 사람이 누를 때만, requests/PK-07-*.md)
        app = SETUP.parents[1] / 'app' / 'src'
        senders = [str(p) for p in app.rglob('*.ts*') if '"contrib"' in p.read_text(encoding='utf-8') or "contrib:" in p.read_text(encoding='utf-8')]
        self.assertEqual([p for p in senders if not p.endswith(('td-pick.ts', 'td-pick.test.ts'))], [])


class Refresh(unittest.TestCase):
    def test_refresh_puts_the_pick_code_in_and_creates_only_that_text_dat(self):
        td = build()
        td.find('/cw_probe/pick_code').destroy()
        before = set(td.ops)
        path = SETUP.parent / 'touchdesigner_refresh_bridge.py'
        td.run_text(path.read_text(encoding='utf-8'), td.root, str(path))
        self.assertEqual(set(td.ops) - before, {'/cw_probe/pick_code'})
        self.assertEqual(td.find('/cw_probe/pick_code').text, (SETUP.parent / 'td_pick.py').read_text(encoding='utf-8'))
        self.assertTrue(hasattr(td.find('/cw_probe/pick_code').module, 'trace'))

    def test_refresh_upgrades_an_old_probe_with_missing_world_clock_chops_and_receive_rules(self):
        # TD-PROBE-UPGRADE-01(PC 11-22): 옛 /cw_probe(world_* 없음 · 받기 규칙도 옛 글) → 새로고침으로 빠진 CHOP만 생기고 규칙은 새 글
        td = build()
        for name in ('world_seconds', 'world_beat', 'world_bpm', 'world_playing'):
            td.find('/cw_probe/' + name).destroy()
        td.find('/cw_probe/receive_callbacks').text = "LIMITS = {'/cw/amount': ('amount', 1.0)}\n"
        td.find('/cw_probe/amount').par.value0 = 0.42  # 사람이 둔 값은 그대로
        before = set(td.ops)
        path = SETUP.parent / 'touchdesigner_refresh_bridge.py'
        td.run_text(path.read_text(encoding='utf-8'), td.root, str(path))
        self.assertEqual(set(td.ops) - before, {'/cw_probe/world_seconds', '/cw_probe/world_beat', '/cw_probe/world_bpm', '/cw_probe/world_playing'})
        self.assertEqual(td.find('/cw_probe/world_bpm').par.value0.val, 120.0)
        self.assertIn("'/cw/world/beat'", td.find('/cw_probe/receive_callbacks').text)
        self.assertEqual(td.find('/cw_probe/amount').par.value0.val, 0.42)


class SeqLinkUpgrade(unittest.TestCase):
    """SEQ-LINK-01: 옛 /cw_probe(seq_* 없음 · 옛 받기 규칙)도 ① TD를 열 때의 다리 새로 고침 ② AI가 TD에 지을 때 앞에 붙는 조각(desktop/td-seq-link.cjs)으로
    seq_beat·seq_note를 받게 된다 — 사람이 둔 값·다른 규칙은 그대로."""

    def old_probe(self):
        td = build()
        for name in ('seq_beat', 'seq_note', 'band_level', 'band_low', 'band_mid', 'band_high'):
            td.find('/cw_probe/' + name).destroy()
        cb = td.find('/cw_probe/receive_callbacks')
        cb.text = cb.text.replace("'/cw/seq/beat': ('seq_beat', 1.0), '/cw/seq/note': ('seq_note', 1.0), '/cw/band/level': ('band_level', 1.0), '/cw/band/low': ('band_low', 1.0), '/cw/band/mid': ('band_mid', 1.0), '/cw/band/high': ('band_high', 1.0), ", '')
        self.assertNotIn('/cw/seq/beat', cb.text)
        return td

    def check_receives(self, td):
        g = td.run_dat('/cw_probe/receive_callbacks')
        g['onReceiveOSC'](None, 0, '', b'', 0, '/cw/seq/beat', [1.0], '')
        g['onReceiveOSC'](None, 0, '', b'', 0, '/cw/sound', [3.0], '')
        g['onReceiveOSC'](None, 0, '', b'', 0, '/cw/band/high', [0.7], '')
        self.assertEqual(td.find('/cw_probe/seq_beat').par.value0.val, 1.0)
        self.assertEqual(td.find('/cw_probe/band_high').par.value0.val, 0.7)
        self.assertEqual(td.find('/cw_probe/sound').par.value0.val, 3.0)

    def test_bridge_refresh_adds_the_sequencer_link(self):
        td = self.old_probe()
        before = set(td.ops)
        path = SETUP.parent / 'touchdesigner_refresh_bridge.py'
        td.run_text(path.read_text(encoding='utf-8'), td.root, str(path))
        self.assertEqual(set(td.ops) - before, {'/cw_probe/seq_beat', '/cw_probe/seq_note', '/cw_probe/band_level', '/cw_probe/band_low', '/cw_probe/band_mid', '/cw_probe/band_high'})
        self.check_receives(td)

    def test_ai_build_snippet_adds_the_sequencer_link_once(self):
        import subprocess
        snippet = subprocess.run(['node', '-e', "process.stdout.write(require('./desktop/td-seq-link.cjs').TD_SEQ_ENSURE_PY)"], cwd=str(SETUP.parent.parent), capture_output=True, text=True, check=True).stdout
        td = self.old_probe()
        before = set(td.ops)
        td.run_text(snippet, td.root, 'td-seq-link')
        td.run_text(snippet, td.root, 'td-seq-link')  # 두 번 돌려도 같음
        self.assertEqual(set(td.ops) - before, {'/cw_probe/seq_beat', '/cw_probe/seq_note', '/cw_probe/band_level', '/cw_probe/band_low', '/cw_probe/band_mid', '/cw_probe/band_high'})
        self.assertEqual(td.find('/cw_probe/receive_callbacks').text.count('/cw/seq/beat'), 1)
        self.assertEqual(td.find('/cw_probe/receive_callbacks').text.count('/cw/band/low'), 1)
        self.check_receives(td)


class BridgeHome(unittest.TestCase):
    """CW-BRIDGE-HOME(11-19, PC 실측 22:23): 시작 파일 안의 bridge_refresh가 TD를 열 때 고정 자리의 새 다리로 바꾼다(fake-sdk).
    확인 못 함(real-app): 진짜 TD가 시작 파일을 열 때 Execute DAT onStart가 도는지."""

    def test_setup_makes_bridge_refresh_and_its_text_is_valid_python(self):
        td = build()
        dat = td.find('/cw_probe/bridge_refresh')
        self.assertIsNotNone(dat)
        compile(dat.text, 'bridge_refresh', 'exec')
        self.assertTrue(dat.par.start.val)

    def test_on_start_refreshes_from_the_fixed_folder_and_does_nothing_without_it(self):
        import os
        import shutil
        import tempfile
        td = build()
        td.find('/cw_probe/send_picture').text = 'OLD = 1  # an old bridge without the token'
        with tempfile.TemporaryDirectory() as home:
            old = os.environ.get('HOME'), os.environ.get('USERPROFILE')
            os.environ['HOME'] = os.environ['USERPROFILE'] = home
            try:
                g = td.run_dat('/cw_probe/bridge_refresh')
                g['onStart']()  # 고정 자리에 파일 없음 → 그대로
                self.assertEqual(td.find('/cw_probe/send_picture').text, 'OLD = 1  # an old bridge without the token')
                dest = os.path.join(home, 'Documents', 'Creative-Workstation', 'bridge')
                os.makedirs(dest)
                for name in ('touchdesigner_setup.py', 'touchdesigner_refresh_bridge.py', 'td_pick.py'):
                    shutil.copy(SETUP.parent / name, os.path.join(dest, name))
                g['onStart']()
            finally:
                for key, value in zip(('HOME', 'USERPROFILE'), old):
                    if value is None:
                        os.environ.pop(key, None)
                    else:
                        os.environ[key] = value
        self.assertIn('PORT-TOKEN-Q', td.find('/cw_probe/send_picture').text, '새 다리(비밀 값 인사)가 들어감')

    def test_refresh_adds_bridge_refresh_to_an_old_probe(self):
        td = build()
        td.find('/cw_probe/bridge_refresh').destroy()
        path = SETUP.parent / 'touchdesigner_refresh_bridge.py'
        td.run_text(path.read_text(encoding='utf-8'), td.root, str(path))
        dat = td.find('/cw_probe/bridge_refresh')
        self.assertIsNotNone(dat, '옛 시작 파일 → 다음부터 TD를 열 때 저절로 새 다리')
        self.assertIn("'bridge', 'touchdesigner_refresh_bridge.py'", dat.text)


class PickLoopback(unittest.TestCase):
    """진짜 TCP(127.0.0.1:7421 — 앱 그림 받기와 같은 고정 포트, 반드시 flock /tmp/cw-desktop-tests.lock 아래에서):
    다리 onFrameEnd가 붙고, 앱 쪽이 보낸 CWC1 pick에 CWK1 답(data)이 온다 — 데스크톱 FrameParser가 받는 모양(ack,data,detail,status,v)."""

    def test_pick_over_real_tcp(self):
        import os
        import socket
        import tempfile
        import time as _time
        server = socket.socket()
        server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        server.bind(('127.0.0.1', 7421))
        server.listen(1)
        server.settimeout(5)
        self.addCleanup(server.close)
        home = tempfile.TemporaryDirectory()
        self.addCleanup(home.cleanup)
        old = os.environ.get('HOME')
        os.environ['HOME'] = home.name  # 비밀 값 파일 없음 → 인사 없이(시험 실행)
        self.addCleanup(lambda: os.environ.__setitem__('HOME', old) if old is not None else os.environ.pop('HOME', None))
        td = build()
        td.images['/cw_probe/look'] = bright(0.4)
        td.images['/cw_probe/from_blender'] = bright(0.5)
        g = td.run_dat('/cw_probe/send_picture')
        g['_next_try'] = 0.0
        g['onFrameEnd']()
        app, _ = server.accept()
        self.addCleanup(app.close)
        app.settimeout(0.05)
        body = json.dumps({'v': 1, 'pick': {'frameId': 3, 'u': 0.25, 'v': 0.5, 'ageMs': 30}, 'ack': 'tcp1'}).encode()
        app.sendall(b'CWC1' + struct.pack('>I', len(body)) + body)
        buf, answer, kinds, deadline = b'', None, set(), _time.monotonic() + 5
        while answer is None and _time.monotonic() < deadline:
            g['onFrameEnd']()
            try:
                buf += app.recv(1 << 20)
            except socket.timeout:
                pass
            while len(buf) >= 8 and len(buf) >= 8 + struct.unpack('>I', buf[4:8])[0]:
                n = struct.unpack('>I', buf[4:8])[0]
                magic, payload, buf = buf[:4], buf[8:8 + n], buf[8 + n:]
                kinds.add(magic)
                if magic == b'CWK1':
                    answer = json.loads(payload)
        self.assertIsNotNone(answer, kinds)
        self.assertEqual(','.join(sorted(answer)), 'ack,data,detail,status,v', '데스크톱이 받는 답 모양')
        self.assertEqual((answer['ack'], answer['status']), ('tcp1', 'applied'))
        self.assertIn('/cw_probe/combine', [s['path'] for s in answer['data']['steps']])
        g['_drop']()


class AiBuild(unittest.TestCase):
    """AI-XBUILD-01 TD 틀(desktop/mcp-ai-build.cjs)이 만든 파이썬 글 그대로를 가짜 TD에서 돌림(fake-sdk).
    FAKE-TD-NET-01: 지은 /cw_ai_<표시>는 다른 망이라 out_picture에 바로 못 이음(진짜 TD) → /cw_probe 안 Select TOP 경유."""

    def code(self, fn, *args):
        import shutil
        import subprocess
        node = shutil.which('node')
        if node is None:
            self.skipTest('node 없음')
        js = "const b=require(process.argv[1]);const [f,...a]=JSON.parse(process.argv[2]);" \
             "const s=f==='tdBuildCode'?b.tdBuildCode(a[0],b.validTdBuild(a[1])):b.tdUndoCode(a[0]);process.stdout.write(s)"
        mod = str(SETUP.parents[1] / 'desktop' / 'mcp-ai-build.cjs')
        return subprocess.run([node, '-e', js, mod, json.dumps([fn] + list(args))], check=True, capture_output=True, text=True).stdout

    def test_ai_build_reaches_out_picture_through_a_select_and_undo_restores(self):
        td = build()
        spec = {'ops': [{'name': 'n1', 'type': 'noiseTOP'}, {'name': 'lv', 'type': 'levelTOP', 'inputs': ['n1'], 'pars': [{'name': 'brightness1', 'value': 1.2}]}], 'root': 'lv'}
        out = td.find('/cw_probe/out_picture')
        td.run_text(self.code('tdBuildCode', 'ab12cd', spec), td.root, 'ai_build')
        self.assertEqual(td.refused_wires, [], '다른 망 사이 선을 쓰지 않음')
        reader = td.find('/cw_probe/ai_in_ab12cd')
        self.assertEqual(out.inputs, [reader], '앱 결과 = 같은 망 Select')
        self.assertIs(reader.par.top.eval(), td.find('/cw_ai_ab12cd/lv'), 'Select가 지은 끝 단계를 읽음')
        self.assertEqual([i.path for i in td.find('/cw_ai_ab12cd/lv').inputs], ['/cw_ai_ab12cd/n1'], '지은 것끼리는 같은 망 선')
        td.run_text(self.code('tdBuildCode', 'ef34gh', spec), td.root, 'ai_build2')
        self.assertEqual([i.path for i in out.inputs], ['/cw_probe/ai_in_ef34gh'])
        td.run_text(self.code('tdUndoCode', 'ab12cd'), td.root, 'ai_undo_old')
        self.assertEqual([i.path for i in out.inputs], ['/cw_probe/ai_in_ef34gh'], '옛 것을 지워도 더 새 것은 그대로 보임')
        td.run_text(self.code('tdUndoCode', 'ef34gh'), td.root, 'ai_undo')
        self.assertIsNone(td.find('/cw_ai_ef34gh'))
        self.assertIsNone(td.find('/cw_probe/ai_in_ef34gh'))
        self.assertIsNone(td.find('/cw_probe/ai_in_ab12cd'))
        self.assertEqual([i.path for i in out.inputs], ['/cw_probe/combine'], '두 번 다 지우면 원래 그림(지운 차례가 섞여도)')


FIXTURES = SETUP.parents[1] / 'app' / 'src' / 'loop' / 'td-pick.fixtures.json'
VOLATILE = ('tdFrame', 'pictureAgoMs', 'shapeAgoMs')


def fixture_answers():
    """앱 시험(td-pick.test.ts)이 읽는 진짜 다리 답 — 두 언어 사이 계약. 바뀌면 PickFixture가 실패한다
    (CW_WRITE_FIXTURES=1 python3 -m unittest test_touchdesigner.PickFixture 로 다시 씀)."""
    out = {}
    t = Pick('setUp')
    t.setUp()
    out['composite'] = t.ask(0.25, 0.5, age=40)['data']
    project, o = t.user_net(('renderTOP', 'render1'),)
    t.td.images['/project1/render1'] = bright(0.6)
    t.td.scene['/project1/render1'] = lambda u, v: {'path': '/project1/tree/branch3', 'instance': 3, 'tx': 1.5, 'ty': 2.0, 'tz': -0.5, 'depth': 0.42}
    t.td.find('/cw_probe/turn').inputConnectors[0].connect(read_in(t.td, o['render1']))
    t.settle()
    out['render'] = t.ask(0.25, 0.5, age=40)['data']
    t2 = Pick('setUp')
    t2.setUp()
    _, o = t2.user_net(('noiseTOP', 'spot'), ('feedbackTOP', 'fb'), ('compositeTOP', 'mix'), ('bloomTOP', 'bloom'))
    t2.td.images['/project1/spot'] = lambda u, v: (1.0, 0.9, 0.6, 1.0) if 0.68 <= u < 0.72 else (0.0, 0.0, 0.0, 1.0)
    t2.td.feedback['/project1/fb'] = bright(0.05)
    o['fb'].par.top = '/project1/bloom'
    o['mix'].par.operand = 'add'
    o['mix'].inputConnectors[0].connect(o['spot'])
    o['mix'].inputConnectors[1].connect(o['fb'])
    o['bloom'].inputConnectors[0].connect(o['mix'])
    t2.show(o['bloom'])
    out['bloom'] = t2.ask(0.6, 0.5, age=40)['data']
    vendor = t2.td.root.create('baseCOMP', 'vendor')
    secret = vendor.create('noiseTOP', 'secret')
    vendor.isPrivate = vendor.isPrivacyActive = True
    o['mix'].inputConnectors[1].connect(read_in(t2.td, secret, o['mix'].parent(), 'vendor_in'))  # 다른 망(/vendor)은 /project1 안 Select로
    t2.settle()
    out['protected'] = t2.ask(0.6, 0.5, age=40)['data']
    out['old'] = t2.ask(0.6, 0.5, age=2500)['data']
    o['bloom'].inputConnectors[0].connect(o['spot'])
    out['changed'] = t2.ask(0.6, 0.5, age=40)['data']
    for d in out.values():
        for k in VOLATILE:
            d[k] = None if k != 'tdFrame' else 0.0
        if 'unknown' in d:
            d['unknown'] = __import__('re').sub(r'changed \d+ ms ago', 'changed 120 ms ago', d['unknown'])
    return out


class PickFixture(unittest.TestCase):
    def test_app_fixture_is_what_the_bridge_really_answers(self):
        import os
        now = json.loads(json.dumps(fixture_answers()))
        if os.environ.get('CW_WRITE_FIXTURES') == '1':
            FIXTURES.write_text(json.dumps(now, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
        self.assertEqual(json.loads(FIXTURES.read_text(encoding='utf-8')), now, 'TD 다리 답이 바뀜 — 앱 시험의 고정 답도 같이 바꿔야 함')


if __name__ == '__main__':
    unittest.main()
