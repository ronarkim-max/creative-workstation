// CARDINAL-RACK-01 랙 호스트 구현 — 예전 JS 실행기(rack-dsp.ts)의 build·gather·process·noteOn을 같은 차례로 옮긴 것.
// 그래프 글(앱이 EngineRack에서 만듦 — app/src/worklets/cardinal-rack.ts rackText):
//   rate SR · mod ID TYPE BYPASS NIN NOUT MEMBERS SEED SAMPLE · names K … · p K … · con K … · outcon K … · bus K … · stin K … · stout K … · inn K … · outn K …
//   cable ID FM FO TM TI ATTEN OFFSET SLEW SHAPE BACK · map Q SLOT TM TP LO HI LOG INT · order K …
#include "cw_host.hpp"
#include <cstdlib>
#include <sstream>

namespace cwrack {

namespace {
template <class T> bool readList(std::istringstream& s, std::vector<T>& out) { int k; if (!(s >> k) || k < 0 || k > 4096) return false; out.resize(k); for (int i = 0; i < k; i++) { if (!(s >> out[i])) return false; } return true; }
bool readStrs(std::istringstream& s, std::vector<std::string>& out) { int k; if (!(s >> k) || k < 0 || k > 4096) return false; out.resize(k); for (int i = 0; i < k; i++) if (!(s >> out[i])) return false; return true; }
bool readNums(std::istringstream& s, std::vector<double>& out) { std::vector<std::string> t; if (!readStrs(s, t)) return false; out.resize(t.size()); for (size_t i = 0; i < t.size(); i++) out[i] = std::strtod(t[i].c_str(), nullptr); return true; }
bool readBits(std::istringstream& s, std::vector<uint8_t>& out) { std::vector<int> t; if (!readList(s, t)) return false; out.assign(t.begin(), t.end()); return true; }
struct ModSpec { std::string id, type; int bypass = 0, nin = 0, nout = 0, members = 0, sample = -1; uint32_t seed = 0; std::vector<std::string> names, inn, outn; std::vector<double> p; std::vector<uint8_t> con, outCon, stIn, stOut; std::vector<int> bus; };
}

bool Host::build(const std::string& text) {
  std::vector<ModSpec> specs; std::vector<std::unique_ptr<Cab>> newCab; std::vector<MapE> mapSpecs; std::vector<int> mapTm; std::vector<int> ord;
  std::istringstream all(text); std::string line;
  while (std::getline(all, line)) {
    std::istringstream s(line); std::string cmd; s >> cmd;
    if (cmd.empty() || cmd[0] == '#') continue;
    bool ok = true;
    if (cmd == "rate") ok = !!(s >> SR);
    else if (cmd == "mod") { ModSpec m; double seed; ok = !!(s >> m.id >> m.type >> m.bypass >> m.nin >> m.nout >> m.members >> seed >> m.sample); m.seed = toU32(seed); if (m.nin < 0 || m.nout < 0 || m.nin > 64 || m.nout > 64) ok = false; specs.push_back(std::move(m)); }
    else if (specs.empty() && cmd != "cable" && cmd != "map" && cmd != "order") ok = false;
    else if (cmd == "names") ok = readStrs(s, specs.back().names);
    else if (cmd == "p") ok = readNums(s, specs.back().p);
    else if (cmd == "con") ok = readBits(s, specs.back().con);
    else if (cmd == "outcon") ok = readBits(s, specs.back().outCon);
    else if (cmd == "bus") ok = readList(s, specs.back().bus);
    else if (cmd == "stin") ok = readBits(s, specs.back().stIn);
    else if (cmd == "stout") ok = readBits(s, specs.back().stOut);
    else if (cmd == "inn") ok = readStrs(s, specs.back().inn);
    else if (cmd == "outn") ok = readStrs(s, specs.back().outn);
    else if (cmd == "cable") { auto c = std::make_unique<Cab>(); int back; std::string a, o, sl, sh; ok = !!(s >> c->id >> c->fm >> c->fo >> c->tm >> c->ti >> a >> o >> sl >> sh >> back); c->atten = std::strtod(a.c_str(), nullptr); c->offset = std::strtod(o.c_str(), nullptr); c->slew = std::strtod(sl.c_str(), nullptr); c->shape = std::strtod(sh.c_str(), nullptr); c->back = back != 0; newCab.push_back(std::move(c)); }
    else if (cmd == "map") { MapE e; int tm, lg, it; std::string lo, hi; ok = !!(s >> e.q >> e.slot >> tm >> e.tp >> lo >> hi >> lg >> it); e.lo = std::strtod(lo.c_str(), nullptr); e.hi = std::strtod(hi.c_str(), nullptr); e.log = lg != 0; e.isInt = it != 0; mapSpecs.push_back(e); mapTm.push_back(tm); }
    else if (cmd == "order") ok = readList(s, ord);
    else ok = false;
    if (!ok) { error = "bad line: " + line.substr(0, 60); return false; }
  }
  const int N = (int)specs.size();
  for (auto& sp : specs) {
    if ((int)sp.con.size() != sp.nin || (int)sp.bus.size() != sp.nin || (int)sp.outCon.size() != sp.nout || (int)sp.inn.size() != sp.nin || (int)sp.outn.size() != sp.nout || sp.p.size() != sp.names.size()) { error = "bad module spec " + sp.id; return false; }
    if (sp.stIn.size() != (size_t)sp.nin) sp.stIn.assign(sp.nin, 0);
    if (sp.stOut.size() != (size_t)sp.nout) sp.stOut.assign(sp.nout, 0);
  }
  for (auto& c : newCab) if (c->fm < 0 || c->fm >= N || c->tm < 0 || c->tm >= N || c->fo < 0 || c->fo >= specs[c->fm].nout || c->ti < 0 || c->ti >= specs[c->tm].nin) { error = "bad cable " + c->id; return false; }
  for (size_t k = 0; k < mapSpecs.size(); k++) if (mapSpecs[k].q < 0 || mapSpecs[k].q >= N || mapTm[k] < 0 || mapTm[k] >= N || mapSpecs[k].tp < 0 || mapSpecs[k].tp >= (int)specs[mapTm[k]].p.size()) { error = "bad map"; return false; }
  for (int i : ord) if (i < 0 || i >= N) { error = "bad order"; return false; }

  std::map<std::string, std::unique_ptr<Mod>> old; for (auto& m : mods) old[m->id] = std::move(m);
  std::map<std::string, std::unique_ptr<Cab>> oldCab; for (auto& c : cables) oldCab[c->id] = std::move(c);
  std::vector<std::unique_ptr<Mod>> next;
  for (auto& sp : specs) {
    auto it = old.find(sp.id);
    bool same = it != old.end() && it->second->type == sp.type && (int)it->second->ins.size() == sp.nin && (int)it->second->outs.size() == sp.nout;
    std::unique_ptr<Mod> m;
    if (same) { m = std::move(it->second); old.erase(it); }
    else { m = std::make_unique<Mod>(); m->id = sp.id; m->type = sp.type; m->ins.resize(sp.nin); m->outs.resize(sp.nout); m->lastN = 0; }
    m->bypass = sp.bypass != 0; m->base = sp.p; m->maps.clear(); m->bus = sp.bus; m->cabIn.assign(sp.nin, {}); m->sampleSlot = sp.sample;
    IO& io = m->io;
    io.SR = SR; io.p = sp.p; io.con = sp.con; io.outCon = sp.outCon; io.members = sp.members; io.bypass = m->bypass; io.sample = sampleAt(sp.sample);
    if (!same) {
      io.names = sp.names; io.inNames = sp.inn; io.outNames = sp.outn; io.stIn = sp.stIn; io.stOut = sp.stOut; io.seed = sp.seed;
      io.ins = &m->ins; io.outs = &m->outs; io.bus = &tr; io.voices = voices; io.hasMapOut = false; for (double& v : io.mapOut) v = NAN;
      Factory f = factoryOf(sp.type);
      if (f) {
        CwModule* x = f(io); x->io = &m->io;
        // Rack 쪽 등록: 값·단자 이름(범위는 앱의 정의가 정본 — Rack 값 칸은 넓게 두고 io.p가 실제 값)
        x->config((int)sp.p.size(), sp.nin, sp.nout, 0);
        for (size_t i = 0; i < sp.p.size(); i++) { x->configParam((int)i, -1e30f, 1e30f, (float)sp.p[i], sp.names[i]); x->params[i].setValue((float)sp.p[i]); }
        for (int i = 0; i < sp.nin; i++) x->configInput(i, sp.inn[i]);
        for (int i = 0; i < sp.nout; i++) x->configOutput(i, sp.outn[i]);
        m->run.reset(x);
      } else m->run.reset();
    } else if (m->run) { for (size_t i = 0; i < sp.p.size() && i < m->run->params.size(); i++) m->run->params[i].setValue((float)sp.p[i]); }
    next.push_back(std::move(m));
  }
  mods = std::move(next);
  cables.clear();
  for (auto& c : newCab) { auto oc = oldCab.find(c->id); if (oc != oldCab.end()) std::memcpy(c->sl, oc->second->sl, sizeof c->sl); mods[c->tm]->cabIn[c->ti].push_back(c.get()); cables.push_back(std::move(c)); }
  for (size_t k = 0; k < mapSpecs.size(); k++) mods[mapTm[k]]->maps.push_back(mapSpecs[k]);
  order = ord;
  outMod = -1; for (int i = 0; i < N; i++) if (mods[i]->type == "out") { outMod = i; break; }
  error.clear();
  return true;
}

void Host::noteOn(int id, double pitch, double vel) {
  Voice* pick = nullptr; double best = -1;
  for (auto& v : voices) if (!v.on) { pick = &v; break; }
  if (!pick) for (auto& v : voices) if (!v.gate && v.age > best) { pick = &v; best = v.age; }
  if (!pick) for (auto& v : voices) if (v.age > best) { pick = &v; best = v.age; }
  if (!pick) return;
  for (auto& v : voices) v.age++;
  int slot = (int)(pick - voices); if (slot + 1 > hw) hw = slot + 1;
  pick->on = true; pick->id = id; pick->pitch = pitch; pick->vel = vel; pick->gate = true; pick->trig = true; pick->age = 0;
}
void Host::noteOff(int id) { for (auto& v : voices) if (v.on && v.id == id && v.gate) v.gate = false; }
void Host::stop() { for (auto& v : voices) { v.gate = false; v.on = false; v.trig = false; } }
int Host::active() const { int c = 0; for (auto& v : voices) if (v.on) c++; return c; }

void Host::fillBus(Sig& dst, int bus, int n) {
  if (bus == 5) {
    dst.n = 1; dst.st = false;
    for (int i = 0; i < n; i++) { double beat = tr.beat0 + i * tr.dBeat; dst.L[0][i] = (beat * 4) - std::floor(beat * 4) < 0.5 ? 10.f : 0.f; }
    return;
  }
  dst.n = busCh(); dst.st = false;
  for (int c = 0; c < dst.n; c++) {
    const Voice& v = voices[c];
    double val = bus == 1 ? (v.pitch - 60) / 12 : bus == 2 ? (v.gate ? 10 : 0) : bus == 3 ? v.vel * 10 : 0;
    if (bus == 4) { for (int i = 0; i < n; i++) dst.L[c][i] = 0; if (v.trig) dst.L[c][0] = 10; } else for (int i = 0; i < n; i++) dst.L[c][i] = (float)val;
  }
}

void Host::gather(Mod& m, int ii, int n) {
  Sig& dst = m.ins[ii]; auto& cabs = m.cabIn[ii];
  if (cabs.empty()) {
    if (m.bus[ii]) { fillBus(dst, m.bus[ii], n); return; }
    dst.n = 1; dst.st = false; for (int i = 0; i < n; i++) dst.L[0][i] = 0; return;
  }
  int ch = 1; bool st = false;
  for (Cab* c : cabs) { const Sig& s = mods[c->fm]->outs[c->fo]; if (s.n > ch) ch = s.n; if (s.st) st = true; }
  dst.n = ch; dst.st = st;
  for (int k = 0; k < ch; k++) { for (int i = 0; i < n; i++) dst.L[k][i] = 0; if (st) for (int i = 0; i < n; i++) dst.R[k][i] = 0; }
  for (Cab* c : cabs) {
    Mod& src = *mods[c->fm]; const Sig& s = src.outs[c->fo]; int sn = c->back ? std::min(n, src.lastN) : n;
    double a = c->atten, off = c->offset;
    double tau = c->slew > 0 ? c->slew * 0.333 * SR : 0;
    double kUp = tau > 0 ? 1 - std::exp(-1 / std::max(1.0, tau * (1 + std::max(0.0, c->shape) * 3) / (1 + std::max(0.0, -c->shape) * 3))) : 1;
    double kDn = tau > 0 ? 1 - std::exp(-1 / std::max(1.0, tau * (1 + std::max(0.0, -c->shape) * 3) / (1 + std::max(0.0, c->shape) * 3))) : 1;
    for (int k = 0; k < ch; k++) {
      int sk = s.n == 1 ? 0 : k;
      if (s.n > 1 && k >= s.n) continue;
      const float* sl = s.L[sk]; const float* sr = s.st ? s.R[sk] : sl; float* dl = dst.L[k]; float* dr = dst.R[k];
      double yl = c->sl[k * 2], yr = c->sl[k * 2 + 1];
      for (int i = 0; i < n; i++) {
        int j = i < sn ? i : sn - 1;
        double xl = j >= 0 ? sl[j] * a + off : off, xr = j >= 0 ? sr[j] * a + off : off;
        if (tau > 0) { yl += (xl - yl) * (xl > yl ? kUp : kDn); yr += (xr - yr) * (xr > yr ? kUp : kDn); xl = yl; xr = yr; }
        dl[i] = (float)(dl[i] + xl); if (st) dr[i] = (float)(dr[i] + xr);
      }
      c->sl[k * 2] = yl; c->sl[k * 2 + 1] = yr;
    }
  }
  if (!st) for (int k = 0; k < ch; k++) std::memcpy(dst.R[k], dst.L[k], sizeof(float) * n);
}

void Host::applyMaps(Mod& m) {
  for (size_t i = 0; i < m.io.p.size(); i++) m.io.p[i] = m.base[i];
  for (const MapE& e : m.maps) {
    Mod& q = *mods[e.q]; if (!q.io.hasMapOut) continue;
    double add = q.io.mapOut[e.slot]; if (!(add == add) || add == 0) continue;
    double v = m.io.p[e.tp], lo = e.lo, hi = e.hi;
    double u = e.log && lo > 0 ? std::log(v / lo) / std::log(hi / lo) : (v - lo) / (hi - lo);
    double x = clampd(u + add, 0, 1);
    double y = e.log && lo > 0 ? lo * std::pow(hi / lo, x) : lo + x * (hi - lo);
    if (e.isInt) y = jsround(y);
    m.io.p[e.tp] = y;
  }
}

void Host::process(float* outL, float* outR, int n) {
  for (int mi : order) {
    Mod& m = *mods[mi];
    for (int ii = 0; ii < (int)m.ins.size(); ii++) gather(m, ii, n);
    if (!m.maps.empty()) applyMaps(m);
    m.io.nv = busCh();
    if (m.run && !m.bypass) m.run->block(m.io, n);
    else {
      for (Sig& s : m.outs) { s.n = 1; s.st = false; for (int i = 0; i < n; i++) { s.L[0][i] = 0; s.R[0][i] = 0; } }
      if (m.run && m.bypass && !m.ins.empty() && !m.outs.empty()) { Sig& a = m.ins[0]; Sig& b = m.outs[0]; b.n = a.n; b.st = a.st; for (int k = 0; k < a.n; k++) { std::memcpy(b.L[k], a.L[k], sizeof(float) * n); std::memcpy(b.R[k], a.R[k], sizeof(float) * n); } }
    }
    m.lastN = n;
  }
  for (auto& v : voices) { v.trig = false; if (!v.gate && v.on) v.on = false; }
  Mod* om = outMod >= 0 ? mods[outMod].get() : nullptr;
  if (!om || om->bypass) { for (int i = 0; i < n; i++) { outL[i] = 0; outR[i] = 0; } }
  else {
    const Sig& s = om->ins[0]; double lvl = om->io.p.empty() ? 1 : om->io.p[0];
    for (int i = 0; i < n; i++) { double l = 0, rr = 0; for (int k = 0; k < s.n; k++) { l += s.L[k][i]; rr += s.R[k][i]; } outL[i] = (float)((l / 5) * lvl); outR[i] = (float)((rr / 5) * lvl); }
  }
  if (probeOn && probeM >= 0 && probeM < (int)mods.size()) {
    Mod& pm = *mods[probeM]; const std::vector<Sig>& side = probeSide ? pm.outs : pm.ins;
    if (probePort >= 0 && probePort < (int)side.size()) { const Sig& s = side[probePort]; for (int i = 0; i < n; i++) { double v = 0; for (int k = 0; k < s.n; k++) v += s.L[k][i]; probeBuf[probeW] = (float)v; probeW = (probeW + 1) % 1024; } }
  }
}

void Host::setProbe(bool on, int m, int side, int port) { probeOn = on; probeM = m; probeSide = side; probePort = port; std::memset(probeBuf, 0, sizeof probeBuf); probeW = 0; }
void Host::readProbe(float* dst) const { for (int i = 0; i < 1024; i++) dst[i] = probeBuf[(probeW + i) % 1024]; }
double Host::paramOf(int mi, int pi) const { if (mi < 0 || mi >= (int)mods.size() || pi < 0 || pi >= (int)mods[mi]->io.p.size()) return NAN; return mods[mi]->io.p[pi]; }
void Host::refreshSample(int slot) { Sample* s = sampleAt(slot); for (auto& m : mods) if (m->sampleSlot == slot) m->io.sample = s; }

}  // namespace cwrack
