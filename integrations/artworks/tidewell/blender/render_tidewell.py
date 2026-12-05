# SPDX-License-Identifier: GPL-3.0-or-later
'''ART-TIDEWELL-01: 장마다 대표 프레임 한 장씩 Cycles(CPU)로 렌더한다(.blend 원본은 바꾸지 않음 — 저장하지 않음).
  python3.13 render_tidewell.py <tidewell.blend> <out_dir> [--percent 25 | --size 960x540] [--samples 24] [--chapters 1,2,3,4]
                                [--threshold 0.02] [--mblur] [--frame N] [--tag 이름]
TIDE-REAL-01: --size가 있으면 해상도를 직접(장면 1920×1080 비율 그대로 권장) · --threshold는 Cycles 적응 표본 문턱 ·
--mblur는 움직임 흐림(애니메이션 프레임처럼 — 장면 기본값은 켜짐이지만 한 장 확인은 끔이 기본) · --frame은 장의 대표 프레임 대신.
Growth는 앱이 박으로 모는 입력이라 .blend에 키프레임이 없다 — 여기서는 장마다 대표 Growth 값을 직접 넣는다(아래 표, 렌더 때만).
Dissolve·빛·카메라·잔물결은 .blend의 키프레임 그대로(프레임만 고름).
'''
import os
import sys
import time

import bpy

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
src, out_dir = argv[0], argv[1]


def opt(name, d):
    return argv[argv.index(name) + 1] if name in argv else d


percent = int(opt('--percent', '25'))
samples = int(opt('--samples', '24'))
chapters = [int(x) for x in opt('--chapters', '1,2,3,4').split(',')]
# 장: (대표 프레임, 그 순간의 Growth — 앱 박 엔벌로프가 줄 법한 값)
CHAPTERS = {1: (480, 0.16), 2: (1760, 0.68), 3: (2760, 0.92), 4: (4600, 0.86), 5: (3200, 0.92)}  # 5 = 장 III 안 수면 아래 순간(카메라가 물속으로 — 덤)

bpy.ops.wm.open_mainfile(filepath=src, load_ui=False, use_scripts=False)
scene = bpy.context.scene
size = opt('--size', '')
if size:
    w, h = (int(x) for x in size.lower().split('x'))
    scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = w, h, 100
else:
    scene.render.resolution_percentage = percent
scene.cycles.samples = samples
scene.cycles.adaptive_threshold = float(opt('--threshold', str(scene.cycles.adaptive_threshold)))
scene.render.use_motion_blur = '--mblur' in argv
tag = opt('--tag', '')
only_frame = int(opt('--frame', '0'))
scene.cycles.device = 'CPU'
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
scene.render.image_settings.compression = 100
mod = bpy.data.objects['Crystal'].modifiers['GeometryNodes']
gid = next(i.identifier for i in mod.node_group.interface.items_tree if getattr(i, 'item_type', '') == 'SOCKET' and i.name == 'Growth')
os.makedirs(out_dir, exist_ok=True)
for ch in chapters:
    f, growth = CHAPTERS[ch]
    f = only_frame or f
    scene.frame_set(f)
    getattr(mod.properties.inputs, gid).value = growth
    bpy.context.view_layer.update()
    scene.render.filepath = os.path.join(out_dir, 'tidewell_ch%d_f%04d%s.png' % (ch, f, ('_' + tag) if tag else ''))
    t = time.time()
    bpy.ops.render.render(write_still=True)
    print('TWR ch%d frame %d growth %.2f %.1fs -> %s' % (ch, f, growth, time.time() - t, scene.render.filepath), flush=True)
