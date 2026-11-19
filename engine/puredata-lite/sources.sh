#!/usr/bin/env bash
# PD-LITE-01 소스 받기(고정 판): Pure Data(BSD-3) f009fd8 = libpd ba0dc63이 가리키는 판. 저장소에는 복사하지 않고 작업 폴더에 받는다.
set -euo pipefail
EXT=${EXT:-/home/claude/ext}; mkdir -p "$EXT"
get() { local repo=$1 dir=$2 rev=$3; if [ ! -d "$EXT/$dir/.git" ]; then GIT_LFS_SKIP_SMUDGE=1 git clone -q --depth 1 "https://github.com/$repo" "$EXT/$dir"; fi
  if [ "$(git -C "$EXT/$dir" rev-parse HEAD)" != "$rev" ]; then git -C "$EXT/$dir" fetch -q --depth 1 origin "$rev"; git -C "$EXT/$dir" checkout -q "$rev"; fi; }
get pure-data/pure-data pure-data_pure-data f009fd8d7b537e209e09898d487fdf1bf547da2b
get libpd/libpd libpd_libpd ba0dc63262901d658af8bbda5e619a60fa975e78
[ -e "$EXT/libpd_libpd/pure-data/src" ] || { rmdir "$EXT/libpd_libpd/pure-data" 2>/dev/null || true; ln -sfn "$EXT/pure-data_pure-data" "$EXT/libpd_libpd/pure-data"; }
echo "$EXT/libpd_libpd"
