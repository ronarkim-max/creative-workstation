# SPDX-License-Identifier: GPL-3.0-or-later
'''BLEND-EMBED-01(#112) 시험 전용: 진짜 사이드카(integrations/blender_sidecar.py)를 그대로 돌리되 evaluate만 일부러 늦춤.
  python3 -s slow_sidecar.py <blender_sidecar.py> <delay-file>
delay-file 안의 숫자(ms)를 evaluate마다 다시 읽어 그만큼 잔 뒤 진짜 평가를 한다(파일이 없거나 0이면 그대로). 제품 코드·배포본에는 들어가지 않음.
"3D 계산이 늦어져도 오디오가 계속 도는지"(사용자 2026-11-17 08:52)를 진짜 Blender 평가로 확인하려는 것.'''
import importlib.util
import sys
import time

real, delay_file = sys.argv[1], sys.argv[2]
sys.argv = [real]  # --stdio 없이 불러 main()이 바로 돌지 않게
spec = importlib.util.spec_from_file_location('blender_sidecar', real)
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
_evaluate = mod.Sidecar.evaluate


def slow_evaluate(self, req):
    try:
        ms = float(open(delay_file, encoding='utf-8').read().strip() or 0)
    except (OSError, ValueError):
        ms = 0
    if ms > 0:
        time.sleep(ms / 1000)
    return _evaluate(self, req)


mod.Sidecar.evaluate = slow_evaluate
sys.argv = [real, '--stdio']
mod.main()
