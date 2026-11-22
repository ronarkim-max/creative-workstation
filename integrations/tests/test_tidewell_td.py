"""ART-TIDEWELL-01 TD 빌드 글 시험 — fake-sdk 등급(가짜 TD 위에서 진짜 빌드 글을 바꾸지 않고 실행) + real-socket(진짜 UDP).

확인하는 것: /tidewell에 무엇을 어떻게 잇는지(Blender 그림 입력 → GLSL ← 피드백 고리 · 출력 → /cw_probe/out_picture),
  GLSL 글이 TD 겉에 실제로 들어갔는지, 셰이더 값(uniform)이 월드 시계·앱 소리·대역·손잡이 식으로 이어졌는지,
  /cw_probe가 없을 때·이미 있을 때의 처리, 매 프레임 글(frame)이 장 번호·대역을 갱신하고 TD → 앱 되돌림 값을 진짜 UDP로 보내는지(OSC 모양).
확인하지 못하는 것: 진짜 TouchDesigner의 파라미터 이름·GLSL TOP 컴파일·GPU 그림·Audio Spectrum CHOP 모양(TD 미검증 · PC).
GLSL 본문 자체의 컴파일·렌더는 integrations/artworks/tidewell/td/verify_glsl.cjs(WebGL2)가 따로 본다.
    python3 -m unittest integrations/tests/test_tidewell_td.py -v
"""
import pathlib
import socket
import struct
import unittest

from fake_td import FakeTD

ROOT = pathlib.Path(__file__).resolve().parents[2]
SETUP = ROOT / 'integrations' / 'touchdesigner_setup.py'
BUILD = ROOT / 'integrations' / 'artworks' / 'tidewell' / 'td' / 'build_tidewell_td.py'


def build(with_probe=True, td=None):
    td = td or FakeTD()
    if with_probe:
        td.run_text(SETUP.read_text(encoding='utf-8'), td.root, str(SETUP))
    g = td.run_text(BUILD.read_text(encoding='utf-8'), td.root, str(BUILD))
    return td, g


def read_osc(packet):
    def string(at):
        end = packet.index(b'\0', at)
        return packet[at:end].decode('ascii'), at + (end - at + 4) // 4 * 4
    address, at = string(0)
    tags, at = string(at)
    assert tags == ',f' and len(packet) == at + 4, (tags, len(packet), at)
    return address, struct.unpack('>f', packet[at:at + 4])[0]


class Build(unittest.TestCase):
    def test_network_and_wiring(self):
        td, g = build()
        f = td.find
        self.assertEqual(g['skipped'], [], '가짜 TD가 아는 종류에는 없는 이름을 쓰지 않음')
        self.assertEqual(f('/tidewell/picture_in').par.top.val, '/cw_probe/from_blender', '앱에서 오는 Blender 그림을 받음')
        self.assertEqual([i.name for i in f('/tidewell/tidewell_glsl').inputs], ['picture_in', 'trail_fb'], '입력 0 = 그림 · 1 = 피드백')
        self.assertEqual(f('/tidewell/trail_fb').par.top.val, '/tidewell/tidewell_glsl', '피드백 고리: 앞 장 = GLSL 출력')
        self.assertEqual([i.name for i in f('/tidewell/out').inputs], ['tidewell_glsl'])
        # 진짜 TD는 다른 망 사이 선을 잇지 않음(PC 11-22) → 같은 망 Select TOP을 거쳐 감
        self.assertEqual([i.path for i in f('/cw_probe/out_picture').inputs], ['/cw_probe/tidewell_in'], '앱 결과 화면으로 감(같은 망 안)')
        top = f('/cw_probe/tidewell_in').par.top.eval()
        self.assertEqual(getattr(top, 'path', top), '/tidewell/out')
        for dst in ('/cw_probe/out_picture', '/tidewell/tidewell_glsl', '/tidewell/trail_fb'):  # 진짜 TD: 선은 같은 망 안에서만
            for src in f(dst).inputs:
                self.assertIs(src._parent, f(dst)._parent, '%s ← %s 는 다른 망(진짜 TD에서 안 이어짐)' % (dst, src.path))
        self.assertEqual(f('/tidewell').fetch('out_picture_before'), ['/cw_probe/combine'], '바꾸기 전 입력을 적어 둠(되돌리기용)')
        self.assertEqual(f('/tidewell').fetch('missing'), [])
        made = [o.path for o in td.created if o.path.startswith('/tidewell')]
        self.assertTrue(all(p == '/tidewell' or p.startswith('/tidewell/') for p in made))
        outside = [o.path for o in td.created if not o.path.startswith('/tidewell') and not o.path.startswith('/cw_probe')]
        self.assertEqual(outside, [], '/tidewell·/cw_probe 밖에는 만들지 않음')

    def test_shader_text_and_uniforms(self):
        td, g = build()
        glsl = td.find('/tidewell/tidewell_glsl')
        text = td.find('/tidewell/shader').text
        self.assertEqual(glsl.par.pixeldat.val, '/tidewell/shader')
        for needle in ('sTD2DInputs[0]', 'sTD2DInputs[1]', 'TDOutputSwizzle(tidewell(vUV.st))', 'vec4 tidewell(vec2 uv)', 'tw_caustic', 'uniform vec4 uClock'):
            self.assertIn(needle, text)
        self.assertIn(g['TIDEWELL_GLSL'], text, '정본 본문이 그대로 들어감(검증 틀과 같은 글)')
        names = [glsl.par.__getattr__('uniname%d' % i).val for i in range(4)]
        self.assertEqual(names, ['uClock', 'uSound', 'uLook', 'uRes'])
        self.assertEqual(glsl.par.value0x.expr, "op('/cw_probe/world_seconds')['world_seconds']", '월드 시계(초)')
        self.assertEqual(glsl.par.value0y.expr, "op('/cw_probe/world_beat')['world_beat']", '월드 박')
        self.assertEqual(glsl.par.value1x.expr, "min(1, op('/cw_probe/sound')['sound'] / 20)", '고리 3: 앱 소리 → 커스틱')
        self.assertEqual(glsl.par.value1w.expr, "op('band_high')['high']", 'TD가 들은 높은 대역 → 반짝임')
        self.assertEqual(glsl.par.value2x.expr, "op('look_caustic')['caustic']", '사람이 돌리는 손잡이')

    def test_without_probe_builds_and_says_what_is_missing(self):
        td, g = build(with_probe=False)
        missing = td.find('/tidewell').fetch('missing')
        self.assertTrue(any('/cw_probe' in m for m in missing))
        self.assertEqual(td.find('/tidewell/tidewell_glsl').par.value0x.expr, '0.0', '시계가 없으면 고정값(지어내지 않고 0)')
        self.assertTrue(any('built without' in p for p in td.printed))

    def test_refuses_existing_unless_replace(self):
        td, _ = build()
        with self.assertRaises(RuntimeError):
            td.run_text(BUILD.read_text(encoding='utf-8'), td.root, str(BUILD))
        g = td.globals_for(td.root)
        g['TIDEWELL_REPLACE'] = True
        exec(compile(BUILD.read_text(encoding='utf-8'), str(BUILD), 'exec'), g)
        self.assertIsNotNone(td.find('/tidewell/out'))


class Frame(unittest.TestCase):
    def setUp(self):
        self.td, _ = build()
        self.g = self.td.run_dat('/tidewell/frame')
        self.sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        self.sock.bind(('127.0.0.1', 0))
        self.sock.settimeout(2)
        self.g['PORT'] = self.sock.getsockname()[1]

    def tearDown(self):
        self.sock.close()

    def recv_all(self, n):
        return dict(read_osc(self.sock.recv(256)) for _ in range(n))

    def test_chapter_boundaries(self):
        ch = self.g['chapter_of']
        self.assertEqual([ch(b * 4) for b in (0, 11.9, 12, 31.9, 32, 47.9, 48, 63)], [0, 0, 1, 1, 2, 2, 3, 3])

    def test_send_back_real_udp_and_name_rules(self):
        sent = self.g['send_back']({'brightness': 0.25, 'motion': 0.5, 'Bad': 1.0, '1x': 1.0, 'nan_v': float('nan'), 'big': 2e6, 'flag': True, 'x' * 33: 1.0})
        self.assertEqual(sorted(sent), ['brightness', 'motion'])
        got = self.recv_all(2)
        self.assertEqual(got, {'/cw/td/brightness': 0.25, '/cw/td/motion': 0.5})

    def test_on_frame_end_updates_chapter_and_sends(self):
        self.td.find('/cw_probe/world_beat').par.value0 = 40 * 4  # 41번째 마디 → III 범람
        self.td.find('/cw_probe/sound').par.value0 = 10.0
        self.g['onFrameEnd'](1)
        self.assertEqual(self.td.find('/tidewell/chapter').par.value0.val, 2)
        self.assertEqual(self.td.find('/tidewell').fetch('bands_from'), 'app sound (no audio device)', '장치가 없으면 대신 쓴다고 적음')
        got = self.recv_all(7)
        self.assertEqual(set(got), {'/cw/td/' + n for n in ('brightness', 'motion', 'caustic', 'low', 'mid', 'high', 'chapter')})
        self.assertEqual(got['/cw/td/chapter'], 2.0)
        self.assertAlmostEqual(got['/cw/td/low'], 0.15, places=5)  # 0.7·0 + 0.3·(10/20)
        rows = self.td.find('/tidewell/back_values')._rows
        self.assertEqual(rows[0], ['name', 'value'])
        self.assertIn(['chapter', '2.0'], rows)
        # 곧바로 다시 부르면 30번/초 상한 때문에 보내지 않음
        self.g['onFrameEnd'](2)
        self.sock.settimeout(0.2)
        with self.assertRaises(socket.timeout):
            self.sock.recv(256)


if __name__ == '__main__':
    unittest.main()
