# SPDX-License-Identifier: GPL-3.0-or-later
"""TIDE-LIGHT-01: Cycles에서 빛을 **하나씩만** 켜고(나머지 빛 hide_render · 세계 Background 세기 0) 같은 카메라·프레임을 렌더해
선형 장면 휘도(보기 변환 전 · EXR 그대로)를 낸다 — 실시간 `rt-light-split.ts`가 같은 빛 하나만 남긴 evaluate 답으로 그린 것과 견줌.
.blend는 저장하지 않음(원본 그대로 · 메모리 안 사본만 바꿈).
  python3.13 -I tools/rt-cycles-lights.py -- <tidewell.blend> <out.json> <프레임> <Growth> <폭> <높이> <표본> <구성,…>
구성: all(장면 그대로) · world(세계만) · none(빛·세계 끔 — 방출 물체만) · <빛 이름>(그 빛만).
TW_NO_FOG=1: 안개 물체(Mist) 숨김 · TW_NO_BOUNCE=1: 빛 튐 0(직접광만 — 실시간 직접광 식과 견줌) · TW_NO_SHADOW=<빛 이름,…>: 그 빛의 그림자 끔(cast_shadow).
TIDE-WATER-01(물가·둔덕 몫 나누기): TW_BOUNCES=diffuse=0,volume=0,…(그 종류 튐만 바꿈 — 투과 튐은 남겨 물 밑을 볼 수 있게) ·
TW_NO_CAUSTICS=1(caustics_refractive·reflective 끔 — 확산 → 굴절 → 빛 길) · TW_WATER=noscatter|noabsorb|novolume(물 재질 Volume 줄의 산란·흡수 끊기) · TW_HIDE=<물체,…>(렌더에서 숨김 — 예 Brine: 물 없이 바닥 직접광만) ·
TW_NO_GLOSSY_VIS=<빛,…>(그 빛을 광택 광선에 안 보이게 — 물 겉면·바닥면에 비친 빛 원판 몫을 나눔).
TIDE-CAUSTIC-01: TW_CAUSTICS=norefractive|noreflective(커스틱 한쪽만 끔 — 결정·물을 지나는 빛 ↔ 결정·물에 비친 빛) · TW_NO_TRANS_VIS=<빛,…>(그 빛을 투과 광선에 안 보이게).
결과 JSON: { w, h, configs: { 이름: { rgb: base64 Float32(w·h·3 · 위에서 아래 줄) , ms } } }."""
import base64, json, os, struct, sys, tempfile, time
import bpy

argv = sys.argv[sys.argv.index('--') + 1:]
src, out, frame, growth, w, h, spp = argv[0], argv[1], int(argv[2]), float(argv[3]), int(argv[4]), int(argv[5]), int(argv[6])
configs = argv[7].split(',')
bpy.ops.wm.open_mainfile(filepath=src, load_ui=False, use_scripts=False)
sc = bpy.context.scene
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = w, h, 100
sc.cycles.samples = spp; sc.cycles.device = 'CPU'; sc.render.use_motion_blur = False; sc.cycles.adaptive_threshold = 0.03
if os.environ.get('TW_NO_BOUNCE'): sc.cycles.max_bounces = 0
if os.environ.get('TW_NO_FOG'):
    m = bpy.data.objects.get('Mist')
    if m: m.hide_render = True
for kv in os.environ.get('TW_BOUNCES', '').split(','):
    if '=' in kv: k, v = kv.split('='); setattr(sc.cycles, k.strip() + '_bounces', int(v))
if os.environ.get('TW_NO_CAUSTICS'): sc.cycles.caustics_refractive = False; sc.cycles.caustics_reflective = False
if os.environ.get('TW_CAUSTICS') == 'norefractive': sc.cycles.caustics_refractive = False
if os.environ.get('TW_CAUSTICS') == 'noreflective': sc.cycles.caustics_reflective = False
for n in os.environ.get('TW_NO_TRANS_VIS', '').split(','):
    if n and n in bpy.data.objects: bpy.data.objects[n].visible_transmission = False
for n in os.environ.get('TW_HIDE', '').split(','):
    if n and n in bpy.data.objects: bpy.data.objects[n].hide_render = True
for n in os.environ.get('TW_NO_GLOSSY_VIS', '').split(','):
    if n and n in bpy.data.objects: bpy.data.objects[n].visible_glossy = False
wmode = os.environ.get('TW_WATER', '')
if wmode:
    nt = bpy.data.materials['TW_BrineMat'].node_tree
    for l in list(nt.links):
        fn = l.from_node.bl_idname
        if (wmode in ('noscatter', 'novolume') and fn == 'ShaderNodeVolumeScatter') or (wmode in ('noabsorb', 'novolume') and fn == 'ShaderNodeVolumeAbsorption'): nt.links.remove(l)
    if wmode == 'novolume':
        for l in list(nt.links):
            if l.to_socket.name == 'Volume': nt.links.remove(l)
mod = bpy.data.objects['Crystal'].modifiers['GeometryNodes']
gid = next(i.identifier for i in mod.node_group.interface.items_tree if getattr(i, 'item_type', '') == 'SOCKET' and i.name == 'Growth')
getattr(mod.properties.inputs, gid).value = growth
sc.frame_set(frame)
lights = [o for o in bpy.data.objects if o.type == 'LIGHT']
for n in os.environ.get('TW_NO_SHADOW', '').split(','):
    if n and n in bpy.data.objects: bpy.data.objects[n].data.use_shadow = False
bg = [n for n in sc.world.node_tree.nodes if n.bl_idname == 'ShaderNodeBackground'] if sc.world and sc.world.node_tree else []
bg0 = [n.inputs['Strength'].default_value for n in bg]
sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_depth = '32'; sc.render.image_settings.color_mode = 'RGB'
tmp = tempfile.mkdtemp(prefix='tw-lights-')
res = {'w': w, 'h': h, 'frame': frame, 'growth': growth, 'configs': {}}
for cfg in configs:
    for o in lights: o.hide_render = not (cfg == 'all' or cfg == o.name)
    for n, s in zip(bg, bg0): n.inputs['Strength'].default_value = s if cfg in ('all', 'world') else 0.0
    bpy.context.view_layer.update()
    exr = os.path.join(tmp, cfg + '.exr'); sc.render.filepath = exr
    t = time.time(); bpy.ops.render.render(write_still=True); ms = (time.time() - t) * 1000
    im = bpy.data.images.load(exr); W, H = im.size; px = im.pixels[:]
    buf = bytearray()
    for y in range(H - 1, -1, -1):  # Blender 그림은 아래에서 위로
        row = px[y * W * 4:(y + 1) * W * 4]
        for x in range(W): buf += struct.pack('<3f', row[x * 4], row[x * 4 + 1], row[x * 4 + 2])
    bpy.data.images.remove(im); os.remove(exr)
    res['configs'][cfg] = {'rgb': base64.b64encode(bytes(buf)).decode(), 'ms': round(ms)}
    print('CYCL', cfg, W, H, round(ms), flush=True)
with open(out, 'w') as f: json.dump(res, f)
print('CYCL done', out, flush=True)
