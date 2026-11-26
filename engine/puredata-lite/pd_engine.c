/* PD-LITE-01 — 앱 안 Pure Data 엔진(libpd 위). 사용자 11-19 22:13: "퓨어 데이터를 또 우리 프로그램에다가 그 결합을 시키는 거를 또 하자 ...
 * AI가 퓨어 데이터를 자유자재로 조정할 수 있게."
 * 한 벌의 C가 네이티브(host.c 시험)와 wasm(AudioWorklet)에서 같이 돈다 — 실시간과 WAV가 같은 코드.
 * Pd는 BSD-3(Miller Puckette 외, LICENSE.txt "Standard Improved BSD License"), libpd도 같은 라이선스.
 *
 * 쓰는 곳(own 자리): 'host' 맨 위 캔버스 안의 [pd canvas] 하위 패치 하나 = 수신 이름 pd-canvas.
 *   Pd MCP(jfboisvenue/pd-mcp-server)는 FUDI로 mcp_host.pd의 [netreceive 3000]에 말을 거는데, 그 패치는 메시지를
 *   __dsp → pd dsp, __send <이름> … → [send <이름>], 나머지 → [s pd-canvas] 로 보낸다. pde_fudi()가 그 뜻을 그대로 따른다.
 *   그래서 같은 MCP 서버가 고치지 않고 앱 안 Pd를 짓는다(앱 main 프로세스가 127.0.0.1 TCP로 받아 이 함수로 넘김).
 * 사람 패치는 이 캔버스에 들어오지 않는다(읽기·되돌리기 단위 = pd-canvas 전체 글).
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "z_libpd.h"
#include "m_pd.h"
#include "g_canvas.h"
#include "m_imp.h"

extern t_class *text_class; /* g_text.c — 만들기에 실패한 상자(빨간 점선)는 이 class의 T_OBJECT */
#define PDE_MAXFRAMES 4096
#define PDE_BUF (256 * 1024)
#define PDE_OUTQ 256

static float pde_in[PDE_MAXFRAMES * 2];
static float pde_out[PDE_MAXFRAMES * 2];
static char pde_buf[PDE_BUF];      /* 들어오는 글(FUDI·패치 글) */
static char pde_reply[PDE_BUF];    /* 나가는 글(구조 JSON·인쇄) */
static char pde_log[16384]; static int pde_loglen = 0;
static int pde_rate = 48000, pde_ready = 0, pde_dsp = 0;
static t_canvas *pde_host = 0;

/* Pd → 앱: [s cw_out_<이름>] 으로 보낸 수. 앱이 pde_take로 가져감(작품의 연결 재료). */
typedef struct { char name[64]; float v; } pde_val;
static pde_val pde_q[PDE_OUTQ]; static int pde_qn = 0;

static void pde_print(const char *s) {
  int n = (int)strlen(s);
  if (pde_loglen + n >= (int)sizeof(pde_log) - 1) { pde_loglen = 0; } /* 넘치면 처음부터(오래된 인쇄 버림) */
  memcpy(pde_log + pde_loglen, s, n); pde_loglen += n; pde_log[pde_loglen] = 0;
}
static void pde_floathook(const char *recv, float x) {
  int i;
  for (i = 0; i < pde_qn; i++) if (!strcmp(pde_q[i].name, recv)) { pde_q[i].v = x; return; } /* 같은 이름은 마지막 값 */
  if (pde_qn < PDE_OUTQ) { strncpy(pde_q[pde_qn].name, recv, 63); pde_q[pde_qn].name[63] = 0; pde_q[pde_qn].v = x; pde_qn++; }
}
/* PD-SNAP-01: 이 판 Pd(0.56)의 [snapshot~](다채널)은 bang에 outlet_list로 답한다(d_ctl.c snapshot_tilde_bang) — 수 하나도 원소 하나짜리 list.
   libpd 수신자는 list를 listhook으로만 넘기므로 floathook만 있으면 [snapshot~] → [s cw_out_…] 값이 버려졌다([f]·[print]는 list를 수로 받음).
   Pd 자신의 규칙(pd_defaultlist: 원소 하나인 수 list = 그 수)과 같게, 수 하나짜리 list만 수로 받는다. 원소가 여럿인 list(다채널 [snapshot~] 등)는
   지금처럼 받지 않음 — 한 이름에 한 값인 장부 모양을 바꾸지 않음(한계로 기록). 할당·잠금 없음(소리 스레드 안전 그대로). */
static void pde_listhook(const char *recv, int argc, t_atom *argv) {
  if (argc == 1 && argv[0].a_type == A_FLOAT) pde_floathook(recv, argv[0].a_w.w_float);
}

/* FX-08(W1 11-26, 샘플 정확 음 시작): 다음 블록 안 offset 표본 뒤 Pd 논리 시간에 [r 이름]으로 수/목록을 보낸다.
   Pd 자신의 시계(clock_delay — 단위 = 표본)로 잡으므로 [del]·[metro]가 낸 메시지와 똑같다: [vline~]은 그 표본에서 시작하고
   [sig~]·[line~]은 Pd 규칙대로 그 블록 단위(진짜 Pd와 같음). 시계 칸은 pde_init에서 미리 만들어 둠(소리 스레드에서 할당 없음).
   같은 시각 메시지는 보낸 차례대로(clock_set이 같은 시각 뒤에 끼움 — m_sched.c). 칸이 모두 차면 바로 보냄(블록 처음 — 돌려줌 2).
   (검토 ①) 커널은 pde_at_free()로 남은 칸을 보고, 모자라면 미리 보내지 않고 그 프레임에 차례대로 보냄 — 넘침(2)이 순서를 깨지 않게. */
static int pde_atbusy = 0;
#define PDE_ATN 2048
#define PDE_ATARGS 8
typedef struct { t_clock *clk; t_symbol *to; int n; int busy; t_atom av[PDE_ATARGS]; } pde_at_t;
static pde_at_t pde_atq[PDE_ATN];
static float pde_args[PDE_ATARGS];
static void pde_at_send(t_symbol *s, int n, t_atom *av) {
  t_pd *to = s->s_thing;
  if (!to) return;
  if (n == 1) pd_float(to, atom_getfloat(av)); /* libpd_float과 같은 뜻 — [r 이름]이 수 하나를 받음(단음 계약 그대로) */
  else pd_list(to, &s_list, n, av);
}
static void pde_at_tick(pde_at_t *e) { e->busy = 0; pde_atbusy--; pde_at_send(e->to, e->n, e->av); }

/* 패치 글을 맨 위 캔버스로 연다(파일 없이 — binbuf_evalfile과 같은 뜻). 처리기 안에는 파일이 없다. */
static t_canvas *pde_open_text(const char *text, int len, const char *name) {
  t_binbuf *b = binbuf_new();
  t_pd *bounda = gensym("#A")->s_thing, *boundn = s__N.s_thing, *before = s__X.s_thing;
  t_canvas *x = 0;
  int dspstate = canvas_suspend_dsp();
  glob_setfilename(0, gensym(name), gensym("."));
  binbuf_text(b, text, len);
  gensym("#A")->s_thing = 0; s__N.s_thing = &pd_canvasmaker;
  binbuf_eval(b, 0, 0, 0);
  if (s__X.s_thing && s__X.s_thing != before && *s__X.s_thing == canvas_class) {
    x = (t_canvas *)s__X.s_thing;
    canvas_initbang(x);
    pd_vmess(&x->gl_pd, gensym("pop"), "i", 0);
    canvas_loadbang(x);
  }
  gensym("#A")->s_thing = bounda; s__N.s_thing = boundn;
  glob_setfilename(0, &s_, &s_);
  binbuf_free(b);
  canvas_resume_dsp(dspstate);
  return x;
}

static const char PDE_HOST[] =
  "#N canvas 0 50 450 300 host 0;\n"
  "#N canvas 0 50 480 320 canvas 0;\n"
  "#X restore 20 20 pd canvas;\n";

int pde_libs_setup(void); int pde_libs_cyclone(void); int pde_libs_else(void);
/* ---- 내보내는 함수(wasm export · 네이티브 host.c) ---- */
int pde_init(int rate) {
  if (pde_ready) return 1;
  pde_rate = rate > 0 ? rate : 48000;
  libpd_set_printhook(pde_print);
  libpd_set_floathook(pde_floathook);
  libpd_set_listhook(pde_listhook);
  libpd_init();
  { /* PD-LIBS-01: 함께 지은 cyclone·ELSE(libs/pd_libs.c) — 초기화 때 한 번, 오디오 블록과 무관.
       cyclone setup은 올릴 때 안내를 pd_error로 찍는다("[cyclone/clip~] is deprecated …" 30여 줄). 바깥 Pd는 그 물체를 처음 쓸 때 한 번 보이지만
       정적 링크는 전부 시작 때 나와 콘솔(오류 검사·dsptest lint)을 덮는다 → 그 줄만 버린다(그 안내는 objects.json semantic_diff·LIBS.md에 있음). */
    int before = pde_loglen;
    pde_libs_setup();
    if (pde_loglen >= before) { pde_loglen = before; pde_log[before] = 0; }
  }
  libpd_init_audio(0, 2, pde_rate);
  pde_host = pde_open_text(PDE_HOST, (int)strlen(PDE_HOST), "host.pd");
  if (!pde_host || !gensym("pd-canvas")->s_thing) return 0;
  { int i; for (i = 0; i < PDE_ATN; i++) { pde_atq[i].clk = clock_new(&pde_atq[i], (t_method)pde_at_tick); clock_setunit(pde_atq[i].clk, 1, 1); pde_atq[i].busy = 0; } }
  pde_ready = 1;
  return 1;
}
/* PD-LIBS-01: 이름을 받은 라이브러리 생성자 수 — 0이면 라이브러리 없는 판(앱이 cyclone/ELSE 상자를 쓸 수 있는지 묻는 곳) */
int pde_libs_count(int which) { return which == 0 ? pde_libs_cyclone() : which == 1 ? pde_libs_else() : pde_libs_cyclone() + pde_libs_else(); }
char *pde_inbuf(void) { return pde_buf; }
int pde_inbuf_size(void) { return PDE_BUF; }
char *pde_replybuf(void) { return pde_reply; }
float *pde_outbuf(void) { return pde_out; }
int pde_maxframes(void) { return PDE_MAXFRAMES; }
int pde_blocksize(void) { return libpd_blocksize(); }

static void pde_set_dsp(int on) {
  t_atom a; SETFLOAT(&a, on ? 1 : 0);
  pd_typedmess(gensym("pd")->s_thing, gensym("dsp"), 1, &a);
  pde_dsp = on ? 1 : 0;
}

/* FUDI 글(pde_buf 앞 len바이트)을 mcp_host.pd와 같은 뜻으로 처리. 돌려줌: 처리한 메시지 수(<0이면 앞에서 멈춘 자리) */
int pde_fudi(int len) {
  t_binbuf *b; int n, i, start = 0, count = 0; t_atom *v;
  t_pd *canvas;
  if (!pde_ready || len < 0 || len >= PDE_BUF) return -1;
  canvas = gensym("pd-canvas")->s_thing;
  if (!canvas) return -1;
  b = binbuf_new();
  binbuf_text(b, pde_buf, len);
  n = binbuf_getnatom(b); v = binbuf_getvec(b);
  for (i = 0; i <= n; i++) {
    if (i == n || v[i].a_type == A_SEMI) {
      int m = i - start; t_atom *a = v + start;
      if (m > 0) {
        if (a[0].a_type == A_SYMBOL && !strcmp(a[0].a_w.w_symbol->s_name, "__dsp")) {
          pde_set_dsp(m > 1 && atom_getfloat(&a[1]) != 0);
        } else if (a[0].a_type == A_SYMBOL && !strcmp(a[0].a_w.w_symbol->s_name, "__send")) {
          if (m >= 3 && a[1].a_type == A_SYMBOL && a[1].a_w.w_symbol->s_thing) {
            t_pd *to = a[1].a_w.w_symbol->s_thing;
            if (a[2].a_type == A_SYMBOL) pd_typedmess(to, a[2].a_w.w_symbol, m - 3, a + 3);
            else pd_list(to, &s_list, m - 2, a + 2);
          } else if (m == 2 && a[1].a_type == A_SYMBOL && a[1].a_w.w_symbol->s_thing) pd_bang(a[1].a_w.w_symbol->s_thing);
        } else if (a[0].a_type == A_SYMBOL) {
          pd_typedmess(canvas, a[0].a_w.w_symbol, m - 1, a + 1);
        } else {
          pd_list(canvas, &s_list, m, a);
        }
        count++;
      }
      start = i + 1;
    }
  }
  binbuf_free(b);
  return count;
}

/* 수 하나를 [r 이름]으로(작품의 연결: 예 Blender 면적 → Pd). 이름은 pde_buf 앞 len바이트. */
int pde_float(int len, float x) {
  char name[128];
  if (len <= 0 || len >= (int)sizeof(name)) return 0;
  memcpy(name, pde_buf, len); name[len] = 0;
  return libpd_float(name, x) == 0;
}
/* FX-08: 이름 = pde_buf 앞 len바이트, 값 n개 = pde_argbuf(). frames 표본 뒤(0 이하면 바로). 돌려줌: 1 예약/보냄 · 2 칸이 차서 바로 · 0 받는 곳 없음·잘못 */
float *pde_argbuf(void) { return pde_args; }
int pde_at(int len, int n, float frames) {
  char name[128]; int i; t_atom av[PDE_ATARGS]; t_symbol *s;
  if (!pde_ready || len <= 0 || len >= (int)sizeof(name) || n < 1 || n > PDE_ATARGS) return 0;
  memcpy(name, pde_buf, len); name[len] = 0; s = gensym(name);
  if (!s->s_thing) return 0;
  for (i = 0; i < n; i++) SETFLOAT(&av[i], pde_args[i]);
  if (!(frames > 0)) { pde_at_send(s, n, av); return 1; }
  { static int hint = 0; int k; for (k = 0; k < PDE_ATN; k++) { i = (hint + k) % PDE_ATN; if (!pde_atq[i].busy) break; } if (k == PDE_ATN) { pde_at_send(s, n, av); return 2; } hint = (i + 1) % PDE_ATN; }
  pde_atq[i].busy = 1; pde_atbusy++; pde_atq[i].to = s; pde_atq[i].n = n; memcpy(pde_atq[i].av, av, sizeof(t_atom) * n);
  clock_delay(pde_atq[i].clk, frames);
  return 1;
}
int pde_at_free(void) { return PDE_ATN - pde_atbusy; }
/* (검토 ⑩) pd-canvas 상자를 앞에서부터 n개까지 지움 → 1 더 있음 · 0 다 지움 · -1 캔버스 없음. 큰 패치 'clear'(VM 상자 800개 12~37 ms)를 블록마다 조금씩 나누려고.
   glist_clear와 같은 glist_delete(연결·[r] 묶음 풀기 포함) — 앱은 DSP를 끈 뒤 부른다(상자마다 DSP 다시 짜지 않게). */
int pde_clear_some(int n) {
  t_glist *gl; t_gobj *y;
  if (!pde_ready || !gensym("pd-canvas")->s_thing) return -1;
  gl = (t_glist *)gensym("pd-canvas")->s_thing;
  while (n-- > 0 && (y = gl->gl_list)) glist_delete(gl, y);
  return gl->gl_list ? 1 : 0; /* (2차 검토) 남은 목록을 다 세지 않음 — 1 = 더 있음 · 0 = 다 지움 */
}
/* [s cw_out_…] 받기 시작(이름은 pde_buf) */
int pde_listen(int len) {
  char name[128];
  if (len <= 0 || len >= (int)sizeof(name)) return 0;
  memcpy(name, pde_buf, len); name[len] = 0;
  return libpd_bind(name) != 0;
}
/* 받은 값들을 "이름 값\n" 줄로 pde_reply에, 비움. 돌려줌: 글 길이 */
int pde_take(void) {
  int i, k = 0;
  for (i = 0; i < pde_qn && k < PDE_BUF - 100; i++) k += snprintf(pde_reply + k, PDE_BUF - k, "%s %.9g\n", pde_q[i].name, pde_q[i].v);
  pde_qn = 0; pde_reply[k] = 0;
  return k;
}

/* n 프레임(블록 크기의 배수) 그리기 → pde_out(스테레오 교차). DSP가 꺼져 있으면 0. */
int pde_render(int n) {
  int bs = libpd_blocksize(), ticks;
  if (!pde_ready || n <= 0 || n > PDE_MAXFRAMES || n % bs) return 0;
  ticks = n / bs;
  if (libpd_process_float(ticks, pde_in, pde_out)) return 0;
  return n;
}

/* 지금 pd-canvas의 구조를 JSON으로(구조 보기·되돌리기 기록). 돌려줌: 글 길이(<0 넘침) */
static int jesc(char *o, int cap, const char *s) {
  int k = 0;
  for (; *s && k < cap - 2; s++) {
    unsigned char c = (unsigned char)*s;
    if (c == '"' || c == '\\') { o[k++] = '\\'; o[k++] = c; }
    else if (c < 0x20) { k += snprintf(o + k, cap - k, "\\u%04x", c); }
    else o[k++] = c;
  }
  o[k] = 0; return k;
}
/* 상자 글을 FUDI로 다시 보낼 수 있는 모양으로: ';' ',' 원자는 "\;" "\,"(메시지 상자 안), 나머지는 atom_string(빈칸·특수 글자 탈출 · $ 꼴) */
static char pde_atombuf[8192];
static char *pde_atoms(t_binbuf *b, int *len) {
  int n = binbuf_getnatom(b), i, k = 0; t_atom *v = binbuf_getvec(b); char one[MAXPDSTRING];
  for (i = 0; i < n && k < (int)sizeof(pde_atombuf) - MAXPDSTRING - 4; i++) {
    if (v[i].a_type == A_SEMI) strcpy(one, "\\;");
    else if (v[i].a_type == A_COMMA) strcpy(one, "\\,");
    else {
      char raw[MAXPDSTRING]; int a = 0, c;
      atom_string(&v[i], raw, MAXPDSTRING);
      for (c = 0; raw[c] && a < MAXPDSTRING - 2; c++) { if (raw[c] == '$') one[a++] = '\\'; one[a++] = raw[c]; } /* $1 → \$1(FUDI로 다시 보낼 때 $로 읽히게) */
      one[a] = 0;
    }
    k += snprintf(pde_atombuf + k, sizeof(pde_atombuf) - k, "%s%s", i ? " " : "", one);
  }
  pde_atombuf[k] = 0; *len = k; return pde_atombuf;
}
int pde_graph(void) {
  t_canvas *gl; t_gobj *y; int k = 0, idx = 0; t_linetraverser t; t_outconnect *oc; int first = 1;
  char tmp[2048];
  if (!pde_ready || !gensym("pd-canvas")->s_thing) return -1;
  gl = (t_canvas *)gensym("pd-canvas")->s_thing;
  k += snprintf(pde_reply + k, PDE_BUF - k, "{\"dsp\":%d,\"objects\":[", pde_dsp);
  for (y = gl->gl_list; y; y = y->g_next, idx++) {
    t_object *ob = pd_checkobject(&y->g_pd);
    char *txt = 0; int tl = 0; const char *kind = "other";
    int x = 0, yy = 0, nin = 0, nout = 0;
    if (ob) {
      txt = pde_atoms(ob->te_binbuf, &tl);
      kind = ob->te_type == T_OBJECT ? "obj" : ob->te_type == T_MESSAGE ? "msg" : ob->te_type == T_ATOM ? "atom" : ob->te_type == T_TEXT ? "text" : "other";
      x = ob->te_xpix; yy = ob->te_ypix; nin = obj_ninlets(ob); nout = obj_noutlets(ob);
    }
    if (txt) { int m = tl < (int)sizeof(tmp) - 1 ? tl : (int)sizeof(tmp) - 1; memcpy(tmp, txt, m); tmp[m] = 0; } else tmp[0] = 0;
    k += snprintf(pde_reply + k, PDE_BUF - k, "%s{\"i\":%d,\"kind\":\"%s\",\"x\":%d,\"y\":%d,\"in\":%d,\"out\":%d,\"ok\":%d,\"text\":\"", first ? "" : ",", idx, kind, x, yy, nin, nout, ob ? (pd_class(&y->g_pd) != text_class || ob->te_type != T_OBJECT ? 1 : 0) : 0);
    if (k > PDE_BUF - 4200) return -2;
    k += jesc(pde_reply + k, PDE_BUF - k, tmp);
    k += snprintf(pde_reply + k, PDE_BUF - k, "\"}");
    first = 0;
  }
  k += snprintf(pde_reply + k, PDE_BUF - k, "],\"connections\":[");
  first = 1;
  linetraverser_start(&t, gl);
  while ((oc = linetraverser_next(&t))) {
    if (k > PDE_BUF - 100) return -2;
    k += snprintf(pde_reply + k, PDE_BUF - k, "%s[%d,%d,%d,%d]", first ? "" : ",",
      canvas_getindex(gl, &t.tr_ob->te_g), t.tr_outno, canvas_getindex(gl, &t.tr_ob2->te_g), t.tr_inno);
    first = 0;
  }
  k += snprintf(pde_reply + k, PDE_BUF - k, "]}");
  return k;
}

/* 저장·되돌리기는 pde_graph(구조 JSON)로 한다: 앱이 그 JSON에서 clear·obj·msg·floatatom·connect FUDI를 다시 만들어 pde_fudi로 짓는다
   (Pd의 canvas_saveto는 내보내지 않는 static이라 쓰지 않음). */
int pde_clear(void) {
  if (!pde_ready || !gensym("pd-canvas")->s_thing) return 0;
  pd_typedmess(gensym("pd-canvas")->s_thing, gensym("clear"), 0, 0);
  return 1;
}
/* Pd 인쇄 글(오류 포함) → pde_reply, 비움 */
int pde_takelog(void) {
  int n = pde_loglen; memcpy(pde_reply, pde_log, n + 1); pde_loglen = 0; pde_log[0] = 0; return n;
}
int pde_dsp_on(void) { return pde_dsp; }
