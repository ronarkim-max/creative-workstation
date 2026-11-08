{
 "patcher": {
  "fileversion": 1,
  "appversion": {
   "major": 9,
   "minor": 0,
   "revision": 0,
   "architecture": "x64"
  },
  "rect": [
   60,
   60,
   1700,
   1150
  ],
  "boxes": [
   {
    "box": {
     "id": "growth_in",
     "maxclass": "flonum",
     "patching_rect": [
      48,
      150,
      70,
      22
     ],
     "varname": "growth_in"
    }
   },
   {
    "box": {
     "id": "sway_in",
     "maxclass": "flonum",
     "patching_rect": [
      224,
      150,
      70,
      22
     ],
     "varname": "sway_in"
    }
   },
   {
    "box": {
     "id": "flutter_in",
     "maxclass": "flonum",
     "patching_rect": [
      400,
      150,
      70,
      22
     ],
     "varname": "flutter_in"
    }
   },
   {
    "box": {
     "id": "wind_in",
     "maxclass": "flonum",
     "patching_rect": [
      576,
      150,
      70,
      22
     ],
     "varname": "wind_in"
    }
   },
   {
    "box": {
     "id": "glow_in",
     "maxclass": "flonum",
     "patching_rect": [
      752,
      150,
      70,
      22
     ],
     "varname": "glow_in"
    }
   },
   {
    "box": {
     "id": "level_out",
     "maxclass": "flonum",
     "patching_rect": [
      928,
      150,
      70,
      22
     ],
     "varname": "level_out"
    }
   },
   {
    "box": {
     "id": "in_note",
     "maxclass": "comment",
     "patching_rect": [
      48,
      109,
      660,
      30
     ],
     "text": "앱이 TD 움직임을 여기에 넣어요(growth·sway·flutter·wind·glow). level_out = 소리 크기 → 앱이 TD 빛으로 되돌림."
    }
   },
   {
    "box": {
     "id": "title",
     "maxclass": "comment",
     "patching_rect": [
      48,
      17,
      660,
      40
     ],
     "text": "Creative Workstation ⇄ Max · 세계수 소리 — 앱이 이 패치의 물체·연결·값을 보고 숫자 상자 값을 바꿔요(127.0.0.1만)."
    }
   },
   {
    "box": {
     "id": "lb",
     "maxclass": "newobj",
     "patching_rect": [
      1152,
      17,
      72,
      22
     ],
     "text": "loadbang"
    }
   },
   {
    "box": {
     "id": "start",
     "maxclass": "message",
     "patching_rect": [
      1152,
      52,
      100,
      22
     ],
     "text": "script start"
    }
   },
   {
    "box": {
     "id": "node",
     "maxclass": "newobj",
     "patching_rect": [
      1152,
      86,
      260,
      22
     ],
     "text": "node.script cw_max_net.js @restart 0"
    }
   },
   {
    "box": {
     "id": "bridge",
     "maxclass": "newobj",
     "patching_rect": [
      1152,
      121,
      160,
      22
     ],
     "text": "js cw_max_patch.js"
    }
   },
   {
    "box": {
     "id": "dsp_dl",
     "maxclass": "newobj",
     "patching_rect": [
      1440,
      17,
      79,
      22
     ],
     "text": "delay 800"
    }
   },
   {
    "box": {
     "id": "dsp_on",
     "maxclass": "message",
     "patching_rect": [
      1440,
      52,
      93,
      22
     ],
     "text": "; dsp start"
    }
   },
   {
    "box": {
     "id": "n_root",
     "maxclass": "comment",
     "patching_rect": [
      48,
      230,
      360,
      20
     ],
     "text": "뿌리 울림: 자람 → 음높이(C1→C2)·필터가 열림·커짐"
    }
   },
   {
    "box": {
     "id": "root_pitch",
     "maxclass": "newobj",
     "patching_rect": [
      48,
      259,
      149,
      22
     ],
     "text": "scale 0. 1. 24. 36."
    }
   },
   {
    "box": {
     "id": "root_mtof",
     "maxclass": "newobj",
     "patching_rect": [
      48,
      293,
      44,
      22
     ],
     "text": "mtof"
    }
   },
   {
    "box": {
     "id": "root_m",
     "maxclass": "message",
     "patching_rect": [
      48,
      328,
      58,
      22
     ],
     "text": "$1 400"
    }
   },
   {
    "box": {
     "id": "f0",
     "maxclass": "newobj",
     "patching_rect": [
      48,
      362,
      51,
      22
     ],
     "text": "line~"
    }
   },
   {
    "box": {
     "id": "saw1",
     "maxclass": "newobj",
     "patching_rect": [
      48,
      402,
      44,
      22
     ],
     "text": "saw~"
    }
   },
   {
    "box": {
     "id": "det",
     "maxclass": "newobj",
     "patching_rect": [
      160,
      402,
      72,
      22
     ],
     "text": "*~ 1.004"
    }
   },
   {
    "box": {
     "id": "saw2",
     "maxclass": "newobj",
     "patching_rect": [
      160,
      437,
      44,
      22
     ],
     "text": "saw~"
    }
   },
   {
    "box": {
     "id": "subm",
     "maxclass": "newobj",
     "patching_rect": [
      288,
      402,
      58,
      22
     ],
     "text": "*~ 0.5"
    }
   },
   {
    "box": {
     "id": "sub",
     "maxclass": "newobj",
     "patching_rect": [
      288,
      437,
      58,
      22
     ],
     "text": "cycle~"
    }
   },
   {
    "box": {
     "id": "rootf",
     "maxclass": "newobj",
     "patching_rect": [
      48,
      483,
      110,
      22
     ],
     "text": "lores~ 300 0.45"
    }
   },
   {
    "box": {
     "id": "cut_sc",
     "maxclass": "newobj",
     "patching_rect": [
      432,
      259,
      163,
      22
     ],
     "text": "scale 0. 1. 80. 2400."
    }
   },
   {
    "box": {
     "id": "cut_m",
     "maxclass": "message",
     "patching_rect": [
      432,
      293,
      58,
      22
     ],
     "text": "$1 400"
    }
   },
   {
    "box": {
     "id": "cut",
     "maxclass": "newobj",
     "patching_rect": [
      432,
      328,
      51,
      22
     ],
     "text": "line~"
    }
   },
   {
    "box": {
     "id": "root_amp_sc",
     "maxclass": "newobj",
     "patching_rect": [
      624,
      259,
      163,
      22
     ],
     "text": "scale 0. 1. 0.04 0.13"
    }
   },
   {
    "box": {
     "id": "root_amp_m",
     "maxclass": "message",
     "patching_rect": [
      624,
      293,
      58,
      22
     ],
     "text": "$1 400"
    }
   },
   {
    "box": {
     "id": "root_amp",
     "maxclass": "newobj",
     "patching_rect": [
      624,
      328,
      51,
      22
     ],
     "text": "line~"
    }
   },
   {
    "box": {
     "id": "root_out",
     "maxclass": "newobj",
     "patching_rect": [
      48,
      523,
      40,
      22
     ],
     "text": "*~"
    }
   },
   {
    "box": {
     "id": "n_choir",
     "maxclass": "comment",
     "patching_rect": [
      48,
      575,
      420,
      20
     ],
     "text": "합창: 뿌리 음의 4·6·10·12배(두 옥타브 위 화음) — glow가 키우고 sway가 떨게"
    }
   },
   {
    "box": {
     "id": "ch_m4",
     "maxclass": "newobj",
     "patching_rect": [
      48,
      604,
      51,
      22
     ],
     "text": "*~ 4."
    }
   },
   {
    "box": {
     "id": "ch_o4",
     "maxclass": "newobj",
     "patching_rect": [
      48,
      638,
      58,
      22
     ],
     "text": "cycle~"
    }
   },
   {
    "box": {
     "id": "ch_m6",
     "maxclass": "newobj",
     "patching_rect": [
      176,
      604,
      51,
      22
     ],
     "text": "*~ 6."
    }
   },
   {
    "box": {
     "id": "ch_o6",
     "maxclass": "newobj",
     "patching_rect": [
      176,
      638,
      58,
      22
     ],
     "text": "cycle~"
    }
   },
   {
    "box": {
     "id": "ch_m10",
     "maxclass": "newobj",
     "patching_rect": [
      304,
      604,
      58,
      22
     ],
     "text": "*~ 10."
    }
   },
   {
    "box": {
     "id": "ch_o10",
     "maxclass": "newobj",
     "patching_rect": [
      304,
      638,
      58,
      22
     ],
     "text": "cycle~"
    }
   },
   {
    "box": {
     "id": "ch_m12",
     "maxclass": "newobj",
     "patching_rect": [
      432,
      604,
      58,
      22
     ],
     "text": "*~ 12."
    }
   },
   {
    "box": {
     "id": "ch_o12",
     "maxclass": "newobj",
     "patching_rect": [
      432,
      638,
      58,
      22
     ],
     "text": "cycle~"
    }
   },
   {
    "box": {
     "id": "choir_mix",
     "maxclass": "newobj",
     "patching_rect": [
      48,
      684,
      40,
      22
     ],
     "text": "*~"
    }
   },
   {
    "box": {
     "id": "choir_amp_sc",
     "maxclass": "newobj",
     "patching_rect": [
      592,
      604,
      184,
      22
     ],
     "text": "scale 0. 1.5 0.003 0.035"
    }
   },
   {
    "box": {
     "id": "choir_amp_m",
     "maxclass": "message",
     "patching_rect": [
      592,
      638,
      58,
      22
     ],
     "text": "$1 600"
    }
   },
   {
    "box": {
     "id": "choir_amp",
     "maxclass": "newobj",
     "patching_rect": [
      592,
      673,
      51,
      22
     ],
     "text": "line~"
    }
   },
   {
    "box": {
     "id": "trem",
     "maxclass": "newobj",
     "patching_rect": [
      48,
      719,
      40,
      22
     ],
     "text": "*~"
    }
   },
   {
    "box": {
     "id": "trem_amt_sc",
     "maxclass": "newobj",
     "patching_rect": [
      784,
      604,
      149,
      22
     ],
     "text": "scale -1. 1. 0.6 1."
    }
   },
   {
    "box": {
     "id": "trem_amt_m",
     "maxclass": "message",
     "patching_rect": [
      784,
      638,
      58,
      22
     ],
     "text": "$1 120"
    }
   },
   {
    "box": {
     "id": "trem_amt",
     "maxclass": "newobj",
     "patching_rect": [
      784,
      673,
      51,
      22
     ],
     "text": "line~"
    }
   },
   {
    "box": {
     "id": "n_wind",
     "maxclass": "comment",
     "patching_rect": [
      48,
      782,
      440,
      20
     ],
     "text": "바람: 잡음 → 대역 필터(sway가 높낮이, wind가 세기) · 잎: 높은 잡음(flutter)"
    }
   },
   {
    "box": {
     "id": "noise",
     "maxclass": "newobj",
     "patching_rect": [
      48,
      811,
      58,
      22
     ],
     "text": "noise~"
    }
   },
   {
    "box": {
     "id": "wbp",
     "maxclass": "newobj",
     "patching_rect": [
      48,
      851,
      90,
      22
     ],
     "text": "svf~ 600 0.7"
    }
   },
   {
    "box": {
     "id": "sway_abs",
     "maxclass": "newobj",
     "patching_rect": [
      240,
      811,
      40,
      22
     ],
     "text": "abs"
    }
   },
   {
    "box": {
     "id": "wfreq_sc",
     "maxclass": "newobj",
     "patching_rect": [
      240,
      845,
      170,
      22
     ],
     "text": "scale 0. 1. 350. 1700."
    }
   },
   {
    "box": {
     "id": "wfreq_m",
     "maxclass": "message",
     "patching_rect": [
      240,
      880,
      58,
      22
     ],
     "text": "$1 150"
    }
   },
   {
    "box": {
     "id": "wfreq",
     "maxclass": "newobj",
     "patching_rect": [
      240,
      914,
      51,
      22
     ],
     "text": "line~"
    }
   },
   {
    "box": {
     "id": "wamp_sc",
     "maxclass": "newobj",
     "patching_rect": [
      432,
      811,
      149,
      22
     ],
     "text": "scale 0. 1. 0. 0.06"
    }
   },
   {
    "box": {
     "id": "wamp_m",
     "maxclass": "message",
     "patching_rect": [
      432,
      845,
      58,
      22
     ],
     "text": "$1 250"
    }
   },
   {
    "box": {
     "id": "wamp",
     "maxclass": "newobj",
     "patching_rect": [
      432,
      880,
      51,
      22
     ],
     "text": "line~"
    }
   },
   {
    "box": {
     "id": "wind_out",
     "maxclass": "newobj",
     "patching_rect": [
      48,
      949,
      40,
      22
     ],
     "text": "*~"
    }
   },
   {
    "box": {
     "id": "hp",
     "maxclass": "newobj",
     "patching_rect": [
      624,
      811,
      100,
      22
     ],
     "text": "svf~ 3800 0.5"
    }
   },
   {
    "box": {
     "id": "fl_abs",
     "maxclass": "newobj",
     "patching_rect": [
      784,
      811,
      40,
      22
     ],
     "text": "abs"
    }
   },
   {
    "box": {
     "id": "ramp_fl_sc",
     "maxclass": "newobj",
     "patching_rect": [
      784,
      845,
      149,
      22
     ],
     "text": "scale 0. 1. 0. 0.03"
    }
   },
   {
    "box": {
     "id": "ramp_fl_m",
     "maxclass": "message",
     "patching_rect": [
      784,
      880,
      51,
      22
     ],
     "text": "$1 60"
    }
   },
   {
    "box": {
     "id": "ramp_fl",
     "maxclass": "newobj",
     "patching_rect": [
      784,
      914,
      51,
      22
     ],
     "text": "line~"
    }
   },
   {
    "box": {
     "id": "rustle",
     "maxclass": "newobj",
     "patching_rect": [
      624,
      949,
      40,
      22
     ],
     "text": "*~"
    }
   },
   {
    "box": {
     "id": "n_bell",
     "maxclass": "comment",
     "patching_rect": [
      48,
      1012,
      560,
      20
     ],
     "text": "가지 종소리: 자람 × 48이 한 칸 바뀔 때마다(자랄 땐 올라가고 시들 땐 내려감) 5음 음계 → 메아리(glow가 깊게)"
    }
   },
   {
    "box": {
     "id": "b_mul",
     "maxclass": "newobj",
     "patching_rect": [
      48,
      1041,
      51,
      22
     ],
     "text": "* 48."
    }
   },
   {
    "box": {
     "id": "b_int",
     "maxclass": "newobj",
     "patching_rect": [
      48,
      1075,
      40,
      22
     ],
     "text": "i"
    }
   },
   {
    "box": {
     "id": "b_chg",
     "maxclass": "newobj",
     "patching_rect": [
      48,
      1110,
      58,
      22
     ],
     "text": "change"
    }
   },
   {
    "box": {
     "id": "b_mod",
     "maxclass": "newobj",
     "patching_rect": [
      48,
      1144,
      44,
      22
     ],
     "text": "% 10"
    }
   },
   {
    "box": {
     "id": "b_scale",
     "maxclass": "newobj",
     "patching_rect": [
      48,
      1179,
      520,
      22
     ],
     "text": "expr 72 + 12*($i1/5) + 2*(($i1%5)==1) + 4*(($i1%5)==2) + 7*(($i1%5)==3) + 9*(($i1%5)==4)"
    }
   },
   {
    "box": {
     "id": "b_mtof",
     "maxclass": "newobj",
     "patching_rect": [
      48,
      1213,
      44,
      22
     ],
     "text": "mtof"
    }
   },
   {
    "box": {
     "id": "b_t",
     "maxclass": "newobj",
     "patching_rect": [
      48,
      1248,
      51,
      22
     ],
     "text": "t b f"
    }
   },
   {
    "box": {
     "id": "bell1",
     "maxclass": "newobj",
     "patching_rect": [
      240,
      1288,
      58,
      22
     ],
     "text": "cycle~"
    }
   },
   {
    "box": {
     "id": "b_p",
     "maxclass": "newobj",
     "patching_rect": [
      368,
      1254,
      58,
      22
     ],
     "text": "* 2.76"
    }
   },
   {
    "box": {
     "id": "bell2",
     "maxclass": "newobj",
     "patching_rect": [
      368,
      1288,
      58,
      22
     ],
     "text": "cycle~"
    }
   },
   {
    "box": {
     "id": "b_env_m",
     "maxclass": "message",
     "patching_rect": [
      48,
      1288,
      114,
      22
     ],
     "text": "0.2 4, 0. 2200"
    }
   },
   {
    "box": {
     "id": "b_env",
     "maxclass": "newobj",
     "patching_rect": [
      48,
      1322,
      51,
      22
     ],
     "text": "line~"
    }
   },
   {
    "box": {
     "id": "bell",
     "maxclass": "newobj",
     "patching_rect": [
      240,
      1357,
      40,
      22
     ],
     "text": "*~"
    }
   },
   {
    "box": {
     "id": "tin",
     "maxclass": "newobj",
     "patching_rect": [
      528,
      1357,
      90,
      22
     ],
     "text": "tapin~ 3000"
    }
   },
   {
    "box": {
     "id": "tout",
     "maxclass": "newobj",
     "patching_rect": [
      528,
      1392,
      110,
      22
     ],
     "text": "tapout~ 410 690"
    }
   },
   {
    "box": {
     "id": "fb_l",
     "maxclass": "newobj",
     "patching_rect": [
      528,
      1426,
      65,
      22
     ],
     "text": "*~ 0.45"
    }
   },
   {
    "box": {
     "id": "fb_r",
     "maxclass": "newobj",
     "patching_rect": [
      688,
      1426,
      65,
      22
     ],
     "text": "*~ 0.45"
    }
   },
   {
    "box": {
     "id": "wet_sc",
     "maxclass": "newobj",
     "patching_rect": [
      880,
      1288,
      163,
      22
     ],
     "text": "scale 0. 1.5 0.25 0.9"
    }
   },
   {
    "box": {
     "id": "wet_m",
     "maxclass": "message",
     "patching_rect": [
      880,
      1322,
      58,
      22
     ],
     "text": "$1 400"
    }
   },
   {
    "box": {
     "id": "wet",
     "maxclass": "newobj",
     "patching_rect": [
      880,
      1357,
      51,
      22
     ],
     "text": "line~"
    }
   },
   {
    "box": {
     "id": "wet_l",
     "maxclass": "newobj",
     "patching_rect": [
      528,
      1466,
      40,
      22
     ],
     "text": "*~"
    }
   },
   {
    "box": {
     "id": "wet_r",
     "maxclass": "newobj",
     "patching_rect": [
      688,
      1466,
      40,
      22
     ],
     "text": "*~"
    }
   },
   {
    "box": {
     "id": "n_out",
     "maxclass": "comment",
     "patching_rect": [
      48,
      1518,
      420,
      20
     ],
     "text": "모두 더함 → 크기 0.35 → 자르기 → 스피커(dac~) · 소리 크기 → level_out"
    }
   },
   {
    "box": {
     "id": "master",
     "maxclass": "newobj",
     "patching_rect": [
      48,
      1547,
      65,
      22
     ],
     "text": "*~ 0.35"
    }
   },
   {
    "box": {
     "id": "clip",
     "maxclass": "newobj",
     "patching_rect": [
      48,
      1581,
      100,
      22
     ],
     "text": "clip~ -0.9 0.9"
    }
   },
   {
    "box": {
     "id": "dac",
     "maxclass": "newobj",
     "patching_rect": [
      48,
      1616,
      72,
      22
     ],
     "text": "dac~ 1 2"
    }
   },
   {
    "box": {
     "id": "peak",
     "maxclass": "newobj",
     "patching_rect": [
      272,
      1616,
      100,
      22
     ],
     "text": "peakamp~ 100"
    }
   }
  ],
  "lines": [
   {
    "patchline": {
     "source": [
      "lb",
      0
     ],
     "destination": [
      "start",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "start",
      0
     ],
     "destination": [
      "node",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "node",
      0
     ],
     "destination": [
      "bridge",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "bridge",
      0
     ],
     "destination": [
      "node",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "lb",
      0
     ],
     "destination": [
      "dsp_dl",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "dsp_dl",
      0
     ],
     "destination": [
      "dsp_on",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "growth_in",
      0
     ],
     "destination": [
      "root_pitch",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "root_pitch",
      0
     ],
     "destination": [
      "root_mtof",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "root_mtof",
      0
     ],
     "destination": [
      "root_m",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "root_m",
      0
     ],
     "destination": [
      "f0",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "f0",
      0
     ],
     "destination": [
      "saw1",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "f0",
      0
     ],
     "destination": [
      "det",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "det",
      0
     ],
     "destination": [
      "saw2",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "f0",
      0
     ],
     "destination": [
      "subm",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "subm",
      0
     ],
     "destination": [
      "sub",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "saw1",
      0
     ],
     "destination": [
      "rootf",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "saw2",
      0
     ],
     "destination": [
      "rootf",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "sub",
      0
     ],
     "destination": [
      "rootf",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "growth_in",
      0
     ],
     "destination": [
      "cut_sc",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "cut_sc",
      0
     ],
     "destination": [
      "cut_m",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "cut_m",
      0
     ],
     "destination": [
      "cut",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "cut",
      0
     ],
     "destination": [
      "rootf",
      1
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "growth_in",
      0
     ],
     "destination": [
      "root_amp_sc",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "root_amp_sc",
      0
     ],
     "destination": [
      "root_amp_m",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "root_amp_m",
      0
     ],
     "destination": [
      "root_amp",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "rootf",
      0
     ],
     "destination": [
      "root_out",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "root_amp",
      0
     ],
     "destination": [
      "root_out",
      1
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "f0",
      0
     ],
     "destination": [
      "ch_m4",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "ch_m4",
      0
     ],
     "destination": [
      "ch_o4",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "f0",
      0
     ],
     "destination": [
      "ch_m6",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "ch_m6",
      0
     ],
     "destination": [
      "ch_o6",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "f0",
      0
     ],
     "destination": [
      "ch_m10",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "ch_m10",
      0
     ],
     "destination": [
      "ch_o10",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "f0",
      0
     ],
     "destination": [
      "ch_m12",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "ch_m12",
      0
     ],
     "destination": [
      "ch_o12",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "ch_o4",
      0
     ],
     "destination": [
      "choir_mix",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "ch_o6",
      0
     ],
     "destination": [
      "choir_mix",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "ch_o10",
      0
     ],
     "destination": [
      "choir_mix",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "ch_o12",
      0
     ],
     "destination": [
      "choir_mix",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "glow_in",
      0
     ],
     "destination": [
      "choir_amp_sc",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "choir_amp_sc",
      0
     ],
     "destination": [
      "choir_amp_m",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "choir_amp_m",
      0
     ],
     "destination": [
      "choir_amp",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "choir_amp",
      0
     ],
     "destination": [
      "choir_mix",
      1
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "choir_mix",
      0
     ],
     "destination": [
      "trem",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "sway_in",
      0
     ],
     "destination": [
      "trem_amt_sc",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "trem_amt_sc",
      0
     ],
     "destination": [
      "trem_amt_m",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "trem_amt_m",
      0
     ],
     "destination": [
      "trem_amt",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "trem_amt",
      0
     ],
     "destination": [
      "trem",
      1
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "noise",
      0
     ],
     "destination": [
      "wbp",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "sway_in",
      0
     ],
     "destination": [
      "sway_abs",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "sway_abs",
      0
     ],
     "destination": [
      "wfreq_sc",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "wfreq_sc",
      0
     ],
     "destination": [
      "wfreq_m",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "wfreq_m",
      0
     ],
     "destination": [
      "wfreq",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "wfreq",
      0
     ],
     "destination": [
      "wbp",
      1
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "wind_in",
      0
     ],
     "destination": [
      "wamp_sc",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "wamp_sc",
      0
     ],
     "destination": [
      "wamp_m",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "wamp_m",
      0
     ],
     "destination": [
      "wamp",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "wbp",
      2
     ],
     "destination": [
      "wind_out",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "wamp",
      0
     ],
     "destination": [
      "wind_out",
      1
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "noise",
      0
     ],
     "destination": [
      "hp",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "flutter_in",
      0
     ],
     "destination": [
      "fl_abs",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "fl_abs",
      0
     ],
     "destination": [
      "ramp_fl_sc",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "ramp_fl_sc",
      0
     ],
     "destination": [
      "ramp_fl_m",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "ramp_fl_m",
      0
     ],
     "destination": [
      "ramp_fl",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "hp",
      1
     ],
     "destination": [
      "rustle",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "ramp_fl",
      0
     ],
     "destination": [
      "rustle",
      1
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "growth_in",
      0
     ],
     "destination": [
      "b_mul",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "b_mul",
      0
     ],
     "destination": [
      "b_int",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "b_int",
      0
     ],
     "destination": [
      "b_chg",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "b_chg",
      0
     ],
     "destination": [
      "b_mod",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "b_mod",
      0
     ],
     "destination": [
      "b_scale",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "b_scale",
      0
     ],
     "destination": [
      "b_mtof",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "b_mtof",
      0
     ],
     "destination": [
      "b_t",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "b_t",
      1
     ],
     "destination": [
      "bell1",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "b_t",
      1
     ],
     "destination": [
      "b_p",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "b_p",
      0
     ],
     "destination": [
      "bell2",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "b_t",
      0
     ],
     "destination": [
      "b_env_m",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "b_env_m",
      0
     ],
     "destination": [
      "b_env",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "bell1",
      0
     ],
     "destination": [
      "bell",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "bell2",
      0
     ],
     "destination": [
      "bell",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "b_env",
      0
     ],
     "destination": [
      "bell",
      1
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "bell",
      0
     ],
     "destination": [
      "tin",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "tin",
      0
     ],
     "destination": [
      "tout",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "tout",
      0
     ],
     "destination": [
      "fb_l",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "tout",
      1
     ],
     "destination": [
      "fb_r",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "fb_l",
      0
     ],
     "destination": [
      "tin",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "fb_r",
      0
     ],
     "destination": [
      "tin",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "glow_in",
      0
     ],
     "destination": [
      "wet_sc",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "wet_sc",
      0
     ],
     "destination": [
      "wet_m",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "wet_m",
      0
     ],
     "destination": [
      "wet",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "fb_l",
      0
     ],
     "destination": [
      "wet_l",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "fb_r",
      0
     ],
     "destination": [
      "wet_r",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "wet",
      0
     ],
     "destination": [
      "wet_l",
      1
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "wet",
      0
     ],
     "destination": [
      "wet_r",
      1
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "root_out",
      0
     ],
     "destination": [
      "master",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "trem",
      0
     ],
     "destination": [
      "master",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "wind_out",
      0
     ],
     "destination": [
      "master",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "rustle",
      0
     ],
     "destination": [
      "master",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "bell",
      0
     ],
     "destination": [
      "master",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "wet_l",
      0
     ],
     "destination": [
      "master",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "wet_r",
      0
     ],
     "destination": [
      "master",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "master",
      0
     ],
     "destination": [
      "clip",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "clip",
      0
     ],
     "destination": [
      "dac",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "clip",
      0
     ],
     "destination": [
      "dac",
      1
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "clip",
      0
     ],
     "destination": [
      "peak",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "peak",
      0
     ],
     "destination": [
      "level_out",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "peak",
      0
     ],
     "destination": [
      "bridge",
      0
     ]
    }
   }
  ]
 }
}