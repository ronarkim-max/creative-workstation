// CARDINAL-RACK-01(사용자 11-19 22:12 "우리가 만들어뒀던 모듈이 완전히 카디널 기반으로 만들어져야 돼"):
// 우리 랙 모듈 36종을 Rack 엔진(rack::engine::Module) 위의 모듈로 다시 만든 것의 공통 머리.
// 모듈 하나 = CwModule(rack::engine::Module을 이음 — configParam/configInput/configOutput으로 값·단자 이름·범위를 Rack 쪽에 등록).
// 소리 계산은 app/src/worklets/rack/*.ts(예전 JS 커널)의 식을 그대로 C++로 옮긴 것 — 같은 입력 → 같은 수(배정밀도 계산, 단자 신호는 float).
// 신호 모양은 예전 커널과 같다: 단자마다 채널 n(폴리 보이스, 최대 8) × 왼·오, 모노 신호는 R = L. 전압 그대로(오디오 ±5V, 피치 1V/옥, 게이트 10V).
// GPL-3.0-or-later(Rack 엔진 머리와 함께 빌드 — 요청표 65 라이선스 게이트).
#pragma once
#include "rack_lite.hpp"
#include <cmath>
#include <cstdint>
#include <cstring>
#include <map>
#include <memory>
#include <string>
#include <vector>

namespace cwrack {

constexpr int MAXCH = 8;
constexpr int MAXN = 512; // 한 번에 처리하는 구간 길이 최대(실시간 128 · WAV 묶음도 이 안 — 넘으면 호스트가 나눔)
constexpr double TAU = M_PI * 2;

struct Sig {
  int n = 1; bool st = false;
  float L[MAXCH][MAXN]; float R[MAXCH][MAXN];
  Sig() { std::memset(L, 0, sizeof L); std::memset(R, 0, sizeof R); }
  void fillL(int c, float v, int n0) { for (int i = 0; i < n0; i++) L[c][i] = v; }
  void copyLR(int c, int n0) { std::memcpy(R[c], L[c], sizeof(float) * n0); }
};

struct Voice { bool on = false; int id = -1; double pitch = 60, vel = 1; bool gate = false, trig = false; double age = 0; };
struct Bus { double beat0 = 0, dBeat = 0, bpm = 120, frame0 = 0; };
struct Sample { int len = 0; double rate = 48000; int nch = 0; std::vector<float> ch[2]; };

// ---- JS 뜻 그대로의 작은 도구(예전 커널 K) ----
inline double clampd(double x, double lo, double hi) { return x < lo ? lo : x > hi ? hi : x; } // NaN은 그대로(JS와 같음)
inline double jsround(double x) { return std::floor(x + 0.5); } // Math.round
inline uint32_t toU32(double x) { if (!std::isfinite(x)) return 0; double t = std::trunc(x); double m = std::fmod(t, 4294967296.0); if (m < 0) m += 4294967296.0; return (uint32_t)m; }
inline int32_t toI32(double x) { return (int32_t)toU32(x); }
inline double blep(double t, double dt) { if (t < dt) { double x = t / dt; return x + x - x * x - 1; } if (t > 1 - dt) { double x = (t - 1) / dt; return x * x + x + x + 1; } return 0; }
inline double g4(double x) { return x < 1 ? 0.5 - (2 * x) / 3 + (x * x * x) / 3 - (x * x * x * x) / 8 : ((2 - x) * (2 - x) * (2 - x) * (2 - x)) / 24; }
inline double h4(double x) { if (x < 1) { double x2 = x * x; return 7.0 / 30 - x / 2 + x2 / 3 - (x2 * x2) / 12 + (x2 * x2 * x) / 40; } double u = 2 - x; return (u * u * u * u * u) / 120; }
inline double blep4(double t, double dt) { double r = 0, w = dt + dt; if (t < w) r -= 2 * g4(t / dt); if (t > 1 - w) r += 2 * g4((1 - t) / dt); return r; }
inline double blamp(double t, double dt) { double r = 0, w = dt + dt; if (t < w) r += h4(t / dt); if (t > 1 - w) r += h4((1 - t) / dt); return r; }
/** K.seeded: xorshift32 — JS (x ^= x << 13 …) >>> 0 / 2^32 와 비트까지 같음 */
struct Rng { uint32_t x; explicit Rng(uint32_t s = 0) : x(s ? s : 0x9e3779b9u) {} double operator()() { x ^= x << 13; x ^= x >> 17; x ^= x << 5; return (double)x / 4294967296.0; } };

/** 모듈 하나가 보는 것(예전 커널 io와 같은 칸) */
struct IO {
  double SR = 48000;
  std::vector<double> p; std::vector<std::string> names;
  std::vector<Sig>* ins = nullptr; std::vector<Sig>* outs = nullptr;
  std::vector<uint8_t> con, outCon, stIn, stOut;
  std::vector<std::string> inNames, outNames;
  int members = 0; bool bypass = false; uint32_t seed = 0;
  const Bus* bus = nullptr; Voice* voices = nullptr; int nv = 1;
  Sample* sample = nullptr;
  double mapOut[16]; bool hasMapOut = false; int latency = 0;
  /** io.ix[이름] — 없으면 −1(JS undefined) */
  int ix(const std::string& n) const { for (size_t i = 0; i < names.size(); i++) if (names[i] == n) return (int)i; return -1; }
  int inIx(const std::string& n) const { for (size_t i = 0; i < inNames.size(); i++) if (inNames[i] == n) return (int)i; return -1; }
  int outIx(const std::string& n) const { for (size_t i = 0; i < outNames.size(); i++) if (outNames[i] == n) return (int)i; return -1; }
  Sig& in(int i) { return (*ins)[i]; }
  Sig& out(int i) { return (*outs)[i]; }
  double P(int i) const { return i >= 0 && i < (int)p.size() ? p[i] : NAN; }
};

/**
 * 우리 랙 모듈 = Rack Module. 값·단자는 Rack 쪽에도 같은 이름·범위로 등록(configParam 등) — 패치 파일(.vcv 모양)과 화면이 Rack 모듈 정보를 읽는다.
 * 소리는 block(io, n): 예전 커널의 process(io, n)과 같은 차례. Rack의 process(args)는 한 프레임 = block(io, 1)(호스트 밖에서 단독으로 돌릴 때).
 */
struct CwModule : rack::engine::Module {
  IO* io = nullptr;
  virtual void block(IO& io2, int n) = 0;
  void process(const ProcessArgs&) override { if (io) block(*io, 1); }
};

using Factory = CwModule* (*)(IO& io);
/** 종류 이름 → 만들기(cw_registry.cpp) */
Factory factoryOf(const std::string& type);
std::vector<std::string> typeNames();

}  // namespace cwrack
