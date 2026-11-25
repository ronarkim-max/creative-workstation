#!/usr/bin/env bash
# PD-MCP-PORT-01 계측 주인 짓기(저장소 밖 /home/claude/pd-native-c, 시스템 패키지 설치 없음).
# engine/puredata-lite/build.sh native 가 만든 같은 오브젝트(Pd f009fd8 + libpd ba0dc63 + pd_engine.c)에 dsptest_host.c만 더해 링크.
# --wrap=dsp_add,dsp_addv: 객체별 perform 칸 기록(객체별 CPU) — Pd 소스는 고치지 않음.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd); ROOT=$(cd "$HERE/../../../.." && pwd)
OUT=${PD_NATIVE_DIR:-/home/claude/pd-native-c}
[ -f "$OUT/o/pd_engine.o" ] || OUT="$OUT" bash "$ROOT/engine/puredata-lite/build.sh" native >/dev/null
L=$(bash "$ROOT/engine/puredata-lite/sources.sh")
DEFS="-DPD -DUSEAPI_DUMMY -DPD_INTERNAL -DHAVE_UNISTD_H -DHAVE_ALLOCA_H -DHAVE_ENDIAN_H -DLIBPD_EXTRA -I$L/libpd_wrapper -I$L/libpd_wrapper/util -I$L/pure-data/src -O2 -ffp-contract=off -w"
gcc $DEFS -c "$HERE/dsptest_host.c" -o "$OUT/dsptest_host.o"
objs=$(ls "$OUT"/o/*.o | grep -v -e "/host.o$" -e "/pd_serve.o$")   # 다른 주인(main) 빼기 — pd-engine의 pd-serve와 같은 폴더여도 됨
gcc $objs "$OUT/dsptest_host.o" -Wl,--wrap=dsp_add -Wl,--wrap=dsp_addv -lm -ldl -lpthread -o "$OUT/dsptest-host"
echo "$OUT/dsptest-host"
