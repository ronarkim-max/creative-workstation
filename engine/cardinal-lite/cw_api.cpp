// CARDINAL-RACK-01: 앱이 부르는 랙 호스트 함수(cr_*) — cl_*(카디널 패치 엔진)와 같은 wasm(cardinal-lite.wasm)에 들어간다.
// wasm 인스턴스 하나 = 랙 하나(트랙 하나). 그래프 글은 cr_buf()에 써서 cr_build(len, rate). 소리는 cr_process가 cr_out_l/r에 씀(최대 CR_MAX).
// 구간이 MAXN(512)보다 길면 512씩 나눠 돈다(박자·프레임은 나눈 만큼 앞으로) — 실시간·WAV 기본은 128이라 나누지 않음(ASSUMPTION CARDINAL-RACK-SPLIT).
#include "cw_host.hpp"
#include <cstdio>
#ifdef __wasm__
#define CR_EXPORT(name) __attribute__((export_name(#name)))
#else
#define CR_EXPORT(name)
#endif
static const int CR_MAX = 8192;
static cwrack::Host* host = nullptr;
static char rtext[1 << 20];
static float outL[CR_MAX], outR[CR_MAX], probe[1024];
static char rerr[256];
extern "C" {
CR_EXPORT(cr_buf) char* cr_buf() { return rtext; }
CR_EXPORT(cr_buf_size) int cr_buf_size() { return (int)sizeof rtext; }
CR_EXPORT(cr_out_l) float* cr_out_l() { return outL; }
CR_EXPORT(cr_out_r) float* cr_out_r() { return outR; }
CR_EXPORT(cr_probe) float* cr_probe() { return probe; }
CR_EXPORT(cr_max) int cr_max() { return CR_MAX; }
CR_EXPORT(cr_error) const char* cr_error() { return rerr; }
/** 그래프를 (다시) 짓는다 — 같은 ID·종류·단자 수의 모듈은 소리 상태를 이어 씀. 1 = 됨, 0 = 실패(cr_error, 지난 랙은 그대로) */
CR_EXPORT(cr_build) int cr_build(int len, double rate) {
  rerr[0] = 0;
  if (len < 0 || len >= (int)sizeof rtext) { snprintf(rerr, sizeof rerr, "graph too long"); return 0; }
  if (!host) host = new cwrack::Host();
  host->SR = rate;
  if (!host->build(std::string(rtext, len))) { snprintf(rerr, sizeof rerr, "%s", host->error.c_str()); return 0; }
  return 1;
}
CR_EXPORT(cr_note_on) void cr_note_on(int id, double pitch, double vel) { if (host) host->noteOn(id, pitch, vel); }
CR_EXPORT(cr_note_off) void cr_note_off(int id) { if (host) host->noteOff(id); }
CR_EXPORT(cr_stop) void cr_stop() { if (host) host->stop(); }
CR_EXPORT(cr_process) int cr_process(int n, double beat0, double dBeat, double bpm, double frame0) {
  if (!host || n < 0 || n > CR_MAX) return 0;
  for (int done = 0; done < n;) {
    int k = n - done < cwrack::MAXN ? n - done : cwrack::MAXN;
    host->tr.beat0 = beat0 + done * dBeat; host->tr.dBeat = dBeat; host->tr.bpm = bpm; host->tr.frame0 = frame0 + done;
    host->process(outL + done, outR + done, k);
    done += k;
  }
  return n;
}
CR_EXPORT(cr_active) int cr_active() { return host ? host->active() : 0; }
CR_EXPORT(cr_set_probe) void cr_set_probe(int on, int m, int side, int port) { if (host) host->setProbe(on != 0, m, side, port); }
CR_EXPORT(cr_read_probe) float* cr_read_probe() { if (host) host->readProbe(probe); return probe; }
CR_EXPORT(cr_param_of) double cr_param_of(int mi, int pi) { return host ? host->paramOf(mi, pi) : NAN; }
/** 샘플 칸(slot)을 nch×len으로 잡는다 — 바이트는 cr_sample_ptr로 써 넣고 cr_refresh_sample로 모듈에 알림 */
CR_EXPORT(cr_sample_alloc) int cr_sample_alloc(int slot, int nch, int len, double rate) {
  if (!host) { host = new cwrack::Host(); }
  if (nch < 1 || nch > 2 || len < 0) return 0;
  cwrack::Sample& s = host->samples[slot]; s.len = len; s.rate = rate; s.nch = nch; for (int c = 0; c < 2; c++) s.ch[c].assign(c < nch ? len : 0, 0.f);
  return 1;
}
CR_EXPORT(cr_sample_ptr) float* cr_sample_ptr(int slot, int ch) { if (!host) return nullptr; cwrack::Sample* s = host->sampleAt(slot); return s && ch >= 0 && ch < s->nch ? s->ch[ch].data() : nullptr; }
CR_EXPORT(cr_refresh_sample) void cr_refresh_sample(int slot) { if (host) host->refreshSample(slot); }
CR_EXPORT(cr_rate) double cr_rate() { return host ? host->SR : 0; }
}
