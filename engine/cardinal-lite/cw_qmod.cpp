// CARDINAL-RACK-01 모듈 — qmod(열여섯 조절기) · qmod+(qmodp). 식은 app/src/worklets/rack/{qmod,qmodp}.ts 그대로.
#include "cw_rack.hpp"
namespace cwrack {

static double qwave(double t, int w) {
  switch (w) {
    case 0: return 0.5 + 0.5 * std::sin(TAU * t);
    case 1: return t < 0.5 ? 2 * t : 2 - 2 * t;
    case 2: return t < 0.5 ? 1 : 0;
    case 3: return t;
    case 4: return 1 - t;
    case 5: return std::fabs(std::sin(M_PI * t));
    default: return 1 - std::fabs(std::sin(M_PI * t));
  }
}

struct Qmod : CwModule {
  int RATE, MA, MB, WA, WB, R[8], LO[16], HI[16];
  Rng rnd; double ph[16], prev[16], next[16], held[16]; int armT = 1;
  explicit Qmod(IO& io) : RATE(io.ix("rate")), MA(io.ix("ma")), MB(io.ix("mb")), WA(io.ix("wa")), WB(io.ix("wb")), rnd(io.seed) {
    for (int k = 1; k <= 8; k++) R[k - 1] = io.ix("r" + std::to_string(k));
    for (int col = 0; col < 2; col++) for (int k = 1; k <= 8; k++) { LO[col * 8 + k - 1] = io.ix(std::string(col ? "blo" : "alo") + std::to_string(k)); HI[col * 8 + k - 1] = io.ix(std::string(col ? "bhi" : "ahi") + std::to_string(k)); }
    for (int s = 0; s < 16; s++) { ph[s] = s >= 8 ? 0.75 : 0; prev[s] = rnd(); next[s] = rnd(); held[s] = rnd(); }
  }
  void block(IO& io2, int n) override {
    auto& p = io2.p; auto& outs = *io2.outs; Sig& tin = io2.in(0); bool hasT = io2.con[0]; double SR = io2.SR;
    for (int s = 0; s < 16; s++) { outs[s].n = 1; outs[s].st = false; }
    double g = p[RATE];
    for (int i = 0; i < n; i++) {
      bool tsh = false;
      if (hasT) { double x = tin.L[0][i]; if (armT && x > 1) { armT = 0; tsh = true; for (int s = 0; s < 16; s++) ph[s] = s >= 8 ? 0.75 : 0; } else if (!armT && x < 0.1) armT = 1; }
      for (int s = 0; s < 16; s++) {
        int col = s >= 8 ? 1 : 0, row = s & 7;
        int mode = (int)jsround(p[col ? MB : MA]), w = (int)jsround(p[col ? WB : WA]);
        double dt = (g * p[R[row]]) / SR;
        double t = ph[s] + dt; bool wrapped = false;
        if (t >= 1) { t -= std::floor(t); wrapped = true; }
        ph[s] = t;
        if (wrapped) { prev[s] = next[s]; next[s] = rnd(); if (mode != 5) held[s] = rnd(); }
        if (mode == 5 && tsh) held[s] = rnd();
        double lo = p[LO[s]], hi = p[HI[s]];
        double y = 0;
        if (mode == 0) { double u = 0.5 - 0.5 * std::cos(M_PI * t); y = lo + (prev[s] + (next[s] - prev[s]) * u) * (hi - lo); }
        else if (mode == 1) y = lo + qwave(t, w) * (hi - lo);
        else if (mode == 2 || mode == 5) y = lo + held[s] * (hi - lo);
        else if (mode == 3) y = t * (1 / std::max(dt, 1e-12)) < 0.001 * SR ? 5 : 0;
        else y = t < 0.5 ? 5 : 0;
        outs[s].L[0][i] = (float)y;
      }
    }
    for (int s = 0; s < 16; s++) outs[s].copyLR(0, n);
  }
};

struct Qmodp : CwModule {
  int rate, stg, spr, ma, mb, wa, wb, alo, ahi, blo, bhi;
  Rng rnd; double ph[16] = {}, prev[16], next[16], held[16]; int arm = 1;
  explicit Qmodp(IO& io) : rate(io.ix("rate")), stg(io.ix("stg")), spr(io.ix("spr")), ma(io.ix("ma")), mb(io.ix("mb")), wa(io.ix("wa")), wb(io.ix("wb")), alo(io.ix("alo")), ahi(io.ix("ahi")), blo(io.ix("blo")), bhi(io.ix("bhi")), rnd(io.seed) {
    for (int s = 0; s < 16; s++) { prev[s] = rnd(); next[s] = rnd(); held[s] = rnd(); }
  }
  void block(IO& io2, int n) override {
    auto& p = io2.p; auto& outs = *io2.outs; Sig& tin = io2.in(0); bool hasT = io2.con[0]; double SR = io2.SR;
    for (Sig& o : outs) { o.n = 1; o.st = false; }
    double g = p[rate]; bool stgOn = p[stg] > 0.5; double sp = p[spr];
    for (int i = 0; i < n; i++) {
      bool tsh = false;
      if (hasT) { double x = tin.L[0][i]; if (arm && x > 1) { arm = 0; tsh = true; for (double& v : ph) v = 0; } else if (!arm && x < 0.1) arm = 1; }
      for (int s = 0; s < 16; s++) {
        int col = s >= 8 ? 1 : 0, mode = (int)jsround(p[col ? mb : ma]), w = (int)jsround(p[col ? wb : wa]);
        double dt = (stgOn ? g / std::pow(1 + sp, s) : g) / SR;
        double t = ph[s] + dt; bool wr = false;
        if (t >= 1) { t -= std::floor(t); wr = true; }
        ph[s] = t;
        if (wr) { prev[s] = next[s]; next[s] = rnd(); if (mode != 5) held[s] = rnd(); }
        if (mode == 5 && tsh) held[s] = rnd();
        double lo = p[col ? blo : alo], hi = p[col ? bhi : ahi];
        double y;
        if (mode == 0) { double u = 0.5 - 0.5 * std::cos(M_PI * t); y = lo + (prev[s] + (next[s] - prev[s]) * u) * (hi - lo); }
        else if (mode == 1) y = lo + qwave(t, w) * (hi - lo);
        else if (mode == 2 || mode == 5) y = lo + held[s] * (hi - lo);
        else if (mode == 3) y = t / std::max(dt, 1e-12) < 0.001 * SR ? 5 : 0;
        else y = t < 0.5 ? 5 : 0;
        outs[s].L[0][i] = (float)y;
      }
    }
    for (Sig& o : outs) o.copyLR(0, n);
  }
};

CwModule* makeQmod(IO& io) { return new Qmod(io); }
CwModule* makeQmodp(IO& io) { return new Qmodp(io); }
}  // namespace cwrack
