"""ART-TIDEWELL-01 TD 빌드 글 시험 — fake-sdk 등급(가짜 TD 위에서 진짜 빌드 글을 바꾸지 않고 실행) + real-socket(진짜 UDP).

확인하는 것: /tidewell에 무엇을 어떻게 잇는지(Blender 그림 입력 → 커스틱 GLSL ← 피드백 고리 → 글레어 → 마무리 → PoST(있으면) → out →
  /cw_probe/tidewell_in → out_picture — 선은 모두 같은 망 안), GLSL 글이 TD 겉에 실제로 들어갔는지, 셰이더 값이 Derivative 문서의 Vectors 순서열
  (vec<i>name·vec<i>valuex..w)로 월드 시계·앱 소리·대역·손잡이·장별 모습 표에 이어졌는지, 장별 모습 표가 월드 박을 따라 섞이고 사람이 칸을
  고치면 다음 프레임 값이 바뀌는지, PoST(팔레트 .tox)를 불러와 grade 뒤에 끼우고 장마다 LUT를 바꾸는지 · 없거나 못 불러오거나 LUT 칸이
  없을 때 멈추지 않고 적는지, 월드가 멈춰도 물결 시계가 idle 빠르기로 흐르는지, /cw_probe가 없을 때·이미 있을 때, TD → 앱 되돌림(진짜 UDP · OSC 모양).
확인하지 못하는 것: 진짜 TouchDesigner의 파라미터 이름·GLSL TOP 컴파일·GPU 그림·Audio Spectrum CHOP 모양·진짜 PoST의 파라미터 이름(TD 미검증 · PC).
GLSL 본문 자체의 컴파일·렌더는 integrations/artworks/tidewell/td/verify_glsl.cjs(WebGL2)가 따로 본다.
    python3 -m unittest integrations/tests/test_tidewell_td.py -v
"""
import os
import pathlib
import socket
import struct
import tempfile
import types
import unittest
from unittest import mock

from fake_td import FakeTD

ROOT = pathlib.Path(__file__).resolve().parents[2]
SETUP = ROOT / 'integrations' / 'touchdesigner_setup.py'
BUILD = ROOT / 'integrations' / 'artworks' / 'tidewell' / 'td' / 'build_tidewell_td.py'
SCRATCH = tempfile.TemporaryDirectory(prefix='tidewell-td-')  # 시험이 만든 가짜 .tox·폴더(끝나면 지워짐)
NO_PALETTE = {'HOME': '/nonexistent-home-tidewell', 'USERPROFILE': ''}  # 이 시험 기계에 PoST가 있어도 '없음'이 되게


def build(with_probe=True, td=None, extra=None, env=None):
    td = td or FakeTD()
    if with_probe:
        td.run_text(SETUP.read_text(encoding='utf-8'), td.root, str(SETUP))
    g = td.globals_for(td.root)
    g['__file__'] = str(BUILD)
    g.update(extra or {})
    with mock.patch.dict(os.environ, env if env is not None else NO_PALETTE):
        exec(compile(BUILD.read_text(encoding='utf-8'), str(BUILD), 'exec'), g)
    return td, g


def fake_post(lut=True, mix=True):
    """PoST 흉내(진짜 이름이 아님 — 화면 사진의 페이지 이름만 진짜): LvL 페이지 값 하나 + Lut Controls 페이지의 LUT 메뉴·섞기."""
    def make(c):
        c.create('inTOP', 'in1')
        c.create('outTOP', 'out1')
        c.add_custom('Brightness', 'LvL', 'Float', 1.0)
        if lut:
            c.add_custom('Lutfile', 'Lut Controls', 'StrMenu', 'None',
                         menu=['None', 'DarkAndSomber.cube', 'ColdChrome.cube', 'Rec709_Kodak_2383_D65.cube', 'Faded 47.CUBE', 'BlueHour.cube'])
        if mix:
            c.add_custom('Lutmix', 'Lut Controls', 'Float', 1.0, label='LUT Mix')
        c.add_custom('Savepreset', 'About', 'Pulse', 0)
    return make


def scratch_file(*parts):
    path = os.path.join(tempfile.mkdtemp(dir=SCRATCH.name), *parts)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'wb').close()
    return path


def with_post(td, maker):
    path = scratch_file('PoST', 'PoST.tox')
    td.toxes[path] = maker
    return path


def read_osc(packet):
    def string(at):
        end = packet.index(b'\0', at)
        return packet[at:end].decode('ascii'), at + (end - at + 4) // 4 * 4
    address, at = string(0)
    tags, at = string(at)
    assert tags == ',f' and len(packet) == at + 4, (tags, len(packet), at)
    return address, struct.unpack('>f', packet[at:at + 4])[0]


def same_network(test, td, paths):
    for dst in paths:
        for src in td.find(dst).inputs:
            test.assertIs(src._parent, td.find(dst)._parent, '%s ← %s 는 다른 망(진짜 TD에서 안 이어짐)' % (dst, src.path))


def frame_of(td, clock=None):
    g = td.run_dat('/tidewell/frame')
    if clock is not None:
        g['time'] = types.SimpleNamespace(monotonic=lambda: clock[0])
    return g


def look_value(td, name):
    rows = td.find('/tidewell/look_now')._rows
    return next(r[1] for r in rows if r[0] == name)


class Build(unittest.TestCase):
    def test_network_and_wiring(self):
        td, g = build()
        f = td.find
        self.assertEqual(g['skipped'], [], '가짜 TD가 아는 종류에는 없는 이름을 쓰지 않음(GLSL TOP 값 칸 = Vectors 순서열)')
        self.assertEqual(f('/tidewell/picture_in').par.top.val, '/cw_probe/from_blender', '앱에서 오는 Blender 그림을 받음')
        self.assertEqual([i.name for i in f('/tidewell/tidewell_glsl').inputs], ['picture_in', 'trail_fb'], '입력 0 = 그림 · 1 = 피드백')
        self.assertEqual(f('/tidewell/trail_fb').par.top.val, '/tidewell/tidewell_glsl', '피드백 고리: 앞 장 = 커스틱 출력')
        self.assertEqual([i.name for i in f('/tidewell/glare').inputs], ['tidewell_glsl'])
        self.assertEqual([i.name for i in f('/tidewell/grade').inputs], ['tidewell_glsl', 'glare'], '마무리: 0 = 커스틱(HDR) · 1 = 글레어')
        self.assertEqual([i.name for i in f('/tidewell/out').inputs], ['grade'], 'PoST가 없으면 grade → out')
        self.assertEqual((f('/tidewell/glare').par.resolutionw.val, f('/tidewell/glare').par.resolutionh.val), (320, 180))
        self.assertEqual(f('/tidewell/glare').par.inputfiltertype.val, 'mipmap')
        # 진짜 TD는 다른 망 사이 선을 잇지 않음(PC 11-22) → 같은 망 Select TOP을 거쳐 감
        self.assertEqual([i.path for i in f('/cw_probe/out_picture').inputs], ['/cw_probe/tidewell_in'], '앱 결과 화면으로 감(같은 망 안)')
        top = f('/cw_probe/tidewell_in').par.top.eval()
        self.assertEqual(getattr(top, 'path', top), '/tidewell/out')
        same_network(self, td, ('/cw_probe/out_picture', '/tidewell/tidewell_glsl', '/tidewell/trail_fb', '/tidewell/glare', '/tidewell/grade', '/tidewell/out'))
        self.assertEqual(td.refused_wires, [], '짓는 글이 다른 망 사이 선을 쓰지 않음(진짜 TD는 안 이음 — 가짜도 이제 안 이음)')
        self.assertEqual(f('/tidewell').fetch('out_picture_before'), ['/cw_probe/combine'], '바꾸기 전 입력을 적어 둠(되돌리기용)')
        self.assertEqual(f('/tidewell').fetch('missing'), [])
        outside = [o.path for o in td.created if not o.path.startswith('/tidewell') and not o.path.startswith('/cw_probe')]
        self.assertEqual(outside, [], '/tidewell·/cw_probe 밖에는 만들지 않음')

    def test_shader_text_and_uniforms(self):
        td, g = build()
        glsl = td.find('/tidewell/tidewell_glsl')
        text = td.find('/tidewell/shader').text
        self.assertEqual(glsl.par.pixeldat.val, '/tidewell/shader')
        for needle in ('sTD2DInputs[0]', 'sTD2DInputs[1]', 'TDOutputSwizzle(tidewell(vUV.st))', 'vec4 tidewell(vec2 uv)', 'tw_intensity', 'uniform vec4 uClock'):
            self.assertIn(needle, text)
        self.assertIn(g['TIDEWELL_GLSL'], text, '정본 본문이 그대로 들어감(검증 틀과 같은 글)')
        self.assertIn(g['TIDEWELL_GRADE_GLSL'], td.find('/tidewell/grade_shader').text)
        self.assertIn('TDOutputSwizzle(tidewell_glare(vUV.st))', td.find('/tidewell/glare_shader').text)
        self.assertEqual(glsl.seq.vec.numBlocks, 8, '값 칸 8개(순서열 블록을 늘림)')
        names = [getattr(glsl.par, 'vec%dname' % i).val for i in range(8)]
        self.assertEqual(names, ['uClock', 'uSound', 'uLook', 'uRes', 'uWater', 'uOptic', 'uTint', 'uFeed'])
        for name in names:
            self.assertIn('uniform vec%d %s;' % (2 if name == 'uRes' else 4, name), text, '셰이더가 선언한 이름과 같음')
        self.assertEqual(glsl.par.vec0valuex.expr, "op('water_clock')['water']", '물결 시계')
        self.assertEqual(glsl.par.vec0valuey.expr, "op('/cw_probe/world_beat')['world_beat']", '월드 박')
        self.assertEqual(glsl.par.vec1valuex.expr, "min(1, op('/cw_probe/sound')['sound'] / 20)", '고리 3: 앱 소리 → 커스틱')
        self.assertEqual(glsl.par.vec1valuew.expr, "op('band_high')['high']", 'TD가 들은 높은 대역 → 반짝임')
        self.assertEqual(glsl.par.vec2valuex.expr, "op('look_caustic')['caustic']", '사람이 돌리는 손잡이')
        self.assertEqual(glsl.par.vec4valuex.expr, "float(op('look_now')['amp', 'value'].val)", '장별 모습 표의 지금 값')
        grade = td.find('/tidewell/grade')
        self.assertEqual([getattr(grade.par, 'vec%dname' % i).val for i in range(grade.seq.vec.numBlocks)],
                         ['uTone', 'uLift', 'uGain', 'uFx', 'uMisc', 'uShaft', 'uRes'])
        self.assertEqual(grade.par.vec0valuex.expr, "float(op('look_now')['exposure', 'value'].val)")

    def test_without_probe_builds_and_says_what_is_missing(self):
        td, g = build(with_probe=False)
        missing = td.find('/tidewell').fetch('missing')
        self.assertTrue(any('/cw_probe' in m for m in missing))
        self.assertEqual(td.find('/tidewell/tidewell_glsl').par.vec0valuey.expr, '0.0', '박이 없으면 고정값(지어내지 않고 0)')
        self.assertTrue(any('built without' in p for p in td.printed))

    def test_refuses_existing_unless_replace(self):
        td, _ = build()
        with self.assertRaises(RuntimeError):
            build(with_probe=False, td=td)
        build(with_probe=False, td=td, extra={'TIDEWELL_REPLACE': True})
        self.assertIsNotNone(td.find('/tidewell/out'))
        self.assertEqual(td.find('/tidewell').fetch('out_picture_before'), ['/cw_probe/combine'], '다시 지어도 처음 입력을 기억')


class Post(unittest.TestCase):
    """ART-TOOLS-01: 사용자 팔레트의 PoST.tox를 불러와 grade 뒤에 끼움 — 가짜 팔레트(이름은 흉내)로 우리 쪽 논리만."""

    def test_post_inserted_after_grade_and_lut_follows_chapter(self):
        td = FakeTD()
        path = with_post(td, fake_post())
        td, g = build(td=td, extra={'TIDEWELL_POST_TOX': path})
        f = td.find
        self.assertEqual(td.loaded, [(path, '/tidewell/PoST')], 'loadTox로 /tidewell 안에 불러옴')
        self.assertIsNotNone(f('/tidewell/post'), '이름을 post로')
        self.assertEqual([i.name for i in f('/tidewell/post').inputs], ['grade'], 'grade → PoST')
        self.assertEqual([i.name for i in f('/tidewell/out').inputs], ['post'], 'PoST → out')
        same_network(self, td, ('/tidewell/post', '/tidewell/out', '/tidewell/grade'))
        self.assertEqual(td.refused_wires, [])
        rows = f('/tidewell/post_pars')._rows
        self.assertEqual(rows[0], ['page', 'name', 'label', 'style', 'value', 'menu'])
        self.assertIn(['Lut Controls', 'Lutfile', 'Lutfile', 'StrMenu', 'None', '6'], rows, 'TD에서 읽은 실제 파라미터를 표로')
        self.assertEqual(f('/tidewell').fetch('post_lut')['pick'], 'Lutfile')
        self.assertEqual(f('/tidewell').fetch('post_lut')['mix'], 'Lutmix')
        self.assertEqual(f('/tidewell').fetch('notes'), [])
        fr = frame_of(td)
        f('/cw_probe/world_beat').par.value0 = 40 * 4  # III
        fr['onFrameEnd'](1)
        self.assertEqual(f('/tidewell/post').par.Lutfile.val, 'Rec709_Kodak_2383_D65.cube')
        self.assertAlmostEqual(f('/tidewell/post').par.Lutmix.val, 0.55)
        f('/cw_probe/world_beat').par.value0 = 20 * 4  # II
        fr['onFrameEnd'](2)
        self.assertEqual(f('/tidewell/post').par.Lutfile.val, 'ColdChrome.cube')
        self.assertEqual(f('/tidewell').fetch('lut_applied'), 'ColdChrome.cube')
        f('/tidewell/chapter_looks')._rows[2][g['CHAPTER_COLUMNS'].index('lut')] = 'NoSuchLut'  # 사람이 표에 없는 LUT를 적음 → 멈추지 않고 적음
        f('/cw_probe/world_beat').par.value0 = 21 * 4
        fr['onFrameEnd'](3)
        self.assertEqual(f('/tidewell').fetch('lut_applied'), 'not in PoST menu: NoSuchLut')
        self.assertEqual(f('/tidewell/post').par.Lutfile.val, 'ColdChrome.cube', '못 찾으면 그대로 둠')

    def test_missing_palette_is_graceful(self):
        td, g = build(extra={'TIDEWELL_POST_TOX': '/nonexistent/PoST.tox'})
        self.assertIsNone(td.find('/tidewell/post'))
        self.assertEqual([i.name for i in td.find('/tidewell/out').inputs], ['grade'])
        self.assertTrue(any('PoST palette not found' in n for n in td.find('/tidewell').fetch('notes')))
        self.assertTrue(any('PoST palette not found' in p for p in td.printed), 'Textport에 적음')
        self.assertEqual(td.find('/tidewell').fetch('missing'), [], 'PoST가 없어도 작품 입력은 다 있음')
        fr = frame_of(td)
        fr['onFrameEnd'](1)
        self.assertEqual(td.find('/tidewell').fetch('lut_applied'), 'skipped (no PoST LUT parameter)')

    def test_palette_found_by_home_path(self):
        td = FakeTD()
        tox = scratch_file('Documents', 'Derivative', 'Palette', 'PoST', 'PoST.tox')
        home = tox[:tox.index('/Documents/')]
        td.toxes[tox] = fake_post()
        td, g = build(td=td, env={'HOME': home, 'USERPROFILE': ''})
        self.assertEqual(td.loaded, [(tox, '/tidewell/PoST')], "사용자 팔레트 자리(~/Documents/Derivative/Palette/PoST/PoST.tox)")
        self.assertEqual(td.find('/tidewell').fetch('post_lut')['dir'], os.path.join(os.path.dirname(tox), 'LUTs'))

    def test_load_failure_and_no_lut_parameter(self):
        td = FakeTD()
        bad = scratch_file('PoST.tox')  # 파일은 있으나 TD가 못 불러옴(가짜: 등록 안 됨 → 진짜처럼 실패)
        td, g = build(td=td, extra={'TIDEWELL_POST_TOX': bad})
        self.assertEqual([i.name for i in td.find('/tidewell/out').inputs], ['grade'])
        self.assertTrue(any('could not be loaded' in n for n in td.find('/tidewell').fetch('notes')))
        td = FakeTD()
        path = with_post(td, fake_post(lut=False, mix=False))
        td, g = build(td=td, extra={'TIDEWELL_POST_TOX': path})
        self.assertEqual([i.name for i in td.find('/tidewell/out').inputs], ['post'], 'LUT 칸이 없어도 PoST는 씀(레벨·커브·AA)')
        self.assertTrue(any('no LUT parameter' in n for n in td.find('/tidewell').fetch('notes')))
        fr = frame_of(td)
        fr['onFrameEnd'](1)
        self.assertEqual(td.find('/tidewell').fetch('lut_applied'), 'skipped (no PoST LUT parameter)')

    def test_post_off(self):
        td = FakeTD()
        path = with_post(td, fake_post())
        td, g = build(td=td, extra={'TIDEWELL_POST_TOX': path, 'TIDEWELL_POST': False})
        self.assertEqual(td.loaded, [])
        self.assertEqual([i.name for i in td.find('/tidewell/out').inputs], ['grade'])


def fake_raytk(ops=True):
    """RayTK 툴킷 흉내(진짜 안 구조가 아님 — 공식 Getting Started에 나온 연산자 이름 둘만 진짜): 안 어딘가에 boxFrameSdf·raymarchRender3D COMP."""
    def make(c):
        lib = c.create('baseCOMP', 'operators')
        if ops:
            sdf = lib.create('baseCOMP', 'sdf').create('baseCOMP', 'boxFrameSdf')
            sdf._ios = 1
            sdf.add_custom('Size', 'Box Frame', 'XYZ', 1.0)
            ren = lib.create('baseCOMP', 'output').create('baseCOMP', 'raymarchRender3D')
            ren._ios = 1
            ren.add_custom('Resolution', 'Render', 'Int', 1280)
            ren.add_custom('Camera', 'Camera', 'OP', '')
    return make


class RayTK(unittest.TestCase):
    """TIDE-SKILLS-01: RayTK가 팔레트에 있으면 불러와 시험 망을 짓고(이름으로 찾음 · 파라미터는 읽어 적음) 합성은 사람이 켤 때만 — 없으면 그대로."""

    def test_absent_changes_nothing(self):
        td, g = build()
        self.assertIsNone(td.find('/tidewell/raytk'))
        info = td.find('/tidewell').fetch('raytk_info')
        self.assertFalse(info['used'])  # 기본 끔(PC 11-23 TD-COMP-OUT-01) — 켜도 팔레트가 없으면 'not found'
        td2, _ = build(extra={'TIDEWELL_RAYTK': True})
        self.assertIn('RayTK palette not found', td2.find('/tidewell').fetch('raytk_info')['note'])
        self.assertEqual([i.name for i in td.find('/tidewell/out').inputs], ['grade'])
        self.assertFalse(any('RayTK' in n for n in td.find('/tidewell').fetch('notes')), '없는 것은 Textport에 경고로 안 띄움')

    def test_found_in_palette_folder_builds_trial_but_does_not_mix(self):
        td = FakeTD()
        tox = scratch_file('Documents', 'Derivative', 'Palette', 'RayTK-0.46.tox')
        home = tox[:tox.index('/Documents/')]
        td.toxes[tox] = fake_raytk()
        td, g = build(td=td, extra={'TIDEWELL_RAYTK': True}, env={'HOME': home, 'USERPROFILE': ''})
        f = td.find
        self.assertEqual(td.loaded, [(tox, '/tidewell/RayTK-0.46')], '팔레트 폴더에서 RayTK-*.tox를 찾아 불러옴')
        info = f('/tidewell').fetch('raytk_info')
        self.assertTrue(info['used']); self.assertEqual(info['found'], ['boxFrameSdf', 'raymarchRender3D']); self.assertEqual(info['path'], tox)
        self.assertEqual([i.name for i in f('/tidewell/raytk_trial/render').inputs], ['frame_sdf'], 'SDF → 레이마칭 렌더')
        self.assertEqual([i.name for i in f('/tidewell/raytk_trial/raytk_out').inputs], ['render'], '첫 출력에 Null TOP')
        rows = f('/tidewell/raytk_pars')._rows
        self.assertIn(['render', 'Render', 'Resolution', 'Resolution', 'Int', '1280'], rows, '파라미터 이름은 짐작하지 않고 읽어 적음')
        self.assertEqual([i.name for i in f('/tidewell/out').inputs], ['grade'], '기본(섞기 0): 주 그림은 그대로')
        same_network(self, td, ('/tidewell/raytk_trial/render', '/tidewell/raytk_trial/raytk_out', '/tidewell/out'))
        self.assertEqual(td.refused_wires, [])
        self.assertEqual(g['skipped'], [])

    def test_mix_adds_through_same_network(self):
        td = FakeTD()
        tox = scratch_file('raytk.tox')
        td.toxes[tox] = fake_raytk()
        post = with_post(td, fake_post())
        td, g = build(td=td, extra={'TIDEWELL_RAYTK': True, 'TIDEWELL_RAYTK_TOX': tox, 'TIDEWELL_RAYTK_MIX': 0.4, 'TIDEWELL_POST_TOX': post})
        f = td.find
        self.assertEqual([i.name for i in f('/tidewell/out').inputs], ['raytk_mix'])
        self.assertEqual([i.name for i in f('/tidewell/raytk_mix').inputs], ['post', 'raytk_level'], 'PoST 뒤에 RayTK를 더함')
        self.assertEqual(f('/tidewell/raytk_mix').par.operand.val, 'add')
        self.assertAlmostEqual(f('/tidewell/raytk_level').par.opacity.val, 0.4)
        top = f('/tidewell/raytk_in').par.top.eval()
        self.assertEqual(getattr(top, 'path', top), '/tidewell/raytk_trial/raytk_out')
        same_network(self, td, ('/tidewell/raytk_mix', '/tidewell/raytk_level', '/tidewell/out'))
        self.assertEqual(td.refused_wires, [])

    def test_loaded_without_operators_or_off(self):
        td = FakeTD()
        tox = scratch_file('raytk.tox')
        td.toxes[tox] = fake_raytk(ops=False)
        td, g = build(td=td, extra={'TIDEWELL_RAYTK': True, 'TIDEWELL_RAYTK_TOX': tox, 'TIDEWELL_RAYTK_MIX': 1.0})
        self.assertIsNone(td.find('/tidewell/raytk_trial'))
        self.assertEqual([i.name for i in td.find('/tidewell/out').inputs], ['grade'], '연산자를 못 찾으면 섞기를 켜도 그대로')
        self.assertTrue(any('were not found' in n for n in td.find('/tidewell').fetch('notes')))
        td = FakeTD()
        td.toxes[tox] = fake_raytk()
        td, g = build(td=td, extra={'TIDEWELL_RAYTK_TOX': tox, 'TIDEWELL_RAYTK': False})
        self.assertEqual(td.loaded, [])
        bad = scratch_file('raytk-broken.tox')  # 파일은 있으나 못 불러옴
        td, g = build(extra={'TIDEWELL_RAYTK': True, 'TIDEWELL_RAYTK_TOX': bad})
        self.assertTrue(any('RayTK could not be loaded' in n for n in td.find('/tidewell').fetch('notes')))
        self.assertEqual([i.name for i in td.find('/tidewell/out').inputs], ['grade'])


class Looks(unittest.TestCase):
    """TD-LOOK-01: 장별 모습 표 — 월드 박을 따라 섞임 · 사람이 칸을 고치면 바뀜(직접 편집)."""

    def setUp(self):
        self.td, self.g = build()
        self.rows = self.g['look_table']()
        self.cols = self.g['CHAPTER_COLUMNS']

    def row(self, i):
        return dict(zip(self.cols, self.g['CHAPTER_LOOKS'][i]))

    def test_table_and_blend(self):
        t = self.td.find('/tidewell/chapter_looks')._rows
        self.assertEqual(t[0], list(self.cols))
        self.assertEqual(len(t), 1 + len(self.g['CHAPTER_LOOKS']))
        at = self.g['look_at']
        mid = lambda bar: at(self.rows, bar)
        self.assertAlmostEqual(mid(5)['amp'], self.row(0)['amp'])
        self.assertAlmostEqual(mid(12)['amp'], (self.row(0)['amp'] + self.row(1)['amp']) / 2, msg='경계(12마디)에서 반씩')
        self.assertAlmostEqual(mid(40)['refract'], self.row(2)['refract'])
        self.assertAlmostEqual(mid(55)['light'], self.row(3)['light'])
        self.assertLess(mid(64)['light'], 0.1, '끝: 빛이 꺼짐')
        self.assertEqual([mid(b)['chapter'] for b in (0, 11.9, 12.1, 31.9, 32.1, 47.9, 48.1, 63)], [0, 0, 1, 1, 2, 2, 3, 3])
        self.assertEqual([mid(b)['lut'] for b in (5, 20, 40, 55)], [self.row(i)['lut'] for i in range(4)])
        # 모든 장이 서로 다른 모습(같은 표를 복사한 것이 아님)
        keys = ('amp', 'flow', 'light', 'trail', 'refract', 'exposure', 'temp', 'bloom')
        looks = [tuple(round(mid(b)[k], 4) for k in keys) for b in (5, 20, 40, 55)]
        self.assertEqual(len(set(looks)), 4)

    def test_frame_writes_look_now_and_person_edit_changes_it(self):
        fr = frame_of(self.td)
        self.td.find('/cw_probe/world_beat').par.value0 = 40 * 4
        fr['onFrameEnd'](1)
        self.assertAlmostEqual(float(look_value(self.td, 'amp')), self.row(2)['amp'])
        self.assertEqual(self.td.find('/tidewell/chapter').par.value0.val, 2)
        # 사람이 TD 안 표의 칸 하나(III amp)를 고침 → 다음 프레임 look_now가 그 값
        self.td.find('/tidewell/chapter_looks')._rows[3][self.cols.index('amp')] = '2.5'
        fr['onFrameEnd'](2)
        self.assertAlmostEqual(float(look_value(self.td, 'amp')), 2.5)
        # 줄을 더하면 장이 늘어남(마디 44부터 새 모습)
        new = list(self.g['CHAPTER_LOOKS'][2])
        new[0], new[2], new[self.cols.index('light')] = 'III b', 44, 2.0
        self.td.find('/tidewell/chapter_looks').appendRow(new)
        self.td.find('/cw_probe/world_beat').par.value0 = 46 * 4
        fr['onFrameEnd'](3)
        self.assertAlmostEqual(float(look_value(self.td, 'light')), 2.0)

    def test_water_clock_flows_when_paused(self):
        clock = [100.0]
        fr = frame_of(self.td, clock)
        water = lambda: self.td.find('/tidewell/water_clock').par.value0.val
        fr['onFrameEnd'](1)
        clock[0] += 0.1
        fr['onFrameEnd'](2)
        self.assertAlmostEqual(water(), 0.1 * 0.35, msg='멈춤: idle 빠르기(0.35)로 흐름 — 멈춘 장면이 되지 않음')
        self.td.find('/cw_probe/world_playing').par.value0 = 1.0
        clock[0] += 0.2
        fr['onFrameEnd'](3)
        self.assertAlmostEqual(water(), 0.035 + 0.2)
        self.td.find('/tidewell/look_idle').par.value0 = 0.0
        self.td.find('/cw_probe/world_playing').par.value0 = 0.0
        clock[0] += 5.0  # 큰 끊김은 0.25초로 자름
        fr['onFrameEnd'](4)
        self.assertAlmostEqual(water(), 0.235, msg='idle 0이면 멈춤 그대로')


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
        self.assertEqual([ch(b * 4) for b in (0, 11.9, 12.1, 31.9, 32.1, 47.9, 48.1, 63)], [0, 0, 1, 1, 2, 2, 3, 3])

    def test_send_back_real_udp_and_name_rules(self):
        sent = self.g['send_back']({'brightness': 0.25, 'motion': 0.5, 'Bad': 1.0, '1x': 1.0, 'nan_v': float('nan'), 'big': 2e6, 'flag': True, 'x' * 33: 1.0})
        self.assertEqual(sorted(sent), ['brightness', 'motion'])
        got = self.recv_all(2)
        self.assertEqual(got, {'/cw/td/brightness': 0.25, '/cw/td/motion': 0.5})

    def test_on_frame_end_updates_chapter_and_sends(self):
        clock = [50.0]
        self.g['time'] = types.SimpleNamespace(monotonic=lambda: clock[0])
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
        # 곧바로(같은 시각) 다시 부르면 30번/초 상한 때문에 보내지 않음
        self.g['onFrameEnd'](2)
        self.sock.settimeout(0.2)
        with self.assertRaises(socket.timeout):
            self.sock.recv(256)


if __name__ == '__main__':
    unittest.main()


class CompOut(unittest.TestCase):
    """TD-COMP-OUT-01(PC 11-23 진짜 TD): PoST COMP를 out에 COMP 자체로 이으면 tdError — 출력 단자로 잇는다."""
    def test_post_comp_is_wired_by_its_output_connector(self):
        td = FakeTD()
        post = with_post(td, fake_post())
        td, g = build(td=td, extra={'TIDEWELL_POST_TOX': post})
        self.assertEqual([i.name for i in td.find('/tidewell/out').inputs], ['post'], 'grade → PoST → out')
        self.assertEqual(td.refused_wires, [])

    def test_fake_refuses_comp_as_input_like_real_td(self):
        td = FakeTD()
        post = with_post(td, fake_post())
        td, g = build(td=td, extra={'TIDEWELL_POST_TOX': post})
        with self.assertRaises(TypeError):
            td.find('/tidewell/out').inputConnectors[0].connect(td.find('/tidewell/post'))
