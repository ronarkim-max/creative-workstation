# SPDX-License-Identifier: GPL-3.0-or-later
# MOMENT-01 측정 도우미 — "사람이 Blender 창에서 고친 것" 대신 bpy로 같은 고침을 한 번 하고 새 파일로 저장한다(입력 파일은 그대로).
#   python3 human_edit.py <in.blend> <out.blend> <kind>        (bpy 모듈 · 또는 blender -b --factory-startup --disable-autoexec -P human_edit.py -- ...)
# 진짜 사람이 GUI로 고친 것이 아니다(측정 한계로 기록). kind 목록은 KINDS.
import sys
import bpy

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
src, out, kind = args[0], args[1], args[2]
bpy.ops.wm.open_mainfile(filepath=src, load_ui=False, use_scripts=False)
O = bpy.data.objects
g = bpy.data.node_groups['CW_Branches']
N = g.nodes


def link(a, ao, b, bi):
    g.links.new(N[a].outputs[ao], N[b].inputs[bi])


def unlink(a, b, bi):
    for l in list(g.links):
        if l.from_node.name == a and l.to_node.name == b and l.to_socket == N[b].inputs[bi]:
            g.links.remove(l)


def spread(obj, v):
    m = O[obj].modifiers['GeometryNodes']
    it = next(i for i in g.interface.items_tree if getattr(i, 'item_type', '') == 'SOCKET' and i.name == 'Spread')
    props = getattr(m, 'properties', None)
    ins = getattr(props, 'inputs', None) if props is not None else None
    if ins is not None and hasattr(ins, it.identifier):
        getattr(ins, it.identifier).value = v
    else:
        m[it.identifier] = v


KINDS = {
    # 옮길 수 있어야 하는 것
    'interface-value': lambda: spread('Branches', 0.8),
    'node-input': lambda: setattr(N['Grid'].inputs[0], 'default_value', 1.7),
    'node-input-vector': lambda: setattr(N['InstanceOnPoints'].inputs[5], 'default_value', (0.0, 0.0, 0.5)),
    'link-remove': lambda: unlink('LeafGrow', 'InstanceOnPoints', 6),
    'link-add': lambda: link('Separate XYZ', 1, 'LeafGrow', 2),
    'location': lambda: setattr(O['Branches'], 'location', (0.0, 1.5, 0.0)),
    'rotation': lambda: setattr(O['Fast'], 'rotation_euler', (0.0, 0.0, 0.7)),
    'scale': lambda: setattr(O['Branches'], 'scale', (1.2, 1.2, 1.2)),
    'several': lambda: (spread('Fast', 0.3), setattr(N['Leaf'].inputs[4], 'default_value', 1.4), unlink('Lift', 'SetPosition', 3), setattr(O['Fast'], 'location', (3.0, 0.5, 0.2))),
    # 못 옮기는 것(이유와 함께 보여야 함)
    'node-add': lambda: N.new('GeometryNodeMeshCube'),
    'node-remove': lambda: N.remove(N['Lift']),
    'node-mute': lambda: setattr(N['LeafGrow'], 'mute', True),
    'node-setting': lambda: setattr(N['LeafGrow'], 'operation', 'ADD'),
    'modifier-add': lambda: O['Branches'].modifiers.new('Subdiv', 'SUBSURF'),
    'modifier-toggle': lambda: setattr(O['Fast'].modifiers['GeometryNodes'], 'show_viewport', False),
    'material': lambda: O['Branches'].data.materials.append(bpy.data.materials.new('Bark')),
    'object-add': lambda: bpy.context.scene.collection.objects.link(bpy.data.objects.new('Marker', None)),
    'visibility': lambda: setattr(O['Fast'], 'hide_viewport', True),
    'parent': lambda: setattr(O['Fast'], 'parent', O['Branches']),
}
KINDS[kind]()
bpy.ops.wm.save_as_mainfile(filepath=out, check_existing=False, compress=False, copy=True)
print('EDITED', kind)
