# SPDX-License-Identifier: GPL-3.0-or-later
'''Blender 자동 연결을 한 번 설치한다 (Blender의 Python 콘솔 또는 Scripting 탭에서 실행).

   import sys; p = r'<이 integrations 폴더 경로>'; sys.path.insert(0, p); import install_blender_autostart as i; i.install(p)

쓰는 곳은 Blender 사용자 폴더 안의 두 곳뿐이다(그 밖은 건드리지 않음, 작품 파일 아님):
  <scripts>/startup/cw_autostart.py   Blender가 켜질 때 실행되는 짧은 시작 파일
  <scripts>/cw/blender_bridge.py      CW 다리(이 폴더의 blender_bridge.py를 복사)
  <scripts>/cw/cw_console.py          앱 스크립트 콘솔의 실행기(SCRIPT-CONSOLE-01 — 앱이 서명한 요청만 실행). 없으면 콘솔만 꺼짐
다시 실행하면 새 다리로 바뀐다(업데이트). 지우려면 위 두 곳을 지우면 된다.
'''
import os
import shutil

import bpy


def install(folder):
    bridge, start = os.path.join(folder, 'blender_bridge.py'), os.path.join(folder, 'blender_autostart.py')
    for path in (bridge, start):
        if not os.path.isfile(path):
            raise RuntimeError('파일이 없어요: ' + path)
    startup = bpy.utils.user_resource('SCRIPTS', path='startup', create=True)
    cw = bpy.utils.user_resource('SCRIPTS', path='cw', create=True)
    shutil.copyfile(bridge, os.path.join(cw, 'blender_bridge.py'))
    shutil.copyfile(start, os.path.join(startup, 'cw_autostart.py'))
    console = os.path.join(folder, 'cw_console.py')
    if os.path.isfile(console):
        shutil.copyfile(console, os.path.join(cw, 'cw_console.py'))
    print('CW autostart installed:', startup, cw, flush=True)
    return startup, cw

