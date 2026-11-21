"""시험 짓기(Blender): 앱의 '뒤에서 짓기'(MCP) 길과 실행 취소를 확인하는 작은 장면.

Blender 안에서 실행(앱이 MCP로 돌림). 새 장면 'CW_Probe'만 만들고 그 장면으로 바꾼다 — 다른 장면·물체·파일은 건드리지 않고 저장하지 않는다
(다시 실행하면 이 장면만 새로 지음). 만든 것에는 '_cw_probe' 표시를 붙인다 → probe_blender_off.py가 그것만 지움(MCP-UNDO-01).
조종 물체 CW_Probe의 값 turn(0..1)이 정육면체를 한 바퀴 돌린다(드라이버) — 앱이 값을 넣어 볼 수 있는 자리.
"""
import math

import bpy

SCENE = 'CW_Probe'
MARK = '_cw_probe'


def _mark(idb):
    idb[MARK] = 1
    return idb


def _clear():
    window = bpy.context.window
    for obj in [o for o in bpy.data.objects if o.get(MARK)]:
        bpy.data.objects.remove(obj, do_unlink=True)
    old = bpy.data.scenes.get(SCENE)
    if old is not None:
        if window is not None and window.scene == old:
            other = next((s for s in bpy.data.scenes if s != old), None)
            if other is not None:
                window.scene = other
        bpy.data.scenes.remove(old)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
        for item in [x for x in coll if x.get(MARK) and x.users == 0]:
            coll.remove(item)


def _build():
    _clear()
    scene = _mark(bpy.data.scenes.new(SCENE))
    if bpy.context.window is not None:
        bpy.context.window.scene = scene
    ctrl = _mark(bpy.data.objects.new(SCENE, None))
    ctrl['turn'] = 0.0
    scene.collection.objects.link(ctrl)

    mesh = _mark(bpy.data.meshes.new('CW_Probe_Cube'))
    v = [(-1, -1, -1), (1, -1, -1), (1, 1, -1), (-1, 1, -1), (-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    mesh.from_pydata(v, [], f)
    mesh.update()
    mat = _mark(bpy.data.materials.new('CW_Probe_Mat'))
    mat.diffuse_color = (0.25, 0.6, 0.9, 1.0)
    mesh.materials.append(mat)
    cube = _mark(bpy.data.objects.new('CW_Probe_Cube', mesh))
    scene.collection.objects.link(cube)
    drv = cube.driver_add('rotation_euler', 2).driver
    drv.type = 'SCRIPTED'
    var = drv.variables.new()
    var.name = 'turn'
    var.targets[0].id = ctrl
    var.targets[0].data_path = '["turn"]'
    drv.expression = 'turn * %r' % (2 * math.pi)

    cam = _mark(bpy.data.objects.new('CW_Probe_Camera', _mark(bpy.data.cameras.new('CW_Probe_Camera'))))
    cam.location = (6.0, -6.0, 4.5)
    cam.rotation_euler = (math.radians(63), 0.0, math.radians(45))
    scene.collection.objects.link(cam)
    scene.camera = cam
    sun = _mark(bpy.data.objects.new('CW_Probe_Sun', _mark(bpy.data.lights.new('CW_Probe_Sun', 'SUN'))))
    sun.rotation_euler = (math.radians(50), 0.0, math.radians(20))
    scene.collection.objects.link(sun)
    print('CW probe Blender: %d objects in scene %s' % (len(scene.objects), SCENE))


_build()
