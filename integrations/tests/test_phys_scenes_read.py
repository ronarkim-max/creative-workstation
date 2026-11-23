# SPDX-License-Identifier: GPL-3.0-or-later
'''PHYS-TO-MAX-01 — phys_scenes.py builds NEW .blend files; gn_sim_read.py reads their node graph without running scripts and steps
frames with the real bpy. Grade: integration (real bpy). Skipped when bpy is missing.'''
import json
import os
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SCENES = os.path.join(HERE, '..', 'blender-embed', 'phys_scenes.py')
READER = os.path.join(HERE, '..', 'blender-embed', 'gn_sim_read.py')
try:
    import bpy  # noqa: F401
    HAVE = True
except Exception:
    HAVE = False


def call(script, *args):
    return subprocess.run([sys.executable, script, *args], capture_output=True, text=True, timeout=600)


def tagged(r, tag):
    line = next(l for l in r.stdout.splitlines() if l.startswith(tag + ' '))
    return json.loads(line[len(tag) + 1:])


@unittest.skipUnless(HAVE, 'bpy module not installed')
class PhysScenes(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.dir = os.path.join(cls.tmp.name, 'scenes')
        r = call(SCENES, cls.dir)
        assert r.returncode == 0, r.stderr[-800:]

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_spring_matches_hand_written_euler(self):
        got = tagged(call(READER, 'run', os.path.join(self.dir, 'spring.blend'), '48'), 'CW_SIM_RUN')['values']
        p, v, want = 1.0, 0.0, []
        for n in range(48):
            dt = 0.0 if n == 0 else 1.0 / 24.0
            v = v + (-9.0 * p - 0.4 * v) * dt
            p = p + v * dt
            want.append(p)
        self.assertLess(max(abs(a - b) for a, b in zip(got, want)), 1e-5)

    def test_group_input_x_changes_the_driven_oscillator(self):
        blend = os.path.join(self.dir, 'driven.blend')
        a = tagged(call(READER, 'run', blend, '60', '0'), 'CW_SIM_RUN')['values']
        b = tagged(call(READER, 'run', blend, '60', '0.3'), 'CW_SIM_RUN')['values']
        self.assertGreater(max(abs(p - q) for p, q in zip(a, b)), 1e-3)

    def test_read_dumps_zone_and_outside_physics_without_touching_the_file(self):
        blend = os.path.join(self.dir, 'spring.blend')
        before = os.path.getmtime(blend)
        rd = tagged(call(READER, 'read', blend), 'CW_SIM_READ')
        g = rd['objects'][0]['modifiers'][0]['group']
        sim = next(n for n in g['nodes'] if n['type'] == 'GeometryNodeSimulationOutput')
        self.assertEqual([s['name'] for s in sim['state_items']], ['Geometry', 'p', 'v'])
        self.assertEqual(rd['fps'], 24.0)
        self.assertEqual(os.path.getmtime(blend), before)
        cloth = tagged(call(READER, 'read', os.path.join(self.dir, 'cloth.blend')), 'CW_SIM_READ')
        self.assertEqual([m['type'] for m in cloth['objects'][0]['modifiers']], ['CLOTH'])
        rigid = tagged(call(READER, 'read', os.path.join(self.dir, 'rigid.blend')), 'CW_SIM_READ')
        self.assertTrue(rigid['objects'][0]['rigid_body'])

    def test_builder_refuses_to_overwrite(self):
        r = call(SCENES, self.dir)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('refusing to overwrite', r.stderr + r.stdout)


if __name__ == '__main__':
    unittest.main()
