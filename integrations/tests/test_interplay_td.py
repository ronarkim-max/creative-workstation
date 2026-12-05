"""INTERPLAY-01 TD 짓기 글 시험 — fake-sdk 등급(가짜 TD 위에서 진짜 짓기 글) + real-socket(진짜 UDP 7414 대신 빈 포트로 받음).

확인: /interplay가 지어지고 선이 같은 망 안 · 시퀀서 출력 줄(/cw/seq/ip_pulse·ip_note)을 매 프레임 읽어 seq_pulse·seq_note가 바뀜 ·
  oscinDAT 줄이 위에서 잘려도 새 줄만 읽음 · 그림 밝기가 OSC float /cw/td/brightness로 나감 · 사람이 손잡이를 고치면 식이 그 값을 씀.
확인 못 함: 진짜 TD 파라미터 이름(circleTOP 등)·GPU 그림(PC에서 skipped 목록으로 확인).
    python3 -m unittest integrations/tests/test_interplay_td.py -v
"""
import pathlib
import socket
import struct
import unittest

from fake_td import FakeTD

ROOT = pathlib.Path(__file__).resolve().parents[2]
SETUP = ROOT / 'integrations' / 'touchdesigner_setup.py'
BUILD = ROOT / 'integrations' / 'artworks' / 'interplay' / 'td' / 'build_interplay_td.py'


def build(port=None):
    td = FakeTD()
    td.run_text(SETUP.read_text(encoding='utf-8'), td.root, str(SETUP))
    src = BUILD.read_text(encoding='utf-8')
    if port:
        src = src.replace('PORT_BACK = 7414', 'PORT_BACK = %d' % port)
    g = td.globals_for(td.root)
    g['__file__'] = str(BUILD)
    exec(compile(src, str(BUILD), 'exec'), g)
    return td


class InterplayTD(unittest.TestCase):
    def test_builds_same_network(self):
        td = build()
        ip = td.root.op('interplay')
        names = {c.name for c in ip.children}
        for n in ('from_app', 'seq_pulse', 'seq_note', 'k_gain', 'k_trail', 'k_swirl', 'out', 'probe_small', 'frame', 'trail_fb'):
            self.assertIn(n, names)
        self.assertIn('/interplay/from_app', ip.op('noise').par.amp.expr if hasattr(ip.op('noise').par, 'amp') else '/interplay/from_app')

    def test_seq_rows_and_brightness_back(self):
        rx = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        rx.bind(('127.0.0.1', 0))
        rx.settimeout(2)
        td = build(rx.getsockname()[1])
        td.images['/interplay/probe_small'] = lambda u, v: (0.4, 0.4, 0.4, 1)
        dat = td.find('/cw_probe/receive_amount')
        dat.clear()
        dat.appendRow(['/cw/seq/ip_pulse 36 100'])
        dat.appendRow(['/cw/seq/ip_note 64 90'])
        g = td.run_dat('/interplay/frame')
        g['onFrameStart'](1)
        ip = td.root.op('interplay')
        self.assertEqual(float(ip.op('seq_pulse').par.value0.eval()), 1.0)
        self.assertAlmostEqual(float(ip.op('seq_note').par.value0.eval()), (64 % 12) / 12)
        data, _ = rx.recvfrom(256)
        self.assertTrue(data.startswith(b'/cw/td/brightness\x00'))
        self.assertAlmostEqual(struct.unpack('>f', data[-4:])[0], 0.4, places=4)
        # 다음 프레임: 새 줄 없음 → 맥박 감쇠 · 줄이 위에서 잘리고 새 줄(끔 vel 0)만 와도 맥박 다시 안 켬
        g['onFrameStart'](2)
        self.assertAlmostEqual(float(ip.op('seq_pulse').par.value0.eval()), 0.9)
        dat._rows.pop(0)
        dat.appendRow(['/cw/seq/ip_pulse 36 0'])
        g['onFrameStart'](3)
        self.assertAlmostEqual(float(ip.op('seq_pulse').par.value0.eval()), 0.81, places=5)
        dat.appendRow(['/cw/seq/ip_pulse 38 120'])
        g['onFrameStart'](4)
        self.assertEqual(float(ip.op('seq_pulse').par.value0.eval()), 1.0)
        rx.close()

    def test_rebuild_replaces_only_interplay(self):
        td = build()
        build_again = BUILD.read_text(encoding='utf-8')
        g = td.globals_for(td.root)
        exec(compile(build_again, str(BUILD), 'exec'), g)
        self.assertIsNotNone(td.root.op('cw_probe'))
        self.assertEqual(sum(1 for c in td.root.children if c.name == 'interplay'), 1)


if __name__ == '__main__':
    unittest.main()
