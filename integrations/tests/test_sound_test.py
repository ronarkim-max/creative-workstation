"""SOUND-TEST-01: Max 소리 시험 패치(sound_test.maxpat) 구조 — 이 VM에는 Max가 없어 실제 소리는 PC에서만.
받는 포트·주소가 앱이 보내는 것(connections-osc MAX_SIGNAL_PORT · connections-seq /cw/seq/<이름> · 월드 /cw/world/beat)과 같은지,
열면 오디오가 켜지는지(조수정 패치는 사람이 켜야 해서 소리가 안 났음), 선이 있는 입출구만 잇는지, 지은 글과 파일이 같은지."""
import importlib.util
import json
import pathlib
import re
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
MAXDIR = ROOT / 'integrations' / 'artworks' / 'sound-test' / 'max'
spec = importlib.util.spec_from_file_location('build_sound_test_maxpat', MAXDIR / 'build_sound_test_maxpat.py')
mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)


def boxes(p):
    return {b['box']['id']: b['box'] for b in p['patcher']['boxes']}


class SoundTestMaxpat(unittest.TestCase):
    def setUp(self):
        self.p = mod.build()
        self.b = boxes(self.p)
        self.texts = [x.get('text', '') for x in self.b.values()]

    def test_file_matches_builder(self):
        self.assertEqual(json.loads((MAXDIR / 'sound_test.maxpat').read_text(encoding='utf-8')), self.p)

    def test_listens_where_the_app_sends(self):
        osc = (ROOT / 'desktop' / 'connections-osc.cjs').read_text(encoding='utf-8')
        port = int(re.search(r'const MAX_SIGNAL_PORT = (\d+)', osc).group(1))
        self.assertIn(f'udpreceive {port}', self.texts)
        route = next(t for t in self.texts if t.startswith('route '))
        self.assertEqual(route.split()[1:], ['/cw/seq/st_ping', '/cw/world/beat'])
        build = (ROOT / 'integrations' / 'artworks' / 'sound-test' / 'project' / 'build_project.ts').read_text(encoding='utf-8')
        self.assertIn("MAX_PING = 'st_ping'", build)

    def test_turns_audio_on_and_reaches_dac(self):
        self.assertTrue(any(t.replace('\r', ' ').split() == [';', 'dsp', 'start'] for t in self.texts))
        dac = next(i for i, x in self.b.items() if x.get('text') == 'dac~')
        into = {(l['patchline']['destination'][1]) for l in self.p['patcher']['lines'] if l['patchline']['destination'][0] == dac}
        self.assertEqual(into, {0, 1})

    def test_lines_use_real_inlets_and_outlets(self):
        for l in self.p['patcher']['lines']:
            (a, ao), (b, bi) = l['patchline']['source'], l['patchline']['destination']
            self.assertLess(ao, self.b[a]['numoutlets'], l)
            self.assertLess(bi, self.b[b]['numinlets'], l)

    def test_has_level_readouts(self):
        names = {x.get('varname') for x in self.b.values()}
        self.assertTrue({'st_level', 'st_pings', 'st_beats'} <= names)


if __name__ == '__main__':
    unittest.main()
