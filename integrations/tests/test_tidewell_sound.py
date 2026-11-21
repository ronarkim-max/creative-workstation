"""ART-TIDEWELL-01 소리 부분 시험(등급: 구조 + 수치 모의 — Max·데스크톱 Pd 없음).

- Max 패치 tidewell_fdn.maxpat: 정상 JSON · 상자 id 겹침 없음 · 모든 선이 있는 상자·있는 입출구를 가리킴 · 알려진 Max 물체만 ·
  받는 길(udpreceive 7405 → /cw/world/beat · /cw/seq/tw_drip · /cw/sound · /cw/surface) · FDN 8선(tapin~/tapout~ 길이 = 설계 값) · 짓기 글과 같음
- FDN 수치 모의(numpy): Max(하우스홀더 8×8)와 Pd(하다마드 8×8) 잔향을 같은 길이·이득식·감쇠 필터로 돌려 임펄스 응답의
  Schroeder 적분으로 RT60(T20 외삽)을 재고, 설계 T60(장 I·IV)과 ±20% 안인지. Max에서 실제로 돌린 것은 아님(미검증 PC).
- Pd 짓기 글 → tidewell.fudi·tidewell.pd가 저장본과 같음(정본이 글)
"""
import importlib.util
import json
import pathlib
import unittest

import numpy as np
from scipy.signal import lfilter

ROOT = pathlib.Path(__file__).resolve().parents[1] / 'artworks' / 'tidewell'


def load(path: pathlib.Path, name: str):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


MAXB = load(ROOT / 'max' / 'build_tidewell_maxpat.py', 'tw_max')
PDB = load(ROOT / 'pd' / 'build_tidewell_pd.py', 'tw_pd')

MAX_OBJECTS = {'udpreceive', 'route', 'r', 's', 'expr', 'change', 'unpack', 'pack', 'i', '+', '%', 't', 'sig~', '*~', '+~', '-~', 'cycle~',
               'line~', 'tapin~', 'tapout~', 'onepole~', 'tanh~', 'dac~', '/', '>', 'gate'}


def fdn_rt60(lengths_ms, gains, matrix, damp_hz, sr=48000, seconds=14.0):
    """블록 처리(블록 ≤ 가장 짧은 지연이라 정확) — 임펄스 응답 → Schroeder 적분 → T20 기울기로 RT60"""
    d = [int(round(l * sr / 1000)) for l in lengths_ms]
    blk = min(d) // 2
    n = int(seconds * sr)
    bufs = [np.zeros(n + max(d) + blk) for _ in d]
    a = np.exp(-2 * np.pi * damp_hz / sr)  # onepole: y = (1-a)x + a y[-1]
    zis = [np.zeros(1) for _ in d]
    out = np.zeros(n)
    x = np.zeros(n); x[0] = 1.0
    for s in range(0, n - blk, blk):
        ys = []
        for k in range(8):
            rd = bufs[k][s:s + blk]  # 쓰기 위치 = 읽기 위치 + d[k]
            y, zis[k] = lfilter([1 - a], [1, -a], rd, zi=zis[k])
            ys.append(y * gains[k])
        Y = np.array(ys)
        fb = matrix @ Y
        for k in range(8):
            bufs[k][s + d[k]:s + d[k] + blk] += fb[k] + (x[s:s + blk] if k % 2 == 0 else -x[s:s + blk])
        out[s:s + blk] = Y[0::2].sum(axis=0)
    e = np.cumsum((out ** 2)[::-1])[::-1]
    edc = 10 * np.log10(e / e[0] + 1e-30)
    t = np.arange(n) / sr
    i5, i25 = np.argmax(edc < -5), np.argmax(edc < -25)
    slope = (edc[i25] - edc[i5]) / (t[i25] - t[i5])
    return -60 / slope


class TidewellMaxPatch(unittest.TestCase):
    def setUp(self):
        self.path = ROOT / 'max' / 'tidewell_fdn.maxpat'
        self.doc = json.loads(self.path.read_text(encoding='utf-8'))

    def test_structure(self):
        p = self.doc['patcher']
        boxes = {b['box']['id']: b['box'] for b in p['boxes']}
        self.assertEqual(len(boxes), len(p['boxes']), 'id 겹침')
        for line in p['lines']:
            (a, o), (b, i) = line['patchline']['source'], line['patchline']['destination']
            self.assertIn(a, boxes); self.assertIn(b, boxes)
            self.assertLess(o, boxes[a]['numoutlets'], f'{boxes[a].get("text")} 출구 {o}')
            self.assertLess(i, boxes[b]['numinlets'], f'{boxes[b].get("text")} 입구 {i}')
        heads = {bx['text'].split()[0] for bx in boxes.values() if bx['maxclass'] == 'newobj'}
        self.assertTrue(heads <= MAX_OBJECTS, heads - MAX_OBJECTS)
        texts = [bx.get('text', '') for bx in boxes.values()]
        self.assertIn('udpreceive 7405', texts)
        route = next(t for t in texts if t.startswith('route /cw/world/beat'))
        for addr in ['/cw/world/playing', '/cw/seq/tw_drip', '/cw/seq/tw_strike', '/cw/sound', '/cw/surface']:
            self.assertIn(addr, route.split())
        taps = sorted(float(t.split()[1]) for t in texts if t.startswith('tapout~'))
        self.assertEqual(taps, sorted(MAXB.FDN_LENGTHS_MS))
        self.assertEqual(sum(1 for t in texts if t.startswith('tapin~')), 8)
        self.assertEqual(sum(1 for t in texts if t == 'dac~'), 1)
        # 쉼표가 든 expr은 Max 파일 글대로 \, 로
        for t in texts:
            if t.startswith('expr') and ',' in t:
                self.assertNotRegex(t, r'(?<!\\),', t)

    def test_built_from_source(self):
        self.assertEqual(json.loads(json.dumps(MAXB.build().json())), self.doc)


class TidewellFdnModel(unittest.TestCase):
    def test_max_householder_rt60(self):
        H = np.eye(8) - 0.25 * np.ones((8, 8))
        for ch in (0, 3):
            T = MAXB.T60_BY_CHAPTER[ch] * (0.6 + 0.8 * 0.5)  # /cw/surface 0.5(중간)
            g = [10 ** (-3 * L / 1000 / T) for L in MAXB.FDN_LENGTHS_MS]
            rt = fdn_rt60(MAXB.FDN_LENGTHS_MS, g, H, MAXB.DAMP_HZ, seconds=min(16, T * 1.2))
            self.assertGreater(rt, T * 0.8, f'장 {ch + 1}: 측정 {rt:.2f} s · 설계 {T:.2f} s')
            self.assertLess(rt, T * 1.2, f'장 {ch + 1}: 측정 {rt:.2f} s · 설계 {T:.2f} s')

    def test_pd_hadamard_rt60(self):
        h2 = np.array([[1, 1], [1, -1]])
        H8 = np.kron(np.kron(h2, h2), h2)
        lens = [29.7, 37.1, 43.9, 53.3, 61.1, 71.9, 83.3, 97.1]
        for T in (3.4, 7.5):  # 패치의 장 I·IV T60
            g = [10 ** (-3 * L / 1000 / T) * 0.35355 for L in lens]
            rt = fdn_rt60(lens, g, H8, 5200, seconds=min(16, T * 1.2))
            self.assertGreater(rt, T * 0.8, f'측정 {rt:.2f} s · 설계 {T:.2f} s')
            self.assertLess(rt, T * 1.2, f'측정 {rt:.2f} s · 설계 {T:.2f} s')


class TidewellPdSource(unittest.TestCase):
    def test_pd_built_from_source(self):
        p = PDB.build()
        self.assertEqual(p.fudi(), (ROOT / 'pd' / 'tidewell.fudi').read_text(encoding='ascii'))
        self.assertEqual(p.pd(), (ROOT / 'pd' / 'tidewell.pd').read_text(encoding='ascii'))
        self.assertLess(len(p.fudi()), 64000)  # 앱 PD_PATCH_MAX


if __name__ == '__main__':
    unittest.main()
