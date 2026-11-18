// CARDINAL-WASM-01: 네이티브 호스트(host.cpp)와 앱 안 wasm(wasm_api.cpp)이 같이 쓰는 엔진 한 벌.
// 한 프레임 차례 = Rack src/engine/Engine.cpp와 같은 뜻(케이블 → 모듈). 블록 크기는 호출 묶음일 뿐 — 실시간 = WAV.
// GPL-3.0-or-later(Rack·Fundamental과 함께 빌드). 앱 LICENSE 변경은 요청표 65(main 병합 전 사용자·변호사 확인).
#pragma once
#include "rack_lite.hpp"
#include <cstdint>
#include <map>
#include <sstream>
#include <string>
#include <tuple>
#include <vector>
#include <functional>
namespace rack { namespace random { void seed(uint64_t, uint64_t); } }
#define CL_M(X) rack::engine::Module* make_##X();
CL_M(VCO) CL_M(VCF) CL_M(VCA) CL_M(ADSR) CL_M(LFO) CL_M(Mixer)
#undef CL_M

namespace cardinal_lite {

struct SeqModule : Module { // 우리 시퀀서 자리(0번): 출력 0 = 게이트(V), 1 = V/oct — Cardinal Host CV/MIDI 자리
  std::vector<std::tuple<int64_t, float, float>> ev; size_t at = 0; float gate = 0, voct = 0;
  SeqModule() { config(0, 0, 2, 0); }
  void process(const ProcessArgs& a) override { while (at < ev.size() && std::get<0>(ev[at]) <= a.frame) { gate = std::get<1>(ev[at]); voct = std::get<2>(ev[at]); at++; } outputs[0].setVoltage(gate); outputs[1].setVoltage(voct); }
};
struct CableR { Module* om; int oo; Module* im; int ii; };
inline void cableStep(const CableR& c) { // Rack Cable_step과 같은 뜻
  Output* o = &c.om->outputs[c.oo]; Input* in = &c.im->inputs[c.ii]; int ch = o->channels;
  for (int k = 0; k < ch; k++) { float v = o->voltages[k]; if (!std::isfinite(v)) v = 0.f; in->voltages[k] = v; }
  for (int k = ch; k < in->channels; k++) in->voltages[k] = 0.f; in->channels = ch;
}

/** 패치 글(한 줄 한 명령): rate R · module ID MODEL · param ID I V · cable OM OO IM II · seq FRAME GATE VOCT · out ID O · frames N · block B · seed A B */
struct Engine {
  std::map<int64_t, Module*> mods; std::vector<Module*> order; std::vector<CableR> cables; SeqModule* seq = nullptr;
  float rate = 48000; int64_t frames = 48000; int block = 128; int64_t outMod = -1; int outId = 0; uint64_t sa = 1, sb = 2;
  int64_t frame = 0; std::string error; bool ready = false;
  ~Engine() { for (Module* m : order) delete m; }
  static Module* make(const std::string& m) {
    if (m == "VCO") return make_VCO(); if (m == "VCF") return make_VCF(); if (m == "VCA") return make_VCA();
    if (m == "ADSR") return make_ADSR(); if (m == "LFO") return make_LFO(); if (m == "Mixer") return make_Mixer();
    return nullptr;
  }
  /** 패치를 읽는다(실패 = false · error에 이유). 같은 패치 → 같은 소리(고정 씨앗). */
  bool load(const std::string& text) {
    seq = new SeqModule(); mods[0] = seq; order.push_back(seq);
    std::istringstream all(text); std::string line;
    while (std::getline(all, line)) { std::istringstream s(line); std::string cmd; s >> cmd;
      if (cmd.empty() || cmd[0] == '#') continue;
      if (cmd == "rate") s >> rate;
      else if (cmd == "module") { int64_t id; std::string m; s >> id >> m; Module* x = make(m); if (!x) { error = "unknown model " + m; return false; } if (id <= 0 || mods.count(id)) { delete x; error = "bad module id"; return false; } x->id = id; mods[id] = x; order.push_back(x); }
      else if (cmd == "param") { int64_t id; int i; float v; s >> id >> i >> v; if (!mods.count(id) || i < 0 || i >= (int)mods[id]->params.size()) { error = "bad param"; return false; } mods[id]->params[i].setValue(v); }
      else if (cmd == "cable") { int64_t om, im; int oo, ii; s >> om >> oo >> im >> ii; if (!mods.count(om) || !mods.count(im) || oo < 0 || oo >= (int)mods[om]->outputs.size() || ii < 0 || ii >= (int)mods[im]->inputs.size()) { error = "bad cable"; return false; } cables.push_back({mods[om], oo, mods[im], ii}); }
      else if (cmd == "seq") { int64_t fr; float g, v; s >> fr >> g >> v; seq->ev.emplace_back(fr, g, v); }
      else if (cmd == "out") s >> outMod >> outId;
      else if (cmd == "frames") s >> frames;
      else if (cmd == "block") s >> block;
      else if (cmd == "seed") s >> sa >> sb;
      else { error = "unknown command " + cmd; return false; } }
    if (!mods.count(outMod) || outId < 0 || outId >= (int)mods[outMod]->outputs.size()) { error = "bad out"; return false; }
    rack::random::seed(sa, sb);
    // 연결된 단자 표시 — Rack Engine_updateConnected와 같은 뜻. 잡는 출력(out)도 소리 출력 모듈에 꽂힌 것으로 본다.
    auto setConnected = [](Port& p) { if (p.channels == 0) p.channels = 1; };
    for (auto& c : cables) { setConnected(c.im->inputs[c.ii]); setConnected(c.om->outputs[c.oo]); }
    setConnected(mods[outMod]->outputs[outId]);
    Module::SampleRateChangeEvent sre; sre.sampleRate = rate; sre.sampleTime = 1.f / rate; for (Module* m : order) m->onSampleRateChange(sre);
    ready = true; return true;
  }
  /** 실행 중 시퀀서 사건 더하기(프레임 순서대로 — 지난 프레임은 다음 프레임에 바로 적용) */
  void note(int64_t fr, float gate, float voct) { auto& e = seq->ev; auto it = e.end(); while (it != e.begin() && std::get<0>(*(it - 1)) > fr) --it; size_t pos = it - e.begin(); if (pos < seq->at) pos = seq->at; e.insert(e.begin() + pos, {fr, gate, voct}); }
  bool setParam(int64_t id, int i, float v) { if (!mods.count(id) || i < 0 || i >= (int)mods[id]->params.size()) return false; mods[id]->params[i].setValue(v); return true; }
  /** n 프레임 그림(±5V → ±1). 블록 크기와 상관없이 프레임마다 같은 일. */
  void render(float* out, int n) {
    Module::ProcessArgs a; a.sampleRate = rate; a.sampleTime = 1.f / rate; Module* om = mods[outMod];
    for (int k = 0; k < n; k++, frame++) { for (auto& c : cables) cableStep(c); a.frame = frame; for (Module* m : order) m->process(a); out[k] = om->outputs[outId].getVoltage() / 5.f; }
  }
};

}  // namespace cardinal_lite
