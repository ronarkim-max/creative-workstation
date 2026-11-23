// CARDINAL-RACK-01 모듈 묶음 D — clavier · corde · crible · essaim · trame. 식은 app/src/worklets/rack/<이름>.ts 그대로.
#include "cw_rack.hpp"
#include <algorithm>
namespace cwrack {

struct Clavier : CwModule {
  static constexpr int MAXN_ = 16;
  std::vector<std::vector<int>> CH = {{0, 4, 7}, {0, 3, 7}, {0, 4, 7, 10}, {0, 4, 7, 11}, {0, 3, 7, 10}, {0, 5, 7}, {0, 7, 12}};
  const double RATE[15] = {4, 2, 4.0 / 3, 1, 2.0 / 3, 0.5, 1.0 / 3, 0.25, 1.0 / 6, 0.125, 1.0 / 12, 1.0 / 16, 0.75, 1.5, 8.0 / 3};
  uint8_t inG[MAXCH] = {}; int inNote[MAXCH];
  double nP[MAXN_] = {}, nV[MAXN_] = {}, nOrd[MAXN_] = {}; uint8_t nUp[MAXN_] = {}, nOn[MAXN_] = {};
  uint8_t vG[MAXCH] = {}; double vP[MAXCH] = {}, vV[MAXCH] = {}; int vOwn[MAXCH]; double vWait[MAXCH] = {}, vIdle[MAXCH] = {};
  double list[MAXN_ * 4] = {}, lv[MAXN_ * 4] = {}; int ord[MAXN_] = {};
  double seq = 0, lastIdx = -1, arpPitch = 0, arpVel = 0; bool arpOn = false; int prevArp = -1, prevHold = 0;
  Rng rnd; int poly_, arp_, hold_, chord, spread, strum, cvel, rate, swing, agate, oct, amode;
  explicit Clavier(IO& io) : rnd(io.seed) {
    for (int c = 0; c < MAXCH; c++) { inNote[c] = -1; vOwn[c] = -1; }
    poly_ = io.ix("poly"); arp_ = io.ix("arp"); hold_ = io.ix("hold"); chord = io.ix("chord"); spread = io.ix("spread"); strum = io.ix("strum"); cvel = io.ix("cvel"); rate = io.ix("rate"); swing = io.ix("swing"); agate = io.ix("agate"); oct = io.ix("oct"); amode = io.ix("amode");
  }
  int pickVoice(int poly) { int b = 0; double best = -1; for (int c = 0; c < poly; c++) { double sc = (vG[c] || vWait[c] > 0 ? -1e9 : 0) + vIdle[c]; if (sc > best) { best = sc; b = c; } } return b; }
  void release(int k) { for (int c = 0; c < MAXCH; c++) if (vOwn[c] == k) { vG[c] = 0; vWait[c] = 0; vOwn[c] = -1; } }
  void block(IO& io2, int n) override {
    auto& p = io2.p; Sig &vo = io2.in(0), &g = io2.in(1), &vel = io2.in(2), &oG = io2.out(0), &oP = io2.out(1), &oV = io2.out(2); double SR = io2.SR;
    int poly = std::max(1, std::min(MAXCH, (int)jsround(p[poly_]))); bool arp = p[arp_] > 0.5, hold = p[hold_] > 0.5;
    for (int c = poly; c < MAXCH; c++) { vG[c] = 0; vWait[c] = 0; }
    if (prevArp != (arp ? 1 : 0)) { for (int c = 0; c < MAXCH; c++) { vG[c] = 0; vWait[c] = 0; vOwn[c] = -1; } prevArp = arp ? 1 : 0; lastIdx = -1; }
    if (prevHold && !hold) for (int k = 0; k < MAXN_; k++) if (nOn[k] && nUp[k]) { nOn[k] = 0; release(k); }
    prevHold = hold ? 1 : 0;
    int ci = (int)jsround(p[chord]); const std::vector<int>& tones = ci >= 0 && ci < (int)CH.size() ? CH[ci] : CH[2];
    double sOct = jsround((p[spread] - 12) / 12), strumS = (p[strum] / 1000) * SR, cvl = p[cvel] * 10;
    int ri = (int)jsround(p[rate]); double stepB = ri >= 0 && ri < 15 && RATE[ri] ? RATE[ri] : 0.25;
    double sw = std::max(0.0, (p[swing] - 0.5) * 2), gl = p[agate]; double octs = jsround(p[oct]); int mode = (int)jsround(p[amode]);
    oG.n = oP.n = oV.n = poly; oG.st = oP.st = oV.st = false;
    int gn = io2.con[1] ? g.n : 0;
    for (int i = 0; i < n; i++) {
      for (int c = 0; c < gn; c++) {
        double gv = g.L[c][i];
        if (!inG[c] && gv > 1) {
          inG[c] = 1;
          int k = 0; while (k < MAXN_ && nOn[k]) k++;
          if (k >= MAXN_) { int o = 0; for (int j = 1; j < MAXN_; j++) if (nOrd[j] < nOrd[o]) o = j; k = o; release(k); }
          nOn[k] = 1; nUp[k] = 0; nOrd[k] = seq++; nP[k] = io2.con[0] ? vo.L[vo.n == 1 ? 0 : std::min(c, vo.n - 1)][i] : 0; nV[k] = io2.con[2] ? vel.L[vel.n == 1 ? 0 : std::min(c, vel.n - 1)][i] : 10;
          inNote[c] = k;
          if (!arp) for (int t = 0; t < (int)tones.size() && t < 5; t++) {
            int v = pickVoice(poly);
            vOwn[v] = k; vG[v] = 0; vWait[v] = t * strumS + (t == 0 ? 0 : 0.5);
            vP[v] = nP[k] + (tones[t] + (t >= 2 && t % 2 == 0 ? sOct * 12 : 0)) / 12;
            vV[v] = std::max(0.0, std::min(10.0, nV[k] + (t > 0 ? cvl : 0)));
            if (t == 0) { vG[v] = 1; vWait[v] = 0; }
          }
        } else if (inG[c] && gv < 0.1) {
          inG[c] = 0;
          int k = inNote[c];
          if (k >= 0 && nOn[k]) { if (hold) nUp[k] = 1; else { nOn[k] = 0; release(k); } }
          inNote[c] = -1;
        }
      }
      if (!arp) for (int c = 0; c < poly; c++) if (vWait[c] > 0) { vWait[c] -= 1; if (vWait[c] <= 0) { vWait[c] = 0; if (vOwn[c] >= 0) vG[c] = 1; } }
      if (arp) {
        int m = 0;
        for (int k = 0; k < MAXN_; k++) if (nOn[k]) ord[m++] = k;
        if (mode != 5) for (int a = 1; a < m; a++) { int t = ord[a]; int b = a - 1; while (b >= 0 && nP[ord[b]] > nP[t]) { ord[b + 1] = ord[b]; b--; } ord[b + 1] = t; }
        else for (int a = 1; a < m; a++) { int t = ord[a]; int b = a - 1; while (b >= 0 && nOrd[ord[b]] > nOrd[t]) { ord[b + 1] = ord[b]; b--; } ord[b + 1] = t; }
        int L = 0;
        for (int o = 0; o < octs; o++) for (int a = 0; a < m; a++) { list[L] = nP[ord[a]] + o; lv[L] = nV[ord[a]]; L++; }
        double beat = io2.bus->beat0 + i * io2.bus->dBeat, b = beat / stepB + 1e-9, idx = std::floor(b), fr = b - idx;
        double off = std::fmod(idx, 2) == 1 ? sw : 0; bool open = L > 0 && fr >= off && fr < off + (1 - off) * gl;
        if (idx != lastIdx && L > 0) {
          lastIdx = idx;
          long long ii = (long long)idx; int j = 0;
          if (mode == 0 || mode == 5) j = (int)(ii % L);
          else if (mode == 1) j = L - 1 - (int)(ii % L);
          else if (mode == 2 || mode == 3) { int per = std::max(1, 2 * L - 2); int q = (int)(ii % per); j = q < L ? q : per - q; if (mode == 3) j = L - 1 - j; }
          else if (mode == 4) j = (int)std::fmod(std::floor(rnd() * L), L);
          else if (mode == 6) { int q = (int)(ii % L), h = q >> 1; j = q % 2 == 0 ? h : L - 1 - h; }
          else if (mode == 7) { int q = (int)(ii % L), mid = (L - 1) >> 1, h = (q + 1) >> 1; j = std::min(L - 1, std::max(0, q % 2 == 1 ? mid + h : mid - h)); }
          arpPitch = list[j]; arpVel = lv[j];
        }
        if (mode == 8) { for (int c = 0; c < poly; c++) { vG[c] = open && c < L ? 1 : 0; if (c < L) { vP[c] = list[c]; vV[c] = lv[c]; } } }
        else { vG[0] = open ? 1 : 0; vP[0] = arpPitch; vV[0] = arpVel; for (int c = 1; c < poly; c++) vG[c] = 0; }
        arpOn = open;
      }
      for (int c = 0; c < poly; c++) {
        oG.L[c][i] = vG[c] ? 10.f : 0.f; oP.L[c][i] = (float)vP[c]; oV.L[c][i] = (float)vV[c];
        if (vG[c]) vIdle[c] = 0; else vIdle[c] += 1;
      }
    }
    for (int c = 0; c < poly; c++) { oG.copyLR(c, n); oP.copyLR(c, n); oV.copyLR(c, n); }
  }
};

struct Corde : CwModule {
  static constexpr int N = 64;
  double R[2][N] = {}, I[2][N] = {}, V[N] = {}; float tab[2][N] = {}, old[2][N] = {};
  double ph[MAXCH] = {}, env[MAXCH] = {}; uint8_t gOn[MAXCH] = {}; double fz[MAXCH * 4] = {};
  Rng rnd; double tick = 0, mt = 0, xf = 1, reseedT = 0, lastEnergy = -1, sideLv = 0; double per;
  int energy, size, throw_, spread, read, smooth, pinch, relief, warp, motion, land_, dir, couple, mx, my, atk, rel, clip, ftype, cut, res, reseed, gseed, pitch;
  explicit Corde(IO& io) : rnd(io.seed), per(io.SR / 240) {
    energy = io.ix("energy"); size = io.ix("size"); throw_ = io.ix("throw"); spread = io.ix("spread"); read = io.ix("read"); smooth = io.ix("smooth"); pinch = io.ix("pinch"); relief = io.ix("relief"); warp = io.ix("warp"); motion = io.ix("motion"); land_ = io.ix("land"); dir = io.ix("dir"); couple = io.ix("couple"); mx = io.ix("mx"); my = io.ix("my"); atk = io.ix("atk"); rel = io.ix("rel"); clip = io.ix("clip"); ftype = io.ix("ftype"); cut = io.ix("cut"); res = io.ix("res"); reseed = io.ix("reseed"); gseed = io.ix("gseed"); pitch = io.ix("pitch");
    seed(io.p); extract(io.p); for (int f = 0; f < 2; f++) std::memcpy(old[f], tab[f], sizeof tab[f]); xf = 1;
  }
  static double land(int k, double x) {
    switch (k) {
      case 0: { double a = (x - 0.5) * 4; return std::min(1.0, (a * a - 1) * (a * a - 1) / 9); }
      case 1: return std::min(1.0, std::pow((x - 0.5) * 2, 2));
      case 2: return x;
      case 3: return 0.5 + 0.5 * std::cos(x * M_PI * 2 * 6);
      case 4: return x < 0.6 ? 0 : 1;
      default: return std::exp(-std::pow(x - 0.3, 2) / 0.004) + std::exp(-std::pow(x - 0.7, 2) / 0.004);
    }
  }
  void seed(const std::vector<double>& p) {
    int mode = (int)jsround(p[energy]); double sz = p[size], th = p[throw_];
    for (int f = 0; f < 2; f++) {
      double k0 = th * (1 + (f ? p[spread] : 0)) * M_PI * 0.8, w = std::max(1.5, sz * N * 0.5);
      for (int x = 0; x < N; x++) {
        double a = 0;
        if (mode == 0) a = std::exp(-std::pow((x - N * 0.35) / w, 2));
        else if (mode == 1) a = std::exp(-std::pow((x - N * 0.3) / w, 2)) + std::exp(-std::pow((x - N * 0.7) / w, 2));
        else a = rnd() * 2 - 1;
        R[f][x] = a * std::cos(k0 * x); I[f][x] = a * std::sin(k0 * x);
      }
    }
    lastEnergy = mode;
  }
  void extract(const std::vector<double>& p) {
    int rd = (int)jsround(p[read]); double sm = p[smooth], pin = p[pinch];
    for (int f = 0; f < 2; f++) {
      float* t = tab[f]; float* o = old[f];
      for (int x = 0; x < N; x++) o[x] = t[x];
      for (int x = 0; x < N; x++) {
        double xs = jsround(0.5 * N + (x - 0.5 * N) * (1 - pin * 0.7));
        int j = (int)std::min((double)N - 1, std::max(0.0, xs));
        t[x] = (float)(rd == 0 ? R[f][j] * R[f][j] + I[f][j] * I[f][j] : rd == 1 ? R[f][j] : I[f][j]);
      }
      if (sm > 0) { float* tmp = o; double a = sm * 0.5; for (int x = 0; x < N; x++) tmp[x] = (float)(t[x] * (1 - 2 * a) + a * ((double)t[(x + N - 1) % N] + t[(x + 1) % N])); for (int x = 0; x < N; x++) { float v = tmp[x]; tmp[x] = t[x]; t[x] = v; } }
      double mean = 0; for (int x = 0; x < N; x++) mean += t[x]; mean /= N;
      double mxv = 1e-9; for (int x = 0; x < N; x++) { t[x] = (float)(t[x] - mean); if (std::fabs((double)t[x]) > mxv) mxv = std::fabs((double)t[x]); }
      for (int x = 0; x < N; x++) t[x] = (float)(t[x] / mxv);
    }
    xf = 0;
  }
  void evolve(const std::vector<double>& p, double speed, double depth) {
    double rlf = p[relief] * 1.6, wp = p[warp]; int mo = (int)jsround(p[motion]), lk = (int)jsround(p[land_]);
    mt += (0.25 + 4 * speed * speed) / 240;
    double m = depth * (mo == 0 ? std::sin(mt * 2.1) : mo == 1 ? std::sin(mt * 1.3) : mo == 2 ? std::sin(mt * 0.7) : mo == 3 ? std::sin(mt * 5.3) * std::sin(mt * 0.9) : mo == 4 ? (std::sin(mt * 3) > 0.6 ? 1 : 0) : 0);
    for (int x = 0; x < N; x++) {
      double u = x / (double)(N - 1);
      double tilt = mo == 2 || mo == 1 ? m * (u - 0.5) * 2 : 0;
      double h = land(lk, mo == 1 ? std::min(1.0, std::max(0.0, u + m * 0.15)) : u) * rlf * (mo == 0 || mo == 4 ? 1 + 0.6 * m : 1);
      h += wp * (u - 0.5) * 0.8 + tilt * 0.5 + sideLv * rlf * std::sin(u * M_PI);
      V[x] = std::max(-0.5, std::min(2.0, h));
    }
    int steps = (int)std::max(1.0, jsround(4 * (0.25 + 4 * speed * speed))); double dt = (p[dir] > 0.5 ? -1 : 1) * 0.12, cp = p[couple] * 0.02;
    for (int s = 0; s < steps; s++) for (int f = 0; f < 2; f++) {
      double* r = R[f]; double* im = I[f];
      for (int x = 0; x < N; x++) { double l = im[(x + N - 1) % N], rr = im[(x + 1) % N]; r[x] += dt * (-0.5 * (l + rr - 2 * im[x]) + V[x] * im[x]); }
      for (int x = 0; x < N; x++) { double l = r[(x + N - 1) % N], rr = r[(x + 1) % N]; im[x] -= dt * (-0.5 * (l + rr - 2 * r[x]) + V[x] * r[x]); }
    }
    if (cp > 0) for (int x = 0; x < N; x++) { double a = R[0][x], b = R[1][x], c = I[0][x], d = I[1][x]; R[0][x] += cp * (b - a); R[1][x] += cp * (a - b); I[0][x] += cp * (d - c); I[1][x] += cp * (c - d); }
    for (int f = 0; f < 2; f++) { double e = 0; for (int x = 0; x < N; x++) e += R[f][x] * R[f][x] + I[f][x] * I[f][x]; double k = e > 1e-12 ? std::sqrt((N * 0.2) / e) : 1; for (int x = 0; x < N; x++) { R[f][x] *= k; I[f][x] *= k; } }
  }
  void block(IO& io2, int n) override {
    auto& p = io2.p; Sig &vo = io2.in(0), &g = io2.in(1), &side = io2.in(2), &mxc = io2.in(3), &myc = io2.in(4); double SR = io2.SR;
    int ch = std::max(io2.con[0] ? vo.n : 1, io2.con[1] ? g.n : 1);
    Sig &oL = io2.out(0), &oR = io2.out(1), &oS = io2.out(2);
    oL.n = oR.n = oS.n = ch; oL.st = oR.st = false; oS.st = true;
    double speed = std::min(1.0, std::max(0.0, p[mx] + (io2.con[3] ? mxc.L[0][0] / 10.0 : 0))), depth = std::min(1.0, std::max(0.0, p[my] + (io2.con[4] ? myc.L[0][0] / 10.0 : 0)));
    if (io2.con[2]) { double s = 0; for (int i = 0; i < n; i++) s += std::fabs((double)side.L[0][i]); sideLv = sideLv * 0.8 + 0.2 * std::min(1.0, s / n / 5); } else sideLv = 0;
    if (jsround(p[energy]) != lastEnergy) seed(p);
    double kA = 1 / std::max(1.0, p[atk] * SR), kR = std::exp(-1 / std::max(1.0, p[rel] * SR * 0.3));
    double clp = p[clip]; int ft = (int)jsround(p[ftype]);
    double fc = std::min(SR * 0.45, p[cut]), gC = std::tan(M_PI * fc / SR), kq = 2 - 2 * p[res], a1 = 1 / (1 + gC * (gC + kq)), a2 = gC * a1, a3 = gC * a2;
    for (int i = 0; i < n; i++) {
      tick++;
      if (tick >= per) {
        tick -= per;
        if (p[reseed] > 0.001) { reseedT += 1.0 / 240; double period = 30 * std::pow(1.0 / 1800, p[reseed]); if (reseedT >= period) { reseedT = 0; seed(p); } }
        evolve(p, speed, depth); extract(p);
      }
      if (xf < 1) xf = std::min(1.0, xf + 1.0 / 64);
      for (int c = 0; c < ch; c++) {
        double v = io2.con[0] ? vo.L[vo.n == 1 ? 0 : std::min(c, vo.n - 1)][i] : 0;
        double gv = io2.con[1] ? g.L[g.n == 1 ? 0 : std::min(c, g.n - 1)][i] : 10;
        if (!gOn[c] && gv > 1) { gOn[c] = 1; if (p[gseed] > 0.5) seed(p); } else if (gOn[c] && gv < 0.1) gOn[c] = 0;
        if (gOn[c]) { env[c] += kA; if (env[c] > 1) env[c] = 1; } else env[c] *= kR;
        double f = std::min(SR * 0.45, p[pitch] * std::pow(2.0, v));
        double t = ph[c] + f / SR; t -= std::floor(t); ph[c] = t;
        double pos = t * N; int j = (int)std::floor(pos); double fr = pos - j; int j2 = (j + 1) % N;
        for (int s = 0; s < 2; s++) {
          const float* tb = tab[s]; const float* ob = old[s];
          double a = tb[j] + ((double)tb[j2] - tb[j]) * fr, b = ob[j] + ((double)ob[j2] - ob[j]) * fr;
          double y = (b + (a - b) * xf) * env[c];
          if (ft > 0) { int zi = (c * 2 + s) * 2; double s1 = fz[zi], s2 = fz[zi + 1]; double v3 = y - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; fz[zi] = s1; fz[zi + 1] = s2; y = ft == 1 ? v2 : ft == 2 ? v1 : y - kq * v1 - v2; }
          y = std::tanh(y * clp * 1.5) * 5 / std::max(0.5, std::tanh(1.5));
          if (s == 0) { oL.L[c][i] = (float)y; oS.L[c][i] = (float)y; } else { oR.L[c][i] = (float)y; oS.R[c][i] = (float)y; }
        }
      }
    }
    for (int c = 0; c < ch; c++) { oL.copyLR(c, n); oR.copyLR(c, n); }
  }
};

struct Crible : CwModule {
  static constexpr int MB = 64;
  std::vector<std::vector<int>> SC = {{0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11}, {0, 2, 3, 5, 7, 8, 10}, {0, 2, 4, 5, 7, 9, 11}, {0, 2, 4, 7, 9}, {0, 2, 3, 5, 7, 8, 11}, {0, 7}};
  double fq[MB] = {}, ga[MB] = {}, gc[MB] = {}, kk[MB] = {}, za[MB * 4] = {}, zc[MB * 4] = {}, en[MB * 2] = {}, ce[MB * 2] = {}, fsBuf[MB] = {};
  int nb = 0; double tph = 0; double last[12]; uint32_t noise;
  int bands, place, lo_, hi_, width, ring, formant, root, scale, car, depth, sens, gate, unv, mix, atk, rel;
  explicit Crible(IO& io) : noise(io.seed | 1u) {
    for (double& v : last) v = NAN;
    bands = io.ix("bands"); place = io.ix("place"); lo_ = io.ix("lo"); hi_ = io.ix("hi"); width = io.ix("width"); ring = io.ix("ring"); formant = io.ix("formant"); root = io.ix("root"); scale = io.ix("scale"); car = io.ix("car"); depth = io.ix("depth"); sens = io.ix("sens"); gate = io.ix("gate"); unv = io.ix("unv"); mix = io.ix("mix"); atk = io.ix("atk"); rel = io.ix("rel");
  }
  void layout(const std::vector<double>& p, double keyV, double wcv, double fcv, double SR) {
    double cur[12] = {p[bands], p[place], p[lo_], p[hi_], p[width], p[ring], p[formant], p[root], p[scale], keyV, wcv, fcv};
    bool same = true; for (int i = 0; i < 12; i++) if (!(last[i] == cur[i])) { same = false; break; }
    if (same) return;
    for (int i = 0; i < 12; i++) last[i] = cur[i];
    double want = jsround(p[bands]), lo = p[lo_], hi = std::max(lo * 1.01, p[hi_]);
    int fn = 0;
    if (p[place] < 0.5) { for (int k = 0; k < want && fn < MB; k++) fsBuf[fn++] = want == 1 ? std::sqrt(lo * hi) : lo * std::pow(hi / lo, k / (want - 1)); }
    else {
      int si = (int)jsround(p[scale]); const std::vector<int>& sc = si >= 0 && si < (int)SC.size() ? SC[si] : SC[0]; double rt = jsround(p[root]) + keyV * 12;
      for (int m = 0; m < 140 && fn < want && fn < MB; m++) { double f = 440 * std::pow(2.0, (m - 69) / 12.0); double pc = std::fmod(std::fmod(m - rt, 12) + 12, 12); if (f >= lo && f <= hi) { int r = (int)std::fmod(jsround(pc), 12); if (std::find(sc.begin(), sc.end(), r) != sc.end()) fsBuf[fn++] = f; } }
    }
    nb = std::min(MB, fn);
    double w = std::min(4.0, std::max(0.25, p[width] + wcv)) / (1 + 3 * p[ring]), fo = std::pow(2.0, std::max(-2.0, std::min(2.0, p[formant] + fcv)));
    double bwr = std::pow(2.0, w / 24) - std::pow(2.0, -w / 24), Q = 1 / bwr;
    for (int k = 0; k < nb; k++) {
      fq[k] = fsBuf[k]; kk[k] = 1 / Q;
      ga[k] = std::tan(M_PI * std::min(fsBuf[k], SR * 0.45) / SR);
      gc[k] = std::tan(M_PI * std::min(fsBuf[k] * fo, SR * 0.45) / SR);
    }
  }
  static double bp(double* z, int zi, double g, double k, double x) {
    double a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2;
    double s1 = z[zi], s2 = z[zi + 1];
    double v3 = x - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3;
    z[zi] = 2 * v1 - s1; z[zi + 1] = 2 * v2 - s2;
    return v1 * k;
  }
  void block(IO& io2, int n) override {
    auto& p = io2.p; Sig &x = io2.in(0), &carS = io2.in(1), &out = io2.out(0); double SR = io2.SR;
    double keyV = io2.con[2] ? io2.in(2).L[0][0] : 0, wcv = io2.con[3] ? io2.in(3).L[0][0] / 10.0 * 3.75 : 0, fcv = io2.con[5] ? io2.in(5).L[0][0] / 10.0 * 2 : 0;
    layout(p, keyV, wcv, fcv, SR);
    out.n = 1; out.st = true;
    int cm = (int)jsround(p[car]); double dp = p[depth], sn = std::pow(10.0, p[sens] / 20), gt = p[gate], uv = p[unv];
    double mx = std::min(1.0, std::max(0.0, p[mix] + (io2.con[4] ? io2.in(4).L[0][0] / 10.0 : 0)));
    double kA = 1 - std::exp(-1 / std::max(1.0, p[atk] / 1000 * SR)), kR = 1 - std::exp(-1 / std::max(1.0, p[rel] / 1000 * SR));
    double toneF = 440 * std::pow(2.0, (jsround(p[root]) + keyV * 12 + 36 - 69) / 12);
    double norm = 1 / std::sqrt((double)std::max(1, nb));
    for (int i = 0; i < n; i++) {
      double xl = 0, xr = 0; for (int c = 0; c < x.n; c++) { xl += x.L[c][i]; xr += x.R[c][i]; }
      double cl = xl, cr = xr;
      if (cm == 1) { cl = 0; cr = 0; for (int c = 0; c < carS.n; c++) { cl += carS.L[c][i]; cr += carS.R[c][i]; } }
      else if (cm == 2) { tph += toneF / SR; tph -= std::floor(tph); cl = cr = (2 * tph - 1 - blep(tph, toneF / SR)) * 5; }
      if (uv > 0) { noise ^= noise << 13; noise ^= noise >> 17; noise ^= noise << 5; double w = ((double)noise / 4294967296.0 * 2 - 1) * 5 * uv; cl += w; cr += w; }
      double yl = 0, yr = 0;
      for (int k = 0; k < nb; k++) {
        for (int s = 0; s < 2; s++) {
          double a = bp(za, (k * 2 + s) * 2, ga[k], kk[k], s ? xr : xl);
          int ei = k * 2 + s; double lv = std::fabs(a) * sn;
          en[ei] += (lv - en[ei]) * (lv > en[ei] ? kA : kR);
          double cbr = bp(zc, (k * 2 + s) * 2, gc[k], kk[k], s ? cr : cl), cl2 = std::fabs(cbr);
          ce[ei] += (cl2 - ce[ei]) * (cl2 > ce[ei] ? kA : kR);
          double g = dp == 0 ? 1 : std::pow(std::min(16.0, en[ei] / std::max(ce[ei], 1e-3)), dp);
          if (gt > -59.5) { double db = 20 * std::log10(std::max(1e-9, en[ei] / 10)); g *= std::min(1.0, std::max(0.0, (db - (gt - 12)) / 12)); }
          double cb = cbr * g;
          if (s) yr += cb; else yl += cb;
        }
      }
      if (dp == 0) { yl *= norm; yr *= norm; }
      out.L[0][i] = (float)(xl * (1 - mx) + yl * mx); out.R[0][i] = (float)(xr * (1 - mx) + yr * mx);
    }
  }
};

struct Essaim : CwModule {
  static constexpr int MN = 32;
  double PR[10][7][3];
  double b0[MN] = {}, b1[MN] = {}, b2[MN] = {}, a1[MN] = {}, a2[MN] = {}, z[MN * 4] = {}, nf[MN] = {}, ng[MN] = {}, nq[MN] = {};
  int nn = 7; int pa, pb, morph, shift, pinch, spread, scale, bite, tilt, rake, mix;
  explicit Essaim(IO& io) {
    const double t[10][7][3] = {
      {{100, 0, 1}, {200, 0, 1}, {400, 0, 1}, {800, 0, 1}, {1600, 0, 1}, {3200, 0, 1}, {6400, 0, 1}},
      {{2000, -6, 0.7}, {3000, -12, 0.7}, {4500, -18, 0.7}, {6500, -18, 0.7}, {9000, -18, 0.7}, {12000, -18, 0.7}, {15000, -18, 0.7}},
      {{40, -18, 0.7}, {60, -18, 0.7}, {90, -18, 0.7}, {130, -18, 0.7}, {180, -12, 0.7}, {250, -6, 0.7}, {350, -3, 0.7}},
      {{800, 18, 4}, {100, -12, 0.7}, {150, -12, 0.7}, {5000, -12, 0.7}, {8000, -12, 0.7}, {12000, -12, 0.7}, {60, -12, 0.7}},
      {{1000, -24, 8}, {500, 0, 1}, {2000, 0, 1}, {250, 0, 1}, {4000, 0, 1}, {8000, 0, 1}, {125, 0, 1}},
      {{220, 12, 8}, {440, 12, 8}, {660, 12, 8}, {880, 12, 8}, {1100, 12, 8}, {1320, 12, 8}, {1540, 12, 8}},
      {{300, 15, 20}, {441, 15, 20}, {648, 15, 20}, {953, 15, 20}, {1401, 15, 20}, {2059, 15, 20}, {3027, 15, 20}},
      {{600, -12, 0.8}, {900, -12, 0.8}, {1300, -12, 0.8}, {400, -6, 0.8}, {2000, -6, 0.8}, {3000, -3, 1}, {250, -3, 1}},
      {{2900, 15, 6}, {1150, 15, 6}, {800, 18, 6}, {3500, 8, 6}, {400, 0, 1}, {6000, 0, 1}, {150, 0, 1}},
      {{333, 10, 9}, {517, 10, 9}, {781, 10, 9}, {1193, 10, 9}, {1777, 10, 9}, {2699, 10, 9}, {4111, 10, 9}},
    };
    std::memcpy(PR, t, sizeof PR);
    pa = io.ix("pa"); pb = io.ix("pb"); morph = io.ix("morph"); shift = io.ix("shift"); pinch = io.ix("pinch"); spread = io.ix("spread"); scale = io.ix("scale"); bite = io.ix("bite"); tilt = io.ix("tilt"); rake = io.ix("rake"); mix = io.ix("mix");
  }
  void coef(int k, double f, double db, double q, double SR) {
    double A = std::pow(10.0, db / 40), w = 2 * M_PI * std::min(f, SR * 0.45) / SR, al = std::sin(w) / (2 * q), cw = std::cos(w), a0 = 1 + al / A;
    b0[k] = (1 + al * A) / a0; b1[k] = (-2 * cw) / a0; b2[k] = (1 - al * A) / a0; a1[k] = (-2 * cw) / a0; a2[k] = (1 - al / A) / a0;
  }
  void block(IO& io2, int n) override {
    auto& p = io2.p; Sig &x = io2.in(0), &out = io2.out(0); double SR = io2.SR;
    int ia = (int)jsround(p[pa]), ib = (int)jsround(p[pb]); auto& PA = PR[ia >= 0 && ia < 10 ? ia : 0]; auto& PB = PR[ib >= 0 && ib < 10 ? ib : 0];
    double mo = std::min(1.0, std::max(0.0, p[morph] + (io2.con[1] ? io2.in(1).L[0][0] / 10.0 : 0)));
    double sh = std::pow(2.0, std::max(-2.0, std::min(2.0, p[shift] + (io2.con[2] ? (double)io2.in(2).L[0][0] : 0))));
    double pq = std::pow(4.0, p[pinch]), sp = std::pow(2.0, p[spread]), scl = p[scale], bt = 1 + 1.5 * p[bite], tl = p[tilt];
    double rk = std::min(1.0, std::max(0.0, p[rake] + (io2.con[3] ? io2.in(3).L[0][0] / 10.0 : 0)));
    double lc = 0;
    for (int k = 0; k < 7; k++) {
      const double *A = PA[k], *B = PB[k];
      nf[k] = std::exp(std::log(A[0]) * (1 - mo) + std::log(B[0]) * mo); ng[k] = A[1] * (1 - mo) + B[1] * mo; nq[k] = std::exp(std::log(A[2]) * (1 - mo) + std::log(B[2]) * mo);
      lc += std::log(nf[k]);
    }
    double cen = std::exp(lc / 7);
    for (int k = 0; k < 7; k++) {
      double f = cen * std::pow(nf[k] / cen, sp) * sh;
      if (rk > 0) { double h = nf[0] * sh * (k + 1); f = std::exp(std::log(f) * (1 - rk) + std::log(h) * rk); }
      nf[k] = f; ng[k] = ng[k] * scl * bt; nq[k] = nq[k] * pq;
    }
    nn = 7 + (int)jsround(25 * rk);
    for (int j = 7; j < nn; j++) { nf[j] = nf[0] * (j + 1); ng[j] = 9 * rk * bt; nq[j] = 12 * pq; }
    for (int k = 0; k < nn; k++) { double g = ng[k] + (tl > 0 ? tl * std::max(0.0, std::log2(nf[k] / 20)) / 10 : 0); coef(k, nf[k], std::max(-40.0, std::min(30.0, g)), std::max(0.1, std::min(60.0, nq[k])), SR); }
    out.n = 1; out.st = true;
    double mx = p[mix];
    for (int s = 0; s < 2; s++) {
      float* o = s ? out.R[0] : out.L[0];
      for (int i = 0; i < n; i++) {
        double v = 0; for (int c = 0; c < x.n; c++) v += s ? x.R[c][i] : x.L[c][i];
        double dry = v;
        for (int k = 0; k < nn; k++) {
          int zi = (k * 2 + s) * 2;
          double y = b0[k] * v + z[zi];
          z[zi] = b1[k] * v - a1[k] * y + z[zi + 1];
          z[zi + 1] = b2[k] * v - a2[k] * y;
          v = y;
        }
        o[i] = (float)(dry * (1 - mx) + v * mx);
      }
    }
  }
};

struct Trame : CwModule {
  static constexpr int NM = 8192;
  const int SIZES[7] = {128, 256, 512, 1024, 2048, 4096, 8192}; const int OVL[3] = {2, 4, 8};
  std::vector<double> cosT, sinT, win, tre, tim;
  struct St { std::vector<double> ring, acc, re, im, mag, prev, fm, fp; } S[2];
  int N = 0; double H = 0; int ov = 0; long long pos = 0; double cnt = 0; int rd = 0; bool frozen = false, fzPrev = false; Rng rnd;
  int size, ovl, mode, mix, r1, r2;
  IO* self = nullptr;
  explicit Trame(IO& io) : rnd(io.seed) {
    cosT.resize(NM); sinT.resize(NM); win.assign(NM, 0); tre.assign(NM, 0); tim.assign(NM, 0);
    for (int j = 0; j < NM; j++) { cosT[j] = std::cos((2 * M_PI * j) / NM); sinT[j] = std::sin((2 * M_PI * j) / NM); }
    for (St& s : S) { s.ring.assign(NM, 0); s.acc.assign(NM * 2, 0); s.re.assign(NM, 0); s.im.assign(NM, 0); s.mag.assign(NM / 2 + 1, 0); s.prev.assign(NM / 2 + 1, 0); s.fm.assign(NM / 2 + 1, 0); s.fp.assign(NM / 2 + 1, 0); }
    size = io.ix("size"); ovl = io.ix("ovl"); mode = io.ix("mode"); mix = io.ix("mix"); r1 = io.ix("r1"); r2 = io.ix("r2"); self = &io;
  }
  void setup(int n, int o) {
    N = n; ov = o; H = (double)n / o; pos = 0; cnt = 0; rd = 0; frozen = false;
    for (int j = 0; j < N; j++) win[j] = 0.5 - 0.5 * std::cos((2 * M_PI * j) / N);
    for (St& s : S) { std::fill(s.ring.begin(), s.ring.end(), 0); std::fill(s.acc.begin(), s.acc.end(), 0); std::fill(s.prev.begin(), s.prev.end(), 0); }
    if (self) self->latency = N;
  }
  void fft(std::vector<double>& re, std::vector<double>& im, bool inv) {
    for (int i = 1, j = 0; i < N; i++) { int b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { std::swap(re[i], re[j]); std::swap(im[i], im[j]); } }
    for (int len = 2; len <= N; len <<= 1) {
      int step = NM / len, half = len >> 1;
      for (int i = 0; i < N; i += len) for (int k = 0; k < half; k++) {
        double c = cosT[k * step], sn = inv ? sinT[k * step] : -sinT[k * step];
        int a = i + k, b = a + half; double xr = re[b] * c - im[b] * sn, xi = re[b] * sn + im[b] * c;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
      }
    }
  }
  void frame(St& s, double rr1, double rr2, int md, double SR) {
    auto& re = s.re; auto& im = s.im; int half = N / 2; double binHz = SR / N;
    for (int j = 0; j < N; j++) { re[j] = s.ring[(int)((pos - N + j + (long long)NM * 4) % NM)] * win[j]; im[j] = 0; }
    fft(re, im, false);
    if (md != 0) {
      for (int k = 0; k <= half; k++) { tre[k] = re[k]; tim[k] = im[k]; }
      if (md == 1 || md == 2 || md == 4) {
        for (int k = 0; k <= half; k++) { re[k] = 0; im[k] = 0; }
        for (int k = 1; k < half; k++) {
          double d;
          if (md == 1) d = k + jsround(((rr1 * 2 - 1) * 2000) / binHz);
          else if (md == 2) d = std::fmod(k + jsround(rr1 * half), half);
          else { double fb = (40 * std::pow(200.0, rr1)) / binHz; d = jsround(2 * fb - k); }
          if (d > 0 && d < half) { int di = (int)d; re[di] += tre[k]; im[di] += tim[k]; }
        }
      } else if (md == 5) {
        double c = 40 * std::pow(200.0, rr1), w = 0.25 * std::pow(24.0, rr2), lo = c * std::pow(2.0, -w / 2), hi = c * std::pow(2.0, w / 2);
        for (int k = 0; k <= half; k++) { double f = k * binHz; if (f < lo || f > hi) { re[k] = 0; im[k] = 0; } }
      } else if (md == 8) {
        for (int k = 1; k < half; k++) {
          if (rnd() < rr1) { double m = std::hypot(re[k], im[k]) * (1 + (rnd() * 2 - 1) * rr2), a = rnd() * 2 * M_PI; re[k] = m * std::cos(a); im[k] = m * std::sin(a); }
        }
      } else if (md == 9) {
        double steps = std::max(2.0, jsround(64 * std::pow(1.0 / 32, rr1))); int grp = 1 + (int)jsround(rr2 * 15);
        double mx = 1e-12; for (int k = 0; k <= half; k++) { s.mag[k] = std::hypot(re[k], im[k]); if (s.mag[k] > mx) mx = s.mag[k]; }
        for (int k = 0; k <= half; k++) {
          int g0 = k - (k % grp); double m = jsround((s.mag[g0] / mx) * steps) / steps * mx, a = std::atan2(im[k], re[k]);
          re[k] = m * std::cos(a); im[k] = m * std::sin(a);
        }
      } else if (md == 13) {
        double a = rr1 * 0.97;
        for (int k = 0; k <= half; k++) { double m = std::hypot(re[k], im[k]); s.prev[k] = s.prev[k] * a + m * (1 - a); double ph = std::atan2(im[k], re[k]); re[k] = s.prev[k] * std::cos(ph); im[k] = s.prev[k] * std::sin(ph); }
      } else if (md == 15) {
        for (int k = 0; k <= half; k++) { double m = std::hypot(re[k], im[k]); if (!frozen) { s.fm[k] = m; s.fp[k] = std::atan2(im[k], re[k]); } else if (m > s.fm[k]) s.fm[k] = m; }
        for (int k = 0; k <= half; k++) { s.fp[k] += (2 * M_PI * k * H) / N; re[k] = s.fm[k] * std::cos(s.fp[k]); im[k] = s.fm[k] * std::sin(s.fp[k]); }
      }
      for (int k = 1; k < half; k++) { re[N - k] = re[k]; im[N - k] = -im[k]; }
      im[0] = 0; im[half] = 0;
    }
    fft(re, im, true);
    double g = 1 / (N * 0.375 * ov);
    for (int j = 0; j < N; j++) { int w = (rd + j) % (NM * 2); s.acc[w] += re[j] * win[j] * g; }
  }
  void block(IO& io2, int n) override {
    auto& p = io2.p; Sig &x = io2.in(0), &out = io2.out(0); double SR = io2.SR;
    int si = (int)jsround(p[size]), oi = (int)jsround(p[ovl]);
    int want = si >= 0 && si < 7 ? SIZES[si] : 1024, wo = oi >= 0 && oi < 3 ? OVL[oi] : 4;
    if (want != N || wo != ov) setup(want, wo);
    int md = (int)jsround(p[mode]); double mx = p[mix];
    auto cv = [&](int k) { return io2.con[k] ? io2.in(k).L[0][0] / 10.0 : 0.0; };
    double rr1 = std::min(1.0, std::max(0.0, p[r1] + cv(1))), rr2 = std::min(1.0, std::max(0.0, p[r2] + cv(2)));
    bool fz = io2.con[4] && io2.in(4).L[0][0] > 1;
    out.n = 1; out.st = true;
    for (int i = 0; i < n; i++) {
      for (int sd = 0; sd < 2; sd++) {
        St& s = S[sd];
        double v = 0; for (int c = 0; c < x.n; c++) v += sd ? x.R[c][i] : x.L[c][i];
        s.ring[(int)(pos % NM)] = v;
        double y = s.acc[rd]; s.acc[rd] = 0;
        double dry = s.ring[(int)((pos - N + (long long)NM * 4) % NM)];
        float* o = sd ? out.R[0] : out.L[0];
        o[i] = (float)(dry * (1 - mx) + y * mx);
      }
      rd = (rd + 1) % (NM * 2); pos++; cnt++;
      if (cnt >= H) {
        cnt = 0;
        bool doFreeze = md == 15 && (rr1 > 0.5 || fz);
        if (fz && !fzPrev) frozen = false;
        fzPrev = fz;
        for (int sd = 0; sd < 2; sd++) frame(S[sd], rr1, rr2, md == 15 && !doFreeze ? 0 : md, SR);
        frozen = doFreeze;
      }
    }
  }
};

CwModule* makeClavier(IO& io) { return new Clavier(io); }
CwModule* makeCorde(IO& io) { return new Corde(io); }
CwModule* makeCrible(IO& io) { return new Crible(io); }
CwModule* makeEssaim(IO& io) { return new Essaim(io); }
CwModule* makeTrame(IO& io) { return new Trame(io); }
}  // namespace cwrack
