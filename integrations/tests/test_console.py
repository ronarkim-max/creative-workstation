"""SCRIPT-CONSOLE-01 시험 — fake-sdk 등급(가짜 bpy 위의 진짜 blender_bridge.py · 진짜 cw_console.py).

1단계(읽기 전용 다리 기록): 콘솔이 깨진 Blender(print가 OSError(22) — 실기기 2026-11-09 원인)에서도 다리가 한 말이 앱이 읽는
기록({"log":{"since":n}} → CWK1 data)에 남는다 · 타이머가 죽어도 그리기 처리기가 기록 요청에 답한다(그 밖의 명령은 실행하지 않음).
2단계(스크립트 실행): 앱이 link-token으로 서명한 요청만 실행 · 출력·오류·값·길이 상한 · 시간 한도 · 멈추기 파일 · 다시 보내기 거절.
확인하지 못하는 것: 진짜 Blender의 주 스레드·bpy.ops 긴 호출 안의 시간 한도(real-app).
"""
import json
import os
import pathlib
import socket
import struct
import tempfile
import types
import unittest

import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
import cw_console  # noqa: E402
from fake_bpy import Scene, load_bridge  # noqa: E402

BRIDGE = pathlib.Path(__file__).resolve().parents[1] / 'blender_bridge.py'
TOKEN = 'ab' * 32


class Home:
    """가짜 사용자 폴더(~/Documents/Creative-Workstation/link-token)."""

    def __init__(self, token=TOKEN):
        self.dir = tempfile.TemporaryDirectory()
        self.path = self.dir.name
        folder = os.path.join(self.path, 'Documents', 'Creative-Workstation')
        os.makedirs(folder)
        if token:
            with open(os.path.join(folder, 'link-token'), 'w', encoding='ascii') as f:
                f.write(token)
        self.old = os.environ.get('HOME')
        os.environ['HOME'] = self.path

    def stop(self, value):
        with open(cw_console.stop_path(self.path), 'w', encoding='ascii') as f:
            f.write(value)

    def close(self):
        if self.old is None:
            os.environ.pop('HOME', None)
        else:
            os.environ['HOME'] = self.old
        self.dir.cleanup()


def signed(code, run_id='c0123456789abcdef', by='person', limit=5, token=TOKEN):
    return {'id': run_id, 'code': code, 'by': by, 'limit': limit, 'mac': cw_console.mac_of(token, run_id, by, limit, code)}


class ConsoleRunner(unittest.TestCase):
    def setUp(self):
        self.home = Home()
        self.addCleanup(self.home.close)
        self.lines = []
        self.c = cw_console.Console(lambda: {'answer': 41}, log=lambda level, text: self.lines.append((level, text)))

    def test_expression_value_output_and_kept_variables(self):
        ok, _, data = self.c.handle(signed('x = answer + 1\nprint("hi", x)', 'c00000001'))
        self.assertTrue(ok)
        self.assertEqual((data['result'], data['out'], data['err']), ('ok', 'hi 42\n', ''))
        ok, _, data = self.c.handle(signed('x * 2', 'c00000002'))
        self.assertEqual(data['value'], '84', '앞 실행의 변수가 남고 식이면 값을 돌려줌')
        self.assertEqual(data['by'], 'person')
        ok, _, data = self.c.handle(signed('y = 2\ny * 3', 'c0000000e'))
        self.assertEqual(data['value'], '6', '여러 줄이면 마지막 식의 값(파이썬 콘솔처럼)')
        ok, _, data = self.c.handle(signed('def f(:\n  pass', 'c0000000f'))
        self.assertEqual(data['result'], 'error')
        self.assertIn('SyntaxError', data['err'])

    def test_error_is_returned_as_traceback_not_raised(self):
        ok, _, data = self.c.handle(signed('1/0', 'c00000003'))
        self.assertTrue(ok, '실행은 됨(스크립트 안의 오류)')
        self.assertEqual(data['result'], 'error')
        self.assertIn('ZeroDivisionError', data['err'])
        self.assertEqual(self.lines[-1][0], 'error', '다리 기록에도 한 줄')

    def test_output_is_cut_at_the_limit_and_counted(self):
        ok, _, data = self.c.handle(signed('print("a" * 50000)', 'c00000004'))
        self.assertEqual(len(data['out']), cw_console.OUT_MAX)
        self.assertEqual(data['cut'], 50001 - cw_console.OUT_MAX)

    def test_time_limit_stops_an_endless_loop_even_through_except_exception(self):
        code = 'while True:\n    try:\n        pass\n    except Exception:\n        pass'
        ok, _, data = self.c.handle(signed(code, 'c00000005', limit=1))
        self.assertTrue(ok)
        self.assertEqual(data['result'], 'timeout')
        self.assertLess(data['ms'], 3000)
        ok, _, data = self.c.handle(signed('1 + 1', 'c00000006'))
        self.assertEqual(data['value'], '2', '시간 한도 뒤에도 콘솔이 계속 쓰임')

    def test_stop_file_with_that_id_stops_the_run(self):
        self.home.stop('c00000007')
        ok, _, data = self.c.handle(signed('while True: pass', 'c00000007', limit=30))
        self.assertEqual(data['result'], 'stopped')
        self.assertLess(data['ms'], 3000)

    def test_unsigned_wrong_token_and_tampered_code_are_refused_and_not_run(self):
        for bad in (dict(signed('ran = 1', 'c00000008'), mac='0' * 64),
                    signed('ran = 1', 'c00000009', token='cd' * 32),
                    dict(signed('pass', 'c0000000a'), code='ran = 1'),
                    dict(signed('ran = 1', 'c0000000b'), by='ai')):
            ok, detail, data = self.c.handle(bad)
            self.assertFalse(ok)
            self.assertIn('not signed', detail)
            self.assertIsNone(data)
        self.assertNotIn('ran', self.c.namespace or {}, '하나도 실행 안 됨')

    def test_replay_of_the_same_request_is_refused(self):
        req = signed('n = globals().get("n", 0) + 1', 'c0000000c')
        self.assertTrue(self.c.handle(req)[0])
        ok, detail, _ = self.c.handle(dict(req))
        self.assertFalse(ok)
        self.assertIn('already run', detail)
        self.assertEqual(self.c.namespace['n'], 1)

    def test_no_link_token_keeps_the_console_closed(self):
        c = cw_console.Console(dict, token=lambda: None)
        ok, detail, _ = c.handle(signed('1'))
        self.assertFalse(ok)
        self.assertIn('no link token', detail)

    def test_bad_shapes_are_refused(self):
        for bad in (None, [], {}, dict(signed('1'), extra=1), dict(signed('1'), id='x'), dict(signed('1'), limit=0),
                    dict(signed('1'), limit=True), dict(signed('1'), code=''), dict(signed('1'), by='robot')):
            self.assertFalse(self.c.handle(bad)[0], repr(bad)[:80])

    def test_system_exit_in_a_script_does_not_stop_the_program(self):
        ok, _, data = self.c.handle(signed('raise SystemExit(3)', 'c0000000d'))
        self.assertTrue(ok)
        self.assertEqual(data['result'], 'error')


_BUF = {}  # socket fileno -> leftover bytes (cleared per test)


def read_ack(app):
    """CWK1 하나를 읽어 JSON으로(남은 바이트는 다음 번에)."""
    app.settimeout(2)
    buf = _BUF.pop(app.fileno(), b'')
    while True:
        while len(buf) < 8:
            buf += app.recv(65536)  # noqa
        size = struct.unpack('>I', buf[4:8])[0]
        while len(buf) < 8 + size:
            buf += app.recv(65536)
        magic, body, buf = buf[:4], buf[8:8 + size], buf[8 + size:]
        if magic == b'CWK1':
            _BUF[app.fileno()] = buf
            return json.loads(body.decode('utf-8'))


class BlenderBridge(unittest.TestCase):
    def setUp(self):
        self.home = Home()
        self.addCleanup(self.home.close)
        self.scene = Scene()
        self.bb = load_bridge(BRIDGE, self.scene)
        self.clock = [100.0]
        self.bb.time = types.SimpleNamespace(monotonic=lambda: self.clock[0], sleep=lambda s: None)
        _BUF.clear()
        self.app, theirs = socket.socketpair()
        self.addCleanup(self.app.close)
        theirs.setblocking(False)
        self.sender = self.bb.PictureSender()
        self.sender.sock, self.sender.connected = theirs, True
        self.sender.keep_drawing = lambda: None

    def ask(self, command):
        body = json.dumps(dict(command, v=1)).encode()
        self.app.sendall(b'CWC1' + struct.pack('>I', len(body)) + body)
        self.sender.read_commands()
        return read_ack(self.app)

    def test_errors_reach_the_app_log_even_when_printing_raises(self):
        """실기기 2026-11-09 재현: 콘솔 없는 Blender(print가 OSError(22)) — 예전엔 오류가 아무 데도 안 보였다."""
        import builtins
        real = builtins.print

        def broken(*a, **k):
            raise OSError(22, 'Invalid argument')
        builtins.print = broken
        try:
            br = self.bb.Breaker('picture work in the timer')
            if br.trip(RuntimeError('GPU offscreen invalid'), 1.0):
                self.bb.print('CW bridge: picture work in the timer failed, the bridge keeps running: ' + repr(RuntimeError('GPU offscreen invalid')), flush=True)
            br.ok()
            answer = self.ask({'log': {'since': 0}, 'ack': 'l1'})
        finally:
            builtins.print = real
        self.assertEqual(answer['status'], 'applied')
        texts = [line['text'] for line in answer['data']['lines']]
        self.assertTrue(any('GPU offscreen invalid' in t and 'keeps running' in t for t in texts), texts)
        self.assertTrue(any('works again after 1 failure' in t for t in texts), texts)
        levels = {line['text'][:40]: line['level'] for line in answer['data']['lines']}
        self.assertIn('error', levels.values())
        self.assertIn('picture', answer['data']['facts'], '그림·타이머·구조 Breaker 상태도 같이')
        self.assertEqual(answer['data']['facts']['timerStale'], False)

    def test_since_returns_only_newer_lines_and_says_what_was_dropped(self):
        log = self.bb.BridgeLog()
        for i in range(log.LINES + 20):
            log.add('line %d\x07\x1b[31m' % i)
        got = log.since(0)
        self.assertEqual(got['dropped'], 20)
        self.assertEqual(len(got['lines']), 200)
        self.assertNotIn('\x07', got['lines'][-1]['text'], '제어 문자는 지움')
        self.assertEqual(log.since(got['next'])['lines'], [])
        log.add('x' * 5000)
        self.assertEqual(len(log.since(got['next'])['lines'][0]['text']), log.TEXT)

    def test_a_dead_timer_still_answers_the_log_from_the_draw_handler_but_runs_nothing_else(self):
        """실기기 2026-11-09: 다리 타이머가 몇 시간 전에 죽었는데 그림은 그리기 처리기에서 계속 나갔다. 이제 그때 기록을 읽을 수 있다."""
        self.sender.timer_ran(100.0)
        self.clock[0] = 110.0
        for command in ({'log': {'since': 0}, 'ack': 'l2'}, {'console': signed('1 + 1'), 'ack': 'k2'}):
            body = json.dumps(dict(command, v=1)).encode()
            self.app.sendall(b'CWC1' + struct.pack('>I', len(body)) + body)
        self.sender.draw()  # the timer is gone: only the draw handler runs
        log = read_ack(self.app)
        self.assertEqual(log['status'], 'applied')
        self.assertTrue(any('timer has not run for 10 s' in line['text'] for line in log['data']['lines']))
        self.assertTrue(log['data']['facts']['timerStale'])
        refused = read_ack(self.app)
        self.assertEqual(refused['status'], 'rejected')
        self.assertIn('timer has stopped', refused['detail'])
        self.sender.timer_ran(111.0)
        self.assertFalse(self.sender.timer_stale)

    def test_signed_script_runs_in_blender_with_bpy_and_unsigned_is_refused(self):
        console = pathlib.Path(__file__).resolve().parents[1] / 'cw_console.py'
        self.assertTrue(console.is_file())
        ok = self.ask({'console': signed('D.objects["Cube.001"]["cw_amount"] = 0.9\nprint(sorted(D.objects.keys())[:1])', 'c1111111111'), 'ack': 'k1'})
        self.assertEqual(ok['status'], 'applied', ok)
        self.assertEqual(ok['data']['result'], 'ok', ok['data'])
        self.assertEqual(self.scene.cube['cw_amount'], 0.9, '진짜로 Blender 장면을 바꿈(되돌리기 없음 — 앱이 그렇게 말함)')
        bad = self.ask({'console': dict(signed('D.objects["Cube.001"]["cw_amount"] = 0.1', 'c2222222222'), mac='1' * 64), 'ack': 'k3'})
        self.assertEqual(bad['status'], 'rejected')
        self.assertEqual(self.scene.cube['cw_amount'], 0.9)
        log = self.ask({'log': {'since': 0}, 'ack': 'l3'})
        texts = ' | '.join(line['text'] for line in log['data']['lines'])
        self.assertIn('c1111111111 by person: ok', texts)
        self.assertIn('not signed', texts)

    def test_the_udp_value_port_never_runs_a_script(self):
        reply = self.bb.handle_packet(json.dumps({'console': signed('raise SystemExit')}).encode(), {})
        self.assertNotEqual(reply.get('status'), 'applied')


class TouchDesignerConsole(unittest.TestCase):
    """TD 다리(진짜 send_picture 글 · 진짜 console_code = cw_console.py)를 가짜 TD 위에서."""

    def setUp(self):
        from fake_td import FakeTD
        self.home = Home()
        self.addCleanup(self.home.close)
        setup = pathlib.Path(__file__).resolve().parents[1] / 'touchdesigner_setup.py'
        self.td = FakeTD()
        self.td.run_text(setup.read_text(encoding='utf-8'), self.td.root, str(setup))
        self.g = self.td.run_dat('/cw_probe/send_picture')

    def test_lines_the_td_bridge_prints_reach_the_log_with_facts(self):
        self.g['_off'].add('step pictures')
        self.g['print']("Creative Workstation: 'step pictures' switched off in this TouchDesigner: AttributeError('x')")
        ok, _, data = self.g['_log_answer']({'since': 0})
        self.assertTrue(ok)
        self.assertEqual(data['lines'][-1]['level'], 'warn')
        self.assertIn('step pictures', data['lines'][-1]['text'])
        self.assertEqual(data['facts']['switchedOff'], ['step pictures'])
        self.assertEqual(self.g['_log_answer']({'since': data['next']})[2]['lines'], [])

    def test_signed_script_runs_with_op_and_unsigned_is_refused(self):
        r = self.g['_console_guarded'](signed("op('/cw_probe/amount').par.value0 = 0.7\nop('/cw_probe/amount').par.value0.eval()", 'c3333333333'))
        self.assertIsInstance(r, tuple, r)
        self.assertEqual(r[2]['result'], 'ok', r[2])
        self.assertEqual(self.td.find('/cw_probe/amount').par.value0.eval(), 0.7)
        bad = self.g['_console_guarded'](dict(signed("op('/cw_probe/amount').par.value0 = 0.1", 'c4444444444'), mac='2' * 64))
        self.assertIn('not signed', bad)
        self.assertEqual(self.td.find('/cw_probe/amount').par.value0.eval(), 0.7)
        texts = ' | '.join(l['text'] for l in self.g['_log_answer']({'since': 0})[2]['lines'])
        self.assertIn('c3333333333 by person: ok', texts)

    def test_without_console_code_the_request_says_why(self):
        self.td.find('/cw_probe/console_code').destroy()
        self.assertIn('console is off', self.g['_console_guarded'](signed('1')))


if __name__ == '__main__':
    unittest.main()
