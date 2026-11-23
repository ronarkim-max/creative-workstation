#!/usr/bin/env python3
"""ART-TIDEWELL-01 소리 측정: 표본 피크·트루 피크(4배 보간, BS.1770-4 방식)·통합 음량(LUFS, K 가중 + 게이트)·
장별(또는 구간별) 스펙트럼 중심 주파수·RMS·스펙트럼 평탄도·위 봉우리 주파수. 그림(스펙트로그램)은 --png.

쓰는 법: python3 analyze.py <wav> [--bpm 72 --from-bar 0 --sections 0,12,32,48,64] [--png out.png] [--json]
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys

import numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly, lfilter


def load(path: str) -> tuple[np.ndarray, int]:
    sr, x = wavfile.read(path)
    x = x.astype(np.float64)
    if x.dtype.kind == 'i':
        x /= 32768.0
    if x.ndim == 1:
        x = x[:, None]
    return x, sr


def true_peak_db(x: np.ndarray) -> float:
    up = resample_poly(x, 4, 1, axis=0)
    p = max(np.max(np.abs(up)), 1e-12)
    return 20 * np.log10(p)


def k_weight(x: np.ndarray, sr: int) -> np.ndarray:
    # BS.1770 두 단(48 kHz 계수 — 다른 표본율은 쌍선형 다시 계산)
    import math
    f0, G, Q = 1681.974450955533, 3.999843853973347, 0.7071752369554196
    K = math.tan(math.pi * f0 / sr); Vh = 10 ** (G / 20); Vb = Vh ** 0.4996667741545416
    a0 = 1 + K / Q + K * K
    b1 = [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0]
    a1 = [1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0]
    f0, Q = 38.13547087602444, 0.5003270373238773
    K = math.tan(math.pi * f0 / sr)
    b2 = [1, -2, 1]
    a2 = [1, 2 * (K * K - 1) / (1 + K / Q + K * K), (1 - K / Q + K * K) / (1 + K / Q + K * K)]
    return lfilter(b2, a2, lfilter(b1, a1, x, axis=0), axis=0)


def lufs(x: np.ndarray, sr: int) -> float:
    y = k_weight(x, sr)
    blk, hop = int(0.4 * sr), int(0.1 * sr)
    if len(y) < blk:
        return float('-inf')
    zs = np.array([np.sum(np.mean(y[i:i + blk] ** 2, axis=0)) for i in range(0, len(y) - blk + 1, hop)])
    l = -0.691 + 10 * np.log10(np.maximum(zs, 1e-15))
    g = zs[l > -70]
    if not len(g):
        return float('-inf')
    rel = -0.691 + 10 * np.log10(np.mean(g)) - 10
    g2 = zs[(l > -70) & (l > rel)]
    return float(-0.691 + 10 * np.log10(np.mean(g2)))


def spectrum_stats(m: np.ndarray, sr: int) -> dict:
    n = 8192
    if len(m) < n:
        return {}
    w = np.hanning(n)
    acc = np.zeros(n // 2 + 1)
    for i in range(0, len(m) - n + 1, n // 2):
        acc += np.abs(np.fft.rfft(m[i:i + n] * w)) ** 2
    f = np.fft.rfftfreq(n, 1 / sr)
    band = (f > 20) & (f < 20000)
    P = acc[band]; F = f[band]
    cen = float(np.sum(F * P) / max(np.sum(P), 1e-20))
    flat = float(np.exp(np.mean(np.log(P + 1e-20))) / (np.mean(P) + 1e-20))
    # 위 봉우리(국소 최대, 서로 3% 이상 떨어짐)
    idx = np.argsort(P)[::-1]
    peaks: list[float] = []
    for i in idx:
        if 0 < i < len(P) - 1 and P[i] >= P[i - 1] and P[i] >= P[i + 1]:
            if all(abs(F[i] - q) / q > 0.03 for q in peaks):
                peaks.append(float(F[i]))
        if len(peaks) >= 8:
            break
    return {'centroid_hz': round(cen, 1), 'flatness': round(flat, 4), 'top_peaks_hz': [round(q, 1) for q in sorted(peaks)]}


def analyze(path: str, bpm: float = 72, from_bar: float = 0, sections: list[float] | None = None) -> dict:
    x, sr = load(path)
    mono = x.mean(axis=1)
    out = {
        'file': path, 'sha256': hashlib.sha256(open(path, 'rb').read()).hexdigest(), 'seconds': round(len(x) / sr, 3), 'sr': sr,
        'sample_peak_dbfs': round(20 * np.log10(max(np.max(np.abs(x)), 1e-12)), 2), 'true_peak_dbtp': round(true_peak_db(x), 2),
        'lufs_integrated': round(lufs(x, sr), 2), 'rms_dbfs': round(10 * np.log10(max(np.mean(x ** 2), 1e-20)), 2),
        'nonfinite': int(np.sum(~np.isfinite(x))),
    }
    if sections:
        bar_s = 240.0 / bpm
        secs = []
        for a, b in zip(sections[:-1], sections[1:]):
            i0, i1 = int((a - from_bar) * bar_s * sr), int((b - from_bar) * bar_s * sr)
            i0, i1 = max(0, i0), min(len(x), i1)
            if i1 - i0 < 8192:
                continue
            seg = x[i0:i1]
            s = {'bars': f'{int(a) + 1}-{int(b)}', 'rms_dbfs': round(10 * np.log10(max(np.mean(seg ** 2), 1e-20)), 2), 'lufs': round(lufs(seg, sr), 2)}
            s.update(spectrum_stats(mono[i0:i1], sr))
            secs.append(s)
        out['sections'] = secs
    return out


def spectrogram_png(path: str, png: str, bpm: float, from_bar: float, sections: list[float] | None) -> None:
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    x, sr = load(path)
    m = x.mean(axis=1)
    fig, ax = plt.subplots(figsize=(14, 5), dpi=100)
    ax.specgram(m, NFFT=4096, Fs=sr, noverlap=2048, cmap='magma', vmin=-150, vmax=-30, scale='dB')
    ax.set_yscale('symlog', linthresh=200); ax.set_ylim(30, 16000)
    ax.set_xlabel('seconds'); ax.set_ylabel('Hz'); ax.set_title(path.split('/')[-1])
    if sections:
        bar_s = 240.0 / bpm
        for b in sections:
            ax.axvline((b - from_bar) * bar_s, color='cyan', lw=0.8)
    fig.tight_layout(); fig.savefig(png)


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('wav'); ap.add_argument('--bpm', type=float, default=72); ap.add_argument('--from-bar', type=float, default=0)
    ap.add_argument('--sections', default=''); ap.add_argument('--png', default='')
    a = ap.parse_args()
    secs = [float(s) for s in a.sections.split(',')] if a.sections else None
    r = analyze(a.wav, a.bpm, a.from_bar, secs)
    if a.png:
        spectrogram_png(a.wav, a.png, a.bpm, a.from_bar, secs)
    json.dump(r, sys.stdout, ensure_ascii=False, indent=1); print()
