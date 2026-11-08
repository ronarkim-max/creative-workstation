"""TREE-01 되돌리기(Blender): tree_blender.py가 만든 것만 지운다 — 'CW_Tree' 장면과 '_cw_tree' 표시가 붙은 물체·데이터, 그리고 값 다듬기 타이머.
다른 장면·물체·파일은 건드리지 않고 저장하지 않는다. 앱의 "실행 취소"가 MCP로 이 파일을 돌린다(MCP-UNDO-01, 사용자 2026-11-08).
"""
import bpy

SCENE = 'CW_Tree'
MARK = '_cw_tree'


def _off():
    ns = bpy.app.driver_namespace
    tick = ns.pop('cw_tree_timer', None)
    if tick is not None and bpy.app.timers.is_registered(tick):
        bpy.app.timers.unregister(tick)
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
    for coll in (bpy.data.meshes, bpy.data.hair_curves, bpy.data.materials, bpy.data.cameras, bpy.data.lights,
                 bpy.data.node_groups, bpy.data.worlds, bpy.data.collections):
        for item in [x for x in coll if x.get(MARK) and x.users == 0]:
            coll.remove(item)
    print('CW tree Blender: removed %d objects and scene %s' % (removed, SCENE))


_off()
