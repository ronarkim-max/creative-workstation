"""TRACE-01(PK-06 · 노션 6절) — 내장 Blender 사이드카의 `trace` 요청을 **진짜 Blender**(bpy 모듈)로 확인. bpy가 없으면 건너뜀(통과 아님).

장면: app/e2e/assets/blend/make_trace_scenes.py가 그 자리에서 만드는 다섯(가림 · 컬렉션 인스턴스 · GN 인스턴스 · GN 없는 모디파이어 더미 · 두 겹 GN) + 정답표.
확인: ① 카메라마다 겨눈 점에서 맞는 물체(가려지면 가린 물체 · 인스턴스는 주인 + 원본 · 빈 곳은 없음) — 정답표 전부
② 고른 물체의 구조(모디파이어 차례·가리키는 물체 · GN 그룹(안쪽 그룹 포함) · 재질 · 부모 · 데이터 공유 · 인스턴스 원본) + 근거 등급(구조/측정)
③ 꺼 보기(ablate): 노드·연결·입력을 하나씩 끄고 실제 메시 변화 · 길 없는 노드는 변화 0 · 끝나면 장면이 처음과 같음(restored) · 사본 파일 지문 그대로
"""
import hashlib
import json
import pathlib
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from test_blender_sidecar import HAS_BPY, PY, run  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
MAKE = ROOT / 'app' / 'e2e' / 'assets' / 'blend' / 'make_trace_scenes.py'
G = {'work': 'trace', 'seq': 1}


def sha(p):
    return hashlib.sha256(pathlib.Path(p).read_bytes()).hexdigest()


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음 — pip install bpy 뒤 돎')
class TraceRealBlender(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        out = subprocess.run([PY, str(MAKE), cls.tmp.name], capture_output=True, text=True, timeout=600)
        assert out.returncode == 0, out.stdout[-2000:] + out.stderr[-2000:]
        cls.dir = pathlib.Path(cls.tmp.name)
        cls.truth = json.loads((cls.dir / 'truth.json').read_text(encoding='utf-8'))

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def ask(self, scene, bodies):
        path = str(self.dir / (scene + '.blend'))
        reqs = [{'id': 1, 'gen': G, 'type': 'open', 'path': path}] + [dict(id=i + 2, gen=G, **b) for i, b in enumerate(bodies)]
        r = run(reqs)
        self.assertTrue(r[1]['ok'], r[1])
        return [r[i + 2] for i in range(len(bodies))]

    def test_picks_match_truth_in_every_scene_and_camera(self):
        total = 0
        for scene, t in self.truth.items():
            replies = self.ask(scene, [{'type': 'trace', 'what': 'pick', 'camera': p['camera'], 'x': p['x'], 'y': p['y']} for p in t['picks']])
            for p, r in zip(t['picks'], replies):
                self.assertTrue(r['ok'], (scene, p, r))
                got = r['pick']
                where = '%s %s %s' % (scene, p['camera'], p['why'])
                if p['expect'] is None:
                    self.assertFalse(got['hit'], where)
                else:
                    self.assertTrue(got['hit'], where)
                    self.assertEqual(got['object'], p['expect'], where)
                    self.assertEqual(got.get('source'), p.get('source'), where)
                total += 1
        self.assertGreaterEqual(total, 20)

    def test_object_structure_rows_with_grades(self):
        def rows(scene, obj):
            r = self.ask(scene, [{'type': 'trace', 'what': 'object', 'object': obj}])[0]
            self.assertTrue(r['ok'], r)
            return r['trace']['rows'], r['trace']
        tower, _ = rows('trace-stack', 'Tower')
        mods = [x for x in tower if x['kind'] == 'modifier']
        self.assertEqual([(m['name'], m['modType'], m['index']) for m in mods], [('Array', 'ARRAY', 0), ('Bevel', 'BEVEL', 1), ('Subdivision', 'SUBSURF', 2)])
        self.assertTrue(any(x['kind'] == 'modifier-ref' and x['name'] == 'ArrayOffset' and x['modifier'] == 'Array' for x in tower))
        self.assertEqual([x['name'] for x in tower if x['kind'] == 'parent'], ['Rig', 'Root'])
        self.assertEqual([x['name'] for x in tower if x['kind'] == 'material'], ['TowerPaint', 'TowerTrim'])
        self.assertTrue(all(x['grade'] == 'structure' for x in tower))
        plain, _ = rows('trace-stack', 'Plain')
        self.assertEqual([x['kind'] for x in plain], ['data'])  # nothing invented for an object with no modifiers
        shell, _ = rows('trace-nested', 'Shell')
        mod = next(x for x in shell if x['kind'] == 'modifier')
        self.assertEqual((mod['group'], mod['groups']), ('CW_Outer', ['CW_Outer', 'CW_Inner']))
        self.assertTrue(any(x['kind'] == 'modifier-ref' and x['name'] == 'ShellSkin' and x['idType'] == 'Material' for x in shell))
        self.assertEqual(next(x for x in shell if x['kind'] == 'data')['sharedWith'], ['ShellTwin'])
        scatter, _ = rows('trace-gn-instance', 'Scatter')
        # Object Info default (geometry only): evaluation cannot name the source object — only the structure row does. Nothing is guessed.
        self.assertFalse(any(x['kind'] == 'instance-source' for x in scatter))
        geo = next(x for x in scatter if x['kind'] == 'instance-geometry')
        self.assertEqual((geo['count'], geo['grade']), (9, 'measured'))
        self.assertTrue(any(x['kind'] == 'modifier-ref' and x['name'] == 'Seed' and x['grade'] == 'structure' for x in scatter))
        inst2, _ = rows('trace-gn-instance', 'ScatterInst')
        src = next(x for x in inst2 if x['kind'] == 'instance-source')
        self.assertEqual((src['name'], src['count'], src['grade']), ('Seed', 9, 'measured'))
        seed, _ = rows('trace-gn-instance', 'Seed')
        self.assertEqual([(x['name'], x['count']) for x in seed if x['kind'] == 'instanced-by'], [('ScatterInst', 9)])
        inst, _ = rows('trace-collection', 'KitInstanceA')
        col = next(x for x in inst if x['kind'] == 'instance-collection')
        self.assertEqual((col['name'], sorted(col['objects'])), ('Kit', ['KitCone', 'KitCube']))
        self.assertEqual(sorted(x['name'] for x in inst if x['kind'] == 'instance-source'), ['KitCone', 'KitCube'])
        bad = self.ask('trace-stack', [{'type': 'trace', 'what': 'object', 'object': 'Nope'}])[0]
        self.assertEqual((bad['ok'], bad['code']), (False, 'not-found'))

    def test_evaluate_reports_instance_sources_and_cameras(self):
        ev = self.ask('trace-gn-instance', [{'type': 'evaluate', 'measures': ['area']}])[0]
        m = next(x for x in ev['meshes'] if x['object'] == 'ScatterInst')
        self.assertEqual(len(m['sources']), 9)
        self.assertTrue(all(s['source'] == 'Seed' and s['to'] - s['from'] == 12 for s in m['sources']))
        self.assertNotIn('sources', next(x for x in ev['meshes'] if x['object'] == 'Scatter'))
        self.assertEqual(sorted(c['name'] for c in ev['cameras']), ['Cam.Inst', 'Cam.Top', 'Cam.Wide'])
        self.assertEqual([c['name'] for c in ev['cameras'] if c['active']], ['Cam.Top'])

    def test_ablation_measures_real_change_and_restores(self):
        scene = 'trace-nested'
        before = sha(self.dir / (scene + '.blend'))
        ref = {'object': 'Shell', 'modifier': 'GeometryNodes', 'group': 'CW_Outer'}
        ab, ev = self.ask(scene, [{'type': 'trace', 'what': 'ablate', 'ref': ref, 'measures': ['area', 'bbox-height', 'vertex-count']}, {'type': 'evaluate', 'measures': ['area']}])
        self.assertTrue(ab['ok'], ab)
        a = ab['ablation']
        self.assertTrue(a['restored'])
        by = {r['id']: r for r in a['results']}
        self.assertFalse(by['node:Idle']['changed'])            # no path to the output → turning it off changes nothing (measured, not assumed)
        self.assertFalse(by['node:Idle']['onPath'])
        self.assertEqual(by['input:Unused'].get('skipped'), '이미 기본값')
        ball = by['node:Ball']
        self.assertTrue(ball['changed'] and ball['onPath'])     # the sphere generator: without it there is no mesh
        self.assertTrue(any(e['object'] == 'Shell' and (e.get('gone') or e['vertsTo'] == 0) for e in ball['effects']))
        raise_ = by['node:InnerRaise']
        eff = next(e for e in raise_['effects'] if e['object'] == 'Shell')
        self.assertAlmostEqual(eff['rms'], 0.5, places=4)       # muting the inner group removes the +0.5 z lift: every vertex moves 0.5
        self.assertEqual(eff['vertsFrom'], eff['vertsTo'])
        self.assertEqual(by['input:Height'].get('skipped'), '이미 기본값')
        skin = by['node:Skin']
        self.assertFalse(skin['changed'])                       # material only: geometry is the same (shown as 'no mesh change', the material row stays structural)
        link = next(r for r in a['results'] if r['kind'] == 'link-mute' and r['label'].startswith('Group Input.Height'))
        self.assertTrue(link['changed'])
        self.assertEqual(ev['measures'][0]['value'], next(m['value'] for m in a['base']['measures'] if m['name'] == 'area' and m['object'] == 'Shell'))
        self.assertEqual(sha(self.dir / (scene + '.blend')), before)
        one = self.ask(scene, [{'type': 'trace', 'what': 'ablate', 'ref': ref, 'only': ['node:InnerRaise']}])[0]['ablation']
        self.assertEqual([r['id'] for r in one['results']], ['node:InnerRaise'])

    def test_ablation_input_default_and_bad_requests(self):
        ref = {'object': 'Scatter', 'modifier': 'GeometryNodes', 'group': 'CW_Scatter'}
        edit = {'type': 'edit', 'edits': [{'op': 'set-interface', 'ref': ref, 'input': 'Count', 'value': 5}]}
        _e, ab, ev = self.ask('trace-gn-instance', [edit, {'type': 'trace', 'what': 'ablate', 'ref': ref, 'measures': ['vertex-count']}, {'type': 'evaluate', 'measures': ['vertex-count']}])
        a = ab['ablation']
        c = next(r for r in a['results'] if r['id'] == 'input:Count')
        self.assertEqual((c['from'], c['to']), (5, 3))
        eff = next(e for e in c['effects'] if e['object'] == 'Scatter')
        self.assertEqual((eff['vertsFrom'], eff['vertsTo']), (25 * 8, 9 * 8))
        self.assertTrue(a['restored'])
        self.assertEqual(next(m['value'] for m in ev['measures'] if m['object'] == 'Scatter'), 200.0)  # still the edited value afterwards
        bad = self.ask('trace-gn-instance', [{'type': 'trace', 'what': 'nope'}, {'type': 'trace', 'what': 'pick', 'x': 2, 'y': 0}, {'type': 'trace', 'what': 'pick', 'camera': 'Seed', 'x': 0.5, 'y': 0.5}])
        self.assertEqual([b['code'] for b in bad], ['bad-request', 'bad-request', 'not-found'])


if __name__ == '__main__':
    unittest.main()
