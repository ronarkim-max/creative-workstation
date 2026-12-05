#!/usr/bin/env bash
# PD-LITE-01 짓기: 같은 C(Pd f009fd8 + libpd ba0dc63 + pd_engine.c)를 네이티브(gcc · 시험 기준)와 wasm(wasi-sdk · 앱 처리기)으로.
# 둘 다 -O2 -ffp-contract=off, -ffast-math 없음(같은 계산 순서). 쓰기: build.sh native|wasm  (PD_LIBS=0 → cyclone·ELSE 없이)
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd); L=$(bash "$HERE/sources.sh")
WASI_SDK=${WASI_SDK:-/home/claude/tools/wasi-sdk-34.0-x86_64-linux}
MODE=${1:-native}; OUT=${OUT:-$HERE/build-$MODE}; mkdir -p "$OUT/o"
PDF=$(sed -n '/^PD_FILES = /,/^$/p' "$L/Makefile" | tr -d '\\' | tr ' ' '\n' | grep '\.c$')
EXF=$(sed -n '/^PD_EXTRA_FILES = /,/^$/p' "$L/Makefile" | tr -d '\\' | tr ' ' '\n' | grep '\.c$' | grep -v 'pd~/')   # [pd~](다른 프로세스) 뺌
DEFS="-DPD -DUSEAPI_DUMMY -DPD_INTERNAL -DHAVE_UNISTD_H -DHAVE_ALLOCA_H -DHAVE_ENDIAN_H -DLIBPD_EXTRA -I$L/libpd_wrapper -I$L/libpd_wrapper/util -I$L/pure-data/src -O2 -ffp-contract=off -w"
if [ "$MODE" = wasm ]; then
  CC="$WASI_SDK/bin/clang --target=wasm32-wasip1 --sysroot=$WASI_SDK/share/wasi-sysroot"
  DEFS="$DEFS -include $HERE/stub/pd_wasm_compat.h -I$HERE/stub -D_WASI_EMULATED_MMAN -D_WASI_EMULATED_SIGNAL -D_WASI_EMULATED_PROCESS_CLOCKS"
  ENGDEF="-DPDE_COUNT_ALLOC"; WRAP="-Wl,--wrap=getbytes -Wl,--wrap=resizebytes"  # RUE P1-msg: Pd 할당 수 관측(pde_allocs — 시험이 평상시 경로 할당 0을 확인). Pd 원본은 그대로, 링크만
  EXTRA="$HERE/pd_wasm_stubs.c"
else CC=${CC:-gcc}; EXTRA="$HERE/pd_tilde_stub.c"; ENGDEF=""; WRAP=""; fi
objs=()
for f in $PDF $EXF libpd_wrapper/util/z_print_util.c libpd_wrapper/util/z_queued.c libpd_wrapper/util/z_ringbuffer.c; do
  o="$OUT/o/$(echo "$f" | tr '/~' '__').o"; objs+=("$o")
  [ "$o" -nt "$L/$f" ] || $CC $DEFS -c "$L/$f" -o "$o"
done
$CC $DEFS $ENGDEF -I"$HERE/stub" -c "$HERE/pd_engine.c" -o "$OUT/o/pd_engine.o"; objs+=("$OUT/o/pd_engine.o")
# PD-LIBS-01: cyclone·ELSE 정적 링크(라이선스 검사·고르기·기호 겹침 풀기는 libs/build_libs.py, 목록은 $OUT/libs-manifest.json). PD_LIBS=0이면 없이.
if [ "${PD_LIBS:-1}" != 0 ]; then
  NM=nm; [ "$MODE" = wasm ] && NM="$WASI_SDK/bin/llvm-nm"
  printf '%s\n' "${objs[@]}" > "$OUT/core-objs.txt"
  LIBOBJS=$(python3 -I "$HERE/libs/build_libs.py" --mode "$MODE" --out "$OUT/o" --cc "$CC" --defs "$DEFS" --ext "${EXT:-/home/claude/ext}" --nm "$NM" --core-objs "$OUT/core-objs.txt")
  objs+=($LIBOBJS); LIBDEF=""
  [ "$MODE" = wasm ] && python3 -I "$HERE/libs/notices.py" "$OUT/libs-manifest.json" --ext "${EXT:-/home/claude/ext}" > "$HERE/libs/THIRD_PARTY_NOTICES.txt"  # 앱 묶음 고지(app/tools/notices.ts가 붙임)
else rm -f "$OUT"/o/lib_*.o; LIBDEF="-DPDE_NO_LIBS"; fi
$CC $DEFS $LIBDEF -c "$HERE/libs/pd_libs.c" -o "$OUT/o/pd_libs.o"; objs+=("$OUT/o/pd_libs.o")
$CC $DEFS -c "$EXTRA" -o "$OUT/o/extra.o"; objs+=("$OUT/o/extra.o")
if [ "$MODE" = wasm ]; then
  EXP=$(grep -oE '^(int|char|float|double) \*?pde_[a-z_]+' "$HERE/pd_engine.c" | grep -oE 'pde_[a-z_]+' | sort -u | sed 's/^/-Wl,--export=/' | tr '\n' ' ')
  $CC -mexec-model=reactor -Wl,--strip-all -Wl,-z,stack-size=1048576 -Wl,--initial-memory=33554432 -Wl,--max-memory=268435456 -Wl,--export=malloc -Wl,--export=free $WRAP $EXP \
    -lwasi-emulated-mman -lwasi-emulated-signal -lwasi-emulated-process-clocks "${objs[@]}" -o "$OUT/pd-lite.wasm"
  echo "$OUT/pd-lite.wasm"
else
  $CC $DEFS -c "$HERE/host.c" -o "$OUT/o/host.o"
  $CC "${objs[@]}" "$OUT/o/host.o" -lm -ldl -lpthread -o "$OUT/pd-host"
  echo "$OUT/pd-host"
fi
