# SPDX-License-Identifier: GPL-3.0-or-later
"""PK-06 외부 Blender 다리(blender_bridge.py) 고르기를 **진짜 bpy**에서 돌리는 상대편. test_blender_bridge_trace.py가 띄운다. 혼자 쓰지 않는다.
    <bpy python> integrations/tests/bridge_pick_real.py <장면 폴더(make_trace_scenes.py가 만든 것)>
장면마다 진짜 다리의 PictureSender로: 카메라마다 '그 카메라로 본 장'을 하나씩 기억(활성 카메라를 바꿔 가며 — 사람이 카메라를 바꾸는 것처럼)
→ 모든 장을 기억한 뒤 정답표의 점을 '그 점이 찍힌 장'에서 고름(앞 장의 카메라로 쏘는지) → 분석(analyze)의 인스턴스 수.
장의 보기·투영 행렬은 Blender 자신의 것(카메라 matrix_world · Object.calc_matrix_camera = 카메라 그림 틀과 같은 투영).
bpy 모듈에는 3D 화면 창이 없어서 실제 뷰포트가 그린 행렬은 아님(한계 — 시험 문서에 적음). 결과는 JSON 한 줄(앞에 'CWB ')."""
import hashlib
import json
import pathlib
import sys
import types

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
import bpy  # noqa: E402
import blender_bridge as bb  # noqa: E402


def sha(p):
    return hashlib.sha256(pathlib.Path(p).read_bytes()).hexdigest()


def main(folder):
    folder = pathlib.Path(folder)
    truth = json.loads((folder / 'truth.json').read_text(encoding='utf-8'))
    out = {'blender': bpy.app.version_string, 'scenes': {}}
    for name, t in truth.items():
        path = folder / t['file']
        before = sha(path)
        bpy.ops.wm.open_mainfile(filepath=str(path))
        scene = bpy.context.scene
        dg = bpy.context.evaluated_depsgraph_get()
        sender = bb.PictureSender()
        sender.connected = True  # 그림 연결이 있는 것처럼(소켓 없이) — 장 기억은 연결이 있을 때만 함
        mats_before = {o.name: [list(r) for r in o.matrix_world] for o in scene.objects}
        active_before = getattr(scene.camera, 'name', None)
        frame_of = {}
        for cam_name in t['cameras']:
            cam = bpy.data.objects[cam_name]
            scene.camera = cam
            dg.update()
            view = types.SimpleNamespace(view_matrix=cam.matrix_world.inverted(),
                                         window_matrix=cam.calc_matrix_camera(dg, x=scene.render.resolution_x, y=scene.render.resolution_y),
                                         view_perspective='CAMERA')
            sender.frames_sent += 1
            sender.remember_frame(types.SimpleNamespace(scene=scene, space_data=None), view, scene.render.resolution_x, scene.render.resolution_y, 100.0)
            frame_of[cam_name] = sender.frames_sent
        picks = []
        for p in t['picks']:
            reply = sender.pick({'frameId': frame_of[p['camera']], 'u': p['x'], 'v': p['y']}, 100.5)
            json.dumps(reply)  # 그대로 앱으로 보낼 수 있어야 함
            picks.append({'camera': p['camera'], 'why': p['why'], 'expect': p['expect'], 'source': p.get('source'), 'reply': reply})
        analysis = sender.analyze({})
        scene.camera = bpy.data.objects[active_before] if active_before else None
        out['scenes'][name] = {
            'picks': picks,
            'instances': {o['name']: o['instances'] for o in analysis.get('objects', []) if 'instances' in o},
            'unchanged': {o.name: [list(r) for r in o.matrix_world] for o in scene.objects} == mats_before,
            'fileUnchanged': sha(path) == before,
        }
    print('CWB ' + json.dumps(out), flush=True)


if __name__ == '__main__':
    main(sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else sys.argv[1])
