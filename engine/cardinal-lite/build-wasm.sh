#!/usr/bin/env bash
# CARDINAL-WASM-01 wasm 빌드: 네이티브(build-native.sh)와 같은 소스·같은 모듈 자르기·같은 -ffp-contract=off. wasi-sdk(사용자 11-18 23:15 승인, 작업 폴더에만).
# WASI_SDK=wasi-sdk 폴더, CARDINAL=Cardinal 소스. 결과: $OUT/cardinal-lite.wasm (반응기 — main 없음, cl_* 함수 내보냄)
set -euo pipefail
CARDINAL=${CARDINAL:-/home/claude/distrho/cardinal}; R=$CARDINAL/src/Rack; F=$CARDINAL/plugins/Fundamental/src
WASI_SDK=${WASI_SDK:-/home/claude/tools/wasi-sdk-34.0-x86_64-linux}; HERE=$(cd "$(dirname "$0")" && pwd); OUT=${OUT:-$HERE/build-wasm}; mkdir -p "$OUT"
CXX="$WASI_SDK/bin/clang++ --target=wasm32-wasip1 --sysroot=$WASI_SDK/share/wasi-sysroot"
SIMD=${SIMD:-}   # 비우면 스칼라(simde가 SSE를 일반 C로 흉내) · SIMD=-msimd128 이면 wasm simd128
FLAGS="-std=c++17 -O2 -ffp-contract=off -fno-exceptions -D_WASI_EMULATED_MMAN -D_WASI_EMULATED_SIGNAL -DSIMDE_NO_NATIVE $SIMD -I$R/include -I$R/dep/simde -I$HERE/stub -I$R/dep/nanovg/src -I$HERE"
for m in VCO VCF VCA ADSR LFO Mixer; do
  n=$(grep -n "struct ${m}Widget\|struct ${m}Display" "$F/$m.cpp" | head -1 | cut -d: -f1)
  { echo '#include "rack_lite.hpp"'; sed -n "2,$((n-1))p" "$F/$m.cpp"; echo "rack::engine::Module* make_$m(){ return new $m(); }"; } > "$OUT/m_$m.cpp"
  $CXX $FLAGS -c "$OUT/m_$m.cpp" -o "$OUT/m_$m.o"
done
$CXX $FLAGS -c "$HERE/rack_lite.cpp" -o "$OUT/rack_lite.o"
$CXX $FLAGS -c "$HERE/wasm_api.cpp" -o "$OUT/wasm_api.o"
# CARDINAL-RACK-01: 우리 랙 모듈 36종(Rack 모듈) + 랙 호스트 + cr_* 함수 — 같은 wasm
for f in "$HERE"/cw_*.cpp; do $CXX $FLAGS -c "$f" -o "$OUT/$(basename "$f" .cpp).o"; done
$CXX $FLAGS -mexec-model=reactor -Wl,--strip-all -lwasi-emulated-mman -lwasi-emulated-signal "$OUT"/*.o -o "$OUT/cardinal-lite.wasm"
echo "$OUT/cardinal-lite.wasm"
