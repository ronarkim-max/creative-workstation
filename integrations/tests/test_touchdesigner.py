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

    def test_every_text_the_setup_writes_is_valid_python(self):
        texts = {o.path: o.text for o in build().created if o.text}
        self.assertEqual(set(texts), {'/cw_probe/receive_callbacks', '/cw_probe/send_from_td', '/cw_probe/from_blender_callbacks', '/cw_probe/send_picture'})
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


if __name__ == '__main__':
    unittest.main()
