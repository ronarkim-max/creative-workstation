// CARDINAL-RACK-01 모듈 — fracas(네 FM 북) · coupe(여덟 헤드 샘플러) · tresse(방 믹서). 식은 app/src/worklets/rack/{fracas,coupe,tresse}.ts 그대로.
#include "cw_rack.hpp"
namespace cwrack {

struct Fracas : CwModule {
  static constexpr int MC = MAXCH, N = 4 * MAXCH;
  int PI_[48], RA[4], RT[4];
  const double LO[12] = {0, -1, 0.001, 0.125, -1, 20, 0.0005, 0.005, 0.0005, 0.002, 0, 0}, HI[12] = {3, 1, 2, 16, 1, 4000, 0.5, 4, 0.5, 4, 12, 2};
  const int LG[12] = {0, 0, 1, 1, 0, 1, 1, 1, 1, 1, 0, 0};
  double pc[N] = {}, pm[N] = {}, fbm[N] = {}, fbm2[N] = {}, ampE[N] = {}, fmE[N] = {}, bendT[N] = {};
  int8_t ampS[N] = {}, fmS[N] = {}; uint8_t armed[N];
  double eff[48] = {}, routeAdd[48] = {};
  explicit Fracas(IO& io) {
    const char* NAMES[12] = {"w", "b", "tm", "m", "fb", "hz", "aa", "ad", "fa", "fd", "ix", "lv"};
    for (int v = 1; v <= 4; v++) for (int j = 0; j < 12; j++) PI_[(v - 1) * 12 + j] = io.ix(std::string(NAMES[j]) + std::to_string(v));
    for (int k = 0; k < 4; k++) { RA[k] = io.ix("ra" + std::to_string(k + 1)); RT[k] = io.ix("rt" + std::to_string(k + 1)); }
    std::memset(armed, 1, sizeof armed);
  }
  static double wave(double t, int k) { return k == 0 ? std::sin(TAU * t) : k == 1 ? (t < 0.5 ? 4 * t - 1 : 3 - 4 * t) : k == 2 ? (t < 0.5 ? 1 : -1) : 2 * t - 1; }
  static double morph(double t, double w) { double a = w < 0 ? 0 : w > 3 ? 3 : w; int i = a >= 3 ? 2 : (int)std::floor(a); double f = a - i; return wave(t, i) * (1 - f) + wave(t, i + 1) * f; }
  void block(IO& io2, int n) override {
    auto& p = io2.p; auto& ins = *io2.ins; auto& outs = *io2.outs; Sig& mix = outs[8]; double SR = io2.SR;
    for (double& v : routeAdd) v = 0;
    for (int k = 0; k < 4; k++) { int t = (int)jsround(p[RT[k]]); if (t < 1 || t > 48 || !io2.con[8 + k]) continue; double cv = ins[8 + k].L[0][0]; routeAdd[t - 1] += (clampd(cv, -5, 5) / 5) * p[RA[k]]; }
    for (int q = 0; q < 48; q++) {
      int j = q % 12; double x = p[PI_[q]], lo = LO[j], hi = HI[j];
      if (routeAdd[q] == 0) { eff[q] = x; continue; }
      double u = LG[j] ? std::log(x / lo) / std::log(hi / lo) : (x - lo) / (hi - lo);
      u = clampd(u + routeAdd[q], 0, 1);
      eff[q] = LG[j] ? lo * std::pow(hi / lo, u) : lo + u * (hi - lo);
    }
    int mixCh = 1;
    for (int v = 0; v < 4; v++) {
      Sig &tin = ins[v * 2], &pin = ins[v * 2 + 1], &o = outs[v * 2], &to = outs[v * 2 + 1];
      int ch = std::max(1, io2.con[v * 2] ? tin.n : 1);
      o.n = ch; o.st = false; to.n = ch; to.st = false;
      if (ch > mixCh) mixCh = ch;
      int b = v * 12;
      double w = eff[b], bend = eff[b + 1], tm = eff[b + 2], mult = eff[b + 3], fb = eff[b + 4], hz = eff[b + 5];
      double aa = 1 / std::max(1.0, eff[b + 6] * SR), adk = std::exp(-1 / std::max(1.0, eff[b + 7] * SR * 0.3));
      double fa = 1 / std::max(1.0, eff[b + 8] * SR), fdk = std::exp(-1 / std::max(1.0, eff[b + 9] * SR * 0.3)), ix = eff[b + 10], lv = eff[b + 11];
      double bk = std::exp(-1 / std::max(1.0, tm * SR));
      for (int c = 0; c < ch; c++) {
        int s = v * MC + c; const float* tl = tin.L[tin.n == 1 ? 0 : c]; const float* pl = pin.L[pin.n == 1 ? 0 : std::min(c, pin.n - 1)]; float* ol = o.L[c]; float* tol = to.L[c];
        bool hasP = io2.con[v * 2 + 1];
        for (int i = 0; i < n; i++) {
          double tv = io2.con[v * 2] ? tl[i] : 0;
          tol[i] = (float)tv;
          if (armed[s] && tv > 1) { armed[s] = 0; ampS[s] = 1; fmS[s] = 1; bendT[s] = 1; pc[s] = 0; pm[s] = 0; fbm[s] = 0; fbm2[s] = 0; }
          else if (!armed[s] && tv < 0.1) armed[s] = 1;
          if (ampS[s] == 1) { ampE[s] += aa; if (ampE[s] >= 1) { ampE[s] = 1; ampS[s] = 2; } } else if (ampS[s] == 2) { ampE[s] *= adk; if (ampE[s] < 1e-6) { ampE[s] = 0; ampS[s] = 0; } }
          if (fmS[s] == 1) { fmE[s] += fa; if (fmE[s] >= 1) { fmE[s] = 1; fmS[s] = 2; } } else if (fmS[s] == 2) { fmE[s] *= fdk; if (fmE[s] < 1e-6) { fmE[s] = 0; fmS[s] = 0; } }
          if (ampS[s] == 0) { ol[i] = 0; continue; }
          bendT[s] *= bk;
          double oct = bend * 3 * bendT[s];
          double f = clampd(hz * std::pow(2.0, oct + (hasP ? (double)pl[i] : 0)), 1, SR * 0.45);
          double fmF = clampd(f * mult, 0.1, SR * 0.45);
          double fbv = (fbm[s] + fbm2[s]) * 0.5 * fb * M_PI;
          double mod = std::sin(TAU * pm[s] + fbv);
          fbm2[s] = fbm[s]; fbm[s] = mod;
          pm[s] += fmF / SR; if (pm[s] >= 1) pm[s] -= std::floor(pm[s]);
          double t = pc[s] + (mod * ix * fmE[s]) / TAU; t -= std::floor(t);
          ol[i] = (float)(morph(t, w) * ampE[s] * lv * 5);
          pc[s] += f / SR; if (pc[s] >= 1) pc[s] -= std::floor(pc[s]);
        }
        o.copyLR(c, n); to.copyLR(c, n);
      }
    }
    mix.n = mixCh; mix.st = false;
    for (int c = 0; c < mixCh; c++) {
      float* ml = mix.L[c];
      for (int i = 0; i < n; i++) { double sum = 0; for (int v = 0; v < 4; v++) { Sig& o = outs[v * 2]; if (o.n == 1 || c < o.n) sum += o.L[o.n == 1 ? 0 : c][i]; } ml[i] = (float)(5 * std::tanh(sum / 2 / 5)); }
      mix.copyLR(c, n);
    }
  }
};

struct Coupe : CwModule {
  static constexpr int H = 8, V = 9;
  int ON[H], S[H], E[H], SP[H], DR[H], TN[H], LV[H], PN[H], RP[H];
  int GP, GT, GR, GL, GPN, XF, CH, iGate, iClk, iPitch, iTr[H], oChain, oMix, oH[H];
  uint8_t play[V] = {}; int head[V] = {}; double pos[V] = {}; int left[V] = {}; double fade[V] = {}; double z[V * 4] = {};
  uint8_t armTr[H]; int armGate = 1, armClk = 1;
  explicit Coupe(IO& io) {
    for (int k = 1; k <= H; k++) { std::string s = std::to_string(k); ON[k - 1] = io.ix("on" + s); S[k - 1] = io.ix("s" + s); E[k - 1] = io.ix("e" + s); SP[k - 1] = io.ix("sp" + s); DR[k - 1] = io.ix("dr" + s); TN[k - 1] = io.ix("tn" + s); LV[k - 1] = io.ix("lv" + s); PN[k - 1] = io.ix("pn" + s); RP[k - 1] = io.ix("rp" + s); }
    GP = io.ix("pitch"); GT = io.ix("tone"); GR = io.ix("res"); GL = io.ix("lvl"); GPN = io.ix("pan"); XF = io.ix("xf"); CH = io.ix("choke");
    iGate = io.inIx("gate"); iClk = io.inIx("clk"); iPitch = io.inIx("pitch");
    for (int k = 1; k <= H; k++) { iTr[k - 1] = io.inIx("tr" + std::to_string(k)); oH[k - 1] = io.outIx("h" + std::to_string(k)); }
    oChain = io.outIx("chain"); oMix = io.outIx("mix");
    std::memset(armTr, 1, sizeof armTr);
  }
  void startHead(int v, int h, std::vector<double>& p, int len) {
    play[v] = 1; head[v] = h; left[v] = (int)jsround(p[RP[h]]); fade[v] = 0;
    double a = p[S[h]], b = p[E[h]]; if (b < a) { double t = a; a = b; b = t; }
    pos[v] = p[DR[h]] > 0.5 ? b * len - 1 : a * len;
  }
  int nextOn(int from, std::vector<double>& p) { for (int j = 1; j <= H; j++) { int h = (from + j) % H; if (p[ON[h]] > 0.5) return h; } return -1; }
  int firstOn(std::vector<double>& p) { for (int h = 0; h < H; h++) if (p[ON[h]] > 0.5) return h; return -1; }
  void block(IO& io2, int n) override {
    auto& p = io2.p; auto& ins = *io2.ins; auto& outs = *io2.outs; Sample* smp = io2.sample; double SR = io2.SR;
    for (Sig& o : outs) { o.n = 1; o.st = true; for (int i = 0; i < n; i++) { o.L[0][i] = 0; o.R[0][i] = 0; } }
    if (!smp || !smp->len) return;
    int len = smp->len; const float* sL = smp->ch[0].data(); const float* sR = smp->nch > 1 ? smp->ch[1].data() : smp->ch[0].data(); double rateK = smp->rate / SR;
    double xfN = p[XF] > 0 ? std::max(1.0, (p[XF] / 1000) * SR) : 0;
    Sig &gate = ins[iGate], &clk = ins[iClk], &pin = ins[iPitch];
    for (int i = 0; i < n; i++) {
      for (int h = 0; h < H; h++) { if (!io2.con[iTr[h]]) continue; double x = ins[iTr[h]].L[0][i]; if (armTr[h] && x > 1) { armTr[h] = 0; startHead(h, h, p, len); } else if (!armTr[h] && x < 0.1) armTr[h] = 1; }
      if (io2.con[iGate]) {
        double g = 0; for (int c = 0; c < gate.n; c++) if (gate.L[c][i] > g) g = gate.L[c][i];
        if (armGate && g > 1) { armGate = 0; int h = firstOn(p); if (h >= 0) { startHead(8, h, p, len); if (p[CH] > 0.5) for (int v = 0; v < H; v++) play[v] = 0; } }
        else if (!armGate && g < 0.1) { armGate = 1; play[8] = 0; }
      }
      if (io2.con[iClk]) { double x = clk.L[0][i]; if (armClk && x > 1) { armClk = 0; if (play[8]) { int h = nextOn(head[8], p); if (h >= 0) startHead(8, h, p, len); } } else if (!armClk && x < 0.1) armClk = 1; }
      double pv = io2.con[iPitch] ? pin.L[0][i] : 0;
      for (int v = 0; v < V; v++) {
        if (!play[v]) continue;
        int h = head[v];
        double a = p[S[h]], b = p[E[h]]; if (b < a) { double t = a; a = b; b = t; }
        double A = std::floor(a * len), B = std::max(A + 1, std::floor(b * len));
        bool rev = p[DR[h]] > 0.5;
        double inc = p[SP[h]] * rateK * std::pow(2.0, p[GP] / 12 + (v == 8 ? pv : 0));
        double x = pos[v];
        double i0 = std::floor(x), fr = x - i0, i1 = std::min(B - 1, i0 + 1); int j0 = (int)clampd(i0, 0, len - 1), j1 = (int)clampd(i1, 0, len - 1);
        double l = sL[j0] + (sL[j1] - (double)sL[j0]) * fr, r = sR[j0] + (sR[j1] - (double)sR[j0]) * fr;
        double g = 1;
        if (xfN > 0) {
          double span = B - A, w = std::min(xfN, span / 2);
          fade[v] = std::min(1.0, fade[v] + 1 / w);
          double toEnd = rev ? x - A : B - x;
          g = inc > 0 ? std::min(fade[v], clampd(toEnd / inc / w, 0, 1)) : fade[v];
        }
        double tone = clampd(p[TN[h]] + p[GT], -1, 1), res = p[GR];
        if (tone != 0) {
          bool lp = tone < 0; double u = std::fabs(tone);
          double f = lp ? 20000 * std::pow(40.0 / 20000, u) : 20 * std::pow(8000.0 / 20, u);
          double gg = std::tan((M_PI * std::min(f, SR * 0.45)) / SR), kk = 2 - 2 * res, a1 = 1 / (1 + gg * (gg + kk)), a2 = gg * a1, a3 = gg * a2;
          int zi = v * 4;
          double s1 = z[zi], s2 = z[zi + 1], v3 = l - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3;
          z[zi] = 2 * v1 - s1; z[zi + 1] = 2 * v2 - s2;
          l = lp ? v2 : l - kk * v1 - v2;
          s1 = z[zi + 2]; s2 = z[zi + 3]; v3 = r - s2; v1 = a1 * s1 + a2 * v3; v2 = s2 + a2 * s1 + a3 * v3;
          z[zi + 2] = 2 * v1 - s1; z[zi + 3] = 2 * v2 - s2;
          r = lp ? v2 : r - kk * v1 - v2;
        }
        double pan = clampd(p[PN[h]] + p[GPN], -1, 1), th = (pan + 1) * M_PI / 4;
        double lev = p[LV[h]] * p[GL] * g * 5;
        double ol = l * std::cos(th) * M_SQRT2 * lev, orr = r * std::sin(th) * M_SQRT2 * lev;
        Sig& out = v == 8 ? outs[oChain] : outs[oH[v]];
        out.L[0][i] = (float)(out.L[0][i] + ol); out.R[0][i] = (float)(out.R[0][i] + orr);
        outs[oMix].L[0][i] = (float)(outs[oMix].L[0][i] + ol); outs[oMix].R[0][i] = (float)(outs[oMix].R[0][i] + orr);
        x += rev ? -inc : inc;
        bool done = rev ? x < A : x >= B;
        if (inc == 0) { pos[v] = x; continue; }
        if (done) {
          int reps = (int)jsround(p[RP[h]]);
          if (reps >= 17 || left[v] > 1) { if (reps < 17) left[v]--; x = rev ? B - 1 + (x - A) : A + (x - B); fade[v] = xfN > 0 ? 0 : 1; }
          else if (v == 8) { int nh = nextOn(h, p); if (nh >= 0) { startHead(8, nh, p, len); continue; } play[v] = 0; }
          else play[v] = 0;
        }
        pos[v] = x;
      }
    }
  }
};

struct Tresse : CwModule {
  int X[8], Y[8], F[8], MU[8], SO[8], LX, LY, LIM, iLX, iLY;
  double gL[8] = {}, gR[8] = {}, tL[8] = {}, tR[8] = {}; bool first = true; double env = 1, sm = 0, rel = 0;
  const double CEIL = 4.83;
  explicit Tresse(IO& io) {
    for (int k = 1; k <= 8; k++) { std::string s = std::to_string(k); X[k - 1] = io.ix("x" + s); Y[k - 1] = io.ix("y" + s); F[k - 1] = io.ix("f" + s); MU[k - 1] = io.ix("mu" + s); SO[k - 1] = io.ix("so" + s); }
    LX = io.ix("lx"); LY = io.ix("ly"); LIM = io.ix("lim"); iLX = io.inIx("lxcv"); iLY = io.inIx("lycv");
    sm = 1 - std::exp(-1 / (0.012 * io.SR / 3)); rel = std::exp(-1 / (0.1 * io.SR));
  }
  void block(IO& io2, int n) override {
    auto& p = io2.p; auto& ins = *io2.ins; Sig& out = io2.out(0);
    out.n = 1; out.st = true;
    float *ol = out.L[0], *orr = out.R[0];
    bool solo = false; for (int k = 0; k < 8; k++) if (p[SO[k]] > 0.5) solo = true;
    for (int i = 0; i < n; i++) {
      double lx = p[LX] + (io2.con[iLX] ? ins[iLX].L[0][i] * 20.0 : 0), ly = p[LY] + (io2.con[iLY] ? ins[iLY].L[0][i] * 20.0 : 0);
      double l = 0, r = 0;
      for (int k = 0; k < 8; k++) {
        if (i == 0 || (i & 15) == 0) {
          double dx = p[X[k]] - lx, dy = p[Y[k]] - ly, d2 = dx * dx + dy * dy;
          bool on = p[MU[k]] < 0.5 && (!solo || p[SO[k]] > 0.5);
          double g = on ? p[F[k]] / (1 + d2 / (35.0 * 35)) : 0;
          double pan = clampd(dx / 100, -1, 1), th = (pan + 1) * M_PI / 4;
          tL[k] = g * std::cos(th) * M_SQRT2; tR[k] = g * std::sin(th) * M_SQRT2;
          if (first) { gL[k] = tL[k]; gR[k] = tR[k]; }
        }
        gL[k] += (tL[k] - gL[k]) * sm; gR[k] += (tR[k] - gR[k]) * sm;
        if (!io2.con[k]) continue;
        Sig& s = ins[k];
        double a = 0, b = 0; for (int c = 0; c < s.n; c++) { a += s.L[c][i]; b += s.R[c][i]; }
        l += a * gL[k]; r += b * gR[k];
      }
      first = false;
      if (p[LIM] > 0.5) {
        double pk = std::max(std::fabs(l), std::fabs(r));
        double need = pk > CEIL ? CEIL / pk : 1;
        double up = 1 - (1 - env) * rel; env = need < up ? need : up;
        l *= env; r *= env;
      }
      ol[i] = (float)l; orr[i] = (float)r;
    }
  }
};

CwModule* makeFracas(IO& io) { return new Fracas(io); }
CwModule* makeCoupe(IO& io) { return new Coupe(io); }
CwModule* makeTresse(IO& io) { return new Tresse(io); }
}  // namespace cwrack
