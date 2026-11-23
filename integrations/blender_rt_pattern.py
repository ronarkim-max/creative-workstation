# SPDX-License-Identifier: GPL-3.0-or-later
'''TIDE-WATER-01: 절차 텍스처 노드 값의 **분포 표본**(평균 하나가 아니라) — 굽은 식(Map Range 문턱 · 곱) 뒤의 평균을 바르게 내려고.

왜: 사이드카 `_Eval`은 텍스처를 평균 하나(Voronoi 0.35 · 잡음 0.5)로 바꿔 식에 넣음. 조수정 빛 CausticDown·CausticSpot의 세기 식은
Voronoi '가장자리까지 거리'(Distance to Edge · 4D) → Map Range(0..0.07 → 1..0.04 · 자름) 두 갈래의 합 — 평균 0.35는 문턱 밖이라 늘 0.04+0.04
= 0.08이 되어 빛이 Cycles보다 ~4.5배 어두웠음(잰 값 — tools/rt-light-split.ts · 물 없이 · 튐 없이 · 그림자 없이 둔덕 Cycles 0.00164 | 실시간 0.00031).
f(평균) ≠ 평균(f): 노드 식을 표본마다 계산해 평균을 냄.

Voronoi는 Blender `voronoi.h`(GPL — 같은 저장소 라이선스)의 식 그대로: 칸 자리 + 해시 × Randomness · F1/F2/가장자리까지 거리(두 번 훑기) · 유클리드.
해시는 Blender와 다른 값이지만 **분포**(정상 확률장 — 어느 점에서나 같은 주변 분포)는 같음: 빛은 평균만 쓰므로 무늬 자리는 필요 없음.
Scale·W·입력 좌표는 분포를 바꾸지 않음(출력 거리는 늘린 좌표 공간 단위) — 그래서 표본은 (차원 · 기능 · Randomness · Detail)로만 정해짐.
모르는 경우(맨해튼·체비쇼프·Minkowski 거리 · Smooth F1 · Detail > 0 · n-Sphere 반지름)는 None → 부른 쪽이 예전 평균을 씀(정직).
'''
import math

_CACHE = {}


def _hash01(cells, d, salt):
    '''정수 칸 좌표(… × d) → [0,1)^d 고른 값(칸마다 늘 같음 · splitmix64 섞기).'''
    import numpy as np
    c = cells.astype(np.int64).astype(np.uint64)
    h = np.full(c.shape[:-1], np.uint64(0x9E3779B97F4A7C15) ^ np.uint64(salt), dtype=np.uint64)
    with np.errstate(over='ignore'):
        for k in range(c.shape[-1]):
            h = (h ^ c[..., k]) * np.uint64(0xBF58476D1CE4E5B9)
            h ^= h >> np.uint64(31)
        out = []
        for k in range(d):
            z = h + np.uint64(0x9E3779B97F4A7C15) * np.uint64(k + 1)
            z = (z ^ (z >> np.uint64(30))) * np.uint64(0xBF58476D1CE4E5B9)
            z = (z ^ (z >> np.uint64(27))) * np.uint64(0x94D049BB133111EB)
            z ^= z >> np.uint64(31)
            out.append((z >> np.uint64(11)).astype(np.float64) / float(1 << 53))
    return np.stack(out, axis=-1)


def voronoi_samples(dims, feature, randomness=1.0, n=2048, seed=1, metric='EUCLIDEAN', detail=0.0):
    '''Voronoi 'Distance' 출력의 표본 n개(고른 무작위 자리) — 같은 인자면 같은 답(저장). 모르는 설정이면 None.'''
    d = {'1D': 1, '2D': 2, '3D': 3, '4D': 4}.get(dims)
    if d is None or metric != 'EUCLIDEAN' or feature not in ('F1', 'F2', 'DISTANCE_TO_EDGE') or (detail or 0.0) > 1e-6:
        return None
    key = (d, feature, round(float(randomness), 6), int(n), int(seed))
    if key in _CACHE:
        return _CACHE[key]
    import numpy as np
    rng = np.random.default_rng(seed)
    p = rng.random((n, d)) * 4096.0
    cell = np.floor(p)
    loc = p - cell
    offs = np.array(np.meshgrid(*[[-1, 0, 1]] * d, indexing='ij')).reshape(d, -1).T  # 3^d 이웃
    cells = cell[:, None, :] + offs[None, :, :]
    pts = offs[None, :, :] + _hash01(cells, d, 17) * min(max(float(randomness), 0.0), 1.0) - loc[:, None, :]  # 점까지 벡터
    dist2 = (pts * pts).sum(-1)
    if feature == 'F1':
        v = np.sqrt(dist2.min(1))
    elif feature == 'F2':
        v = np.sqrt(np.sort(dist2, 1)[:, 1])
    else:  # 가장자리까지 거리: 가장 가까운 점 → 이웃 점마다 두 점의 가운데 면까지 거리 중 최소(Blender voronoi_distance_to_edge)
        close = pts[np.arange(n), dist2.argmin(1)]
        perp = pts - close[:, None, :]
        pl = np.sqrt((perp * perp).sum(-1))
        ok = pl * pl > 1e-4
        de = (((close[:, None, :] + pts) * 0.5) * perp).sum(-1) / np.where(ok, pl, 1.0)
        v = np.where(ok, de, 8.0).min(1)
    out = [float(x) for x in v]
    if len(_CACHE) > 32:
        _CACHE.clear()
    _CACHE[key] = out
    return out


def node_samples(node, n=2048):
    '''텍스처 노드 하나 → {출력 이름: 표본 목록} (모르는 노드·출력은 빠짐).'''
    if node.bl_idname == 'ShaderNodeTexVoronoi':
        ins = node.inputs
        rnd = ins.get('Randomness')
        det = ins.get('Detail')
        s = voronoi_samples(getattr(node, 'voronoi_dimensions', '3D'), getattr(node, 'feature', 'F1'),
                            float(rnd.default_value) if rnd is not None and not rnd.is_linked else 1.0, n=n,
                            seed=1 + (sum(map(ord, node.name)) % 997), metric=getattr(node, 'distance', 'EUCLIDEAN'),
                            detail=float(det.default_value) if det is not None and not det.is_linked else 0.0)
        if s is None or (rnd is not None and rnd.is_linked) or (det is not None and det.is_linked):
            return {}
        return {'Distance': s}
    return {}


def sampled_mean(sock, make_eval, nodes, n=2048):
    '''이어진 입력 sock의 평균 = 노드 식을 표본마다 계산한 값의 평균. nodes = 위쪽 텍스처 노드들.
    표본을 아는 노드가 하나도 없으면 None(부른 쪽이 예전 평균 길). 노드끼리는 서로 독립 표본(ASSUMPTION TIDE-WATER-INDEP — 합에서는 평균이 같음).'''
    tab = {}
    for nd in nodes:
        s = node_samples(nd, n)
        if s:
            tab[nd.name] = s
    if not tab:
        return None
    acc, got = 0.0, 0
    for i in range(n):
        ev = make_eval()
        ev.sample = {k: {o: v[i] for o, v in outs.items()} for k, outs in tab.items()}
        v = ev._f(ev.socket(sock))
        if v is None or not math.isfinite(v):
            return None
        acc += v
        got += 1
    return acc / got if got else None
