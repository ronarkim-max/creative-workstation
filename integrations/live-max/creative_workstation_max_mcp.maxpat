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
     "id": "title",
     "maxclass": "comment",
     "patching_rect": [
      1180,
      15,
      420,
      40
     ],
     "varname": "title",
     "text": "Creative Workstation ⇄ Max · 앱이 이 패치를 보고(다리) MCP로 뒤에서 지어요(에이전트). 127.0.0.1만."
    }
   },
   {
    "box": {
     "id": "lb",
     "maxclass": "newobj",
     "patching_rect": [
      1180,
      60,
      72,
      22
     ],
     "varname": "lb",
     "text": "loadbang",
     "numinlets": 1,
     "numoutlets": 1
    }
   },
   {
    "box": {
     "id": "start",
     "maxclass": "message",
     "patching_rect": [
      1180,
      90,
      100,
      22
     ],
     "varname": "start",
     "text": "script start",
     "numinlets": 2,
     "numoutlets": 1
    }
   },
   {
    "box": {
     "id": "node",
     "maxclass": "newobj",
     "patching_rect": [
      1180,
      120,
      260,
      22
     ],
     "varname": "node",
     "text": "node.script cw_max_net.js @restart 0",
     "numinlets": 1,
     "numoutlets": 2
    }
   },
   {
    "box": {
     "id": "bridge",
     "maxclass": "newobj",
     "patching_rect": [
      1180,
      150,
      160,
      22
     ],
     "varname": "bridge",
     "text": "js cw_max_patch.js",
     "numinlets": 1,
     "numoutlets": 1
    }
   },
   {
    "box": {
     "id": "dsp_dl",
     "maxclass": "newobj",
     "patching_rect": [
      1460,
      60,
      79,
      22
     ],
     "varname": "dsp_dl",
     "text": "delay 800",
     "numinlets": 1,
     "numoutlets": 1
    }
   },
   {
    "box": {
     "id": "dsp_on",
     "maxclass": "message",
     "patching_rect": [
      1460,
      90,
      93,
      22
     ],
     "varname": "dsp_on",
     "text": "; dsp start",
     "numinlets": 2,
     "numoutlets": 1
    }
   },
   {
    "box": {
     "id": "mcp_note",
     "maxclass": "comment",
     "patching_rect": [
      1180,
      200,
      420,
      36
     ],
     "varname": "mcp_note",
     "text": "Max MCP 에이전트 — 앱이 켤 때만 돌아요(직접 켜려면 cw_mcp_node에 script start). 이 물체들은 지우지 마세요."
    }
   },
   {
    "box": {
     "id": "cw_mcp_node",
     "maxclass": "newobj",
     "patching_rect": [
      1180,
      245,
      330,
      22
     ],
     "varname": "cw_mcp_node",
     "text": "node.script cw_max_mcp_node.js @autostart 0 @restart 0",
     "numinlets": 1,
     "numoutlets": 2
    }
   },
   {
    "box": {
     "id": "cw_mcp_cmd",
     "maxclass": "newobj",
     "patching_rect": [
      1180,
      280,
      107,
      22
     ],
     "varname": "cw_mcp_cmd",
     "text": "route command",
     "numinlets": 1,
     "numoutlets": 2
    }
   },
   {
    "box": {
     "id": "cw_mcp_req",
     "maxclass": "newobj",
     "patching_rect": [
      1290,
      280,
      107,
      22
     ],
     "varname": "cw_mcp_req",
     "text": "route request",
     "numinlets": 1,
     "numoutlets": 2
    }
   },
   {
    "box": {
     "id": "cw_mcp_js",
     "maxclass": "newobj",
     "patching_rect": [
      1180,
      315,
      110,
      22
     ],
     "varname": "cw_mcp_js",
     "text": "js max_mcp.js",
     "numinlets": 1,
     "numoutlets": 3
    }
   },
   {
    "box": {
     "id": "cw_mcp_v8",
     "maxclass": "newobj",
     "patching_rect": [
      1310,
      350,
      170,
      22
     ],
     "varname": "cw_mcp_v8",
     "text": "v8 max_mcp_v8_add_on.js",
     "numinlets": 1,
     "numoutlets": 2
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
      "cw_mcp_node",
      0
     ],
     "destination": [
      "cw_mcp_cmd",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "cw_mcp_node",
      0
     ],
     "destination": [
      "cw_mcp_req",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "cw_mcp_cmd",
      0
     ],
     "destination": [
      "cw_mcp_js",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "cw_mcp_req",
      0
     ],
     "destination": [
      "cw_mcp_js",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "cw_mcp_js",
      1
     ],
     "destination": [
      "cw_mcp_node",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "cw_mcp_js",
      2
     ],
     "destination": [
      "cw_mcp_v8",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "cw_mcp_v8",
      1
     ],
     "destination": [
      "cw_mcp_node",
      0
     ]
    }
   }
  ]
 }
}