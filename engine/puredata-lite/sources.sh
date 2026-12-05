#!/usr/bin/env bash
# PD-LITE-01 소스 받기(고정 판): Pure Data(BSD-3) f009fd8 = libpd ba0dc63이 가리키는 판 + cyclone 397dc79 · ELSE d55f1ae(PD-LIBS-01). 저장소에는 복사하지 않고 작업 폴더에 받는다.
set -euo pipefail
EXT=${EXT:-/home/claude/ext}; mkdir -p "$EXT"
get() { local repo=$1 dir=$2 rev=$3; if [ ! -d "$EXT/$dir/.git" ]; then GIT_LFS_SKIP_SMUDGE=1 git clone -q --depth 1 "https://github.com/$repo" "$EXT/$dir"; fi
  if [ "$(git -C "$EXT/$dir" rev-parse HEAD)" != "$rev" ]; then git -C "$EXT/$dir" fetch -q --depth 1 origin "$rev"; git -C "$EXT/$dir" checkout -q "$rev"; fi; }
get pure-data/pure-data pure-data_pure-data f009fd8d7b537e209e09898d487fdf1bf547da2b
get libpd/libpd libpd_libpd ba0dc63262901d658af8bbda5e619a60fa975e78
# PD-LIBS-01(사용자 11-25 14:55 "Cyclone·ELSE를 앱 안 Pd에 함께 빌드"): 함께 정적 링크하는 Max 호환 묶음 — 같은 방식(저장소에 복사 안 함·고정 커밋).
# 라이선스·무엇을 넣고 뺐나: integrations/pd-port/LIBS.md · libs/build_libs.py가 파일마다 다시 검사.
if [ "${PD_LIBS:-1}" != 0 ]; then
  get porres/pd-cyclone porres_pd-cyclone 397dc797c4a9977d5badddae9bdbf22be5e700cf
  get porres/pd-else porres_pd-else d55f1ae5c6e286634ef3f60dc3c4fe39af938583
fi
[ -e "$EXT/libpd_libpd/pure-data/src" ] || { rmdir "$EXT/libpd_libpd/pure-data" 2>/dev/null || true; ln -sfn "$EXT/pure-data_pure-data" "$EXT/libpd_libpd/pure-data"; }
echo "$EXT/libpd_libpd"
