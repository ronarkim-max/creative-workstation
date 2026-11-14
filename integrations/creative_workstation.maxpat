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
      650,
      470
    ],
    "boxes": [
      {
        "box": {
          "id": "title",
          "maxclass": "comment",
          "text": "Creative Workstation / Max — localhost only. Start receiver, then send Mapper Amount from the workstation.",
          "patching_rect": [
            30,
            20,
            550,
            40
          ]
        }
      },
      {
        "box": {
          "id": "start",
          "maxclass": "message",
          "text": "script start",
          "patching_rect": [
            30,
            80,
            100,
            24
          ]
        }
      },
      {
        "box": {
          "id": "stop",
          "maxclass": "message",
          "text": "script stop",
          "patching_rect": [
            150,
            80,
            100,
            24
          ]
        }
      },
      {
        "box": {
          "id": "node",
          "maxclass": "newobj",
          "text": "node.script max_receiver.js @restart 0",
          "patching_rect": [
            30,
            130,
            350,
            24
          ]
        }
      },
      {
        "box": {
          "id": "number",
          "maxclass": "flonum",
          "patching_rect": [
            30,
            190,
            150,
            24
          ]
        }
      },
      {
        "box": {
          "id": "feedback",
          "maxclass": "newobj",
          "text": "prepend observed",
          "patching_rect": [
            30,
            240,
            170,
            24
          ]
        }
      },
      {
        "box": {
          "id": "note",
          "maxclass": "comment",
          "text": "0…1 live amount. No audio device or user patch is modified. Closing this patch stops its receiver.",
          "patching_rect": [
            220,
            190,
            360,
            40
          ]
        }
      },
      {
        "box": {
          "id": "from_note",
          "maxclass": "comment",
          "text": "Max → 앱: 아래 숫자(0…1)를 바꾸면 앱의 Mapper Amount가 따라갑니다(앱 '외부 연결'에서 Max 잇기 시작). 위 숫자(앱에서 받은 값)와 따로라 서로 되돌려 보내지 않습니다.",
          "patching_rect": [
            30,
            290,
            550,
            40
          ]
        }
      },
      {
        "box": {
          "id": "from_max",
          "maxclass": "flonum",
          "patching_rect": [
            30,
            340,
            150,
            24
          ]
        }
      },
      {
        "box": {
          "id": "from_prepend",
          "maxclass": "newobj",
          "text": "prepend from_max",
          "patching_rect": [
            30,
            390,
            170,
            24
          ]
        }
      }
    ],
    "lines": [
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
            "stop",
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
            "number",
            0
          ]
        }
      },
      {
        "patchline": {
          "source": [
            "number",
            0
          ],
          "destination": [
            "feedback",
            0
          ]
        }
      },
      {
        "patchline": {
          "source": [
            "feedback",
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
            "from_max",
            0
          ],
          "destination": [
            "from_prepend",
            0
          ]
        }
      },
      {
        "patchline": {
          "source": [
            "from_prepend",
            0
          ],
          "destination": [
            "node",
            0
          ]
        }
      }
    ]
  }
}