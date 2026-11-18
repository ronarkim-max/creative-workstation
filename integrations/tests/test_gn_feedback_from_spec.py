# SPDX-License-Identifier: GPL-3.0-or-later
'''MAX-FEEDBACK-01 — gn_feedback_from_spec.py with the real bpy module: a spec becomes a NEW .blend whose Simulation Zone runs the recurrence;
stepping frames 1..N reads what Blender really computed. Grade: integration (real bpy). Skipped when bpy is missing.'''
import json
import os
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.join(HERE, '..', 'blender-embed', 'gn_feedback_from_spec.py')
try:
    import bpy  # noqa: F401
    HAVE = True
except Exception:
    HAVE = False


def run(*args):
    return subprocess.run([sys.executable, SCRIPT, *args], capture_output=True, text=True, timeout=300)


def values(blend, n, x=None):
    r = run('run', blend, str(n), *([] if x is None else [str(x)]))
    line = next(l for l in r.stdout.splitlines() if l.startswith('CW_FEEDBACK_RUN '))
    return json.loads(line[16:])


@unittest.skipUnless(HAVE, 'bpy module not installed')
class GnFeedback(unittest.TestCase):
    def build(self, d, spec):
        sp, out = os.path.join(d, 's.json'), os.path.join(d, 'o.blend')
        with open(sp, 'w', encoding='utf-8') as f:
            json.dump(spec, f)
        r = run('build', sp, out)
        return r, sp, out

    def test_comb_impulse_three_steps(self):
        with tempfile.TemporaryDirectory() as d:
            r, sp, out = self.build(d, {'version': 1, 'kind': 'feedback', 'steps': 3, 'init': 0, 'ops': [{'k': 'mul', 'c': 0.9}, {'k': 'mix', 'form': 'x+v'}], 'input': {'mode': 'impulse', 'amp': 1}})
            self.assertIn('CW_FEEDBACK ok', r.stdout, r.stderr[-400:])
            got = values(out, 10)
            want = [1, 0, 0, 0.9, 0, 0, 0.81, 0, 0, 0.729]
            self.assertEqual(got['states'], ['Geometry', 's1', 's2', 's3'])
            self.assertIn('GeometryNodeSimulationOutput', got['nodes'])
            for a, b in zip(got['values'], want):
                self.assertAlmostEqual(a, b, places=5)
            # never overwrites
            self.assertNotEqual(run('build', sp, out).returncode, 0)

    def test_socket_input_and_init(self):
        with tempfile.TemporaryDirectory() as d:
            _, _, out = self.build(d, {'version': 1, 'kind': 'feedback', 'steps': 1, 'init': 0, 'ops': [{'k': 'mul', 'c': 0.5}, {'k': 'mix', 'form': 'x+v'}], 'input': {'mode': 'socket'}})
            got = values(out, 4, 0.25)['values']  # y = 0.25 + 0.5 y[n-1]
            for a, b in zip(got, [0.25, 0.375, 0.4375, 0.46875]):
                self.assertAlmostEqual(a, b, places=6)
        with tempfile.TemporaryDirectory() as d:
            _, _, out = self.build(d, {'version': 1, 'kind': 'feedback', 'steps': 1, 'init': 1, 'ops': [{'k': 'mul', 'c': 0.85}], 'input': {'mode': 'socket'}})
            got = values(out, 3)['values']
            for a, b in zip(got, [0.85, 0.7225, 0.614125]):
                self.assertAlmostEqual(a, b, places=6)

    def test_refuses_bad_specs(self):
        with tempfile.TemporaryDirectory() as d:
            for bad in ({'version': 1, 'kind': 'feedback', 'steps': 0, 'ops': [{'k': 'mul', 'c': 1}]}, {'version': 1, 'kind': 'feedback', 'steps': 2, 'init': 1, 'ops': [{'k': 'mul', 'c': 1}]},
                        {'version': 1, 'kind': 'feedback', 'steps': 1, 'ops': [{'k': 'exec', 'c': 'import os'}]}, {'version': 1, 'kind': 'feedback', 'steps': 1, 'ops': [{'k': 'mul', 'c': 'nan'}]}):
                r, _, out = self.build(d, bad)
                self.assertNotEqual(r.returncode, 0)
                self.assertFalse(os.path.exists(out))


if __name__ == '__main__':
    unittest.main()
