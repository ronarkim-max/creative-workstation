"""blender_bridge.py 시험 — fake-sdk 등급(가짜 bpy 위에서 진짜 스크립트를 바꾸지 않고 불러옴).

확인하는 것: 구조 읽기, 값 고치기의 거절 규칙(기대값·드라이버·형·범위), 가져오기 조각이 새 물체에만 생기는지, 답 메시지.
확인하지 못하는 것: 진짜 Blender의 RNA·드라이버 계산·GPU 그리기 (real-app 등급, REAL_APP_CHECKLIST.md).
"""
import json
import pathlib
import struct
import unittest

from fake_bpy import Scene, load_bridge

BRIDGE = pathlib.Path(__file__).resolve().parents[1] / 'blender_bridge.py'


class Base(unittest.TestCase):
    def setUp(self):
        self.scene = Scene()
        self.bb = load_bridge(BRIDGE, self.scene)
        self.index = {}
        snap = self.bb.blender_snapshot(self.scene.bpy.context.scene, self.index)
        self.snap = {o['path']: o for o in snap['ops']}
        self.root = snap['root']


class Snapshot(Base):
    def test_objects_modifiers_and_drivers(self):
        self.assertEqual(set(self.snap), {'/Control_Empty', '/Cube.001', '/Cube.001/Subdivision', '/Cube.001/Wave_1', '/Point_Light', '/Scene'})
        cube = self.snap['/Cube.001']
        self.assertEqual(cube['inputs'], ['/Control_Empty'], '부모가 입력')
        self.assertEqual(cube['refs'], ['/Control_Empty'], '드라이버가 읽는 물체')
        names = [p['name'] for p in cube['pars']]
        self.assertIn('cw_amount', names)
        self.assertNotIn('_hidden', names, '_로 시작하는 속성은 보이지 않는다')
        wave = {p['name']: p for p in self.snap['/Cube.001/Wave_1']['pars']}
        self.assertEqual((wave['height']['mode'], wave['height']['expr']), ('expression', 'var * 0.5'))
        self.assertEqual(self.snap['/Cube.001/Wave_1']['inputs'], ['/Cube.001/Subdivision'], '모디파이어는 순서대로 이어짐')
        self.assertEqual(self.snap[self.root]['family'], 'COMP')


class ValueEdit(Base):
    def apply(self, **change):
        return self.bb.apply_blender_set(change, self.index)

    def test_object_property_with_expect(self):
        self.assertIs(self.apply(path='/Cube.001', par='cw_amount', value=0.75, expect=0.3), True)
        self.assertEqual(self.scene.cube['cw_amount'], 0.75)
        with self.assertRaises(self.bb.ChangedMeanwhile):
            self.apply(path='/Cube.001', par='cw_amount', value=0.1, expect=0.3)
        self.assertEqual(self.scene.cube['cw_amount'], 0.75, '오래된 기대값이면 덮어쓰지 않는다')

    def test_modifier_property_with_expect_and_range(self):
        self.assertIs(self.apply(path='/Cube.001/Subdivision', par='levels', value=3, expect=2), True)
        self.assertEqual(self.scene.sub.levels, 3)
        with self.assertRaises(self.bb.ChangedMeanwhile):
            self.apply(path='/Cube.001/Subdivision', par='levels', value=1, expect=2)
        self.assertIs(self.apply(path='/Cube.001/Subdivision', par='levels', value=7), False, '단단한 범위 밖은 자르지 않고 거절')
        self.assertIs(self.apply(path='/Cube.001/Subdivision', par='levels', value=2.5), False, '정수 속성에 소수 거절')
        self.assertEqual(self.scene.sub.levels, 3)

    def test_transform_axes_are_plain_numbers_and_editable_with_expect(self):
        """BLENDER-EDIT-TRANSFORM(사용자 2026-11-06 "큐브랑 라이트랑 카메라랑 내가 조정할 수 있는 게 전혀 없어")."""
        pars = {p['name']: p for p in self.snap['/Cube.001']['pars']}
        self.assertEqual([pars[n]['value'] for n in ('location_x', 'location_y', 'location_z')], [1.0, 2.0, 3.0])
        self.assertEqual(pars['rotation_euler_z']['label'], 'Rotation (rad) Z')
        self.assertEqual(pars['scale_x']['mode'], 'constant')
        self.assertNotIn('location', pars, '벡터 글자 한 줄 대신 축마다 숫자')
        self.assertIs(self.apply(path='/Cube.001', par='location_y', value=5.5, expect=2.0), True)
        self.assertEqual(tuple(self.scene.cube.location), (1.0, 5.5, 3.0))
        with self.assertRaises(self.bb.ChangedMeanwhile):
            self.apply(path='/Cube.001', par='location_y', value=0.0, expect=2.0)
        self.assertIs(self.apply(path='/Cube.001', par='location_y', value=2.0, expect=5.5), True, '실행 취소')
        self.assertIs(self.apply(path='/Cube.001', par='scale_x', value=True), False, '켜고 끄기 값은 거절')

    def test_f32_noise_shortest_decimal_same_float32_and_editable(self):
        """F32-NOISE(real-app 2026-11-07: Camera Location X 7.358891487): 32비트 실수는 같은 32비트 실수인 가장 짧은 소수로,
        64비트 값(사용자 속성)은 그대로. 짧게 보인 값을 expect로 보내도 고치기가 거절되지 않는다."""
        import struct
        f32 = lambda v: struct.unpack('<f', struct.pack('<f', v))[0]
        self.assertEqual(self.bb._par_value(f32(7.3588915)), 7.3588915)
        self.assertEqual(self.bb._par_value(f32(0.1)), 0.1)
        self.assertEqual(self.bb._par_value(0.123456789012), 0.123456789012, '32비트로 나타낼 수 없는 64비트 값은 그대로')
        self.assertEqual(self.bb._par_value(3), 3)
        self.scene.cube.location = (f32(7.3588915), 2.0, 3.0)
        snap = {o['path']: o for o in self.bb.blender_snapshot(self.scene.bpy.context.scene, self.index)['ops']}
        shown = {p['name']: p['value'] for p in snap['/Cube.001']['pars']}['location_x']
        self.assertEqual(shown, 7.3588915)
        self.assertIs(self.apply(path='/Cube.001', par='location_x', value=7.5, expect=shown), True)

    def test_refusals(self):
        self.assertIs(self.apply(path='/Cube.001/Wave_1', par='height', value=0.2), False, '드라이버가 정하는 값은 안 고친다')
        self.assertIs(self.apply(path='/Cube.001/Subdivision', par='show_viewport', value=1), False, '켜고 끄기에 숫자 거절')
        self.assertIs(self.apply(path='/Cube.001', par='_hidden', value=2), False)
        self.assertIs(self.apply(path='/Nowhere', par='cw_amount', value=0.5), False, '구조에 없는 경로')
        self.assertIs(self.apply(path='/Cube.001', par='cw_amount', value=float('nan')), False)
        self.assertEqual((self.scene.wave.height, self.scene.cube['cw_amount']), (0.5, 0.3))


class Plug(Base):
    def fragment(self, typ='SUBSURF', target='Cube.001'):
        return {'id': 'frag-1', 'target': target, 'ops': [
            {'path': '/lib/Cube', 'name': 'Cube', 'type': 'MESH', 'family': 'OBJ', 'x': 0, 'pars': []},
            {'path': '/lib/Cube/Smooth', 'name': 'Smooth', 'type': typ, 'family': 'MOD', 'x': 220,
             'pars': [{'name': 'levels', 'mode': 'constant', 'value': 4}, {'name': 'subdivision_type', 'mode': 'constant', 'value': 'SIMPLE'},
                      {'name': 'levels', 'mode': 'expression', 'expr': 'var'}, {'name': 'nope', 'mode': 'constant', 'value': 1}]},
        ]}

    def test_plug_makes_a_new_object_sharing_data_and_unplug_removes_it(self):
        report = self.bb.apply_blender_plug(self.fragment())
        self.assertIn('2 value(s) not rebuilt', report)
        made = [o for o in self.scene.objects if o.get('cw_plug_id') == 'frag-1']
        self.assertEqual(len(made), 1)
        new = made[0]
        self.assertIs(new.data, self.scene.cube.data, '모양 자료를 함께 쓰고 복사하지 않는다')
        self.assertEqual([(m.name, m.type, m.levels, m.subdivision_type) for m in new.modifiers], [('Smooth', 'SUBSURF', 4, 'SIMPLE')])
        self.assertIn(new, self.scene.collections['CW_Plugged'].linked)
        self.assertEqual([m.name for m in self.scene.cube.modifiers], ['Subdivision', 'Wave 1'], '원래 물체는 그대로')
        self.assertEqual(self.bb.apply_blender_plug(self.fragment()), 'already plugged')
        self.assertIs(self.bb.apply_blender_unplug('frag-1'), True)
        self.assertFalse([o for o in self.scene.objects if o.get('cw_plug_id')])
        self.assertIs(self.bb.apply_blender_unplug('frag-1'), False)
        self.assertIn('Cube.001', self.scene.objects)

    def test_plug_refusals_build_nothing(self):
        before = set(self.scene.objects.keys())
        for item, why in ((self.fragment(typ='NOT_A_MODIFIER'), 'unknown modifier type'), (self.fragment(target='Control Empty'), 'no shape data'),
                          (self.fragment(target='Missing'), 'not in this file')):
            with self.assertRaises(ValueError) as caught:
                self.bb.apply_blender_plug(item)
            self.assertIn(why, str(caught.exception))
        self.assertEqual(set(self.scene.objects.keys()), before)


class Answers(Base):
    def test_run_and_ack(self):
        sender = self.bb.PictureSender()
        sender.index = self.index
        for i, command in enumerate(({'v': 1, 'ack': 'k1', 'set': {'path': '/Cube.001', 'par': 'cw_amount', 'value': 0.6, 'expect': 0.3}},
                                     {'v': 1, 'ack': 'k2', 'set': {'path': '/Cube.001', 'par': 'cw_amount', 'value': 0.1, 'expect': 0.3}},
                                     {'v': 1, 'ack': 'k3', 'unplug': 'none'},
                                     {'v': 1, 'set': {'path': '/Cube.001', 'par': 'cw_amount', 'value': 0.2}})):
            sender.answer(command, *sender.run(command))
        bodies = []
        for message in sender.acks:
            self.assertEqual(message[:4], b'CWK1')
            self.assertEqual(struct.unpack('>I', message[4:8])[0], len(message) - 8)
            bodies.append(json.loads(message[8:]))
        self.assertEqual([(b['ack'], b['status']) for b in bodies], [('k1', 'applied'), ('k2', 'rejected'), ('k3', 'rejected')])
        self.assertIn('changed in Blender since the app saw it', bodies[1]['detail'])
        self.assertEqual(self.scene.cube['cw_amount'], 0.2, 'ack 없는 실시간 값도 적용되지만 답은 없다')

    def test_refused_live_value_is_reported_once_in_the_console(self):
        """2026-11-06 real-app: a refused live value (no ack) vanished silently and the app kept saying "sending"."""
        import contextlib
        import io
        sender = self.bb.PictureSender()
        sender.index = self.index
        bad = {'v': 1, 'set': {'path': '/Cube.001', 'par': 'cw_amount', 'value': float('inf')}}
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            self.assertEqual(sender.run(bad)[0], False)
            sender.run(bad)  # 5 s 안에 같은 값이 또 와도 줄은 한 번
        self.assertEqual(out.getvalue().count('refused'), 1)
        self.assertIn('/Cube.001', out.getvalue())

    def test_waiting_for_the_app_still_asks_blender_to_redraw(self):
        """2026-11-06 real-app: connecting happens inside the draw handler; an idle Blender never redrew, so it never reconnected."""
        import types
        tagged = []
        area = types.SimpleNamespace(type='VIEW_3D', tag_redraw=lambda: tagged.append(1))
        window = types.SimpleNamespace(screen=types.SimpleNamespace(areas=[area]))
        self.scene.bpy.context.window_manager = types.SimpleNamespace(windows=[window])
        clock = [100.0]
        self.bb.time = types.SimpleNamespace(monotonic=lambda: clock[0])
        sender = self.bb.PictureSender()
        sender.keep_drawing()
        self.assertEqual(len(tagged), 1, '연결 전에도 다시 그리기를 요청해야 한다')
        sender.keep_drawing()
        self.assertEqual(len(tagged), 1, '1초 안에는 또 요청하지 않는다')
        clock[0] += 1.1
        sender.keep_drawing()
        self.assertEqual(len(tagged), 2)
        sender.failed = True  # 그림 그리기가 방금 실패해 쉬는 중
        clock[0] += 0.2
        sender.keep_drawing()
        self.assertEqual(len(tagged), 2, '쉬는 동안(0.5초)은 요청하지 않는다')
        clock[0] += 1.0
        sender.keep_drawing()
        self.assertEqual(len(tagged), 3, 'PK-02: 쉬는 시간이 지나면 다시 요청한다(예전엔 Blender를 다시 켤 때까지 영영 멈춤)')


class Picture(Base):
    """실제 Blender에서 draw_view3d의 인자 수가 버전마다 달랐다(2026-11-06: 위치 인자 6개만 받음 → 그림이 꺼졌다).
    가짜 GPU가 진짜처럼 엄격해서, 세 모양(예전 7개 / 새 6개 / 6개+이름 인자) 모두에서 그림이 나가야 한다."""

    def frames_after_capture(self, form):
        import socket
        self.scene.draw_form = form
        self.scene.draws = 0
        sender = self.bb.PictureSender()
        app, theirs = socket.socketpair()
        self.addCleanup(app.close)
        theirs.setblocking(False)  # 진짜처럼: 느린 받는 쪽을 기다리지 않는다
        sender.sock, sender.connected = theirs, True
        sender.draw()
        sender.draw_form_seen = getattr(sender, 'draw_form', None)
        return sender, app

    def test_picture_is_sent_for_every_known_draw_view3d_form(self):
        for form in ('old', 'new', 'kw'):
            with self.subTest(form=form):
                sender, app = self.frames_after_capture(form)
                self.assertFalse(sender.failed, '그림이 스스로 꺼짐: ' + form)
                self.assertEqual(self.scene.draws, 1)
                app.settimeout(1)
                self.assertEqual(app.recv(4), b'CWR1')
                # 다음 장도 같은 모양으로 한 번에 나간다(첫 성공한 모양을 기억)
                app.settimeout(1)
                sender.pending = b''
                sender.last = 0.0
                sender.draw()
                self.assertEqual(self.scene.draws, 2)
                self.assertFalse(sender.failed)

    def test_unknown_signature_pauses_picture_and_is_reported(self):
        sender, _ = self.frames_after_capture('nothing-matches')
        self.assertTrue(sender.failed, '실패 직후는 쉼')
        self.assertTrue(sender.connected, '연결은 그대로')

    def test_picture_comes_back_by_itself_after_failures_during_a_build(self):
        """PK-02 / DEF-02: MCP 짓기 중(장면을 지우고 새로 만듦·렌더 엔진·셰이딩 바꿈) 그리기가 몇 번 실패해도,
        Blender를 다시 켜지 않고 같은 연결에서 새 장이 다시 나간다. 앞뒤 장 번호(framesSent)로 확인."""
        import types
        clock = [1000.0]
        self.bb.time = types.SimpleNamespace(monotonic=lambda: clock[0], sleep=lambda s: None)
        sender, app = self.frames_after_capture('new')
        app.setblocking(False)
        before = sender.frames_sent
        self.assertEqual(before, 1)
        session = sender.session
        self.scene.draw_form = 'nothing-matches'  # 짓는 동안: 그리기가 계속 실패
        for _ in range(8):
            clock[0] += 0.7
            sender.pending, sender.last = b'', 0.0
            sender.draw()
        self.assertGreater(sender.draw_breaker.total, 1, '쉬었다가 다시 해 봄')
        self.assertEqual(sender.frames_sent, before, '실패 중에는 장이 안 나감')
        self.scene.draw_form = 'new'  # 짓기 끝
        for _ in range(12):
            clock[0] += 0.5
            sender.pending, sender.last = b'', 0.0
            sender.draw()
            if sender.frames_sent > before:
                break
        self.assertGreater(sender.frames_sent, before, '스스로 다시 나옴')
        self.assertEqual(sender.session, session, '같은 연결(다시 붙지 않음)')
        self.assertFalse(sender.failed)
        self.assertEqual(sender.draw_breaker.recovered, 1)

    def test_scene_made_again_frees_old_offscreens_and_resends_structure(self):
        sender, _ = self.frames_after_capture('new')
        first = sender.offscreen
        self.assertIsNotNone(first)
        sender.next_structure, sender.last_structure = 99.0, b'old'
        import types
        self.scene.bpy.context.scene = types.SimpleNamespace(name='CW_Tree', objects=self.scene.objects)
        sender.pending, sender.last = b'', 0.0
        sender.draw()
        self.assertEqual(sender.scene_changes, 1)
        self.assertIsNone(sender.last_structure, '새 장면의 구조를 다시 보냄')
        self.assertIsNot(sender.offscreen, first, '옛 장면의 offscreen을 다시 쓰지 않음')

    def test_picture_reset_and_status_commands_answer_with_data(self):
        import types
        clock = [1000.0]
        self.bb.time = types.SimpleNamespace(monotonic=lambda: clock[0], sleep=lambda s: None)
        sender, app = self.frames_after_capture('nothing-matches')
        app.setblocking(False)
        self.assertTrue(sender.failed)
        for i, what in enumerate(('status', 'reset', 'reset')):
            command = {'v': 1, 'ack': 'p%d' % i, 'picture': what}
            sender.answer(command, *sender.run(command))
        bodies = [json.loads(m[8:]) for m in sender.acks]
        self.assertEqual([b['status'] for b in bodies], ['applied'] * 3)
        st = bodies[0]['data']
        self.assertTrue(st['picture']['paused'])
        self.assertIn('unknown form', st['picture']['error'], '정확한 이유')
        self.assertEqual(set(st) >= {'session', 'connected', 'framesSent', 'framesDrawn', 'scene', 'timer', 'structure', 'timerIdle', 'fileLoads'}, True)
        self.assertFalse(bodies[1]['data']['picture']['paused'], 'reset 뒤 바로 다시 해 봄')
        self.assertEqual(bodies[1]['data']['picture']['fails'], bodies[2]['data']['picture']['fails'], '여러 번 해도 같음(idempotent)')
        # 검토 2026-11-09: reset이 실제로 새 장을 내보내는지(쉬는 시간이 아직 남은 같은 순간에 — reset이 없으면 그리지 않음)
        self.scene.draw_form = 'new'
        sender.failed = True  # 방금 또 실패해 쉬는 중
        sender.pending = b''
        sender.draw()
        self.assertEqual(sender.frames_sent, 0, 'reset 없이는 쉬는 동안 안 그림')
        command = {'v': 1, 'ack': 'p9', 'picture': 'reset'}
        sender.answer(command, *sender.run(command))
        sender.pending = b''
        sender.draw()
        self.assertEqual(sender.frames_sent, 1, 'reset 바로 뒤 같은 순간에 새 장이 나감')
        command = {'v': 1, 'ack': 'p10', 'picture': 'status'}
        sender.answer(command, *sender.run(command))
        self.assertEqual(json.loads(sender.acks[-1][8:])['data']['framesSent'], 1, 'status가 그 새 장을 셈')

    def test_an_offscreen_that_cannot_be_freed_never_stops_the_timer_or_the_pause(self):
        """검토 2026-11-09: free_timer_offscreen의 .free()에 try가 없었고, reset/status는 attempt()로 감싸지 않았다 — Bridge.tick
        (bpy.app.timers) 안에서 예외가 나면 Blender가 타이머를 지워 값·그림·명령·구조가 모두 멈춘다."""
        import socket
        import types
        import contextlib
        import io
        clock = [1000.0]
        self.bb.time = types.SimpleNamespace(monotonic=lambda: clock[0], sleep=lambda s: None)
        bridge = self.bb.Bridge()
        self.addCleanup(bridge.close)
        app, theirs = socket.socketpair()
        self.addCleanup(app.close)
        theirs.setblocking(False)
        sender = self.bb.PictureSender()
        sender.sock, sender.connected = theirs, True
        bridge.picture = sender
        sender.draw()  # one good picture: both kinds of offscreen exist after the timer path too
        sender.timer_offscreen = self.bb.sys.modules['gpu'].types.GPUOffScreen(8, 8)
        self.scene.free_raises = True
        body = json.dumps({'v': 1, 'ack': 'r1', 'picture': 'reset'}).encode()
        app.sendall(b'CWC1' + struct.pack('>I', len(body)) + body)
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            interval = bridge.tick()
        self.assertIsNotNone(interval, '타이머가 계속(None·예외면 Blender가 지움)')
        app.setblocking(False)
        data = b''
        for _ in range(2000):  # the 2 MB picture goes out first (socket buffer is smaller), then the answer
            sender.ready(clock[0])
            try:
                data += app.recv(1 << 22)
            except BlockingIOError:
                pass
            if b'CWK1' in data and not sender.pending:
                break
        at = data.index(b'CWK1')
        size = struct.unpack('>I', data[at + 4:at + 8])[0]
        self.assertEqual(json.loads(data[at + 8:at + 8 + size])['status'], 'applied')
        self.assertIsNone(sender.timer_offscreen)
        # 그리기가 실패하고 offscreen 풀기도 예외일 때: 쉬기는 먼저 걸리고, 쉬는 동안은 다시 그리지 않음
        self.scene.draw_form = 'nothing-matches'
        sender.last, sender.pending = 0.0, b''
        sender.offscreen = self.bb.sys.modules['gpu'].types.GPUOffScreen(8, 8)  # reset freed it; a stale one to free
        with contextlib.redirect_stdout(out):
            sender.draw()
        self.assertTrue(sender.failed, '쉬는 중')
        draws = self.scene.draws
        with contextlib.redirect_stdout(out):
            for _ in range(5):
                sender.last, sender.pending = 0.0, b''
                sender.draw()
        self.assertEqual(self.scene.draws, draws, '쉬는 동안 매번 다시 예외를 내지 않음')
        self.assertEqual(out.getvalue().count('picture paused'), 1)
        # 타이머 길도 같음
        sender2, _ = self._hidden_window_sender()
        sender2.timer_offscreen = sender2.offscreen = None
        sender2.capture = lambda **k: (_ for _ in ()).throw(TypeError('boom'))
        sender2.timer_offscreen = self.bb.sys.modules['gpu'].types.GPUOffScreen(8, 8)
        with contextlib.redirect_stdout(out):
            sender2.capture_from_timer(2000.0)
        self.assertTrue(sender2.timer_breaker.paused(2000.1))
        self.assertIsNone(sender2.timer_offscreen)

    def test_tick_survives_any_exception_in_the_picture_work(self):
        import contextlib
        import io
        bridge = self.bb.Bridge()
        self.addCleanup(bridge.close)
        sender = self.bb.PictureSender()
        sender.read_commands = lambda: (_ for _ in ()).throw(RuntimeError('unexpected'))
        bridge.picture = sender
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            self.assertIsNotNone(bridge.tick())
            self.assertIsNotNone(bridge.tick())
        self.assertEqual(out.getvalue().count('keeps running'), 1, '연달아 실패하는 동안 한 줄')

    def _hidden_window_sender(self):
        """덮이거나 최소화된 Blender 창: 그리기 처리기는 안 돌지만 타이머는 돈다. 3D 뷰가 하나 있는 창을 가짜로 만든다."""
        import socket
        import types
        region = types.SimpleNamespace(type='WINDOW', width=960, height=540)
        area = types.SimpleNamespace(type='VIEW_3D', regions=[region], spaces=types.SimpleNamespace(active=types.SimpleNamespace(region_3d=object())))
        window = types.SimpleNamespace(screen=types.SimpleNamespace(areas=[area]))
        self.scene.bpy.context.window_manager = types.SimpleNamespace(windows=[window])
        self.scene.draw_form = 'new'
        self.scene.draws = 0
        sender = self.bb.PictureSender()
        app, theirs = socket.socketpair()
        self.addCleanup(app.close)
        theirs.setblocking(False)
        sender.sock, sender.connected = theirs, True
        return sender, app

    def test_picture_keeps_flowing_when_the_window_is_hidden(self):
        """2026-11-06 real-app: Blender 창이 가려지면 그림이 끊기고 앞으로 가져오면 다시 나왔다(그리기 처리기가 안 돎)."""
        sender, app = self._hidden_window_sender()
        sender.capture_from_timer(100.0)
        self.assertEqual(self.scene.draws, 1, '창이 안 그려져도 타이머가 3D 뷰를 그려 보낸다')
        app.settimeout(1)
        self.assertEqual(app.recv(4), b'CWR1')
        self.assertFalse(sender.timer_failed)

    def test_timer_does_not_double_draw_while_blender_draws_normally(self):
        sender, _ = self._hidden_window_sender()
        sender.last = sender.last_handler = self.bb.time.monotonic()  # 방금 그리기 처리기가 한 장 보냈다
        sender.capture_from_timer(self.bb.time.monotonic())
        self.assertEqual(self.scene.draws, 0)

    def test_timer_failure_is_reported_once_and_only_switches_the_timer_path_off(self):
        import contextlib
        import io
        sender, _ = self._hidden_window_sender()
        self.scene.draw_form = 'nothing-matches'  # 그리기가 계속 실패
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            sender.draw()  # 정상 경로는 자기 실패 처리(그림 꺼짐)
        self.assertTrue(sender.failed)
        sender2, _ = self._hidden_window_sender()
        self.scene.draw_form = 'nothing-matches'
        sender2.timer_failed = False
        sender2.capture = lambda **k: (_ for _ in ()).throw(TypeError('boom'))
        with contextlib.redirect_stdout(out):
            sender2.capture_from_timer(500.0)
            sender2.capture_from_timer(500.2)  # 쉬는 중: 다시 그리지 않음
            sender2.capture_from_timer(502.0)  # 0.5초 지남: 다시 해 봄 → 또 실패(1초 쉼)
        self.assertTrue(sender2.timer_breaker.paused(502.1))
        self.assertEqual(sender2.timer_breaker.fails, 2)
        self.assertIn('boom', sender2.timer_breaker.report(502.1)['error'], '정확한 이유가 남는다')
        self.assertEqual(out.getvalue().count('drawing from the timer paused'), 1, '한 번 연달아 실패하는 동안 콘솔 줄은 한 번')
        self.assertIsNotNone(sender2.sock, 'PK-02: 그리기 실패가 연결을 끊지 않는다(예전엔 끊고 MCP도 멈춤)')

    def test_structure_is_not_starved_while_the_picture_streams(self):
        """2026-11-07 real-app: 그림이 계속 나가면 소켓이 거의 늘 차 있어 구조(=앱이 보는 값)가 멈췄다.
        실행 취소가 Blender에 적용됐는데 앱은 옛 값을 보였다. 남은 그림 조각 뒤에 구조를 이어 붙여 보낸다(틀 유지)."""
        class SlowSocket:  # 진짜 느린 받는 쪽처럼: 한 번에 조금만 나감
            def __init__(self):
                self.out = b''
            def send(self, data):
                self.out += data[:5]
                return min(5, len(data))
            def close(self):
                pass
        sender = self.bb.PictureSender()
        sender.sock, sender.connected = SlowSocket(), True
        picture = b'CWR1' + struct.pack('>I', 8) + b'\x00\x01\x00\x01rest'
        sender.pending = picture
        sender.send_structure(100.0)
        for _ in range(10000):
            if not sender.pending:
                break
            sender.ready(101.0)
        data = sender.sock.out
        self.assertTrue(data.startswith(picture), '먼저 기다리던 그림이 먼저')
        rest = data[len(picture):]
        self.assertEqual(rest[:4], b'CWS1', '구조가 그림이 다 나가기를 기다리지 않고 바로 뒤에 줄 섬')
        size = struct.unpack('>I', rest[4:8])[0]
        self.assertEqual(json.loads(rest[8:8 + size])['root'], self.root)

    def test_timer_path_has_its_own_offscreen(self):
        """real-app 2026-11-07: 타이머에서 처음 쓴 offscreen은 그 뒤 정상 그리기에서도 계속 까맸다 → 따로 쓴다."""
        sender, _ = self._hidden_window_sender()
        sender.capture_from_timer(100.0)
        self.assertIsNotNone(sender.timer_offscreen)
        self.assertIsNone(sender.offscreen, '정상 그리기의 offscreen은 타이머가 건드리지 않음')
        sender.pending, sender.last = b'', 0.0
        sender.draw()
        self.assertIsNotNone(sender.offscreen)
        self.assertIsNot(sender.offscreen, sender.timer_offscreen)

    def test_black_timer_pictures_are_not_sent_and_switch_the_timer_path_off(self):
        import contextlib
        import io
        sender, app = self._hidden_window_sender()
        app.setblocking(False)
        self.scene.black = True
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            for i in range(5):
                sender.last = 0.0
                sender.capture_from_timer(100.0 + i)
        self.assertTrue(sender.timer_failed)
        self.assertEqual(out.getvalue().count('drawing from the timer gives an empty picture'), 1)
        with self.assertRaises(BlockingIOError):
            app.recv(4)  # 까만 장은 하나도 안 나감
        self.scene.black = False
        sender.last = 0.0
        sender.draw()  # 정상 그리기는 그대로
        app.settimeout(1)
        self.assertEqual(app.recv(4), b'CWR1')

    def test_timer_path_runs_at_full_rate_while_hidden(self):
        """real-app 2026-11-07: 최소화했을 때 초당 3장 — 타이머가 자기 그림 뒤에도 0.3초씩 쉬었다."""
        import types
        clock = [1000.0]
        self.bb.time = types.SimpleNamespace(monotonic=lambda: clock[0], sleep=lambda s: None)
        sender, app = self._hidden_window_sender()
        app.setblocking(False)
        for _ in range(15):  # 1초 동안 틱(약 1/15초 간격)
            clock[0] += 1.0 / 15 + 0.001
            sender.pending = b''
            sender.capture_from_timer(clock[0])
        self.assertGreaterEqual(self.scene.draws, 14, '가려진 동안에도 초당 약 15장')


class Tick(Base):
    """Q-15: 값이 계속 들어오는 동안은 10ms마다 확인(50ms 대신), 조용해지면 1초 뒤 50ms로. 화면 다시 그리기 요청은 50ms 그대로."""

    def setUp(self):
        super().setUp()
        import socket
        import types
        self.clock = [100.0]
        self.bb.time = types.SimpleNamespace(monotonic=lambda: self.clock[0], sleep=lambda s: None)
        self.bridge = self.bb.Bridge()
        self.addCleanup(self.bridge.close)
        self.app, theirs = socket.socketpair()
        self.addCleanup(self.app.close)
        theirs.setblocking(False)
        sender = self.bb.PictureSender()
        sender.sock, sender.connected, sender.index = theirs, True, self.index
        self.redraws = []
        sender.keep_drawing = lambda: self.redraws.append(self.clock[0])
        sender.send_structure = lambda now: None
        self.bridge.picture = sender

    def send(self, value):
        body = json.dumps({'v': 1, 'set': {'path': '/Cube.001', 'par': 'cw_amount', 'value': value}}).encode()
        self.app.sendall(b'CWC1' + struct.pack('>I', len(body)) + body)

    def test_tick_asks_the_picture_to_draw_from_the_timer(self):
        """창이 가려져도 그림이 가도록, 틱마다 타이머 그리기를 부른다(안 부르면 가려진 창에서 그림이 끊긴다)."""
        calls = []
        self.bridge.picture.capture_from_timer = lambda now: calls.append(now)
        self.bridge.tick()
        self.assertEqual(len(calls), 1)

    def test_fast_while_values_flow_then_back_to_slow(self):
        self.assertEqual(self.bridge.tick(), self.bb.TICK_SECONDS, '아무것도 안 오면 50ms')
        self.send(0.4)
        self.clock[0] += 0.01
        self.assertEqual(self.bridge.tick(), self.bb.FAST_TICK_SECONDS, '값이 오면 10ms')
        self.assertEqual(self.scene.cube['cw_amount'], 0.4)
        for i in range(9):  # 90ms 동안 10ms마다: 값은 매번 받되 다시 그리기 요청은 50ms마다만
            self.clock[0] += 0.01
            self.send(0.41 + i / 100)
            self.assertEqual(self.bridge.tick(), self.bb.FAST_TICK_SECONDS)
        self.assertAlmostEqual(self.scene.cube['cw_amount'], 0.49)
        self.assertEqual(len(self.redraws), 3, str(self.redraws))  # 100.0 · 100.05 · 100.10 근처
        self.clock[0] += 0.5
        self.assertEqual(self.bridge.tick(), self.bb.FAST_TICK_SECONDS, '조용한 지 1초 전까지는 빠르게')
        self.clock[0] += 0.6
        self.assertEqual(self.bridge.tick(), self.bb.TICK_SECONDS, '1초 조용하면 50ms로')

class Pixels(Base):
    def test_float_pixels_convert_fast_and_exactly(self):
        """real-app 2026-11-07: 초당 3장 — 실수 픽셀을 파이썬 한 값씩 바꾸느라 한 장에 약 0.3초."""
        import array
        import time as real_time
        n = 480 * 312
        floats = array.array('f', [((i % 256) / 255.0) if i % 4 != 3 else 1.0 for i in range(n * 4)])
        floats[0], floats[1] = -0.5, 2.0  # 범위 밖은 잘라냄
        start = real_time.perf_counter()
        out = self.bb.rgba_bytes(floats, n)
        took = real_time.perf_counter() - start
        self.assertEqual(len(out), n * 4)
        self.assertEqual(out[0], 0)
        self.assertEqual(out[1], 255)
        self.assertEqual(out[2], 2)
        self.assertEqual(out[3], 255)
        self.assertEqual(out[4 * 10 + 1], (4 * 10 + 1) % 256)
        # 속도는 이 기계에서 의미 있게 못 잰다(한 값씩도 빠름) — real-app에서 초당 3장 → 10장으로 확인(2026-11-07).
        expected = bytes(min(255, max(0, int(v * 255.0 + 0.5))) for v in floats)  # 예전 방법과 같은 결과
        self.assertEqual(out, expected)
        del took


def _file_objects(bb_scene, probe=None, value=0.7):
    """A different .blend: a 'Suzanne' mesh (+ optionally an object named CW_Probe, ours or someone else's)."""
    from fake_bpy import Object
    objs = [Object('Suzanne', 'MESH', data='MESHDATA:Suzanne')]
    if probe is not None:
        p = Object('CW_Probe', 'MESH', data='MESHDATA:Probe')
        if probe == 'ours':
            p['cw_bridge'], p['cw_amount'] = 'CONNECT-001', value
        objs.append(p)
    return objs


class FileOpen(Base):
    """PK-02: File > Open / File > New while the bridge runs. Real Blender (source read 2026-11-09) removes non-persistent
    timers and load handlers and clears driver_namespace before load_post; fake_bpy.Scene.open_file does the same."""

    def setUp(self):
        super().setUp()
        import socket
        self.bb.start_interactive()
        self.bridge = self.scene.bpy.app.driver_namespace['cw_bridge']
        self.addCleanup(self.bridge.close)
        self.app, theirs = socket.socketpair()
        self.addCleanup(self.app.close)
        theirs.setblocking(False)
        self.app.setblocking(False)
        sender = self.bridge.picture
        sender.sock, sender.connected, sender.session = theirs, True, 1

    def ack(self, command):
        body = json.dumps(dict(command, v=1)).encode()
        self.app.sendall(b'CWC1' + struct.pack('>I', len(body)) + body)
        self.bridge.picture.read_commands()
        data = self.read_all()
        for kind, body in data:
            if kind == b'CWK1' and body.get('ack') == command.get('ack'):
                return body
        self.fail('no answer to %r in %r' % (command, data))

    def read_all(self):
        buf = b''
        while True:
            try:
                chunk = self.app.recv(1 << 20)
            except BlockingIOError:
                break
            if not chunk:
                break
            buf += chunk
        out = []
        while len(buf) >= 8:
            size = struct.unpack('>I', buf[4:8])[0]
            kind, body = buf[:4], buf[8:8 + size]
            buf = buf[8 + size:]
            out.append((kind, json.loads(body) if kind in (b'CWK1', b'CWS1') else body))
        return out

    def test_saved_file_gets_no_object_by_itself_and_the_bridge_keeps_its_port_timer_and_connection(self):
        before_objects = None
        self.scene.open_file('C:/work/my-piece.blend', objects=_file_objects(self.scene))
        before_objects = sorted(self.scene.bpy.data.objects.keys())
        self.assertEqual(self.bridge.probe, 'absent')
        self.assertEqual(before_objects, ['Suzanne'], '사람이 연 저장 파일에는 물체를 저절로 넣지 않음')
        self.assertIs(self.scene.bpy.app.driver_namespace['cw_bridge'], self.bridge)
        self.assertTrue(any(getattr(t[0], '__self__', None) is self.bridge and t[2] for t in self.scene.timers), 'persistent 타이머 그대로')
        self.assertEqual(len(self.scene.bpy.app.handlers.load_post), 1)
        self.assertEqual(self.bridge.picture.session, 1, '같은 연결(다시 붙지 않음)')
        inspect = self.bb.handle_packet(json.dumps({'requestId': 'a', 'action': 'inspect'}).encode())
        self.assertFalse(inspect['ok'])
        self.assertIn('saved file', inspect['error'], '왜 없는지 정확히')
        self.assertEqual(sorted(self.scene.bpy.data.objects.keys()), ['Suzanne'], '보기(inspect)만으로는 안 만듦')
        applied = {}
        made = self.bb.handle_packet(json.dumps({'requestId': 'b', 'action': 'set', 'value': 0.25}).encode(), applied)
        self.assertTrue(made['ok'], made)
        self.assertEqual(sorted(self.scene.bpy.data.objects.keys()), ['CW_Probe', 'Suzanne'], '앱이 값을 보낼 때만 만듦')
        bad = self.bb.handle_packet(json.dumps({'requestId': 'c', 'action': 'set', 'value': 2}).encode())
        self.assertFalse(bad['ok'])

    def test_new_file_gets_the_probe_again_and_ours_is_reused_without_a_spurious_push(self):
        self.scene.open_file('', objects=[])
        self.assertEqual(self.bridge.probe, 'made')
        self.assertIn('CW_Probe', self.scene.bpy.data.objects)
        self.scene.open_file('C:/work/saved-with-probe.blend', objects=_file_objects(self.scene, probe='ours', value=0.7))
        self.assertEqual(self.bridge.probe, 'reused')
        self.assertEqual(self.bridge.last_known, 0.7, '그 파일의 값을 알고 시작 — 앱으로 "바뀜"을 잘못 보내지 않음')
        self.assertEqual(self.scene.bpy.data.objects['CW_Probe']['cw_amount'], 0.7, '값을 바꾸지 않음')

    def test_a_foreign_cw_probe_in_the_new_file_is_left_alone_and_pictures_go_on(self):
        self.scene.open_file('C:/work/foreign.blend', objects=_file_objects(self.scene, probe='foreign'))
        self.assertEqual(self.bridge.probe, 'foreign')
        self.assertNotIn('cw_amount', self.scene.bpy.data.objects['CW_Probe'])
        self.assertIsNotNone(self.bridge.tick(), '다리는 계속(예전에는 시작 때 이런 물체가 있으면 다리 전체가 멈춤)')
        reply = self.bb.handle_packet(json.dumps({'requestId': 'x', 'action': 'set', 'value': 0.5}).encode())
        self.assertFalse(reply['ok'])
        self.assertNotIn('cw_amount', self.scene.bpy.data.objects['CW_Probe'], '남의 물체는 건드리지 않음')

    def test_commands_naming_the_old_file_are_refused_until_the_new_structure_is_built(self):
        sender = self.bridge.picture
        sender.send_structure(100.0)
        self.read_all()
        self.assertIn('/Cube.001', sender.index)
        old_cube = self.scene.cube
        same_name = __import__('fake_bpy').Object('Cube.001', 'MESH', data='MESHDATA:Other')
        same_name['cw_amount'] = 0.3
        self.scene.open_file('C:/work/other.blend', objects=[same_name])
        self.assertEqual(sender.index, {}, '옛 파일의 경로 목록을 버림')
        for i, command in enumerate(({'set': {'path': '/Cube.001', 'par': 'cw_amount', 'value': 0.9, 'expect': 0.3}},
                                     {'plug': {'id': 'p1', 'target': 'Cube.001', 'ops': []}}, {'unbranch': 'v1'})):
            answer = self.ack(dict(command, ack='k%d' % i))
            self.assertEqual(answer['status'], 'rejected')
            self.assertIn('opened another file', answer['detail'])
        self.assertEqual(same_name['cw_amount'], 0.3, '같은 이름의 새 파일 물체에 옛 값이 들어가지 않음')
        self.assertEqual(old_cube['cw_amount'], 0.3)
        sender.send_structure(200.0)
        structures = [b for k, b in self.read_all() if k == b'CWS1']
        self.assertEqual([o['name'] for o in structures[-1]['ops'] if o['family'] == 'OBJ'], ['Cube.001'], '새 파일의 구조를 바로 보냄')
        self.assertEqual(self.ack({'ack': 'k9', 'set': {'path': '/Cube.001', 'par': 'cw_amount', 'value': 0.9, 'expect': 0.3}})['status'], 'applied')
        self.assertEqual(same_name['cw_amount'], 0.9, '새 구조를 본 뒤에는 정상')

    def test_status_names_the_file_and_counts_file_opens(self):
        self.scene.open_file('C:\\work\\folder\\piece.blend', objects=[])
        st = self.ack({'ack': 's1', 'picture': 'status'})['data']
        self.assertEqual((st['file'], st['fileLoads'], st['session']), ('piece.blend', 1, 1), '폴더 경로는 보내지 않음')

    def test_closing_removes_the_persistent_handler(self):
        self.assertEqual(len(self.scene.bpy.app.handlers.load_post), 1)
        self.bridge.close()
        self.assertEqual(self.scene.bpy.app.handlers.load_post, [], '닫힌 다리의 처리기가 남아 쌓이지 않음')
        self.assertIsNone(self.bridge.tick(), '타이머도 스스로 멈춤')
        self.scene.open_file('', objects=[])  # 닫힌 뒤 파일을 열어도 아무것도 하지 않음
        self.assertNotIn('cw_bridge', self.scene.bpy.app.driver_namespace)


class Repeated(Base):
    """§16.1-6: 30번 다시 연결 / 30번 다리 다시 시작에서 소켓·그리기 처리기·offscreen·타이머·처리기가 새지 않고,
    장 번호가 연결마다 새로 시작해 단조 증가하는지. 진짜 TCP(루프백 듣는 소켓 = 앱 자리)."""

    def fds(self):
        import os
        return len(os.listdir('/proc/self/fd')) if os.path.isdir('/proc/self/fd') else None

    def test_thirty_reconnects_leak_nothing_and_frame_numbers_restart_per_connection(self):
        import select
        import socket
        import types
        clock = [1000.0]
        self.bb.time = types.SimpleNamespace(monotonic=lambda: clock[0], sleep=lambda s: None)
        server = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        server.bind(('127.0.0.1', 0))
        server.listen(4)
        self.addCleanup(server.close)
        self.bb.PICTURE_PORT = server.getsockname()[1]
        sender = self.bb.PictureSender()
        sender.install()
        self.addCleanup(sender.close)
        baseline = None
        sessions, last_status = [], None

        def pump(conn, buf, want, steps=400):
            """Run Blender (draw + timer work) and read what arrives until want(messages) or steps run out."""
            messages = []
            for _ in range(steps):
                clock[0] += 0.07
                sender.draw()
                sender.read_commands()
                sender.ready(clock[0])
                if conn is not None:
                    r, _, _ = select.select([conn], [], [], 0.002)
                    if r:
                        chunk = conn.recv(1 << 22)
                        if not chunk:
                            break
                        buf += chunk
                        while len(buf) >= 8 and len(buf) >= 8 + struct.unpack('>I', buf[4:8])[0]:
                            size = struct.unpack('>I', buf[4:8])[0]
                            messages.append((buf[:4], buf[8:8 + size]))
                            buf = buf[8 + size:]
                if want(messages):
                    return messages, buf
            self.fail('timed out waiting; got %r' % [m[0] for m in messages])

        def ask_status(conn, buf, ack):
            body = json.dumps({'v': 1, 'ack': ack, 'picture': 'status'}).encode()
            conn.sendall(b'CWC1' + struct.pack('>I', len(body)) + body)
            messages, buf = pump(conn, buf, lambda ms: any(k == b'CWK1' for k, _ in ms))
            frames = sum(1 for k, _ in messages if k == b'CWR1')
            st = next(json.loads(b)['data'] for k, b in messages if k == b'CWK1')
            return st, frames, buf

        for cycle in range(30):
            # the bridge connects by itself (non-blocking connect from the draw handler)
            conn = None
            for _ in range(200):
                clock[0] += 0.07
                sender.draw()
                r, _, _ = select.select([server], [], [], 0.002)
                if r:
                    conn, _ = server.accept()
                    break
            self.assertIsNotNone(conn, 'cycle %d: did not reconnect' % cycle)
            conn.setblocking(False)
            _, buf = pump(conn, b'', lambda ms: sum(1 for k, _ in ms if k == b'CWR1') >= 2)
            st1, more1, buf = ask_status(conn, buf, 'a%d' % cycle)
            st2, more2, buf = ask_status(conn, buf, 'b%d' % cycle)
            sessions.append(st1['session'])
            self.assertTrue(st1['connected'])
            self.assertLess(st1['framesSent'], st2['framesSent'], 'cycle %d: frame number increases within a connection' % cycle)
            self.assertLessEqual(st1['framesSent'], 2 + more1 + 1, 'cycle %d: frame number starts again for a new connection (not cumulative)' % cycle)
            if last_status is not None:
                self.assertLess(st1['framesSent'], last_status['framesSent'] + 40)
            last_status = st2
            conn.close()  # the app went away (restart): the bridge must notice and drop, then connect again
            for _ in range(20):
                clock[0] += 0.07
                sender.read_commands()
                if not sender.connected:
                    break
            self.assertFalse(sender.connected, 'cycle %d: closed connection noticed' % cycle)
            if cycle == 0:
                baseline = (self.fds(), len(self.scene.handlers), self.scene.offscreens_alive, len(self.scene.timers))
        self.assertEqual(sessions, list(range(1, 31)), 'one new session per reconnect, never skipped or reused')
        self.assertEqual((self.fds(), len(self.scene.handlers), self.scene.offscreens_alive, len(self.scene.timers)), baseline,
                         'open files/sockets · draw handlers · GPU offscreens · timers after 30 reconnects')
        self.assertLessEqual(self.scene.offscreens_alive, 2)
        self.assertEqual(len(self.scene.handlers), 1)

    def test_thirty_bridge_restarts_release_the_port_and_leave_no_handlers(self):
        import types
        exits = []  # atexit._ncallbacks() never goes down in CPython (freed slots stay counted), so watch register/unregister
        self.bb.atexit = types.SimpleNamespace(register=exits.append, unregister=lambda f: exits.remove(f) if f in exits else None)
        before = (len(self.scene.handlers), len(self.scene.bpy.app.handlers.load_post), self.fds())
        for i in range(30):
            self.bb.start_interactive()  # binds UDP 7402: fails with "address in use" if the last one did not release it
            bridge = self.scene.bpy.app.driver_namespace.pop('cw_bridge')
            self.assertEqual((len(self.scene.handlers), len(exits)), (before[0] + 1, 1))
            bridge.close()
            self.assertIsNone(bridge.tick(), 'its timer stops')
        self.assertEqual((len(self.scene.handlers), len(self.scene.bpy.app.handlers.load_post), self.fds()), before,
                         'draw handlers · load handlers · open sockets after 30 restarts')
        self.assertEqual(exits, [], 'no exit callback left behind (each kept the old bridge alive before)')


class Minimized(Base):
    """§16.1-7: a minimized Blender window (0 px 3D view) used to give no reason at all ("cause unknown"); now status says so."""

    def test_zero_size_3d_view_is_named_in_status_and_cleared_when_it_draws_again(self):
        import socket
        import types
        region = types.SimpleNamespace(type='WINDOW', width=0, height=0)
        area = types.SimpleNamespace(type='VIEW_3D', regions=[region], spaces=types.SimpleNamespace(active=types.SimpleNamespace(region_3d=object())))
        self.scene.bpy.context.window_manager = types.SimpleNamespace(windows=[types.SimpleNamespace(screen=types.SimpleNamespace(areas=[area]))])
        self.scene.bpy.context.region = region
        sender = self.bb.PictureSender()
        app, theirs = socket.socketpair()
        self.addCleanup(app.close)
        theirs.setblocking(False)
        sender.sock, sender.connected = theirs, True
        sender.capture_from_timer(100.0)
        st = sender.status(100.0)
        self.assertIn('minimized', st['timerIdle'])
        self.assertEqual(st['framesDrawn'], 0)
        region.width, region.height = 960, 540
        sender.last = 0.0
        sender.capture_from_timer(101.0)
        self.assertEqual(sender.status(101.0)['timerIdle'], '', '다시 그리면 이유를 지움')
        self.assertEqual(sender.frames_sent, 1)

    def test_no_3d_view_open_is_named(self):
        import socket
        import types
        self.scene.bpy.context.window_manager = types.SimpleNamespace(windows=[types.SimpleNamespace(screen=types.SimpleNamespace(areas=[types.SimpleNamespace(type='PROPERTIES')]))])
        sender = self.bb.PictureSender()
        app, theirs = socket.socketpair()
        self.addCleanup(app.close)
        sender.sock, sender.connected = theirs, True
        sender.capture_from_timer(100.0)
        self.assertIn('no 3D view', sender.status(100.0)['timerIdle'])


if __name__ == '__main__':
    unittest.main()
