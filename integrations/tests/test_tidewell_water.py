"""TIDE-WATER-01 빛 노드 세기의 평균을 **분포 표본**으로(굽은 식 뒤 평균) — blender_rt_pattern · blender_rt._light_strength_mean.

왜: 조수정 CausticDown·CausticSpot 세기 = Voronoi '가장자리까지 거리'(4D) → Map Range(0..0.07 → 1..0.04) 두 갈래의 합. 예전 평가기는 텍스처를 평균 하나(0.35)로
넣어 늘 문턱 밖(0.04 + 0.04 = 0.08)이었고, 실시간 빛이 Cycles보다 ~5배 어두웠음(잰 값: 물·튐·그림자 없이 둔덕 Cycles 0.00164 | 실시간 0.00031 → 고친 뒤 0.00178).
확인: ① 표본기(numpy만) — 3D F1 평균이 고른 무작위 점 Voronoi 값 둘레 · 같은 인자 → 같은 답 · 모르는 설정은 None
② **진짜 Blender**(bpy · 따로 된 프로세스): 조수정 빛 세기 몫이 0.08이 아니라 표본 평균(0.3~0.6) · 노드를 고치면 따름(문턱 넓힘 → 큼 · 합 → 곱이면 작음 · W 키만 바뀌면 그대로)
· 모르는 Voronoi 설정(맨해튼)이면 예전 평균 길 그대로.
"""
import json
import pathlib
import statistics
import subprocess
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from test_artwork_tidewell_blend import HAS_BPY, PY  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
BLEND = ROOT / 'integrations' / 'artworks' / 'tidewell' / 'blender' / 'tidewell.blend'

try:
    import numpy  # noqa: F401
    HAS_NP = True
except ImportError:
    HAS_NP = False


@unittest.skipUnless(HAS_NP, 'numpy 없음')
class PatternSamples(unittest.TestCase):
    def test_voronoi_distribution(self):
        import blender_rt_pattern as p
        f1 = p.voronoi_samples('3D', 'F1', 1.0, 4096, 3)
        self.assertGreater(statistics.mean(f1), 0.45); self.assertLess(statistics.mean(f1), 0.6)  # 칸마다 한 점(지터 격자) — 푸아송 0.554보다 조금 작음
        f2 = p.voronoi_samples('3D', 'F2', 1.0, 4096, 3)
        self.assertGreater(statistics.mean(f2), statistics.mean(f1))
        e = p.voronoi_samples('4D', 'DISTANCE_TO_EDGE', 1.0, 4096, 3)
        self.assertGreaterEqual(min(e), 0.0)
        share = sum(x < 0.07 for x in e) / len(e)
        self.assertGreater(share, 0.25); self.assertLess(share, 0.6)  # 문턱 0.07 안이 많음 — 평균 하나(0.35)로는 늘 밖
        self.assertEqual(e, p.voronoi_samples('4D', 'DISTANCE_TO_EDGE', 1.0, 4096, 3))
        self.assertIsNone(p.voronoi_samples('3D', 'F1', 1.0, 64, 1, metric='MANHATTAN'))
        self.assertIsNone(p.voronoi_samples('3D', 'SMOOTH_F1', 1.0, 64, 1))
        self.assertIsNone(p.voronoi_samples('3D', 'F1', 1.0, 64, 1, detail=2.0))


SCRIPT = r'''
import bpy, sys, json
sys.path.insert(0, sys.argv[-2])
import blender_rt as rt
bpy.ops.wm.open_mainfile(filepath=sys.argv[-1], use_scripts=False)
sc = bpy.context.scene; sc.frame_set(4600); dg = bpy.context.evaluated_depsgraph_get()
ob = bpy.data.objects['CausticDown']; L = ob.data; nt = L.node_tree
def k():
    g = bpy.context.evaluated_depsgraph_get(); g.update()  # 고친 노드가 평가본에 들어가게(사이드카도 평가 뒤 읽음)
    return rt.light(ob, g)['energy'] / L.energy
out = {'base': k(), 'approx': rt.light(ob, dg).get('approx', [])}
nt.nodes['Caustic 1'].inputs['W'].default_value += 3.7; out['w'] = k()
nt.nodes['Map Range'].inputs['From Max'].default_value = 0.2; nt.nodes['Map Range.001'].inputs['From Max'].default_value = 0.2; out['wide'] = k()
nt.nodes['Math'].operation = 'MULTIPLY'; out['mul'] = k()
nt.nodes['Math'].operation = 'ADD'
for n in ('Caustic 1', 'Caustic 2'): nt.nodes[n].distance = 'MANHATTAN'
out['unknown'] = k()
print('WATERJSON ' + json.dumps(out))
'''


@unittest.skipUnless(HAS_BPY, 'bpy 없음')
class TidewellLightMean(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        r = subprocess.run([PY, '-c', SCRIPT, str(ROOT / 'integrations'), str(BLEND)], capture_output=True, text=True, timeout=600)
        line = next((ln for ln in r.stdout.splitlines() if ln.startswith('WATERJSON ')), None)
        assert line, r.stdout[-2000:] + r.stderr[-2000:]
        cls.d = json.loads(line[10:])

    def test_sampled_mean_not_mean_value(self):
        d = self.d
        self.assertGreater(d['base'], 0.3); self.assertLess(d['base'], 0.6)  # 예전 0.08(평균값 하나) — 잰 값 0.432
        self.assertIn('Caustic 1', d['approx'])  # 무늬 자체는 실시간에 없음(근사 표시는 그대로)

    def test_follows_node_edits(self):
        d = self.d
        self.assertAlmostEqual(d['w'], d['base'], places=6)  # W 키(프레임마다 바뀜)는 분포를 안 바꿈 → 같은 답(저장)
        self.assertGreater(d['wide'], d['base'] * 1.3)       # 문턱을 넓히면 밝아짐
        self.assertLess(d['mul'], d['wide'] * 0.6)           # 합 → 곱
        self.assertAlmostEqual(d['unknown'], 0.08, places=3)  # 모르는 거리(맨해튼) → 예전 평균 길(0.04 + 0.04)


if __name__ == '__main__':
    unittest.main()
