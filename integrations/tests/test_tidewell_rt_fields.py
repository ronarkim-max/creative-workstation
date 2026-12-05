"""RT-BLANK-01 — PC P44(장 IV 프레임 4241)에서 3D 화면이 통째로 빈 결함의 원인 후보 (a) '새 사이드카 칸(view LUT · world visibility · bounce · 빛 노드
표본 · rock relief)이 Blender 판에 따라 예외 → 답 칸이 빠지거나 깨짐'을 **진짜 사이드카 종단**으로 확인: blender_sidecar.py --stdio에 앱과 같은 요청
(open → frame 4241 → Growth 0.86 → evaluate)을 보내 답 칸이 다 있고 수가 다 유한한지.
bpy 판은 CW_BPY_PYTHON으로 고름(PC 사용자 Blender 5.2 = /home/claude/venv52 · VM 기본 5.3 — 둘 다 돌려 같은 결과를 확인).
"""
import json
import math
import pathlib
import shutil
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from test_artwork_tidewell_blend import HAS_BPY, PY  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
BLEND = ROOT / 'integrations' / 'artworks' / 'tidewell' / 'blender' / 'tidewell.blend'


def _finite(x, path='', bad=None):
    bad = [] if bad is None else bad
    if isinstance(x, dict):
        for k, v in x.items():
            if k not in ('rgb16', 'positions', 'normals', 'indices', 'faceMaterial', 'vertexEmission', 'vertexScalar'):
                _finite(v, f'{path}.{k}', bad)
    elif isinstance(x, list):
        for i, v in enumerate(x[:4096]):
            _finite(v, f'{path}[{i}]', bad)
    elif isinstance(x, float) and not math.isfinite(x):
        bad.append(path)
    return bad


@unittest.skipUnless(HAS_BPY, 'bpy 없음')
class TidewellRtFields(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix='rt-blank-')
        blend = pathlib.Path(cls.tmp) / 'tidewell.blend'
        shutil.copy(BLEND, blend)  # 원본은 읽기만
        car = subprocess.Popen([PY, str(ROOT / 'integrations' / 'blender_sidecar.py'), '--stdio'], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        n = 0

        def ask(body):
            nonlocal n
            n += 1
            car.stdin.write(json.dumps(dict(body, id=n, gen={'work': 'rt-blank', 'seq': n})) + '\n')
            car.stdin.flush()
            while True:
                line = car.stdout.readline()
                if not line:
                    raise AssertionError('사이드카가 끝남: ' + car.stderr.read()[-2000:])
                if line.startswith('CWJ '):
                    r = json.loads(line[4:])
                    if r.get('id') == n:
                        return r
        try:
            cls.open = ask({'type': 'open', 'path': str(blend)})
            ask({'type': 'frame', 'frame': 4241})
            ask({'type': 'edit', 'edits': [{'op': 'set-interface', 'ref': {'object': 'Crystal', 'modifier': 'GeometryNodes'}, 'input': 'Growth', 'value': 0.86}]})
            cls.ev = ask({'type': 'evaluate', 'measures': []})
            # 앱이 두 번째부터 보내는 것: 가진 표의 키(knownLut) → 표 없이 키만
            cls.ev2 = ask({'type': 'evaluate', 'measures': [], 'knownLut': cls.ev.get('view', {}).get('lutKey', '')})
            cls.version = subprocess.run([PY, '-c', 'import bpy;print(bpy.app.version_string)'], capture_output=True, text=True, timeout=120).stdout.strip()
        finally:
            car.stdin.close()
            car.wait(timeout=120)
            car.stderr.close()
            car.stdout.close()

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def test_evaluate_ok_frame(self):
        self.assertTrue(self.open.get('ok'), self.open)
        self.assertTrue(self.ev.get('ok'), str(self.ev)[:500])
        self.assertEqual(self.ev['frame'], 4241)

    def test_new_fields_present(self):
        e = self.ev
        lut = e['view']['lut']
        self.assertEqual((lut['n'], len(lut['rgb16'])), (33, 4 * ((33 ** 3 * 6 + 2) // 3)), self.version)
        self.assertEqual(e['view']['lutKey'], 'AgX|AgX - Medium High Contrast|1.0|sRGB')
        self.assertEqual(e['world']['visibility'], 0.0)  # 닫힌 동굴(카메라 자리)
        self.assertGreater(len(e['bounce']['vpl']), 0)
        self.assertLessEqual(len(e['bounce']['vpl']), 12)
        self.assertEqual(sorted(l['name'] for l in e['lights']), ['CausticDown', 'CausticSpot', 'CoreGlow', 'PoolGlow', 'RimLight', 'ShaftLight'])
        mats = {m['name']: m for m in e['materials']}
        self.assertIn('relief', mats['TW_CavernMat'], self.version)
        self.assertIn('relief', mats['TW_SaltCrustMat'], self.version)
        self.assertTrue(any(m['name'].startswith('Brine') or 'Brine' in m['name'] for m in e['materials']))

    def test_all_numbers_finite(self):
        bad = _finite({k: self.ev[k] for k in ('view', 'world', 'bounce', 'lights', 'materials', 'cameras')})
        self.assertEqual(bad, [], self.version)

    def test_known_lut_sends_key_only(self):
        v = self.ev2['view']
        self.assertNotIn('lut', v)
        self.assertEqual(v['lutKey'], self.ev['view']['lutKey'])


if __name__ == '__main__':
    unittest.main()
