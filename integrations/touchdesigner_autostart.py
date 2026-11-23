'''TouchDesigner 자동 연결 (ZERO-TOUCH-CONNECT, 사용자 요구 2026-11-06 "무조건 내가 아무것도 안 해도 TD랑 Blender랑 바로 연결").

TD에는 Blender 같은 "켤 때마다 도는 전역 시작 폴더"가 없다(조사 2026-11-06). 대신 환경설정에
"Startup File Mode = Custom File" + "Custom Startup File"이 있다(docs.derivative.ca/Preferences, 2026-11-07 확인:
키 이름 general.startupfilemode · general.startupfilename, 실제 TD 2025.33230에서 읽음).

이 스크립트를 **새 TD 프로젝트에서 한 번** Textport로 실행하면:
  1. 이 프로젝트에 /cw_probe가 없으면 touchdesigner_setup.py로 만든다.
  2. (실제 TD 2025.33230 확인 2026-11-07) TD는 시작 파일을 **틀로만** 쓴다: 켜면 내용은 시작 파일, 이름은 늘 보던
     Desktop/NewProject.N.toe — 그래서 사람이 저장해도 시작 파일은 덮이지 않는다(따로 장치 필요 없음).
  3. 지금 프로젝트를 Documents/Creative-Workstation/CW_Start_<시각>.toe 로 저장(= 시작 파일, 다시 설치해도 묻는 창이 안 뜨게 늘 새 이름)하고, 지금 작업은 바로 새 세션
     파일로 옮긴다.
  4. TD 환경설정: 켤 때 그 시작 파일을 연다.
그 뒤로는 TD를 그냥 켜면 /cw_probe가 있는 새 프로젝트로 시작하고 앱에 저절로 붙는다.
자기 .toe를 열 때는 그 파일 안에 /cw_probe가 없으면 붙지 않는다 → cw_probe.tox를 끌어다 놓는다(설치 때 함께 저장됨).

되돌리기(TD 환경설정을 원래대로): Textport에서
    ui.preferences['general.startupfilemode'] = 0; ui.preferences.save()
ASSUMPTION(Claude, 2026-11-07, 사용자 전체 승인 아래): 모드 값 2 = Custom File(메뉴 순서: Default/Empty/Custom).
실행(CW-BRIDGE-HOME 11-19 — 앱이 켜질 때 고정 자리에 채움, 사용자·실행본 폴더 상관없이 같은 줄):
  import os; f = os.path.join(os.path.expanduser('~'), 'Documents', 'Creative-Workstation', 'bridge', 'touchdesigner_autostart.py'); exec(open(f, encoding='utf-8').read(), dict(globals(), __file__=f))
'''
import os
import time

CUSTOM_FILE_MODE = 2
TEMPLATE_PREFIX = 'CW_Start'


def _cw_folder():
    return os.path.join(os.path.expanduser('~'), 'Documents', 'Creative-Workstation')


def _install():
    here = os.path.dirname(os.path.abspath(__file__))
    if op('/cw_probe') is None:
        setup = os.path.join(here, 'touchdesigner_setup.py')
        with open(setup, encoding='utf-8') as handle:
            exec(compile(handle.read(), setup, 'exec'), globals())
    else:  # CW-BRIDGE-HOME(11-19): 옛 /cw_probe가 있으면(옛 시작 파일로 켜진 TD) 다리 코드를 새 판으로 바꾼 뒤 시작 파일로 저장
        refresh = os.path.join(here, 'touchdesigner_refresh_bridge.py')
        with open(refresh, encoding='utf-8') as handle:
            exec(compile(handle.read(), refresh, 'exec'), dict(globals(), __file__=refresh))
    cw = _cw_folder()
    projects = os.path.join(cw, 'projects')
    os.makedirs(projects, exist_ok=True)
    # real TD 2026-11-07: saving over an existing start file opens a "replace?" dialog (TD also numbers the name,
    # CW_Start.1.toe). A new name each install never asks; the preference then points at the newest one.
    if not project.save(os.path.join(cw, time.strftime(TEMPLATE_PREFIX + '_%Y%m%d_%H%M%S.toe'))):
        raise RuntimeError('could not save the start file in ' + cw)
    template = os.path.join(project.folder, project.name)  # TD may add a number (CW_Start.1.toe): use what it really wrote
    project.save(os.path.join(projects, time.strftime('NewProject_%Y%m%d_%H%M%S.toe')))  # keep working here, not in the start file
    ui.preferences['general.startupfilemode'] = CUSTOM_FILE_MODE
    ui.preferences['general.startupfilename'] = template
    ui.preferences.save()
    print('Creative Workstation: TouchDesigner now starts from ' + template + ' (with /cw_probe, connects by itself). '
          'This session continues in ' + project.folder + '/' + project.name + '. '
          "Undo: ui.preferences['general.startupfilemode'] = 0; ui.preferences.save()")
    return template


CW_TEMPLATE = _install()
