// CARDINAL-RACK-01 모듈 묶음 B — scie · frappe · nef · pli · presse · biais · foudre · ruban. 식은 app/src/worklets/rack/<이름>.ts 그대로.
#include "cw_rack.hpp"
#include <algorithm>
namespace cwrack {

struct Scie : CwModule {
  static constexpr int MAXV = 16;
  double ph[MAXCH * MAXV], subPh[MAXCH] = {}, subLp[MAXCH] = {}, drPh[MAXV];
  int aa, width, blend, sub, detune, drift, voices, tune; const int DRIFT[5] = {0, 2, 5, 9, 16};
  explicit Scie(IO& io) : aa(io.ix("aa")), width(io.ix("width")), blend(io.ix("blend")), sub(io.ix("sub")), detune(io.ix("detune")), drift(io.ix("drift")), voices(io.ix("voices")), tune(io.ix("tune")) {
    Rng rnd(io.seed);
    for (double& v : ph) v = rnd();
    for (double& v : drPh) v = rnd();
  }
  void block(IO& io2, int n) override {
    auto& p = io2.p; Sig &vo = io2.in(0), &vcv = io2.in(1), &out = io2.out(0); double SR = io2.SR;
    int ch = io2.con[0] ? vo.n : 1;
    out.n = ch; out.st = true;
    bool b4 = aa >= 0 && jsround(p[aa]) != 0;
    double wdt = p[width], bl = p[blend], sb = p[sub], det = p[detune]; int di = (int)jsround(p[drift]); double dr = di >= 0 && di < 5 ? DRIFT[di] : 0;
    int extra = io2.con[1] ? (int)jsround(clampd(vcv.L[0][0], 0, 10) * 1.5) : 0;
    int nv = (int)clampd(jsround(p[voices]) + extra, 1, MAXV);
    double mid = (nv - 1) / 2.0;
    double norm = 1 / std::sqrt((double)nv);
    for (int c = 0; c < ch; c++) {
      float *L = out.L[c], *R = out.R[c]; const float* vl = vo.L[vo.n == 1 ? 0 : std::min(c, vo.n - 1)];
      for (int i = 0; i < n; i++) {
        double base = 261.6256 * std::pow(2.0, p[tune] / 12 + (io2.con[0] ? (double)vl[i] : 0));
        double l = 0, r = 0;
        for (int v = 0; v < nv; v++) {
          double off = nv == 1 ? 0 : (v - mid) / mid;
          double cents = off * det;
          if (dr != 0) { drPh[v] += (0.07 + v * 0.013) / SR; cents += dr * std::sin(TAU * drPh[v]); }
          double f = std::min(base * std::pow(2.0, cents / 1200), SR * 0.45), dt = f / SR; int k = c * MAXV + v;
          double t = ph[k] + dt; if (t >= 1) t -= 1; ph[k] = t;
          double y = 2 * t - 1 - (b4 ? blep4(t, dt) : blep(t, dt));
          bool centre = nv % 2 == 1 && v == mid;
          double g = centre ? 1 - bl * 0.5 : 0.5 + bl * 0.5;
          double pan = off * wdt;
          l += y * g * std::cos((pan + 1) * M_PI / 4) * M_SQRT2;
          r += y * g * std::sin((pan + 1) * M_PI / 4) * M_SQRT2;
        }
        double s = 0;
        if (sb > 0) { double dt = std::min(base / 2, SR * 0.45) / SR; double t = subPh[c] + dt; if (t >= 1) t -= 1; subPh[c] = t; double raw = 2 * t - 1 - (b4 ? blep4(t, dt) : blep(t, dt)); subLp[c] += (raw - subLp[c]) * std::min(1.0, dt * 8); s = subLp[c] * sb * 1.4; }
        L[i] = (float)(5 * std::tanh((l * norm + s) * 0.9)); R[i] = (float)(5 * std::tanh((r * norm + s) * 0.9));
      }
    }
  }
};

struct Frappe : CwModule {
  static constexpr int NM = 16, CH = MAXCH;
  std::vector<std::vector<double>> TABLE;
  double y1[CH * NM] = {}, y2[CH * NM] = {}, cA[CH * NM] = {}, cB[CH * NM] = {}, cG[CH * NM] = {}, baseW[CH * NM] = {};
  uint8_t armed[CH]; double exT[CH], exLen[CH] = {}, bendT[CH], latchF[CH] = {}, latchBend[CH] = {}; int exKind[CH] = {}; double lvl[CH] = {};
  Rng rnd; double lastBuild[CH]; const double BOUNCE[3] = {0, 0.4, 0.67};
  int body, disp, aspt, matr, decay, pos_, pitch, bend, exc, hit, noiz, level;
  static std::vector<double> mk(double (*f)(double, double), int mn) {
    std::vector<double> v; for (int a = mn; a < 9; a++) for (int b = mn; b < 9; b++) v.push_back(f(a, b));
    std::sort(v.begin(), v.end());
    std::vector<double> u; for (double x : v) if (u.empty() || x - u.back() > 1e-6) u.push_back(x);
    std::vector<double> o; for (size_t i = 0; i < u.size() && (int)i < NM; i++) o.push_back(u[i] / u[0]); return o;
  }
  explicit Frappe(IO& io) : rnd(io.seed) {
    body = io.ix("body"); disp = io.ix("disp"); aspt = io.ix("aspt"); matr = io.ix("matr"); decay = io.ix("decay"); pos_ = io.ix("pos"); pitch = io.ix("pitch"); bend = io.ix("bend"); exc = io.ix("exc"); hit = io.ix("hit"); noiz = io.ix("noiz"); level = io.ix("level");
    TABLE.push_back(mk([](double m, double n) { return std::sqrt(m * m + n * n); }, 1));
    TABLE.push_back(mk([](double m, double n) { return std::sqrt(m * m + (n / 1.5) * (n / 1.5)); }, 1));
    TABLE.push_back(mk([](double m, double n) { return std::sqrt(m * m + m * n + n * n); }, 1));
    TABLE.push_back(mk([](double m, double n) { return std::sqrt(m * m + m * n + n * n + 0.5 * m); }, 0));
    TABLE.push_back({1, 1.594, 2.136, 2.296, 2.653, 2.918, 3.156, 3.501, 3.6, 3.652, 4.06, 4.154, 4.231, 4.601, 4.832, 4.903});
    TABLE.push_back(mk([](double m, double n) { return m * m + n * n; }, 1));
    TABLE.push_back({1, 1.183, 1.506, 2, 2.514, 2.662, 3.011, 4.166, 5.433, 6.796, 8.215, 9.67, 11.15, 12.65, 14.17, 15.7});
    TABLE.push_back({1, 2.756, 5.404, 8.933, 13.34, 18.64, 24.81, 31.87, 39.81, 48.63, 58.33, 68.92, 80.39, 92.75, 106, 120.1});
    TABLE.push_back({1, 6.267, 17.55, 34.39, 56.84, 84.91, 118.6, 157.9, 202.9, 253.5, 309.8, 371.7, 439.3, 512.5, 591.4, 675.9});
    for (auto& t : TABLE) while ((int)t.size() < NM) t.push_back(t.back() * 1.1);
    std::memset(armed, 1, sizeof armed); for (int c = 0; c < CH; c++) { exT[c] = 1e9; bendT[c] = 1e9; lastBuild[c] = -1; }
  }
  void strike(int c, std::vector<double>& p, double pitchV, double SR) {
    int ti = (int)jsround(p[body]); const std::vector<double>* tabp = ti >= 0 && ti < (int)TABLE.size() ? &TABLE[ti] : nullptr;
    double dsp = p[disp], as = p[aspt], mt = p[matr], dec = p[decay], ps = p[pos_];
    latchF[c] = p[pitch] * std::pow(2.0, pitchV); latchBend[c] = p[bend]; bendT[c] = 0;
    for (int k = 0; k < NM; k++) {
      double r = std::pow(tabp ? (*tabp)[k] : NAN, 1 + dsp);
      if (as > 0 && k > 0) r *= 1 + (k % 2 ? 1 : -1) * as * 0.18;
      double T = std::max(0.004, dec * std::pow(r, -mt * 1.5));
      int i = c * NM + k;
      baseW[i] = r;
      cA[i] = std::exp(-6.9 / (T * SR));
      cG[i] = std::fabs(std::cos(ps * M_PI * std::min(r, 8.0) / 2)) / std::sqrt(r);
    }
    exKind[c] = (int)jsround(p[exc]); exT[c] = 0;
    double h = p[hit];
    int e = exKind[c];
    exLen[c] = e == 1 ? h * 8 : e == 2 ? h / 4 : e == 3 ? 0.03 : e == 4 ? h * 3 : e == 5 ? 0.08 : e == 6 ? 0.12 : e == 7 ? 0.25 : e == 8 ? 0.5 : h;
    lastBuild[c] = 1;
  }
  void block(IO& io2, int n) override {
    auto& p = io2.p; Sig &tr = io2.in(0), &vo = io2.in(1), &ain = io2.in(2), &out = io2.out(0); double SR = io2.SR;
    int ch = std::min(CH, std::max(io2.con[0] ? tr.n : 1, io2.con[2] ? ain.n : 1));
    out.n = ch; out.st = true;
    double nz_ = p[noiz], lv_ = p[level];
    for (int c = 0; c < ch; c++) {
      const float* tl = tr.L[tr.n == 1 ? 0 : std::min(c, tr.n - 1)]; const float* vl = vo.L[vo.n == 1 ? 0 : std::min(c, vo.n - 1)];
      const float* al = ain.L[ain.n == 1 ? 0 : std::min(c, ain.n - 1)]; const float* ar = ain.R[ain.n == 1 ? 0 : std::min(c, ain.n - 1)];
      if (lastBuild[c] < 0) { strike(c, p, 0, SR); exT[c] = 1e9; }
      float *L = out.L[c], *R = out.R[c];
      for (int i = 0; i < n; i++) {
        double tv = io2.con[0] ? tl[i] : 0;
        if (armed[c] && tv > 1) { armed[c] = 0; strike(c, p, io2.con[1] ? (double)vl[i] : 0, SR); lvl[c] = std::min(1.0, tv / 10); } else if (!armed[c] && tv < 0.1) armed[c] = 1;
        double e = 0;
        double t = exT[c] / SR, len = exLen[c];
        if (t < len) {
          int k = exKind[c]; double ph = t / len;
          double tone = std::sin(M_PI * ph);
          double nz = rnd() * 2 - 1;
          if (k == 0 || k == 1 || k == 4) e = tone;
          else if (k == 2) e = tone * 0.5 + nz * 0.5;
          else if (k == 3 || k == 5) e = nz * (1 - ph) * 0.5;
          else if (k == 6) { for (int j = 0; j < 3; j++) { double q = (ph - BOUNCE[j]) * 30; if (q >= 0 && q < 1) e += std::sin(M_PI * q) * (1 - j * 0.3); } }
          else if (k == 7) e = rnd() < 0.004 ? 1 : 0;
          else e = nz * 0.15;
          e = (e * (1 - nz_) + nz * nz_ * (t < 0.003 ? 1 : 0)) * lvl[c];
          exT[c]++;
        }
        double ext = io2.con[2] ? ((double)al[i] + ar[i]) / 10 : 0;
        double x = e + ext * 0.2;
        double bt = bendT[c] / SR; bendT[c]++;
        double fm = std::pow(2.0, (latchBend[c] / 12) * std::exp(-bt / 0.05));
        double f0 = latchF[c] * fm;
        double y = 0;
        for (int k = 0; k < NM; k++) {
          int j = c * NM + k; double f = f0 * baseW[j];
          if (f >= SR * 0.45) continue;
          double w = TAU * f / SR, a = cA[j];
          double v = 2 * a * std::cos(w) * y1[j] - a * a * y2[j] + x * cG[j] * std::sin(w) * 4;
          y2[j] = y1[j]; y1[j] = v; y += v;
        }
        double v = 5 * std::tanh(y * lv_ * 0.5);
        L[i] = (float)v; R[i] = (float)v;
      }
    }
  }
};

struct Nef : CwModule {
  double sc; int LENS[8]; std::vector<float> lines[8]; int idx[8] = {}; double damp[8] = {};
  int ER[8]; const double ERG[8] = {0.9, -0.8, 0.7, -0.62, 0.55, -0.48, 0.42, -0.37};
  int eLen; std::vector<float> eb[2]; int ew = 0;
  int apL[2]; std::vector<float> ap[2]; int apI[2] = {}; double ph = 0; double o[8] = {}, gains[8] = {};
  int time, frz, colour, texture, early, mix, mod;
  explicit Nef(IO& io) {
    double SR = io.SR; sc = SR / 48000;
    const int L0[8] = {1153, 1409, 1693, 1987, 2311, 2633, 2969, 3307}; const int E0[8] = {7, 13, 19, 27, 37, 47, 61, 79};
    for (int l = 0; l < 8; l++) { LENS[l] = (int)jsround(L0[l] * sc); lines[l].assign(LENS[l] + 64, 0.f); ER[l] = (int)jsround(E0[l] * SR / 1000); }
    eLen = (int)std::ceil(SR * 0.085) + 2; eb[0].assign(eLen, 0.f); eb[1].assign(eLen, 0.f);
    apL[0] = (int)jsround(142 * sc); apL[1] = (int)jsround(379 * sc); ap[0].assign(apL[0] + 1, 0.f); ap[1].assign(apL[1] + 1, 0.f);
    time = io.ix("time"); frz = io.ix("frz"); colour = io.ix("colour"); texture = io.ix("texture"); early = io.ix("early"); mix = io.ix("mix"); mod = io.ix("mod");
  }
  void block(IO& io2, int n) override {
    auto& p = io2.p; Sig &x = io2.in(0), &fz = io2.in(1), &tcv = io2.in(2), &out = io2.out(0); double SR = io2.SR;
    out.n = 1; out.st = true;
    double T = p[time] * (io2.con[2] ? std::pow(2.0, (double)tcv.L[0][0]) : 1);
    bool frozen = p[frz] > 0.5 || (io2.con[1] && fz.L[0][0] > 1);
    double dK = 1 - std::exp(-TAU * p[colour] * 5 / SR);
    for (int l = 0; l < 8; l++) gains[l] = frozen ? 1 : std::pow(10.0, (-3.0 * LENS[l]) / (T * SR));
    double dif = p[texture] * 0.7, er_ = p[early], mx = p[mix], modRate = p[mod];
    for (int i = 0; i < n; i++) {
      double xl = 0, xr = 0; for (int c = 0; c < x.n; c++) { xl += x.L[c][i]; xr += x.R[c][i]; }
      if (frozen) { xl = 0; xr = 0; }
      eb[0][ew] = (float)xl; eb[1][ew] = (float)xr;
      double el = 0, er = 0;
      for (int t = 0; t < 8; t++) { int j = (ew - ER[t] + eLen) % eLen; if (t % 2) er += eb[1][j] * ERG[t]; else el += eb[0][j] * ERG[t]; }
      ew = (ew + 1) % eLen;
      double d = (el + er) * 0.5;
      for (int a = 0; a < 2; a++) { std::vector<float>& b = ap[a]; int L = apL[a], j = apI[a]; double v = b[j]; double y = -dif * d + v; b[j] = (float)(d + dif * y); apI[a] = (j + 1) % L; d = y; }
      ph += modRate / SR; if (ph >= 1) ph -= 1;
      double sum = 0;
      for (int l = 0; l < 8; l++) {
        int L = LENS[l]; double wob = std::sin(TAU * (ph + l / 8.0)) * 6 * sc;
        double pos = idx[l] - L + wob; double i0d = std::floor(pos), f = pos - i0d; long long i0 = (long long)i0d; std::vector<float>& buf = lines[l]; long long BL = (long long)buf.size();
        double a0 = buf[((i0 % BL) + BL) % BL], a1 = buf[(((i0 + 1) % BL) + BL) % BL];
        o[l] = a0 + (a1 - a0) * f; sum += o[l];
      }
      double h = (2.0 / 8) * sum;
      for (int l = 0; l < 8; l++) {
        double v = (o[l] - h) * gains[l];
        if (!frozen) { damp[l] += (v - damp[l]) * dK; v = damp[l]; }
        std::vector<float>& buf = lines[l]; buf[idx[l]] = (float)(v + d * 0.35); idx[l] = (idx[l] + 1) % (int)buf.size();
      }
      double wl = 0, wr = 0;
      for (int l = 0; l < 8; l++) { if (l % 2) wr += o[l]; else wl += o[l]; }
      wl = wl * 0.35 + el * er_; wr = wr * 0.35 + er * er_;
      out.L[0][i] = (float)(xl * (1 - mx) + wl * mx); out.R[0][i] = (float)(xr * (1 - mx) + wr * mx);
    }
  }
};

struct Pli : CwModule {
  Rng rnd; double dc[2] = {}, dcx[2] = {}, sx[2 * 17] = {}, vp[2] = {};
  int drive, stages, noise, mix, bias, spread;
  explicit Pli(IO& io) : rnd(io.seed), drive(io.ix("drive")), stages(io.ix("stages")), noise(io.ix("noise")), mix(io.ix("mix")), bias(io.ix("bias")), spread(io.ix("spread")) {}
  static double lnc(double x) { double a = std::fabs(x); return a + std::log1p(std::exp(-2 * a)) - M_LN2; }
  double stage(int k, double v, double b, double tb) {
    double x1 = sx[k], d = v - x1;
    sx[k] = v;
    if (std::fabs(d) < 1e-5) return std::tanh(0.5 * (v + x1) + b) - tb;
    return (lnc(v + b) - v * tb - (lnc(x1 + b) - x1 * tb)) / d;
  }
  void block(IO& io2, int n) override {
    auto& p = io2.p; Sig &x = io2.in(0), &bcv = io2.in(1), &out = io2.out(0);
    out.n = 1; out.st = true;
    double gain = std::pow(10.0, (1 + 39 * p[drive]) / 20), stg = p[stages]; double whole = std::floor(stg), frac = stg - whole;
    double nse = p[noise] * p[noise] * 5 * std::pow(10.0, -12.0 / 20), mx = p[mix];
    for (int i = 0; i < n; i++) {
      double bias0 = clampd(p[bias] + (io2.con[1] ? bcv.L[0][i] / 5.0 : 0), -1, 1);
      for (int side = 0; side < 2; side++) {
        double xin = 0; for (int c = 0; c < x.n; c++) xin += side ? x.R[c][i] : x.L[c][i];
        double b = (side == 1 ? bias0 * (1 - 2 * p[spread]) : bias0) * 0.6;
        double v = (xin / 5) * gain + (nse != 0 ? (rnd() * 2 - 1) * nse / 5 : 0);
        double tb = std::tanh(b); int base = side * 17;
        for (int s = 0; s < whole; s++) v = stage(base + s, v, b, tb);
        if (frac > 0) { double vh = 0.5 * (v + vp[side]); vp[side] = v; double nx = stage(base + 16, v, b, tb); v = vh + (nx - vh) * frac; }
        double y0 = v * 5;
        double hp = y0 - dcx[side] + 0.9987 * dc[side]; dcx[side] = y0; dc[side] = hp;
        double wet = clampd(hp, -5, 5);
        double y = xin * (1 - mx) + wet * mx;
        if (side) out.R[0][i] = (float)y; else out.L[0][i] = (float)y;
      }
    }
  }
};

struct Presse : CwModule {
  double z[2 * 8 * 4] = {}, env[2 * 3] = {}, co[4 * 5] = {}; double lastX1 = -1, lastX2 = -1; double G[3] = {}, ON[3] = {}, bands[3] = {};
  int x1, x2, amount, time, g1, g2, g3, on1, on2, on3;
  explicit Presse(IO& io) : x1(io.ix("x1")), x2(io.ix("x2")), amount(io.ix("amount")), time(io.ix("time")), g1(io.ix("g1")), g2(io.ix("g2")), g3(io.ix("g3")), on1(io.ix("on1")), on2(io.ix("on2")), on3(io.ix("on3")) {}
  void design(int slot, double f, bool hi, double SR) {
    double w0 = TAU * f / SR, cw = std::cos(w0), sw = std::sin(w0), q = M_SQRT1_2, al = sw / (2 * q), a0 = 1 + al;
    int o = slot * 5;
    if (hi) { co[o] = (1 + cw) / 2 / a0; co[o + 1] = -(1 + cw) / a0; co[o + 2] = (1 + cw) / 2 / a0; } else { co[o] = (1 - cw) / 2 / a0; co[o + 1] = (1 - cw) / a0; co[o + 2] = (1 - cw) / 2 / a0; }
    co[o + 3] = -2 * cw / a0; co[o + 4] = (1 - al) / a0;
  }
  double bq(double x, int ch, int fi, int slot) {
    int o = (ch * 8 + fi) * 4, c = slot * 5;
    double y = co[c] * x + co[c + 1] * z[o] + co[c + 2] * z[o + 1] - co[c + 3] * z[o + 2] - co[c + 4] * z[o + 3];
    z[o + 1] = z[o]; z[o] = x; z[o + 3] = z[o + 2]; z[o + 2] = y;
    return y;
  }
  void block(IO& io2, int n) override {
    auto& p = io2.p; Sig &x = io2.in(0), &out = io2.out(0); double SR = io2.SR;
    out.n = 1; out.st = true;
    double f1 = std::min(p[x1], p[x2]), f2 = std::max(p[x1], p[x2]);
    if (f1 != lastX1) { design(0, f1, false, SR); design(1, f1, true, SR); lastX1 = f1; }
    if (f2 != lastX2) { design(2, f2, false, SR); design(3, f2, true, SR); lastX2 = f2; }
    double amt = p[amount], tm = p[time];
    double aK = 1 - std::exp(-1 / (0.01 * tm * SR)), rK = 1 - std::exp(-1 / (0.12 * tm * SR));
    double ratio = 1 + 2 * amt, thr = 5 * std::pow(10.0, -18.0 / 20);
    G[0] = std::pow(10.0, p[g1] / 20); G[1] = std::pow(10.0, p[g2] / 20); G[2] = std::pow(10.0, p[g3] / 20); ON[0] = p[on1]; ON[1] = p[on2]; ON[2] = p[on3];
    for (int i = 0; i < n; i++) {
      for (int side = 0; side < 2; side++) {
        double xin = 0; for (int c = 0; c < x.n; c++) xin += side ? x.R[c][i] : x.L[c][i];
        double lo = bq(bq(xin, side, 0, 0), side, 1, 0);
        double rest = bq(bq(xin, side, 2, 1), side, 3, 1);
        double mid = bq(bq(rest, side, 4, 2), side, 5, 2);
        double high = bq(bq(rest, side, 6, 3), side, 7, 3);
        bands[0] = lo; bands[1] = mid; bands[2] = high;
        double y = 0;
        for (int b = 0; b < 3; b++) {
          double v = bands[b] * G[b];
          if (ON[b] < 0.5) { y += bands[b]; continue; }
          if (amt > 0) {
            int ei = side * 3 + b; double a = std::fabs(v);
            env[ei] += (a - env[ei]) * (a > env[ei] ? aK : rK);
            if (env[ei] > thr) { double over = env[ei] / thr; v *= std::pow(over, 1 / ratio - 1); }
          }
          y += v;
        }
        if (side) out.R[0][i] = (float)y; else out.L[0][i] = (float)y;
      }
    }
  }
};

struct Biais : CwModule {
  double A2[4], B2[4]; double st[2 * 2 * 2 * 4 * 4] = {}, qd[4] = {}, ph[4] = {}; int len; std::vector<float> buf[2]; int w = 0; double tmp[2] = {};
  int dir, bal, mix, feed, spread, ms, shift;
  explicit Biais(IO& io) {
    const double A[4] = {0.6923878, 0.9360654322959, 0.9882295226860, 0.9987488452737}, B[4] = {0.4021921162426, 0.8561710882420, 0.9722909545651, 0.9952884791278};
    for (int i = 0; i < 4; i++) { A2[i] = A[i] * A[i]; B2[i] = B[i] * B[i]; }
    len = (int)std::ceil(io.SR * 1.05) + 2; buf[0].assign(len, 0.f); buf[1].assign(len, 0.f);
    dir = io.ix("dir"); bal = io.ix("bal"); mix = io.ix("mix"); feed = io.ix("feed"); spread = io.ix("spread"); ms = io.ix("ms"); shift = io.ix("shift");
  }
  void hil(double x, int base) {
    double a = x;
    for (int s = 0; s < 4; s++) { int o = base + s * 4; double y = A2[s] * (a + st[o + 3]) - st[o + 1]; st[o + 1] = st[o]; st[o] = a; st[o + 3] = st[o + 2]; st[o + 2] = y; a = y; }
    double b = x;
    for (int s = 0; s < 4; s++) { int o = base + 16 + s * 4; double y = B2[s] * (b + st[o + 3]) - st[o + 1]; st[o + 1] = st[o]; st[o] = b; st[o + 3] = st[o + 2]; st[o + 2] = y; b = y; }
    tmp[0] = a; tmp[1] = b;
  }
  void block(IO& io2, int n) override {
    auto& p = io2.p; Sig &x = io2.in(0), &scv = io2.in(1), &out = io2.out(0); double SR = io2.SR;
    out.n = 1; out.st = true;
    double d_ = p[dir], up = (1 + d_) / 2, dn = (1 - d_) / 2, bl = p[bal], mx = p[mix], fd = p[feed], spr = p[spread];
    int dly = (int)std::max(1.0, jsround((p[ms] / 1000) * SR));
    double gD = std::cos(bl * M_PI / 2), gL = std::sin(bl * M_PI / 2), gDry = std::cos(mx * M_PI / 2), gWet = std::sin(mx * M_PI / 2);
    for (int i = 0; i < n; i++) {
      double hz0 = p[shift] + (io2.con[1] ? scv.L[0][i] * 200.0 : 0);
      for (int side = 0; side < 2; side++) {
        double xin = 0; for (int c = 0; c < x.n; c++) xin += side ? x.R[c][i] : x.L[c][i];
        double hz = side == 1 ? hz0 * (1 - 2 * spr) : hz0;
        hil(xin, side * 64);
        double I = tmp[0], Q = qd[side]; qd[side] = tmp[1];
        double t = ph[side] + hz / SR; t -= std::floor(t); ph[side] = t;
        double c0 = std::cos(TAU * t), s0 = std::sin(TAU * t);
        double direct = up * (I * c0 + Q * s0) + dn * (I * c0 - Q * s0);
        double rd = buf[side][((w - dly) % len + len) % len];
        hil(rd, side * 64 + 32);
        double I2 = tmp[0], Q2 = qd[side + 2]; qd[side + 2] = tmp[1];
        double t2 = ph[side + 2] + hz / SR; t2 -= std::floor(t2); ph[side + 2] = t2;
        double c1 = std::cos(TAU * t2), s1 = std::sin(TAU * t2);
        double loopOut = up * (I2 * c1 + Q2 * s1) + dn * (I2 * c1 - Q2 * s1);
        buf[side][w] = (float)(direct + std::tanh(loopOut * fd / 5) * 5);
        double wet = direct * gD + loopOut * gL;
        double y = xin * gDry + wet * gWet;
        if (side) out.R[0][i] = (float)y; else out.L[0][i] = (float)y;
      }
      w = (w + 1) % len;
    }
  }
};

struct Foudre : CwModule {
  double z[2 * 2 * 2] = {}, fbk[2] = {}; double seedKick = 1e-4; double o1[3] = {}, o2[3] = {};
  int route, spacing, res, drive, level, key, stereo, cut;
  explicit Foudre(IO& io) : route(io.ix("route")), spacing(io.ix("spacing")), res(io.ix("res")), drive(io.ix("drive")), level(io.ix("level")), key(io.ix("key")), stereo(io.ix("stereo")), cut(io.ix("cut")) {}
  void step(int zi, double v0, double g, double k, double drv, double* outArr) {
    double s1 = z[zi], s2 = z[zi + 1];
    double a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2;
    double v3 = v0 - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3;
    double v1s = drv > 0 ? std::tanh(v1 * drv) / drv : v1;
    z[zi] = 2 * v1s - s1; z[zi + 1] = 2 * v2 - s2;
    outArr[0] = v2; outArr[1] = v1s; outArr[2] = v0 - k * v1s - v2;
  }
  void block(IO& io2, int n) override {
    auto& p = io2.p; Sig &x = io2.in(0), &fm = io2.in(1), &vo = io2.in(2), &out = io2.out(0); double SR = io2.SR;
    out.n = 1; out.st = true;
    int rt = (int)jsround(p[route]); double ratio = std::pow(2.0, p[spacing] * 4 - 2), rs = p[res];
    double k = 2 - 1.98 * rs;
    double drv = 0.2 + p[drive] * 2, lvl = std::pow(10.0, p[level] / 20);
    for (int i = 0; i < n; i++) {
      double ctl = (io2.con[1] ? (double)fm.L[0][i] : 0) + (io2.con[2] ? vo.L[0][i] * p[key] : 0);
      for (int side = 0; side < 2; side++) {
        double xin = 0; for (int c = 0; c < x.n; c++) xin += side ? x.R[c][i] : x.L[c][i];
        xin = xin / 5 + seedKick;
        double st = (side ? 0.5 : -0.5) * p[stereo] / 12;
        double f1 = clampd(p[cut] * std::pow(2.0, ctl + st), 10, SR * 0.45), f2 = clampd(f1 * ratio, 10, SR * 0.45);
        double g1 = std::tan(M_PI * f1 / SR), g2 = std::tan(M_PI * f2 / SR);
        int za = side * 4, zb = side * 4 + 2;
        double y = 0;
        if (rt == 0) { step(za, xin, g1, k, drv, o1); step(zb, o1[0], g2, k, drv, o2); y = o2[0]; }
        else if (rt == 1) { step(za, xin, g1, k, drv, o1); step(zb, xin, g2, k, drv, o2); y = o1[1] + o2[1]; }
        else if (rt == 2) { step(za, xin, g1, k, drv, o1); step(zb, xin, g2, k, drv, o2); y = o1[0] + o2[2]; }
        else { step(za, xin + fbk[side] * rs * 1.2, g1, k, drv, o1); step(zb, o1[1], g2, k, drv, o2); fbk[side] = std::tanh(o2[1] * drv) / drv; y = o2[1]; }
        double v = 5 * std::tanh(y * lvl);
        if (side) out.R[0][i] = (float)v; else out.L[0][i] = (float)v;
      }
      seedKick = 0;
    }
  }
};

struct Ruban : CwModule {
  int len; std::vector<float> buf[2]; int w = 0; double cur = -1, clkPrev = 0, clkLast = -1, clkDelay = 0, t = 0; double lp[8] = {};
  static constexpr double NB = 4096;
  int fb, spread, width, mix, pp, inst, drive, delay;
  explicit Ruban(IO& io) : fb(io.ix("fb")), spread(io.ix("spread")), width(io.ix("width")), mix(io.ix("mix")), pp(io.ix("pp")), inst(io.ix("inst")), drive(io.ix("drive")), delay(io.ix("delay")) {
    len = (int)std::ceil(io.SR * 0.95) + 4; buf[0].assign(len, 0.f); buf[1].assign(len, 0.f);
  }
  double read(const std::vector<float>& b, double d) const { double pos = w - d; double i0 = std::floor(pos); double f = pos - i0; long long ii = (long long)i0; double a = b[(ii + (long long)len * 4) % len], c = b[(ii + 1 + (long long)len * 4) % len]; return a + (c - a) * f; }
  static double sat(double v, double drv) { return drv > 0 ? 5 * std::tanh(v * (1 + drv * 2) / 5) / (1 + drv * 2) * (1 + drv) : v; }
  void block(IO& io2, int n) override {
    auto& p = io2.p; Sig &x = io2.in(0), &clk = io2.in(1), &out = io2.out(0); double SR = io2.SR;
    out.n = 1; out.st = true;
    double fbv = p[fb], spr = p[spread], wd = p[width], mx = p[mix]; bool ppOn = p[pp] > 0.5, instOn = p[inst] > 0.5; double drv = p[drive];
    for (int i = 0; i < n; i++) {
      t++;
      if (io2.con[1]) { double v = clk.L[0][i]; if (v > 1 && clkPrev <= 1) { if (clkLast >= 0) clkDelay = std::min(0.9, (t - clkLast) / SR); clkLast = t; } clkPrev = v; }
      double target = io2.con[1] && clkDelay > 0 ? clkDelay : p[delay] / 1000;
      cur = cur < 0 ? target : cur + (target - cur) * 0.0005;
      double d = cur;
      if (instOn) d *= 1 + 0.0015 * std::sin(TAU * 0.5 * t / SR) + 0.0004 * std::sin(TAU * 5.5 * t / SR);
      double dS = clampd(d * SR, 1, len - 3);
      double bw = std::min(SR * 0.45, NB / (2 * d) / 4);
      double k = 1 - std::exp(-TAU * bw / SR);
      double xl = 0, xr = 0; for (int c = 0; c < x.n; c++) { xl += x.L[c][i]; xr += x.R[c][i]; }
      double wl = 0, wr = 0;
      for (int h = 0; h < 4; h++) {
        double frac = 1 - spr * (3 - h) / 4;
        double hl = read(buf[0], dS * frac), hr = read(buf[1], dS * frac);
        double pan = (h / 3.0 * 2 - 1) * wd;
        double gl = std::cos((pan + 1) * M_PI / 4) * M_SQRT2, gr = std::sin((pan + 1) * M_PI / 4) * M_SQRT2;
        wl += (hl * gl) / 4; wr += (hr * gr) / 4;
      }
      double endL = read(buf[0], dS), endR = read(buf[1], dS);
      double inL = (ppOn ? xl + xr : xl) + sat((ppOn ? endR : endL) * fbv, drv), inR = (ppOn ? 0 : xr) + sat((ppOn ? endL : endR) * fbv, drv);
      lp[0] += (inL - lp[0]) * k; lp[1] += (lp[0] - lp[1]) * k; lp[2] += (inR - lp[2]) * k; lp[3] += (lp[2] - lp[3]) * k;
      buf[0][w] = (float)lp[1]; buf[1][w] = (float)lp[3];
      out.L[0][i] = (float)(xl * (1 - mx) + wl * mx); out.R[0][i] = (float)(xr * (1 - mx) + wr * mx);
      w = (w + 1) % len;
    }
  }
};

CwModule* makeScie(IO& io) { return new Scie(io); }
CwModule* makeFrappe(IO& io) { return new Frappe(io); }
CwModule* makeNef(IO& io) { return new Nef(io); }
CwModule* makePli(IO& io) { return new Pli(io); }
CwModule* makePresse(IO& io) { return new Presse(io); }
CwModule* makeBiais(IO& io) { return new Biais(io); }
CwModule* makeFoudre(IO& io) { return new Foudre(io); }
CwModule* makeRuban(IO& io) { return new Ruban(io); }
}  // namespace cwrack
