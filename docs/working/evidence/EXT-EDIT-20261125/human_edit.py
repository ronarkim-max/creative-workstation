# SPDX-License-Identifier: GPL-3.0-or-later
# EXT-EDIT-IN-01 측정 도우미 — "사람이 Blender 창에서 고친 것" 대신 bpy로 같은 고침을 한 번 하고 새 파일로 저장한다(입력 파일은 그대로).
#   python3 human_edit.py <in.blend> <out.blend> <kind>        (bpy 모듈 · 또는 blender -b --factory-startup --disable-autoexec -P human_edit.py -- ...)
#   kind = prepare: 시험 바탕 장면(조수정 아님 — LINK-PERFORMANCE 시험 장면에 재질 둘·수정자 하나·앱이 더한 빈 물체 하나를 더함)
# 진짜 사람이 GUI로 고친 것이 아니다(측정 한계로 기록). GUI와 같은 길(연산자·keyframe_insert·nodes.new)을 되도록 쓴다. kind 목록은 KINDS.
import sys
import bpy

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
src, out, kind = args[0], args[1], args[2]
bpy.ops.wm.open_mainfile(filepath=src, load_ui=False, use_scripts=False)
O = bpy.data.objects
g = bpy.data.node_groups['CW_Branches']
N = g.nodes


def prepare():
    for name, col in (('Bark', (0.3, 0.18, 0.08, 1.0)), ('Moss', (0.1, 0.4, 0.1, 1.0))):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = col
        m.use_fake_user = True  # 칸에 안 든 재질도 파일에 남게(사람 작업 파일에서 흔한 상태)
    O['Branches'].data.materials.append(bpy.data.materials['Bark'])
    O['Fast'].modifiers.new('Subdiv', 'SUBSURF').levels = 1
    e = bpy.data.objects.new('AppMarker', None)  # 앱이 더한 것과 같은 표(blender_struct_edit ADDED_TAG)
    e['cw_added_kind'] = 'empty'
    e.location = (0.0, -2.0, 0.0)
    bpy.context.scene.collection.objects.link(e)


def bark():
    return bpy.data.materials['Bark'].node_tree


def node_add_link():
    m = N.new('ShaderNodeMath')  # GUI: Shift+A → Math (이름 'Math')
    m.operation = 'SINE'
    m.location = (120.0, -260.0)
    m.inputs[1].default_value = 0.25
    g.links.new(N['Separate XYZ'].outputs[0], m.inputs[0])
    g.links.new(m.outputs[0], N['LeafGrow'].inputs[2])


def mat_noise():
    t = bark()
    nz = t.nodes.new('ShaderNodeTexNoise')
    nz.location = (-420.0, 260.0)
    nz.inputs['Scale'].default_value = 14.0
    t.links.new(nz.outputs['Color'], t.nodes['Principled BSDF'].inputs['Base Color'])


def keys_location():
    b = O['Branches']
    b.location = (0.0, 0.0, 0.0)
    b.keyframe_insert('location', index=2, frame=1)
    b.location = (0.0, 0.0, 2.5)
    b.keyframe_insert('location', index=2, frame=48)
    bpy.context.scene.frame_set(1)


def keys_material():
    s = bark().nodes['Principled BSDF'].inputs['Roughness']
    s.default_value = 0.2
    s.keyframe_insert('default_value', frame=1)
    s.default_value = 0.9
    s.keyframe_insert('default_value', frame=60)
    bpy.context.scene.frame_set(1)


def cube_add():
    bpy.ops.mesh.primitive_cube_add(size=2.0, location=(3.0, 0.0, 0.0))  # GUI: Add → Mesh → Cube
    c = bpy.context.active_object
    c.modifiers.new('Bevel', 'BEVEL').width = 0.2


def parent_fast():
    f, b = O['Fast'], O['Branches']
    f.parent = b  # GUI Ctrl+P(Object): 보이는 자리 그대로
    f.matrix_parent_inverse = b.matrix_world.inverted()


def driver():
    d = O['Fast'].driver_add('rotation_euler', 2).driver
    d.expression = 'frame / 20'


KINDS = {
    # 옮길 수 있어야 하는 것(EXT-EDIT-IN-01 에서 넓힘)
    'gn-node-add-link': node_add_link,
    'gn-node-remove': lambda: N.remove(N['Lift']),
    'gn-node-mute': lambda: setattr(N['LeafGrow'], 'mute', True),
    'gn-node-setting': lambda: setattr(N['LeafGrow'], 'operation', 'ADD'),
    'gn-node-move': lambda: setattr(N['Grid'], 'location', (N['Grid'].location[0] - 80.0, N['Grid'].location[1] + 40.0)),
    'modifier-add': lambda: setattr(O['Branches'].modifiers.new('Subdivision', 'SUBSURF'), 'levels', 2),
    'modifier-prop': lambda: setattr(O['Fast'].modifiers['Subdiv'], 'levels', 3),
    'modifier-remove': lambda: O['Fast'].modifiers.remove(O['Fast'].modifiers['Subdiv']),
    'modifier-order': lambda: O['Fast'].modifiers.move(1, 0),
    'modifier-toggle': lambda: setattr(O['Fast'].modifiers['GeometryNodes'], 'show_viewport', False),
    'material-swap': lambda: setattr(O['Branches'].material_slots[0], 'material', bpy.data.materials['Moss']),
    'mat-node-input': lambda: (setattr(bark().nodes['Principled BSDF'].inputs['Base Color'], 'default_value', (0.7, 0.2, 0.1, 1.0)), setattr(bark().nodes['Principled BSDF'].inputs['Roughness'], 'default_value', 0.35)),
    'mat-node-add-link': mat_noise,
    'mat-node-setting': lambda: setattr(bark().nodes['Principled BSDF'], 'distribution', 'GGX'),
    'object-add-cube': cube_add,
    'object-add-empty': lambda: bpy.ops.object.empty_add(type='PLAIN_AXES', location=(0.0, 2.0, 1.0)),
    'object-remove-added': lambda: bpy.data.objects.remove(O['AppMarker']),
    'visibility': lambda: setattr(O['Fast'], 'hide_viewport', True),
    'parent': parent_fast,
    'keys-location': keys_location,
    'keys-material': keys_material,
    'several': lambda: (node_add_link(), mat_noise(), setattr(O['Fast'].modifiers['Subdiv'], 'levels', 2), setattr(O['Fast'], 'location', (3.0, 0.5, 0.2))),
    # 못 옮기는 것(이유와 함께 보여야 함)
    'mesh-edit': lambda: O['Branches'].data.vertices.add(1),  # Edit Mode에서 점 하나 더함과 같은 메시 자료 고침
    'object-add-edited-mesh': lambda: (bpy.ops.mesh.primitive_cube_add(size=2.0, location=(-3.0, 0.0, 0.0)), setattr(bpy.context.active_object.data.vertices[0], 'co', (-1.5, -1.5, -1.5))),
    'object-remove-original': lambda: bpy.data.objects.remove(O['Fast']),
    'material-new': lambda: setattr(O['Branches'].material_slots[0], 'material', bpy.data.materials.new('Lichen')),
    'gn-zone-add': lambda: N.new('GeometryNodeRepeatInput'),
    'driver': driver,
    'light-add': lambda: bpy.ops.object.light_add(type='POINT', location=(0.0, 0.0, 4.0)),
}
if kind == 'prepare':
    prepare()
else:
    KINDS[kind]()
bpy.ops.wm.save_as_mainfile(filepath=out, check_existing=False, compress=False, copy=True)
print('EDITED', kind)
