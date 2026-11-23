"""TIDE-CAUSTIC-01 결정·물을 지나는 빛의 사이드카 칸 — **진짜 Blender**(bpy 5.x · 따로 된 프로세스)로 저장소 tidewell.blend(장 II 프레임 1760).

확인: ① bounce.caustics = 장면 Cycles 설정 그대로(caustics_refractive·reflective · min(투과 튐, 최대 튐)) · 장면에서 끄면 따라 꺼짐(직접 편집).
② 투과 광선에 보이는 빛(RimLight·ShaftLight)만 투과 물체 안 산란 덩이(11칸: …, iso 1, 나가는 몫 rgb)가 생김 — 빛의 Ray Visibility transmission을 끄면 그 빛 몫이 사라짐 ·
caustics_refractive 끄면 산란 덩이 없음 · 투과에 안 보이는 빛(CausticSpot·CoreGlow — RT-Q2 'CoreGlow 그림자를 막음')의 보통 덩이 몫은 그대로.
"""
import json
import pathlib
import subprocess
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from test_artwork_tidewell_blend import HAS_BPY, PY  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
BLEND = ROOT / 'integrations' / 'artworks' / 'tidewell' / 'blender' / 'tidewell.blend'

SCRIPT = r'''
import bpy, sys, json
sys.path.insert(0, sys.argv[-2])
import blender_rt as rt
bpy.ops.wm.open_mainfile(filepath=sys.argv[-1], use_scripts=False)
sc = bpy.context.scene
mod = bpy.data.objects['Crystal'].modifiers['GeometryNodes']
gid = next(i.identifier for i in mod.node_group.interface.items_tree if getattr(i, 'item_type', '') == 'SOCKET' and i.name == 'Growth')
getattr(mod.properties.inputs, gid).value = 0.68
sc.frame_set(1760)
out = {'cycles': [sc.cycles.caustics_refractive, sc.cycles.caustics_reflective, sc.cycles.transmission_bounces, sc.cycles.max_bounces]}
dg = bpy.context.evaluated_depsgraph_get()
out['on'] = rt.bounce_lights(sc, dg)
bpy.data.objects['RimLight'].visible_transmission = False
dg = bpy.context.evaluated_depsgraph_get(); dg.update()
out['rimoff'] = rt.bounce_lights(sc, dg)
bpy.data.objects['RimLight'].visible_transmission = True
sc.cycles.caustics_refractive = False; sc.cycles.transmission_bounces = 3
dg = bpy.context.evaluated_depsgraph_get(); dg.update()
out['refroff'] = rt.bounce_lights(sc, dg)
print('CAUJSON ' + json.dumps(out))
'''


def _iso(b):
    return [v for v in b['vpl'] if len(v) == 11]


def _tot(b, n=9):
    t = {}
    for v in b['vpl']:
        if len(v) != n:
            continue
        for k, f in v[8].items():
            t[k] = t.get(k, 0.0) + f
    return t


@unittest.skipUnless(HAS_BPY, 'bpy 없음')
class TidewellCaustic(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        r = subprocess.run([PY, '-c', SCRIPT, str(ROOT / 'integrations'), str(BLEND)], capture_output=True, text=True, timeout=600)
        line = next((ln for ln in r.stdout.splitlines() if ln.startswith('CAUJSON ')), None)
        assert line, r.stdout[-2000:] + r.stderr[-2000:]
        cls.d = json.loads(line[8:])

    def test_caustics_settings_follow_scene(self):
        refr, refl, tb, mb = self.d['cycles']
        self.assertEqual(self.d['on']['caustics'], {'refractive': refr, 'reflective': refl, 'transmission': min(tb, mb)})
        self.assertEqual(self.d['refroff']['caustics']['refractive'], False)
        self.assertEqual(self.d['refroff']['caustics']['transmission'], min(3, mb))

    def test_scatter_points_only_for_transmission_visible_lights(self):
        iso = _iso(self.d['on'])
        self.assertGreater(len(iso), 0); self.assertLessEqual(len(iso), rt_scatter_k())
        names = set()
        for v in iso:
            self.assertEqual(v[9], 1)
            self.assertEqual(len(v[10]), 3)
            for a in v[10]:
                self.assertGreaterEqual(a, 0.0); self.assertLess(a, 2.0)
            names |= set(v[8])
        self.assertTrue(names <= {'RimLight', 'ShaftLight'}, names)  # 투과 광선에 보이는 빛만(조수정 나머지 넷은 transmission 끔)
        self.assertIn('RimLight', names)
        self.assertNotIn('RimLight', {k for v in _iso(self.d['rimoff']) for k in v[8]})  # 빛의 Ray Visibility를 끄면 그 빛 몫이 사라짐
        self.assertEqual(_iso(self.d['refroff']), [])  # 장면 caustics_refractive 끔

    def test_transmission_invisible_lights_unchanged(self):
        a, b = _tot(self.d['on']), _tot(self.d['refroff'])
        for n in ('CausticSpot', 'CoreGlow', 'PoolGlow', 'CausticDown'):
            self.assertAlmostEqual(a.get(n, 0.0), b.get(n, 0.0), places=5, msg=n)
        self.assertLessEqual(a.get('RimLight', 0.0), b.get('RimLight', 0.0) + 1e-6)  # 지난 몫은 산란·흡수만큼 뒤 겉면 덩이에서 줄어듦(두 번 세지 않음)


def rt_scatter_k():
    sys.path.insert(0, str(ROOT / 'integrations'))
    src = (ROOT / 'integrations' / 'blender_rt.py').read_text(encoding='utf-8')
    return int(src.split('SCATTER_K = ')[1].split('\n')[0])


if __name__ == '__main__':
    unittest.main()
