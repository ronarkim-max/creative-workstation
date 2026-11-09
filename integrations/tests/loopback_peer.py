"""loopback 등급의 상대편: 진짜 스크립트를 가짜 TD/Blender 위에서 돌리며 **진짜 TCP**로 데스크톱 서버(7421/7422)에 붙는다.
desktop/integrations.test.cjs가 띄운다. 혼자 쓰지 않는다.
    python3 integrations/tests/loopback_peer.py td|blender <최대 초>
Blender 상대편(PK-02): 환경 변수 CW_PICTURE_PORT가 있으면 그 포트로 붙는다(시험마다 다른 포트 — 7422와 안 겹침).
stdin 줄: "resize"(3D 화면 크기 바꿈) · "open-file"(진짜 Blender처럼 다른 .blend 열기, fake_bpy.Scene.open_file) ·
"report"(새는 것 세기: 열린 파일 수·그리기 처리기·offscreen·타이머·load_post·연결 번호를 한 줄로).
"""
import pathlib
import sys
import time

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
HERE = pathlib.Path(__file__).resolve().parents[1]


def td_loop(seconds):
    from fake_td import FakeTD
    td = FakeTD()
    td.run_text((HERE / 'touchdesigner_setup.py').read_text(encoding='utf-8'), td.root, 'touchdesigner_setup.py')
    g = td.run_dat('/cw_probe/send_picture')
    print('peer ready td', flush=True)
    end = time.monotonic() + seconds
    seen = None
    target = td.find('/cw_probe/from_blender')
    while time.monotonic() < end:
        g['onFrameEnd'](0)
        frame = target.fetch('cw_frame', None)
        if frame is not None and frame is not seen:  # COMBINE-01: Blender 그림이 TD의 from_blender에 들어옴
            seen = frame
            width, height, rgba = frame
            last = (height - 1) * width * 4  # 마지막 줄 첫 점: 줄 순서가 그대로인지(Q-08)
            print('td: blender frame %dx%d bytes=%d first=%s last=%s' % (width, height, len(rgba), bytes(rgba[:4]).hex(), bytes(rgba[last:last + 4]).hex()), flush=True)
        for line in td.printed:
            print('td:', line, flush=True)
        td.printed.clear()
        time.sleep(1 / 60)


def blender_loop(seconds):
    """진짜 Blender처럼: 3D 화면 그리기(초당 60번)와 bpy 타이머(Bridge.tick이 돌려준 간격마다)가 따로 돈다."""
    from fake_bpy import Scene, load_bridge
    scene = Scene()
    bb = load_bridge(HERE / 'blender_bridge.py', scene)
    import os
    if os.environ.get('CW_PICTURE_PORT'):
        bb.PICTURE_PORT = int(os.environ['CW_PICTURE_PORT'])
    bridge = bb.Bridge()
    bridge.watch_files()
    bridge.picture = bb.PictureSender()
    bridge.picture.install()
    # 크기 바꾸기는 시험이 "resize" 줄을 보낼 때(전에는 40번째 그림에서 — Windows 러너에서 TD가 늦게 붙으면 첫 크기 그림을 못 봐 흔들렸음)
    import threading
    want = {'resize': False, 'open-file': False, 'report': False}
    def _listen():
        for line in sys.stdin:
            if line.strip() in want:
                want[line.strip()] = True
    threading.Thread(target=_listen, daemon=True).start()
    print('peer ready blender', flush=True)
    end = time.monotonic() + seconds
    frames, next_tick, interval = 0, 0.0, bb.TICK_SECONDS
    last_amount = scene.cube.get('cw_amount')
    while time.monotonic() < end:
        now = time.monotonic()
        if now >= next_tick:  # bpy.app.timers: 돌려준 간격 뒤에 다시 부름
            interval = bridge.tick()
            next_tick = now + interval
            amount = scene.cube.get('cw_amount')
            if amount != last_amount:  # Q-15: 값이 실제로 Blender에 들어간 때(벽시계 ms — 데스크톱 Date.now와 같은 시계)
                last_amount = amount
                print('blender: applied %r at %.1f tick=%g' % (amount, time.time() * 1000, interval), flush=True)
        if now >= getattr(blender_loop, 'next_draw', 0.0):
            blender_loop.next_draw = now + 1 / 60
            frames += 1
            if want['resize']:  # 3D 화면 크기를 바꿈(사람이 창을 늘림) — 받는 쪽이 새 크기를 따르는지
                want['resize'] = False
                scene.bpy.context.region.width, scene.bpy.context.region.height = 800, 800
                print('blender: region 800x800', flush=True)
            if want['open-file']:  # 사람이 File > Open: 같은 시계(이 고리)에서 — 진짜 Blender도 메인 스레드 하나
                want['open-file'] = False
                from fake_bpy import Object
                scene.open_file('C:/work/other.blend', objects=[Object('Suzanne', 'MESH', data='MESHDATA:Suzanne')])
                print('blender: opened other.blend', flush=True)
            if want['report']:
                want['report'] = False
                fds = len(os.listdir('/proc/self/fd')) if os.path.isdir('/proc/self/fd') else -1
                print('blender: report fds=%d handlers=%d offscreens=%d timers=%d load_post=%d session=%d' % (
                    fds, len(scene.handlers), scene.offscreens_alive, len(scene.timers), len(scene.bpy.app.handlers.load_post),
                    bridge.picture.session), flush=True)
            scene.handlers[0]()  # Blender가 3D 화면을 그릴 때 부르는 것
        time.sleep(0.001)
    bridge.close()

if __name__ == '__main__':
    {'td': td_loop, 'blender': blender_loop}[sys.argv[1]](float(sys.argv[2]))
