# DESIGN-VERIFY-01 시험용 아주 작은 가짜 TD: /cw_probe의 Constant CHOP(value0) · receive_amount(active) · store/fetch/unstore ·
# out_picture.numpyArray()(지금 신호 값으로 그림을 계산 — MODEL 'good' = 킥에 원이 커지고 저음에 붉어짐 · 'gray' = 원만 크고 흑백(P78 PC 결함)).
# 상태는 STATE 파일(JSON)에 — 부름마다 새 프로세스라도 TD처럼 값이 남음.
import json, os, time, numpy as np
STATE = os.environ['FAKE_TD_STATE']; MODEL = os.environ.get('FAKE_TD_MODEL', 'good'); MISSING = set(filter(None, os.environ.get('FAKE_TD_MISSING', '').split(',')))
NAMES = ['seq_beat','seq_note','band_level','band_low','band_mid','band_high','sound','surface','swarm','wind','particles','fm','hesitate','amount','motion']
def load():
    if os.path.exists(STATE): return json.load(open(STATE))
    return {'v': {k: 0.3 for k in NAMES}, 'rx': True, 'st': {}}
S = load()
def save(): json.dump(S, open(STATE, 'w'))
class P:
    def __init__(s, n): object.__setattr__(s, 'n', n)
    def __getattr__(s, k):
        if k == 'value0': return S['v'][s.n]
        if k == 'active': return S['rx']
        raise AttributeError(k)
    def __setattr__(s, k, x):
        if k == 'value0':
            S['v'][s.n] = float(x); S.setdefault('at', {})[s.n] = time.time(); save()
        elif k == 'active': S['rx'] = bool(x); save()
        else: raise AttributeError(k)
class Sig:
    def __init__(s, n): s.par = P(n)
class Rx:
    def __init__(s): s.par = P('rx')
class Out:
    width, height = 320, 180
    def numpyArray(s, delayed=False):
        h, w = 90, 160; y, x = np.mgrid[0:h, 0:w]
        beat = S['v']['seq_beat']
        if MODEL == 'decay':  # 박이 1이 된 뒤 0.6초 동안만 커짐(Trigger 감쇠) — 0.8초 뒤 한 번만 읽으면 놓침
            beat = beat * max(0.0, 1 - (time.time() - S.get('at', {}).get('seq_beat', 0)) / 0.6)
        r = 0.15 + 0.3 * beat
        m = (((x - w / 2) / w) ** 2 + ((y - h / 2) / h) ** 2 < r * r).astype(np.float32)
        a = np.zeros((h, w, 4), np.float32); a[..., 3] = 1
        if MODEL == 'good':
            low = S['v']['band_low']; hi = S['v']['band_high']
            a[..., 0] = m; a[..., 1] = m * (1 - low) * (1 - hi); a[..., 2] = m * (1 - low)
        else:
            a[..., 0] = m; a[..., 1] = m; a[..., 2] = m
        if MODEL == 'mono':
            return a[..., :1]
        return a
class Probe:
    def op(s, n):
        if n in NAMES: return None if n in MISSING else Sig(n)
        if n == 'receive_amount': return Rx()
        if n == 'out_picture': return Out()
        return None
    def store(s, k, v): S['st'][k] = v; save()
    def fetch(s, k, d=None, search=True): return S['st'].get(k, d)
    def unstore(s, k): S['st'].pop(k, None); save()
def op(path):
    if path == '/cw_probe': return Probe()
    if path == '/cw_probe/out_picture': return Out()
    return None
