/* PD-MCP-PORT-01 6A·6B — 계측 Pd 주인(네이티브, 시험·조사용 · 앱 오디오 스레드와 무관).
 * engine/puredata-lite 의 같은 Pd(f009fd8)+libpd(ba0dc63)+pd_engine.c 오브젝트에 이 파일만 더해 링크한다(build.sh).
 * Pd 소스는 고치지 않는다. 대신 두 가지 계측을 바깥에서 건다:
 *   (1) DSP 정렬 순서(실제): 패치 안 모든 클래스의 "dsp" 메서드(me_fun)를 트램펄린으로 바꿔, d_ugen.c ugen_done_graph가
 *       mess1(obj, "dsp", sig)로 부르는 순서를 그대로 기록 → Pd가 실제로 정한 실행 순서.
 *   (2) 객체별 CPU: 링커 --wrap=dsp_add,dsp_addv 로 각 객체가 DSP 사슬에 넣는 perform 칸 위치를 기록하고,
 *       정렬이 끝난 뒤 그 칸을 시간 재는 트램펄린으로 바꾼다(d_ugen 내부 칸 — 합산·복사·block 머리 — 은 'pd 내부'로 묶임).
 * 출력 채널: 2 + 프로브 수(프로브는 TS가 패치 사본에 끼운 [dac~ 3 …]). 결정적 오프라인 블록 처리(실시간 아님).
 * 쓰기: dsptest_host <fudi 파일> <초> <out.f32> <채널 수> <report.json> [sr]
 * 라이선스: Pd·libpd BSD-3(Miller Puckette 외). */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <sys/resource.h>
#include <unistd.h>
#include "z_libpd.h"
#include "m_pd.h"
#include "g_canvas.h"
#include "m_imp.h"

int pde_init(int); char *pde_inbuf(void); char *pde_replybuf(void); int pde_fudi(int); int pde_takelog(void);

/* d_ugen.c struct _instanceugen 의 앞 두 칸(같은 판 f009fd8에서 고정) */
struct ugen_prefix { t_int *chain; int size; };
#define UG ((struct ugen_prefix *)pd_this->pd_ugen)

#define MAXOBJ 4096
typedef struct { t_gobj *g; char path[64]; char text[160]; int canvas; } objrec;
static objrec objs[MAXOBJ]; static int nobj = 0;
static int find_obj(void *p) { for (int i = 0; i < nobj; i++) if ((void *)objs[i].g == p) return i; return -1; }

static void walk(t_canvas *gl, const char *prefix) {
  int idx = 0;
  for (t_gobj *y = gl->gl_list; y; y = y->g_next, idx++) {
    if (nobj >= MAXOBJ) return;
    objrec *r = &objs[nobj++]; r->g = y;
    snprintf(r->path, sizeof r->path, "%s%s%d", prefix, *prefix ? "/" : "", idx);
    t_object *ob = pd_checkobject(&y->g_pd); r->text[0] = 0; r->canvas = 0;
    if (ob && ob->te_binbuf) { char *b; int n; binbuf_gettext(ob->te_binbuf, &b, &n); snprintf(r->text, sizeof r->text, "%.*s", n, b); freebytes(b, n); }
    if (pd_class(&y->g_pd) == canvas_class) { char p[64]; strcpy(p, r->path); r->canvas = 1; walk((t_canvas *)y, p); }
  }
}

/* (1) dsp 메서드 트램펄린 */
#define MAXCLS 512
static t_class *cls[MAXCLS]; static t_gotfn cls_orig[MAXCLS]; static int ncls = 0;
static int order[MAXOBJ * 2]; static int norder = 0; static int cur_obj = -1;
static void tramp_dsp(t_pd *x, t_signal **sp) {
  t_class *c = *x; int k; for (k = 0; k < ncls; k++) if (cls[k] == c) break;
  int o = find_obj(x), prev = cur_obj;
  if (norder < MAXOBJ * 2) order[norder++] = o;
  cur_obj = o;
  if (k < ncls) ((void (*)(t_pd *, t_signal **))cls_orig[k])(x, sp);
  cur_obj = prev;
}
static t_methodentry *mlist(t_class *c) {
#ifdef PDINSTANCE
  return c->c_methods[pd_this->pd_instanceno];
#else
  return c->c_methods;
#endif
}
static void hook_class(t_class *c) {
  for (int k = 0; k < ncls; k++) if (cls[k] == c) return;
  if (ncls >= MAXCLS) return;
  t_symbol *dsp = gensym("dsp"); t_methodentry *m = mlist(c);
  for (int i = 0; i < c->c_nmethod; i++) if (m[i].me_name == dsp) { cls[ncls] = c; cls_orig[ncls] = m[i].me_fun; ncls++; m[i].me_fun = (t_gotfn)tramp_dsp; return; }
}

/* (2) perform 칸 기록 · 시간 재기 */
#define MAXSLOT 65536
static int slot_at[MAXSLOT], slot_obj[MAXSLOT]; static int nslot = 0;
void __real_dsp_add(t_perfroutine f, int n, ...);
void __real_dsp_addv(t_perfroutine f, int n, t_int *vec);
void __wrap_dsp_addv(t_perfroutine f, int n, t_int *vec) {
  if (nslot < MAXSLOT) { slot_at[nslot] = UG->size - 1 < 0 ? 0 : UG->size - 1; slot_obj[nslot] = cur_obj; nslot++; }
  __real_dsp_addv(f, n, vec);
}
#include <stdarg.h>
void __wrap_dsp_add(t_perfroutine f, int n, ...) {
  t_int v[64]; va_list ap; va_start(ap, n); for (int i = 0; i < n && i < 64; i++) v[i] = va_arg(ap, t_int); va_end(ap);
  __wrap_dsp_addv(f, n, v);
}
static int *slotmap = 0; static t_perfroutine *slotorig = 0; static int mapsize = 0;
static double obj_ns[MAXOBJ]; static long obj_calls[MAXOBJ]; static double other_ns = 0;
static inline double now_ns(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1e9 + t.tv_nsec; }
static t_int *tramp_perf(t_int *w) {
  int s = (int)(w - UG->chain); int k = (s >= 0 && s < mapsize) ? slotmap[s] : -1;
  if (k < 0) return w; /* 일어나면 안 됨 */
  double t0 = now_ns(); t_int *nx = slotorig[s](w); double dt = now_ns() - t0;
  int o = slot_obj[k]; if (o >= 0) { obj_ns[o] += dt; obj_calls[o]++; } else other_ns += dt;
  return nx;
}
static void patch_chain(void) {
  mapsize = UG->size; slotmap = malloc(sizeof(int) * mapsize); slotorig = malloc(sizeof(t_perfroutine) * mapsize);
  for (int i = 0; i < mapsize; i++) slotmap[i] = -1;
  for (int k = 0; k < nslot; k++) { int s = slot_at[k]; if (s < 0 || s >= mapsize) continue; slotmap[s] = k; slotorig[s] = (t_perfroutine)UG->chain[s]; UG->chain[s] = (t_int)tramp_perf; }
}

static void jstr(FILE *f, const char *s) { fputc('"', f); for (; *s; s++) { if (*s == '"' || *s == '\\') fputc('\\', f); if ((unsigned char)*s < 0x20) fprintf(f, "\\u%04x", *s); else fputc(*s, f); } fputc('"', f); }
/* 지금 RSS(kB) — /proc/self/statm(ru_maxrss는 fork 전 부모 몫이 섞여 쓰지 않음) */
static long rss_kb(void) { long a = 0, r = 0; FILE *f = fopen("/proc/self/statm", "r"); if (f) { if (fscanf(f, "%ld %ld", &a, &r) != 2) r = 0; fclose(f); } return r * (sysconf(_SC_PAGESIZE) / 1024); }
/* 시간 재기 자체의 값(호출 1번 = now_ns 2번): 객체별 ns에서 빼야 하는 몫 */
static double timer_overhead(void) { double t0 = now_ns(); volatile double z = 0; for (int i = 0; i < 20000; i++) { double a = now_ns(); z += now_ns() - a; } return (now_ns() - t0) / 20000.0; }

int main(int argc, char **argv) {
  if (argc < 6) { fprintf(stderr, "usage: dsptest_host fudi secs out.f32 nch report.json [sr]\n"); return 2; }
  int rate = argc > 6 ? atoi(argv[6]) : 48000, nch = atoi(argv[4]); if (nch < 2) nch = 2;
  long rss0 = rss_kb();
  if (!pde_init(rate)) { fprintf(stderr, "init failed\n"); return 1; }
  libpd_init_audio(0, nch, rate);
  FILE *f = fopen(argv[1], "rb"); if (!f) return 1;
  int n = (int)fread(pde_inbuf(), 1, 250000, f); fclose(f);
  int c = pde_fudi(n);
  long rss1 = rss_kb();
  t_canvas *top = (t_canvas *)gensym("pd-canvas")->s_thing;
  walk(top, "");
  hook_class(canvas_class);
  for (int i = 0; i < nobj; i++) hook_class(pd_class(&objs[i].g->g_pd));
  int bs = libpd_blocksize();
  double ts0 = now_ns();
  libpd_start_message(1); libpd_add_float(1); libpd_finish_message("pd", "dsp"); /* 정렬 = 이때 */
  double sort_ns = now_ns() - ts0;
  int chainsize = UG->size;
  patch_chain();
  int frames = (int)(atof(argv[2]) * rate) / bs * bs;
  float *in = calloc(bs, sizeof(float)), *out = malloc(sizeof(float) * bs * nch);
  FILE *o = fopen(argv[3], "wb");
  double tr0 = now_ns();
  for (int k = 0; k < frames; k += bs) { libpd_process_float(1, in, out); fwrite(out, sizeof(float), bs * nch, o); }
  double render_ns = now_ns() - tr0;
  fclose(o);
  long rss2 = rss_kb();
  int ll = pde_takelog();
  FILE *j = fopen(argv[5], "wb");
  fprintf(j, "{\"engine\":\"native-instrumented\",\"sr\":%d,\"block\":%d,\"nch\":%d,\"frames\":%d,\"messages\":%d,\"chainSize\":%d,", rate, bs, nch, frames, c, chainsize);
  fprintf(j, "\"sortNs\":%.0f,\"renderNs\":%.0f,\"otherNs\":%.0f,\"rssKb\":{\"start\":%ld,\"afterPatch\":%ld,\"afterRender\":%ld},\"timerOverheadNs\":%.1f,", sort_ns, render_ns, other_ns, rss0, rss1, rss2, timer_overhead());
  fprintf(j, "\"objects\":["); for (int i = 0; i < nobj; i++) { fprintf(j, "%s{\"path\":", i ? "," : ""); jstr(j, objs[i].path); fprintf(j, ",\"text\":"); jstr(j, objs[i].text); fprintf(j, ",\"ns\":%.0f,\"calls\":%ld}", obj_ns[i], obj_calls[i]); } fprintf(j, "],");
  fprintf(j, "\"dspOrder\":["); { int w = 0; for (int i = 0; i < norder; i++) if (order[i] >= 0) { fprintf(j, "%s", w++ ? "," : ""); jstr(j, objs[order[i]].path); } } fprintf(j, "],");
  fprintf(j, "\"log\":"); jstr(j, ll > 0 ? pde_replybuf() : ""); fprintf(j, "}\n");
  fclose(j);
  return 0;
}
