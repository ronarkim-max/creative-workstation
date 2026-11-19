// CARDINAL-RACK-01 랙 호스트: 트랙 하나의 랙(모듈·케이블·qmap·실행 순서)을 Rack 엔진 모듈(CwModule = rack::engine::Module)로 돌린다.
// 예전 JS 실행기(app/src/worklets/rack-dsp.ts)와 같은 뜻: 케이블 → 입력(합산·감쇠·오프셋·slew) · 버스(노트·클록) · 실행 순서 · 되먹임(한 구간 늦게) · 스코프 · 보이스.
// 실시간(앱 처리기)과 WAV가 같은 wasm·같은 코드 → 같은 소리. GPL-3.0-or-later(요청표 65 라이선스 게이트).
#pragma once
#include "cw_rack.hpp"

namespace cwrack {

struct Cab { std::string id; int fm = 0, fo = 0, tm = 0, ti = 0; double atten = 1, offset = 0, slew = 0, shape = 0; bool back = false; double sl[MAXCH * 2] = {}; };
struct MapE { int q, slot, tp; double lo, hi; bool log, isInt; };
struct Mod {
  std::string id, type; bool bypass = false;
  std::vector<double> base; std::vector<MapE> maps;
  std::vector<Sig> ins, outs; std::vector<std::vector<Cab*>> cabIn; std::vector<int> bus;
  std::unique_ptr<CwModule> run; IO io; int lastN = 0; int sampleSlot = -1;
};

struct Host {
  double SR = 48000;
  int hw = 0; std::vector<std::unique_ptr<Mod>> mods; std::vector<int> order; std::vector<std::unique_ptr<Cab>> cables;
  Voice voices[MAXCH]; int outMod = -1;
  bool probeOn = false; int probeM = 0, probeSide = 0, probePort = 0; float probeBuf[1024] = {}; int probeW = 0;
  std::map<int, Sample> samples; std::string error;
  Bus tr;
  /** 그래프 글을 읽어 다시 짓는다(같은 ID·종류·단자 수의 모듈은 상태를 이어 씀). 실패 = false · error */
  bool build(const std::string& text);
  void noteOn(int id, double pitch, double vel);
  void noteOff(int id);
  void stop();
  /** n 프레임(≤ MAXN)을 outL/outR에 덮어씀 */
  void process(float* outL, float* outR, int n);
  int active() const;
  void setProbe(bool on, int m, int side, int port);
  void readProbe(float* dst) const;
  double paramOf(int mi, int pi) const;
  Sample* sampleAt(int slot) { auto it = samples.find(slot); return it == samples.end() ? nullptr : &it->second; }
  void refreshSample(int slot);
 private:
  int busCh() const { return hw > 0 ? hw : 1; }
  void fillBus(Sig& dst, int bus, int n);
  void gather(Mod& m, int ii, int n);
  void applyMaps(Mod& m);
};

}  // namespace cwrack
