#!/usr/bin/env bash
# CARDINAL-LITE-01 확인: 같은 패치를 블록 1·128·4096으로 그려 바이트가 같은지(실시간 묶음 = WAV), 두 번 그려 같은지(고정 씨앗), 음높이가 V/oct대로인지(±3%).
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd); B=$("$HERE/build-native.sh" | tail -1); P=${1:-$HERE/../../docs/working/evidence/CARDINAL-20261118/patch-bass.txt}; T=$(mktemp -d)
for b in 1 128 4096; do "$B" "$P" "$T/b$b.wav" $b > "$T/b$b.json"; done; "$B" "$P" "$T/again.wav" 128 > "$T/again.json"
cmp -s "$T/b1.wav" "$T/b128.wav" && cmp -s "$T/b128.wav" "$T/b4096.wav" && echo "BLOCK-SAME ok" || { echo "BLOCK-SAME FAIL"; exit 1; }
cmp -s "$T/b128.wav" "$T/again.wav" && echo "REPEAT-SAME ok" || { echo "REPEAT-SAME FAIL"; exit 1; }
python3 - "$T/b128.wav" <<'PY'
import struct,sys,math
d=open(sys.argv[1],'rb').read()[44:]; x=struct.unpack('<%df'%(len(d)//4),d); sr=48000; ok=True
for i,v in enumerate([-2,-2+7/12,-1,-2+3/12]):
    seg=x[i*12000+1500:i*12000+5500]; best=max(range(150,2000),key=lambda L:sum(seg[k]*seg[k+L] for k in range(0,len(seg)-L,2)))
    f=sr/best; e=261.6256*2**v; good=abs(f/e-1)<0.03; ok&=good; print(f"note{i} {f:.1f}Hz expect {e:.1f}Hz {'ok' if good else 'FAIL'}")
    off=math.sqrt(sum(s*s for s in x[i*12000+10000:i*12000+11900])/1900); print(f"note{i} release-tail rms {off:.4f}")
sys.exit(0 if ok else 1)
PY
cat "$T/b128.json"
