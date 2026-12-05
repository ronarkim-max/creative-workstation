/* PD-MCP-PORT-01 시험·조작 주인(pd-serve): 진짜 Pure Data(pd_engine.c + libpd, 같은 C)를 오래 켜 두고 표준 입출력으로 조작한다.
 * 공통 조작 계층(desktop/patch-control*.cjs)의 Pd 어댑터와 DSP 자동 검증이 같은 엔진을 쓴다.
 * pd_engine.c는 고치지 않는다(앱 wasm과 같은 판 유지) — 여기 있는 것은 Pd 소스가 열려 있어서 할 수 있는 것들:
 *   캔버스 저장 글(canvas "saveto" — Pd가 .pd 파일에 쓰는 바로 그 글) · 그 글로 되돌리기 · 제자리 지우기·옮기기 ·
 *   상자별 신호/제어 입출구 · 하위 패치 · 배열 값 읽기 · 상자 미리 만들어 보기(probe).
 * 요청: "<명령> <바이트 수>\n<본문>" · 답: "OK <바이트 수>\n<본문>" 또는 "ERR <바이트 수>\n<이유>".
 * 명령: FUDI · GRAPH · SAVE · LOAD · DEL · MOVE · RENDER · INTROSPECT(계측: 실제 DSP 순서·객체별 CPU·다채널) · FLOAT · LISTEN · TAKE · LOG · ARRAY · PROBE · CANON · QUIT (아래 main).
 * 파일 I/O 없음(저장 글은 메모리 binbuf). 그리기(RENDER)와 조작은 한 스레드에서 차례로 — 조작이 그리기 도중에 끼어들지 않는다.
 * 쓰기: build-serve.sh → $OUT/pd-serve. Pd·libpd는 BSD-3(LICENSE.txt). */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdarg.h>
#include "z_libpd.h"
#include "m_pd.h"
#include "g_canvas.h"
#include "m_imp.h"

int pde_init(int); char *pde_inbuf(void); char *pde_replybuf(void); float *pde_outbuf(void);
int pde_fudi(int); int pde_render(int); int pde_takelog(void); int pde_take(void); int pde_listen(int); int pde_float(int, float);
int pde_inbuf_size(void); int pde_maxframes(void);
extern t_class *text_class;

static char *out = 0; static size_t outcap = 0, outlen = 0;
static void put(const char *s, size_t n) {
  if (outlen + n + 1 > outcap) { outcap = (outlen + n + 1) * 2; out = realloc(out, outcap); }
  memcpy(out + outlen, s, n); outlen += n; out[outlen] = 0;
}
static void puts_(const char *s) { put(s, strlen(s)); }
static void putf(const char *fmt, ...) { char b[4096]; va_list ap; va_start(ap, fmt); int n = vsnprintf(b, sizeof b, fmt, ap); va_end(ap); put(b, n < (int)sizeof b ? n : (int)sizeof b - 1); }
static void jstr(const char *s) {
  puts_("\"");
  for (; *s; s++) { unsigned char c = *s; if (c == '"' || c == '\\') { char e[2] = { '\\', c }; put(e, 2); } else if (c < 0x20) putf("\\u%04x", c); else put((char *)&c, 1); }
  puts_("\"");
}
static void reply(const char *tag, const char *body, size_t n) { printf("%s %zu\n", tag, n); fwrite(body, 1, n, stdout); fflush(stdout); }

/* 이름(예 "pd-canvas", "pd-sub")에 묶인 캔버스 — 같은 이름이 둘 이상이면(bindlist) 거절 */
static t_canvas *canvas_named(const char *name) {
  t_pd *p = gensym(name)->s_thing;
  if (!p || *p != canvas_class) return 0;
  return (t_canvas *)p;
}
static t_gobj *nth(t_canvas *gl, int idx) { t_gobj *y = gl->gl_list; while (y && idx-- > 0) y = y->g_next; return idx < 0 ? y : 0; }

static void atoms_text(t_binbuf *b) { /* FUDI로 다시 보낼 수 있는 꼴(pd_engine.c pde_atoms와 같은 규칙) */
  int n = binbuf_getnatom(b), i; t_atom *v = binbuf_getvec(b); char raw[MAXPDSTRING];
  for (i = 0; i < n; i++) {
    if (i) puts_(" ");
    if (v[i].a_type == A_SEMI) { puts_("\\;"); continue; }
    if (v[i].a_type == A_COMMA) { puts_("\\,"); continue; }
    atom_string(&v[i], raw, MAXPDSTRING);
    for (char *c = raw; *c; c++) { if (*c == '$') puts_("\\"); put(c, 1); }
  }
}

/* 캔버스 구조 JSON: 상자마다 class·신호 입출구, 하위 패치 이름; 연결 */
static int graph(const char *name) {
  t_canvas *gl = canvas_named(name); t_gobj *y; int idx = 0, first = 1; t_linetraverser t; t_outconnect *oc;
  if (!gl) return 0;
  puts_("{\"canvas\":"); jstr(name); puts_(",\"objects\":[");
  for (y = gl->gl_list; y; y = y->g_next, idx++) {
    t_object *ob = pd_checkobject(&y->g_pd); const char *kind = "other"; int nin = 0, nout = 0, k;
    if (!first) puts_(","); first = 0;
    if (ob) kind = ob->te_type == T_OBJECT ? "obj" : ob->te_type == T_MESSAGE ? "msg" : ob->te_type == T_ATOM ? "atom" : ob->te_type == T_TEXT ? "text" : "other";
    putf("{\"i\":%d,\"kind\":\"%s\",\"cls\":", idx, kind); jstr(pd_class(&y->g_pd)->c_name->s_name);
    if (ob) {
      nin = obj_ninlets(ob); nout = obj_noutlets(ob);
      putf(",\"x\":%d,\"y\":%d,\"in\":%d,\"out\":%d,\"ok\":%d,\"sigin\":[", ob->te_xpix, ob->te_ypix, nin, nout, (pd_class(&y->g_pd) != text_class || ob->te_type != T_OBJECT) ? 1 : 0);
      for (k = 0; k < nin; k++) putf("%s%d", k ? "," : "", obj_issignalinlet(ob, k));
      puts_("],\"sigout\":[");
      for (k = 0; k < nout; k++) putf("%s%d", k ? "," : "", obj_issignaloutlet(ob, k));
      puts_("],\"text\":\""); { size_t at = outlen; atoms_text(ob->te_binbuf); /* JSON 탈출: 글 안 " \ 를 */
        char *seg = strdup(out + at); outlen = at; out[outlen] = 0; for (char *c = seg; *c; c++) { if (*c == '"' || *c == '\\') puts_("\\"); put(c, 1); } free(seg); }
      puts_("\"");
      if (pd_class(&y->g_pd) == canvas_class) { char sub[MAXPDSTRING]; snprintf(sub, sizeof sub, "pd-%s", ((t_canvas *)ob)->gl_name->s_name); puts_(",\"sub\":"); jstr(sub); }
    }
    puts_("}");
  }
  puts_("],\"connections\":["); first = 1;
  linetraverser_start(&t, gl);
  while ((oc = linetraverser_next(&t))) {
    putf("%s[%d,%d,%d,%d]", first ? "" : ",", canvas_getindex(gl, &t.tr_ob->te_g), t.tr_outno, canvas_getindex(gl, &t.tr_ob2->te_g), t.tr_inno);
    first = 0;
  }
  puts_("]}");
  return 1;
}

/* Pd가 파일에 쓰는 그 글(canvas "saveto"). 첫 문장(#N canvas 머리)도 포함. */
static int save(const char *name) {
  t_canvas *gl = canvas_named(name); t_binbuf *b; char *txt; int n;
  if (!gl) return 0;
  t_gotfn fn = zgetfn(&gl->gl_pd, gensym("saveto")); if (!fn) return 0;
  b = binbuf_new(); (*fn)(&gl->gl_pd, b);
  binbuf_gettext(b, &txt, &n); put(txt, n); freebytes(txt, n); binbuf_free(b);
  return 1;
}

/* SAVE 글로 캔버스를 다시 짓기: 비우고, 머리 문장 다음부터를 그 캔버스 안에서 읽는다(파일 열기와 같은 길 — 하위 패치·배열 포함) */
static int load(const char *name, const char *text, int len) {
  t_canvas *gl = canvas_named(name); int skip = 0, dsp;
  if (!gl) return 0;
  dsp = canvas_suspend_dsp();
  pd_typedmess(&gl->gl_pd, gensym("clear"), 0, 0);
  /* 머리 문장(#N canvas …;)은 글에서 잘라 냄 — 원자로 바꿨다가 binbuf_restore하면 "\$1"이 $1(인자)로 바뀌어 0이 됨 */
  { int i = 0; while (i < len && (text[i] == ' ' || text[i] == '\n' || text[i] == '\r' || text[i] == '\t')) i++;
    if (len - i > 2 && !strncmp(text + i, "#N", 2)) { for (; i < len; i++) { if (text[i] == '\\') { i++; continue; } if (text[i] == ';') { skip = i + 1; break; } } } }
  {
    t_binbuf *body = binbuf_new(); t_pd *bx = s__X.s_thing, *bn = s__N.s_thing, *ba = gensym("#A")->s_thing;
    binbuf_text(body, text + skip, len - skip);
    s__X.s_thing = &gl->gl_pd; s__N.s_thing = &pd_canvasmaker; gensym("#A")->s_thing = 0;
    canvas_setcurrent(gl);
    binbuf_eval(body, 0, 0, 0);
    canvas_unsetcurrent(gl);
    s__X.s_thing = bx; s__N.s_thing = bn; gensym("#A")->s_thing = ba;
    binbuf_free(body);
  }
  canvas_resume_dsp(dsp);
  return 1;
}

/* ---- INTROSPECT: 계측(앞 dsptest_host.c를 옮김 — 한 바이너리) -------------------------------------------------
 * (1) 실제 DSP 정렬 순서: 클래스 "dsp" 메서드(me_fun)를 트램펄린으로 바꿔 d_ugen.c가 mess1(obj,"dsp")로 부르는 순서를 기록.
 * (2) 객체별 CPU: 링커 --wrap=dsp_add,dsp_addv로 객체마다 사슬에 넣는 perform 칸을 기록 → 정렬 뒤 그 칸만 시간 재는 트램펄린으로.
 * 계측은 INTROSPECT 명령 안에서만 켜진다(instr_on). 끝나면 DSP를 다시 정렬해 트램펄린 없는 원래 사슬로 돌아간다.
 * Pd 소스는 고치지 않는다. 오프라인 블록 처리(실시간 오디오 스레드 아님). */
#include <time.h>
#include <unistd.h>
struct ugen_prefix { t_int *chain; int size; }; /* d_ugen.c struct _instanceugen 앞 두 칸(같은 판 f009fd8 고정) */
#define UG ((struct ugen_prefix *)pd_this->pd_ugen)
#define MAXOBJ 4096
typedef struct { t_gobj *g; char path[64]; char text[160]; } objrec;
static objrec objs[MAXOBJ]; static int nobj = 0, instr_on = 0;
static int find_obj(void *p) { for (int i = 0; i < nobj; i++) if ((void *)objs[i].g == p) return i; return -1; }
static void walk(t_canvas *gl, const char *prefix) {
  int idx = 0;
  for (t_gobj *y = gl->gl_list; y; y = y->g_next, idx++) {
    if (nobj >= MAXOBJ) return;
    objrec *r = &objs[nobj++]; r->g = y;
    snprintf(r->path, sizeof r->path, "%s%s%d", prefix, *prefix ? "/" : "", idx);
    t_object *ob = pd_checkobject(&y->g_pd); r->text[0] = 0;
    if (ob && ob->te_binbuf) { char *b; int n; binbuf_gettext(ob->te_binbuf, &b, &n); snprintf(r->text, sizeof r->text, "%.*s", n, b); freebytes(b, n); }
    if (pd_class(&y->g_pd) == canvas_class) { char p[64]; strcpy(p, r->path); walk((t_canvas *)y, p); }
  }
}
#define MAXCLS 512
static t_class *cls[MAXCLS]; static t_gotfn cls_orig[MAXCLS]; static int ncls = 0;
static int order[MAXOBJ * 2]; static int norder = 0; static int cur_obj = -1;
static void tramp_dsp(t_pd *x, t_signal **sp) {
  t_class *c = *x; int k; for (k = 0; k < ncls; k++) if (cls[k] == c) break;
  if (!instr_on) { if (k < ncls) ((void (*)(t_pd *, t_signal **))cls_orig[k])(x, sp); return; }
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
#define MAXSLOT 65536
static int slot_at[MAXSLOT], slot_obj[MAXSLOT]; static int nslot = 0;
void __real_dsp_add(t_perfroutine f, int n, ...);
void __real_dsp_addv(t_perfroutine f, int n, t_int *vec);
void __wrap_dsp_addv(t_perfroutine f, int n, t_int *vec) {
  if (instr_on && nslot < MAXSLOT) { slot_at[nslot] = UG->size - 1 < 0 ? 0 : UG->size - 1; slot_obj[nslot] = cur_obj; nslot++; }
  __real_dsp_addv(f, n, vec);
}
void __wrap_dsp_add(t_perfroutine f, int n, ...) {
  t_int v[64]; va_list ap; va_start(ap, n); for (int i = 0; i < n && i < 64; i++) v[i] = va_arg(ap, t_int); va_end(ap);
  __wrap_dsp_addv(f, n, v);
}
static int *slotmap = 0; static t_perfroutine *slotorig = 0; static int mapsize = 0;
static double obj_ns[MAXOBJ]; static long obj_calls[MAXOBJ]; static double other_ns = 0;
static inline double now_ns(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1e9 + t.tv_nsec; }
static t_int *tramp_perf(t_int *w) {
  int s = (int)(w - UG->chain); int k = (s >= 0 && s < mapsize) ? slotmap[s] : -1;
  if (k < 0) return w;
  double t0 = now_ns(); t_int *nx = slotorig[s](w); double dt = now_ns() - t0;
  int o = slot_obj[k]; if (o >= 0) { obj_ns[o] += dt; obj_calls[o]++; } else other_ns += dt;
  return nx;
}
static void patch_chain(void) {
  mapsize = UG->size; slotmap = malloc(sizeof(int) * mapsize); slotorig = malloc(sizeof(t_perfroutine) * mapsize);
  for (int i = 0; i < mapsize; i++) slotmap[i] = -1;
  for (int k = 0; k < nslot; k++) { int s = slot_at[k]; if (s < 0 || s >= mapsize) continue; slotmap[s] = k; slotorig[s] = (t_perfroutine)UG->chain[s]; UG->chain[s] = (t_int)tramp_perf; }
}
static long rss_kb(void) { long a = 0, r = 0; FILE *f = fopen("/proc/self/statm", "r"); if (f) { if (fscanf(f, "%ld %ld", &a, &r) != 2) r = 0; fclose(f); } return r * (sysconf(_SC_PAGESIZE) / 1024); }
static double timer_overhead(void) { double t0 = now_ns(); volatile double z = 0; for (int i = 0; i < 20000; i++) { double a = now_ns(); z += now_ns() - a; } return (now_ns() - t0) / 20000.0; }
static long rss_start = 0;
static void set_dsp(int on) { t_atom a; SETFLOAT(&a, on); pd_typedmess(gensym("pd")->s_thing, gensym("dsp"), 1, &a); }
/* INTROSPECT <초> [채널 수] — 지금 pd-canvas를 계측하며 그려 본다. 답: 보고 JSON 한 줄 + "\n" + float32 교차(채널 수) 바이트.
 * 프로브는 부르는 쪽이 [dac~ 3 …] 탭을 붙여 둔다. 끝나면 계측을 끄고 채널 2·원래 DSP 상태로 돌아감. */
static int introspect(const char *body, int rate) {
  double secs = 0; int nch = 2; if (sscanf(body, "%lf %d", &secs, &nch) < 1 || secs < 0) return 0; if (nch < 2) nch = 2; if (nch > 64) nch = 64;
  int prev = pd_getdspstate(), bs = libpd_blocksize();
  long rss1 = rss_kb();
  set_dsp(0);
  nobj = 0; norder = 0; nslot = 0; other_ns = 0; cur_obj = -1; memset(obj_ns, 0, sizeof obj_ns); memset(obj_calls, 0, sizeof obj_calls);
  walk(canvas_named("pd-canvas"), "");
  hook_class(canvas_class); for (int i = 0; i < nobj; i++) hook_class(pd_class(&objs[i].g->g_pd));
  libpd_init_audio(0, nch, rate);
  instr_on = 1;
  double ts0 = now_ns(); set_dsp(1); double sort_ns = now_ns() - ts0;
  int chainsize = UG->size; patch_chain();
  int frames = (int)(secs * rate) / bs * bs;
  float *in = calloc(bs * 2, sizeof(float)); float *aud = malloc(sizeof(float) * (size_t)(frames > 0 ? frames : 1) * nch);
  double tr0 = now_ns();
  for (int k = 0; k < frames; k += bs) libpd_process_float(1, in, aud + (size_t)k * nch);
  double render_ns = now_ns() - tr0;
  long rss2 = rss_kb();
  instr_on = 0; set_dsp(0); free(slotmap); free(slotorig); slotmap = 0; slotorig = 0; mapsize = 0;
  libpd_init_audio(0, 2, rate); if (prev) set_dsp(1);
  int ll = pde_takelog();
  putf("{\"engine\":\"pd-serve-instrumented\",\"sr\":%d,\"block\":%d,\"nch\":%d,\"frames\":%d,\"chainSize\":%d,", rate, bs, nch, frames, chainsize);
  putf("\"sortNs\":%.0f,\"renderNs\":%.0f,\"otherNs\":%.0f,\"rssKb\":{\"start\":%ld,\"afterPatch\":%ld,\"afterRender\":%ld},\"timerOverheadNs\":%.1f,", sort_ns, render_ns, other_ns, rss_start, rss1, rss2, timer_overhead());
  puts_("\"objects\":["); for (int i = 0; i < nobj; i++) { putf("%s{\"path\":", i ? "," : ""); jstr(objs[i].path); puts_(",\"text\":"); jstr(objs[i].text); putf(",\"ns\":%.0f,\"calls\":%ld}", obj_ns[i], obj_calls[i]); } puts_("],");
  puts_("\"dspOrder\":["); { int w = 0; for (int i = 0; i < norder; i++) if (order[i] >= 0) { if (w++) puts_(","); jstr(objs[order[i]].path); } } puts_("],");
  puts_("\"log\":"); jstr(ll > 0 ? pde_replybuf() : ""); puts_("}\n");
  put((char *)aud, sizeof(float) * (size_t)frames * nch);
  free(in); free(aud);
  return 1;
}

void pde_host_keep_last(void);
int main(int argc, char **argv) {
  char line[512];
  int rate = argc > 1 ? atoi(argv[1]) : 48000;
  rss_start = rss_kb();
  if (!pde_init(rate)) { reply("ERR", "init", 4); return 1; }
  pde_takelog();
  /* PROBE용 숨은 하위 패치(맨 위 host 캔버스 안) */
  { t_canvas *pc0 = canvas_named("pd-canvas"); t_pd *host = pc0 && pc0->gl_owner ? &pc0->gl_owner->gl_pd : 0; t_atom a[4]; SETFLOAT(a, 200); SETFLOAT(a + 1, 20); SETSYMBOL(a + 2, gensym("pd")); SETSYMBOL(a + 3, gensym("__probe"));
    if (host) { pd_typedmess(host, gensym("obj"), 4, a); pde_host_keep_last(); } } /* D1 3차: 지우기 때 쓸어 내지 않게(엔진 쪽 것) */
  reply("OK", "ready", 5);
  while (fgets(line, sizeof line, stdin)) {
    char cmd[32]; long len = 0; char *body;
    if (sscanf(line, "%31s %ld", cmd, &len) < 1 || len < 0 || len > 64 * 1024 * 1024) { reply("ERR", "bad header", 10); continue; }
    body = malloc(len + 1); if (len && fread(body, 1, len, stdin) != (size_t)len) { free(body); break; } body[len] = 0;
    outlen = 0; if (!out) { outcap = 65536; out = malloc(outcap); } out[0] = 0;
    int ok = 1;
    if (!strcmp(cmd, "QUIT")) { reply("OK", "", 0); free(body); break; }
    else if (!strcmp(cmd, "FUDI")) {
      if (len >= pde_inbuf_size()) ok = 0;
      else { memcpy(pde_inbuf(), body, len); putf("%d", pde_fudi((int)len)); }
    }
    else if (!strcmp(cmd, "GRAPH")) ok = graph(len ? body : "pd-canvas");
    else if (!strcmp(cmd, "SAVE")) ok = save(len ? body : "pd-canvas");
    else if (!strcmp(cmd, "LOAD")) { char *nl = strchr(body, '\n'); if (!nl) ok = 0; else { *nl = 0; ok = load(body, nl + 1, (int)(len - (nl + 1 - body))); } }
    else if (!strcmp(cmd, "DEL") || !strcmp(cmd, "MOVE")) {
      char name[256]; int idx = -1, x = 0, yy = 0; t_canvas *gl; t_gobj *g;
      int got = sscanf(body, "%255s %d %d %d", name, &idx, &x, &yy);
      gl = got >= 2 ? canvas_named(name) : 0; g = gl ? nth(gl, idx) : 0;
      if (!g || (cmd[0] == 'M' && got < 4)) ok = 0;
      else if (cmd[0] == 'D') { int dsp = canvas_suspend_dsp(); glist_delete(gl, g); canvas_resume_dsp(dsp); }
      else { t_object *ob = pd_checkobject(&g->g_pd); if (!ob) ok = 0; else gobj_displace(g, gl, x - ob->te_xpix, yy - ob->te_ypix); }
    }
    else if (!strcmp(cmd, "INTROSPECT")) ok = introspect(body, rate);
    else if (!strcmp(cmd, "RENDER")) {
      int frames = atoi(body), bs = libpd_blocksize(), max = pde_maxframes() / bs * bs, done = 0;
      if (frames <= 0 || frames % bs) ok = 0;
      else while (done < frames) { int k = frames - done > max ? max : frames - done; pde_render(k); put((char *)pde_outbuf(), (size_t)k * 2 * sizeof(float)); done += k; }
    }
    else if (!strcmp(cmd, "FLOAT")) { char name[128]; float v; if (sscanf(body, "%127s %f", name, &v) != 2) ok = 0; else { int n = (int)strlen(name); memcpy(pde_inbuf(), name, n); ok = pde_float(n, v); } }
    else if (!strcmp(cmd, "LISTEN")) { int n = (int)strlen(body); memcpy(pde_inbuf(), body, n); pde_listen(n); }
    else if (!strcmp(cmd, "TAKE")) { int n = pde_take(); put(pde_replybuf(), n); }
    else if (!strcmp(cmd, "LOG")) { int n = pde_takelog(); put(pde_replybuf(), n); }
    else if (!strcmp(cmd, "ARRAY")) {
      t_garray *a = (t_garray *)pd_findbyclass(gensym(body), garray_class); int n = 0; t_word *w;
      if (!a || !garray_getfloatwords(a, &n, &w)) ok = 0;
      else for (int i = 0; i < n; i++) putf("%s%.9g", i ? " " : "", w[i].w_float);
    }
    else if (!strcmp(cmd, "PROBE") || !strcmp(cmd, "CANON")) {
      /* PROBE <상자 글> = obj 하나 · CANON <obj|msg|text|floatatom> <글> = 그 꼴 하나. 숨은 캔버스에 만들어 입출구·Pd가 고친 글(1.50→1.5)을
         읽고 지움(그 사이 그리기 없음) */
      t_canvas *pc = canvas_named("pd-__probe"); const char *sel = "obj"; char *txt = body; int tl = (int)len;
      if (cmd[0] == 'C') { char *sp = strchr(body, ' '); if (sp) { *sp = 0; sel = body; txt = sp + 1; tl = (int)(len - (txt - body)); } else { sel = body; txt = body + len; tl = 0; }
        if (strcmp(sel, "obj") && strcmp(sel, "msg") && strcmp(sel, "text") && strcmp(sel, "floatatom")) pc = 0; }
      if (!pc) ok = 0;
      else {
        int dsp = canvas_suspend_dsp();
        pd_typedmess(&pc->gl_pd, gensym("clear"), 0, 0);
        { t_binbuf *b = binbuf_new(); binbuf_text(b, txt, tl); t_atom *v = binbuf_getvec(b); int n = binbuf_getnatom(b);
          t_atom *a = (t_atom *)getbytes((n + 2) * sizeof(t_atom)); SETFLOAT(a, 0); SETFLOAT(a + 1, 0); memcpy(a + 2, v, n * sizeof(t_atom));
          pd_typedmess(&pc->gl_pd, gensym(sel), n + 2, a); freebytes(a, (n + 2) * sizeof(t_atom)); binbuf_free(b); }
        ok = graph("pd-__probe");
        pd_typedmess(&pc->gl_pd, gensym("clear"), 0, 0);
        canvas_resume_dsp(dsp);
        pde_takelog(); /* 못 만든 상자 오류 글은 시험 기록을 흐리지 않게 버림(ok:0으로 알 수 있음) */
      }
    }
    else { ok = 0; outlen = 0; puts_("unknown command"); }
    if (ok) reply("OK", out, outlen); else reply("ERR", outlen ? out : cmd, outlen ? outlen : strlen(cmd));
    free(body);
  }
  return 0;
}
