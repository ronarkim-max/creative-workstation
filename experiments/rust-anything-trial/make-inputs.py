# RustAnything 시험 입력(record --inputs) 만들기 — 실제 쓰는 범위만(표본율 44.1/48/96k · 클립·리미터 조합 · 천장 −1/−0.1/−6 dB · 600표본). 사용: python3 -I make-inputs.py > inputs.jsonl
import json, math, random
random.seed(7)
for sr in (44100, 48000, 96000):
  for clip in (False, True):
    for lim in (False, True):
      for ceil in (-1.0, -0.1, -6.0):
        n=600
        x=[1.4*math.sin(i*0.031*(sr/48000))+0.3*math.sin(i*2.1)+ (random.random()-0.5)*0.4 for i in range(n)]
        print(json.dumps({"fn":"masterRender","args":[sr,clip,lim,ceil,x]}))
for sr in (8000, 22050, 44100, 48000, 88200, 96000, 192000):
  print(json.dumps({"fn":"kWeightShelf","args":[sr]}))
