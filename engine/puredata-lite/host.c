/* PD-LITE-01 네이티브 시험 주인: FUDI 글로 패치를 짓고 n초 그려 WAV(32비트 float 스테레오)로 쓴다 — wasm 출력과 대조하는 기준.
   쓰기: host <fudi 파일> <초> <out.wav> [graph.json] */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
int pde_init(int); char *pde_inbuf(void); char *pde_replybuf(void); float *pde_outbuf(void);
int pde_fudi(int); int pde_render(int); int pde_graph(void); int pde_takelog(void); int pde_take(void); int pde_listen(int);
static void wle(FILE *f, unsigned v, int n) { for (int i = 0; i < n; i++) fputc((v >> (8 * i)) & 255, f); }
int main(int argc, char **argv) {
  if (argc < 4) { fprintf(stderr, "usage: host fudi secs out.wav [graph.json]\n"); return 2; }
  const int rate = 48000, block = 128;
  if (!pde_init(rate)) { fprintf(stderr, "init failed\n"); return 1; }
  FILE *f = fopen(argv[1], "rb"); if (!f) return 1;
  int n = (int)fread(pde_inbuf(), 1, 200000, f); fclose(f);
  int c = pde_fudi(n); fprintf(stderr, "fudi messages %d\n", c);
  const char *lname = "cw_out_level"; memcpy(pde_inbuf(), lname, strlen(lname)); pde_listen((int)strlen(lname));
  if (pde_takelog() > 0) fprintf(stderr, "pd: %s", pde_replybuf());
  int frames = (int)(atof(argv[2]) * rate) / block * block;
  FILE *o = fopen(argv[3], "wb");
  unsigned bytes = frames * 2 * 4;
  fwrite("RIFF", 1, 4, o); wle(o, 36 + bytes, 4); fwrite("WAVEfmt ", 1, 8, o); wle(o, 16, 4); wle(o, 3, 2); wle(o, 2, 2); wle(o, rate, 4); wle(o, rate * 8, 4); wle(o, 8, 2); wle(o, 32, 2); fwrite("data", 1, 4, o); wle(o, bytes, 4);
  for (int k = 0; k < frames; k += block) { pde_render(block); fwrite(pde_outbuf(), 4, block * 2, o); }
  fclose(o);
  if (pde_take() > 0) fprintf(stderr, "out: %s", pde_replybuf());
  if (argc > 4) { int g = pde_graph(); FILE *j = fopen(argv[4], "wb"); fwrite(pde_replybuf(), 1, g > 0 ? g : 0, j); fclose(j); }
  return 0;
}
