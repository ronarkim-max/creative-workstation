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
      340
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
      }
    ]
  }
}