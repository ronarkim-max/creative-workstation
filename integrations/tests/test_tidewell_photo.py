"""TIDE-PHOTO-01(RT-VIEW-01 RT4) 조수정 사진 스캔 텍스처 판 — **진짜 Blender**(bpy). bpy가 없으면 건너뜀(통과 아님).
진짜 Poly Haven 그림은 이 VM에서 못 받음(프록시가 막음) → 여기서는 **합성 그림**(bpy가 만든 작은 PNG 4장 + fetch_textures.py와 같은 모양의 lock)으로
배선만 확인한다: ① 폴더 없이 지으면 절차 판(사진 노드 0) ② --textures로 지으면 TW_CavernMat에 사진 노드·섞기 값 노드가 BSDF에 이어지고
절차 층(Wet Darken·Sparkle Roughness·범프)은 남음 · 뷰포트 표시 색 = 사진 평균 ③ 사이드카 evaluate의 Cavern 재질이 maps(그림 경로)·투영·대표색을 실어 옴(물체 material과 RT1 계약 materials[] 둘 다).
사진이 실사를 얼마나 올리는지는 진짜 그림으로 PC에서 판정(미검증)."""
import json
import os
import pathlib
import subprocess
import sys
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
BUILD = ROOT / 'integrations' / 'artworks' / 'tidewell' / 'blender' / 'build_tidewell.py'
SIDECAR = ROOT / 'integrations' / 'blender_sidecar.py'
PY = os.environ.get('CW_BPY_PYTHON', sys.executable)


def _has_bpy():
    try:
        return subprocess.run([PY, '-c', 'import bpy'], capture_output=True, timeout=120).returncode == 0
    except (OSError, subprocess.TimeoutExpired):
        return False


HAS_BPY = _has_bpy()
MAKE = r'''
import bpy, sys, json, os
d = sys.argv[-1]
cols = {'baseColor': (0.30, 0.20, 0.10), 'roughness': (0.6, 0.6, 0.6), 'normal': (0.5, 0.5, 1.0), 'height': (0.5, 0.5, 0.5)}
files = {}
for k, c in cols.items():
    im = bpy.data.images.new('t_' + k, 16, 16)
    im.pixels = [v for _ in range(256) for v in (*c, 1.0)]
    name = 'fake_%s_1k.png' % k
    im.filepath_raw = os.path.join(d, name); im.file_format = 'PNG'; im.save()
    files[name] = {'role': 'TW_CavernMat', 'map': k, 'asset': 'fake', 'licence': 'CC0-1.0', 'sha256': '-', 'bytes': 1}
json.dump({'files': files}, open(os.path.join(d, 'textures.lock.json'), 'w'))
'''
INSPECT = r'''
import bpy, sys, json
bpy.ops.wm.open_mainfile(filepath=sys.argv[-1], load_ui=False, use_scripts=False)
m = bpy.data.materials['TW_CavernMat']; n = m.node_tree.nodes
bs = n['Rock Salt BSDF']
print('JSON' + json.dumps({'photo': sorted(x.name for x in n if x.name.startswith('TW_Photo')), 'mix': [x.name for x in n if x.name == 'TW_PhotoMix'],
  'base_from': bs.inputs['Base Color'].links[0].from_node.name if bs.inputs['Base Color'].is_linked else None,
  'grime_from': n['Crevice Grime'].inputs[6].links[0].from_node.name if 'Crevice Grime' in n and n['Crevice Grime'].inputs[6].is_linked else None,
  'rough_from': bs.inputs['Roughness'].links[0].from_node.name if bs.inputs['Roughness'].is_linked else None,
  'kept': [x for x in ('Wet Darken', 'Sparkle Roughness', 'Grain Bump') if x in n], 'diffuse': list(m.diffuse_color)[:3],
  'crust_photo': [x.name for x in bpy.data.materials['TW_SaltCrustMat'].node_tree.nodes if x.name.startswith('TW_Photo')]}))
'''


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음')
class TidewellPhoto(unittest.TestCase):
    def test_photo_layer_wiring_and_sidecar_maps(self):
        with tempfile.TemporaryDirectory() as d:
            tex = os.path.join(d, 'tex'); os.makedirs(tex)
            subprocess.run([PY, '-c', MAKE, tex], check=True, capture_output=True, timeout=300)
            plain, photo = os.path.join(d, 'plain.blend'), os.path.join(d, 'photo.blend')
            subprocess.run([PY, str(BUILD), plain], check=True, capture_output=True, timeout=900)
            subprocess.run([PY, str(BUILD), photo, '--textures', tex], check=True, capture_output=True, timeout=900)

            def inspect(p):
                out = subprocess.run([PY, '-c', INSPECT, p], capture_output=True, text=True, timeout=300).stdout
                return json.loads(next(l for l in out.splitlines() if l.startswith('JSON'))[4:])
            a, b = inspect(plain), inspect(photo)
            self.assertEqual(a['photo'], []); self.assertEqual(a['base_from'], 'Salt Bloom Mix'); self.assertEqual(a['grime_from'], 'Wet Darken')  # 절차 판 그대로(TIDE-SKILLS-01: 젖음 → 틈 때 → 소금꽃)
            self.assertEqual(b['photo'], ['TW_PhotoMix', 'TW_PhotoTiles', 'TW_Photo_Albedo_Mix', 'TW_Photo_BaseColor', 'TW_Photo_Height', 'TW_Photo_Normal', 'TW_Photo_NormalMap', 'TW_Photo_Rough_Mix', 'TW_Photo_Roughness'])
            self.assertEqual(b['base_from'], 'Salt Bloom Mix'); self.assertEqual(b['grime_from'], 'TW_Photo_Albedo_Mix'); self.assertEqual(b['rough_from'], 'TW_Photo_Rough_Mix')  # 사진 색 위에 틈 때·소금꽃
            self.assertEqual(b['kept'], ['Wet Darken', 'Sparkle Roughness', 'Grain Bump'])  # 절차 층은 남음(섞음)
            self.assertEqual(b['crust_photo'], [])  # 역할이 없는 재질은 그대로
            for got, want in zip(b['diffuse'], (0.30 * 0.75, 0.20 * 0.75, 0.10 * 0.75)):
                self.assertAlmostEqual(got, want, places=2)
            reqs = [{'id': 1, 'type': 'open', 'path': photo, 'gen': {'work': 'photo', 'seq': 1}}, {'id': 2, 'type': 'evaluate', 'measures': [], 'objects': ['Cavern'], 'gen': {'work': 'photo', 'seq': 2}}]
            out = subprocess.run([PY, str(SIDECAR), '--stdio'], input='\n'.join(json.dumps(r) for r in reqs) + '\n', capture_output=True, text=True, timeout=900)
            rep = {r['id']: r for r in (json.loads(l[4:]) for l in out.stdout.splitlines() if l.startswith('CWJ ')) if 'id' in r}
            self.assertTrue(rep[2].get('ok'), str(rep[2])[:600])
            mat = rep[2]['meshes'][0]['material']
            self.assertEqual(mat['name'], 'TW_CavernMat')  # 면을 가장 많이 덮는 재질(암염 결정 칸이 아님)
            self.assertEqual(sorted(mat['maps']), ['baseColor', 'height', 'normal', 'roughness'])
            self.assertTrue(mat['maps']['baseColor'].endswith('fake_baseColor_1k.png'))
            self.assertEqual(mat['mapProjection']['type'], 'box'); self.assertAlmostEqual(mat['mapProjection']['tiles'], 1 / 0.35, places=3)
            self.assertAlmostEqual(mat['color'][0], 0.225, places=2)  # 노드로 이어진 색 → 뷰포트 표시 색(0.8 회색 아님)
            rt = next(x for x in rep[2].get('materials', []) if x['name'] == 'TW_CavernMat')  # RT1 계약 칸(RtMaterial)에도 같은 지도
            self.assertEqual(rt['maps'], mat['maps']); self.assertEqual(rt['mapProjection']['type'], 'box')


if __name__ == '__main__':
    unittest.main()
