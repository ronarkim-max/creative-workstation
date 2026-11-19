// CARDINAL-RACK-01 모듈 묶음 E — brin · liasse · qmap · sortie. 식은 app/src/worklets/rack/<이름>.ts 그대로.
#include "cw_rack.hpp"
#include <algorithm>
namespace cwrack {

struct Brin : CwModule {
  static constexpr int F = 5;
  uint8_t ON[F] = {}; double V[2] = {}, ST[8 * 2 * F * 2] = {}, CO[8 * F * 5] = {}, ENV[8] = {}, GR[8] = {};
  enum { HPO, LSG, BG, HSG, LPO, HP, LSF, BF, BQ, HSF, LP, CT, CR, CA, CL, PN, TR, NP_ };
  int ix[9][NP_];
  explicit Brin(IO& io) {
    const char* nm[NP_] = {"hpo", "lsg", "bg", "hsg", "lpo", "hp", "lsf", "bf", "bq", "hsf", "lp", "ct", "cr", "ca", "cl", "pn", "tr"};
    for (int k = 1; k <= 8; k++) for (int j = 0; j < NP_; j++) ix[k][j] = io.ix(std::string(nm[j]) + std::to_string(k));
  }
  void biq(int o, int type, double f, double gDb, double q, double SR) {
    double w = (2 * M_PI * clampd(f, 5, SR * 0.45)) / SR, cw = std::cos(w), sw = std::sin(w), A = std::pow(10.0, gDb / 40);
    double b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
    if (type == 0) { double al = sw / (2 * 0.7071); b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = b0; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; }
    else if (type == 4) { double al = sw / (2 * 0.7071); b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = b0; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; }
    else if (type == 2) { double al = sw / (2 * q); b0 = 1 + al * A; b1 = -2 * cw; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cw; a2 = 1 - al / A; }
    else {
      double al = (sw / 2) * M_SQRT2, sa = 2 * std::sqrt(A) * al;
      if (type == 1) { b0 = A * (A + 1 - (A - 1) * cw + sa); b1 = 2 * A * (A - 1 - (A + 1) * cw); b2 = A * (A + 1 - (A - 1) * cw - sa); a0 = A + 1 + (A - 1) * cw + sa; a1 = -2 * (A - 1 + (A + 1) * cw); a2 = A + 1 + (A - 1) * cw - sa; }
      else { b0 = A * (A + 1 + (A - 1) * cw + sa); b1 = -2 * A * (A - 1 + (A + 1) * cw); b2 = A * (A + 1 + (A - 1) * cw - sa); a0 = A + 1 - (A - 1) * cw + sa; a1 = 2 * (A - 1 - (A + 1) * cw); a2 = A + 1 - (A - 1) * cw - sa; }
    }
    CO[o] = b0 / a0; CO[o + 1] = b1 / a0; CO[o + 2] = b2 / a0; CO[o + 3] = a1 / a0; CO[o + 4] = a2 / a0;
  }
  void block(IO& io2, int n) override {
    auto& p = io2.p; double SR = io2.SR;
    for (int k = 1; k <= 8; k++) {
      int c = k - 1; Sig &x = io2.in(c), &o = io2.out(c), &gro = io2.out(8 + c); const int* I = ix[k];
      o.n = 1; o.st = true; gro.n = 1; gro.st = false;
      ON[0] = p[I[HPO]] > 0.5; ON[1] = std::fabs(p[I[LSG]]) > 1e-6; ON[2] = std::fabs(p[I[BG]]) > 1e-6; ON[3] = std::fabs(p[I[HSG]]) > 1e-6; ON[4] = p[I[LPO]] > 0.5;
      biq((c * F + 0) * 5, 0, p[I[HP]], 0, 0.7071, SR); biq((c * F + 1) * 5, 1, p[I[LSF]], p[I[LSG]], 0.7071, SR); biq((c * F + 2) * 5, 2, p[I[BF]], p[I[BG]], p[I[BQ]], SR); biq((c * F + 3) * 5, 3, p[I[HSF]], p[I[HSG]], 0.7071, SR); biq((c * F + 4) * 5, 4, p[I[LP]], 0, 0.7071, SR);
      double thr = p[I[CT]], ratio = p[I[CR]], atk = std::exp(-1 / std::max(1.0, p[I[CA]] * 0.001 * SR)), rel = std::exp(-1 / std::max(1.0, p[I[CL]] * 0.001 * SR));
      double mk = thr < -12 ? ((-12 - thr) * (1 - 1 / ratio)) / 2 : 0;
      double pan = (p[I[PN]] / 45) * (M_PI / 4) + M_PI / 4, gl = std::cos(pan) * M_SQRT2, gr = std::sin(pan) * M_SQRT2;
      double trim = std::pow(10.0, p[I[TR]] / 20);
      for (int i = 0; i < n; i++) {
        double l = 0, r = 0;
        for (int q = 0; q < x.n; q++) { l += x.L[q][i]; r += x.R[q][i]; }
        V[0] = l; V[1] = r;
        for (int s = 0; s < 2; s++) {
          double y = V[s];
          for (int f = 0; f < F; f++) {
            if (!ON[f]) continue;
            int co = (c * F + f) * 5, so = ((c * 2 + s) * F + f) * 2;
            double out = CO[co] * y + ST[so]; ST[so] = CO[co + 1] * y - CO[co + 3] * out + ST[so + 1]; ST[so + 1] = CO[co + 2] * y - CO[co + 4] * out; y = out;
          }
          V[s] = y;
        }
        double lev = std::max(std::fabs(V[0]), std::fabs(V[1])) / 5, db = lev > 1e-9 ? 20 * std::log10(lev) : -200;
        double want = db > thr ? (db - thr) * (1 - 1 / ratio) : 0;
        ENV[c] = want > ENV[c] ? want + (ENV[c] - want) * atk : want + (ENV[c] - want) * rel;
        GR[c] = ENV[c];
        double g = std::pow(10.0, (mk - ENV[c]) / 20) * trim;
        o.L[0][i] = (float)(V[0] * g * gl); o.R[0][i] = (float)(V[1] * g * gr);
        gro.L[0][i] = (float)(std::min(14.0, ENV[c]) * 0.5);
      }
      gro.copyLR(0, n);
    }
  }
};

struct Liasse : CwModule {
  bool arm[2] = {true, true}; int left = 0, gap = 0, hold = 0, ms;
  explicit Liasse(IO& io) : ms((int)std::max(1.0, jsround(io.SR * 0.001))) {}
  void block(IO& io2, int n) override {
    Sig &r = io2.in(0), &st = io2.in(1), &out = io2.out(0);
    out.n = 1; out.st = false;
    int members = std::max(1, io2.members);
    float* L = out.L[0];
    for (int i = 0; i < n; i++) {
      for (int j = 0; j < 2; j++) {
        if (!io2.con[j]) continue;
        double x = (j ? st : r).L[0][i];
        if (arm[j] && x > 1) { arm[j] = false; left += j ? 1 : members; } else if (!arm[j] && x < 0.1) arm[j] = true;
      }
      if (hold > 0) { L[i] = 10; if (--hold == 0) gap = ms; }
      else if (gap > 0) { L[i] = 0; gap--; }
      else if (left > 0) { left--; L[i] = 10; hold = ms - 1; if (hold == 0) gap = ms; }
      else L[i] = 0;
    }
    out.copyLR(0, n);
  }
};

struct Qmap : CwModule {
  int AT[16], OF[16], PL[16];
  explicit Qmap(IO& io) {
    for (int k = 1; k <= 16; k++) { AT[k - 1] = io.ix("at" + std::to_string(k)); OF[k - 1] = io.ix("of" + std::to_string(k)); PL[k - 1] = io.ix("pl" + std::to_string(k)); }
    io.hasMapOut = true; for (double& v : io.mapOut) v = NAN;
  }
  void block(IO& io2, int) override {
    auto& p = io2.p; double* mo = io2.mapOut;
    for (int s = 0; s < 16; s++) {
      if (!io2.con[s]) { mo[s] = NAN; continue; }
      double cv = io2.in(s).L[0][0];
      double v = p[PL[s]] > 0.5 ? clampd(cv, -5, 5) / 10 : clampd(cv, 0, 10) / 10;
      mo[s] = v * p[AT[s]] + p[OF[s]];
    }
  }
};

struct Sortie : CwModule {
  static constexpr int N = 1 << 15, MASK = N - 1;
  std::vector<float> bl, br; int w = 0; double ph = 0, pk = 0, W, dec; int VOL, SP;
  explicit Sortie(IO& io) : bl(N, 0.f), br(N, 0.f), W(jsround(io.SR * 0.05)), dec(std::exp(-1 / (0.25 * io.SR))) { VOL = io.ix("vol"); SP = io.ix("speed"); }
  double rd(double d, const std::vector<float>& b) { double pos = w - 1 - d; double i0 = std::floor(pos), f = pos - i0; long long a = (long long)i0; return b[a & MASK] * (1 - f) + b[(a + 1) & MASK] * f; }
  void block(IO& io2, int n) override {
    auto& p = io2.p; Sig &l = io2.in(0), &r = io2.in(1), &out = io2.out(0), &po = io2.out(1);
    out.n = 1; out.st = true; po.n = 1; po.st = false;
    double g = p[VOL] <= -60 ? 0 : std::pow(10.0, p[VOL] / 20), sp = p[SP];
    bool rCon = io2.con[1];
    for (int i = 0; i < n; i++) {
      double xl = 0, xr = 0;
      for (int c = 0; c < l.n; c++) xl += l.L[c][i];
      if (rCon) { for (int c = 0; c < r.n; c++) xr += r.L[c][i]; } else xr = xl;
      bl[w] = (float)xl; br[w] = (float)xr;
      double yl, yr;
      if (std::fabs(sp - 1) < 1e-9) { yl = xl; yr = xr; ph = 0; }
      else {
        ph += (1 - sp) / W; ph -= std::floor(ph);
        double p1 = ph, p2 = ph + 0.5 - std::floor(ph + 0.5);
        double g1 = 1 - std::fabs(2 * p1 - 1), g2 = 1 - std::fabs(2 * p2 - 1);
        yl = rd(p1 * W, bl) * g1 + rd(p2 * W, bl) * g2; yr = rd(p1 * W, br) * g1 + rd(p2 * W, br) * g2;
      }
      w = (w + 1) & MASK;
      yl *= g; yr *= g;
      out.L[0][i] = (float)yl; out.R[0][i] = (float)yr;
      double a = std::max(std::fabs(yl), std::fabs(yr)); pk = a > pk ? a : pk * dec;
      po.L[0][i] = (float)(pk * 2);
    }
    po.copyLR(0, n);
  }
};

CwModule* makeBrin(IO& io) { return new Brin(io); }
CwModule* makeLiasse(IO& io) { return new Liasse(io); }
CwModule* makeQmap(IO& io) { return new Qmap(io); }
CwModule* makeSortie(IO& io) { return new Sortie(io); }
}  // namespace cwrack
