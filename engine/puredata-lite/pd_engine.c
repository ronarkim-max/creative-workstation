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
#include "s_stuff.h"

extern t_class *text_class; /* g_text.c — 만들기에 실패한 상자(빨간 점선)는 이 class의 T_OBJECT */
#define PDE_MAXFRAMES 4096
#define PDE_BUF (256 * 1024)
#define PDE_OUTQ 256
/* RUE P1-io(Pd 통합 엔진 계획 §8): [adc~] 입력·다채널 [dac~] 출력 상한. 처음은 예전 그대로 입력 0 · 출력 2(pde_init) — pde_io로 바꿀 때만 다름 */
#define PDE_MAXCH 8

static float pde_in[PDE_MAXFRAMES * PDE_MAXCH];
static float pde_out[PDE_MAXFRAMES * PDE_MAXCH];
static int pde_nin = 0, pde_nout = 2;
static char pde_buf[PDE_BUF];      /* 들어오는 글(FUDI·패치 글) */
static char pde_reply[PDE_BUF];    /* 나가는 글(구조 JSON·인쇄) */
static char pde_log[16384]; static int pde_loglen = 0;
static int pde_rate = 48000, pde_ready = 0, pde_dsp = 0;
static t_canvas *pde_host = 0;
/* D1 3차 검토 N1′(12-02) — 사람이 볼 수 없고 지울 수 없는 엔진 상태가 작품 파일에서 생기는 길을 닫음:
   · 사용자 캔버스는 이름(pd-canvas)이 아니라 포인터로 찾음(사용자 [pd canvas] 하위 패치가 같은 이름에 묶여도 엔진이 헷갈리지 않음)
   · host 캔버스의 이름(pd-host·pd-host.pd)을 풂 → 패치 안 메시지([; pd-host …(·[s pd-host])로 닿지 않음
   · '#N'은 엔진이 짓는 동안(__pdx · pde_open_text)만 캔버스 만들기 — 실행 중 [; #N canvas …(로 숨은 맨 위 캔버스를 만들지 못함
   · 'pd' 받는 쪽 앞에 거르개: 허락한 명령(dsp·ping·version·perf·compatibility·key·finderror)만 넘김 — quit·open·menunew·설정 창 등은 막고 로그에 이유
   · 지우기·다시 짓기 때 host 안 사용자 캔버스 밖 것 + 주인 없는 맨 위 캔버스(host 빼고)를 모두 지움(pde_sweep) · 지운 수는 pde_hidden_swept()
   동적 패칭 자체(사용자 캔버스·하위 패치 안 — 보이고 다시 짓기 때 지워짐)는 Pd 창작 기법이라 그대로 둔다. */
static t_canvas *pde_user = 0;
static t_pd *pde_pdglob = 0;
static t_class *pdguard_class = 0;
static int pde_swept = 0, pde_blocked = 0;
/* 검토 4차 D1-4-1: 'pd' 허락 목록 명령이 바꾸는 **프로세스 전역 값** — 켤 때 값을 적어 두고 지우기·다시 짓기 때 되돌림(그 패치 안에서는 그대로 씀).
   compatibility → pd_compatibilitylevel(osc~·cos~ 표·d_math·d_filter… 뜻이 바뀜) · perf → sys_perf. 나머지 허락 명령은 전역 값을 남기지 않음:
   dsp(앱이 다시 짓기마다 __dsp로 정함) · ping · finderror(찾기만) · key(그 엔진 안 [key]로 보내기만) · version(파일 판 경고를 줄이는 셈만 — 소리·구조와 무관) */
extern int sys_perf;
static int pde_compat0 = 0, pde_perf0 = 0, pde_reset = 0;
static void pde_globals_reset(void) {
  int r = 0;
  if (pd_compatibilitylevel != pde_compat0) { int d = canvas_suspend_dsp(); pd_compatibilitylevel = pde_compat0; canvas_resume_dsp(d); r++; }
  if (sys_perf != pde_perf0) { sys_perf = pde_perf0; r++; }
  pde_reset += r;
}
int pde_globals_reset_count(void) { return pde_reset; }
static void pdguard_anything(t_pd *x, t_symbol *s, int argc, t_atom *argv) {
  static const char *allow[] = { "dsp", "ping", "version", "perf", "compatibility", "key", "finderror", 0 }; /* 4차: audiostatus는 wasm에서 없는 오디오 장치 함수를 불러 트랩 → 막음 */
  int i; (void)x;
  for (i = 0; allow[i]; i++) if (!strcmp(s->s_name, allow[i])) { if (pde_pdglob) pd_typedmess(pde_pdglob, s, argc, argv); return; }
  pde_blocked++;
  post("cw-blocked: pd %s (global command outside this track - not allowed in the app's Pd)", s->s_name);
}
/* 엔진(앱·시험 서버)이 host에 일부러 둔 것만 남김 — 패치는 host에 닿지 못하므로 여기 들 수 없음 */
#define PDE_KEEPN 4
static t_gobj *pde_keep[PDE_KEEPN]; static int pde_keepn = 0;
void pde_host_keep_last(void) { t_gobj *y, *last = 0; if (!pde_host) return; for (y = pde_host->gl_list; y; y = y->g_next) last = y; if (last && pde_keepn < PDE_KEEPN) pde_keep[pde_keepn++] = last; }
static int pde_kept(t_gobj *y) { int i; for (i = 0; i < pde_keepn; i++) if (pde_keep[i] == y) return 1; return 0; }
/* 엔진이 켜질 때 이미 있던 맨 위 캔버스(Pd 자신의 숨은 틀 캔버스 _float_template 등 · 라이브러리 것)는 지우지 않음 — 그 뒤 패치가 만든 것만 */
#define PDE_TOPN 64
static t_canvas *pde_top0[PDE_TOPN]; static int pde_top0n = 0;
static int pde_top_kept(t_canvas *c) { int i; for (i = 0; i < pde_top0n; i++) if (pde_top0[i] == c) return 1; return 0; }
static void pde_defs_clear(void);
static int pde_sweep(void) {
  int n = 0; t_gobj *y, *nx; t_canvas *c, *cn;
  if (pde_host && pde_user) for (y = pde_host->gl_list; y; y = nx) { nx = y->g_next; if (y != &pde_user->gl_gobj && !pde_kept(y)) { glist_delete(pde_host, y); n++; } }
  for (c = pd_getcanvaslist(); c; c = cn) { cn = c->gl_next; if (c != pde_host && !c->gl_owner && !pde_top_kept(c)) { pd_free(&c->gl_pd); n++; } }
  pde_globals_reset();
  pde_defs_clear(); /* RUE P2 검토 P2-1: 작품 정의 표도 숨은 상태 — 지우기·다시 짓기 뒤 옛 정의가 남지 않게(머리글은 늘 지우기 뒤에 옴) */
  pde_swept += n; return n;
}
/* 지금까지 지운 숨은 엔진 상태 수 · 막은 'pd' 전역 명령 수(앱이 구조 칸·로그에 정직하게 보임) */
int pde_hidden_swept(void) { return pde_swept; }
int pde_pd_blocked(void) { return pde_blocked; }

/* Pd → 앱: [s cw_out_<이름>] 으로 보낸 수. 앱이 pde_take로 가져감(작품의 연결 재료). */
typedef struct { char name[64]; float v; } pde_val;
static pde_val pde_q[PDE_OUTQ]; static int pde_qn = 0;

static void pde_print(const char *s) {
  int n = (int)strlen(s);
  if (pde_loglen + n >= (int)sizeof(pde_log) - 1) { pde_loglen = 0; } /* 넘치면 처음부터(오래된 인쇄 버림) */
  memcpy(pde_log + pde_loglen, s, n); pde_loglen += n; pde_log[pde_loglen] = 0;
}
/* RUE-13 P1-msg(Pd 통합 엔진 계획 §10) Pd → 앱 사건 큐: 듣는 [s cw_out_…]에 온 메시지 하나하나를 Pd 논리 시각(엔진 프레임)·순번과 함께 잃지 않고 쌓는다.
   칸 둘(검토 1차 4): 진짜 사건(bang·symbol·list·anything — pde_ev 1024)과 수(float — pde_fev 1024)를 따로 둬서 연속 수가 사건 칸을 다투지 않게(사건이 굶지 않음).
   순번은 둘이 같이 씀(읽을 때 순번 차례로 합침). 이름별 마지막 수(연속 값 pde_q)는 예전 그대로 따로.
   넘치면 그 칸의 앞 것을 지키고 새 것을 버리며 칸마다 버린 수를 셈 · 원자가 PDE_EVARGS보다 많으면 앞 것만 담고 원래 길이(more).
   시각 = 기준 프레임(pde_frame이 그 블록 처음에 '지금 Pd 논리 시간 = 이 프레임'으로 맞춤 — 그리기 전 바로 보내는 메시지도 그 기준, 검토 1차 1) + 기준부터 지난 Pd 논리 시간(표본). */
#define PDE_EVN 1024
#define PDE_FEVN 1024
#define PDE_EVARGS 32
typedef struct { t_symbol *name; t_symbol *sel; double frame, raw; int seq; int n; int more; t_atom av[PDE_EVARGS]; } pde_ev_t;
typedef struct { t_symbol *name; double frame, raw; int seq; float v; } pde_fev_t;
static pde_ev_t pde_ev[PDE_EVN];
static pde_fev_t pde_fev[PDE_FEVN];
static int pde_evn = 0, pde_evdrop = 0, pde_fevn = 0, pde_fevdrop = 0, pde_evseq = 0;
static double pde_fbase = 0, pde_fnext = 0, pde_rstart = 0;
/* 기준부터 지난 표본. Pd는 블록마다 (64/표본율)×TIMEUNITPERSECOND를 더하고 시계 시각도 단위×지연으로 셈 — 둘 다 이진수로 딱 안 떨어져
   정수 표본에서 아주 조금 어긋난다(검토 1차 7: 시험 pd-msg '정수 시각 오차'가 1분 동안의 최대 어긋남을 재어 1e-7 미만임을 확인) → 1e-6 안이면 정수로.
   일부러 낸 분수 시각(clock_delay 2.5 · 0.001 표본 …)은 1e-6보다 멀어 그대로. raw는 맞추기 전 값(시험이 오차를 잼). */
static double pde_since(double *raw) {
  double d = clock_gettimesincewithunits(pde_rstart, 1, 1), r = (double)(long long)(d + (d < 0 ? -0.5 : 0.5));
  *raw = pde_fbase + d;
  if (d - r < 1e-6 && r - d < 1e-6) d = r;
  return pde_fbase + d;
}
static void pde_event(const char *recv, t_symbol *sel, int argc, t_atom *argv) {
  pde_ev_t *e; int n;
  pde_evseq++;
  if (pde_evn >= PDE_EVN) { pde_evdrop++; return; }
  e = &pde_ev[pde_evn++];
  e->name = gensym(recv); /* 듣는 이름 = 이미 있는 기호(찾기만 — 할당 없음) */
  e->sel = sel; e->seq = pde_evseq; e->more = argc;
  e->frame = pde_since(&e->raw);
  n = argc < PDE_EVARGS ? argc : PDE_EVARGS; e->n = n;
  if (n > 0) memcpy(e->av, argv, sizeof(t_atom) * n);
}
static void pde_fevent(const char *recv, float x) {
  pde_fev_t *e;
  pde_evseq++;
  if (pde_fevn >= PDE_FEVN) { pde_fevdrop++; return; }
  e = &pde_fev[pde_fevn++];
  e->name = gensym(recv); e->seq = pde_evseq; e->v = x; e->frame = pde_since(&e->raw);
}
static void pde_floathook(const char *recv, float x) {
  int i;
  pde_fevent(recv, x); /* 수 사건은 따로 칸 */
  for (i = 0; i < pde_qn; i++) if (!strcmp(pde_q[i].name, recv)) { pde_q[i].v = x; return; } /* 같은 이름은 마지막 값 */
  if (pde_qn < PDE_OUTQ) { strncpy(pde_q[pde_qn].name, recv, 63); pde_q[pde_qn].name[63] = 0; pde_q[pde_qn].v = x; pde_qn++; }
}
static void pde_banghook(const char *recv) { pde_event(recv, &s_bang, 0, 0); }
static void pde_symbolhook(const char *recv, const char *sym) { t_atom a; SETSYMBOL(&a, gensym(sym)); pde_event(recv, &s_symbol, 1, &a); }
static void pde_messagehook(const char *recv, const char *msg, int argc, t_atom *argv) { pde_event(recv, gensym(msg), argc, argv); }
/* PD-SNAP-01: 이 판 Pd(0.56)의 [snapshot~](다채널)은 bang에 outlet_list로 답한다(d_ctl.c snapshot_tilde_bang) — 수 하나도 원소 하나짜리 list.
   libpd 수신자는 list를 listhook으로만 넘기므로 floathook만 있으면 [snapshot~] → [s cw_out_…] 값이 버려졌다([f]·[print]는 list를 수로 받음).
   Pd 자신의 규칙(pd_defaultlist: 원소 하나인 수 list = 그 수)과 같게, 수 하나짜리 list만 수로 받는다. 원소가 여럿인 list(다채널 [snapshot~] 등)는
   지금처럼 받지 않음 — 한 이름에 한 값인 장부 모양을 바꾸지 않음(한계로 기록). 할당·잠금 없음(소리 스레드 안전 그대로). */
static void pde_listhook(const char *recv, int argc, t_atom *argv) {
  if (argc == 1 && argv[0].a_type == A_FLOAT) pde_floathook(recv, argv[0].a_w.w_float);
  else pde_event(recv, &s_list, argc, argv); /* P1-msg: 여럿·글 섞인 list는 사건 큐로(연속 값 장부 모양은 그대로) */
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

/* RUE-13 P1-msg 앱 → Pd: symbol·list(수와 글 섞임)·bang·anything을 표본 시각과 함께. pde_at(수만)은 손대지 않고 옆에 둔다(기존 길 비트 같음).
   뜻은 FUDI `; 이름 원자…`(pde_fudi __send)와 같다: 원자 0개 = bang · 첫 원자가 글이면 그 글이 선택자(symbol x · set 3 · foo …) ·
   수 하나 = pd_float(pde_at과 같음) · 그 밖 = list. 칸(시계·원자)은 pde_init에서 미리 — 소리 스레드에서 할당 없음.
   처음 보는 글은 gensym이 Pd 기호표에 한 번 넣는다(같은 글을 다시 보내면 찾기만). 상한: 원자 PDE_MSGARGS · 글 PDE_SYMMAX-1바이트 · 예약 PDE_MSGN */
#define PDE_MSGN 256
#define PDE_MSGARGS 32
#define PDE_SYMMAX 128
typedef struct { t_clock *clk; t_symbol *to; t_symbol *sel; int n; int busy; t_atom av[PDE_MSGARGS]; } pde_msg_t;
static pde_msg_t pde_msgq[PDE_MSGN];
static int pde_msgbusy = 0;
/* 앱이 쓰는 칸: 원자마다 [종류(0 수 · 1 글), 글 시작(pde_buf 안), 글 길이] · 수 */
static int pde_mmeta[PDE_MSGARGS * 3];
static float pde_mnum[PDE_MSGARGS];
static void pde_msg_send(t_symbol *s, t_symbol *sel, int n, t_atom *av) {
  t_pd *to = s->s_thing;
  if (!to) return;
  if (sel) pd_typedmess(to, sel, n, av);
  else if (n == 0) pd_bang(to);
  else if (n == 1 && av[0].a_type == A_FLOAT) pd_float(to, av[0].a_w.w_float);
  else pd_list(to, &s_list, n, av);
}
static void pde_msg_tick(pde_msg_t *e) { e->busy = 0; pde_msgbusy--; pde_msg_send(e->to, e->sel, e->n, e->av); }
/* (검토 2차 1) 앱이 보낸 글로 Pd 기호표에 새 기호를 만드는 수의 상한: 엔진 하나에 PDE_NEWSYM_MAX개. 새 기호 하나 = getbytes 둘
   (t_symbol 12바이트(wasm32) + 글 길이+1 ≤ 128) — 상한까지 많아야 약 4096 × 140 = 573 KB(할당기 머리 빼고). 넘으면 그 메시지를 거절(−4, 앱이 셈).
   이미 있는 기호인지는 Pd gensym과 같은 표를 같은 djb2 해시로 찾기만(만들지 않음 — m_class.c dogensym을 따라 씀, Pd 판 f009fd8 고정). */
#define PDE_NEWSYM_MAX 4096
static int pde_newsym = 0;
static t_symbol *pde_symfind(const char *s) {
  unsigned int hash = 5381; const char *s2 = s; t_symbol *sym;
  while (*s2) { hash = ((hash << 5) + hash) + *s2; s2++; }
  for (sym = pd_this->pd_symhash[hash & (SYMTABHASHSIZE - 1)]; sym; sym = sym->s_next) if (!strcmp(sym->s_name, s)) return sym;
  return 0;
}
/* 있으면 그것, 없으면 상한 안에서만 새로(못 만들면 0) */
static t_symbol *pde_sym(const char *s) {
  t_symbol *x = pde_symfind(s);
  if (x) return x;
  if (pde_newsym >= PDE_NEWSYM_MAX) return 0;
  pde_newsym++; return gensym(s);
}
int pde_newsym_count(void) { return pde_newsym; }
/* (검토 3차 2) 준비 단계: pde_buf 앞 len바이트 글을 기호로 미리 등록(이미 있으면 찾기만). 커널이 메시지를 **받을 때**(처리기 메시지 처리 — 그리기 밖) 불러,
   그리기(process) 안 pde_msg는 늘 있는 기호만 찾게 한다. 돌려줌: 1 있음/만듦 · 0 상한(PDE_NEWSYM_MAX) · −1 잘못 */
int pde_presym(int len) {
  char one[PDE_SYMMAX];
  if (!pde_ready || len <= 0 || len >= PDE_SYMMAX) return -1;
  memcpy(one, pde_buf, len); one[len] = 0;
  return pde_sym(one) ? 1 : 0;
}
/* (검토 4차 3) 미리 등록 전에 보는 것 — 만들지 않음: pde_buf 앞 len바이트 글이 이미 기호인가(1/0) · 그 이름의 [r]가 있나(1/0) */
int pde_symknown(int len) { char one[PDE_SYMMAX]; if (!pde_ready || len <= 0 || len >= PDE_SYMMAX) return 0; memcpy(one, pde_buf, len); one[len] = 0; return pde_symfind(one) ? 1 : 0; }
int pde_hasrecv(int len) { char one[PDE_SYMMAX]; t_symbol *x; if (!pde_ready || len <= 0 || len >= PDE_SYMMAX) return 0; memcpy(one, pde_buf, len); one[len] = 0; x = pde_symfind(one); return x && x->s_thing ? 1 : 0; }
/* 수 사건의 선택자 기호 주소(&s_float) — 앱이 이름을 몰라도 수 사건을 가르게 */
double pde_sfloat(void) { return (double)(size_t)&s_float; }
int pde_newsym_max(void) { return PDE_NEWSYM_MAX; }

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

/* ---- RUE P2(12-02): 작품 안 정의(abstraction·[clone] 정의)를 **파일 없이** — 앱이 정본 defs(판 고정)를 `__pdd` 문장으로 넣고,
   Pd가 모르는 이름의 상자를 만들 때 loader가 그 이름의 정의가 있으면 Pd의 abstraction 가짜 클래스와 같은 꼴(class_new · A_GIMME)을 등록,
   만들 때는 Pd의 do_create_abstraction + binbuf_evalfile과 같은 차례로 정의 글을 평가(canvas_setargs → glob_setfilename → #N·#A 묶기 → eval →
   canvas_popabstraction). 그래서 $0(인스턴스마다 새로)·$1…(인자)·중첩·[clone](pd_objectmaker 길)·"자기 안에서 자기 열기" 막기가 Pd와 같음.
   내장 클래스 이름은 Pd처럼 내장이 이김(loader까지 오지 않음). 정의 글은 엔진 표에만(캔버스·이름 묶기 없음 — 지우기와 무관, 다음 `__pdd`가 바꿈).
   `__pdd b <이름>` 시작 · `__pdd t h<16진>` 덧붙임(Pd 원자 길이 1000자 상한 — 조각) · `__pdd e` 끝(같은 이름이면 바꿈) · `__pdd x` 모두 지움. */
#define PDE_DEFN 128
typedef struct { t_symbol *name; char *text; int len; int cls; } pde_def_t;
static pde_def_t pde_defs[PDE_DEFN]; static int pde_defn = 0;
static char *pdd_acc = 0; static int pdd_len = 0, pdd_cap = 0; static t_symbol *pdd_name = 0;
void canvas_popabstraction(t_canvas *x);
int pd_setloadingabstraction(t_symbol *sym);
/* 표를 비움(글 해제 · 칸 0) — 128칸은 '한 번에 가진 정의 수'(RUE P2 검토 P2-3: 엔진 수명 동안 쌓이지 않음) */
static void pde_defs_clear(void) { int i; for (i = 0; i < pde_defn; i++) { free(pde_defs[i].text); pde_defs[i].text = 0; pde_defs[i].len = 0; } pde_defn = 0; }
static pde_def_t *pde_def_find(t_symbol *s) { int i; for (i = 0; i < pde_defn; i++) if (pde_defs[i].name == s) return &pde_defs[i]; return 0; }
static t_pd *pde_abs_create(t_symbol *s, int argc, t_atom *argv) {
  pde_def_t *d = pde_def_find(s);
  t_pd *was, *bn, *ba; t_binbuf *b; char fn[MAXPDSTRING]; int dsp;
  if (!d || !d->len) { pd_error(0, "%s: no definition in this work (cw)", s->s_name); pd_this->pd_newest = 0; return 0; }
  if (pd_setloadingabstraction(s)) { pd_error(0, "%s: can't load abstraction within itself", s->s_name); pd_this->pd_newest = 0; return 0; }
  was = s__X.s_thing; bn = s__N.s_thing; ba = gensym("#A")->s_thing;
  dsp = canvas_suspend_dsp();
  canvas_setargs(argc, argv);
  snprintf(fn, sizeof fn, "%s.pd", s->s_name);
  glob_setfilename(0, gensym(fn), gensym("/cw-defs"));
  b = binbuf_new(); binbuf_text(b, d->text, d->len);
  gensym("#A")->s_thing = 0; s__N.s_thing = &pd_canvasmaker;
  binbuf_eval(b, 0, 0, 0);
  if (s__X.s_thing && *s__X.s_thing == canvas_class) canvas_initbang((t_canvas *)(s__X.s_thing));
  gensym("#A")->s_thing = ba; s__N.s_thing = bn;
  glob_setfilename(0, &s_, &s_);
  binbuf_free(b);
  canvas_resume_dsp(dsp);
  if (s__X.s_thing && was != s__X.s_thing) canvas_popabstraction((t_canvas *)(s__X.s_thing)); else s__X.s_thing = was;
  canvas_setargs(0, 0);
  return pd_this->pd_newest;
}
static int pde_abs_loader(t_canvas *canvas, const char *classname, const char *path) {
  pde_def_t *d = pde_def_find(gensym(classname)); (void)canvas; (void)path;
  if (!d || !d->len) return 0;
  /* 클래스는 Pd가 못 지움 — 이전 짓기에서 이미 등록된 이름이면 다시 등록하지 않음(창조자가 지금 표에서 정의를 찾음) */
  if (!d->cls) { if (!zgetfn(&pd_objectmaker, d->name)) class_new(d->name, (t_newmethod)pde_abs_create, 0, 0, 0, A_GIMME, 0); d->cls = 1; }
  return 1;
}
static int pde_hexval(int c) { return c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : c >= 'A' && c <= 'F' ? c - 'A' + 10 : -1; }
static void pdd_stmt(t_atom *a, int m) {
  const char *op = m > 1 && a[1].a_type == A_SYMBOL ? a[1].a_w.w_symbol->s_name : "";
  if (!strcmp(op, "b") && m > 2 && a[2].a_type == A_SYMBOL) { pdd_name = a[2].a_w.w_symbol; pdd_len = 0; }
  else if (!strcmp(op, "t") && pdd_name && m > 2 && a[2].a_type == A_SYMBOL && a[2].a_w.w_symbol->s_name[0] == 'h') {
    const char *h = a[2].a_w.w_symbol->s_name + 1; int n = (int)strlen(h) / 2, i;
    if (pdd_len + n + 1 > pdd_cap) { int nc = (pdd_len + n + 1) * 2; char *q = (char *)realloc(pdd_acc, nc); if (!q) { pdd_name = 0; return; } pdd_acc = q; pdd_cap = nc; }
    for (i = 0; i < n; i++) { int x = pde_hexval(h[2 * i]), y = pde_hexval(h[2 * i + 1]); if (x < 0 || y < 0) { pdd_name = 0; return; } pdd_acc[pdd_len++] = (char)(x * 16 + y); }
  } else if (!strcmp(op, "e") && pdd_name) {
    pde_def_t *d = pde_def_find(pdd_name);
    if (!d && pde_defn < PDE_DEFN) { d = &pde_defs[pde_defn++]; d->name = pdd_name; d->text = 0; d->len = 0; d->cls = 0; }
    else if (!d) pd_error(0, "__pdd: definition table full (%d) — %s not stored (cw)", PDE_DEFN, pdd_name->s_name);
    if (d) { char *t = (char *)malloc(pdd_len + 1); if (t) { memcpy(t, pdd_acc, pdd_len); t[pdd_len] = 0; free(d->text); d->text = t; d->len = pdd_len; } }
    pdd_name = 0; pdd_len = 0;
  } else if (!strcmp(op, "x")) { pde_defs_clear(); pdd_name = 0; } /* 클래스는 남음(Pd가 못 지움) — 정의가 없으면 만들 때 이유와 함께 실패 */
}
/* 지금 엔진이 가진 정의 수(시험·진단) */
int pde_defs_count(void) { int i, n = 0; for (i = 0; i < pde_defn; i++) if (pde_defs[i].len) n++; return n; }

int pde_libs_setup(void); int pde_libs_cyclone(void); int pde_libs_else(void);
/* ---- 내보내는 함수(wasm export · 네이티브 host.c) ---- */
int pde_init(int rate) {
  if (pde_ready) return 1;
  pde_rate = rate > 0 ? rate : 48000;
  libpd_set_printhook(pde_print);
  libpd_set_floathook(pde_floathook);
  libpd_set_listhook(pde_listhook);
  libpd_set_banghook(pde_banghook); libpd_set_symbolhook(pde_symbolhook); libpd_set_messagehook(pde_messagehook); /* P1-msg: 사건 큐 */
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
  if (!pde_host || !gensym("pd-canvas")->s_thing || *gensym("pd-canvas")->s_thing != canvas_class) return 0;
  pde_user = (t_canvas *)gensym("pd-canvas")->s_thing;
  pde_compat0 = pd_compatibilitylevel; pde_perf0 = sys_perf; /* 4차: 되돌릴 처음 값 */
  sys_register_loader(pde_abs_loader); /* RUE P2: 작품 안 정의 */
  s__N.s_thing = 0; /* 실행 중 '#N canvas'로 숨은 맨 위 캔버스를 만들지 못하게(짓는 동안만 pdx_begin·pde_open_text가 잠깐 묶음) */
  /* '#X'(지금 캔버스)가 host에 남아 있으면 실행 중 [; #X obj …(가 숨은 host에 상자를 지음 → 풂(짓는 동안만 canvas_setcurrent가 잠깐 묶음) */
  while (s__X.s_thing == &pde_host->gl_pd || s__X.s_thing == &pde_user->gl_pd) pd_popsym(s__X.s_thing);
  if (s__X.s_thing && *s__X.s_thing == canvas_class) s__X.s_thing = 0;
  { t_canvas *c; for (c = pd_getcanvaslist(); c && pde_top0n < PDE_TOPN; c = c->gl_next) if (c != pde_host) pde_top0[pde_top0n++] = c; }
  /* 엔진 안 맨 위 캔버스(host · Pd 틀 캔버스 _float_template 등 · 라이브러리 것)의 이름 묶음(pd-<이름>)을 풂 → 패치 안 메시지로 닿지 않음(3차 N1′ 부류) */
  { t_canvas *c; const char *extra[] = { "pd-host", "pd-host.pd" }; int i;
    for (c = pd_getcanvaslist(); c; c = c->gl_next) { t_symbol *q = canvas_makebindsym(c->gl_name); if (q && q->s_thing == &c->gl_pd) pd_unbind(&c->gl_pd, q); }
    for (i = 0; i < 2; i++) { t_symbol *q = gensym(extra[i]); if (q->s_thing == &pde_host->gl_pd) pd_unbind(&pde_host->gl_pd, q); } }
  { t_symbol *ps = gensym("pd");
    pde_pdglob = ps->s_thing;
    if (pde_pdglob && !pdguard_class) { pdguard_class = class_new(gensym("cw_pdguard"), 0, 0, sizeof(t_pd), CLASS_PD, 0); class_addanything(pdguard_class, (t_method)pdguard_anything); }
    if (pde_pdglob) { t_pd *g = pd_new(pdguard_class); pd_unbind(pde_pdglob, ps); pd_bind(g, ps); } }
  { int i; for (i = 0; i < PDE_ATN; i++) { pde_atq[i].clk = clock_new(&pde_atq[i], (t_method)pde_at_tick); clock_setunit(pde_atq[i].clk, 1, 1); pde_atq[i].busy = 0; } }
  { int i; for (i = 0; i < PDE_MSGN; i++) { pde_msgq[i].clk = clock_new(&pde_msgq[i], (t_method)pde_msg_tick); clock_setunit(pde_msgq[i].clk, 1, 1); pde_msgq[i].busy = 0; } }
  pde_rstart = clock_getlogicaltime();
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
/* RUE P1-io: 입력·출력 채널 수(입력 0..PDE_MAXCH · 출력 2..PDE_MAXCH). 같으면 아무것도 안 함(1). 다르면 libpd_init_audio → Pd가 소리 칸을 다시 잡고
   DSP 사슬을 다시 짬(s_audio.c sys_setchsr → canvas_update_dsp — 할당 있음: 그리기 밖, 트랙 설정이 바뀔 때만 부름). 돌려줌 1 · 0 잘못·준비 안 됨.
   교차 배치: pde_audioin = [표본0 ch0, 표본0 ch1, …] (nin개씩) · pde_outbuf = nout개씩(libpd_process_float 그대로) */
int pde_io(int nin, int nout) {
  if (!pde_ready || nin < 0 || nin > PDE_MAXCH || nout < 2 || nout > PDE_MAXCH) return 0;
  if (nin == pde_nin && nout == pde_nout) return 1;
  libpd_init_audio(nin, nout, pde_rate); pde_nin = nin; pde_nout = nout;
  return 1;
}
int pde_chans(int which) { return which ? pde_nout : pde_nin; }
int pde_maxch(void) { return PDE_MAXCH; }
float *pde_audioin(void) { return pde_in; }

static void pde_set_dsp(int on) {
  t_atom a; SETFLOAT(&a, on ? 1 : 0);
  pd_typedmess(pde_pdglob ? pde_pdglob : gensym("pd")->s_thing, gensym("dsp"), 1, &a); /* 앱의 DSP 켬·끔은 거르개를 지나지 않음 */
  pde_dsp = on ? 1 : 0;
}

/* FUDI 글(pde_buf 앞 len바이트)을 mcp_host.pd와 같은 뜻으로 처리. 돌려줌: 처리한 메시지 수(<0이면 앞에서 멈춘 자리) */
/* D1(2026-12-02 · 검토 E1·E3·E4·E5): 작품의 .pd 정본 레코드(#N canvas · #X … · #A …)를 **Pd 파일 읽기와 같은 길**로 pd-canvas 안에 짓는다.
   `__pdx 1;` = 시작(pd-canvas를 지금 캔버스로 · #N = 캔버스 만들기 · #A 비움 — pde_open_text와 같은 묶기) ·
   그 사이 '#'로 시작하는 문장 = binbuf_eval(Pd 자신의 평가 — 쉼표 · $ · 하위 캔버스 push/restore · 배열 #A 그대로) ·
   `__pdx 0;` = 끝(묶기 되돌림 + canvas_loadbang — 파일을 연 것처럼 [loadbang]). 지우기(clear)가 끝 전에 오면 닫히지 않은 캔버스를 버리고 묶기를 되돌림. */
#define PDX_MAXDEPTH 256
static int pdx_on = 0; static t_canvas *pdx_root = 0; static t_pd *pdx_boundn = 0, *pdx_bounda = 0;
static t_canvas *pdx_open[PDX_MAXDEPTH]; static int pdx_depth = 0;
static void pdx_end(int loadbang) {
  if (!pdx_on) return;
  while (pdx_depth > 0) { /* restore 전에 멈춤: 그 캔버스는 부모에 들지 않았음 — 묶기 되돌리고 버림 */
    t_canvas *c = pdx_open[--pdx_depth];
    if (s__X.s_thing == &c->gl_pd) pd_popsym(&c->gl_pd);
    pd_free(&c->gl_pd);
  }
  canvas_unsetcurrent(pdx_root);
  s__N.s_thing = pdx_boundn; gensym("#A")->s_thing = pdx_bounda;
  pdx_on = 0;
  if (loadbang) canvas_loadbang(pdx_root);
  pdx_root = 0;
}
static void pdx_begin(t_canvas *root) {
  if (pdx_on) pdx_end(0);
  pdx_root = root; pdx_on = 1; pdx_depth = 0;
  pdx_boundn = s__N.s_thing; pdx_bounda = gensym("#A")->s_thing;
  s__N.s_thing = &pd_canvasmaker; gensym("#A")->s_thing = 0;
  canvas_setcurrent(root);
}
/* 한 문장(m 원자 · 쉼표 포함)을 Pd 평가기로. 뒤에 지금 캔버스(#X)를 보고 열린 하위 캔버스 쌓기를 맞춤 */
static void pdx_eval(t_atom *a, int m) {
  t_binbuf *one = binbuf_new(); t_atom semi; t_pd *now; int k;
  binbuf_add(one, m, a); SETSEMI(&semi); binbuf_add(one, 1, &semi);
  binbuf_eval(one, 0, 0, 0);
  binbuf_free(one);
  now = s__X.s_thing;
  if (now == &pdx_root->gl_pd) { pdx_depth = 0; return; }       /* 맨 위로 돌아옴(restore) */
  for (k = pdx_depth - 1; k >= 0; k--) if (&pdx_open[k]->gl_pd == now) { pdx_depth = k + 1; return; }
  if (now && *now == canvas_class && pdx_depth < PDX_MAXDEPTH) pdx_open[pdx_depth++] = (t_canvas *)now; /* #N canvas — 새로 열림 */
}
/* 쉼표로 나뉜 한 문장을 같은 받는 쪽에(Pd 평가와 같은 뜻 — 예 `obj 10 10 print m, f 20` = 상자 + 폭). 예전에는 쉼표가 상자 안 원자로 들어갔음(D1-T02가 찾음) */
/* D1 2차 검토 N2(12-02): 평평한 글(__pdx 밖) 문장 하나 = 예전 뜻 그대로 — 쉼표는 상자 안 원자(`[expr min(1, max(0, …))]`가 깨지지 않게).
   끝의 `, f N`만 Pd 파일 읽기처럼 상자 폭(캔버스에 `f N` — 바로 앞 상자). 쉼표를 메시지 나눔으로 읽는 것은 .pd 레코드(__pdx · binbuf_eval)뿐. */
static void pde_flat(t_pd *to, t_atom *a, int m) {
  int k = m;
  if (m >= 4 && a[m - 3].a_type == A_COMMA && a[m - 2].a_type == A_SYMBOL && a[m - 2].a_w.w_symbol == gensym("f") && a[m - 1].a_type == A_FLOAT) k = m - 3;
  if (a[0].a_type == A_SYMBOL) pd_typedmess(to, a[0].a_w.w_symbol, k - 1, a + 1); else pd_list(to, &s_list, k, a);
  if (k != m) pd_typedmess(to, gensym("f"), 1, a + m - 1);
}
/* D1 2차 검토 N1: __send로 엔진의 숨은 host 캔버스·사용자 캔버스 자체를 건드리지 않음(구조 보기에 안 보이고 지울 수 없는 상자를 막음) */
static int pde_reserved(t_symbol *s) { return s == gensym("pd-host") || s == gensym("pd-host.pd") || s == gensym("pd-canvas"); }

int pde_fudi(int len) {
  t_binbuf *b; int n, i, start = 0, count = 0; t_atom *v;
  t_pd *canvas;
  if (!pde_ready || len < 0 || len >= PDE_BUF) return -1;
  canvas = pde_user ? &pde_user->gl_pd : 0;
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
        } else if (a[0].a_type == A_SYMBOL && !strcmp(a[0].a_w.w_symbol->s_name, "__pdd")) {
          pdd_stmt(a, m);
        } else if (a[0].a_type == A_SYMBOL && !strcmp(a[0].a_w.w_symbol->s_name, "__pdx")) {
          if (m > 1 && atom_getfloat(&a[1]) != 0) pdx_begin((t_canvas *)canvas); else pdx_end(1);
        } else if (pdx_on && a[0].a_type == A_SYMBOL && a[0].a_w.w_symbol->s_name[0] == '#') {
          pdx_eval(a, m);
        } else if (a[0].a_type == A_SYMBOL && !strcmp(a[0].a_w.w_symbol->s_name, "__send")) {
          if (a[1].a_type == A_SYMBOL && pde_reserved(a[1].a_w.w_symbol)) { /* 막음(아무것도 안 함) */ }
          else if (m >= 3 && a[1].a_type == A_SYMBOL && a[1].a_w.w_symbol->s_thing) {
            /* 3차: `__send pd …`은 엔진을 부리는 쪽(앱·시험 서버)의 길 — 작품 글 문법(music-pd)은 `__send pd`를 받지 않음 → 원래 'pd'로(거르개는 패치 안 메시지에만) */
            t_pd *to = (a[1].a_w.w_symbol == gensym("pd") && pde_pdglob) ? pde_pdglob : a[1].a_w.w_symbol->s_thing;
            if (a[2].a_type == A_SYMBOL) pd_typedmess(to, a[2].a_w.w_symbol, m - 3, a + 3);
            else pd_list(to, &s_list, m - 2, a + 2);
          } else if (m == 2 && a[1].a_type == A_SYMBOL && a[1].a_w.w_symbol->s_thing) pd_bang(a[1].a_w.w_symbol->s_thing);
        } else {
          int clr = a[0].a_type == A_SYMBOL && a[0].a_w.w_symbol == gensym("clear");
          if (clr) pdx_end(0);
          pde_flat(canvas, a, m);
          if (clr) pde_sweep(); /* 지우기 = 숨은 것도 모두 */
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
  memcpy(name, pde_buf, len); name[len] = 0; s = pde_symfind(name); /* 받는 이름: 없는 기호 = 받는 [r]도 없음(새로 만들지 않음) */
  if (!s || !s->s_thing) return 0;
  for (i = 0; i < n; i++) SETFLOAT(&av[i], pde_args[i]);
  if (!(frames > 0)) { pde_at_send(s, n, av); return 1; }
  { static int hint = 0; int k; for (k = 0; k < PDE_ATN; k++) { i = (hint + k) % PDE_ATN; if (!pde_atq[i].busy) break; } if (k == PDE_ATN) { pde_at_send(s, n, av); return 2; } hint = (i + 1) % PDE_ATN; }
  pde_atq[i].busy = 1; pde_atbusy++; pde_atq[i].to = s; pde_atq[i].n = n; memcpy(pde_atq[i].av, av, sizeof(t_atom) * n);
  clock_delay(pde_atq[i].clk, frames);
  return 1;
}
int pde_at_free(void) { return PDE_ATN - pde_atbusy; }

/* P1-msg 앱 → Pd 내보내는 함수. 이름 = pde_buf 앞 len바이트, 원자 n개 = pde_msgmeta()·pde_msgnum()(글은 pde_buf 안 [시작, 길이]).
   frames 표본 뒤 Pd 논리 시간(0 이하 = 바로). 돌려줌: 1 예약/보냄 · 2 칸이 차서 바로 · 0 받는 곳 없음 · −1 잘못(원자 수·글 범위·길이) · −2 엔진 준비 안 됨 · −4 새 기호 상한(PDE_NEWSYM_MAX) */
int *pde_msgmeta(void) { return pde_mmeta; }
float *pde_msgnum(void) { return pde_mnum; }
int pde_msg_max(void) { return PDE_MSGARGS; }
int pde_msg_free(void) { return PDE_MSGN - pde_msgbusy; }
int pde_msg(int len, int n, float frames) {
  char name[PDE_SYMMAX], one[PDE_SYMMAX]; t_atom av[PDE_MSGARGS]; t_symbol *s, *sel = 0; int i, k = 0;
  if (!pde_ready) return -2;
  if (len <= 0 || len >= PDE_SYMMAX || n < 0 || n > PDE_MSGARGS) return -1;
  memcpy(name, pde_buf, len); name[len] = 0; s = pde_symfind(name); /* 받는 이름: 없는 기호 = 받는 [r]도 없음(새로 만들지 않음) */
  if (!s || !s->s_thing) return 0;
  for (i = 0; i < n; i++) {
    int kind = pde_mmeta[i * 3], off = pde_mmeta[i * 3 + 1], ln = pde_mmeta[i * 3 + 2];
    if (kind == 0) { SETFLOAT(&av[k], pde_mnum[i]); k++; continue; }
    if (kind != 1 || ln <= 0 || ln >= PDE_SYMMAX || off < 0 || off > PDE_BUF - ln) return -1;
    memcpy(one, pde_buf + off, ln); one[ln] = 0;
    { t_symbol *y = pde_sym(one); if (!y) return -4; if (i == 0) sel = y; else { SETSYMBOL(&av[k], y); k++; } }
  }
  if (!(frames > 0)) { pde_msg_send(s, sel, k, av); return 1; }
  { static int hint = 0; int j; for (j = 0; j < PDE_MSGN; j++) { i = (hint + j) % PDE_MSGN; if (!pde_msgq[i].busy) break; } if (j == PDE_MSGN) { pde_msg_send(s, sel, k, av); return 2; } hint = (i + 1) % PDE_MSGN; }
  pde_msgq[i].busy = 1; pde_msgbusy++; pde_msgq[i].to = s; pde_msgq[i].sel = sel; pde_msgq[i].n = k; if (k) memcpy(pde_msgq[i].av, av, sizeof(t_atom) * k);
  clock_delay(pde_msgq[i].clk, frames);
  return 1;
}

/* P1-msg Pd → 앱 사건 읽기(보고 때). 두 칸을 순번 차례로 합쳐 pde_drain 칸(double, 미리 잡음)에 씀 — 사건마다
   [순번, 프레임, 이름 기호, 선택자 기호(수 = &s_float), 원자 수 n, 원래 길이 more, (종류 0 수·1 기호·2 그 밖, 값 — 기호는 t_symbol 주소)×n].
   기호 주소는 이 인스턴스 안에서 바뀌지 않음(Pd 기호는 지우지 않음) — 앱이 처음 본 주소만 pde_symname으로 글을 읽음.
   돌려줌: 쓴 칸 수. 버린 수는 pde_ev_dropped(0 사건 칸 · 1 수 칸), 읽은 뒤 비움은 pde_ev_clear. */
#define PDE_DRAINN (PDE_EVN * (6 + 2 * PDE_EVARGS) + PDE_FEVN * 8)
static double pde_drain[PDE_DRAINN];
double *pde_drainbuf(void) { return pde_drain; }
int pde_drain_cap(void) { return PDE_DRAINN; }
int pde_ev_count(void) { return pde_evn + pde_fevn; }
int pde_ev_cap(int which) { return which == 1 ? PDE_FEVN : PDE_EVN; }
int pde_ev_dropped(int which) { return which == 1 ? pde_fevdrop : pde_evdrop; }
int pde_ev_take(void) {
  int i = 0, j = 0, k = 0, a;
  while (i < pde_evn || j < pde_fevn) {
    if (j >= pde_fevn || (i < pde_evn && pde_ev[i].seq < pde_fev[j].seq)) {
      pde_ev_t *e = &pde_ev[i++];
      pde_drain[k++] = e->seq; pde_drain[k++] = e->frame; pde_drain[k++] = (double)(size_t)e->name; pde_drain[k++] = (double)(size_t)e->sel; pde_drain[k++] = e->n; pde_drain[k++] = e->more;
      for (a = 0; a < e->n; a++) {
        if (e->av[a].a_type == A_FLOAT) { pde_drain[k++] = 0; pde_drain[k++] = e->av[a].a_w.w_float; }
        else if (e->av[a].a_type == A_SYMBOL) { pde_drain[k++] = 1; pde_drain[k++] = (double)(size_t)e->av[a].a_w.w_symbol; }
        else { pde_drain[k++] = 2; pde_drain[k++] = 0; }
      }
    } else {
      pde_fev_t *e = &pde_fev[j++];
      pde_drain[k++] = e->seq; pde_drain[k++] = e->frame; pde_drain[k++] = (double)(size_t)e->name; pde_drain[k++] = (double)(size_t)&s_float; pde_drain[k++] = 1; pde_drain[k++] = 1;
      pde_drain[k++] = 0; pde_drain[k++] = e->v;
    }
  }
  return k;
}
char *pde_symname(double p) { return p > 0 ? ((t_symbol *)(size_t)p)->s_name : (char *)""; }
/* 시험용: i번째 사건(0 사건 칸 · 1 수 칸)의 맞추기 전 시각 */
double pde_ev_raw(int which, int i) { return which == 1 ? (i >= 0 && i < pde_fevn ? pde_fev[i].raw : 0) : (i >= 0 && i < pde_evn ? pde_ev[i].raw : 0); }
/* 비움 → 두 칸 버린 수 합(돌려준 뒤 0) */
int pde_ev_clear(void) { int d = pde_evdrop + pde_fevdrop; pde_evn = 0; pde_evdrop = 0; pde_fevn = 0; pde_fevdrop = 0; return d; }
/* 기준 프레임(엔진 프레임 — 처리기 currentFrame 꼴). 부르지 않으면 앞 그리기에 이어 셈 */
int pde_frame(double f) { pde_fbase = f; pde_fnext = f; pde_rstart = clock_getlogicaltime(); return 1; } /* 지금 Pd 논리 시간 = 엔진 프레임 f(블록 처음, 그리기·바로 보내기 전에 — 검토 1차 1) */

/* 할당 계수(시험용 관측): wasm 링크가 Pd의 getbytes·resizebytes를 이 감싸기로 돌림(build.sh --wrap, PDE_COUNT_ALLOC). 없는 판은 -1 */
static int pde_nalloc = 0;
#ifdef PDE_COUNT_ALLOC
void *__real_getbytes(size_t n); void *__real_resizebytes(void *o, size_t a, size_t b);
void *__wrap_getbytes(size_t n) { pde_nalloc++; return __real_getbytes(n); }
void *__wrap_resizebytes(void *o, size_t a, size_t b) { pde_nalloc++; return __real_resizebytes(o, a, b); }
int pde_allocs(void) { return pde_nalloc; }
#else
int pde_allocs(void) { (void)pde_nalloc; return -1; }
#endif
/* (검토 ⑩) pd-canvas 상자를 앞에서부터 n개까지 지움 → 1 더 있음 · 0 다 지움 · -1 캔버스 없음. 큰 패치 'clear'(VM 상자 800개 12~37 ms)를 블록마다 조금씩 나누려고.
   glist_clear와 같은 glist_delete(연결·[r] 묶음 풀기 포함) — 앱은 DSP를 끈 뒤 부른다(상자마다 DSP 다시 짜지 않게). */
int pde_clear_some(int n) {
  t_glist *gl; t_gobj *y;
  if (!pde_ready || !pde_user) return -1;
  gl = (t_glist *)pde_user;
  pdx_end(0); /* D1: 짓다 만 .pd 레코드 묶기를 먼저 되돌림 */
  while (n-- > 0 && (y = gl->gl_list)) glist_delete(gl, y);
  if (!gl->gl_list) pde_sweep(); /* 다 지웠으면 숨은 것도 */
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

/* n 프레임(블록 크기의 배수) 그리기 → pde_out(출력 채널 수만큼 교차 — 처음은 스테레오) · 입력은 pde_in(입력 채널 수만큼 교차). DSP가 꺼져 있으면 0. */
int pde_render(int n) {
  int bs = libpd_blocksize(), ticks;
  if (!pde_ready || n <= 0 || n > PDE_MAXFRAMES || n % bs) return 0;
  ticks = n / bs;
  pde_fbase = pde_fnext; pde_rstart = clock_getlogicaltime(); /* P1-msg 사건 시각의 기준(이 그리기 첫 프레임) */
  pde_fnext = pde_fbase + n;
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
  if (!pde_ready || !pde_user) return -1;
  gl = pde_user;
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
  if (!pde_ready || !pde_user) return 0;
  pdx_end(0);
  pd_typedmess(&pde_user->gl_pd, gensym("clear"), 0, 0);
  pde_sweep();
  return 1;
}
/* Pd 인쇄 글(오류 포함) → pde_reply, 비움 */
int pde_takelog(void) {
  int n = pde_loglen; memcpy(pde_reply, pde_log, n + 1); pde_loglen = 0; pde_log[0] = 0; return n;
}
int pde_dsp_on(void) { return pde_dsp; }
