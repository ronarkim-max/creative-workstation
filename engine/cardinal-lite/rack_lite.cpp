// CARDINAL-LITE-01: Rack Module/ParamQuantity/minBlep/random의 최소 구현(GUI·Engine·json 없이).
// Module::config/processBypass는 Rack src/engine/Module.cpp와 같은 뜻, ParamQuantity는 값 경로만(스무딩 없음 — Engine 스무딩은 호스트 몫).
// minBlepImpulse는 Rack src/dsp/minblep.cpp와 같은 알고리즘이고 FFT만 pffft 대신 배정밀도 직접 DFT(pffft 의존성이 이 환경에서 안 받아짐) — 수치는 float 반올림 차이만.
#include "rack_lite.hpp"
#include <complex>
#include <cstring>
#include <dsp/window.hpp>
namespace rack {
std::string Quantity::getString() { return getLabel(); }
float Quantity::getDisplayValue() { return getValue(); }
void Quantity::setDisplayValue(float v) { setValue(v); }
int Quantity::getDisplayPrecision() { return 5; }
std::string Quantity::getDisplayValueString() { return std::to_string(getDisplayValue()); }
void Quantity::setDisplayValueString(std::string) {}
void Quantity::reset() { setValue(getDefaultValue()); }
void Quantity::randomize() {}
namespace random {
static Xoroshiro128Plus rng;  // 고정 씨앗(같은 패치·같은 입력 → 같은 소리)
Xoroshiro128Plus& local() { return rng; }
void seed(uint64_t a, uint64_t b) { rng.seed(a, b); }
}
namespace engine {
Module::Module() { internal = nullptr; }
Module::~Module() {
  for (auto* q : paramQuantities) delete q;
  for (auto* p : inputInfos) delete p;
  for (auto* p : outputInfos) delete p;
  for (auto* l : lightInfos) delete l;
}
void Module::config(int np, int ni, int no, int nl) {
  params.resize(np); inputs.resize(ni); outputs.resize(no); lights.resize(nl);
  paramQuantities.resize(np); for (int i = 0; i < np; i++) configParam(i, 0.f, 1.f, 0.f);
  inputInfos.resize(ni); for (int i = 0; i < ni; i++) configInput(i);
  outputInfos.resize(no); for (int i = 0; i < no; i++) configOutput(i);
  lightInfos.resize(nl);
}
void Module::processBypass(const ProcessArgs&) {
  for (BypassRoute& r : bypassRoutes) { Input& in = inputs[r.inputId]; Output& out = outputs[r.outputId]; int ch = in.getChannels(); for (int c = 0; c < ch; c++) out.setVoltage(in.getVoltage(c), c); out.setChannels(ch); }
}
json_t* Module::toJson() { return nullptr; }
void Module::fromJson(json_t*) {}
json_t* Module::paramsToJson() { return nullptr; }
void Module::paramsFromJson(json_t*) {}
void Module::onReset(const ResetEvent&) { for (int i = 0; i < (int)params.size(); i++) if (paramQuantities[i]) paramQuantities[i]->reset(); }
void Module::onRandomize(const RandomizeEvent&) {}
Param* ParamQuantity::getParam() { return module && paramId >= 0 && paramId < (int)module->params.size() ? &module->params[paramId] : nullptr; }
void ParamQuantity::setValue(float v) { if (auto* p = getParam()) p->setValue(math::clamp(v, getMinValue(), getMaxValue())); }
float ParamQuantity::getValue() { auto* p = getParam(); return p ? p->getValue() : 0.f; }
void ParamQuantity::setImmediateValue(float v) { setValue(v); }
float ParamQuantity::getImmediateValue() { return getValue(); }
float ParamQuantity::getMinValue() { return minValue; }
float ParamQuantity::getMaxValue() { return maxValue; }
float ParamQuantity::getDefaultValue() { return defaultValue; }
float ParamQuantity::getDisplayValue() { return getValue(); }
void ParamQuantity::setDisplayValue(float v) { setValue(v); }
std::string ParamQuantity::getDisplayValueString() { return std::to_string(getValue()); }
void ParamQuantity::setDisplayValueString(std::string) {}
int ParamQuantity::getDisplayPrecision() { return displayPrecision; }
std::string ParamQuantity::getLabel() { return name; }
std::string ParamQuantity::getUnit() { return unit; }
void ParamQuantity::reset() { setValue(getDefaultValue()); }
void ParamQuantity::randomize() {}
std::string ParamQuantity::getDescription() { return description; }
json_t* ParamQuantity::toJson() { return nullptr; }
void ParamQuantity::fromJson(json_t*) {}
std::string SwitchQuantity::getDisplayValueString() { return std::to_string(getValue()); }
void SwitchQuantity::setDisplayValueString(std::string) {}
std::string PortInfo::getName() { return name; }
std::string PortInfo::getDescription() { return description; }
std::string LightInfo::getName() { return name; }
std::string LightInfo::getDescription() { return description; }
}
namespace dsp {
// pffft 순서 실수 FFT 형식: out[0]=DC, out[1]=나이퀴스트, 그 뒤 (re,im) k=1..n/2-1 · 역변환은 정규화 안 함
static void rfftOrdered(const float* in, float* out, int n) {
  for (int k = 0; k <= n / 2; k++) { std::complex<double> s = 0; for (int t = 0; t < n; t++) s += (double)in[t] * std::polar(1.0, -2 * M_PI * (double)k * t / n);
    if (k == 0) out[0] = (float)s.real(); else if (k == n / 2) out[1] = (float)s.real(); else { out[2 * k] = (float)s.real(); out[2 * k + 1] = (float)s.imag(); } }
}
static void irfftOrdered(const float* in, float* out, int n) {
  for (int t = 0; t < n; t++) { double s = in[0] + in[1] * ((t % 2) ? -1.0 : 1.0);
    for (int k = 1; k < n / 2; k++) { std::complex<double> X(in[2 * k], in[2 * k + 1]); s += 2.0 * (X * std::polar(1.0, 2 * M_PI * (double)k * t / n)).real(); }
    out[t] = (float)s; }
}
void minBlepImpulse(int z, int o, float* output) {
  int n = 2 * z * o; float* x = new float[n];
  for (int i = 0; i < n; i++) { float p = math::rescale((float)i, 0.f, (float)(n - 1), (float)-z, (float)z); x[i] = sinc(p); }
  blackmanHarrisWindow(x, n);
  float* fx = new float[2 * n]; std::memset(fx, 0, sizeof(float) * 2 * n);
  rfftOrdered(x, fx, n);
  fx[0] = std::log(std::fabs(fx[0]));
  for (int i = 1; i < n; i++) { fx[2 * i] = std::log(std::hypot(fx[2 * i], fx[2 * i + 1])); fx[2 * i + 1] = 0.f; }
  fx[1] = std::log(std::fabs(fx[1]));
  for (int i = 0; i < 2 * n; i++) fx[i] = std::fmax(-30.f, fx[i]);
  irfftOrdered(fx, x, n); for (int i = 0; i < n; i++) x[i] /= n;
  for (int i = 1; i < n / 2; i++) x[i] *= 2.f;
  for (int i = (n + 1) / 2; i < n; i++) x[i] = 0.f;
  rfftOrdered(x, fx, n);
  fx[0] = std::exp(fx[0]);
  for (int i = 1; i < n; i++) { float re = std::exp(fx[2 * i]); float im = fx[2 * i + 1]; fx[2 * i] = re * std::cos(im); fx[2 * i + 1] = re * std::sin(im); }
  fx[1] = std::exp(fx[1]);
  irfftOrdered(fx, x, n); for (int i = 0; i < n; i++) x[i] /= n;
  float total = 0.f; for (int i = 0; i < n; i++) { total += x[i]; x[i] = total; }
  float norm = 1.f / x[n - 1]; for (int i = 0; i < n; i++) x[i] *= norm;
  std::memcpy(output, x, n * sizeof(float)); delete[] x; delete[] fx;
}
}
}
#include <cstdarg>
namespace rack { namespace string {
std::string f(const char* format, ...) { va_list a; va_start(a, format); char buf[512]; vsnprintf(buf, sizeof buf, format, a); va_end(a); return buf; }
} }
