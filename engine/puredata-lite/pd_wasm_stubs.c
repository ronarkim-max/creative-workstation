/* PD-WASM-01: wasm32-wasip1에 없는 POSIX 함수 — 앱 안 Pd(libpd · GUI 없음 · 앱이 블록을 부름)는 부르지 않거나, 불러도 '안 됨'을 받으면 그 기능만 꺼진다.
   [netsend]·[netreceive]·[pd~]는 앱 안 Pd에서 안 됨(ASSUMPTION PD-LITE-NET) — 앱 밖과의 말은 앱이 pde_fudi·pde_float·pde_take로 대신한다. */
#include <errno.h>
#include <stddef.h>
#include <sys/types.h>
#include <sys/socket.h>
#include "netdb.h"
#include "pd_wasm_compat.h"
#define NO(r) { errno = ENOSYS; return r; }
int sigaction(int a, const struct sigaction *b, struct sigaction *c) NO(-1)
int setitimer(int a, const struct itimerval *b, struct itimerval *c) NO(-1)
uid_t getuid(void) { return 0; }
uid_t geteuid(void) { return 0; }
int setuid(uid_t u) NO(-1)
pid_t fork(void) NO(-1)
int execl(const char *p, const char *a, ...) NO(-1)
pid_t waitpid(pid_t p, int *s, int o) NO(-1)
int socket(int a, int b, int c) NO(-1)
int connect(int a, const struct sockaddr *b, socklen_t c) NO(-1)
int bind(int a, const struct sockaddr *b, socklen_t c) NO(-1)
int listen(int a, int b) NO(-1)
int getsockname(int a, struct sockaddr *b, socklen_t *c) NO(-1)
int getpeername(int a, struct sockaddr *b, socklen_t *c) NO(-1)
int setsockopt(int a, int b, int c, const void *d, socklen_t e) NO(-1)
int getsockopt(int a, int b, int c, void *d, socklen_t *e) NO(-1)
ssize_t recvfrom(int a, void *b, size_t c, int d, struct sockaddr *e, socklen_t *f) NO(-1)
ssize_t sendto(int a, const void *b, size_t c, int d, const struct sockaddr *e, socklen_t f) NO(-1)
int getaddrinfo(const char *a, const char *b, const struct addrinfo *c, struct addrinfo **d) { if (d) *d = 0; return EAI_FAIL; }
void freeaddrinfo(struct addrinfo *a) {}
const char *gai_strerror(int e) { return "no networking in app Pd"; }
int getnameinfo(const struct sockaddr *a, socklen_t b, char *c, socklen_t d, char *e, socklen_t f, int g) { return EAI_FAIL; }
struct hostent *gethostbyname(const char *n) { return 0; }
void pd_tilde_setup(void) {} /* [pd~](다른 Pd 프로세스) 없음 */
