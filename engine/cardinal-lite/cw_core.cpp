// CARDINAL-RACK-01 모듈 — 경계·보조(keys · out · adsr · svf · mixer). 식은 app/src/worklets/rack/core.ts 그대로.
#include "cw_rack.hpp"
namespace cwrack {

struct Keys : CwModule {
  explicit Keys(IO&) {}
  void block(IO& io2, int n) override {
    auto& o = *io2.outs; Voice* V = io2.voices; const Bus& tr = *io2.bus;
    Sig &gate = o[0], &vo = o[1], &vel = o[2], &trig = o[3], &clk = o[4], &ph = o[5];
    int nv = io2.nv ? io2.nv : 1;
    gate.n = vo.n = vel.n = trig.n = nv; gate.st = vo.st = vel.st = trig.st = false;
    for (int c = 0; c < nv; c++) {
      const Voice& v = V[c];
      gate.fillL(c, v.gate ? 10.f : 0.f, n); vo.fillL(c, (float)((v.pitch - 60) / 12), n); vel.fillL(c, (float)(v.vel * 10), n);
      trig.fillL(c, 0, n); if (v.trig) trig.L[c][0] = 10;
      gate.copyLR(c, n); vo.copyLR(c, n); vel.copyLR(c, n); trig.copyLR(c, n);
    }
    clk.n = ph.n = 1; clk.st = ph.st = false;
    for (int i = 0; i < n; i++) { double b = tr.beat0 + i * tr.dBeat; double q = b * 4; clk.L[0][i] = q - std::floor(q) < 0.5 ? 10.f : 0.f; double bar = b / 4; ph.L[0][i] = (float)((bar - std::floor(bar)) * 10); }
    clk.copyLR(0, n); ph.copyLR(0, n);
  }
};

struct Out : CwModule { explicit Out(IO&) {} void block(IO&, int) override {} };

struct Adsr : CwModule {
  struct St { int stage = 0; double v = 0; bool on = false; } st[MAXCH];
  int A, D, S, R;
  explicit Adsr(IO& io) : A(io.ix("a")), D(io.ix("d")), S(io.ix("s")), R(io.ix("r")) {}
  void block(IO& io2, int n) override {
    Sig& g = io2.in(0); Sig& out = io2.out(0); auto& p = io2.p; double SR = io2.SR;
    double a = 1 / std::max(1.0, p[A] * SR), dk = std::exp(-1 / std::max(1.0, p[D] * SR * 0.3)), s = p[S], rk = std::exp(-1 / std::max(1.0, p[R] * SR * 0.3));
    out.n = g.n; out.st = false;
    for (int c = 0; c < g.n; c++) {
      St& e = st[c]; const float* gl = g.L[c]; float* ol = out.L[c];
      for (int i = 0; i < n; i++) {
        double x = gl[i];
        if (!e.on && x > 1) { e.on = true; e.stage = 1; } else if (e.on && x < 0.1) { e.on = false; e.stage = 4; }
        if (e.stage == 1) { e.v += a; if (e.v >= 1) { e.v = 1; e.stage = 2; } }
        else if (e.stage == 2) { e.v = s + (e.v - s) * dk; if (std::fabs(e.v - s) < 1e-5) { e.v = s; e.stage = 3; } }
        else if (e.stage == 3) e.v = s;
        else if (e.stage == 4) { e.v *= rk; if (e.v < 1e-6) { e.v = 0; e.stage = 0; } }
        ol[i] = (float)(e.v * 10);
      }
      out.copyLR(c, n);
    }
  }
};

struct Svf : CwModule {
  double z[MAXCH * 4] = {};
  int CUT, RES, FM;
  explicit Svf(IO& io) : CUT(io.ix("cut")), RES(io.ix("res")), FM(io.ix("fm")) {}
  void block(IO& io2, int n) override {
    Sig &x = io2.in(0), &fm = io2.in(1), &lp = io2.out(0), &bp = io2.out(1), &hp = io2.out(2); auto& p = io2.p; double SR = io2.SR;
    int ch = std::max(x.n, io2.con[1] ? fm.n : 1);
    lp.n = bp.n = hp.n = ch; lp.st = bp.st = hp.st = true;
    double k = 2 - 2 * p[RES];
    for (int c = 0; c < ch; c++) {
      int xc = x.n == 1 ? 0 : c, fc = fm.n == 1 ? 0 : c;
      for (int side = 0; side < 2; side++) {
        const float* xi = side ? x.R[xc] : x.L[xc]; const float* fmi = fm.L[fc];
        float* lo = side ? lp.R[c] : lp.L[c]; float* bo = side ? bp.R[c] : bp.L[c]; float* ho = side ? hp.R[c] : hp.L[c];
        int zi = (c * 2 + side) * 2;
        double s1 = z[zi], s2 = z[zi + 1];
        double lastF = -1, g = 0, a1 = 0, a2 = 0, a3 = 0;
        for (int i = 0; i < n; i++) {
          double f = clampd(p[CUT] * std::pow(2.0, (io2.con[1] ? (double)fmi[i] : 0) * p[FM]), 10, SR * 0.45);
          if (f != lastF) { g = std::tan((M_PI * f) / SR); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; lastF = f; }
          double v0 = xi[i], v3 = v0 - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3;
          s1 = 2 * v1 - s1; s2 = 2 * v2 - s2;
          lo[i] = (float)v2; bo[i] = (float)v1; ho[i] = (float)(v0 - k * v1 - v2);
        }
        z[zi] = s1; z[zi + 1] = s2;
      }
    }
  }
};

struct Mixer : CwModule {
  int G[4];
  explicit Mixer(IO& io) { for (int j = 0; j < 4; j++) G[j] = io.ix("g" + std::to_string(j + 1)); }
  void block(IO& io2, int n) override {
    Sig& out = io2.out(0); auto& p = io2.p;
    int ch = 1; for (int j = 0; j < 4; j++) if (io2.con[j] && io2.in(j).n > ch) ch = io2.in(j).n;
    out.n = ch; out.st = true;
    for (int c = 0; c < ch; c++) for (int i = 0; i < n; i++) { out.L[c][i] = 0; out.R[c][i] = 0; }
    for (int j = 0; j < 4; j++) {
      if (!io2.con[j]) continue;
      Sig& s = io2.in(j); double g = p[G[j]];
      for (int c = 0; c < ch; c++) { int sc = s.n == 1 ? 0 : c; if (s.n > 1 && c >= s.n) continue; const float *sl = s.L[sc], *sr = s.R[sc]; float *ol = out.L[c], *orr = out.R[c]; for (int i = 0; i < n; i++) { ol[i] = (float)(ol[i] + sl[i] * g); orr[i] = (float)(orr[i] + sr[i] * g); } }
    }
  }
};

CwModule* makeKeys(IO& io) { return new Keys(io); }
CwModule* makeOut(IO& io) { return new Out(io); }
CwModule* makeAdsr(IO& io) { return new Adsr(io); }
CwModule* makeSvf(IO& io) { return new Svf(io); }
CwModule* makeMixer(IO& io) { return new Mixer(io); }
}  // namespace cwrack
