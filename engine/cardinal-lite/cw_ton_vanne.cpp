// CARDINAL-RACK-01 모듈 — ton(네 파형) · vanne(여덟 밸브). 식은 app/src/worklets/rack/ton-vanne.ts 그대로.
#include "cw_rack.hpp"
namespace cwrack {

struct Ton : CwModule {
  double ph[MAXCH * 4] = {}, tri[MAXCH] = {}, dc[MAXCH] = {};
  int T[4], PW, AA; int src[4] = {}; const double MIXW[4] = {1.6, 1.2, 0.8, 0.4};
  explicit Ton(IO& io) : PW(io.ix("pw")), AA(io.ix("aa")) { for (int s = 0; s < 4; s++) T[s] = io.ix("t" + std::to_string(s + 1)); }
  void block(IO& io2, int n) override {
    auto& p = io2.p; auto& o = *io2.outs; Sig& sum = o[4]; double SR = io2.SR;
    int last = -1;
    for (int s = 0; s < 4; s++) { if (io2.con[s]) last = s; src[s] = last; }
    int ch = 1;
    for (int s = 0; s < 4; s++) if (src[s] >= 0 && io2.in(src[s]).n > ch) ch = io2.in(src[s]).n;
    for (int s = 0; s < 5; s++) { o[s].n = ch; o[s].st = false; }
    double pw = p[PW]; int aa = AA < 0 ? 0 : (int)jsround(p[AA]);
    for (int c = 0; c < ch; c++) {
      float *sl = o[0].L[c], *tl = o[1].L[c], *wl = o[2].L[c], *ql = o[3].L[c], *ml = sum.L[c];
      for (int i = 0; i < n; i++) {
        double mix = 0;
        for (int s = 0; s < 4; s++) {
          Sig* pin = src[s] >= 0 ? &io2.in(src[s]) : nullptr;
          double v = pin ? pin->L[pin->n == 1 ? 0 : std::min(c, pin->n - 1)][i] : 0;
          double f = clampd(261.6256 * std::pow(2.0, p[T[s]] / 12 + v), 0.01, SR * 0.45);
          double dt = f / SR; int k = c * 4 + s;
          double t = ph[k] + dt; if (t >= 1) t -= std::floor(t); ph[k] = t;
          double y = 0;
          if (s == 0) y = std::sin(TAU * t);
          else if (aa) {
            if (s == 1) { double t2 = t + 0.5 - std::floor(t + 0.5); y = 1 - 4 * std::fabs(t - 0.5) + 8 * dt * (blamp(t, dt) - blamp(t2, dt)); }
            else if (s == 2) y = 2 * t - 1 - blep4(t, dt);
            else { double q = t < pw ? 1 : -1; q += blep4(t, dt); double t2 = t + (1 - pw) - std::floor(t + (1 - pw)); q -= blep4(t2, dt); y = q; }
          } else if (s == 1) {
            double sq = t < 0.5 ? 1 : -1; sq += blep(t, dt); double t2 = t + 0.5 - std::floor(t + 0.5); sq -= blep(t2, dt);
            tri[c] = tri[c] * (1 - dt * 0.01) + sq * dt * 4;
            dc[c] += (tri[c] - dc[c]) * 0.0005;
            y = tri[c] - dc[c];
          } else if (s == 2) y = 2 * t - 1 - blep(t, dt);
          else { double q = t < pw ? 1 : -1; q += blep(t, dt); double t2 = t + (1 - pw) - std::floor(t + (1 - pw)); q -= blep(t2, dt); y = q; }
          double vv = y * 5;
          if (s == 0) sl[i] = (float)vv; else if (s == 1) tl[i] = (float)vv; else if (s == 2) wl[i] = (float)vv; else ql[i] = (float)vv;
          mix += vv * MIXW[s];
        }
        double m = mix / 4;
        ml[i] = (float)(5 * std::tanh(m / 5));
      }
      for (int s = 0; s < 5; s++) o[s].copyLR(c, n);
    }
  }
};

struct Vanne : CwModule {
  int MD[8], AM[8], CVN; int cvOf[8] = {};
  double slew[8 * MAXCH * 2] = {}, hold[8 * MAXCH * 2] = {}, prevCv[8 * MAXCH] = {};
  explicit Vanne(IO& io) : CVN(io.ix("cvn")) { for (int k = 1; k <= 8; k++) { MD[k - 1] = io.ix("md" + std::to_string(k)); AM[k - 1] = io.ix("am" + std::to_string(k)); } }
  void block(IO& io2, int n) override {
    auto& p = io2.p; auto& ins = *io2.ins; auto& outs = *io2.outs; Sig& sum = outs[8]; double SR = io2.SR;
    int sumCh = 1, lastCv = -1;
    for (int r = 0; r < 8; r++) { int ci = r * 2 + 1; if (io2.con[ci]) lastCv = ci; cvOf[r] = io2.con[ci] ? ci : p[CVN] > 0.5 ? lastCv : -1; }
    for (int r = 0; r < 8; r++) {
      Sig& x = ins[r * 2]; Sig& o = outs[r]; int mode = (int)jsround(p[MD[r]]); double amt = p[AM[r]]; int cvi = cvOf[r]; Sig* cv = cvi >= 0 ? &ins[cvi] : nullptr;
      int ch = std::max(x.n, cv ? cv->n : 1);
      o.n = ch; o.st = true;
      for (int c = 0; c < ch; c++) {
        int xc = x.n == 1 ? 0 : std::min(c, x.n - 1); const float* cl = cv ? cv->L[cv->n == 1 ? 0 : std::min(c, cv->n - 1)] : nullptr;
        for (int side = 0; side < 2; side++) {
          const float* xi = side ? x.R[xc] : x.L[xc]; float* oo = side ? o.R[c] : o.L[c]; int si = (r * MAXCH + c) * 2 + side;
          for (int i = 0; i < n; i++) {
            double sc = cl ? cl[i] / 10.0 : 1;
            double v = xi[i];
            double y = 0;
            switch (mode) {
              case 0: y = v * amt * 2 * sc; break;
              case 1: y = v * (amt * 2 - 1) * sc; break;
              case 2: y = v + (amt * 10 - 5) * sc; break;
              case 3: { double t = amt * 0.5 * std::max(0.0, sc) * SR; double kk = t > 1 ? 1 - std::exp(-1 / t) : 1; slew[si] += (v - slew[si]) * kk; y = slew[si]; break; }
              case 4: y = std::fabs(v); break;
              case 5: {
                int pc = r * MAXCH + c;
                double cur = cl ? cl[i] : 0;
                if (side == 0 && cur > 1 && prevCv[pc] <= 1) { hold[si] = v; hold[si + 1] = x.R[xc][i]; }
                if (side == 0) prevCv[pc] = cur;
                y = hold[(r * MAXCH + c) * 2 + side]; break;
              }
              default: y = 0;
            }
            oo[i] = (float)y;
          }
        }
      }
      if (!io2.outCon[r] && mode != 6 && (io2.con[r * 2] || mode == 2)) { if (ch > sumCh) sumCh = ch; }
    }
    sum.n = sumCh; sum.st = true;
    for (int c = 0; c < sumCh; c++) for (int i = 0; i < n; i++) { sum.L[c][i] = 0; sum.R[c][i] = 0; }
    for (int r = 0; r < 8; r++) {
      int mode = (int)jsround(p[MD[r]]); Sig& o = outs[r];
      if (io2.outCon[r] || mode == 6) continue;
      if (!io2.con[r * 2] && mode != 2) continue;
      for (int c = 0; c < sumCh; c++) { int oc = o.n == 1 ? 0 : std::min(c, o.n - 1); if (o.n > 1 && c >= o.n) continue; const float *ol = o.L[oc], *orr = o.R[oc]; float *sl = sum.L[c], *sr = sum.R[c]; for (int i = 0; i < n; i++) { sl[i] = (float)(sl[i] + (double)ol[i]); sr[i] = (float)(sr[i] + (double)orr[i]); } }
    }
  }
};

CwModule* makeTon(IO& io) { return new Ton(io); }
CwModule* makeVanne(IO& io) { return new Vanne(io); }
}  // namespace cwrack
