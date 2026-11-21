"""시험 짓기 되돌리기(Blender): probe_blender.py가 만든 것만 지운다 — 'CW_Probe' 장면과 '_cw_probe' 표시가 붙은 물체·데이터.
다른 장면·물체·파일은 건드리지 않고 저장하지 않는다. 앱의 "실행 취소"가 MCP로 이 파일을 돌린다(MCP-UNDO-01, 사용자 2026-11-08).
"""
import bpy

SCENE = 'CW_Probe'
MARK = '_cw_probe'


def _off():
    window = bpy.context.window
    removed = 0
    for obj in [o for o in bpy.data.objects if o.get(MARK)]:
        bpy.data.objects.remove(obj, do_unlink=True)
        removed += 1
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
    print('CW probe Blender: removed %d objects and scene %s' % (removed, SCENE))


_off()
