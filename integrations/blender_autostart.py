# SPDX-License-Identifier: GPL-3.0-or-later
'''Blender 자동 연결 (ZERO-TOUCH-CONNECT, 사용자 요구 2026-11-06).

이 파일은 Blender의 사용자 startup 폴더에 들어가 Blender가 켜질 때마다 저절로 실행된다.
설치는 install_blender_autostart.py가 한 번 한다. 하는 일:
  1. Blender가 켜지고 2초 뒤 CW 다리(blender_bridge.py)를 시작한다. 손으로 스크립트를 열고 Run Script 할 필요 없음.
  2. 다른 .blend 파일을 열어도 다리가 스스로 이어진다(PK-02, 2026-11-09 — 다리의 persistent 타이머·load_post).
     예전에 여기서 하던 "열면 1초 뒤 다시 시작"은 @persistent가 없어 Blender가 파일을 열기 전에 지워 버려 한 번도 돌지 않았다
     (Blender 소스로 확인 — wm_files.cc wm_file_read_post에서 BPY_python_reset → BPY_app_handlers_reset(false)가
     LOAD_POST보다 먼저. 실제 Blender 재현은 REAL_APP 2B 대기). 그래서 없앴다.
다리 파일은 <사용자 scripts>/cw/blender_bridge.py 에 복사된 것을 쓴다(설치 스크립트를 다시 실행하면 새것으로 바뀜).
아무것도 지우거나 저장하지 않는다. 지우려면 startup/cw_autostart.py 와 cw/ 폴더를 지우면 된다.
'''
import os

import bpy

DELAY_AT_START = 2.0  # window and 3D view must exist first


def _bridge_path():
    return os.path.join(bpy.utils.user_resource('SCRIPTS', path='cw'), 'blender_bridge.py')


def _start():
    if bpy.app.background:
        return None  # headless probe runs have their own way
    try:
        old = bpy.app.driver_namespace.pop('cw_bridge', None)
        if old is not None:
            old.close()
        path = _bridge_path()
        with open(path, encoding='utf-8') as handle:
            source = handle.read()
        exec(compile(source, path, 'exec'), {'__name__': '__main__', '__file__': path})
    except Exception as error:  # noqa: BLE001 - never break Blender's own startup
        print('CW autostart: ' + repr(error)[:300], flush=True)
    return None  # run once


def register():
    '''Blender 5 calls register() for every script in the startup folder (a real Blender 5.2 warned: "has no register
    function, this is now a requirement for registerable scripts", 2026-11-07). Older Blenders only import the file,
    so the import below does the same once; a second call does nothing.'''
    if bpy.app.background or getattr(register, 'done', False):
        return
    register.done = True
    bpy.app.timers.register(_start, first_interval=DELAY_AT_START)


def unregister():
    register.done = False
    if bpy.app.timers.is_registered(_start):
        bpy.app.timers.unregister(_start)
    old = bpy.app.driver_namespace.pop('cw_bridge', None)
    if old is not None:
        old.close()


register()
