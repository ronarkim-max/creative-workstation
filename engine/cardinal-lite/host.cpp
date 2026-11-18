// CARDINAL-LITE-01 네이티브 호스트: lite_engine.hpp(앱 안 wasm과 같은 엔진 한 벌)로 패치를 그려 32비트 float WAV로 씀.
// 블록 크기는 호출 묶음일 뿐 — block 값을 바꿔도 결과가 같아야 한다(check.sh).
#include "lite_engine.hpp"
#include <cstdio>
#include <cstring>
#include <fstream>
#include <iterator>
int main(int argc, char** argv) {
  if (argc < 3) { fprintf(stderr, "usage: host patch.txt out.wav [block]\n"); return 2; }
  std::ifstream f(argv[1]); std::string text((std::istreambuf_iterator<char>(f)), std::istreambuf_iterator<char>());
  cardinal_lite::Engine e; if (!e.load(text)) { fprintf(stderr, "%s\n", e.error.c_str()); return 3; }
  int block = argc > 3 ? atoi(argv[3]) : e.block; int64_t frames = e.frames;
  std::vector<float> out(frames);
  for (int64_t fr = 0; fr < frames; fr += block) e.render(out.data() + fr, (int)std::min<int64_t>(block, frames - fr));
  FILE* w = fopen(argv[2], "wb"); uint32_t n = frames, bytes = n * 4, sr = (uint32_t)e.rate; uint16_t fmt = 3, ch = 1, bps = 32, ba = 4; uint32_t br = sr * 4, sz = 36 + bytes, fsz = 16;
  fwrite("RIFF", 1, 4, w); fwrite(&sz, 4, 1, w); fwrite("WAVEfmt ", 1, 8, w); fwrite(&fsz, 4, 1, w); fwrite(&fmt, 2, 1, w); fwrite(&ch, 2, 1, w); fwrite(&sr, 4, 1, w); fwrite(&br, 4, 1, w); fwrite(&ba, 2, 1, w); fwrite(&bps, 2, 1, w); fwrite("data", 1, 4, w); fwrite(&bytes, 4, 1, w);
  double sum = 0, peak = 0; uint64_t h = 1469598103934665603ULL;
  for (float s : out) { fwrite(&s, 4, 1, w); sum += s * s; peak = std::max(peak, (double)std::fabs(s)); uint32_t b; memcpy(&b, &s, 4); for (int k = 0; k < 4; k++) { h ^= (b >> (8 * k)) & 0xff; h *= 1099511628211ULL; } }
  fclose(w);
  printf("{\"frames\":%lld,\"block\":%d,\"rms\":%.6f,\"peak\":%.6f,\"fnv1a\":\"%016llx\"}\n", (long long)frames, block, std::sqrt(sum / frames), peak, (unsigned long long)h);
}
