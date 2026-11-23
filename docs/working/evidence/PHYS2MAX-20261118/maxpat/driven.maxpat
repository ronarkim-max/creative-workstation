{
	"patcher": {
		"fileversion": 1,
		"appversion": {
			"major": 9,
			"minor": 0,
			"revision": 0,
			"architecture": "x64",
			"modernui": 1
		},
		"classnamespace": "box",
		"rect": [
			80,
			80,
			700,
			260
		],
		"boxes": [
			{
				"box": {
					"id": "cw-note",
					"maxclass": "comment",
					"numinlets": 1,
					"numoutlets": 0,
					"patching_rect": [
						20,
						10,
						640,
						34
					],
					"text": "driven — Blender Simulation Zone의 물리 관계(p, v)를 gen~ history 되먹임으로 다시 지은 새 패치. 한 샘플 = Blender 한 프레임. 실제 Max에서 돌려 본 것이 아님."
				}
			},
			{
				"box": {
					"id": "cw-x",
					"maxclass": "flonum",
					"numinlets": 1,
					"numoutlets": 2,
					"outlettype": [
						"",
						"bang"
					],
					"parameter_enable": 0,
					"patching_rect": [
						20,
						60,
						80,
						22
					],
					"varname": "x"
				}
			},
			{
				"box": {
					"id": "cw-sig",
					"maxclass": "newobj",
					"numinlets": 1,
					"numoutlets": 1,
					"outlettype": [
						"signal"
					],
					"patching_rect": [
						20,
						95,
						60,
						22
					],
					"text": "sig~"
				}
			},
			{
				"box": {
					"id": "cw-gen",
					"maxclass": "newobj",
					"numinlets": 1,
					"numoutlets": 1,
					"outlettype": [
						"signal"
					],
					"patching_rect": [
						20,
						130,
						120,
						22
					],
					"text": "gen~",
					"patcher": {
						"fileversion": 1,
						"appversion": {
							"major": 9,
							"minor": 0,
							"revision": 0,
							"architecture": "x64",
							"modernui": 1
						},
						"classnamespace": "dsp.gen",
						"rect": [
							100,
							100,
							720,
							480
						],
						"boxes": [
							{
								"box": {
									"id": "g1",
									"maxclass": "newobj",
									"numinlets": 1,
									"numoutlets": 1,
									"outlettype": [
										""
									],
									"patching_rect": [
										20,
										20,
										100,
										22
									],
									"text": "history p 0"
								}
							},
							{
								"box": {
									"id": "g2",
									"maxclass": "newobj",
									"numinlets": 1,
									"numoutlets": 1,
									"outlettype": [
										""
									],
									"patching_rect": [
										130,
										20,
										100,
										22
									],
									"text": "history v 0"
								}
							},
							{
								"box": {
									"id": "g3",
									"maxclass": "newobj",
									"numinlets": 2,
									"numoutlets": 1,
									"outlettype": [
										""
									],
									"patching_rect": [
										240,
										20,
										100,
										22
									],
									"text": "+"
								}
							},
							{
								"box": {
									"id": "g4",
									"maxclass": "newobj",
									"numinlets": 2,
									"numoutlets": 1,
									"outlettype": [
										""
									],
									"patching_rect": [
										350,
										20,
										100,
										22
									],
									"text": "+"
								}
							},
							{
								"box": {
									"id": "g5",
									"maxclass": "newobj",
									"numinlets": 1,
									"numoutlets": 1,
									"outlettype": [
										""
									],
									"patching_rect": [
										460,
										20,
										100,
										22
									],
									"text": "sin"
								}
							},
							{
								"box": {
									"id": "g6",
									"maxclass": "newobj",
									"numinlets": 2,
									"numoutlets": 1,
									"outlettype": [
										""
									],
									"patching_rect": [
										570,
										20,
										100,
										22
									],
									"text": "+ 1"
								}
							},
							{
								"box": {
									"id": "g7",
									"maxclass": "newobj",
									"numinlets": 0,
									"numoutlets": 1,
									"outlettype": [
										""
									],
									"patching_rect": [
										20,
										60,
										100,
										22
									],
									"text": "elapsed"
								}
							},
							{
								"box": {
									"id": "g8",
									"maxclass": "newobj",
									"numinlets": 2,
									"numoutlets": 1,
									"outlettype": [
										""
									],
									"patching_rect": [
										130,
										60,
										100,
										22
									],
									"text": "* 0.3"
								}
							},
							{
								"box": {
									"id": "g9",
									"maxclass": "newobj",
									"numinlets": 2,
									"numoutlets": 1,
									"outlettype": [
										""
									],
									"patching_rect": [
										240,
										60,
										100,
										22
									],
									"text": "* 2"
								}
							},
							{
								"box": {
									"id": "g10",
									"maxclass": "newobj",
									"numinlets": 2,
									"numoutlets": 1,
									"outlettype": [
										""
									],
									"patching_rect": [
										350,
										60,
										100,
										22
									],
									"text": "+"
								}
							},
							{
								"box": {
									"id": "g11",
									"maxclass": "newobj",
									"numinlets": 0,
									"numoutlets": 1,
									"outlettype": [
										""
									],
									"patching_rect": [
										460,
										60,
										100,
										22
									],
									"text": "in 1"
								}
							},
							{
								"box": {
									"id": "g12",
									"maxclass": "newobj",
									"numinlets": 2,
									"numoutlets": 1,
									"outlettype": [
										""
									],
									"patching_rect": [
										570,
										60,
										100,
										22
									],
									"text": "-"
								}
							},
							{
								"box": {
									"id": "g13",
									"maxclass": "newobj",
									"numinlets": 2,
									"numoutlets": 1,
									"outlettype": [
										""
									],
									"patching_rect": [
										20,
										100,
										100,
										22
									],
									"text": "* 4"
								}
							},
							{
								"box": {
									"id": "g14",
									"maxclass": "newobj",
									"numinlets": 2,
									"numoutlets": 1,
									"outlettype": [
										""
									],
									"patching_rect": [
										130,
										100,
										100,
										22
									],
									"text": "-"
								}
							},
							{
								"box": {
									"id": "g15",
									"maxclass": "newobj",
									"numinlets": 2,
									"numoutlets": 1,
									"outlettype": [
										""
									],
									"patching_rect": [
										240,
										100,
										100,
										22
									],
									"text": "* 0.8"
								}
							},
							{
								"box": {
									"id": "g16",
									"maxclass": "newobj",
									"numinlets": 2,
									"numoutlets": 1,
									"outlettype": [
										""
									],
									"patching_rect": [
										350,
										100,
										100,
										22
									],
									"text": "/ 24"
								}
							},
							{
								"box": {
									"id": "g17",
									"maxclass": "newobj",
									"numinlets": 2,
									"numoutlets": 1,
									"outlettype": [
										""
									],
									"patching_rect": [
										460,
										100,
										100,
										22
									],
									"text": "/ 24"
								}
							},
							{
								"box": {
									"id": "g18",
									"maxclass": "newobj",
									"numinlets": 1,
									"numoutlets": 0,
									"outlettype": [],
									"patching_rect": [
										570,
										100,
										100,
										22
									],
									"text": "out 1"
								}
							}
						],
						"lines": [
							{
								"patchline": {
									"source": [
										"g1",
										0
									],
									"destination": [
										"g3",
										0
									]
								}
							},
							{
								"patchline": {
									"source": [
										"g2",
										0
									],
									"destination": [
										"g4",
										0
									]
								}
							},
							{
								"patchline": {
									"source": [
										"g7",
										0
									],
									"destination": [
										"g6",
										0
									]
								}
							},
							{
								"patchline": {
									"source": [
										"g6",
										0
									],
									"destination": [
										"g8",
										0
									]
								}
							},
							{
								"patchline": {
									"source": [
										"g8",
										0
									],
									"destination": [
										"g5",
										0
									]
								}
							},
							{
								"patchline": {
									"source": [
										"g5",
										0
									],
									"destination": [
										"g9",
										0
									]
								}
							},
							{
								"patchline": {
									"source": [
										"g9",
										0
									],
									"destination": [
										"g10",
										0
									]
								}
							},
							{
								"patchline": {
									"source": [
										"g11",
										0
									],
									"destination": [
										"g10",
										1
									]
								}
							},
							{
								"patchline": {
									"source": [
										"g10",
										0
									],
									"destination": [
										"g12",
										0
									]
								}
							},
							{
								"patchline": {
									"source": [
										"g1",
										0
									],
									"destination": [
										"g13",
										0
									]
								}
							},
							{
								"patchline": {
									"source": [
										"g13",
										0
									],
									"destination": [
										"g12",
										1
									]
								}
							},
							{
								"patchline": {
									"source": [
										"g12",
										0
									],
									"destination": [
										"g14",
										0
									]
								}
							},
							{
								"patchline": {
									"source": [
										"g2",
										0
									],
									"destination": [
										"g15",
										0
									]
								}
							},
							{
								"patchline": {
									"source": [
										"g15",
										0
									],
									"destination": [
										"g14",
										1
									]
								}
							},
							{
								"patchline": {
									"source": [
										"g14",
										0
									],
									"destination": [
										"g16",
										0
									]
								}
							},
							{
								"patchline": {
									"source": [
										"g16",
										0
									],
									"destination": [
										"g4",
										1
									]
								}
							},
							{
								"patchline": {
									"source": [
										"g4",
										0
									],
									"destination": [
										"g17",
										0
									]
								}
							},
							{
								"patchline": {
									"source": [
										"g17",
										0
									],
									"destination": [
										"g3",
										1
									]
								}
							},
							{
								"patchline": {
									"source": [
										"g3",
										0
									],
									"destination": [
										"g1",
										0
									]
								}
							},
							{
								"patchline": {
									"source": [
										"g4",
										0
									],
									"destination": [
										"g2",
										0
									]
								}
							},
							{
								"patchline": {
									"source": [
										"g3",
										0
									],
									"destination": [
										"g18",
										0
									]
								}
							}
						]
					}
				}
			},
			{
				"box": {
					"id": "cw-snap",
					"maxclass": "newobj",
					"numinlets": 2,
					"numoutlets": 1,
					"outlettype": [
						""
					],
					"patching_rect": [
						20,
						165,
						90,
						22
					],
					"text": "snapshot~ 50"
				}
			},
			{
				"box": {
					"id": "cw-y",
					"maxclass": "flonum",
					"numinlets": 1,
					"numoutlets": 2,
					"outlettype": [
						"",
						"bang"
					],
					"parameter_enable": 0,
					"patching_rect": [
						20,
						200,
						80,
						22
					],
					"varname": "y"
				}
			}
		],
		"lines": [
			{
				"patchline": {
					"source": [
						"cw-x",
						0
					],
					"destination": [
						"cw-sig",
						0
					]
				}
			},
			{
				"patchline": {
					"source": [
						"cw-sig",
						0
					],
					"destination": [
						"cw-gen",
						0
					]
				}
			},
			{
				"patchline": {
					"source": [
						"cw-gen",
						0
					],
					"destination": [
						"cw-snap",
						0
					]
				}
			},
			{
				"patchline": {
					"source": [
						"cw-snap",
						0
					],
					"destination": [
						"cw-y",
						0
					]
				}
			}
		]
	}
}
