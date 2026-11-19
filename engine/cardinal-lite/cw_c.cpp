// CARDINAL-RACK-01 모듈 묶음 C — volet · grille · sillage · atelier · gamme · quatre · envoi. 식은 app/src/worklets/rack/<이름>.ts 그대로.
#include "cw_rack.hpp"
namespace cwrack {

static std::string S(const char* a, int k) { return std::string(a) + std::to_string(k); }

struct Volet : CwModule {
  struct St { double idx = -1e9, start = 0, e = 0, endLvl = 0; bool on = false; double lane = 0; } st[8];
  const int SPB[6] = {1, 2, 3, 4, 6, 8};
  int pt[8], ln[8], rs[8], sh[8], at[8], dc[8], su[8], rl[8], mx[8], iv[8], cu[8], sw[8];
  explicit Volet(IO& io) { for (int k = 1; k <= 8; k++) { pt[k - 1] = io.ix(S("pt", k)); ln[k - 1] = io.ix(S("ln", k)); rs[k - 1] = io.ix(S("rs", k)); sh[k - 1] = io.ix(S("sh", k)); at[k - 1] = io.ix(S("at", k)); dc[k - 1] = io.ix(S("dc", k)); su[k - 1] = io.ix(S("su", k)); rl[k - 1] = io.ix(S("rl", k)); mx[k - 1] = io.ix(S("mx", k)); iv[k - 1] = io.ix(S("iv", k)); cu[k - 1] = io.ix(S("cu", k)); sw[k - 1] = io.ix(S("sw", k)); } }
  static double ex(double x, bool lin) { return lin ? x : (1 - std::exp(-5 * x)) / (1 - std::exp(-5.0)); }
  void block(IO& io2, int n) override {
    auto& p = io2.p; const Bus& tr = *io2.bus; auto& outs = *io2.outs; Sig& amtIn = io2.in(8); bool hasAmt = io2.con[8]; double SR = io2.SR;
    for (int k = 0; k < 8; k++) {
      St& s = st[k];
      uint32_t pat = toU32(p[pt[k]]); int len = (int)jsround(p[ln[k]]); int ri = (int)jsround(p[rs[k]]); double spb = ri >= 0 && ri < 6 ? SPB[ri] : NAN; int shv = (int)jsround(p[sh[k]]);
      double a = p[at[k]], d = p[dc[k]]; double sus = p[su[k]], rel = p[rl[k]];
      if (a + d > 1) { double sc = 1 / (a + d); a *= sc; d *= sc; }
      double mix = p[mx[k]]; bool inv = p[iv[k]] > 0.5, lin = p[cu[k]] > 0.5; double swv = p[sw[k]];
      double kS = swv > 0 ? 1 - std::exp(-1 / (swv * SR)) : 1;
      Sig &lane = outs[k * 3], &gate = outs[k * 3 + 1], &out = outs[k * 3 + 2], &inp = io2.in(k);
      lane.n = gate.n = 1; lane.st = gate.st = false;
      out.n = inp.n; out.st = true;
      for (int i = 0; i < n; i++) {
        double raw = (tr.beat0 + i * tr.dBeat) * spb, idx = std::floor(raw + 1e-7), u = std::max(0.0, raw - idx);
        if (idx != s.idx) {
          long long ii = (long long)idx; long long pos = len ? (((ii - shv) % len) + len) % len : 0; // JS: x % 0 = NaN → >>> NaN = >>> 0
          s.on = ((pat >> (pos & 31)) & 1u) == 1; // JS >>>는 자리 수를 32로 나눈 나머지만 씀
          s.start = s.e; s.endLvl = s.e; s.idx = idx;
        }
        double e;
        if (s.on) {
          if (a > 0 && u < a) e = s.start + (1 - s.start) * ex(u / a, lin);
          else if (d > 0 && u < a + d) e = 1 - (1 - sus) * ex((u - a) / d, lin);
          else e = a + d > 0 || sus < 1 ? sus : 1;
          if (a == 0 && d == 0) e = sus;
        } else e = rel > 0 && u < rel ? s.endLvl * (1 - ex(u / rel, lin)) : 0;
        s.e = e;
        double amt = hasAmt ? clampd(amtIn.L[0][i] / 10.0, 0, 1) : 1;
        double target = (inv ? 1 - e : e) * 10 * mix * amt;
        s.lane += (target - s.lane) * kS;
        lane.L[0][i] = (float)s.lane;
        gate.L[0][i] = (s.on != inv) ? 10.f : 0.f;
        double g = s.lane / 10;
        for (int c = 0; c < inp.n; c++) { out.L[c][i] = (float)(inp.L[c][i] * g); out.R[c][i] = (float)(inp.R[c][i] * g); }
      }
      lane.copyLR(0, n); gate.copyLR(0, n);
    }
  }
};

struct Grille : CwModule {
  double T[4][4][16];
  int X, Y, CH, FL, EV, TU, IX_ln[4], IX_bk[4], IX_dn[4], IX_rt[4]; uint32_t ioseed;
  double cnt = -1, lastIdx = -1e9, bar = -1; uint32_t seed = 0; int armC = 1, armR = 1; double since = 0, period = 6000;
  int trigLeft[4] = {}; double vel[4] = {}; uint8_t played[4] = {}; double prevVel[4] = {}; int pend[4] = {-1, -1, -1, -1}; double pendVel[4] = {};
  static uint32_t mix32(uint32_t h) { h = (h ^ (h >> 16)) * 0x85ebca6bu; h = (h ^ (h >> 13)) * 0xc2b2ae35u; return h ^ (h >> 16); }
  // JS: H(a,b,c,d) — 정수 연산은 ToInt32/ToUint32 뜻대로(c + 0x632be5ab, d * 2654435761은 배정밀도 계산 뒤 32비트로 자름)
  static double Hh(double a, double b, double c, double d) { return (double)mix32(mix32(mix32(mix32(toU32(a) ^ 0x9e3779b9u) ^ toU32(b)) ^ toU32(c + 0x632be5ab)) ^ toU32(d * 2654435761.0)) / 4294967296.0; }
  explicit Grille(IO& io) : ioseed(io.seed) {
    const double t[4][4][16] = {
      {{1,0,0,0,.6,0,0,0,1,0,0,0,.6,0,0,0},{1,0,0,.4,0,0,1,0,0,0,1,0,0,0,0,.5},{1,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0},{1,0,.5,0,0,.7,0,0,1,0,0,.5,0,.7,0,0}},
      {{0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0},{0,0,0,0,1,0,0,.4,0,.5,0,0,1,0,.3,0},{0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0},{0,.3,0,0,1,0,.4,0,0,.6,0,.3,1,0,.5,.7}},
      {{.5,0,1,0,.5,0,1,0,.5,0,1,0,.5,0,1,0},{.9,.4,.9,.4,.9,.4,.9,.4,.9,.4,.9,.4,.9,.4,.9,.4},{0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0},{.8,.3,.6,.9,.2,.7,.5,.4,.8,.3,.6,1,.2,.7,.5,.4}},
      {{0,0,0,0,0,0,0,0,0,0,0,0,0,0,.6,0},{0,0,0,.5,0,0,0,0,0,0,0,.5,0,0,0,0},{0,0,0,0,0,0,.4,0,0,0,0,0,0,0,0,0},{.6,0,0,.6,0,0,.6,0,0,.6,0,0,.6,0,.6,0}},
    };
    std::memcpy(T, t, sizeof T);
    X = io.ix("x"); Y = io.ix("y"); CH = io.ix("chaos"); FL = io.ix("fill"); EV = io.ix("evry"); TU = io.ix("turing");
    for (int i = 0; i < 4; i++) { IX_ln[i] = io.ix(S("ln", i + 1)); IX_bk[i] = io.ix(S("bk", i + 1)); IX_dn[i] = io.ix(S("dn", i + 1)); IX_rt[i] = io.ix(S("rt", i + 1)); }
  }
  void step(std::vector<double>& p, bool fillOn, double SR) {
    cnt++;
    double b = std::floor(cnt / 16), sib = cnt - b * 16;
    if (b != bar) { seed = b > 0 && bar >= 0 && Hh(ioseed, b, 7, 0) < p[TU] ? seed : mix32(ioseed ^ (uint32_t)((uint32_t)toI32(b + 1) * 0x27d4eb2du)); bar = b; }
    double x = p[X], y = p[Y];
    for (int l = 0; l < 4; l++) {
      double len = jsround(p[IX_ln[l]]); double pos = std::fmod(cnt, len); int c = (int)std::fmod(pos, 16);
      double v = (T[l][0][c] * (1 - x) + T[l][1][c] * x) * (1 - y) + (T[l][2][c] * (1 - x) + T[l][3][c] * x) * y;
      if (Hh(seed, l, 1, b) < p[IX_bk[l]] && Hh(seed, l, 2, sib) < 0.3) v = Hh(seed, l, 3, sib) < 0.5 ? 0.3 + 0.7 * Hh(seed, l, 4, sib) : 0;
      if (Hh(seed, l, 5, sib) < p[CH] * 0.2) v = v > 0 ? 0 : 0.4 + 0.6 * Hh(seed, l, 6, sib);
      bool fills = fillOn || (p[EV] > 0.5 && p[FL] > 0 && std::fmod(b, 4) == 3);
      if (fills && v == 0 && Hh(seed, l, 8, sib) < p[FL]) v = 0.5;
      double dn = p[IX_dn[l]], rt = p[IX_rt[l]];
      bool hit = v > 0 && v >= 1 - dn - 1e-9;
      double hv = v;
      if (!hit && rt > 0 && rt < 0.5 && played[l] && Hh(seed, l, 9, sib) < rt * 2) { hit = true; hv = prevVel[l] * 0.5; }
      if (hit) { trigLeft[l] = (int)jsround(0.001 * SR); vel[l] = hv; if (rt >= 0.5 && Hh(seed, l, 10, sib) < (rt - 0.5) * 2) { pend[l] = (int)jsround(period / 2); pendVel[l] = hv * 0.75; } }
      played[l] = hit ? 1 : 0; if (hit) prevVel[l] = hv;
    }
  }
  void block(IO& io2, int n) override {
    auto& p = io2.p; const Bus& tr = *io2.bus; auto& outs = *io2.outs; Sig &clk = io2.in(0), &fl = io2.in(1), &rs = io2.in(2); double SR = io2.SR;
    for (Sig& o : outs) { o.n = 1; o.st = false; }
    for (int i = 0; i < n; i++) {
      if (io2.con[2]) { double r = rs.L[0][i]; if (armR && r > 1) { armR = 0; cnt = -1; bar = -1; lastIdx = -1e9; } else if (!armR && r < 0.1) armR = 1; }
      bool fillOn = io2.con[1] && fl.L[0][i] > 1;
      since++;
      if (io2.con[0]) {
        double c = clk.L[0][i];
        if (armC && c > 1) { armC = 0; if (since > 1 && cnt >= 0) period = since; since = 0; step(p, fillOn, SR); } else if (!armC && c < 0.1) armC = 1;
      } else if (tr.dBeat > 0) {
        period = 1 / (4 * tr.dBeat);
        double idx = std::floor((tr.beat0 + i * tr.dBeat) * 4 + 1e-7);
        if (idx != lastIdx) { if (lastIdx == -1e9) cnt = idx - 1; lastIdx = idx; step(p, fillOn, SR); }
      }
      for (int l = 0; l < 4; l++) {
        if (pend[l] >= 0 && pend[l]-- == 0) { trigLeft[l] = (int)jsround(0.001 * SR); vel[l] = pendVel[l]; }
        outs[l * 2].L[0][i] = trigLeft[l] > 0 ? 10.f : 0.f;
        if (trigLeft[l] > 0) trigLeft[l]--;
        outs[l * 2 + 1].L[0][i] = (float)(vel[l] * 10);
      }
    }
    for (Sig& o : outs) o.copyLR(0, n);
  }
};

struct Sillage : CwModule {
  struct Q { int at, rl, th, hy, rm, dc; } L[2];
  struct St { double xp = 0, yp = 0, ms = 0, env = 0; bool g = false; } s[2];
  double R;
  explicit Sillage(IO& io) : R(std::exp((-2 * M_PI * 5) / io.SR)) { const char* c[2] = {"a", "b"}; for (int k = 0; k < 2; k++) { std::string x = c[k]; L[k] = {io.ix("at" + x), io.ix("rl" + x), io.ix("th" + x), io.ix("hy" + x), io.ix("rm" + x), io.ix("dc" + x)}; } }
  void block(IO& io2, int n) override {
    auto& p = io2.p; auto& outs = *io2.outs; double SR = io2.SR;
    for (int k = 0; k < 2; k++) {
      Q& q = L[k]; St& st = s[k]; Sig &inp = io2.in(k), &env = outs[k * 2], &gate = outs[k * 2 + 1];
      env.n = gate.n = 1; env.st = gate.st = false;
      double kA = 1 - std::exp(-1 / std::max(1.0, (p[q.at] / 1000) * SR)), kR = 1 - std::exp(-1 / std::max(1.0, (p[q.rl] / 1000) * SR));
      double thr = p[q.th], hy = p[q.hy]; bool rms = p[q.rm] > 0.5, dc = p[q.dc] > 0.5;
      for (int i = 0; i < n; i++) {
        double x = 0; for (int c = 0; c < inp.n; c++) x += inp.L[c][i];
        if (!dc) { double y = x - st.xp + R * st.yp; st.xp = x; st.yp = y; x = y; }
        double lvl;
        if (rms) { st.ms += (x * x - st.ms) * kR; lvl = std::sqrt(st.ms); } else lvl = std::fabs(x);
        st.env += (lvl - st.env) * (lvl > st.env ? kA : kR);
        double db = 20 * std::log10(std::max(st.env, 1e-9) / 10);
        if (!st.g && db > thr) st.g = true; else if (st.g && db < thr - hy) st.g = false;
        env.L[0][i] = (float)st.env; gate.L[0][i] = st.g ? 10.f : 0.f;
      }
      env.copyLR(0, n); gate.copyLR(0, n);
    }
  }
};

struct Atelier : CwModule {
  static constexpr int C = MAXCH;
  int VB[8], NM[8], DV[4]; const double RAT[9] = {4, 2, 1, 1.0 / 2, 1.0 / 3, 1.0 / 4, 1.0 / 6, 1.0 / 8, 1.0 / 16};
  uint8_t armA[8 * C], armB[8 * C], win[8 * C] = {}; double hold[8 * C] = {}; int left[8 * C] = {}; double reg[8 * C * 8] = {};
  Rng rnd; int armK = 1; double since = 0, P = 0, edges = 0, lastBeat = -1e9; double ph[4] = {};
  explicit Atelier(IO& io) : rnd(io.seed) {
    for (int k = 1; k <= 8; k++) { VB[k - 1] = io.ix(S("vb", k)); NM[k - 1] = io.ix(S("nm", k)); }
    for (int k = 1; k <= 4; k++) DV[k - 1] = io.ix(S("dv", k));
    std::memset(armA, 1, sizeof armA); std::memset(armB, 1, sizeof armB);
  }
  void block(IO& io2, int n) override {
    auto& p = io2.p; auto& ins = *io2.ins; auto& outs = *io2.outs; const Bus& tr = *io2.bus; double SR = io2.SR;
    for (int k = 0; k < 8; k++) {
      Sig &a = ins[k * 3], &b = ins[k * 3 + 1], &cv = ins[k * 3 + 2], &o = outs[k]; bool hasB = io2.con[k * 3 + 1], hasCv = io2.con[k * 3 + 2], hasA = io2.con[k * 3];
      int verb = (int)jsround(p[VB[k]]), ch = std::max(a.n, b.n);
      o.n = ch; o.st = false;
      for (int c = 0; c < ch; c++) {
        const float *al = a.L[std::min(c, a.n - 1)], *bl = b.L[std::min(c, b.n - 1)], *cl = cv.L[std::min(c, cv.n - 1)]; float* ol = o.L[c]; int s = k * C + c;
        for (int i = 0; i < n; i++) {
          double A = al[i], B = bl[i], num = clampd(p[NM[k]] + (hasCv ? cl[i] / 10.0 : 0), 0, 1);
          bool riseA = false, fallA = false, riseB = false;
          if (armA[s] && A > 1) { armA[s] = 0; riseA = true; } else if (!armA[s] && A < 0.1) { armA[s] = 1; fallA = true; }
          if (armB[s] && B > 1) { armB[s] = 0; riseB = true; } else if (!armB[s] && B < 0.1) armB[s] = 1;
          double y = 0;
          switch (verb) {
            case 0: y = std::min(A, B); break;
            case 1: y = std::max(A, B); break;
            case 2: y = std::fabs(A - B); break;
            case 3: y = 10 - std::min(A, B); break;
            case 4: y = 10 - std::max(A, B); break;
            case 5: y = 10 - std::fabs(A - B); break;
            case 6: y = A + B; break;
            case 7: y = (A + 5) * num; break;
            case 8: y = A > num * 20 - 10 ? (hasB ? B : 10) : 0; break;
            case 9: y = A * (1 - num) + B * num; break;
            case 10: if (riseA) win[s] = rnd() < num ? 1 : 0; y = win[s] && !armA[s] ? (hasB ? B : A) : 0; break;
            case 11: if (riseB) hold[s] = hasA ? A : rnd() * 10 - 5; y = hold[s]; break;
            case 12: { int Lr = 1 + (int)jsround(num * 7), base = s * 8; if (riseB) { for (int j = 7; j > 0; j--) reg[base + j] = reg[base + j - 1]; reg[base] = A; } y = reg[base + Lr - 1]; break; }
            default: if (riseA || fallA) left[s] = (int)std::max(jsround(0.001 * SR), jsround(num * 0.1 * SR)); y = left[s] > 0 ? 10 : 0; if (left[s] > 0) left[s]--;
          }
          ol[i] = (float)(y > 12 ? 12 : y < -12 ? -12 : y);
        }
        o.copyLR(c, n);
      }
    }
    Sig& ck = ins[24]; bool hasK = io2.con[24];
    for (int j = 0; j < 4; j++) { outs[8 + j].n = 1; outs[8 + j].st = false; }
    for (int i = 0; i < n; i++) {
      bool edge = false;
      since++;
      if (hasK) { double x = ck.L[0][i]; if (armK && x > 1) { armK = 0; edge = true; if (edges > 0) P = since; since = 0; } else if (!armK && x < 0.1) armK = 1; }
      else if (tr.dBeat > 0) { P = 1 / tr.dBeat; double bt = std::floor(tr.beat0 + i * tr.dBeat + 1e-7); if (bt != lastBeat) { lastBeat = bt; edge = true; } }
      if (edge) edges++;
      for (int j = 0; j < 4; j++) {
        int ri = (int)jsround(p[DV[j]]); double r = ri >= 0 && ri < 9 ? RAT[ri] : NAN;
        if (edge) { if (r >= 1) ph[j] = 0; else { double N = jsround(1 / r); if (std::fmod(edges - 1, N) == 0) ph[j] = 0; } }
        if (P > 0 && edges > 0) { outs[8 + j].L[0][i] = ph[j] - std::floor(ph[j]) < 0.5 ? 10.f : 0.f; ph[j] += r / P; } else outs[8 + j].L[0][i] = 0;
      }
    }
    for (int j = 0; j < 4; j++) outs[8 + j].copyLR(0, n);
  }
};

struct Gamme : CwModule {
  static constexpr int C = MAXCH;
  int SC[15]; double tgt[8 * C] = {}, cur[8 * C] = {}; uint8_t arm[8 * C], init[8 * C] = {};
  int IX_an[8], IX_of[8], IX_oc[8], IX_sl[8], root, sc, mask;
  explicit Gamme(IO& io) {
    const std::vector<std::vector<int>> s = {{0,1,2,3,4,5,6,7,8,9,10,11},{0,2,4,5,7,9,11},{0,2,3,5,7,9,10},{0,1,3,5,7,8,10},{0,2,4,6,7,9,11},{0,2,4,5,7,9,10},{0,2,3,5,7,8,10},{0,1,3,5,6,8,10},{0,2,3,5,7,8,11},{0,2,3,5,7,9,11},{0,2,4,7,9},{0,3,5,7,10},{0,3,5,6,7,10},{0,2,4,6,8,10},{0,2,3,5,6,8,9,11}};
    for (int i = 0; i < 15; i++) { int m = 0; for (int x : s[i]) m |= 1 << x; SC[i] = m; }
    std::memset(arm, 1, sizeof arm);
    for (int i = 0; i < 8; i++) { IX_an[i] = io.ix(S("an", i + 1)); IX_of[i] = io.ix(S("of", i + 1)); IX_oc[i] = io.ix(S("oc", i + 1)); IX_sl[i] = io.ix(S("sl", i + 1)); }
    root = io.ix("root"); sc = io.ix("sc"); mask = io.ix("mask");
  }
  static double q(double s, int msk, int rt) {
    if (!msk) return jsround(s);
    double r0 = jsround(s); double best = r0, bd = 1e9;
    for (int d = -12; d <= 12; d++) { double k = r0 + d; long long kk = (long long)k; if ((msk >> ((((kk - rt) % 12) + 12) % 12)) & 1) { double dist = std::fabs(k - s); if (dist < bd - 1e-5 || (std::fabs(dist - bd) <= 1e-5 && k < best)) { bd = dist; best = k; } } }
    return best;
  }
  void block(IO& io2, int n) override {
    auto& p = io2.p; double SR = io2.SR;
    int rt = (int)jsround(p[root]), sci = (int)jsround(p[sc]), msk = sci >= 15 ? (toI32(jsround(p[mask])) & 4095) : (sci >= 0 ? SC[sci] : 0);
    for (int l = 0; l < 8; l++) {
      Sig &inp = io2.in(l * 2), &trg = io2.in(l * 2 + 1), &o = io2.out(l); bool hasT = io2.con[l * 2 + 1];
      double atn = p[IX_an[l]], off = p[IX_of[l]]; double oct = jsround(p[IX_oc[l]]); double slw = p[IX_sl[l]];
      double kS = slw > 0.0005 ? 1 - std::exp(-1 / (slw * SR)) : 1;
      o.n = inp.n; o.st = false;
      for (int c = 0; c < inp.n; c++) {
        int s = l * C + c; const float *il = inp.L[c], *tl = trg.L[std::min(c, trg.n - 1)]; float* ol = o.L[c];
        for (int i = 0; i < n; i++) {
          bool take = !hasT;
          if (hasT) { double x = tl[i]; if (arm[s] && x > 1) { arm[s] = 0; take = true; } else if (!arm[s] && x < 0.1) arm[s] = 1; }
          if (take) tgt[s] = (q(il[i] * 12.0 * atn + off, msk, rt) + oct * 12) / 12;
          if (!init[s]) { cur[s] = tgt[s]; init[s] = 1; }
          cur[s] += (tgt[s] - cur[s]) * kS;
          ol[i] = (float)cur[s];
        }
        o.copyLR(c, n);
      }
    }
  }
};

struct Quatre : CwModule {
  double raw[16 * 50] = {}, sm[16 * 50] = {}; int PI_[128]; const int WS[6] = {1, 3, 5, 7, 9, 11}; int IX_m[4], smI, rng;
  explicit Quatre(IO& io) {
    int q = 0; for (int m = 1; m <= 4; m++) for (int l = 1; l <= 4; l++) for (int j = 1; j <= 8; j++) PI_[q++] = io.ix("p" + std::to_string(m) + std::to_string(l) + "_" + std::to_string(j));
    for (int i = 0; i < 4; i++) IX_m[i] = io.ix(S("m", i + 1));
    smI = io.ix("sm"); rng = io.ix("rng");
  }
  void block(IO& io2, int n) override {
    auto& p = io2.p; auto& outs = *io2.outs; int wi = (int)jsround(p[smI]); int w = wi >= 0 && wi < 6 ? WS[wi] : 1; int h = (w - 1) >> 1; bool bip = p[rng] > 0.5;
    for (int cv = 0; cv < 16; cv++) {
      for (int c = 0; c < 50; c++) { double x = ((c + 0.5) / 50) * 7; int j = std::min(6, (int)std::floor(x)); double f = x - j; raw[cv * 50 + c] = p[PI_[cv * 8 + j]] * (1 - f) + p[PI_[cv * 8 + j + 1]] * f; }
      for (int c = 0; c < 50; c++) { double s = 0; for (int d = -h; d <= h; d++) s += raw[cv * 50 + std::max(0, std::min(49, c + d))]; sm[cv * 50 + c] = s / w; }
    }
    for (Sig& o : outs) { o.n = 1; o.st = false; }
    for (int m = 0; m < 4; m++) {
      double base = p[IX_m[m]]; Sig& cvIn = io2.in(m); bool has = io2.con[m];
      for (int i = 0; i < n; i++) {
        double pos = clampd(base + (has ? cvIn.L[0][i] / 10.0 : 0), 0, 1); int cell = std::min(49, (int)std::floor(pos * 50));
        for (int l = 0; l < 4; l++) { double v = sm[(m * 4 + l) * 50 + cell]; outs[m * 4 + l].L[0][i] = (float)(bip ? v * 10 - 5 : v * 10); }
      }
    }
    for (Sig& o : outs) o.copyLR(0, n);
  }
};

struct Envoi : CwModule {
  int Sx[8], chI, retI; double cur[8] = {}, rcur = -1, kD;
  explicit Envoi(IO& io) : chI(io.ix("ch")), retI(io.ix("ret")), kD(1 - std::exp(-1 / (0.012 * io.SR / 5))) { for (int k = 1; k <= 8; k++) Sx[k - 1] = io.ix(S("s", k)); }
  void block(IO& io2, int n) override {
    auto& p = io2.p; Sig &send = io2.out(0), &out = io2.out(1), &ret = io2.in(8), &cv = io2.in(9); bool hasCv = io2.con[9];
    int sel = (int)jsround(p[chI]) - 1; double rtarget = p[retI] * 2;
    if (rcur < 0) rcur = rtarget;
    send.n = out.n = 1; send.st = out.st = true;
    for (int i = 0; i < n; i++) {
      double sl = 0, sr = 0, ol = 0, orr = 0;
      for (int k = 0; k < 8; k++) {
        double t = clampd(p[Sx[k]] + (hasCv && k == sel ? cv.L[0][i] / 10.0 : 0), 0, 1);
        cur[k] += (t - cur[k]) * kD;
        if (!io2.con[k]) continue;
        Sig& s = io2.in(k);
        double l = 0, r = 0; for (int c = 0; c < s.n; c++) { l += s.L[c][i]; r += s.R[c][i]; }
        sl += l * cur[k]; sr += r * cur[k]; ol += l; orr += r;
      }
      rcur += (rtarget - rcur) * kD;
      double rl = 0, rr = 0; for (int c = 0; c < ret.n; c++) { rl += ret.L[c][i]; rr += ret.R[c][i]; }
      send.L[0][i] = (float)sl; send.R[0][i] = (float)sr;
      out.L[0][i] = (float)(ol + rl * rcur); out.R[0][i] = (float)(orr + rr * rcur);
    }
  }
};

CwModule* makeVolet(IO& io) { return new Volet(io); }
CwModule* makeGrille(IO& io) { return new Grille(io); }
CwModule* makeSillage(IO& io) { return new Sillage(io); }
CwModule* makeAtelier(IO& io) { return new Atelier(io); }
CwModule* makeGamme(IO& io) { return new Gamme(io); }
CwModule* makeQuatre(IO& io) { return new Quatre(io); }
CwModule* makeEnvoi(IO& io) { return new Envoi(io); }
}  // namespace cwrack
