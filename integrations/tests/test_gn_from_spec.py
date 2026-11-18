"""PRINCIPLE-EXPORT-01 — gn_from_spec.py가 **진짜 Blender**(bpy 모듈)로 새 .blend를 짓고, 제품 사이드카가 다시 읽어 평가한 높이가 식 값과 같은지.
bpy가 없으면 건너뜀(통과 아님). 덮어쓰기 거절 · 모르는 연산 거절도 확인."""
import json
import math
import os
import pathlib
import subprocess
import sys
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
BUILD = ROOT / 'integrations' / 'blender-embed' / 'gn_from_spec.py'
SIDECAR = ROOT / 'integrations' / 'blender_sidecar.py'
PY = os.environ.get('CW_BPY_PYTHON', sys.executable)


def _has_bpy():
    try:
        return subprocess.run([PY, '-c', 'import bpy'], capture_output=True, timeout=120).returncode == 0
    except (OSError, subprocess.TimeoutExpired):
        return False


SPEC = {'version': 1, 'input': 'x', 'source': 'sin(x * 3) * 0.5 + 0.25',
        'nodes': [{'id': 'm1', 'op': 'MULTIPLY', 'args': ['x', 3]}, {'id': 'm2', 'op': 'SINE', 'args': [{'ref': 'm1'}]},
                  {'id': 'm3', 'op': 'MULTIPLY', 'args': [{'ref': 'm2'}, 0.5]}, {'id': 'm4', 'op': 'ADD', 'args': [{'ref': 'm3'}, 0.25]}], 'out': {'ref': 'm4'}}


@unittest.skipUnless(_has_bpy(), 'bpy(Blender 모듈)가 없음')
class GnFromSpec(unittest.TestCase):
    def test_build_read_evaluate(self):
        with tempfile.TemporaryDirectory() as d:
            spec, blend = os.path.join(d, 's.json'), os.path.join(d, 'out.blend')
            with open(spec, 'w', encoding='utf-8') as f:
                json.dump(SPEC, f)
            r = subprocess.run([PY, str(BUILD), spec, blend], capture_output=True, text=True, timeout=600)
            self.assertEqual(r.returncode, 0, r.stderr[-800:])
            again = subprocess.run([PY, str(BUILD), spec, blend], capture_output=True, text=True, timeout=600)
            self.assertNotEqual(again.returncode, 0)  # 있는 파일은 덮어쓰지 않음
            gen, ref = {'work': 't', 'seq': 1}, {'object': 'Export', 'modifier': 'GeometryNodes', 'group': 'CW_Export'}
            reqs = [{'id': 1, 'gen': gen, 'type': 'open', 'path': blend}, {'id': 2, 'gen': gen, 'type': 'read'}]
            xs = [-1.0, 0.0, 0.4, 2.0]
            for i, x in enumerate(xs):
                reqs += [{'id': 10 + 2 * i, 'gen': gen, 'type': 'edit', 'edits': [{'op': 'set-interface', 'ref': ref, 'input': 'x', 'value': x}]},
                         {'id': 11 + 2 * i, 'gen': gen, 'type': 'evaluate', 'objects': ['Export']}]
            out = subprocess.run([PY, str(SIDECAR), '--stdio'], input='\n'.join(json.dumps(q) for q in reqs) + '\n', capture_output=True, text=True, timeout=600)
            rep = {j['id']: j for j in (json.loads(l[4:]) for l in out.stdout.splitlines() if l.startswith('CWJ ')) if 'id' in j}
            group = next(g for g in rep[2]['scene']['groups'] if g['name'] == 'CW_Export')
            self.assertEqual([n['operation'] for n in group['nodes'] if n['type'] == 'ShaderNodeMath'], ['MULTIPLY', 'SINE', 'MULTIPLY', 'ADD'])
            for i, x in enumerate(xs):
                z = rep[11 + 2 * i]['meshes'][0]['positions'][2::3]
                self.assertTrue(all(abs(v - z[0]) < 1e-9 for v in z))
                self.assertAlmostEqual(z[0], math.sin(x * 3) * 0.5 + 0.25, delta=2e-5)

    def test_rejects_unknown_op(self):
        with tempfile.TemporaryDirectory() as d:
            spec = os.path.join(d, 's.json')
            with open(spec, 'w', encoding='utf-8') as f:
                json.dump({**SPEC, 'nodes': [{'id': 'm1', 'op': 'EVAL', 'args': ['x']}], 'out': {'ref': 'm1'}}, f)
            r = subprocess.run([PY, str(BUILD), spec, os.path.join(d, 'o.blend')], capture_output=True, text=True, timeout=600)
            self.assertNotEqual(r.returncode, 0)
            self.assertFalse(os.path.exists(os.path.join(d, 'o.blend')))

    def test_v2_slice_inputs_time_clamp_and_frame_label(self):
        """ISOLATE-01: version 2(입력 여럿 · Scene Time · clamp) — 진짜 Blender 값이 Blender 수학 노드 뜻과 같음. 사이드카가 Frame 라벨을 읽어 줌."""
        spec2 = {'version': 2, 'inputs': ['x', 'speed'], 'source': 't',
                 'nodes': [{'id': 'a', 'op': 'MULTIPLY', 'args': [{'in': 'x'}, 1.5, 0.5]},
                           {'id': 'b', 'op': 'MULTIPLY_ADD', 'args': [{'ref': 'a'}, {'in': 'speed'}, {'time': 'seconds'}]},
                           {'id': 'c', 'op': 'ADD', 'clamp': True, 'args': [{'ref': 'b'}, 0.2, 0.5]}], 'out': {'ref': 'c'}}
        with tempfile.TemporaryDirectory() as d:
            sp, blend = os.path.join(d, 's.json'), os.path.join(d, 'v2.blend')
            with open(sp, 'w', encoding='utf-8') as f:
                json.dump(spec2, f)
            r = subprocess.run([PY, str(BUILD), sp, blend], capture_output=True, text=True, timeout=600)
            self.assertEqual(r.returncode, 0, r.stderr[-800:])
            bad = os.path.join(d, 'bad.json')
            with open(bad, 'w', encoding='utf-8') as f:
                json.dump({**spec2, 'nodes': [{'id': 'a', 'op': 'ADD', 'args': [{'in': 'nope'}, 1, 0]}], 'out': {'ref': 'a'}}, f)
            self.assertNotEqual(subprocess.run([PY, str(BUILD), bad, os.path.join(d, 'b.blend')], capture_output=True, timeout=600).returncode, 0)
            # Frame 라벨: 지은 파일에 Frame 하나를 더해 다른 사본으로 저장(사이드카가 읽는지)
            framed = os.path.join(d, 'framed.blend')
            script = ("import bpy\nbpy.ops.wm.open_mainfile(filepath=%r)\nt=bpy.data.node_groups['CW_Export']\nfr=t.nodes.new('NodeFrame'); fr.label='원리 · 시험'\n"
                      "t.nodes['a'].parent=fr\nbpy.ops.wm.save_as_mainfile(filepath=%r, check_existing=False, compress=False)\n") % (blend, framed)
            self.assertEqual(subprocess.run([PY, '-c', script], capture_output=True, timeout=600).returncode, 0)
            gen, ref = {'work': 't', 'seq': 1}, {'object': 'Export', 'modifier': 'GeometryNodes', 'group': 'CW_Export'}
            cases = [(0.2, 1.0), (-0.1, 1.0), (0.3, 0.8), (0.4, 2.0), (-1.0, 0.5)]  # 가운데 셋은 clamp 안쪽, 끝 둘은 1·0으로 막힘
            reqs = [{'id': 1, 'gen': gen, 'type': 'open', 'path': framed}, {'id': 2, 'gen': gen, 'type': 'read'}]
            for i, (x, s) in enumerate(cases):
                reqs += [{'id': 10 + 2 * i, 'gen': gen, 'type': 'edit', 'edits': [{'op': 'set-interface', 'ref': ref, 'input': 'x', 'value': x}, {'op': 'set-interface', 'ref': ref, 'input': 'speed', 'value': s}]},
                         {'id': 11 + 2 * i, 'gen': gen, 'type': 'evaluate', 'objects': ['Export']}]
            out = subprocess.run([PY, str(SIDECAR), '--stdio'], input='\n'.join(json.dumps(q) for q in reqs) + '\n', capture_output=True, text=True, timeout=600)
            rep = {j['id']: j for j in (json.loads(l[4:]) for l in out.stdout.splitlines() if l.startswith('CWJ ')) if 'id' in j}
            group = next(g for g in rep[2]['scene']['groups'] if g['name'] == 'CW_Export')
            self.assertEqual(next(n for n in group['nodes'] if n['name'] == 'a').get('frame'), '원리 · 시험')
            self.assertNotIn('frame', next(n for n in group['nodes'] if n['name'] == 'b'))
            self.assertTrue(any(n['type'] == 'GeometryNodeInputSceneTime' for n in group['nodes']))
            sec = 1 / 24  # 새 장면: 1번 프레임 · 24fps
            for i, (x, s) in enumerate(cases):
                z = rep[11 + 2 * i]['meshes'][0]['positions'][2::3]
                self.assertAlmostEqual(z[0], min(1.0, max(0.0, x * 1.5 * s + sec + 0.2)), delta=2e-5)


if __name__ == '__main__':
    unittest.main()
