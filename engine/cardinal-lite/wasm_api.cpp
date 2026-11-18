// CARDINAL-WASM-01: 앱 AudioWorklet이 부르는 C 함수들 — 네이티브 host.cpp와 같은 lite_engine.hpp를 씀(같은 코드 = 같은 소리).
// 메모리: 패치 글은 cl_buf()에 써서 cl_load(len), 소리는 cl_render(n)이 cl_out()에 씀(최대 CL_MAX 프레임).
#include "lite_engine.hpp"
#define CL_EXPORT(name) __attribute__((export_name(#name)))
static const int CL_MAX = 8192;
static cardinal_lite::Engine* eng = nullptr;
static char text[1 << 16];
static float outbuf[CL_MAX];
static char err[256];
extern "C" {
CL_EXPORT(cl_buf) char* cl_buf() { return text; }
CL_EXPORT(cl_buf_size) int cl_buf_size() { return (int)sizeof text; }
CL_EXPORT(cl_out) float* cl_out() { return outbuf; }
CL_EXPORT(cl_max) int cl_max() { return CL_MAX; }
CL_EXPORT(cl_error) const char* cl_error() { return err; }
/** 새 패치(지난 엔진은 버림). 1 = 됨, 0 = 실패(cl_error) */
CL_EXPORT(cl_load) int cl_load(int len) {
  delete eng; eng = new cardinal_lite::Engine(); err[0] = 0;
  if (len < 0 || len >= (int)sizeof text) { snprintf(err, sizeof err, "patch too long"); return 0; }
  if (!eng->load(std::string(text, len))) { snprintf(err, sizeof err, "%s", eng->error.c_str()); delete eng; eng = nullptr; return 0; }
  return 1;
}
CL_EXPORT(cl_note) int cl_note(double frame, float gate, float voct) { if (!eng) return 0; eng->note((int64_t)frame, gate, voct); return 1; }
CL_EXPORT(cl_param) int cl_param(int id, int i, float v) { return eng && eng->setParam(id, i, v) ? 1 : 0; }
CL_EXPORT(cl_render) int cl_render(int n) { if (!eng || n < 0 || n > CL_MAX) return 0; eng->render(outbuf, n); return n; }
CL_EXPORT(cl_frame) double cl_frame() { return eng ? (double)eng->frame : -1; }
CL_EXPORT(cl_rate) float cl_rate() { return eng ? eng->rate : 0; }
}
