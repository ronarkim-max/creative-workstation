"""VIEW3D-05 ⑤(FINAL 3절 'GN 존·그룹 노드' — 사용자 승인) — **진짜 Blender**(bpy 모듈). bpy가 없으면 건너뜀(통과 아님).

확인: ① 사이드카 읽기에 존 입력 노드의 짝(zone.kind·output — Blender paired_output)이 실림(반복·시뮬레이션)
② 존 안 노드 값(반복 횟수)을 기존 set-input으로 고치면 평가 결과가 실제로 바뀜
③ 그룹 노드 안쪽 그룹을 ref.group = 그 그룹 이름으로 고치면(앱이 이제 보내는 것) 결과가 바뀌고, 되돌리기로 장면 지문이 처음과 같음.
"""
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from test_blender_sidecar import HAS_BPY, PY, run  # noqa: E402

# Box(GN): Cube → [반복 존: Transform(z +Step)] → Join with Inner group(Transform z by Lift) → 출력 · 시뮬레이션 존 하나(따로 — 짝 읽기만)
MAKE = '''
import bpy, sys
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.mesh.primitive_cube_add(size=1); ob = bpy.context.object; ob.name = 'Box'
def tree(name):
    t = bpy.data.node_groups.new(name, 'GeometryNodeTree')
    t.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    t.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    return t, t.nodes.new('NodeGroupInput'), t.nodes.new('NodeGroupOutput')
inner, iin, iout = tree('Inner')
tr = inner.nodes.new('GeometryNodeTransform'); tr.name = 'Lift'; tr.inputs['Translation'].default_value = (0, 0, 1)
inner.links.new(iin.outputs[0], tr.inputs['Geometry']); inner.links.new(tr.outputs['Geometry'], iout.inputs[0])
t, gin, gout = tree('Main')
ri = t.nodes.new('GeometryNodeRepeatInput'); ri.name = 'Repeat Input'; ro = t.nodes.new('GeometryNodeRepeatOutput'); ro.name = 'Repeat Output'; ri.pair_with_output(ro)
ri.inputs['Iterations'].default_value = 2
step = t.nodes.new('GeometryNodeTransform'); step.name = 'Step'; step.inputs['Translation'].default_value = (0, 0, 0.5)
t.links.new(gin.outputs[0], ri.inputs['Geometry']); t.links.new(ri.outputs['Geometry'], step.inputs['Geometry'])
t.links.new(step.outputs['Geometry'], ro.inputs['Geometry'])
g = t.nodes.new('GeometryNodeGroup'); g.name = 'Inner Group'; g.node_tree = inner
t.links.new(ro.outputs['Geometry'], g.inputs[0]); t.links.new(g.outputs[0], gout.inputs[0])
si = t.nodes.new('GeometryNodeSimulationInput'); si.name = 'Sim In'; so = t.nodes.new('GeometryNodeSimulationOutput'); so.name = 'Sim Out'; si.pair_with_output(so)
m = ob.modifiers.new('GeometryNodes', 'NODES'); m.node_group = t
bpy.ops.wm.save_as_mainfile(filepath=sys.argv[1])
'''


def zmax(reply):
    m = next(m for m in reply['meshes'] if m.get('object') == 'Box' or m.get('name') == 'Box')
    return max(m['positions'][2::3])


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음 — pip install bpy 뒤 돎')
class GnZonesRealBlender(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp(prefix='cw-gnzone-')
        cls.copy = os.path.join(cls.tmp, 'scene.blend')
        out = subprocess.run([PY, '-c', MAKE, cls.copy], capture_output=True, text=True, timeout=180)
        assert out.returncode == 0, out.stdout[-2000:] + out.stderr[-2000:]
        g = {'work': 'z1', 'seq': 1}
        main = {'object': 'Box', 'modifier': 'GeometryNodes', 'group': 'Main'}
        inner = {'object': 'Box', 'modifier': 'GeometryNodes', 'group': 'Inner'}
        cls.r = run([
            {'id': 1, 'gen': g, 'type': 'open', 'path': cls.copy}, {'id': 11, 'gen': g, 'type': 'read'},
            {'id': 2, 'gen': g, 'type': 'evaluate'}, {'id': 3, 'gen': g, 'type': 'state'},
            {'id': 4, 'gen': g, 'type': 'edit', 'edits': [{'op': 'set-input', 'ref': main, 'node': 'Repeat Input', 'socket': 0, 'value': 4}]},
            {'id': 5, 'gen': g, 'type': 'evaluate'},
            {'id': 6, 'gen': g, 'type': 'edit', 'edits': [{'op': 'set-input', 'ref': inner, 'node': 'Lift', 'socket': 2, 'value': [0, 0, 3]}]},
            {'id': 7, 'gen': g, 'type': 'evaluate'},
            {'id': 8, 'gen': g, 'type': 'edit', 'edits': [{'op': 'set-input', 'ref': inner, 'node': 'Lift', 'socket': 2, 'value': [0, 0, 1]}]},
            {'id': 9, 'gen': g, 'type': 'edit', 'edits': [{'op': 'set-input', 'ref': main, 'node': 'Repeat Input', 'socket': 0, 'value': 2}]},
            {'id': 10, 'gen': g, 'type': 'state'},
        ])
        cls.open = cls.r[11]

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def test_read_has_zone_pairs_and_inner_group(self):
        groups = {x['name']: x for x in self.open['scene']['groups']}
        self.assertIn('Inner', groups)  # 안쪽 그룹도 읽힘(열 수 있음)
        nodes = {n['name']: n for n in groups['Main']['nodes']}
        self.assertEqual(nodes['Repeat Input']['zone'], {'kind': 'repeat', 'output': 'Repeat Output'})
        self.assertEqual(nodes['Sim In']['zone'], {'kind': 'simulation', 'output': 'Sim Out'})
        self.assertNotIn('zone', nodes['Repeat Output'])
        self.assertEqual(nodes['Inner Group']['group'], 'Inner')

    def test_zone_value_and_inner_group_edits_change_result(self):
        for k in (4, 6, 8, 9):
            self.assertTrue(self.r[k]['ok'], self.r[k])
        z0, z1, z2 = zmax(self.r[2]), zmax(self.r[5]), zmax(self.r[7])
        self.assertAlmostEqual(z0, 0.5 + 2 * 0.5 + 1, places=4)  # 반복 2번 × 0.5 + 안쪽 Lift 1
        self.assertAlmostEqual(z1, 0.5 + 4 * 0.5 + 1, places=4)  # 존 안 값(반복 4)
        self.assertAlmostEqual(z2, 0.5 + 4 * 0.5 + 3, places=4)  # 안쪽 그룹 값(Lift 3) — ref.group = 'Inner'

    def test_undo_restores_scene(self):
        self.assertEqual(self.r[10]['hash'], self.r[3]['hash'])


if __name__ == '__main__':
    unittest.main()
