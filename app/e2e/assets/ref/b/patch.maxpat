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
     "id": "mod",
     "maxclass": "newobj",
     "text": "cycle~ 3",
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
     "id": "depth",
     "maxclass": "newobj",
     "text": "*~ 100",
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
     "id": "base",
     "maxclass": "newobj",
     "text": "+~ 440",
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
     "id": "car",
     "maxclass": "newobj",
     "text": "cycle~",
     "numinlets": 2,
     "numoutlets": 1,
     "outlettype": [
      "signal"
     ],
     "patching_rect": [
      30,
      150,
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
      190,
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
      "mod",
      0
     ],
     "destination": [
      "depth",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "depth",
      0
     ],
     "destination": [
      "base",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "base",
      0
     ],
     "destination": [
      "car",
      0
     ]
    }
   },
   {
    "patchline": {
     "source": [
      "car",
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
      "car",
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