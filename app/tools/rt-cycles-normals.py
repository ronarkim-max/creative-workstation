# SPDX-License-Identifier: GPL-3.0-or-later
"""TIDE-ROCK-01: Cycles 셰이딩 법선(범프 포함 · 재질 진짜 변위 BOTH 그대로)을 그림으로 — 실시간 `rt-compare --normals`와 같은 카메라·프레임에서 견줌.
재질 Surface를 잠시 '법선 방출(n·0.5+0.5)'로 바꾸고 결정·물·안개를 빼 렌더(.blend는 저장하지 않음 · 원본 그대로). 빛 튐 0 · Standard 보기.
  python3.13 -I tools/rt-cycles-normals.py -- <tidewell.blend> <out.png> <프레임> <Growth> <폭> <높이> <표본>
TW_PASS=albedo: 법선 대신 Principled Base Color(바탕색 — 실시간 --albedo와 견줌).
원인 나누기(환경 변수 · 하나씩): TW_NO_BUMP=1(범프 노드 끊음 — Principled Normal 없이) · TW_DISP=BUMP|DISPLACEMENT|BOTH(재질 변위 방식) · TW_SMOOTH=1(동굴 면을 부드러운 음영으로)
결과: <out>.exr(선형 그대로) + <out>.png(8비트 n·0.5+0.5 — rt-metrics normalStats가 읽음)."""
import bpy, sys, os, zlib, struct
argv = sys.argv[sys.argv.index('--') + 1:]
src, out, frame, growth, w, h, spp = argv[0], argv[1], int(argv[2]), float(argv[3]), int(argv[4]), int(argv[5]), int(argv[6])
bpy.ops.wm.open_mainfile(filepath=src, load_ui=False, use_scripts=False)
sc = bpy.context.scene
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = w, h, 100
sc.cycles.samples = spp; sc.cycles.device = 'CPU'; sc.render.use_motion_blur = False
sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'; sc.view_settings.exposure = 0; sc.view_settings.gamma = 1
sc.cycles.max_bounces = 0
for name in ('Crystal', 'Brine', 'Mist'):
    o = bpy.data.objects.get(name)
    if o: o.hide_render = True
mod = bpy.data.objects['Crystal'].modifiers['GeometryNodes']
gid = next(i.identifier for i in mod.node_group.interface.items_tree if getattr(i, 'item_type', '') == 'SOCKET' and i.name == 'Growth')
getattr(mod.properties.inputs, gid).value = growth
if sc.world: sc.world.use_nodes = False; sc.world.color = (0, 0, 0)
for m in bpy.data.materials:
    nt = m.node_tree
    if nt is None: continue
    outn = next((n for n in nt.nodes if n.bl_idname == 'ShaderNodeOutputMaterial' and n.is_active_output), None)
    if outn is None: continue
    bs = next((n for n in nt.nodes if n.bl_idname == 'ShaderNodeBsdfPrincipled'), None)
    src_n = bs.inputs['Normal'].links[0].from_socket if bs is not None and bs.inputs['Normal'].is_linked and not os.environ.get('TW_NO_BUMP') else None
    if os.environ.get('TW_DISP'): m.displacement_method = os.environ['TW_DISP']
    if src_n is None:
        g = nt.nodes.new('ShaderNodeNewGeometry'); src_n = g.outputs['Normal']
    vm = nt.nodes.new('ShaderNodeVectorMath'); vm.operation = 'MULTIPLY_ADD'
    nt.links.new(src_n, vm.inputs[0]); vm.inputs[1].default_value = (0.5, 0.5, 0.5); vm.inputs[2].default_value = (0.5, 0.5, 0.5)
    em = nt.nodes.new('ShaderNodeEmission'); nt.links.new(vm.outputs[0], em.inputs['Color']); em.inputs['Strength'].default_value = 1.0
    if os.environ.get('TW_PASS') == 'albedo':
        bc = bs.inputs['Base Color'] if bs is not None else None
        if bc is not None and bc.is_linked: nt.links.new(bc.links[0].from_socket, em.inputs['Color'])
        elif bc is not None: em.inputs['Color'].default_value = bc.default_value
        else: em.inputs['Color'].default_value = (0, 0, 0, 1)
    for l in list(outn.inputs['Surface'].links): nt.links.remove(l)
    for l in list(outn.inputs['Volume'].links): nt.links.remove(l)
    nt.links.new(em.outputs[0], outn.inputs['Surface'])
sc.frame_set(frame)
if os.environ.get('TW_SMOOTH'):  # GN 끝에 부드러운 음영(Set Shade Smooth)을 잠시 더함
    cav = bpy.data.objects['Cavern']; tree = cav.modifiers['GeometryNodes'].node_group
    go = next(n for n in tree.nodes if n.bl_idname == 'NodeGroupOutput'); l = go.inputs[0].links[0]
    ss = tree.nodes.new('GeometryNodeSetShadeSmooth'); tree.links.new(l.from_socket, ss.inputs['Geometry']); tree.links.new(ss.outputs[0], go.inputs[0])
bpy.context.view_layer.update()
sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_depth = '32'; sc.render.image_settings.color_mode = 'RGB'
exr = os.path.splitext(out)[0] + '.exr'
sc.render.filepath = exr
bpy.ops.render.render(write_still=True)
im = bpy.data.images.load(exr); W, H = im.size; px = list(im.pixels[:])
rows = []
for y in range(H - 1, -1, -1):  # Blender 그림은 아래에서 위로
    r = bytearray(b'\x00')
    for x in range(W):
        i = (y * W + x) * 4
        r += bytes(max(0, min(255, int(round(px[i + c] * 255)))) for c in range(3))
    rows.append(bytes(r))
def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
with open(out, 'wb') as f:
    f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', W, H, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(b''.join(rows), 6)) + chunk(b'IEND', b''))
print('CYCN', out, W, H, flush=True)
