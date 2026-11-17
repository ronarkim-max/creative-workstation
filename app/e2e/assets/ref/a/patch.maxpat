{
 "patcher": {
  "fileversion": 1,
  "appversion": {
   "major": 8,
   "minor": 6,
   "revision": 0
  },
  "rect": [
   0,
   0,
   600,
   400
  ],
  "boxes": [
   {
    "box": {
     "id": "carrier",
     "maxclass": "newobj",
     "text": "cycle~ 220",
     "numinlets": 2,
     "numoutlets": 1,
     "outlettype": [
      "signal"
     ],
     "patching_rect": [
      30,
      30,
      120,
      22
     ]
    }
   },
   {
    "box": {
     "id": "lfo",
     "maxclass": "newobj",
     "text": "cycle~ 2",
     "numinlets": 2,
     "numoutlets": 1,
     "outlettype": [
      "signal"
     ],
     "patching_rect": [
      30,
      70,
      120,
      22
     ]
    }
   },
   {
    "box": {
     "id": "mul",
     "maxclass": "newobj",
     "text": "*~",
     "numinlets": 2,
     "numoutlets": 1,
     "outlettype": [
      "signal"
     ],
     "patching_rect": [
      30,
      110,
      120,
      22
     ]
    }
   },
   {
    "box": {
     "id": "out",
     "maxclass": "newobj",
     "text": "dac~",
     "numinlets": 2,
     "numoutlets": 0,
     "outlettype": [],
     "patching_rect": [
      30,
      150,
      120,
      22
     ]
    }
   }
  ],
  "lines": [
   {
    "patchline": {
     "source": [
      "carrier",
      0
     ],
     "destination": [
      "mul",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "lfo",
      0
     ],
     "destination": [
      "mul",
      1
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "mul",
      0
     ],
     "destination": [
      "out",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "mul",
      0
     ],
     "destination": [
      "out",
      1
     ]
    }
   }
  ]
 }
}