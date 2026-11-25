#!/usr/bin/env bash
# PD-MCP-PORT-01: 진짜 Pd 조작 주인 pd-serve 짓기. build.sh native가 만든 같은 오브젝트(Pd f009fd8 + libpd + pd_engine.c)에 pd_serve.c만 더한다.
# 산출물은 저장소 밖(기본 /home/claude/pd-native). 새 시스템 패키지 없음(gcc만). 쓰기: OUT=/path bash build-serve.sh
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd); L=$(bash "$HERE/sources.sh")
OUT=${OUT:-/home/claude/pd-native}
OUT="$OUT" bash "$HERE/build.sh" native >/dev/null
DEFS="-DPD -DUSEAPI_DUMMY -DPD_INTERNAL -DHAVE_UNISTD_H -DHAVE_ALLOCA_H -DHAVE_ENDIAN_H -DLIBPD_EXTRA -I$L/libpd_wrapper -I$L/libpd_wrapper/util -I$L/pure-data/src -O2 -ffp-contract=off -w"
${CC:-gcc} $DEFS -c "$HERE/pd_serve.c" -o "$OUT/o/pd_serve.o"
objs=$(ls "$OUT"/o/*.o | grep -v -e '/host.o$' -e '/pd_serve.o$' -e '/dsptest_host.o$')
LDX=""
if [ "${PD_SERVE_DLOPEN:-0}" = 1 ]; then
  # PD-EXT-GEN: External(.pd_linux) 받기 — Pd 로더를 HAVE_LIBDL로 다시 짓고(이 OUT 안 dl/에만) Pd API를 내보냄(-rdynamic).
  # 공유 자리(/home/claude/pd-native)에는 쓰지 말 것: OUT=/home/claude/pd-native-ext PD_SERVE_DLOPEN=1 bash build-serve.sh
  mkdir -p "$OUT/dl"; ${CC:-gcc} $DEFS -DHAVE_LIBDL -c "$L/pure-data/src/s_loader.c" -o "$OUT/dl/s_loader.o"
  objs="$(echo "$objs" | grep -v '/pure-data_src_s_loader.c.o$') $OUT/dl/s_loader.o"; LDX="-rdynamic"
fi
${CC:-gcc} $objs "$OUT/o/pd_serve.o" -Wl,--wrap=dsp_add -Wl,--wrap=dsp_addv $LDX -lm -ldl -lpthread -o "$OUT/pd-serve"
echo "$OUT/pd-serve"
