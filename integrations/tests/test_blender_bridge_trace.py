"""PK-06 외부 Blender 다리(`blender_bridge.py`) 고르기 — 내장 길 TRACE-01 정답표(24)와 **같은 장면**을 **진짜 Blender**(bpy 모듈)에서
다리 쪽으로 확인. bpy가 없으면 건너뜀(통과 아님).

장면: app/e2e/assets/blend/make_trace_scenes.py(내장 길 시험과 같은 다섯 · 같은 truth.json). 상대편: bridge_pick_real.py(진짜 다리의 PictureSender).
확인: ① 카메라마다 그 카메라로 본 장에서 겨눈 점 → 맞는 물체(가려지면 가린 물체 · 인스턴스는 주인 + 원본 · 빈 곳은 없음) 정답표 전부
② 여러 카메라: 장마다 활성 카메라를 바꿔 기억한 뒤 앞 장을 고르면 그 장의 카메라로 쏨(frame.camera ≠ cameraNow)
③ 근거 등급: 아무것도 안 바뀐 장 → RUNTIME_OBSERVED · 가려진 물체는 뒤(behind) 후보로만
④ 분석(analyze)의 인스턴스 수가 만든 물체(주인)에 붙음 ⑤ 고르기·분석이 장면·파일을 바꾸지 않음
고친 결함(11-22, 진짜 bpy로 처음 찾음): 다리가 인스턴스 주인을 `instance_object`(찍히는 물체 자신)로 읽어 컬렉션·As Instance 인스턴스 6/24가
틀렸고(주인 = 원본), 장면에 안 놓인 컬렉션의 원본 물체를 버렸음. 진짜 API에서 주인은 `DepsgraphObjectInstance.parent`.
한계: bpy 모듈에는 3D 화면 창이 없어 장의 행렬은 카메라 자신의 것(calc_matrix_camera)이지 뷰포트가 그린 행렬이 아님. Windows 배포본 아님.
"""
import json
import pathlib
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from test_blender_sidecar import HAS_BPY, PY  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
MAKE = ROOT / 'app' / 'e2e' / 'assets' / 'blend' / 'make_trace_scenes.py'
PEER = pathlib.Path(__file__).resolve().parent / 'bridge_pick_real.py'


@unittest.skipUnless(HAS_BPY, 'bpy(Blender 모듈)가 없음 — pip install bpy 뒤 돎')
class BridgePickRealBlender(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        out = subprocess.run([PY, str(MAKE), cls.tmp.name], capture_output=True, text=True, timeout=600)
        assert out.returncode == 0, out.stdout[-2000:] + out.stderr[-2000:]
        cls.truth = json.loads((pathlib.Path(cls.tmp.name) / 'truth.json').read_text(encoding='utf-8'))
        out = subprocess.run([PY, str(PEER), cls.tmp.name], capture_output=True, text=True, timeout=600)
        lines = [l[4:] for l in out.stdout.splitlines() if l.startswith('CWB ')]
        assert out.returncode == 0 and lines, out.stdout[-2000:] + out.stderr[-2000:]
        cls.result = json.loads(lines[-1])

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def all_picks(self):
        for scene, s in self.result['scenes'].items():
            for p in s['picks']:
                yield scene, p

    def test_bridge_picks_match_the_embedded_truth_table_in_every_scene_and_camera(self):
        total, right, wrong = 0, 0, []
        for scene, p in self.all_picks():
            r = p['reply']
            hit = r.get('hit')
            if hit is None:
                got = [None, None]
            elif 'instance' in hit:
                got = [hit['instance']['host'], hit['instance']['source']]
            else:
                got = [hit['object'], None]
            total += 1
            if got == [p['expect'], p['source']]:
                right += 1
            else:
                wrong.append((scene, p['camera'], p['why'], [p['expect'], p['source']], got, r.get('unknown')))
        self.assertEqual(sum(len(t['picks']) for t in self.truth.values()), 24, '내장 길 정답표와 같은 24점')
        self.assertEqual((right, total), (24, 24), wrong)

    def test_empty_aim_is_nothing_hit_not_a_guess(self):
        empty = [(s, p) for s, p in self.all_picks() if p['expect'] is None]
        self.assertEqual(len(empty), 2)
        for scene, p in empty:
            self.assertEqual(p['reply']['unknown'], {'code': 'nothing-hit'}, (scene, p['why']))
            self.assertEqual(p['reply']['candidates'], [])

    def test_several_cameras_each_pick_uses_the_camera_of_its_own_frame(self):
        for scene, p in self.all_picks():
            f = p['reply']['frame']
            self.assertEqual((f['view'], f['camera']), ('CAMERA', p['camera']), (scene, p['why']))
            self.assertEqual(f['cameraNow'], self.truth[scene]['cameras'][-1], '고를 때 활성 카메라는 마지막 것 — 그래도 그 장의 카메라로 쏨')
        self.assertGreaterEqual(len({(s, p['camera']) for s, p in self.all_picks()}), 11, '카메라 11(원근·직교)')

    def test_occlusion_front_object_is_the_answer_and_the_hidden_one_only_behind(self):
        p = next(p for s, p in self.all_picks() if s == 'trace-occlusion' and p['camera'] == 'Cam.Front' and p['expect'] == 'Wall')
        c = p['reply']['candidates']
        self.assertEqual((c[0]['kind'], c[0]['name'], c[0]['evidence']), ('object', 'Wall', 'RUNTIME_OBSERVED'))
        behind = [(x['name'], x['evidence']) for x in c if x['kind'] == 'behind']
        self.assertEqual(behind, [('Hidden', 'HYPOTHESIS')], '가려진 공은 뒤 후보(추정)로만')

    def test_instances_name_their_maker_and_real_source(self):
        by = {(s, p['camera'], p['why']): p['reply'] for s, p in self.all_picks()}
        coll = by[('trace-collection', 'Cam.Main', '왼쪽 인스턴스의 상자(앞면)')]
        inst = coll['hit']['instance']
        self.assertEqual((inst['host'], inst['hostPath'], inst['source'], inst['sourcePath']), ('KitInstanceA', '/KitInstanceA', 'KitCube', None),
                         '장면에 안 놓인 컬렉션의 원본: 이름은 진짜, 경로는 없다고(지어내지 않음)')
        self.assertEqual([c['kind'] for c in coll['candidates']][:3], ['instance', 'instance-host', 'instance-source'])
        self.assertEqual(coll['candidates'][0]['evidence'], 'RUNTIME_OBSERVED')
        asinst = by[('trace-gn-instance', 'Cam.Inst', '가운데 인스턴스')]
        self.assertEqual((asinst['hit']['instance']['host'], asinst['hit']['instance']['source'], asinst['hit']['instance']['sourcePath']), ('ScatterInst', 'Seed', '/Seed'))
        mods = [(c['kind'], c['facts'].get('object')) for c in asinst['candidates'] if c['kind'] == 'modifier']
        self.assertEqual(mods, [('modifier', 'ScatterInst')], '모양의 원인 = 주인의 모디파이어(GN)')
        self.assertTrue(any(c['kind'] == 'gn-input' and c['name'] == 'Count' and c['facts'].get('group') == 'CW_ScatterInst' for c in asinst['candidates']))
        geo = by[('trace-gn-instance', 'Cam.Top', '격자 가운데')]['hit']['instance']
        self.assertEqual((geo['host'], geo['source']), ('Scatter', None), 'Object Info 기본(모양만): 원본 물체를 지어내지 않음')

    def test_every_hit_in_an_unchanged_frame_is_observed(self):
        for scene, p in self.all_picks():
            r = p['reply']
            self.assertTrue(r['readOnly'])
            if 'hit' in r:
                self.assertEqual((r['hit']['basis'], r['candidates'][0]['evidence'], r['candidates'][0].get('weight')), ('same-frame', 'RUNTIME_OBSERVED', 1.0), (scene, p['why']))

    def test_analyze_counts_instances_on_their_maker(self):
        self.assertEqual(self.result['scenes']['trace-collection']['instances'], {'KitInstanceA': 2, 'KitInstanceB': 2})
        self.assertEqual(self.result['scenes']['trace-gn-instance']['instances'], {'Scatter': 9, 'ScatterInst': 9})

    def test_picking_and_analysis_change_nothing(self):
        for scene, s in self.result['scenes'].items():
            self.assertTrue(s['unchanged'], scene)
            self.assertTrue(s['fileUnchanged'], scene)


if __name__ == '__main__':
    unittest.main()
