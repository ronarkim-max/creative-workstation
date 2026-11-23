/* PD-WASM-01: wasi-sdk(wasm32-wasip1)로 libpd를 지을 때 없는 POSIX 선언. 정의는 pd_wasm_stubs.c — 모두 '안 됨'을 돌려줌.
   앱 안 Pd는 GUI·소켓·신호·타이머·사용자 ID를 쓰지 않는다(libpd 모드: sys_nogui, 앱이 블록을 직접 부름). */
#pragma once
#include <sys/types.h>
#include <sys/time.h>
#include <signal.h>
#include <sys/socket.h>
#ifdef __cplusplus
extern "C" {
#endif
#ifndef SA_RESTART
struct sigaction { void (*sa_handler)(int); int sa_flags; sigset_t sa_mask; };
#define SA_RESTART 0x10000000
#endif
int sigaction(int, const struct sigaction *, struct sigaction *);
struct itimerval { struct timeval it_interval; struct timeval it_value; };
#define ITIMER_REAL 0
int setitimer(int, const struct itimerval *, struct itimerval *);
uid_t getuid(void); uid_t geteuid(void); int setuid(uid_t);
int socket(int, int, int); int connect(int, const struct sockaddr *, socklen_t); int bind(int, const struct sockaddr *, socklen_t);
int listen(int, int); int getsockname(int, struct sockaddr *, socklen_t *); int getpeername(int, struct sockaddr *, socklen_t *);
int setsockopt(int, int, int, const void *, socklen_t); int getsockopt(int, int, int, void *, socklen_t *);
ssize_t recvfrom(int, void *, size_t, int, struct sockaddr *, socklen_t *); ssize_t sendto(int, const void *, size_t, int, const struct sockaddr *, socklen_t);
pid_t fork(void); int execl(const char *, const char *, ...); pid_t waitpid(pid_t, int *, int);
#ifndef SO_ERROR
#define SO_ERROR 4
#endif
#ifndef SO_REUSEADDR
#define SO_REUSEADDR 2
#endif
#ifndef SO_BROADCAST
#define SO_BROADCAST 6
#endif
#ifdef __cplusplus
}
#endif
