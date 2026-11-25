/* PD-LIBS-01 — 함께 지은 cyclone·ELSE 물체를 Pd에 올리는 곳(pde_init이 libpd_init 다음 한 번 부름. 오디오 블록과 무관 — 처리기 안 할당 없음).
 * 사용자 11-25 14:55: "Cyclone·ELSE를 앱 안 Pd에 함께 빌드".
 *
 * 이름 규칙(바깥 Pd에서 [declare -lib]·폴더 경로로 쓸 때와 같게):
 *  - 모든 물체는 <lib>/<이름> 으로 만들 수 있다(cyclone/cycle~ · else/adsr~). 바깥 Pd는 파일 경로로 이 이름을 받는다(m_class.c class_loadsym) —
 *    정적 링크에는 그 길이 없어서 여기서 같은 이름을 더한다.
 *  - 앞 이름 없이(cycle~)도 되지만, 이미 있는 이름(vanilla line~·clip~·snapshot~ 등, 또는 앞 라이브러리)은 **덮지 않는다**:
 *    Pd class_new는 같은 이름이 오면 옛 것을 "<이름>_aliased"로 바꾸는데(m_class.c class_addmethodtolist), 그 자리를 되돌리고
 *    새 것은 <lib>/<이름>으로만 둔다. 그래서 [line~]은 늘 vanilla, [cyclone/line~]은 cyclone(바깥 Pd + cyclone과 같은 뜻).
 *  - 순서: vanilla → cyclone → ELSE(앞 이름 없는 겹침은 앞 것이 가짐).
 */
#include <string.h>
#include <stdio.h>
#include "m_pd.h"
#include "m_imp.h"

#ifndef PDE_NO_LIBS
void cw_lib_cyclone_all_setup(void);
void cw_lib_else_all_setup(void);
#endif
static int pde_libs_count[2];

#if defined(__wasm__) && !defined(PDE_NO_LIBS)
/* cyclone [coll]의 (wasm에서 끈) 스레드 기다림 고리가 부르는 sched_yield — wasi-libc는 이것을 WASI 가져오기(sched_yield)로 잇는데,
   앱 처리기의 WASI 대역(pd-kernel.ts wasiStubs)에는 없다. 여기서 정의해 새 가져오기가 생기지 않게 한다(가져오기 목록 = 라이브러리 전과 같음). */
int sched_yield(void) { return 0; }
#endif

#ifndef PDE_NO_LIBS
/* ELSE [note.out]·[ctl.out] 등은 Pd 앱 쪽 s_midi.c의 sys_putmidibyte를 부른다. libpd에는 그 파일 대신 s_libpdmidi.c가 있어 없다 —
   vanilla [midiout]과 같은 길(outmidi_byte → libpd MIDI 갈고리)로 보낸다. */
void outmidi_byte(int port, int value);
void sys_putmidibyte(int portno, int a) { outmidi_byte(portno, a); }
#endif

static void pde_lib_run(const char *lib, void (*setup)(void), int *count) {
  t_class *om = pd_objectmaker;
  int n0 = om->c_nmethod, n1, i, j;
  char buf[MAXPDSTRING];
  setup();
  n1 = om->c_nmethod;
  for (i = n0; i < n1; i++) {
    t_symbol *s = om->c_methods[i].me_name;
    t_symbol *pref, *alias;
    if (!s || strchr(s->s_name, '/') || !strcmp(s->s_name, "_aliased")) continue;
    if (strlen(s->s_name) > 8 && !strcmp(s->s_name + strlen(s->s_name) - 8, "_aliased")) continue;
    snprintf(buf, sizeof buf, "%s/%s", lib, s->s_name); pref = gensym(buf);
    snprintf(buf, sizeof buf, "%s_aliased", s->s_name); alias = gensym(buf);
    for (j = 0; j < n0; j++) if (om->c_methods[j].me_name == alias) break;
    if (j < n0) {           /* 앞에 같은 이름이 있었다: 앞 것을 제 이름으로 되돌리고 새 것은 lib/이름으로만 */
      om->c_methods[j].me_name = s;
      if (!zgetfn(&pd_objectmaker, pref)) om->c_methods[i].me_name = pref;
      else om->c_methods[i].me_name = gensym("_aliased");   /* lib/이름이 이미 있음(그 라이브러리가 스스로 만든 것) — 새 것은 숨김 */
    } else if (!zgetfn(&pd_objectmaker, pref)) {
      unsigned char *a = om->c_methods[i].me_arg;
      class_addcreator((t_newmethod)om->c_methods[i].me_fun, pref, a[0], a[1], a[2], a[3], a[4], a[5], A_NULL);
      /* class_addcreator가 c_methods를 다시 잡을 수 있다 — 위 포인터는 이 줄 뒤 안 씀 */
    }
    (*count)++;
  }
}

/* 돌려줌: 이름을 받은 생성자 수(cyclone + ELSE). 0 = 라이브러리 없이 지은 판. */
int pde_libs_setup(void) {
#ifndef PDE_NO_LIBS
  static int done = 0;
  if (!done) {
    done = 1;
    pde_lib_run("cyclone", cw_lib_cyclone_all_setup, &pde_libs_count[0]);
    pde_lib_run("else", cw_lib_else_all_setup, &pde_libs_count[1]);
  }
#endif
  return pde_libs_count[0] + pde_libs_count[1];
}
int pde_libs_cyclone(void) { return pde_libs_count[0]; }
int pde_libs_else(void) { return pde_libs_count[1]; }
