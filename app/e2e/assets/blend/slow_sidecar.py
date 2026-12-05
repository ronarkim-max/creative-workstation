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

# PERF-LINK-01(시험 전용 · 더하기만): 요청 종류마다 답 수·답 바이트(CWJ 줄 그대로)·사이드카 안 처리 시간을 <delay-file>.wire.json에 쌓음 — 잇기 한 바퀴의 전송량을 재려고
import json  # noqa: E402
_wire, _wire_file = {}, delay_file + '.wire.json'
_handle = mod.Sidecar.handle
_last = {'kind': None, 't': 0.0}


def counted_handle(self, req):
    _last['kind'] = (req.get('type') if isinstance(req, dict) else None) or '?'
    _last['t'] = time.perf_counter()
    return _handle(self, req)


def counted_out(obj):
    line = 'CWJ ' + json.dumps(obj, separators=(',', ':'), allow_nan=False) + '\n'
    k = _last['kind'] or 'boot'
    w = _wire.setdefault(k, {'n': 0, 'bytes': 0, 'ms': 0.0, 'maxBytes': 0})
    w['n'] += 1; w['bytes'] += len(line.encode('utf-8')); w['maxBytes'] = max(w['maxBytes'], len(line.encode('utf-8')))
    w['ms'] += (time.perf_counter() - _last['t']) * 1000 if _last['kind'] else 0
    _last['kind'] = None
    sys.stdout.write(line); sys.stdout.flush()
    try:
        with open(_wire_file, 'w', encoding='utf-8') as f:
            json.dump(_wire, f)
    except OSError:
        pass


mod.Sidecar.handle = counted_handle

# PK-18(시험 전용 · 더하기만): 짓는 도중 끊김을 맞추려고 — 켜질 때 이 프로세스 번호를 <delay-file>.pid에, '# cw-slow'가 든 MCP 코드는
# <delay-file>.mcp(ms)만큼 잔 뒤 진짜로 돌림(자기 전에 <delay-file>.mcp-busy를 씀 → 시험이 그때 이 프로세스를 죽임). 표시 없는 코드·앱 요청은 그대로.
import os  # noqa: E402
try:
    with open(delay_file + '.pid', 'w', encoding='utf-8') as f:
        f.write(str(os.getpid()))
except OSError:
    pass
_mcp_run = mod.Sidecar._mcp_run


def slow_mcp_run(self, cmd):
    code = ((cmd or {}).get('params') or {}).get('code') if isinstance(cmd, dict) else None
    if isinstance(code, str) and '# cw-slow' in code:
        try:
            ms = float(open(delay_file + '.mcp', encoding='utf-8').read().strip() or 0)
        except (OSError, ValueError):
            ms = 0
        if ms > 0:
            with open(delay_file + '.mcp-busy', 'w', encoding='utf-8') as f:
                f.write(str(os.getpid()))
            time.sleep(ms / 1000)
    return _mcp_run(self, cmd)


mod.Sidecar._mcp_run = slow_mcp_run
mod._out = counted_out
sys.argv = [real, '--stdio']
mod.main()
