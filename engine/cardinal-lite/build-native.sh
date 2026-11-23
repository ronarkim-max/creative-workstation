#!/usr/bin/env bash
# CARDINAL-LITE-01 네이티브 빌드(기준 수치용). CARDINAL=Cardinal 소스(서브모듈 src/Rack·src/Rack/dep/simde·plugins/Fundamental 필요)
set -euo pipefail
CARDINAL=${CARDINAL:-/home/claude/distrho/cardinal}; R=$CARDINAL/src/Rack; F=$CARDINAL/plugins/Fundamental/src
OUT=${OUT:-$(dirname "$0")/build}; mkdir -p "$OUT"; HERE=$(cd "$(dirname "$0")" && pwd)
CXX=${CXX:-g++}; FLAGS="-std=c++17 -O2 -ffp-contract=off -I$R/include -I$R/dep/simde -I$HERE/stub -I$R/dep/nanovg/src -I$HERE"
for m in VCO VCF VCA ADSR LFO Mixer; do
  n=$(grep -n "struct ${m}Widget\|struct ${m}Display" "$F/$m.cpp" | head -1 | cut -d: -f1)
  { echo '#include "rack_lite.hpp"'; sed -n "2,$((n-1))p" "$F/$m.cpp"; echo "rack::engine::Module* make_$m(){ return new $m(); }"; } > "$OUT/m_$m.cpp"
  $CXX $FLAGS -c "$OUT/m_$m.cpp" -o "$OUT/m_$m.o"
done
$CXX $FLAGS -c "$HERE/rack_lite.cpp" -o "$OUT/rack_lite.o"
$CXX $FLAGS -c "$HERE/host.cpp" -o "$OUT/host.o"
# CARDINAL-RACK-01: 우리 랙 모듈(CwModule) — 시험 도구 cw-rack-native가 따로 씀(host.o와 겹치지 않게 rack/ 아래)
mkdir -p "$OUT/rack"
for f in "$HERE"/cw_*.cpp; do $CXX $FLAGS -c "$f" -o "$OUT/rack/$(basename "$f" .cpp).o"; done
$CXX "$OUT"/*.o -o "$OUT/cardinal-lite"
echo "$OUT/cardinal-lite"
