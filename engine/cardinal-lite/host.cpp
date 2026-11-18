// CARDINAL-LITE-01 호스트: Rack 엔진과 같은 한 프레임 차례(케이블 → 모듈)로 패치를 돌림.
// 실시간과 WAV가 같은 코드: 블록 크기는 호출 묶음일 뿐(프레임마다 같은 일) — block 값을 바꿔도 결과가 같아야 한다(시험).
// 패치 글(한 줄 한 명령): rate R · module ID MODEL · param ID I V · cable OM OO IM II · seq FRAME GATE VOCT · out ID O · frames N · block B · seed A B
#include "rack_lite.hpp"
#include <cstdio>
#include <cstdint>
#include <fstream>
#include <map>
#include <sstream>
#include <functional>
namespace rack { namespace random { void seed(uint64_t, uint64_t); } }
#define M(X) rack::engine::Module* make_##X();
M(VCO) M(VCF) M(VCA) M(ADSR) M(LFO) M(Mixer)
struct SeqModule : Module { // 우리 시퀀서 자리(0번): 출력 0 = 게이트(V), 1 = V/oct — Cardinal Host CV/MIDI 자리
  std::vector<std::tuple<int64_t, float, float>> ev; size_t at = 0; float gate = 0, voct = 0;
  SeqModule() { config(0, 0, 2, 0); }
  void process(const ProcessArgs& a) override { while (at < ev.size() && std::get<0>(ev[at]) <= a.frame) { gate = std::get<1>(ev[at]); voct = std::get<2>(ev[at]); at++; } outputs[0].setVoltage(gate); outputs[1].setVoltage(voct); }
};
struct CableR { Module* om; int oo; Module* im; int ii; };
static void cableStep(const CableR& c) { // Rack src/engine/Engine.cpp Cable_step과 같은 뜻
  Output* o = &c.om->outputs[c.oo]; Input* in = &c.im->inputs[c.ii]; int ch = o->channels;
  for (int k = 0; k < ch; k++) { float v = o->voltages[k]; if (!std::isfinite(v)) v = 0.f; in->voltages[k] = v; }
  for (int k = ch; k < in->channels; k++) in->voltages[k] = 0.f; in->channels = ch;
}
int main(int argc, char** argv) {
  if (argc < 3) { fprintf(stderr, "usage: host patch.txt out.wav [block]\n"); return 2; }
  std::map<std::string, std::function<Module*()>> models = { {"VCO", make_VCO}, {"VCF", make_VCF}, {"VCA", make_VCA}, {"ADSR", make_ADSR}, {"LFO", make_LFO}, {"Mixer", make_Mixer} };
  std::map<int64_t, Module*> mods; std::vector<Module*> order; std::vector<CableR> cables;
  auto* seq = new SeqModule(); mods[0] = seq; order.push_back(seq);
  float rate = 48000; int64_t frames = 48000; int block = argc > 3 ? atoi(argv[3]) : 128; int64_t outMod = -1; int outId = 0; uint64_t sa = 1, sb = 2;
  std::ifstream f(argv[1]); std::string line;
  while (std::getline(f, line)) { std::istringstream s(line); std::string cmd; s >> cmd;
    if (cmd == "rate") s >> rate;
    else if (cmd == "module") { int64_t id; std::string m; s >> id >> m; if (!models.count(m)) { fprintf(stderr, "unknown model %s\n", m.c_str()); return 3; } Module* x = models[m](); x->id = id; mods[id] = x; order.push_back(x); }
    else if (cmd == "param") { int64_t id; int i; float v; s >> id >> i >> v; mods.at(id)->params.at(i).setValue(v); }
    else if (cmd == "cable") { int64_t om, im; int oo, ii; s >> om >> oo >> im >> ii; cables.push_back({mods.at(om), oo, mods.at(im), ii}); }
    else if (cmd == "seq") { int64_t fr; float g, v; s >> fr >> g >> v; seq->ev.emplace_back(fr, g, v); }
    else if (cmd == "out") s >> outMod >> outId;
    else if (cmd == "frames") s >> frames;
    else if (cmd == "block" && argc <= 3) s >> block;
    else if (cmd == "seed") s >> sa >> sb; }
  rack::random::seed(sa, sb);
  // 연결된 단자 표시 — Rack Engine_updateConnected/Port_setConnected와 같은 뜻(입력·출력 모두 channels 0 → 1). 잡는 출력(out)도 소리 출력 모듈에 꽂힌 것으로 본다.
  auto setConnected = [](Port& p) { if (p.channels == 0) p.channels = 1; };
  for (auto& c : cables) { setConnected(c.im->inputs[c.ii]); setConnected(c.om->outputs[c.oo]); }
  if (mods.count(outMod)) setConnected(mods.at(outMod)->outputs.at(outId));
  Module::SampleRateChangeEvent sre; sre.sampleRate = rate; sre.sampleTime = 1.f / rate; for (Module* m : order) m->onSampleRateChange(sre);
  std::vector<float> out(frames); Module::ProcessArgs a; a.sampleRate = rate; a.sampleTime = 1.f / rate;
  Module* om = mods.at(outMod); int64_t fr = 0;
  while (fr < frames) { int64_t end = std::min<int64_t>(frames, fr + block);
    for (; fr < end; fr++) { for (auto& c : cables) cableStep(c); a.frame = fr; for (Module* m : order) m->process(a); out[fr] = om->outputs[outId].getVoltage(); } }
  // 32비트 float WAV(소리 단위: Rack 전압 ±5V → ±1로 나눠 씀)
  FILE* w = fopen(argv[2], "wb"); uint32_t n = frames, bytes = n * 4, sr = (uint32_t)rate; uint16_t fmt = 3, ch = 1, bps = 32, ba = 4; uint32_t br = sr * 4, sz = 36 + bytes, fsz = 16;
  fwrite("RIFF", 1, 4, w); fwrite(&sz, 4, 1, w); fwrite("WAVEfmt ", 1, 8, w); fwrite(&fsz, 4, 1, w); fwrite(&fmt, 2, 1, w); fwrite(&ch, 2, 1, w); fwrite(&sr, 4, 1, w); fwrite(&br, 4, 1, w); fwrite(&ba, 2, 1, w); fwrite(&bps, 2, 1, w); fwrite("data", 1, 4, w); fwrite(&bytes, 4, 1, w);
  double sum = 0, peak = 0; uint64_t h = 1469598103934665603ULL;
  for (auto v : out) { float s = v / 5.f; fwrite(&s, 4, 1, w); sum += s * s; peak = std::max(peak, (double)std::fabs(s)); uint32_t b; memcpy(&b, &s, 4); for (int k = 0; k < 4; k++) { h ^= (b >> (8 * k)) & 0xff; h *= 1099511628211ULL; } }
  fclose(w);
  printf("{\"frames\":%lld,\"block\":%d,\"rms\":%.6f,\"peak\":%.6f,\"fnv1a\":\"%016llx\"}\n", (long long)frames, block, std::sqrt(sum / frames), peak, (unsigned long long)h);
}
