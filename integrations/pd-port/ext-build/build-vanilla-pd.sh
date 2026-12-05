#!/usr/bin/env bash
# PD-EXT-GEN VM 시험용: 진짜 Pd(바닐라 0.56.5 f009fd8, GUI 없음)의 `pd` 실행 파일 — PC에서 쓰는 `pd.com -nogui -batch` 길(test-ext.ps1)과
# 같은 시험 패치(ext-win.cjs testpatch)를 VM에서 먼저 돌려 보기 위함. 소스는 sources.sh가 받은 그 판(저장소에 복사 안 함), gcc만, 산출물은 저장소 밖.
# 쓰기: OUT=/home/claude/pd-native-ext/vanilla bash integrations/pd-port/ext-build/build-vanilla-pd.sh → $OUT/pd
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd); L=$(bash "$HERE/../../../engine/puredata-lite/sources.sh"); S="$L/pure-data/src"
OUT=${OUT:-/home/claude/pd-native-ext/vanilla}; mkdir -p "$OUT/o"
F="d_arithmetic d_array d_ctl d_dac d_delay d_fft d_fft_fftsg d_filter d_global d_math d_misc d_osc d_resample d_soundfile d_soundfile_aiff d_soundfile_caf d_soundfile_next d_soundfile_wave d_ugen
 g_all_guis g_array g_bang g_canvas g_clone g_editor g_editor_extras g_graph g_guiconnect g_io g_mycanvas g_numbox g_radio g_readwrite g_rtext g_scalar g_slider g_template g_text g_toggle g_traversal g_undo g_vumeter
 m_atom m_binbuf m_class m_conf m_glob m_memory m_obj m_pd m_sched s_audio s_audio_dummy s_entry s_file s_inter s_inter_gui s_loader s_main s_midi s_midi_dummy s_net s_path s_print s_utf8
 x_acoustics x_arithmetic x_array x_connective x_file x_gui x_interface x_list x_midi x_misc x_net x_scalar x_text x_time x_vexp x_vexp_fun x_vexp_if"
DEFS="-DPD -DPD_INTERNAL -DHAVE_UNISTD_H -DHAVE_ALLOCA_H -DHAVE_ENDIAN_H -DHAVE_LIBDL -DUSEAPI_DUMMY -O1 -w"
for f in $F; do [ "$OUT/o/$f.o" -nt "$S/$f.c" ] || ${CC:-gcc} $DEFS -c "$S/$f.c" -o "$OUT/o/$f.o"; done
objs=(); for f in $F; do objs+=("$OUT/o/$f.o"); done
${CC:-gcc} "${objs[@]}" -rdynamic -lm -ldl -lpthread -o "$OUT/pd"
echo "$OUT/pd"
