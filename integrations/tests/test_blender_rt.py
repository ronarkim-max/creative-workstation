"""RT-VIEW-01(docs/working/RT_VIEW_CONTRACT_20261122.md) 사이드카 실시간 화면 자료 — **진짜 Blender**(bpy 모듈).

장면: gn-a.blend(GN 'CW_Branches', Spread에 키프레임 → 시간에 따라 모양이 바뀜) + 재질 둘(면마다 나눔)의 상자 Box + 키프레임 빛·카메라 +
Value 노드 키프레임 → Roughness(Math) 재질 + 체적만 있는 안개 상자 Fog + 세계 배경.
확인하는 것:
- evaluate 새 칸: 재질 값 = 노드에 넣은 값 · 근사(approx)는 텍스처 이름 · 빛·세계·안개 상자 · 면 재질(칸마다 삼각형 수) · enc b64 = 숫자 답과 같은 값
- tracks: 표본 프레임의 값 = 따로 연 사이드카가 그 프레임으로 옮겨 evaluate한 값 · 안 바뀌는 값은 트랙 없음 · GN 키프레임 물체는 geometry · 장면 그대로(상태 해시·프레임)
- bake: 그림 파일·UV 메시 · 같은 열쇠(다른 실행기에서도) · 두 번째는 다시 쓰기 · 장면 상태·사본 파일 바이트 그대로 · 임시 물체·재질·그림 없음
"""
import base64
import hashlib
import json
import os
import pathlib
import shutil
import struct
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from test_blender_sidecar import ASSET, HAS_BPY, PY, run  # noqa: E402

MAKE = r'''import bpy, sys
bpy.ops.wm.open_mainfile(filepath=sys.argv[1], use_scripts=False)
s = bpy.context.scene
s.render.fps = 24; s.render.fps_base = 1.0; s.frame_start = 1; s.frame_end = 25; s.render.use_motion_blur = True
br = bpy.data.objects['Branches']; mod = br.modifiers['GeometryNodes']
sid = next(i.identifier for i in mod.node_group.interface.items_tree if getattr(i, 'item_type', '') == 'SOCKET' and i.name == 'Spread')
it = getattr(mod.properties.inputs, sid)
it.value = 0.2; br.keyframe_insert(data_path='modifiers["GeometryNodes"].properties.inputs.%s.value' % sid, frame=1)
it.value = 0.9; br.keyframe_insert(data_path='modifiers["GeometryNodes"].properties.inputs.%s.value' % sid, frame=25)
bpy.ops.mesh.primitive_cube_add(size=1, location=(3, 0, 0)); box = bpy.context.active_object; box.name = 'Box'
a = bpy.data.materials.new('RT_Glass'); a.use_nodes = True
p = a.node_tree.nodes['Principled BSDF']
p.inputs['Base Color'].default_value = (0.2, 0.4, 0.6, 1); p.inputs['Metallic'].default_value = 0.1; p.inputs['IOR'].default_value = 1.6
p.inputs['Transmission Weight'].default_value = 0.8; p.inputs['Alpha'].default_value = 0.9; p.inputs['Subsurface Weight'].default_value = 0.25
p.inputs['Emission Color'].default_value = (1, 0.5, 0.25, 1); p.inputs['Emission Strength'].default_value = 2.0
if p.inputs.get('Dispersion') is not None: p.inputs['Dispersion'].default_value = 0.3
nt = a.node_tree
v = nt.nodes.new('ShaderNodeValue'); v.name = 'Rough Key'; v.outputs[0].default_value = 0.1
m = nt.nodes.new('ShaderNodeMath'); m.operation = 'MULTIPLY'; m.inputs[1].default_value = 2.0
nt.links.new(v.outputs[0], m.inputs[0]); nt.links.new(m.outputs[0], p.inputs['Roughness'])
v.outputs[0].keyframe_insert('default_value', frame=1); v.outputs[0].default_value = 0.4; v.outputs[0].keyframe_insert('default_value', frame=25)
b = bpy.data.materials.new('RT_Rock'); b.use_nodes = True
q = b.node_tree.nodes['Principled BSDF']
tex = b.node_tree.nodes.new('ShaderNodeTexNoise'); tex.name = 'Rock Noise'; tex.inputs['Scale'].default_value = 8.0
ramp = b.node_tree.nodes.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].color = (0.05, 0.04, 0.03, 1); ramp.color_ramp.elements[1].color = (0.9, 0.8, 0.6, 1)
b.node_tree.links.new(tex.outputs['Fac'], ramp.inputs[0]); b.node_tree.links.new(ramp.outputs['Color'], q.inputs['Base Color'])
q.inputs['Roughness'].default_value = 0.7
box.data.materials.append(a); box.data.materials.append(b)
for i, pl in enumerate(box.data.polygons): pl.material_index = 1 if i < 2 else 0
bpy.ops.mesh.primitive_cube_add(size=4, location=(0, 0, 1)); fog = bpy.context.active_object; fog.name = 'Fog'
f = bpy.data.materials.new('RT_Fog'); f.use_nodes = True; ft = f.node_tree
for n in list(ft.nodes):
    if n.type != 'OUTPUT_MATERIAL': ft.nodes.remove(n)
pv = ft.nodes.new('ShaderNodeVolumePrincipled'); pv.inputs['Density'].default_value = 0.05; pv.inputs['Color'].default_value = (0.7, 0.8, 0.9, 1); pv.inputs['Anisotropy'].default_value = 0.4
ft.links.new(pv.outputs[0], ft.nodes['Material Output'].inputs['Volume']); fog.data.materials.append(f)
ld = bpy.data.lights.new('Key', 'POINT'); ld.energy = 100; ld.color = (1, 0.9, 0.8); ld.shadow_soft_size = 0.3
lo = bpy.data.objects.new('Key', ld); s.collection.objects.link(lo); lo.location = (2, -2, 3)
ld.keyframe_insert('energy', frame=1); ld.energy = 400; ld.keyframe_insert('energy', frame=25)
sd = bpy.data.lights.new('Spot', 'SPOT'); sd.energy = 50; sd.spot_size = 0.8; sd.spot_blend = 0.3
so = bpy.data.objects.new('Spot', sd); s.collection.objects.link(so); so.location = (0, 0, 5)
cd = bpy.data.cameras.new('Cam'); co = bpy.data.objects.new('Cam', cd); s.collection.objects.link(co); s.camera = co
co.location = (0, -8, 2); co.keyframe_insert('location', frame=1); co.location = (4, -8, 3); co.keyframe_insert('location', frame=25)
w = s.world or bpy.data.worlds.new('W'); s.world = w; w.use_nodes = True
bg = w.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (0.1, 0.2, 0.3, 1); bg.inputs['Strength'].default_value = 0.5
bpy.ops.wm.save_as_mainfile(filepath=sys.argv[2])
'''
G = {'work': 'rt', 'seq': 1}


def sha(p):
    return hashlib.sha256(pathlib.Path(p).read_bytes()).hexdigest()


def by(lst, name, key='name'):
    return next(x for x in lst if x.get(key) == name)


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음 — pip install bpy 뒤 돎')
class RtView(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix='cw-rt-')
        src = os.path.join(cls.tmp, 'a.blend'); shutil.copyfile(ASSET, src)
        cls.copy = os.path.join(cls.tmp, 'rt.blend')
        mk = os.path.join(cls.tmp, 'make.py'); pathlib.Path(mk).write_text(MAKE)
        out = subprocess.run([PY, mk, src, cls.copy], capture_output=True, text=True, timeout=300)
        assert os.path.isfile(cls.copy), out.stdout[-2000:] + out.stderr[-2000:]
        cls.sha0 = sha(cls.copy)

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def op(self, i=1):
        return {'id': i, 'gen': G, 'type': 'open', 'path': self.copy}

    def test_evaluate_fields(self):
        r = run([self.op(), {'id': 2, 'gen': G, 'type': 'evaluate'}, {'id': 3, 'gen': G, 'type': 'evaluate', 'enc': 'b64'},
                 {'id': 4, 'gen': G, 'type': 'evaluate', 'rt': False}])
        ev = r[2]
        self.assertTrue(ev['ok'], ev)
        g = by(ev['materials'], 'RT_Glass')
        self.assertEqual(g['baseColor'][:3], [0.2, 0.4, 0.6])
        self.assertAlmostEqual(g['ior'], 1.6, 5); self.assertAlmostEqual(g['transmission'], 0.8, 5); self.assertAlmostEqual(g['alpha'], 0.9, 5)
        self.assertAlmostEqual(g['metallic'], 0.1, 5); self.assertAlmostEqual(g['subsurface'], 0.25, 5)
        self.assertAlmostEqual(g['roughness'], 0.2, 5)  # Value 0.1 × Math 2 — 이어진 입력을 실제로 계산(근사 아님)
        self.assertNotIn('approx', g)
        self.assertEqual(g['emission'], [1.0, 0.5, 0.25]); self.assertAlmostEqual(g['emissionStrength'], 2.0, 5)
        if 'dispersion' in g:
            self.assertAlmostEqual(g['dispersion'], 0.3, 5)
        rock = by(ev['materials'], 'RT_Rock')
        self.assertIn('Rock Noise', rock['approx'])  # 텍스처 → 평균(근사)이라고 말함
        self.assertAlmostEqual(rock['roughness'], 0.7, 5)
        fog = by(ev['materials'], 'RT_Fog')
        self.assertTrue(fog['volumeOnly']); self.assertAlmostEqual(fog['volume']['density'], 0.05, 5); self.assertAlmostEqual(fog['volume']['anisotropy'], 0.4, 5)
        key = by(ev['lights'], 'Key')
        self.assertEqual(key['type'], 'POINT'); self.assertAlmostEqual(key['energy'], 100.0, 3); self.assertAlmostEqual(key['radius'], 0.3, 5)
        self.assertEqual(key['matrix'][3], 2.0); self.assertEqual(key['matrix'][11], 3.0)
        spot = by(ev['lights'], 'Spot')
        self.assertAlmostEqual(spot['spotSize'], 0.8, 5); self.assertAlmostEqual(spot['spotBlend'], 0.3, 5)
        w = ev['world']
        self.assertEqual(w['color'], [0.1, 0.2, 0.3]); self.assertAlmostEqual(w['strength'], 0.5, 5)
        self.assertEqual(w['fog']['source'], 'object:Fog'); self.assertAlmostEqual(w['fog']['height'], 3.0, 4)
        self.assertEqual(by(w['fogVolumes'], 'Fog', 'object')['box'], [[-2.0, -2.0, -1.0], [2.0, 2.0, 3.0]])
        box = by(ev['meshes'], 'Box', 'object')
        self.assertEqual(box['materials'], ['RT_Glass', 'RT_Rock'])
        fm = base64.b64decode(box['faceMaterial'])
        self.assertEqual(len(fm), len(box['indices']) // 3)
        self.assertEqual(sorted(fm).count(1), 4)  # 면 둘 = 삼각형 넷이 RT_Rock
        cam = by(ev['cameras'], 'Cam')
        self.assertAlmostEqual(cam['lens'], 50.0, 4); self.assertEqual(len(cam['clip']), 2)
        # enc b64: 같은 값(Float32) · 같은 삼각형
        b = by(r[3]['meshes'], 'Box', 'object')
        self.assertEqual(b['enc'], 'b64')
        pos = struct.unpack('<%df' % (len(base64.b64decode(b['positions'])) // 4), base64.b64decode(b['positions']))
        idx = struct.unpack('<%dI' % (len(base64.b64decode(b['indices'])) // 4), base64.b64decode(b['indices']))
        self.assertEqual(list(idx), box['indices'])
        self.assertTrue(all(abs(x - y) < 1e-4 for x, y in zip(pos, box['positions'])) and len(pos) == len(box['positions']))
        self.assertEqual(r[3]['measures'], ev['measures'])
        self.assertNotIn('materials', r[4]); self.assertNotIn('lights', r[4])

    def test_tracks_equal_independent_evaluation(self):
        r = run([self.op(), {'id': 2, 'gen': G, 'type': 'state'}, {'id': 3, 'gen': G, 'type': 'tracks', 'frames': [1, 25], 'step': 3},
                 {'id': 4, 'gen': G, 'type': 'state'}, {'id': 5, 'gen': G, 'type': 'frame', 'frame': 1}])
        t = r[3]
        self.assertTrue(t['ok'], t)
        self.assertEqual(r[2]['hash'], r[4]['hash'])  # 장면 그대로(모디파이어 켜짐·값 · 프레임)
        self.assertEqual(r[4]['state']['frame'], r[2]['state']['frame'])
        tr = {(x['target'], x['path']): x for x in t['tracks']}
        self.assertIn(('Branches', 'geometry'), tr)
        self.assertNotIn(('Box', 'matrix'), tr)  # 안 움직이는 것은 트랙 없음
        self.assertNotIn(('Box', 'geometry'), tr)
        for k in (('Key', 'energy'), ('Cam', 'matrix'), ('RT_Glass', 'material:RT_Glass:roughness'), ('RT_Glass', 'material:RT_Glass:node:nodes["Rough Key"].outputs[0].default_value')):
            self.assertIn(k, tr)
        reqs, frames = [self.op()], [1, 7, 13, 25]
        for i, f in enumerate(frames):
            reqs += [{'id': 10 + 2 * i, 'gen': G, 'type': 'frame', 'frame': f}, {'id': 11 + 2 * i, 'gen': G, 'type': 'evaluate', 'objects': ['Box']}]
        ind = run(reqs)

        def at(track, f):
            n = track['size']; k = (f - track['frames'][0]) // track['step']
            return track['values'][k * n:(k + 1) * n]
        for i, f in enumerate(frames):
            ev = ind[11 + 2 * i]
            self.assertAlmostEqual(at(tr[('Key', 'energy')], f)[0], by(ev['lights'], 'Key')['energy'], 4)
            self.assertEqual(at(tr[('Cam', 'matrix')], f), by(ev['cameras'], 'Cam')['matrix'])
            self.assertAlmostEqual(at(tr[('RT_Glass', 'material:RT_Glass:roughness')], f)[0], by(ev['materials'], 'RT_Glass')['roughness'], 6)
        self.assertEqual(t['fps'], 24.0)

    def test_render_timing_and_motion_blur_off_for_one_frame(self):
        outs = [os.path.join(self.tmp, 'mb-%d.png' % i) for i in range(2)]
        rq = {'gen': G, 'type': 'render', 'width': 16, 'height': 16, 'samples': 1, 'engine': 'CYCLES', 'frame': 7}
        r = run([self.op(), {'id': 2, 'gen': G, 'type': 'state'}, {'id': 3, **rq, 'out': outs[0]}, {'id': 4, **rq, 'out': outs[1], 'motionBlur': False}, {'id': 5, 'gen': G, 'type': 'state'}], timeout=600)
        self.assertTrue(r[3]['ok'], r[3]); self.assertTrue(r[4]['ok'], r[4])
        self.assertTrue(r[3]['look']['motionBlur']); self.assertFalse(r[4]['look']['motionBlur'])  # 한 장만 끔 — 답에 그대로 적힘
        for k in ('frameSet', 'render', 'restore'):
            self.assertGreaterEqual(r[3]['timing'][k], 0.0)
        self.assertEqual(r[2]['hash'], r[5]['hash'])  # 장면(움직임 흐림 설정 포함 프레임) 그대로
        for o in outs:
            os.remove(o)

    def test_known_topology_skips_indices(self):
        r = run([self.op(), {'id': 2, 'gen': G, 'type': 'evaluate', 'known': {}, 'knownTopo': {}, 'objects': ['Box']}])
        box = by(r[2]['meshes'], 'Box', 'object')
        r2 = run([self.op(), {'id': 2, 'gen': G, 'type': 'evaluate', 'known': {}, 'knownTopo': {'Box': box['topo']}, 'objects': ['Box']},
                  {'id': 3, 'gen': G, 'type': 'evaluate', 'known': {}, 'knownTopo': {'Box': 'other'}, 'objects': ['Box']}])
        same = by(r2[2]['meshes'], 'Box', 'object')
        self.assertTrue(same['topoSame']); self.assertNotIn('indices', same); self.assertEqual(same['positions'], box['positions'])
        self.assertEqual(r2[2]['measures'], r[2]['measures'])  # 재기는 삼각형으로 그대로 잼
        diff = by(r2[3]['meshes'], 'Box', 'object')
        self.assertNotIn('topoSame', diff); self.assertEqual(diff['indices'], box['indices'])

    def test_material_cache_same_answer_and_follows_edits(self):
        """TIDE-SKILLS-01: material_cached — 같은 노드 그물·값이면 앞 답(같은 값) · 노드 값을 고치면 다시 셈(낡은 답 없음) · 받은 답을 고쳐도 저장본 그대로."""
        code = r"""import bpy, sys, json, time
sys.path.insert(0, %r)
import blender_rt as rt
m = bpy.data.materials.new('C'); m.use_nodes = True
p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
nz = m.node_tree.nodes.new('ShaderNodeTexNoise'); m.node_tree.links.new(nz.outputs['Color'], p.inputs['Base Color'])
p.inputs['Roughness'].default_value = 0.3
a = rt.material_cached(m); a['roughness'] = 99.0
b = rt.material_cached(m)
p.inputs['Roughness'].default_value = 0.7
c = rt.material_cached(m)
print('JSON' + json.dumps({'b': b['roughness'], 'c': c['roughness'], 'same': rt.material(m) == c}))
""" % str(pathlib.Path(__file__).resolve().parents[1])
        out = subprocess.run([PY, '-c', code], capture_output=True, text=True, timeout=300).stdout
        r = json.loads(next(l for l in out.splitlines() if l.startswith('JSON'))[4:])
        self.assertAlmostEqual(r['b'], 0.3, places=4)  # 앞 답을 고쳐도(99) 저장본 그대로
        self.assertAlmostEqual(r['c'], 0.7, places=4)  # 값을 고치면 다시 셈
        self.assertTrue(r['same'])

    def test_tracks_bad_request(self):
        r = run([self.op(), {'id': 2, 'gen': G, 'type': 'tracks', 'frames': [5, 1]}, {'id': 3, 'gen': G, 'type': 'tracks', 'frames': [1, 30000000]}])
        self.assertEqual(r[2]['code'], 'bad-request'); self.assertFalse(r[3]['ok'])

    def test_bake_files_key_reuse_scene_unchanged(self):
        d = os.path.join(self.tmp, 'bake')
        bk = {'gen': G, 'type': 'bake', 'dir': d, 'objects': ['Box'], 'size': 64, 'samples': 1}
        r = run([self.op(), {'id': 2, 'gen': G, 'type': 'state'}, {'id': 3, **bk}, {'id': 4, 'gen': G, 'type': 'state'}, {'id': 5, **bk},
                 {'id': 6, 'gen': G, 'type': 'trace', 'what': 'object', 'object': 'Box'}], timeout=900)
        self.assertTrue(r[3]['ok'], r[3])
        b = r[3]['bakes'][0]
        self.assertFalse(b['reused'], b)
        for ch in ('baseColor', 'roughness', 'normal'):
            p = b['maps'][ch]
            self.assertTrue(os.path.isfile(p) and pathlib.Path(p).read_bytes()[:4] == b'\x89PNG', p)
        mesh = json.loads(pathlib.Path(b['mesh']).read_text())
        self.assertEqual(len(mesh['uvs']) // 2, len(mesh['positions']) // 3)
        self.assertEqual(len(mesh['indices']), 36)  # 상자 12삼각형
        self.assertTrue(all(0.0 <= u <= 1.0 for u in mesh['uvs']))
        self.assertEqual(sorted(base64.b64decode(mesh['faceMaterial'])).count(1), 4)
        self.assertEqual(r[2]['hash'], r[4]['hash'])  # 장면 상태 그대로
        self.assertTrue(r[5]['bakes'][0]['reused']); self.assertEqual(r[5]['bakes'][0]['key'], b['key'])
        self.assertEqual(sha(self.copy), self.sha0)  # 사본 파일 바이트 그대로
        # 다른 실행기에서도 같은 열쇠(장면·재질·설정이 같으면) — 파일을 다시 쓰지 않음
        mt = os.path.getmtime(b['maps']['baseColor'])
        r2 = run([self.op(), {'id': 2, **bk}], timeout=900)
        self.assertEqual(r2[2]['bakes'][0]['key'], b['key']); self.assertTrue(r2[2]['bakes'][0]['reused'])
        self.assertEqual(os.path.getmtime(b['maps']['baseColor']), mt)
        # 재질 값을 바꾸면 다른 열쇠
        edit = {'op': 'set-input', 'ref': {'object': 'Box', 'modifier': '', 'group': 'RT_Rock', 'material': 'RT_Rock'}, 'node': 'Principled BSDF', 'socket': 2, 'value': 0.3}
        r3 = run([self.op(), {'id': 2, 'gen': G, 'type': 'edit', 'edits': [edit]}, {'id': 3, **bk}], timeout=900)
        self.assertTrue(r3[2]['ok'], r3[2])
        self.assertNotEqual(r3[3]['bakes'][0]['key'], b['key'])
        shutil.rmtree(d, ignore_errors=True)


if __name__ == '__main__':
    unittest.main()
