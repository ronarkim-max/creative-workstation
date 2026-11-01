#!/usr/bin/env bash
# bwrap 격리 PoC — 무해한 명령만 실행한다(Claude/네트워크 API 호출 없음, 설치·sudo 없음).
# 하나라도 기대와 다르면 비0 종료(fail-closed). 격리 실패 시 비격리 실행으로 우회하지 않는다.
set -u
command -v bwrap >/dev/null || { echo "FAIL: bwrap 없음"; exit 1; }
W=$(mktemp -d); H=$(mktemp); trap 'rm -rf "$W" "$H" "$PROBE"' EXIT
printf '127.0.0.1 localhost\n::1 localhost\n' > "$H"
PROBE="$HOME/.bwrap-poc-probe-$$"; echo secret > "$PROBE"
base=(bwrap --die-with-parent --clearenv --setenv PATH /usr/bin:/bin --setenv HOME /home/sb
  --ro-bind /usr /usr --symlink usr/bin /bin --symlink usr/lib /lib --symlink usr/lib64 /lib64
  --ro-bind "$H" /etc/hosts --proc /proc --dev /dev --tmpfs /tmp --tmpfs /home/sb --bind "$W" /work --chdir /work)
nonet=("${base[@]}" --unshare-all)               # 검증(check) 단계: 네트워크 차단
netok=("${base[@]}" --unshare-user --unshare-pid --unshare-ipc --unshare-uts --ro-bind /etc/resolv.conf /etc/resolv.conf)  # Claude 단계: 네트워크 필요
fail=0; ok() { echo "PASS  $1"; }; bad() { echo "FAIL  $1"; fail=1; }
t() { local name=$1; shift; if "$@" >/dev/null 2>&1; then ok "$name"; else bad "$name"; fi; }
n() { local name=$1; shift; if "$@" >/dev/null 2>&1; then bad "$name"; else ok "$name"; fi; }   # 실패해야 통과

t "기본 실행"                         "${nonet[@]}" /bin/echo ok
n "홈 파일 읽기 불가($PROBE)"         "${nonet[@]}" /bin/cat "$PROBE"
n "홈 디렉터리 자체 비가시"           "${nonet[@]}" /bin/ls "$HOME"
n "gh 자격증명 비가시"                "${nonet[@]}" /bin/ls "$HOME/.config/gh"
n "Claude 자격증명 비가시"            "${nonet[@]}" /bin/ls "$HOME/.claude"
n "/usr 쓰기 불가(읽기 전용)"         "${nonet[@]}" /bin/touch /usr/x
t "작업 디렉터리 쓰기 가능"           "${nonet[@]}" /bin/sh -c 'echo a > /work/f'
n "외부 네트워크 차단(check 단계)"    "${nonet[@]}" /usr/bin/curl -sS --max-time 5 https://api.github.com
n "DNS 차단(check 단계)"              "${nonet[@]}" /usr/bin/getent hosts api.github.com
t "loopback 사용 가능(Playwright용)"  "${nonet[@]}" /bin/sh -c 'grep -q "lo:" /proc/net/dev'
t "환경변수 비상속"                   env GH_TOKEN=t SECRET=1 "${nonet[@]}" /bin/sh -c '[ -z "${GH_TOKEN-}" ] && [ -z "${SECRET-}" ]'
t "호스트 프로세스 비가시(PID ns)"    "${nonet[@]}" /bin/sh -c '[ "$(ls /proc | grep -cE "^[0-9]+$")" -lt 10 ]'
t "Claude 단계: DNS 가능(네트워크 공유)" "${netok[@]}" /usr/bin/getent hosts api.github.com
n "Claude 단계: 홈 비가시"            "${netok[@]}" /bin/cat "$PROBE"
exit $fail
