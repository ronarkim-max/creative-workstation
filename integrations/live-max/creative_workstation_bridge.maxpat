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
   100,
   100,
   700,
   480
  ],
  "boxes": [
   {
    "box": {
     "id": "title",
     "maxclass": "comment",
     "patching_rect": [
      30,
      15,
      620,
      40
     ],
     "text": "Creative Workstation ⇄ Max — 이 패치의 물체·연결·값을 앱에 보이고, 앱이 숫자 상자 값을 바꿀 수 있어요(127.0.0.1만). 앱을 켜 두면 저절로 붙습니다."
    }
   },
   {
    "box": {
     "id": "lb",
     "maxclass": "newobj",
     "patching_rect": [
      30,
      70,
      70,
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
      30,
      100,
      90,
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
      30,
      135,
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
      30,
      175,
      160,
      22
     ],
     "text": "js cw_max_patch.js"
    }
   },
   {
    "box": {
     "id": "note",
     "maxclass": "comment",
     "patching_rect": [
      310,
      135,
      340,
      50
     ],
     "text": "아래는 시험용 소리: freq·gain 숫자를 바꾸거나, 앱 Max 구조 탭에서 바꿔 보세요. 소리는 ezdac~를 눌러 켭니다."
    }
   },
   {
    "box": {
     "id": "freq_lm",
     "maxclass": "newobj",
     "patching_rect": [
      30,
      230,
      90,
      22
     ],
     "text": "loadmess 220"
    }
   },
   {
    "box": {
     "id": "gain_lm",
     "maxclass": "newobj",
     "patching_rect": [
      200,
      230,
      90,
      22
     ],
     "text": "loadmess 0.1"
    }
   },
   {
    "box": {
     "id": "freq",
     "maxclass": "flonum",
     "patching_rect": [
      30,
      260,
      80,
      22
     ],
     "varname": "freq"
    }
   },
   {
    "box": {
     "id": "gain",
     "maxclass": "flonum",
     "patching_rect": [
      200,
      260,
      80,
      22
     ],
     "varname": "gain"
    }
   },
   {
    "box": {
     "id": "osc",
     "maxclass": "newobj",
     "patching_rect": [
      30,
      300,
      80,
      22
     ],
     "text": "cycle~"
    }
   },
   {
    "box": {
     "id": "amp",
     "maxclass": "newobj",
     "patching_rect": [
      30,
      340,
      190,
      22
     ],
     "text": "*~"
    }
   },
   {
    "box": {
     "id": "dac",
     "maxclass": "ezdac~",
     "patching_rect": [
      30,
      385,
      45,
      45
     ]
    }
   },
   {
    "box": {
     "id": "peak",
     "maxclass": "newobj",
     "patching_rect": [
      240,
      385,
      100,
      22
     ],
     "text": "peakamp~ 100"
    }
   },
   {
    "box": {
     "id": "rule_note",
     "maxclass": "comment",
     "text": "규칙 자리(FOUR-01): 0..1 → 이 사이 계산 상자 → freq. 앱이 이 계산을 그대로 옮겨 쓰고, 앱이 rule_in을 바꾸면 Max가 직접 계산해 위 소리(freq)를 바꿔요. 상자를 바꾸고 저장하면 앱이 새 계산을 읽어요.",
     "patching_rect": [
      420,
      230,
      360,
      64
     ]
    }
   },
   {
    "box": {
     "id": "rule_in",
     "maxclass": "flonum",
     "patching_rect": [
      420,
      300,
      80,
      22
     ],
     "varname": "rule_in",
     "minimum": 0.0,
     "maximum": 1.0
    }
   },
   {
    "box": {
     "id": "rule_scale",
     "maxclass": "newobj",
     "text": "scale 0. 1. 48. 84.",
     "patching_rect": [
      420,
      330,
      130,
      22
     ],
     "numinlets": 6,
     "numoutlets": 1,
     "outlettype": [
      ""
     ]
    }
   },
   {
    "box": {
     "id": "rule_mtof",
     "maxclass": "newobj",
     "text": "mtof",
     "patching_rect": [
      420,
      360,
      50,
      22
     ],
     "numinlets": 1,
     "numoutlets": 1,
     "outlettype": [
      ""
     ]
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
      "freq_lm",
      0
     ],
     "destination": [
      "freq",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "gain_lm",
      0
     ],
     "destination": [
      "gain",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "freq",
      0
     ],
     "destination": [
      "osc",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "gain",
      0
     ],
     "destination": [
      "amp",
      1
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "osc",
      0
     ],
     "destination": [
      "amp",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "amp",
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
      "amp",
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
      "amp",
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
      "bridge",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "rule_in",
      0
     ],
     "destination": [
      "rule_scale",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "rule_scale",
      0
     ],
     "destination": [
      "rule_mtof",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "rule_mtof",
      0
     ],
     "destination": [
      "freq",
      0
     ]
    }
   }
  ]
 }
}
