# RT-VIEW-01 실시간 실사 화면 — 팀 계약(2026-11-22 22:55)

## 계약 변경 (RT1 · 11-22 23:40 — 구현과 맞춤 · 더하기만, 위 형식은 그대로 유효)
1. **구운 그림은 물체마다**(재질마다가 아님): 같은 재질이라도 물체마다 UV가 다르므로 `RtMaterial.maps`는 비워 두고, 새 요청 `bake`의 답 `bakes[i].maps`(관리 폴더 안 그림 이름 — `renderImage(이름)`로 받음) + 그 물체의 **UV 메시**(`mesh`: 점·법선 세계 좌표 · `uvs` · `indices` · `faceMaterial`)를 씀. `bakes[i].fp` = 구울 때 그 물체의 평가 메시 지문 — 지금 evaluate의 `fp`와 같을 때만 그 그림이 정확(시간에 따라 모양이 바뀌는 물체는 `geometryChanges`가 붙고 다른 프레임에서는 근사). normal 지도는 **물체 공간**(`xform.matrix`로 돌림), baseColor는 sRGB, roughness·normal은 Non-Color.
2. 메시 재질: `meshes[i].materials: (string|null)[]`(칸 이름) + `faceMaterial`(재질이 둘 이상일 때만 · 삼각형마다 칸 번호). 사이드카 원문은 base64 문자열, **데스크톱이 `Uint8Array`로 풀어 줌**. 옛 `material`(첫 재질 값)도 그대로.
3. evaluate 답의 새 칸: `materials: RtMaterial[]` · `lights: RtLight[]` · `world: RtWorld` · `frame`(이 답의 장면 프레임) · `rtMs`. `rt: false`면 뺌. 카메라에 `lens`·`sensor`·`sensorFit`·`clip` 더함.
4. `RtMaterial` 더한 칸: `volumeOnly`(겉면 없는 안개 상자 — 겉면으로 그리지 않음) · `coat`·`coatRoughness` · `thinFilm{thickness, ior}` · `bump`(범프 노드 이름) · `layers`(Mix로 섞인 BSDF와 무게). `RtLight`: `shape`·`angle`·`shadow`·`approx`(빛 노드 텍스처 — 커스틱 Voronoi 등). `RtWorld`: `fog.source`('world' 또는 'object:Mist') · `fogVolumes[]`(체적 상자마다 세계 상자 `box` + 값).
5. `tracks` 답: `{ type: 'tracks', fps, frames, step, tracks, ms }` · 트랙에 `step`·`size`(한 프레임 값 수). 경로 더함: `spot`(크기·흐림) · `frame`(카메라 네 귀 12 — evaluate `cameras[].frame`과 같은 뜻) · `lens` · `node:<RNA 경로>`(빛·재질·세계 노드의 애니메이션 값 원래 그대로 — 예: `material:TW_BrineMat:node:nodes["Brine Flow"].outputs[0].default_value`, 빛 `CausticSpot`의 `node:nodes["Caustic 1"].inputs[1].default_value` — 실시간 셰이더가 절차 노드를 따라 하면 이 값을 씀). 범위 안에서 **안 바뀌는 값은 트랙을 만들지 않음**(evaluate 값이 그대로). `geometry` 트랙에 `why`(구조에서 읽은 이유). 값 읽기: `blend-rt.ts` `trackAt(트랙, 프레임)`(표본 사이는 지어내지 않고 가까운 아래 표본).
7. evaluate `knownTopo: { 물체: topo }`(빈 `{}` = 지문 주세요): 답 메시에 `topo`(삼각형 지문) · 같으면 `topoSame: true`이고 **`indices` 없음**(앱이 가진 삼각형 그대로 · 점·법선만 새로) — Brine처럼 점만 움직이는 물체의 프레임마다 바이트를 줄임. 안 보내면 지금과 같음.
6. evaluate `enc: 'b64'`(데스크톱이 저절로 붙임 — 화면은 지금처럼 형식 배열을 받음): 점·법선 Float32 · 삼각형 Uint32를 base64로. 형식: `app/src/loop/blend-rt.ts`(blend-sidecar.ts가 다시 내보냄).

사용자 원문(11-22 22:53~22:54): "렌더가 된 상태로 왔다 갔다 하면서 구경도 하고 보면서 수정하고 어떻게 개발 디자인도 하고 이런 거를 하려는 거지" · "어떻게 해도 상관없으니까 네가 최선의 방법을 찾아가지고 결과물도 좋으면서 시간도 짧게 걸리면서 실시간으로 편집 가능하게 가장 최선의 방법으로".

## 계약 변경 (RT-Q2 · 11-23 · `claude/rt-q2` — 더하기만, 옛 답·옛 앱 그대로)
- evaluate 답 `view: { transform, look, exposure, gamma, display }`(장면 view_settings — RT2 요청 ① 끝냄; 앱은 노출 2^exposure · Look 대비로 톤).
- `RtMaterial` 더한 칸: `thinWall`(Principled Thin Wall) · `dispersion`을 Blender 5 소켓에서도(= Transmission Dispersion Scale / Abbe Number — n_F − n_C = (n − 1)·dispersion 정의 그대로 · 조수정 결정 1/18). 이어진 바탕색 = **텍스처 값 표본 24개의 색 평균**(예전: 평균값 하나를 색 띠에 · 그리고 Mix MULTIPLY를 MIX로 계산하던 결함 — 조수정 벽 0.71 → (0.21, 0.18, 0.18)).
- 메시 더한 칸: `vertexEmission`(점마다 방출 rgb × 세기 · Float32 base64 — 데스크톱이 Float32Array로 풂) + `vertexEmissionMaterial`(그 재질 칸에만 씀) — 재질 방출이 **점 속성**(Attribute GEOMETRY 노드)과 계산 노드로만 정해질 때(텍스처는 평균). 조수정: `tw_age` → Age Glow 색 띠 × 0.3(어린 결정만 청록으로 빛남 — 한 평균값이면 결정 전체가 같은 청록 판).
- `RtLight.visible`(Cycles 빛 광선 보임 — 다 켜져 있으면 칸 없음): `camera`(빛 겉면이 화면에 보임 — 조수정 빛 다섯 모두 false) · `volume_scatter`(부피 산란) 등.

## 계약 변경 (RT3 · 11-22 밤)
- RT3(11-22 밤): `evaluate`에 선택 칸 `frame?: number` — 그 프레임으로 평가하고 장면의 지금 프레임은 되돌림 · 답에 `frame`(평가한 프레임). 앱은 geometry 물체를 `{type:'evaluate', frame, objects:[…], measures:[], known}`로 부름. 그리기 칸은 `GlFrame.track`(RtSample — blend-rt-time.ts)으로 그 프레임 표본을 넘김.

- RT-PLAYGEO-01(11-23 · 앱만 — 사이드카 형식 그대로): 지오메트리 열쇠 = `장면~실시간 값`. 장면이 바뀌면 편집(옛 답 버림) · 재생 중 실시간 값만 흐르면 답을 받아 둠(같은 장면의 가장 가까운 지난 프레임을 보임). 앱의 tracks 요청은 64프레임 조각 · 재생 중엔 하나씩(사이드카를 1 s 넘게 잡지 않게).

## 결정(Claude — 사용자가 방법을 맡김)
- 미리 굽기(TIDE-ANIM-01 애니메이션 렌더)는 남기되 주 길이 아님. **주 길 = 앱 안 실시간 화면**(기존 `app/src/app/blend-gl.ts` WebGL2 뷰포트·일꾼 스레드 `blend-gl-worker.ts`를 **넓힘** — 새 엔진 따로 만들지 않음, OPEN-CREATIVE-SIMPLE).
- Blender(사이드카)는 장면을 **계산**하고 데이터를 보냄: 메시(지금 evaluate) + 재질·빛·카메라·세계·애니메이션 트랙(새 칸). 앱이 GPU로 **장면 빛**으로 그림(스튜디오 빛 아님). Cycles는 최종 내보내기에만.
- 목표: PC(NVIDIA)에서 1080p 30fps 이상, 타임라인 끌기 즉시, 값 고치면 바로.
- 정직: 실시간 그림은 "실시간(근사)" 표시, Cycles와 같은 그림이라 주장하지 않음. 실제로 근사한 것(굴절·분산·안개·커스틱)을 문서 표에 적음.

## 데이터 계약 (사이드카 → 앱) — `evaluate` 답에 더하는 칸(옛 답은 그대로 · 칸이 없으면 지금처럼 스튜디오 빛)
```ts
type RtMaterial = { name: string; baseColor: [r,g,b,a]; metallic: number; roughness: number; ior: number; transmission: number;
  dispersion?: number; emission: [r,g,b]; emissionStrength: number; alpha: number; subsurface?: number; subsurfaceColor?: [r,g,b];
  volume?: { density: number; color: [r,g,b]; anisotropy: number; absorption?: [r,g,b] };
  maps?: { baseColor?: string; roughness?: string; normal?: string; height?: string }  // 구운 그림(앱 관리 폴더 file URL · 같은 sha면 다시 안 굽기)
  approx?: string[]  // 실시간으로 못 옮긴 노드 이름(정직)
}
type RtLight = { name: string; type: 'POINT'|'SUN'|'SPOT'|'AREA'; color: [r,g,b]; energy: number; radius: number; spotSize?: number; spotBlend?: number; size?: [w,h]; matrix: number[16] }
type RtWorld = { color: [r,g,b]; strength: number; fog?: { density: number; color: [r,g,b]; anisotropy: number; height?: number } }
type RtTrack = { target: string /* 물체·빛·카메라 이름 */; path: 'matrix'|'energy'|'color'|'material:<name>:<field>'|'world:<field>'; frames: [start, end]; values: number[] /* 프레임마다 평평하게(행렬은 16개씩) */ }
// evaluate 답에: meshes[i].material?: string (또는 materials: string[] + faceMaterial?: Uint8Array) · materials: RtMaterial[] · lights: RtLight[] · world: RtWorld · cameras(기존)
// 새 요청: { type: 'tracks', frames:[a,b] } → { type: 'tracks', fps, tracks: RtTrack[] } — 키프레임·드라이버를 사이드카가 프레임마다 실제로 평가해 굽은 값(지어낸 보간 없음)
// 지오메트리가 시간에 따라 바뀌는 물체(GN·변형)는 tracks에 { target, path: 'geometry', frames } 표시만 → 앱이 그 프레임 evaluate를 늦은 것-이김으로 부름
```
- 정본 구현 담당: RT1(데이터). RT2·RT3는 이 계약으로 짜고, RT1이 바꾸면 이 파일 맨 위 "계약 변경"에 적음.

## 팀
- RT1 데이터·속도: 사이드카 칸·tracks·재질 굽기 · 지금 6초/장 원인 쪼개 재기(평가/그리기/저장·전달)
- RT2 실시간 실사 렌더러: blend-gl 넓힘 — 장면 빛(점·태양·스폿·면 근사) · GGX PBR · 그림자 지도 · 투과·굴절(화면 공간) + 분산 · 물 · 안개(높이 안개 + 빛 산란) · 블룸 · AgX 톤 · 일꾼 스레드
- RT3 시간·편집: 타임라인 끌기·재생 → tracks로 즉시 + geometry 늦은 것-이김 evaluate · 편집 즉시 반영 · 화면 표시("실시간(근사)" · fps)
- RT4 품질 대조: 같은 프레임 실시간 그림 ↔ Cycles 렌더를 나란히·수치로(조수정 장 I~IV) · 차이 큰 곳을 RT2에 알림 · e2e 진짜 bpy

## TIDE-ROCK-01 계약 더함·근사 표(11-23 · `claude/tide-rock` — 더하기만, 옛 답·옛 앱 그대로 · 아래 TIDE-SALT-01·RT-Q2 바위 줄보다 이것이 이김)
- `RtMaterial.relief?`(사이드카 `blender_rt.rock_relief` — **노드 값 그대로**, 못 읽는 사슬이면 칸 없음 = 예전 근사): `textures[≤4]`{node, kind 'voronoi'(F1·유클리드·3D · scale, rand) | 'noise'(fBM·정규화·왜곡 0 · scale, detail, rough, lacunarity)} — 벡터는 Texture Coordinate Object만 ·
  `bumps[≤4]`{node, strength, distance, invert, w{텍스처 번호: 무게}} — 안쪽부터(재질 Displacement(물체 공간 · 배율 = distance · 세기 1) → Principled Normal에 이어진 Bump 사슬) · 높이 = Σ 무게 × 텍스처(Math ADD·SUBTRACT·MULTIPLY(상수)·MULTIPLY_ADD만) ·
  `albedo?`{ramp[≤4 멈춤 [자리, r, g, b]], constant, fac{w, c, wave}, wave?{scale, distortion, detail, dscale, drough, phase, dir, profile}, grain?{tex, range[from, to, toMin, toMax]}}('Salt Colours'·'Grain Brightness' — 이름 붙은 노드). 있으면 재질 평균 바탕색에서 그 몫을 뺌(force 1 — 조수정 벽·둔덕 baseColor = 1).
- 셰이더: uniform `uRel`(vec4 × 24 · `RELIEF_VEC4`) · `uRelK` · 꼭짓점 `vO`(물체 공간 자리) · GLSL `blend-rt-relief.ts`(예전 근사 rockN도 이 파일로 옮김 — 셰이더 파일 크기 상한).
| 무엇 | 실시간에서 실제로 하는 것 | Cycles와 다른 점 |
|---|---|---|
| 평평한 음영 + 범프 | 메시 `smooth: false`면 범프 재질도 **면 법선**(Blender와 같음 · RT-Q2는 꼭짓점 법선 — 부드러운 '구름'의 큰 몫) | 같음(면 법선 = 화면 미분) |
| 잔 모양 | Voronoi F1 거리 기울기(해석적 — 가장 가까운 점에서 멀어지는 방향 × 배율) · 잡음 = 값 잡음 옥타브 + 해석적 미분(퍼짐 ×0.676) · Bump: n′ = normalize(n − 거리 · 겉면 기울기) → mix(n, n′, 세기) | 해시가 달라 무늬 자리는 다름(같은 크기·같은 기울기 분포 — 법선 그림으로 잼) · 진짜 변위로 꼭짓점이 움직이지 않음(±1.75 cm · BUMP로 바꿔도 Cycles 법선이 같음을 잼) |
| 대역 제한 | 잡음 옥타브 주파수 × 화소 크기(물체 공간 fwidth) 0.3 → 0.6 · Voronoi 칸 0.5 → 1.0이면 그 기울기를 0으로 · '낮음' 단계 옥타브 ≤ 6 | Cycles는 화소 안 여러 표본 — 먼 곳 평균은 같은 뜻 |
| 바탕색 | 색 띠(선형 멈춤) ← Σ 무게 × 텍스처 값 + Wave(띠 · sin/saw/tri · 왜곡 = 값 잡음 fBM · 위상 화소 변화 1.5~3 rad이면 0.5) · × 알갱이(Voronoi 칸 색 R → Map Range) | Wave 왜곡·알갱이 색 해시는 근사(같은 범위·몫) · 반짝 칸('Sparkle Cells' 140/m)·거칠기 잡음은 안 함 |
| 비용 | 벽·둔덕 화소: Voronoi 2 × 27칸 + 잡음 ≤ 7+2옥타브 + Wave fBM ≤ 9옥타브(먼 곳은 대역 제한으로 덜) ≈ 해시 200번 — 예전 근사(값 잡음 43번 = 해시 ~340번)보다 적음 | PC GPU 미측정 — 추정 −0.3 ~ +0.3 ms(CURRENT_STATE TIDE-ROCK-01) |

## TIDE-SALT-01 계약 더함·근사 표(11-23 · `claude/tide-salt` — 더하기만, 옛 답·옛 앱 그대로 · 아래 RT-STRIPES-01·TIDE-SKILLS2-01 표보다 이것이 이김)
- `RtSurfaceLayer`(wetbloom) 더함: `crust`{scale, detail, rough, lacunarity, from, to, spread, opacity, film, damp, rim[lo, mid, hi, 무게]}('Bloom Crust'·'Bloom Crust Mask'·'Bloom Spread'·'Bloom Opacity'·'Bloom Film'·'Damp Salt'·'Crevice Rim Up/Down'·'Rim Weight') · `dripSlope`[from, to, toMin, toMax]('Drip Slope') · `bloomColor`는 'Salt Bloom Colour'가 있으면 그 A 색. 없으면(옛 답) 셰이더가 예전 길.
- 셰이더 uniform `uLay` 6 → 10 vec4(`LAYER_VEC4` — 칸 20~39: 피복·기울기). 겉면 무늬 GLSL은 `blend-rt-glsl-layers.ts`(파일 크기 상한으로 나눔).
| 무엇 | 실시간에서 실제로 하는 것 | Cycles와 다른 점 |
|---|---|---|
| 소금 결정 피복 | 덮임 = max(능선, 틈 가장자리 × 무게) × 소금꽃 양(물체 속성 · 시간) × 마름 · 덩이 = smoothstep(문턱, 잔 잡음 + 덮임 × 번짐) × 반투명 + 덮임 × 막 · 색 × mix(1, 젖은 쪽 어둡기, 젖음) — 노드 값 그대로 | 잔 잡음은 값 잡음 옥타브(배율·틈새 2^i·거칠기^i · 퍼짐을 Blender Noise에 맞춤 ×0.676)라 무늬는 다름(같은 몫·같은 크기 분포) · 옥타브 주파수 × 화소 크기 0.3 → 0.6이면 평균으로(빠진 퍼짐만큼 문턱을 넓힘 — 먼 곳은 덮임 기대값) · 피는 자리 밖은 잡음을 안 셈 |
| 흘러내린 줄 기울기 | 범프 전 법선 |z| → 'Drip Slope' 값으로 줄 몫을 곱함 | 같음(Blender Geometry 법선 = 부드러운 법선) |
| 비용 | 피는 자리 안 화소만 값 잡음 ≤ 7옥타브(먼 곳은 2~3옥타브만 — 나머지는 대역 제한으로 건너뜀) | PC GPU 미측정 — 추정 +0.05~0.2 ms(CURRENT_STATE TIDE-SALT-01) |

## RT-STRIPES-01 근사 표 고친 줄(11-23 · `claude/rt-stripes` — 형식 그대로 · 아래 TIDE-SKILLS2-01 표보다 이것이 이김)
| 무엇 | 실시간에서 실제로 하는 것 | Cycles와 다른 점 |
|---|---|---|
| 흘러내린 줄·성장 줄 대역 제한 | 화면 미분(fwidth)으로 화소당 위상 변화를 재서, 줄 폭에 가까우면 그 화소의 해석적 평균으로 부드럽게(흘러내린 줄: 문턱 위 sin 몫 평균 · 성장 줄: 0.5) · 흘러내린 줄은 x를 한 주기 안으로 접어 곱함(좌표 래핑) | Cycles는 화소 안 여러 표본 평균 — 같은 뜻(먼 곳 = 평균) · 전환 구간(줄 폭의 ⅓~1)은 부드러운 섞기 근사 |
| 값 잡음 해시 | 정수 해시 pcg3d(격자 정수 → uint 섞기) — GPU·정밀도와 상관없이 같은 값 | 잡음 무늬가 Blender Noise 노드와 같은 식 아님(전과 같음 · 무늬만 바뀜) |

## TIDE-SKILLS2-01 계약 더함·근사 표(11-23 · `claude/tide-skills2` — 더하기만, 옛 답·옛 앱 그대로 · 아래 TIDE-SKILLS-01 표보다 이것이 이김)
- `RtMaterial.surfaceLayers?: RtSurfaceLayer[]`(사이드카 `blender_rt.surface_layers` — **이름 붙은 노드의 값 그대로**): `crystal`{attr, comp, bandFreq, bandRough, milky[from,to,toMin,toMax], smudge[scale,from,to,rough]} · `wetbloom`{wetTop, wetBottom, wetProp, wetDark, wetRough, wetCoat, drip[from,max], dripScale, attr, ridge[from,to], bloomProp, bloomColor, bloomRough, crevice[from,to,toMin,toMax]}. 층이 있으면 재질 평균(baseColor·roughness·coat)은 그 층 몫을 뺀 값(force — 실시간이 화소마다 다시 더함).
- 메시 `vertexScalar`(점마다 Float32 · base64 → 데스크톱 Float32Array) + `vertexScalarName`('tw_convex.0' 등) · `props`{물체 속성: 지금 값}(재질의 Attribute OBJECT가 읽는 것).
- `tracks`: 물체 사용자 속성 키 → `{ target: 물체, path: 'prop:<이름>' }`(값만 읽음 — 재질 키처럼 재질을 다시 읽지 않음). 앱: `propsAt(물체, props, 표본.other)`.
| 무엇 | 실시간에서 실제로 하는 것 | Cycles와 다른 점 |
|---|---|---|
| 젖은 선·흘러내린 줄 | Map Range(세계 z: 젖음 위(물체 속성 · 시간) → 아래) · 세로 줄 = 같은 주파수(6×배율×20 rad/m)의 sin + 잡음 왜곡 → 문턱 위 몫 × 최대 · 젖으면 바탕 × 'Wet Darkness' · 거칠기 → 0.12 · 코트 = 젖음 × 'Wet Coat' | Wave 왜곡 식은 같은 식이 아님(잡음 근사) |
| 틈 때·소금꽃 | 점 속성 볼록(vA) → 'Crevice Darken' 곱 · 'Ridge Mask' × 소금꽃 양(물체 속성 · 시간) × (1 − 젖음) → 'Salt Bloom Mix' 색 · 'Bloom Roughness' | 같음(점 속성 보간 · 같은 값) |
| 결정 성장 줄·흐림·얼룩 | 점 속성 축 높이 × bandFreq의 톱니(fract) × 줄 거칠기 · 뿌리 흐림 Map Range · 얼룩 = fbm(세계 자리 × 배율)의 문턱 위 몫 × 0.12 | 줄 왜곡·범프 높이는 안 함 · 얼룩은 같은 잡음 식이 아님 |
| 흡수(두 겉면 길) | T = exp(−σ·현 길이) — 앞면 ↔ 진짜 뒷면 깊이 차(1/cos를 두 번 세던 것 고침) · 안쪽 되비침 T^1.6 · 전반사 T³(갇힌 빛이 현을 여러 번 — ASSUMPTION TIDE-SKILLS2-TIR3) | 경로 추적 아님 · 결정 속 산란·커스틱 몫이 작아 짙은 흡수에서 Cycles보다 어두움(장 II 결정 0.305 / 0.399) |
| 비용 | 동굴 화소 fbm 1 · 결정 화소 fbm 1 · 빛 하나 더(ShaftLight — 장면 쪽) | PC GPU 미측정(VM 소프트웨어 GL) |

## TIDE-SKILLS-01 근사 표 고친 줄(11-23 · `claude/tide-skills` — 사이드카 형식 그대로 · 아래 RT-Q4 표보다 이것이 이김)
| 무엇 | 실시간에서 실제로 하는 것 | Cycles와 다른 점 |
|---|---|---|
| 결정 두 겉면 굴절 | Wyman 2005(이미지 공간 두 겉면 굴절)를 빌림: RT-Q4 뒷면 깊이 그림에서 2화소 떨어진 네 점의 가운데 차분으로 **뒷면 법선**을 되살려 나가는 굴절(Snell, 채널마다 분산)을 한 번 더 — 결정이 뒤를 크게 꺾어 보임 · 임계각을 넘는 길(kx < 0, ±0.12~0.22 부드럽게)은 **안쪽 전반사**: 반사 방향 둘레(흐림) + 뒷면 법선 빛 반짝임 + 결정 속 방출 되비침 R → 0.92(빛이 갇힘 — 흰 끝·밝은 면) · 빠져나가는 길은 R × 0.6 · 모서리(뒷면 법선이 한 화소에서 크게 바뀜)는 전반사 색 × 1.5(ASSUMPTION TIDE-SKILLS-EDGE) | 뒷면 = 가장 먼 투과 겉면 하나(겹친 결정 다발은 사이 공기까지 한 덩어리) · 전반사 뒤 길은 한 번만(경로 추적 아님) · 깊이 정밀도 때문에 면 안에 얼룩 띠가 남음 |
| 장면 삼각형 상한 | 사이드카 답 MAX_TRIS 40만을 넘으면 **뒤 물체의 삼각형이 잘려**(답 `truncated`) 실시간 그림에서 둔덕이 사라짐 — 장면 쪽에서 지킴(조수정 최대 37.4만 · Growth 0.95) | 상한 자체는 그대로(사이드카 코드 안 바꿈) |
| 재질 답 저장(사이드카 · 형식 그대로) | `blender_rt.material_cached`: 노드 그물 지문(`material_hash` — 지금 프레임의 키 값 포함) + 재질 칸 값이 같으면 앞 답 · evaluate의 `materials`와 `tracks`의 키 재질이 씀 — 조수정 evaluate 재질 194 → 7 ms(둘째부터) · Crystal 잇기 evaluate 벽시계 290~370 → 133~161 ms(옛 장면·옛 코드 156~182) | 같은 입력 → 같은 답(시험 `test_material_cache_same_answer_and_follows_edits`) |
| 재질 시간 키 | 큰 재질(동굴 벽)에 키를 두면 `tracks`가 프레임마다 그 재질을 다시 읽어 64프레임 조각 0.4 → 12.5 s(잼) — 조수정은 키를 물체 속성(Attribute OBJECT)에 둠. 실시간 화면은 소금꽃·젖은 선의 시간 변화를 **따르지 않음**(Attribute OBJECT·tw_convex는 근사 재질 값에 없음) | Cycles만 소금꽃이 핌 |

## RT-Q4 근사 표 고친 줄(11-23 · `claude/rt-q4` — 사이드카 형식 그대로 · 아래 RT-Q2 표보다 이것이 이김)
| 무엇 | 실시간에서 실제로 하는 것 | Cycles와 다른 점 |
|---|---|---|
| 결정 두께 | 뒷면 깊이 그림(투과 단단한 물체 · 가장 먼 겉면 · 불투명 깊이로 자름) − 앞면 깊이 · 상한 0.6 m(`THICK.back`) — 예전엔 뒤 벽까지 깊이 차라 늘 0.25 m | 겹친 결정 다발은 사이 공기까지 두께로 셈 |
| 결정 속 방출 | 방출(점마다 · 재질)을 안쪽 벽마다 다시 봄 — R/(1 − R·T) · R = 매끈 0.04(정면) → 0.9(비스듬) · 거칠기 0.05~0.45에서 0.62 쪽 반(ASSUMPTION RT-Q4-EMIT2: Cycles 방출은 겉면 양쪽) | 경로 추적 아님 — 흰 끝·모서리 몫이 Cycles 반쯤(장 I 밝은 몫 0.067 / 0.128) · 면 가장자리 선 없음 |
| 시점 고르기 | 늘 펼친 목록(listbox) — Windows UIA에 카메라 항목이 늘 있음(agent-desktop select) | |

## RT-Q2 근사 표 고친 줄(11-23 · `claude/rt-q2` — 아래 RT2 표보다 이것이 이김)
| 무엇 | 실시간에서 실제로 하는 것 | Cycles와 다른 점 |
|---|---|---|
| 일꾼 스레드 메시 | `blend-gl-remote.ts`가 `materials`·`faceMaterial`(+ `vertexEmission`)을 일꾼에 넘김 — **예전엔 빠뜨려 PC(일꾼 스레드)에서만 물체마다 재질 하나**(결정 속 금 바늘·균열도 결정 재질) · VM 대조는 화면 스레드라 몰랐음 | 같음 |
| 결정 겉면 | 면 법선(날카로운 면) · 굴절 흐림 = 거칠기²×14 밉(예전 거칠기×7 = 결정 전체가 흐린 우윳빛) · 거칠기를 평균 둘레 잡음으로 흔듦(서리·줄무늬 노드 근사) · 채널마다 안쪽 한 번 되비침(세기 0.06~0.5 — 비스듬할수록) · 점마다 방출(tw_age) | 안쪽 되비침은 앞면 법선으로 한 번만(진짜 뒷면 아님) · 면 가장자리 밝은 선 없음(삼각형 경계를 셰이더가 모름) |
| 결정 안 산란·반짝임 | 투과 물체 **바깥** 빛은 안쪽 부피·안쪽 반짝임에 `CAUSTIC` 0.12만(ASSUMPTION RT-Q2-CAUSTIC — Cycles 그림자 광선은 굴절 겉면을 못 지나 안쪽은 커스틱 길로만 밝음) · 물속 빛(상자 안)은 1 · 빛 `visible.volume_scatter: false`면 0 | 커스틱 자체(빛 무늬)는 안 그림 |
| 투과 그림자 | 빛이 투과 물체 상자 안이면 그 물체를 그림자에서 빼는 것은 **물만**(결정 사이 CoreGlow는 결정이 막음 — Cycles 유리와 같음) | |
| 얇은 막(균열) | `thinWall` 재질 = 굴절 없는 막 · Airy 얇은 막 간섭(650·532·450 nm · s 편광) × (화면 탐침 반사 + GGX 빛) · 불투명 위에 섞고 다시 사본 → 결정이 막을 굴절해 보여 줌 | 편광 평균 근사 · 막 뒤 투과는 1 − R(색 없음) |
| 물 부피 | 물 재질 Volume(밀도·색·g)을 안개 광선 걸음의 **물 상자**(높이 감쇠 없음)로 · 안개는 **불투명 깊이**까지 걸음(물 겉면에서 멈추지 않음) — 물속 PoolGlow가 물을 밝힘 | 굴절로 꺾인 광선이 아니라 곧은 광선 · ½ 해상도 |
| 면 빛 | 반지름 칸 = 같은 넓이 원판 반지름 √(A/π) → 1/(d² + R²) = 원판 축 위 조도 식(가까이서 점처럼 터지지 않음) · `visible.camera`가 true면 빛 겉면(휘도 P/(π·A))을 그림(조수정은 모두 false라 안 그림) | |
| 바위(범프 근사 재질) | 범프가 있으면 **꼭짓점 법선**(면 법선이면 낮은 폴리 판 — PC 11-23) + 세 크기 절차 범프(2.2·9·38 /m · 화소보다 잔 것은 흐림) + 바탕색 흔들기(×0.45~1.5 덩어리 · 알갱이 · 틈 어둡게) + 거칠기 흔들기 + 코트 한 겹(GGX 0.06 — 젖은 막 · '낮음' 단계에서는 끔) | 같은 노드 식이 아님(절차 잡음 근사) — 구운 지도(bake)는 아직 안 씀 |
| 되비침 | `BOUNCE` 0.12 → 0.25(바탕색이 0.71 → 0.21로 맞아져 다시 맞춤 — 장 II·III 대조) | 경로 추적 아님 |
| 속도 | 내부 그림 화소 상한 `MAX_PX` 1920×1088(PC 창 2858×1789에서 화면 화소 그대로 그리면 GPU 시간이 넘쳐 저절로 '낮음'(0.5배·그림자 1·반사 없음)으로 떨어졌을 것 — 원인 후보) · GPU 시간 = `EXT_disjoint_timer_query_webgl2`(있으면 · `data-rt-*` stats.timer 'gpu') · 없으면 울타리(합성 대기까지 잼) · 단계 high 1·5그림자·SSR 24 / mid 0.8·4·16 / low 0.6·3·8 — **낮음에서도 굴절·분산·반사·그림자 셋은 남김** | PC GPU 기능별 ms는 아직 못 잼(아래 비용 표는 VM·계산) |

기능별 비용(정직 — PC GPU 미측정 · 화소당 대략 계산): 바위 세 크기 범프 = 값 잡음 108번/화소(가장 큼 · '낮음'은 잔 것 0.7배) · 코트 = 빛 고리 한 번 더(빛 5 × PCF 12 → 그림자 60탭/화소 — 그래서 '낮음'에서 끔) · 결정 안쪽 되비침 = 밉 읽기 3번 · 얇은 막 = 막 화소만 + 사본 한 번(blit + 밉) · 물 상자 = 안개 걸음 안 상자 검사 하나. VM SwiftShader 640×360 '높음' 1.5~2.3 s/장(RT-Q2 전 1.6~1.9 s) — 소프트웨어 GL이라 PC 비율 아님.

## RT2 실시간 렌더 — 근사 표(정직 · 11-22 RT2 `claude/rt-render`) · 코드 `app/src/app/blend-rt-{scene,shaders,renderer,view}.ts`
화면 머리글 = "실시간(근사) · 장면 빛"(RT3 트랙이 있으면 RT3 글). Cycles와 같은 그림이라 주장하지 않음. 대조(VM, 조수정 장 II 프레임 1760 · 640×360 · 같은 카메라): 평균 밝기 실시간 0.321 / Cycles 0.317 · 3×4 칸 밝기 차 대부분 0.05 안(아래 가운데 둔덕 +0.11 · 아래 오른쪽 물 −0.2).

| 무엇 | 실시간에서 실제로 하는 것 | Cycles와 다른 점 |
|---|---|---|
| 빛 단위 | 해 S → 조도 S · 점·스폿 P/4π W/sr · 면 P/π·cosθ (VM 진짜 Cycles 흰 판으로 잼 — 단위 시험) | 같음(잰 값) |
| 면 빛 | 대표점(반사 광선에 가장 가까운 면 위 점, Karis) + 거칠기 넓힘 | LTC 아님 — 큰 면 빛의 반사 모양이 덜 정확 |
| 그림자 | 그림자 지도 high 5 · mid 3 · low 1(장면 가운데에서 센 빛 순 · `shadow:false` 뺌) · PCF 12탭(빛 반지름으로 무름) · 점 빛은 장면 가운데 쪽 **한 방향 126°**만 | 큐브 지도 없음 · 그림자 무름은 근사 · 투과 물체(물·결정)도 그림자를 드리움(Cycles 유리와 같음) |
| 간접광 | 그림자 없는 감싼 빛 × 0.12(`BOUNCE` · d²/(d²+R²)로 빛 가까이 억제) + 세계 색 | 경로 추적 아님 — 동굴 벽끼리 되비춤이 덜함 |
| 재질 | GGX·Smith(높이 상관)·Schlick · 금속 · 방출 · 표면 아래 = 감싼 확산 + 색 | 다층(coat·thinFilm·layers)은 아직 안 씀 · 표면 아래 반지름 무시 |
| 이어진 입력(텍스처 노드) | 평가 답의 대표값 · `approx`에 범프·노이즈가 있으면 **일반 잡음 범프**(세계 자리) | 구운 그림(bake)은 아직 안 씀(UV 메시 RT1 준비됨 — 다음) |
| 투과·굴절 | 불투명 그림 사본을 굴절 방향으로 밀어 읽음(화면 공간) · 두께 = 깊이 차(결정 ≤ 0.25 m · 물 ≤ 3 m) · 거칠기 = 흐린 밉 | 투과 뒤 투과(결정 속 결정·물 밑 결정)는 안 보임 · 화면 밖은 못 굴절 |
| 분산 | 채널마다 IOR(Cauchy: n_F − n_C = (n−1)·dispersion) | 3파장뿐 · 조수정은 dispersion 칸이 없어 0(무지개는 Thin Film — 아직 안 함) |
| 흡수·부피 산란 | Beer-Lambert(흡수 계수 = RT1 정의) · 비스듬하면 길게 · 안 산란 = 받는 빛 × HG 위상 × (1 − e^(−σs·두께)) | 한 번 산란 · 그림자 지도 기준 |
| 물 | 물 이름(brine·water…) + 투과 > 0.5면 해석 잔물결 6 + 저주파 잡음 법선 · 시간 = 트랙 프레임/24(ASSUMPTION RT-FPS) 또는 넘긴 time · 반사 = SSR-lite(high 24걸음 · low 없음) → 못 찾으면 화면 탐침(흐린 밉) | 물결은 장면 모양(키프레임 Brine)과 별개의 잔물결 · 커스틱 없음 |
| 안개 | ½ 해상도 광선 걸음(high 32 · mid 20 · low 12) · `world.fogVolumes` 상자(없으면 volumeOnly 메시 상자) + 세계 안개(높이 감쇠) · HG · 그림자 지도 빛살 | Mist 노이즈·층 모양은 상자 안 높이 감쇠로만 |
| 후처리 | RGBA16F HDR · 블룸(5단 · 0.04) · 노출 2^exposure · **AgX = three.js 식(MIT)** + Look 대비(MHC 1.1) — VM Blender 5.3 AgX MHC 다섯 색과 채널 평균 차 약 0.03 · 비네트 0.18 · FXAA | Blender OCIO AgX와 조금 다름 · TAA 없음 |
| 속도 | 품질 단계 high/mid/low(배율 1·0.75·0.5) · 33 ms 넘는 장 셋이면 한 단 내림 · 14 ms 아래 40장이면 올림 · 일꾼 스레드(OffscreenCanvas) 그대로 · `data-rt-*`(fps·gpu-ms·tier·size·frames) | 이 VM은 SwiftShader(소프트웨어 GL): 1080p low 약 1.3 s/장 · 640×360 high 약 1.8 s/장 — **PC GPU 미측정** |

### TIDE-WATER-01 아래 ⅓(둔덕·물가) 몫 채움(11-23 · `claude/tide-water`) — 이 표가 위 '물'·'간접광'·'빛 노드 텍스처' 줄보다 우선
| 무엇 | 실시간(지금) | 남은 근사·차이 |
|---|---|---|
| 빛 노드 세기(커스틱 무늬 빛) | 사이드카 `light()`: 세기 입력 위에 Voronoi가 있으면 **분포 표본 2048개**를 노드 식에 넣은 평균(`blender_rt_pattern` — Blender voronoi.h 식: F1·F2·가장자리까지 거리 · 유클리드 · Detail 0) — 예전은 평균값 하나(0.35)를 Map Range 문턱(0.07)에 넣어 늘 0.04+0.04 = 0.08(조수정 CausticDown·CausticSpot → 실제 평균 0.432 · ×5.4) · 표본 분포는 W·Scale과 무관 → 지문에서 빼고 저장(키 W가 프레임마다 바뀌어도 같은 답) | 무늬 자체(빛 무늬 자리)는 그대로 안 그림 · 노드끼리 독립 표본(ASSUMPTION TIDE-WATER-INDEP) · 모르는 설정(맨해튼·Smooth F1·Detail>0)은 예전 평균 길 |
| 물 판 안쪽 되비침 | 물 재질 투과 겉면: 굴절 광선(IOR·잔물결 법선) → **물 물체 세계 상자** 면까지(화면 공간 8걸음 — 불투명에 먼저 막히면 0) → 물 → 공기 프레넬(편광 평균 · 전반사 1) → 되비친 길(면 둘까지) 위의 **물 상자 안 빛** 모양 교차(면 빛 원판/사각 · 점·스폿 구 · 스폿 원뿔) · 휘도 = 세기/넓이 · 흡수 exp(−σa·길이) · 빛 광선 보임(첫 길 transmission · 되비친 뒤 glossy)을 따름 · 가장자리 = 화소 넓이만큼 부드럽게(화소보다 작은 구는 넓히고 넓이 비로 줄임) | 물 몸통 = 상자(ASSUMPTION TIDE-WATER-BOX — 조수정 판은 정확) · 되비친 길의 가림 안 봄 · 결정은 안 씀 |
| 물 겉면 반사(화면 밖) | 화면 공간 반사가 못 찾은 곳: 화면 탐침과 **간접광 점**(덩이 = 람베르트 원판 · 휘도 I/(πr²) · 부드러운 무게 2(1 − ρ²)) 중 큰 것 — 물에만 | 덩이 원판은 벽 무늬 없는 부드러운 덩이 · 가림 없음(장 IV 왼아래 둔덕 뒤 벽 덩이가 비침 — Cycles는 어두움) |

잰 몫(Cycles 160×90 16표본 · 아래 ⅓ 선형 · `rt-cycles-lights.py` 새 손잡이 `TW_BOUNCES`·`TW_NO_CAUSTICS`·`TW_WATER`·`TW_HIDE`·`TW_NO_GLOSSY_VIS`): 장 IV PoolGlow 0.0142 = 물 판 아래 면 되비침 0.011(광택 보임 끄면 0.0033) + 물 산란 0.0032(산란 끊으면 0.0110) · 커스틱 0.0007 · 확산 튐 0.0009 / CausticDown 0.0036 = 거의 직접광(물·튐·그림자 없이 Cycles 0.00350 | 실시간 전 0.00073 → 뒤 0.00389 — 빛 노드 평균) / RimLight 0.0026 중 광택 튐 0.0021. 장 II(아래 ⅓ 0.107): 커스틱 몫 ~0.026(PoolGlow 0.013 · CausticSpot 0.005 · ShaftLight 0.003 · 결정 방출 0.005) · PoolGlow 광택 몫 0.018(결정 면에 비친 원판 — 물 판 되비침 길은 장면 기하상 없음). 장 I(0.0056): 커스틱 ~0.0015(CausticSpot 0.001 · 방출 0.0005) · CoreGlow 광택 0.0008 · 결정 방출이 둔덕을 비춤 0.0009 — **아직 안 채움(다음 후보: 투과 그림자/커스틱 · 방출 겉면 빛)**.

### TIDE-LIGHT-01 빛·그림자·톤 맞춤(11-23 · `claude/tide-light`) — 이 표가 위 '그림자'·'간접광'·'후처리' 줄보다 우선
| 무엇 | 실시간(지금) | 남은 근사·차이 |
|---|---|---|
| 톤(보기 변환) | evaluate `view.lut` = 사이드카가 **Blender OCIO 그대로** 만든 3D 표(log2 장면 선형 −13..+7 · 33³ · Uint16 base64 · 키 = transform·look·gamma·display · 노출은 빼고 셈 — 실시간이 2^노출을 먼저 곱함, Blender와 같은 순서) · `view.lutKey` 늘 · 요청 `knownLut`이 같으면 표 없이 키만(PERF-LINK 답 크기) · 표가 없으면 예전 AgX 근사 | 33칸 3선형 — Blender 직접 변환과 최대 0.0056 · 곡선 맞춤(use_curve_mapping)은 안 옮김(approx) · 비네트 0.18은 실시간 쪽 |
| 그림자 | 그림자 켠 빛은 **단계마다 다**(SHADOW_MAX 8 · 예전 high 5·mid 4·low 3이라 여섯째 빛이 가림 없이 벽까지) · 단계는 지도 크기(2048/1024/1024)와 PCF 탭(12/8/6)만 | 점·면 빛은 한 방향 원근(면 빛 180° 퍼짐 중 126° 밖은 그림자 없음) · 큐브 지도 없음 |
| 세계 빛 | `world.visibility` = 카메라 자리에서 고른 96방향 BVH 광선(물·유리·부피만·그림자 끈 물체는 지나감) 중 나가는 몫 e → min(1, 2e) · 겉면 세계 빛 × 이 값(배경 색은 그대로) · 칸 없으면 1 | 한 점(카메라)에서 잼 — 반쯤 트인 장면은 근사(ASSUMPTION TIDE-LIGHT-SKYVIS) |
| 간접광 | `bounce` = 빛마다 방출 분포(스폿 원뿔·blend · 점 구 · 면 코사인 반구)대로 48광선 → 처음 맞은 불투명 겉면을 **모든 빛 함께 덩이 ≤ 12**(무게 = 몫 × 와트 · k-평균) → `vpl: [[x,y,z, nx,ny,nz, 반지름, 재질, {빛: 와트당 몫}]]`, `bounces` = Cycles 확산 튐(min(diffuse, max)) · 실시간 Φ = Σ 몫 × 지금 와트 × 빛 색 × 재질 평균 바탕색 ρ × Σ_{k<N} ρ̄^k, 람베르트 원판(축 세기 Φ/π · 1/(d² + r²)) · 있으면 예전 `BOUNCE` 끔 | 그림자 없음 · 물속 빛이 물 부피에서 흩어져 물 전체가 빛나는 몫(Cycles 장 IV 아래)·결정 속 커스틱은 없음 — 장 IV 벽 PoolGlow 0.29배·CausticDown 0.15배(선형) · 덩이 자리는 evaluate 때 것(빛이 움직이는 동안은 와트만 따름) |

RT2 맞춤(RT4 대조 뒤 · 11-22): `volume.absorption` = **흡수 계수(1/m · RT1 정의 σa = 밀도 × (1 − 색))**로 읽음(T = exp(−σa·두께)) · `volume.density`·`color` = 산란 · 빛 거리 감쇠 1/(d² + max(r², 0.05²)) · 합치기에서 NaN/무한대 → 0 · 빛이 투과 물체 상자 안에 있으면(물속 PoolGlow · 결정 사이 CoreGlow) 그 물체의 투과 칸은 그 빛의 그림자에서 뺌. **아직 못 한 것(RT4 목록)**: 결정 면 구분(평평 음영·가장자리 반사) 더 · 물 아래 청록(Cycles 오른아래 0.38 / 실시간 0.17) · 면 빛 그림자 분포 · 피사계 심도 · 사진 지도(`blend-rt-maps.ts` RT_BOX_GLSL — 지도 그림을 일꾼에 올리는 길이 없어 아직 안 넣음) · 물체별 구운 그림(bakes).
RT2 → RT1 요청(계약 제안 · 더하기만): ① evaluate 답에 `view: { exposure, look }`(장면 색 관리 — 지금 없어 노출 0 · Look 없음으로 그림; 조수정은 0.2 · MHC) ② Principled Volume의 `absorption`은 지금 **흡수색**(0~1)을 그대로 보냄 — Volume Absorption 쪽처럼 계수(밀도 × (1 − 색))로 맞춰 주면 좋음 ③ 이어진 Density(Mist 'Mist Density' 값 노드)를 평가값으로(기본 1.0이면 안개가 지나치게 짙음).

### RT-BLANK-01 못 그릴 때의 길(11-23 · `claude/rt-blank` — 형식 그대로)
- 렌더러 건강 검사(`blend-rt-health.ts` · 처음 세 장·2 s마다: GL 오류 · 가운데 화소 알파 · 예외 · 문맥 잃음) → `blend-gl` 길 사다리 **지금 길 → 안전 길(`RT_SAFE` = P43 방식: 그림자 표본기 5 · PCF 고정 · 간접광 점·물 안쪽·노드 바위·3D 톤 표 끔) → 스튜디오 빛** · 까닭은 머리글 "화면 문제: …" · 톤 표 = RGBA16F 3D(표 없으면 1³ 빈 표). 안전 길로 내려가면 위 TIDE-LIGHT/WATER/ROCK 표의 그 칸은 안 씀(근사 정도가 P43으로 돌아감 — 화면 글로 알림).

### RT-TDR-01 문맥 잃음 뒤 규칙 · 하나씩 끄며 찾는 길(11-23 · `claude/rt-tdr` — 시험·진단용 · 새 사용자 UI 아님 · 기본값은 아무것도 안 끔)
- **규칙(코드 `blend-rt-ladder.ts`)**: 문맥 잃음 한 번 = 그때 길에서 **한 단**(지금 → 안전 · 안전 → 스튜디오 · 스튜디오 그대로). 잃음일 수 있는 실패(빈 화면 · 그리기 예외 · 기록 없는 셰이더 실패)는 바로 안 내리고 80 ms 뒤 문맥이 멀쩡할 때만 한 단(그사이 잃음 알림이 오면 잃음 한 번으로만 셈) · 기록 있는 셰이더 실패는 바로 한 단. 머리글: 두 번째부터 "· 문맥 잃음 N번".
- **P45가 스튜디오까지 간 까닭(코드로 확인 · PC 미확인)**: Chromium은 GPU 프로세스가 죽어도 지금 JS 일 안에서는 `isContextLost()`가 false(잃음 알림은 새 일로 미뤄 옴) — 그 장의 실패(빈 화면/셰이더 기록 빈칸)로 한 단 + 다음 길 셰이더도 못 만들어 또 한 단 → rt가 없어져 잃음 알림 때 글이 맨 "GPU 문맥 잃음(다시 여는 중)"으로 덮임(PC 머리글과 같은 글). 즉 **안전 길이 따로 잃은 것이 아닐 수 있음** — 아래 ②로 PC에서 가림.
- **환경 변수**(앱을 켤 때 · desktop `rt-debug.cjs` → preload `rtDebug()` → `blend-rt-debug.ts` → 화면 스레드 렌더러 / 일꾼 'debug' 글): `CW_RT_FORCE=safe|full|studio`(시작 길 — 잃으면 똑같이 한 단씩) · `CW_RT_OFF=<쉼표 목록>`:

| 이름 | 빼는 것 | 셰이더 정의 |
|---|---|---|
| shadow8 | 그림자 표본기 8칸·모든 빛 그림자 → 5칸·단계별 5/4/3 빛(P43) | RT_SH5 |
| pcfloop | PCF 단계 고리(uPcf로 끊음) → 고정 12탭(P43) | RT_PCF12 |
| vpl | 간접광 점(겉면 조도 · 물에 비친 점) | RT_NO_VPL |
| water | 물 판 안쪽 되비침(굴절 광선 8걸음) | RT_NO_WATER |
| relief | 노드 바위 결 → 예전 범프 근사 | RT_NO_RELIEF |
| tone3d | 3D 톤 표 → AgX 근사 | RT_NO_LUT |
| fog · ssr · layers · coat · hires | (P43 전부터 있던 무거운 일 — 대조) 안개 차례 · 화면 공간 반사 걸음 · 겉면 층 · 코트 빛 합 · 그림 ≤ 1280×720 | coat만 RT_NO_COAT |
`p44`(또는 `all`) = 위 여섯 · **안전 길 = 여섯을 끈 것과 같은 정의 묶음**. 모르는 이름은 머리글에 "모르는 이름 …"으로.
- **머리글**: 끝에 "시험: 끔 vpl,water · 길 safe" · 렌더러가 줄인 것 "그림자 탭 12→10(P43 상한)" · 까닭 "화면 문제: …". `window.__cwRt.stats()`(id 없이) = `{ lost, restored, mode, lostMode, downs[], passMs{그림자·불투명·투과·안개·합치기·블룸·톤·FXAA}, gpuMs, timer, cuts[], debug }`(PC는 개발자 도구가 안 보여 머리글이 주 증거).
- **미리 줄인 것(근거 · 정직)**: ① 고리 안 그림자·깊이 읽기를 `textureLod(…, 0)`로(그림자 지도·깊이는 밉 없음 → **그림 같음** · 고리 안 기울기 연산 없앰 — D3D 컴파일러가 고리를 펼치지 않게. PC 효과 미확인) ② 화소당 그림자 탭(불투명 = 빛 × 탭 · 안개 = 걸음 × (상자 + 1) × 빛 × 탭)이 **P43 값(5/4/3 빛 × 12탭)을 넘지 않게** 탭을 줄임(`blend-rt-budget.ts` — 조수정 그림자 빛 6: 높음 12 → 10 · 중간 8·낮음 6 그대로) — 줄이면 머리글 글 ③ 끈 항은 셰이더 글에서 `#else`로 아예 뺌. 셈 결과(정직): 조수정 '중간'에서 P44의 화소당 그림자 탭은 P43과 같음(6 × 8 = 4 × 12) · 바위 결 해시 수는 예전 범프 잡음과 비슷 — **GPU 일 양 자체가 2초 감시(TDR)를 넘는다는 근거는 약함**(VM 머리 없는 Chromium 320×180 차례별 GPU ms: 그림자 25 · 불투명 34 · 투과 66 · 안개 23 · 합치기·블룸 2 · 톤 1 · FXAA 3 — 소프트웨어 GL). 번역된 셰이더 크기(VM ANGLE→GLSL): 불투명 지금 208 K · 안전 140 K · 투과 221 K · 174 K(P43 139 K · 170 K와 비슷 — ANGLE이 죽은 코드는 이미 뺌). 더 유력: 큰 셰이더를 첫 그리기 때 D3D가 컴파일하며 GPU 프로세스를 오래 붙잡음 → 아래 PC 절차로 가림.

**PC 확인 절차(사용자 · agent-desktop · 한 번에 하나)** — 매번: 앱 끔 → 아래처럼 켬 → 조수정 열기 → 장 IV 프레임 4241 · 장면 카메라 · 멈춤 → **20초** 기다림(첫 그리기 컴파일) → `snapshot --app "Renat Table"`로 머리글 글을 읽어 적음(사진은 저장소 밖).
- 켜기: `desktop_launch app='Renat Table' env=['CW_RT_OFF=vpl,water']` 같은 식(PowerShell이면 `$env:CW_RT_OFF='vpl,water'; & '<설치 폴더>\Renat Table.exe'` — 다음 실행 전 `Remove-Item Env:CW_RT_OFF`).
- 판정: 머리글에 "시험: 끔 …"이 보여야 설정이 들어간 것 · **"화면 문제: … GPU 문맥 잃음"이 없고 그림이 나오면 그 구성은 통과** · 있으면 실패(몇 번째 잃음인지 "문맥 잃음 N번" · 어느 길에서 잃었는지 "실시간 길/안전 길 그리는 중").
1. `env=[]`(기본) — 지금 실행본 그대로: 한 번 잃으면 "실시간 길 그리는 중 GPU 문맥 잃음(다시 열었음) → 안전 길(P43 방식)으로 그림"에서 **멈춰야**(스튜디오로 가면 규칙 결함 — 알려 주세요).
2. `CW_RT_FORCE=safe` — 안전 길로 시작: 잃지 않으면 안전 길은 멀쩡(P45의 두 단은 위 경합) · 잃으면 P43 방식 셰이더도 이 PC에서 문제 → 3은 건너뛰고 알려 주세요.
3. 반 가르기(`CW_RT_OFF`): `shadow8,pcfloop` → `vpl,water` → `relief,tone3d` 셋을 따로. 하나만 통과하면 그 둘을 하나씩(예 `shadow8`, `pcfloop`). 둘 이상 통과면 그 묶음들이 함께 원인(알려 주세요).
4. 찾은 항 이름과 머리글 글 그대로를 알려 주면 그 항을 고침(그 항 끔이 기본이 되지는 않음 — 지금 길 그대로가 목표).
5. **RT-WATER-TDR-01(11-23 · `claude/rt-water-tdr` — P46 반 가르기로 `water` 항이 원인)**: 물 안쪽 되비침 셰이더를 고친 실행본에서 `env=[]`(기본 · `CW_RT_OFF` 없음)로 켜고 장 IV 프레임 4241 장면 카메라 20초 → **머리글에 "문맥 잃음"이 없고 "안전 길" 글이 없으면 통과**(지금 길 그대로 · 물가 타원 빛 보임) · 있으면 그 글 그대로 + `CW_RT_OFF=water`로 한 번 더(그때 잃음 없음 = 아직 물 길 · 다음 후보 = 물 안쪽 되비침을 투과 셰이더 밖 작은 차례로 떼기). 고친 것: 물 고리 = 상수 상한(걸음 8 · 길 2 × 물 안 빛 ≤ 8 — 물 상자 안 빛만 앞에서부터 담은 목록 · 조수정 3) + 조기 break · 고리 안 return 없음 · 상자 면 교차 방향 0 = 부호 있는 1e-6 · 거리 [0, 1e4] · 들어오는 값·답 유한 검사(NaN/무한대 → 0) · 답 ≤ 6e4(RGBA16F) · 물 안 빛이 없으면 물 안쪽 길 안 씀(`uWOn`). 재발 방지 = `blend-rt-limits` 정적 점검(모든 길·모든 끈 항의 모든 프로그램: while·do 없음 · for = int 상수 → 상수 상한 ≤ 64 · 몸통이 고리 수를 안 바꿈).

~23:30 · VM 2코어 · GPU 없음(EEVEE = 소프트웨어 GL) · 다른 팀원 작업과 함께 돌아 부하 2~6 — 숫자는 ±30% 흔들림)
장면 `integrations/artworks/tidewell/blender/tidewell.blend`(bpy 5.3.0). 재는 도구는 저장소 밖 일회용 스크립트(같은 요청을 사이드카에 그대로 보냄).

**1. 6초/장(PC EEVEE 960×440 32샘플)의 원인 — 그림 크기·샘플이 아니라 "한 장마다 드는 고정 값"과 장면 렌더 설정**
- 같은 프레임을 같은 프로세스에서 다시 그려도(평가할 것 없음) 거의 같은 값 → 프레임 평가가 원인이 아님.

| 한 장 단계(VM) | ms |
|---|---|
| `frame_set`(그 프레임 평가: GN·키프레임) | 85~150 (Brine GN ~80 · Crystal ~10 · Cavern은 시간 불변이라 다시 안 함) |
| PNG 쓰기(장면 압축 15) | 2~11 (작은 그림) · 첫 장 ~200 |
| 렌더 32×16·1샘플(그림이 거의 없는데도) | 11 000~31 000 |
| 렌더 240×110·8샘플 | 27 000~40 000 |

- 같은 프로세스에서 하나씩 끄며 32×16·1샘플(두 번째 값 · 셰이더 다시 컴파일 뺌): 장면 그대로 21.9 s → **움직임 흐림 끔 9.7~13.5 s**(장면 `motion_blur_steps 2` = 흐림 단계마다 장면 전체를 시간을 옮겨 다시 평가·다시 그림) → **+ 그림자 끔 4.7 s**(빛 5개 모두 그림자 · 가상 그림자 지도는 그림 크기와 무관하게 단계마다) → + 체적 가볍게(96샘플·칸 4·체적 그림자 16 → 8·16·끔) 3.5 s → + 광선 추적 끔 4.1 s(차이 없음) → + 큰 메시 셋 숨김 3.6 s(나머지 ~3 s = 렌더마다 새 렌더 depsgraph를 만들고 전부 다시 평가·올림 — Cavern GN만 ~340 ms).
- 결론(정직): **원인은 장면 렌더 설정이 곱해지는 구조** — 움직임 흐림 2단계 × (그림자 빛 5개 + 체적 96샘플·체적 그림자) + 렌더마다 새로 만드는 장면 평가. 앱 쪽 전달·PNG는 작음. PC GPU에서의 비율은 미측정 — 렌더 답에 `timing`(frameSet·render·restore)·`look`(흐림·단계·체적·그림자 빛 수)을 붙여 PC에서 숫자를 그대로 받게 함.
- 고친 것/선택지: 렌더 요청 `motionBlur: false`(이 한 장만 흐림 끔 · 되돌림 · 답에 적힘) — 약 2배. 그림자·체적을 줄이는 것은 작품의 모습을 바꾸므로 사이드카가 저절로 하지 않음(앱·사람이 고름). **주 길은 실시간 화면**(RT2)이라 이 렌더는 확인용.

**2. evaluate(실시간 화면이 받는 메시) — 고치기 전 → 뒤(같은 부하에서 연달아)**

| | 고치기 전 | 뒤 |
|---|---|---|
| 장면 전체 평가(사이드카 ms) | 710~753 | **213~274** |
| 프레임 바뀜(Brine·Crystal만 다시) 사이드카 ms | 440~498 | **171~193** |
| 그 왕복(받아 JSON 풂까지) ms | 663~827 | **218~277** |
| 그 답 바이트 | 6.65 MB | **4.76 MB**(base64 Float32) |
| 같은 장면(모두 same) | 86 | 96(지문 계산 — 다음 후보) |
| 재질·빛·세계 칸 계산(rtMs) | — | ~21 |
- 고친 곳: 점·법선을 Python 한 점씩 → `foreach_get` + numpy(같은 식) · 재기(면적·부피·높이)도 numpy · 데스크톱이 `enc: 'b64'`를 저절로 붙여 바이트로 받음(화면은 지금처럼 형식 배열).
- 물체마다 평가 값(VM): Cavern(변위 GN 64.8k점·112.6k면) 다시 평가 323~379 ms 지만 **시간 불변** → 프레임이 바뀌어도 다시 안 함 · Brine(물결 GN 62.7k점) 82~92 ms · Crystal(GN 10.6k점) ~9 ms · Mist 8점(체적 상자). 1200→1201에서 바뀌는 것: Crystal·Brine(Cavern 아님 — 지문으로 확인).
- **tracks**: 프레임 1~240 1.1 s(4.5 ms/프레임 · GN은 표본 동안 꺼서 평가하지 않음 — 행렬·빛·재질에 안 닿음을 확인하고) · 1~5120 step 16 = 1.2~2.9 s.
- **bake**(Cycles CPU · VM): Crystal 64²·1샘플 세 칸 33 s(대부분 칸마다 Cycles 장면 준비) · 다시 부르면 0 ms(같은 열쇠 = 파일 다시 씀). PC GPU 1024² 미측정.

**3. 남은 것(다음 후보)**: 같은 장면 evaluate도 물체 전부 지문을 다시 계산(~90 ms — depsgraph 갱신 기록으로 바뀐 물체만 셀 수 있음) · Brine은 점만 바뀌는데 삼각형까지 다시 보냄(위상 지문으로 indices 생략 가능) · 렌더마다 새 렌더 depsgraph(EEVEE는 Blender 쪽 구조 — 피할 길 없음, 실시간 화면으로 감).
## 품질 대조 (RT4 · `claude/rt-quality`) — RT2·RT1이 읽고 고칠 것
도구: `cd app && node tools/rt-compare.ts [--chapters 1,2,3,4] [--size 640x360] [--tag 이름] [--keep-json]` → `/home/claude/rt-compare/<tag>/`(저장소 밖): `chN_cycles.png`·`chN_rt.png`·`chN_side.png`(참조 | 실시간 | 휘도 차이 — 빨강 = 실시간이 더 밝음, 파랑 = 더 어두움)·`all_side.png`·`metrics.json`(+ `--keep-json`이면 `chN_evaluate.json` = 사이드카 답 그대로 — 렌더러 단독 재현용).
- 같은 프레임·Growth(render_tidewell.py 표)·**장면 카메라**(blend-orbit `cameraMatrices`) · 실시간 = 머리 없는 Chromium에서 앱과 같은 `createRenderer(canvas)` → `setMeshes(meshes)` → (있으면) `setScene({materials, lights, world, frame, time})` → `draw({view, proj, grid:false})`. **RT2: 렌더러를 넓힐 때 이 손잡이 이름(`setScene`)을 쓰거나 다르면 `tools/rt-compare-page.ts` 한 줄만 고쳐 주세요.**
- 참조 = Cycles(저장소 `renders/*.png` — 장면 지문 `bccae43f`일 때 · 아니면 render_tidewell.py로 새로, `/home/claude/rt-compare/ref/`에 캐시).
- 수치: 휘도 평균(sRGB 그대로) · SSIM(휘도) · 3×3 칸 ΔE76 · 잔 짜임 비(|∇L| 실시간/참조) · 채도 비. 시험: `tools/rt-metrics.test.ts`(5) · `tools/rt-compare.test.ts`(2 — bpy·Chromium 없으면 건너뜀).

### 1차 대조(11-22 23:05 · RT2·RT1 전 = 스튜디오 빛 blend-gl.ts · 640×360)
| 장 | 휘도 Cycles / 실시간 | SSIM | ΔE 평균 | 짜임 비 | 채도 비 |
|---|---|---|---|---|---|
| I 480 | 0.052 / 0.699 (×13.3) | 0.070 | 68.3 | 1.13 | 1.15 |
| II 1760 | 0.323 / 0.645 (×2.0) | 0.184 | 38.2 | 0.62 | 0.81 |
| III 2760 | 0.222 / 0.651 (×2.9) | 0.212 | 46.1 | 1.08 | 0.53 |
| IV 4600 | 0.064 / 0.675 (×10.5) | 0.083 | 65.3 | 2.06 | 1.03 |
시간(ART-TIME-01, 이웃 장 1−SSIM): Cycles 0.92·0.77·0.78 / 실시간 0.57·0.65·0.63 — 실시간도 장마다 바뀜(지오메트리·카메라) 그러나 빛·안개 키가 안 실려 색 변화(ΔE 10→4)가 Cycles(32→19)보다 훨씬 작음.
카메라 겹침은 맞음(결정·둔덕 윤곽이 화소 단위로 겹침 — 차이 그림에서 확인).

### 차이가 큰 것(우선순위 — 직접 그림을 보고 정함)
1. **[P0 · RT1] 물체당 재질 하나(VIEW3D-MAT-ONE)가 틀린 재질을 고름** — 평가 메시의 첫 재질 칸: `Crystal` = `TW_InclusionMat`(금빛 바늘 · 면 800/5,993) → 결정이 **불투명 황토색 막대**, `Cavern` = `TW_HaliteMat`(암염 정육면체 · 10,176/112,576) → 벽·둔덕 전체가 반투명 흰색. 실제 면 수: Crystal {CrystalMat 4998 · FractureMat 195 · InclusionMat 800} · Cavern {CavernMat 81,920 · SaltCrustMat 20,480 · HaliteMat 10,176}. → 계약의 `materials[] + faceMaterial`이 꼭 필요. **RT4가 임시로 고침(이 가지)**: 사이드카 `_viewport_material`이 면을 가장 많이 덮는 재질을 고름(Crystal → CrystalMat · Cavern → CavernMat). 면별 재질이 오면 그쪽이 이김.
2. **[P0 · RT2] 빛** — 스튜디오 빛이라 동굴이 대낮(휘도 ×2~×13). 장면은 빛 5개(CausticSpot 2772 W 스폿 · CausticDown 631 W 스폿 · PoolGlow 395 W 면 · RimLight 360 W 면 · CoreGlow 21 W 점) + 세계 거의 검정. 장 I·IV는 Cycles 평균 휘도 0.05~0.06 — 실시간이 이 어둠을 지켜야(세계 빛을 '보기 좋게' 올리지 않음). 차이 그림은 지금 화면 전체가 빨강.
3. **[P0 · RT1→RT2] 바탕색이 노드로 이어진 재질은 소켓 기본값(0.8 회색)** — `TW_CavernMat`(줄무늬×알갱이×때×젖음 — 실제 Cycles 벽은 어두운 회갈색 sRGB 약 (40,42,48)~(120,125,140)) · SaltCrust도. `approx: true`만 오고 색이 틀림 → 벽이 흰색. 권장: RT1이 재질 굽기(`maps.baseColor`/`roughness`/`normal`) · 굽기 전에는 **평균색**(구운 그림의 평균 또는 Blender 재질 '뷰포트 표시' 색)을 baseColor로. 그림을 굽기 어려우면 RT2 `wantsBump` 절차 범프 + 평균색.
4. **[P1 · RT2] 결정 투과·굴절·분산** — Cycles: 청록·흰 가장자리, 굴절로 뒤 벽이 비치고 분산 무지개(장 II). 실시간: 반투명 흰 판(뒤가 그대로 비침, 가장자리 밝음 없음). 화면 공간 굴절 + 프레넬 가장자리 + 흡수색(볼륨 color) 우선, 분산은 그다음.
5. **[P1 · RT2] 수면(Brine)** — Cycles: 어두운 청록, 둔덕 반사·커스틱 빛 무늬. 실시간: 흰 반투명 막(밑 둔덕이 흰 덩어리로 비침). 물 = 반사(화면 공간/환경) + 깊이 흡수(청록) + 투과 아래는 어둡게.
6. **[P1 · RT2] 톤** — 장면 보기 = **AgX · Medium High Contrast · 노출 +0.2**(look까지 맞춰야 장 I·IV의 검정이 맞음). RT1: 답에 `view: {transform, look, exposure, gamma}` 실어 주세요(지금 없음).
7. **[P2 · RT2] 안개(Mist)** — 지금 옅은 흰 막(VOLUME_ALPHA 0.04)이 화면 전체를 회색으로 덮음(장 I·IV 차이의 일부). 체적은 막으로 그리지 말고 높이 안개(수면 위 0..3.4 m · `Mist Density` 키 장마다 0.004→0.014→0.0035)로.
8. **[P2] 피사계 심도** — Cycles f/2.8: 뒷벽이 흐림. 실시간은 다 또렷 → SSIM·짜임 비가 벽에서 차이(장 IV 짜임 비 2.06 = 실시간이 더 거침). 근사 DOF(깊이 흐림)는 맨 나중.
9. **[P2] 벽 삼각형이 반짝이는 점처럼 보임** — 실시간 벽에 작은 흰 삼각형 반점(평평 음영 `smooth:false` + 강한 반사). 면 법선 대신 꼭짓점 법선(사이드카 normals는 있음) 쓰고 거칠기 반영.

### RT4가 이 가지에서 고친 것(사이드카 `_viewport_material` 매핑 — RT1 정본과 합칠 때 살려 주세요)
- 물체당 한 재질일 때 = **면을 가장 많이 덮는 재질**(첫 칸 아님). 면별 재질(`materials[] + faceMaterial`)이 오면 그쪽이 이김.
- 바탕색·빛 색이 노드로 이어지면 `_linked_colour`: Mix(A쪽) → Color Ramp(33점 평균) / 이미지(화소 평균)로 대표색(근사 — `approx` 그대로). 조수정 `TW_CavernMat` 0.8 회색 → (0.31, 0.29, 0.30) · `TW_CrystalMat` 빛 회색 0.3 → 청록 평균. 작가가 재질 '뷰포트 표시' 색을 바꿔 두었으면 그 색이 이김.
- 사진 지도: 노드 이름 `TW_Photo_BaseColor|Roughness|Normal|Height`(이미지 · 상자 투영 · 물체 좌표) → `material.maps = {baseColor, roughness, normal, height}`(파일 경로 — 앱 관리 폴더) + `material.mapProjection = {type:'box', space:'object', tiles, mix, blend}`. **RT2**: maps가 있으면 3면(triplanar) 투영 · 물체 좌표 × tiles · 투영 섞기 blend · 절차 색과 `mix`로 섞기(Blender와 같은 식: base = mix(절차 평균색, 사진 × 젖음, mix)). maps가 없으면 지금 그대로(절차 근사).
- 수치(같은 스튜디오 빛 · 매핑만 바뀜): 장 II SSIM 0.184 → 0.250 · 장 IV 0.083 → 0.094 · 장 I 0.070 → 0.062(벽이 더 밝은 바탕색을 받아 스튜디오 빛에서 더 밝아짐 — 빛이 오면 다시 잼). 빛이 차이의 대부분이라 매핑 효과는 RT2 뒤에 판정.

### 2차 대조 — 미리 보기(11-22 23:45 · RT1 `rt-data` 사이드카 + RT2 `rt-render` 렌더러, **둘 다 커밋 전 작업 사본**을 읽기만 해서: `node tools/rt-compare.ts --renderer /home/claude/wt/rt-render --sidecar /home/claude/wt/rt-data`)
| 장 | 휘도 Cycles / 실시간 (비) | SSIM | ΔE 평균 | 짜임 비 | 채도 비 |
|---|---|---|---|---|---|
| I | 0.052 / 0.101 (1.92) | 0.070 → **0.330** | 68.3 → **7.9** | 1.14 | 2.36 |
| II | 0.323 / 0.219 (0.68) | 0.184 → **0.256** | 38.2 → **18.5** | 0.78 | 0.77 |
| III | 0.222 / 0.174 (0.78) | 0.212 → **0.400** | 46.1 → **12.8** | 1.07 | 0.82 |
| IV | 0.064 / 0.065 (1.01) | 0.083 → **0.434** | 65.3 → **7.0** | 0.88 | 0.99 |
시간(1−SSIM · ΔE): 실시간 0.65·0.70·0.68 / 16.7·14.6·14.1 (1차 4~10) — 빛·안개 키가 실려 장마다 색이 바뀜(ART-TIME-01 실시간 길 확인). Cycles 0.92·0.77·0.78 / 32·19·19.
장면 빛이 들어와 어둠·빛 방향이 맞아짐(가장 큰 차이 해소). 남은 차이(그림을 보고 · 차이 그림 파랑 = 실시간이 어두움):
1. **[P0 · RT1↔RT2 계약] `volume.absorption` 뜻이 서로 다름** — RT1은 **흡수 계수**(σa = density × (1 − Color), 1/m · Blender 정의 · 결정 (0.22, 0.088, 0.033))를 보냄, RT2 셰이더는 **색**으로 읽음(σ = (1 − absorption) × volume.density) → 빨강보다 파랑을 많이 먹어 결정이 **올리브·갈색**(Cycles는 청록·흰색). 정할 것: 계약 = 계수(1/m · RT1 쪽 권장 — 물리 단위 그대로, Beer-Lambert T = exp(−σa·d)). RT2: `sigma = absorption`(색이면 바꾸지 말고) · 산란은 `color`·`density` 따로.
2. **[P0 · RT2] 결정이 거의 불투명하게 어두움** — 굴절이 뒤의 어두운 벽만 읽어 투과가 검음. Cycles 결정이 밝은 까닭은 결정 안 산란(Volume Scatter 0.2 · 이방성 0.55)이 CoreGlow(결정 사이 점광 21 W)·CausticSpot 빛을 받는 것 + 프레넬 가장자리 반사. → 결정 안 산란 근사(빛 쪽 위상 함수 × 두께) · 가장자리 프레넬 반사를 화면 탐침보다 밝게(환경이 검으니 빛 반사 하이라이트가 주) · 장 III 결정 가운데 **세로 흰 띠**는 결정 속 점광이 안쪽 면을 직접 비춘 것(Cycles는 유리를 지나 흩어짐) — 투과 물체 안 빛은 그 면의 직접광을 줄이거나 산란으로.
3. **[P1 · RT2] 물(Brine) 아래가 검음** — Cycles: PoolGlow(면 395 W, 물속)가 물속 둔덕·바닥을 비춰 수면이 밝은 청록(장 II 왼아래·장 IV 오른아래 큰 파랑). 실시간: 수면 밑이 거의 안 보임. → 물속 물체도 빛을 받게(물 아래 불투명 그림 + 투과 · 흡수 청록) · 물 볼륨 산란(density 0.03 청록) 근사.
4. **[P1 · RT2] 장 I 오른위 벽에 흰 광점 + 가운데 검은 화소 몇 개**(확대해 봄) — 빛 하나가 벽 바로 가까이서 과하게 비친 자리이고 한가운데가 **검정**(NaN/무한대 의심: 1/d²에서 d→0 · 반정밀 버퍼 넘침). Cycles 그림엔 광점이 없음. → 거리 제곱에 빛 반지름(`radius`)을 더해 자르기(d² + r²) · 결과 NaN 막기(`max(…, 0)`·isnan) · 빛 자체를 그리는 것이면 실사 보기에서 끄기.
5. **[P1 · RT2] 벽이 너무 밝음(장 II 위·장 III 왼·장 IV 위 빨강)** — 면 빛(RimLight 1.2 m · PoolGlow 2.5 m)의 그림자가 없거나 약한 듯(Cycles는 동굴 벽 굴곡이 가림). 그림자 지도를 면 빛에도 · 장 IV 위쪽 벽은 Cycles에서 거의 검정.
6. **[P1 · RT1] 벽·둔덕 바탕색** — RT1 작은 계산기는 `TW_CavernMat`·`TW_SaltCrustMat` 둘 다 0.71(같은 값) · RT4 `_linked_colour`(색 띠 33점 평균 × 곱하기 노드 기본값)는 벽 0.31 · 껍질은 더 밝음. 굽기(maps) 전에는 색 띠 평균을 쓰면 벽이 Cycles 쪽으로(장 II 벽 sRGB (116,128,143)는 RimLight가 비춘 곳 · 그 밖은 (30~50)).
7. **[P2 · RT2] 벽이 낮은 폴리 삼각형 판처럼 보임** — 사이드카 `smooth: false`(GN 메시 면 대부분이 평평 음영)라 면 법선으로 그림 · Cycles는 실제 변위(Displacement BOTH)+범프 세 층. 근사: 꼭짓점 법선(답에 있음) + 절차 범프(`bump` 이름 칸 — `Grain Bump`) 크기를 벽 크기에 맞게(지금 잔 잡음이 너무 고움/약함).
8. **[P2] 피사계 심도(f/2.8)** · **[P2] 톤**: 답에 `view`(AgX · look Medium High Contrast · 노출 0.2)가 아직 없음(RT1) — 장 I 휘도 ×1.9는 노출·look 차이도 섞임.
- **RT2용 사진 지도 식**: `app/src/app/blend-rt-maps.ts` — `mapsOf(material)`(없으면 null = 지금 절차 근사) · `boxWeights`/`boxUv`(시험 `blend-rt-maps.test.ts`) · `RT_BOX_GLSL`(`rtBox(sampler, 물체좌표, 물체법선, tiles, blend)` — Chromium WebGL2 컴파일 확인). 셰이더에 넣고 바탕색 = mix(절차 평균색, rtBox(...).rgb × 젖음, mix) · 거칠기·법선도 같은 투영. 그림 방향(뒤집기)은 진짜 사진이 오면 Cycles와 나란히 대조(미검증).

### 3차 대조(11-22 23:25 · RT1 커밋 `rt-data` 합친 이 가지 사이드카 + RT2 작업 사본 렌더러 — RT2가 그사이 셰이더를 바꿈)
| 장 | 휘도 Cycles / 실시간 (비) | SSIM | ΔE 평균 | 짜임 비 | 채도 비 |
|---|---|---|---|---|---|
| I | 0.052 / 0.137 (2.61) | 0.342 | 10.8 | 1.19 | 2.48 |
| II | 0.323 / 0.439 (1.36) | 0.340 | 16.4 | 0.73 | 0.71 |
| III | 0.222 / 0.262 (1.18) | 0.455 | 10.2 | 1.00 | 0.73 |
| IV | 0.064 / 0.163 (2.53) | 0.338 | 15.2 | 1.52 | 1.43 |
시간(1−SSIM · ΔE): 실시간 0.79·0.76·0.70 / 33·22·16 ≈ Cycles 0.92·0.77·0.78 / 32·19·19 — **장 사이 변화의 크기가 Cycles와 거의 같아짐**(ART-TIME-01 두 길 모두).
- 결정: 올리브색은 사라졌으나 이제 **평평한 우윳빛 청록 실루엣**(면마다 밝기 차이·가장자리 반사·안쪽 금이 안 보임 — 차이 그림에서 결정 전체가 빨강). 장 I·IV(어두운 장)에서 결정이 Cycles보다 훨씬 밝음 → 투과 색이 빛과 무관하게 일정한 듯(불투명 그림 대신 상수 색?). 권장: 투과 = 뒤 그림 × exp(−σa·두께) + 산란은 **빛을 받은 만큼만**(직접광 × 위상) · 면 법선 프레넬 반사로 면 구분.
- 물 아래: 여전히 Cycles(밝은 청록 — PoolGlow)보다 어두움(장 II 오른아래·장 IV 오른아래 파랑).
- 벽: 장 III 오른쪽·장 IV 오른쪽이 Cycles보다 어두움, 장 I·II 위쪽은 더 밝음 → 면 빛 그림자·세기 분포 확인.
- 이 단계에서 RT4가 고친 것: RT1 `blender_rt.material()`에도 사진 지도(`photo_maps` — TW_Photo_* 노드) · 매핑 고침(위)은 RT1 합친 뒤에도 물체 `material`에 남음.

### 4차 대조 — 이 가지에 RT1·RT2·RT3 모두 합친 뒤(11-22 23:55 · `--tag after-high` · 대조는 품질 단계 '높음' 고정 · 640×360)
| 장 | 휘도 Cycles / 실시간 (비) | SSIM 1차 → 지금 | ΔE 1차 → 지금 | 짜임 비 | 채도 비 |
|---|---|---|---|---|---|
| I | 0.052 / 0.137 (2.62) | 0.070 → 0.355 | 68.3 → 10.8 | 1.21 | 2.45 |
| II | 0.323 / 0.416 (1.29) | 0.184 → 0.318 | 38.2 → 15.9 | 0.99 | 0.77 |
| III | 0.222 / 0.229 (1.03) | 0.212 → 0.387 | 46.1 → 12.5 | 1.37 | 0.77 |
| IV | 0.064 / 0.158 (2.45) | 0.083 → 0.373 | 65.3 → 13.1 | 1.88 | 1.54 |
시간(1−SSIM · ΔE): 실시간 0.80·0.84·0.74 / 31·24·13 · Cycles 0.92·0.77·0.78 / 32·19·19.
- '중간' 단계(0.75배 · 그림자 3)로 그리면 장 II·III SSIM이 오히려 높음(0.34·0.45) — '높음'은 잔 반짝임(물·벽)이 늘어 짜임 비 > 1(Cycles는 노이즈 제거 + f/2.8 흐림). 즉 남은 차이의 큰 몫은 **결정(평평한 우윳빛)·물 아래 어둠·어두운 장의 과한 밝기**(위 3차 목록 그대로).
- **[RT2] `e2e/blend-rt.spec.ts`가 `tsc -b`에서 DOM 이름 오류**(tsconfig.node.json은 lib DOM 없음 — RT2 가지에서도 같음). page.evaluate 안 DOM 타입을 `(globalThis as any)`식이나 다른 spec처럼 좁은 모양 타입으로.
- 이 VM 대조는 SwiftShader(소프트웨어 GL): 그리기 1.6~3.2 s/장 · PC GPU 속도·모습은 따로 확인해야 함.

### 5차 대조 — RT-Q2(11-23 · `claude/rt-q2` · `--tag q2-before` → `q2-h` · 640×360 · '높음' 고정) — PC 화면(P36) '결정이 평평한 청록 판 · 바위가 낮은 폴리' 뒤
PC 증거(P36 · 사용자 NVIDIA PC · 장면 카메라 장 I 프레임 1 · 자유 시점): 결정 = 고른 청록 불투명 판, 바위 = 삼각형마다 평평한 면, 물 = 거의 검정. VM 대조 그림 `q2-before/ch1_rt.png`도 같은 낮은 폴리 벽·평평한 결정 — PC만의 문제가 아니었음(+ 일꾼 스레드 재질 칸 누락은 PC만).
| 장 | 휘도 Cycles / 실시간 전 → 뒤 (비) | SSIM 전 → 뒤 | ΔE 전 → 뒤 | 짜임 비 뒤 | 채도 비 뒤 |
|---|---|---|---|---|---|
| I 480 | 0.052 / 0.122 → **0.044** (0.84) | 0.395 → **0.686** | 9.7 → **2.0** | 0.90 | 1.11 |
| II 1760 | 0.323 / 0.412 → 0.231 (0.72) | 0.328 → 0.313 | 15.3 → **11.5** | 0.78 | 0.67 |
| III 2760 | 0.222 / 0.238 → 0.100 (0.45) | 0.406 → **0.294 (나빠짐)** | 11.9 → **14.5 (나빠짐)** | 0.57 | 0.60 |
| IV 4600 | 0.064 / 0.157 → **0.047** (0.73) | 0.381 → **0.531** | 13.0 → **2.9** | 0.74 | 0.80 |
시간(1−SSIM · ΔE): 실시간 0.83·0.81·0.65 / 22·20·8 · Cycles 0.92·0.77·0.78 / 32·19·19.
그림: `/home/claude/rt-compare/q2-h/chN_side.png`(참조 | 실시간 | 차이) · `chN_cycles_before_after.png`(Cycles | RT-Q2 전 | 뒤).
- 좋아진 것(그림으로 확인): 벽·둔덕이 낮은 폴리 판에서 부드러운 바위 결로(장 I 전·뒤가 가장 분명) · 결정이 장마다 나이대로 빛남(장 III·IV 어두운 결정 — 예전엔 고른 청록 판) · 장 I·IV 어둠이 Cycles와 거의 같음 · 장 II 왼아래 물속 빛(PoolGlow 물 상자).
- **나빠진/남은 것(정직)**: 장 II·III가 Cycles보다 어두움(휘도 0.72·0.45배) — 예전 밝기는 틀린 밝은 벽(0.71)·고른 결정 산란이 우연히 채웠던 것. 남은 차이의 큰 몫 = **물(장 II 오른아래 ΔE 37 · 장 III 아래 36)**: Cycles 물은 밝은 청록(잔물결 반사 + 물속 둔덕이 밝게 보임 — CausticSpot 물속 커스틱 무늬 · Salt Raft 층) · 실시간은 어두움 → 다음 후보: 물속 빛 커스틱(빛 노드 Voronoi 근사 `approx` Caustic 1·2) · 물 겉면 반사 세기 · 장 III 뒷벽(Cycles 어두운 청록 · 실시간 검정 — 물에서 되비친 빛). 결정: 젊은 결정의 방출이 결정 모양(면마다 밝기)을 덮어 여전히 평평해 보이는 곳이 있음(Cycles는 같은 방출 위에 면마다 굴절·되비침이 더 셈) · 면 가장자리 밝은 선 없음. 바위: 구운 지도(bake)는 아직 — 절차 잡음 근사.
- 시험: `integrations/tests/test_blender_rt_q2.py`(4 — 진짜 bpy) · `blend-rt-scene.test.ts`(+2) · `blend-gl-upload.test.ts`(+1) · e2e `blend-rt*.spec.ts` 6 통과(VM).

## RT2 실시간 렌더 — 근사 표(정직 · 11-22 RT2 `claude/rt-render`) · 코드 `app/src/app/blend-rt-{scene,shaders,renderer,view}.ts`
화면 머리글 = "실시간(근사) · 장면 빛"(RT3 트랙이 있으면 RT3 글). Cycles와 같은 그림이라 주장하지 않음. 대조(VM, 조수정 장 II 프레임 1760 · 640×360 · 같은 카메라): 평균 밝기 실시간 0.321 / Cycles 0.317 · 3×4 칸 밝기 차 대부분 0.05 안(아래 가운데 둔덕 +0.11 · 아래 오른쪽 물 −0.2).

| 무엇 | 실시간에서 실제로 하는 것 | Cycles와 다른 점 |
|---|---|---|
| 빛 단위 | 해 S → 조도 S · 점·스폿 P/4π W/sr · 면 P/π·cosθ (VM 진짜 Cycles 흰 판으로 잼 — 단위 시험) | 같음(잰 값) |
| 면 빛 | 대표점(반사 광선에 가장 가까운 면 위 점, Karis) + 거칠기 넓힘 | LTC 아님 — 큰 면 빛의 반사 모양이 덜 정확 |
| 그림자 | 그림자 지도 high 5 · mid 3 · low 1(장면 가운데에서 센 빛 순 · `shadow:false` 뺌) · PCF 12탭(빛 반지름으로 무름) · 점 빛은 장면 가운데 쪽 **한 방향 126°**만 | 큐브 지도 없음 · 그림자 무름은 근사 · 투과 물체(물·결정)도 그림자를 드리움(Cycles 유리와 같음) |
| 간접광 | 그림자 없는 감싼 빛 × 0.12(`BOUNCE` · d²/(d²+R²)로 빛 가까이 억제) + 세계 색 | 경로 추적 아님 — 동굴 벽끼리 되비춤이 덜함 |
| 재질 | GGX·Smith(높이 상관)·Schlick · 금속 · 방출 · 표면 아래 = 감싼 확산 + 색 | 다층(coat·thinFilm·layers)은 아직 안 씀 · 표면 아래 반지름 무시 |
| 이어진 입력(텍스처 노드) | 평가 답의 대표값 · `approx`에 범프·노이즈가 있으면 **일반 잡음 범프**(세계 자리) | 구운 그림(bake)은 아직 안 씀(UV 메시 RT1 준비됨 — 다음) |
| 투과·굴절 | 불투명 그림 사본을 굴절 방향으로 밀어 읽음(화면 공간) · 두께 = 깊이 차(결정 ≤ 0.25 m · 물 ≤ 3 m) · 거칠기 = 흐린 밉 | 투과 뒤 투과(결정 속 결정·물 밑 결정)는 안 보임 · 화면 밖은 못 굴절 |
| 분산 | 채널마다 IOR(Cauchy: n_F − n_C = (n−1)·dispersion) | 3파장뿐 · 조수정은 dispersion 칸이 없어 0(무지개는 Thin Film — 아직 안 함) |
| 흡수·부피 산란 | Beer-Lambert(흡수 계수 = RT1 정의) · 비스듬하면 길게 · 안 산란 = 받는 빛 × HG 위상 × (1 − e^(−σs·두께)) | 한 번 산란 · 그림자 지도 기준 |
| 물 | 물 이름(brine·water…) + 투과 > 0.5면 해석 잔물결 6 + 저주파 잡음 법선 · 시간 = 트랙 프레임/24(ASSUMPTION RT-FPS) 또는 넘긴 time · 반사 = SSR-lite(high 24걸음 · low 없음) → 못 찾으면 화면 탐침(흐린 밉) | 물결은 장면 모양(키프레임 Brine)과 별개의 잔물결 · 커스틱 없음 |
| 안개 | ½ 해상도 광선 걸음(high 32 · mid 20 · low 12) · `world.fogVolumes` 상자(없으면 volumeOnly 메시 상자) + 세계 안개(높이 감쇠) · HG · 그림자 지도 빛살 | Mist 노이즈·층 모양은 상자 안 높이 감쇠로만 |
| 후처리 | RGBA16F HDR · 블룸(5단 · 0.04) · 노출 2^exposure · **AgX = three.js 식(MIT)** + Look 대비(MHC 1.1) — VM Blender 5.3 AgX MHC 다섯 색과 채널 평균 차 약 0.03 · 비네트 0.18 · FXAA | Blender OCIO AgX와 조금 다름 · TAA 없음 |
| 속도 | 품질 단계 high/mid/low(배율 1·0.75·0.5) · 33 ms 넘는 장 셋이면 한 단 내림 · 14 ms 아래 40장이면 올림 · 일꾼 스레드(OffscreenCanvas) 그대로 · `data-rt-*`(fps·gpu-ms·tier·size·frames) | 이 VM은 SwiftShader(소프트웨어 GL): 1080p low 약 1.3 s/장 · 640×360 high 약 1.8 s/장 — **PC GPU 미측정** |

RT2 → RT1 요청(계약 제안 · 더하기만): ① evaluate 답에 `view: { exposure, look }`(장면 색 관리 — 지금 없어 노출 0 · Look 없음으로 그림; 조수정은 0.2 · MHC) ② Principled Volume의 `absorption`은 지금 **흡수색**(0~1)을 그대로 보냄 — Volume Absorption 쪽처럼 계수(밀도 × (1 − 색))로 맞춰 주면 좋음 ③ 이어진 Density(Mist 'Mist Density' 값 노드)를 평가값으로(기본 1.0이면 안개가 지나치게 짙음).

## PC 확인 절차 (RT-PC-A11Y-01 · 11-23 · `claude/rt-q3` — agent-desktop: 이름 붙은 조작만, 키·마우스 없이)
조정자가 PC(Windows) 셸에서 agent-desktop으로. 조작 이름은 앱이 접근성 트리에 내놓는 이름 그대로(이 가지에서 e2e `rt-transport-a11y.spec.ts`가 같은 이름으로 누름). 명령 형식이 다르면 `agent-desktop <명령> --help`로 확인(짐작 금지 — CLAUDE.md).
1. `agent-desktop status` → `list-apps`(Renat Table 이름 확인) → Tidewell(조수정) 작품을 연 상태에서 **결과** 보기 · `snapshot --app "Renat Table" -i`.
2. 위 막대 단추 **`타임라인`**(이제 보통 단추 — UIA Invoke · 눌림 상태는 설명 '열림/닫힘') → `click '@sN:eK'`. 한 번만. 다시 `snapshot -i`에 영역 **`월드 타임라인`**과 그 안 단추 `타임라인 재생` · `⏮ 처음` · 범위 입력 **`재생 자리(박)`** · 단추 `타임라인 닫기`가 보여야 함. 열린 칸만큼 작업 화면이 줄어 전체 화면 장면의 시점·물체 줄이 칸 위에 그대로 보임.
3. 재생: `타임라인 재생` click → 10초 기다림(`agent-desktop wait` 또는 MCP desktop_wait 10 s) → `snapshot`(-i 없이)에서 결과 카드 머리글 글 **`실시간(근사) · NN fps · 높음|중간|낮음 · GPU x ms · 지오메트리 프레임 F(지금 G)`** 를 그대로 적음. NN = 지난 1초 동안 **실제로 다 그린 장 수**(그리기 요청 수 아님) · 높음/중간/낮음 = 렌더러 품질 단계(33 ms 넘으면 저절로 내림) · GPU ms = 한 장 GPU 시간(재지 못하면 빠짐 — 지어내지 않음). 10초 동안 두세 번 읽어 F가 늘어나는지. → `타임라인 멈추기` click → 글이 `실시간(근사) · 멈춤 · …`.
4. 옮기기(장 경계 — 72 BPM · 24 fps · 프레임 = 1 + 반올림(박 × 50/3)): 범위 입력 `재생 자리(박)`에 **값 넣기**(set-value · MCP desktop_set_value) **48** = 장 II 시작(프레임 961) → 5~15초 뒤 머리글 `지오메트리 프레임 961` · 스크린샷 · 그다음 **128** = 장 III(프레임 2561) → 같은 것 · (선택) **192** = 장 IV(3841). 범위 입력의 값 글(aria-valuetext)은 `마디.박 · 분:초`(48 → `13.1 · 0:40.00`). 범위는 편곡 끝 + 8마디까지(조수정 64마디 = 256박).
5. 스크린샷: `agent-desktop screenshot`(장 II·III 각각 · 개인 정보가 보이면 저장소에 넣지 않음) — 볼 것: 장마다 결정·물·빛이 다름 · 타임라인 칸이 장면 아래 도구를 덮지 않음.
6. 기록(USER_ACTION_QUEUE·CURRENT_STATE): 3의 fps·단계·GPU ms 숫자 · 4에서 '값 넣기 → 지오메트리 프레임 도착'까지 초(RT3 목표 ≈ 사이드카 평가 171~193 ms) · 안 된 단계와 그때 snapshot 줄.
- 안 되면: 2에서 칸이 안 열리면 snapshot의 `타임라인` 단추 줄(패턴·설명 '열림/닫힘')을 그대로 적음 — 앱 쪽 누름 처리는 0.35 s 안 두 번째 누름을 같은 누름으로 봄(자동화가 한 번 누름을 두 번 보내도 열린 채). 키보드 사람 길: Alt+5 열기 · 범위 입력에 초점 → 화살표 1박 · Home/End.
- RT-Q4 시점(11-23): 결과 화면 아래 목록 **`뷰포트 시점`**(늘 펼친 목록) → `snapshot -i`에 항목 `자유 시점(끌어서 둘러보기)`·`Cam · 장면 카메라` → `select '@sN:eK' 'Cam · 장면 카메라'`(목록 ref · 안 되면 항목 ref를 click) → 머리글 시점이 장면 카메라.

## RT-CAUSTIC-01 투과 그림자(11-25 · `claude/core-render3`)
| 칸 | 실시간 | 근사 |
|---|---|---|
| 사이드카 `render.causticsRefractive` | 켜면 투과 재질 칸이 그림자 지도에 해시 구멍(통과율 τ = (1 − α) + α·T·(1 − M)·(1 − F0)²·휘도(바탕색)) · 끄면 유리가 막음(Cycles) | 커스틱 무늬 없음(평균 에너지) · 색 하나(휘도) · 부피 흡수 뺌 · 반사 커스틱 안 씀 — 코드 `app/src/app/blend-rt-caustic.ts` |

## FX-13 · FX-14 · FX-16 (11-26 W1 결함 물결 · `claude/w1-visual` · 사용자 13:3x "코드로")
- **FX-13 RT 켬 장면의 진짜 그림 → TD:** 사용자 답 원문(DECISION_REQUESTS 11-26 13:3x 2): "TD로 보내는 연결이 있을 때만, 멈추면 진짜 그림 한 장을 만들어 보낸다. 못 보내면 이유를 보인다."
  - 재현(고치기 전): 진짜 종단 `blend-to-td-real` — `data-blend-picture` 'mesh' 120 s · 가짜 TD 0장. 가짜 연결 e2e `w1-visual.spec.ts` FX-13 두 개 실패(그림 0장 · 이유 글 없음).
  - 원인: `blend-stage.tsx` 저절로 그림 조건 `busy: … || rtOn`(RT-NO-AUTO-STILL) + EMBED-TO-TD-01 규칙 3(사이드카가 실제로 그린 그림만 보냄) → 빛 있는 장면은 '최종 렌더'를 누르기 전 보낼 그림이 없음.
  - 고침: `blend-to-td.ts` `tdLink`(데스크톱 TD 그림 연결 알림 `onTdPictureState` + 보낸 결과) · `rtTdStill`(연결 있음 + 멈춤 + 자유 시점 + 같은 장면에 그린 것 없음 → GPU면 EEVEE · 아니면 Solid **한 장**) · `tdStillSize`(칸 비율 · 긴 변 1280) · `rtTdNote`(이유 글: 재생 중 · 카메라 시점 · 그리는 중 · 못 그림 · TD가 앞 장 받는 중 · 끊김 · 보냄 W×H). 화면은 RT 그대로(그 그림은 결과 화면을 덮지 않음 · '메시 보기' 단추도 RT에선 최종 렌더 때만). 연결이 없으면 예전처럼 아무것도 그리지 않음(실행기를 붙잡지 않음). 장면 빛 없는 장면은 예전 그대로.
  - 이 문서의 RT-NO-AUTO-STILL 글은 '트랙을 받은 장면'이라 적혀 있었으나 코드는 **RT 켬 전부(트랙 또는 장면 빛 칸)** — 코드 쪽이 맞는 규칙으로 적음(FX-13은 그 위의 예외).
  - ASSUMPTION(FX-13) ①~④: `blend-to-td.ts` 머리말(종류 · 크기 · 카메라 시점 안 보냄 · 앱을 다시 켜기 전부터 붙은 TD 연결은 다음 알림까지 모름). GPU 기계는 첫 멈춤에 Solid → EEVEE 두 장이 될 수 있음(GPU 종류를 첫 답에서 앎).
- **FX-14 `blend-mat-real`:** 시험이 RT 기본 켬 전 계약('결과 화면에 저절로 그림')을 기다려 영영 실패 → 가짜 TD를 붙여 FX-13 길의 진짜 그림(결과 칸의 숨은 img = TD로 간 그 그림)의 색을 잼. 확인하는 뜻(재질 편집 → 진짜 Blender 그림 색 · 실행 취소로 처음)은 그대로 + 고칠 때마다 새 그림이 TD로(≥4장).
- **FX-16:** ① 결과 안내 글 — 내장 Blender 장면이 큰 화면이면 그 화면의 실제 조작(끌기 = 둘러보기 · Shift+끌기 = 밀기 · 휠 · 누르기 = 고르기 · G·R·S) — `pick-hint.tsx`(App.tsx에서 옮김) ② 음악 보기가 열리면 위 막대의 옛 보기(나란히 등)는 안 눌림 — `music-store.ts` `musicView`(아래 보기 상태는 그대로 · 닫으면 돌아옴) ③ 'TD 보내기'·꽂기 판을 3D 도구 줄 아래로(`blend-stage.css` · 큰 장면일 때만).
- 시험: 단위 `blend-to-td.test.ts` +4 · 가짜 연결 e2e `w1-visual.spec.ts` 4(고치기 전 3 실패 확인) · 진짜 종단(Electron + 진짜 bpy + 가짜 TD) `blend-to-td-real` 통과(1280×797 Solid · 바이트 같음 · 화면 RT 그대로).
- 남은 것(정직): PC 진짜 TD에서 from_blender 그림 확인 · Workbench 그림은 바탕이 투명(알파 0)이라 TD에서 검게 보일 수 있음(예전과 같음) · VM에서 RT 장면이 켜진 채 보기를 바꾸면 결과 칸 식 그림의 WebGL `loseContext`가 12~27 s 화면 스레드를 막음(고치기 전 코드도 16.6 s — SwiftShader GPU 프로세스가 RT 그리기로 밀려 있음으로 추정 · PC 미확인) → `blend-mat-real`이 이 때문에 시간 초과 — 새 질문 거리.
- 읽은 원문: W1_COMMON · SURVEY_D_H 전문 · FINAL_COMPLETION_MASTER_PLAN · DECISION_REQUESTS 11-26 13:3x · CURRENT_STATE EMBED-TO-TD-01·RT3(RT-NO-AUTO-STILL) 절 · AGENTS.md·CLAUDE.md.
- Philosophy fit: 매체 사이 실제 그림 흐름(Blender → TD)이 조용히 끊기지 않고, 못 가면 이유를 말함(정직) · RT 화면·직접 편집·실행 취소 그대로 · 안내 글이 실제 조작과 맞음 · 줄인 것 없음.

### Codex 독립 검토 FAIL 고침(11-26 15시 · REVIEW_CODEX_W1_VISUAL.md) + 보기 전환 멈춤(사용자 14:4x "코드로")
- A 끊김 이유: `TdLink.ever` — 한 번 붙었다 끊기면(waiting) 직전 상태가 보냄·버림이어도 'TD 연결이 끊겨 못 보냄 · 다시 붙으면 지금 그림을 보냄'(그 동작을 굳혔던 e2e를 바로잡음).
- B 다시 연결: `TdLink.gen`(데스크톱 'connected'마다 +1) · `EmbeddedToTd.offer(url, on, gen)` — 같은 그림도 새 세대면 다시 보냄(새로 그리지 않음) · '보냄' 표시는 `statusFor(그림, 세대)`일 때만.
- C 한 장: 같은 장면·시점 지문의 진짜 그림이 있으면 **종류가 달라도** 건너뜀(고른 이유: 첫 그림 전에 GPU를 묻는 요청을 더하면 실행기를 한 번 더 붙잡고 사이드카 계약이 늚 — 창의 첫 장면은 Solid 한 장일 수 있고 다음 장면부터 EEVEE · ASSUMPTION ①에 적음).
- D 다시 시도: 그림 실패 억제 열쇠 = 장면 지문 + 연결 세대 → 같은 장면·같은 연결에선 다시 안 물음(끝없는 반복 막음) · 편집·시점·다시 연결 때 다시 시도.
- E FX-14: `blend-mat-real`이 단계마다 숨은 img를 TD와 같은 방법으로 푼 바이트(sha) = **앞 단계 뒤에 새로 온 TD 장**을 찾아 그 장의 가운데 색을 잼(전체 장 수 단언 없앰).
- 보기 전환 멈춤: 원인 프로파일(VM Electron SwiftShader) ① 결과 화면 식 그림 dispose의 `loseContext` 10.7 s ② 새 문맥의 셰이더 컴파일 `getShaderParameter` 2~13 s(이 Electron은 KHR_parallel_shader_compile 없음). 고침 `expr-picture-render.ts` `exprGlPool`: 치울 때 문맥과 그 문맥의 프로그램(그리개당 32 상한 그대로)을 최대 2개 묶음에 두고 다음 그리개가 이어받음 · 넘치거나 잃은 문맥만 그때 지우고 버림 · 확장이 있으면 컴파일을 기다리지 않음(그동안 CPU 길 — backend로 표시).
- 시험: 단위 `expr-picture-render.test.ts` 100번 생성·치우기에 문맥 1·loseContext 0·셰이더 2 · 동시 4개 → 묶음 2·넘친 것 지움 · drain = 0 · 잃은 문맥 안 씀 · 병렬 컴파일 길 / e2e `expr-picture.spec.ts` 결과↔구조 20번(고치기 전 코드: 문맥 +40·컴파일 +80·loseContext +40 → 고친 뒤 +0·+0·+0, 그림 색 그대로) · `blend-to-td.test.ts` A·B·C 3(고치기 전 실패) · e2e `w1-visual` B·D 새 시험 + A 고친 시험(고치기 전 둘 실패) · 진짜 종단 `blend-mat-real` **통과**(2.4 min · 단계 장 0·1·2·12) · `blend-to-td-real` 통과.

### Codex 2차 FAIL 고침(11-26 16시 · REVIEW_CODEX_W1_VISUAL_2.md · 앞 에이전트 세션 끊김 → 이어받음)
- [P1] 식 그림 병렬 컴파일 길: 만드는 중(pending)에 상한이 없고 고쳐서 버려진 식의 만드는 중이 쌓였음 → `expr-picture-render.ts` ① 다 만든 것 + 만드는 중 합쳐 `PROGRAM_MAX`(32) — 넘으면 만드는 중 가장 오래된 것부터 회수, 그래도 넘으면 다 만든 것을 GPU에서 지움(CW-309 길) ② 끝난 분기에도 상한 검사 ③ draw 바퀴 번호(`frame`) — 이번 바퀴에 안 그린 식의 만드는 중은 바퀴 끝에 회수.
- [P2] 장부(counters) 소유권: 묶음(exprGlPool)이 문맥·프로그램과 **그 장부를 함께** 넘김(받은 그리개의 장부가 됨 · 넘긴 그리개는 0부터) → 문맥마다 '만든 수 − 지운 수 = 살아 있는 수'. 파일 머리말·시험 제목의 '프로그램은 그 자리에서 지움'을 실제(묶음이 들고 있다 이어받음 · 못 받을 때만 지움)와 맞게 고침.
- [P2] 늦은 보내기 답: `TdLink.state('waiting')`도 세대를 올림(붙음·끊김 둘 다 새 세대) · `EmbeddedToTd.pump`는 답이 온 때 세대가 요청 때와 다르면 `tdLink.set`을 부르지 않음(늦은 not-connected가 살아 있는 새 연결을 끊김으로, 늦은 sent가 끊긴 연결을 붙음으로 바꾸지 않음) · 상태는 요청 때 세대 것으로만 적음.
- [P2] 렌더 실패 세대: `blend-stage.tsx` `take`가 **요청 시작 때** 세대를 잡아 실패를 그 세대로 적음(그리는 중 다시 연결되면 새 세대에서 다시 그림).
- FX-14 경계: `blend-mat-real`이 편집 **직전** 받은 장의 끝 번호(b1·b2·b3)를 적고 그 뒤에 온 같은 바이트 장만 '이번 편집 뒤 그림'으로 셈(같은 파랑으로 돌아오는 실행 취소도 옛 장과 구별) · numbers에 `editBoundaries`.
- WORKBENCH(이 VM — GPU 없음 = Solid): 이은 색(Tint → Base Color)은 Solid가 재질 기본 색만 보여 **그림 색 단언을 건너뜀**(`linkedPictureChecked: false`로 적음) — 이 VM에서 '이은 재질의 최종 색'은 확인하지 않음(EEVEE 쪽은 `integrations/tests/test_blender_mat_nodes.py`).
- 시험: 단위 `expr-picture-render.test.ts` 새 2(서로 다른 식 100개 · 장부 이어받기 — 고치기 전 둘 실패) + 동시 그리개 시험을 캔버스마다 다른 fakeGl로(남의 문맥에 안 만듦·안 지움) · `blend-to-td.test.ts` 늦은 답 1 + 세대 1 고침(고치기 전 둘 실패) · e2e `w1-visual` B·D에 '그리는 중 다시 연결 + 옛 그리기 실패' 단계(고치기 전 코드에서 `failed-render`로 실패 확인).
- 읽은 원문: W1_COMMON · fix/visual.md · REVIEW_CODEX_W1_VISUAL_2.md 전문 · 이 절 앞 기록.
- Philosophy fit: 연결 상태를 정직하게(늦은 답이 거짓 붙음/끊김을 만들지 않음) · 식을 마음껏 고쳐도 자원이 쌓이지 않음(편집 자유를 막지 않음) · 줄인 것 없음.
- 진짜 종단(Electron + 진짜 bpy + 가짜 TD · `unshare -rn`): `blend-to-td-real` 통과 · `blend-mat-real` **통과**(4.5 min · 단계 장 0·1·2·13 · 편집 경계 0·1·5 · 14장 · 엔진 모두 WORKBENCH → 이은 색 단언 건너뜀). 같은 코드로 앞서 세 번 실패: 부하 7~13(2 CPU, 다른 에이전트 e2e 동시)에서 '결과'/'구조' 단추 누름 30 s 시간 초과 둘, 잇기 단계 note가 'waiting'에 머문 것 하나(180 s) — 부하가 내려간 뒤 혼자 다시 돌려 통과. 'waiting' 하나는 원인을 확정하지 못함(남은 위험).

### Codex 3차 FAIL 고침(11-26 17시 · REVIEW_CODEX_W1_VISUAL_3.md — 새 P1 없음 · 새 P2 셋)
- [P2] 층이 상한보다 많으면 GPU 컴파일이 영영 안 끝남: `makeRoom`이 이번 바퀴에 쓸 만드는 중까지 지웠음 → **이번 바퀴에 쓴 것(만드는 중·다 만든 것)은 지우지 않음**. 지우는 차례 = 이번 바퀴에 안 쓴 만드는 중 → 이번 바퀴에 안 쓴 다 만든 것(오래 안 쓴 것부터, 식 글마다 마지막 바퀴 `used`). 그래도 자리가 없으면 그 층은 CPU로 그리고 안내 글 '식 그림 층이 GPU 상한(32)보다 많아 N층은 CPU로 그렸어요'(`overflow`). 기다림 길(확장 없음)도 같은 규칙 — 예전엔 40층이면 매 바퀴 32개를 통째로 지우고 다시 컴파일(바퀴마다 40번).
- [P2] 그릴 수 없는 식의 null 기억이 상한을 우회 → null도 `makeRoom` 뒤에만 넣음(상한 안).
- [P2] 끊긴 동안 한 번 다시 보냄: `TdLink.gen`(다시 보냄 세대)은 **붙을 때만** 오르고, 끊김·붙음 둘 다 오르는 `epoch`는 늦은 답 무효에만 씀(`pump`가 보낸 때 epoch와 비교).
- 주석·범위: ensureGl 재사용 줄 주석('프로그램은 그때 이미 지움' → 이어받음) · `counters` = **다 만든 프로그램의 장부**(만드는 중은 세지 않음)로 범위를 밝힘. 묶음 max×32는 '보관된 다 만든 프로그램 수'에 대한 말(살아 있는 문맥 수·null 기억 수까지의 상한이 아님).
- 조사 중 찾아 고친 것(정직 — 원인 확정 아님): `EmbeddedToTd.get()`은 상태 글만 돌려주어, 다시 보낸 결과가 같은 'sent'면 React가 다시 그리지 않음 → 'fresh'(그 그림·그 세대의 상태인가)를 다시 셀 계기가 다른 갱신(RT 화면 등)에 달려 있었음. `getRev`(바뀜 번호)를 더해 `blend-stage.tsx`가 구독. 이 수정 중 가짜 연결 e2e `w1-visual` B·D가 한 번 'waiting'으로 실패했다(blend-mat-real의 'note waiting'과 같은 증상). 다만 고치기 전 코드로 네 번(답을 800 ms 늦춘 두 번 포함) 다시 돌렸을 때 모두 통과해 **재현은 못 했다** → 원인 후보이고, 확정은 아님.
- blend-mat-real 부하 실패 세 건(11-26 16시, 같은 코드):
  - ① '결과' 누름 30 s 시간 초과(2단계 뒤) ② '구조' 누름 30 s 시간 초과(0단계 뒤): 둘 다 **보기 전환 누름**에서 화면 스레드가 입력을 받지 않음. 3D 화면은 일꾼(OffscreenCanvas)에서 그리므로 화면 스레드에서 GPU를 기다리는 길은 식 그림(`expr-picture-render`)의 GL 호출(컴파일·2D로 옮겨 그리기)과 새 문맥일 수 있음 — 추정. 그때 흔적(trace)은 다음 실행이 덮어 남지 않음. **해결 안 됨**(원인 미확정 · 부하 탓으로 단정하지 않음).
  - ③ 잇기 단계 note 'waiting' 180 s: 위 getRev 후보와 같은 증상(그림은 받았는데 화면이 '보냄'을 못 셈). 남은 흔적(trace)에서는 숨은 img가 있고 재질 지문이 바뀐 상태로 180 s 내내 'waiting' — **원인 후보는 고쳤으나 확정 아님**.
  - 인위 부하(바쁜 반복 2개) 아래 다시 한 번 돌린 결과: 아래 줄.
- 하루 끝 검사 편입은 flaky 쪽 `check:real`이 맡음(총괄).
- 시험: 단위 `expr-picture-render.test.ts` 새 3(40층 병렬 길 → 결국 32층 GPU · 기다림 길 40층 다시 컴파일 0 · prev 100개 null 기억 ≤ 32 — 셋 다 고치기 전 실패) · `blend-to-td.test.ts` 새 2(waiting만엔 gen 그대로 · 같은 sent라도 getRev 오름) + 2개 고침 · e2e `w1-visual` B·D에 끊긴 구간 따로(2 s 동안 다시 안 보냄 · 붙을 때 한 번 — 고치기 전 코드에서 실패 확인) · 늦은 답 800 ms.
- Philosophy fit: 층을 몇 개 쌓아도 GPU로 그릴 수 있는 만큼은 GPU로, 넘친 것은 CPU로 그리고 그렇다고 말함(조용히 어긋나지 않음) · 끊긴 동안 거짓 보냄 없음 · 줄인 것 없음.
- 인위 부하 결과(11-26 17시 · 바쁜 반복 2개 + 이 수정 코드): 0~6단계 통과. 보기 전환 누름 시간 초과 없음, 잇기 단계 'waiting'도 없었다(이은 색 단언은 WORKBENCH라 건너뜀). **7단계에서 새로 실패**: Blend 섞는 방식을 MULTIPLY로 바꾼 뒤 상태 글은 'MULTIPLY — 실행 취소 한 번'인데, 그 순간 `mat-graph`의 React Flow 노드가 접근성 트리에 하나도 없어 콤보 값 확인이 5 s 시간 초과. 머리글은 '노드 5 · 연결 1'이다. 재질 그래프 쪽(이 물결 범위 밖)이고 원인은 미확정 — 이 수정과는 무관해 보인다. 부하에서 반복 통과한다는 주장은 하지 않는다.

### Codex 4차 고침 + 보기 전환 멈춤 3단계(11-26 19~20시 · REVIEW_CODEX_W1_VISUAL_4.md)
- [P2] 'N층은 CPU로' 안내가 다른 이유에 가려짐 → 두 글을 ' · '로 함께(시험: 그릴 수 없는 식 1 + 유효 40 → 그 식의 이유 + '9층은 CPU로' 둘 다 · 고치기 전 실패). dispose 때 `used`도 비움.
- getRev 회귀 시험(화면): `useToTdStatus`(blend-to-td.ts — 상태 글 + 바뀜 번호 구독, blend-stage.tsx가 씀) + `blend-to-td-hook.test.tsx` — 다른 갱신 없이 세대 1 sent → 세대 2 다시 보냄(답 붙잡음) = waiting → 같은 'sent'만 풀면 sent. **getRev 구독을 빼면 실패**(다시 그리기 3 → 3, 'waiting'에 머묾). 즉 '같은 sent에 화면이 안 바뀌는 결함'은 실제로 있었고 getRev가 고침. 다만 blend-mat-real 부하 실패의 'waiting'이 바로 이것이었는지는 그 실행을 다시 재현하지 못해 **확정 아님**.
- 보기 전환 멈춤 3단계(원인 하나 확정): blend-mat-real에 `CW_PROFILE_DIR`(선택 · 시험 내내 화면 스레드 CDP CPU 프로파일 1 ms · 실패해도 afterEach가 남김 · 실행마다 `<태그>-<시각>` 이름 · 그때는 UI를 줄이지 않고 빌드) + 보기 전환마다 걸린 ms(`numbers.viewSwitches`).
  - 프로파일(VM, 다른 에이전트 부하 7~12): 전환 9번 중 6번이 4.6~12.2 s. 줄 단위 집계 1위 = `gpuLayer`의 `this.canvas.width = w; this.canvas.height = h`(≈ 9.5 s / 74 k 샘플) — 식 그림 WebGL 그림판을 칸 크기가 바뀔 때마다 다시 잡으면 GPU 프로세스와 동기로 맞추고, 그 프로세스(SwiftShader)는 3D 실시간 일꾼과 같이 씀.
  - 고침(`expr-picture-render.ts`): 그림판은 **늘기만**(64 단위로 올림 · 넓이가 상한 두 배를 넘을 때만 딱 맞게) · 그린 칸은 아래쪽 w×h(뷰포트 그대로) · draw는 그 칸만 옮김 → 픽셀 같음. 시험: 칸 크기가 100번 바뀌어도 다시 잡기 ≤ 3 · 뷰포트·옮기는 칸이 매번 정확(고치기 전 실패) · e2e expr-picture·image-layers·expr-loop·loop-capture 통과(방향·색 그대로).
  - 고친 뒤 프로파일(noload3): 그 두 줄은 상위에서 사라짐. **그러나 전환 시간은 여전히 0.5~10.8 s**(최종 확인 실행 2.2~24 s · 부하 11~12). 남은 큰 몫은 샘플이 빈 구간(화면 스레드가 아예 돌지 않음 — 2 CPU에 부하 12라 프로세스가 CPU를 못 받은 것으로 추정) · `canOffscreen`(blend-gl-remote — 3D 화면을 만들 때마다 OffscreenCanvas WebGL2를 새로 만들어 되는지 봄, 350 샘플) · ensureGl의 getContext. **보기 전환이 느린 것은 해결 안 됨**(원인 하나만 고침). 다음 후보: `canOffscreen` 결과를 한 번만 재기.
- 7단계(Blend 섞는 방식 MULTIPLY 뒤 React Flow 노드가 접근성 트리에 없음): 인위 부하 아래 한 번 + 부하 12(인위 부하 없음 · 프로파일 켬) 아래 한 번 재현. 그 실행의 마지막 8 s 프로파일은 대부분 쉼(idle) → **화면 스레드 굶음이 원인은 아님**. selectOption은 노드를 찾았으므로(그때는 보임) 설정 뒤 Blender에서 다시 읽은 그래프로 바뀔 때 노드가 사라짐. 후보: `GnGraph`의 nodes를 매번 새 물체로 만들어(useMemo(lay)) React Flow가 그 노드를 다시 재야(measured) 보이는데, 크기가 안 바뀌면 다시 재는 알림이 늦거나 오지 않음. Electron trace에는 DOM 스냅샷이 없어 확정하지 못함 — **해결 안 됨**(시험은 약하게 하지 않음).
- 증거(이번 코드 cb625a57 · 인위 부하 없음 · 다른 에이전트 부하 11~12): `blend-mat-real` **통과**(5.8 min · 단계 장 0·1·2·6 · 편집 경계 0·1·4) · `blend-to-td-real` **통과**(48.8 s). 같은 코드의 프로파일 실행 하나는 7단계에서 실패(위). 인위 부하 아래 끝까지 통과한 증거는 없음.
- 제한(그대로): 이 VM은 GPU가 없어 그림 엔진이 WORKBENCH → 이은 재질 색 단언은 건너뜀(`linkedPictureChecked: false`) — 모든 재질 연결의 렌더 색을 확인했다고 하지 않음.
- 하루 끝 편입: `app/package.json` `check:day` = `npm run check && npm run check:real`, `tools/check-real.ts`가 `playwright.blend-real.config.ts` 전체(blend-mat-real·blend-to-td-real 포함)를 돎 — 구성은 확인. 하루 끝 실제 실행 기록은 이 작업에서 보지 못함.
- Philosophy fit: 식 그림이 화면 칸 크기에 맞춰 그대로 그려지면서 화면 멈춤 원인 하나를 없앰 · 넘친 층·못 그린 식의 이유를 함께 말함 · 줄인 것 없음.

### 보기 전환 멈춤 4단계 · 7단계 원인 확정(11-26 21시 · `claude/w1-visual2` · '화면 멈춤 코드로' 승인 범위)
- `canOffscreen`(blend-gl-remote.ts): 3D 화면을 만들 때마다 OffscreenCanvas WebGL2 문맥을 새로 만들어 됨을 봤음(버리지도 않음) → 창에서 한 번만 재고 기억. 시험 `blend-gl-remote-probe.test.ts`(10번 만들어도 1번 — 고치기 전 10).
- **7단계 원인 확정**: `GnGraph`(재질·GN 그래프 공통, blend-node-graph.tsx)는 React Flow를 제어 방식으로 쓰는데, `onNodesChange`가 자리 바뀜만 받고 React Flow가 잰 크기(`dimensions`)는 버렸음. 다시 읽을 때마다(lay·busy가 바뀜) 모든 노드가 새 물체 = '아직 안 잼' → `visibility:hidden`으로 그려지고, 다시 재기 알림이 겹치면(@xyflow/react 12.12 `useNodeObserver`는 isInitialized가 false→false면 다시 관찰하지 않음) 숨은 채 남을 수 있었음. 재현: e2e `blend-mat-graph` '한순간도 숨지 않음' — 값 세 번 고침에 노드가 14번 숨음(고치기 전) → 0. 고침: 잰 크기를 id마다 기억해 다시 만든 노드에 `measured`로 넘김. 크기가 실제로 바뀌면 React Flow가 다시 재어 알림(ASSUMPTION: 손잡이 자리만 바뀌고 상자 크기는 그대로인 경우는 다시 재지 않을 수 있음 — 지금 노드 상자는 줄이 바뀌면 크기도 바뀜).
- 진짜 종단 `blend-mat-real`(이 코드 · 프로파일 켬 · 부하 5~10): **통과**(3.2 min · 7단계 포함). 보기 전환 0.5~6.1 s.
- 보기 전환이 아직 느린 것(해결 안 됨): 그 느린 전환 동안 화면 스레드 프로파일은 대부분 쉼(idle) — 화면 스레드가 막힌 것이 아님. 후보: 누름이 다음 그림(프레임)을 기다리는데, 그림을 만드는 GPU 프로세스(SwiftShader)가 3D 실시간 일꾼으로 차 있음(미확정 · PC 실기기에서는 다를 수 있음). 남은 화면 스레드 몫: probeOffscreen 한 번(≈ 0.4 s) · 식 그림 ensureGl의 getContext.
- Philosophy fit: 편집할 때 그래프 노드가 사라지지 않음(직접 편집 화면이 그대로) · 줄인 것 없음.

### Codex 5차 고침(11-26 · REVIEW_CODEX_W1_VISUAL_5.md — 4차 지적 모두 PASS · 새 P2 둘)
- [P2] 그림판을 64 단위로 올린 뒤 넓이를 다시 재지 않았음(아주 납작한 칸: 높이 1 → 64) → 올려서 상한 두 배를 넘으면 딱 맞게(w×h ≤ 상한이라 늘 안에 듦). 시험: 100000×1 · 1×100000 · 60000×2 · 129000×1이 넓은 칸과 번갈아 와도 넓이 ≤ 상한 두 배 · 그린 칸 ⊂ 그림판(고치기 전 6 402 048 > 259 200로 실패).
- [P2] GnGraph의 잰 크기 기억: 지운 노드·바뀐 그래프의 것이 남고, 같은 id의 다른 노드에도 옛 크기를 넘겼음 → 새 파일 `gn-measured.ts`(순수). 상자 모양 열쇠(종류·이름표·안 그룹·꺼짐·보이는 소켓과 이어짐·설정·숫자 설정·램프 점 수·곡선 점 수 — 값은 뺌)가 같을 때만 넘김 · 적을 때 지금 그래프에 없는 id와 모양이 바뀐 것을 버림 · 그래프 이름이 바뀌면 통째로 비움. 시험 `gn-measured.test.ts` 4(같은 모양 · 다른 모양 셋 · 지운 노드 100개 → 1 · 바뀐 것 없으면 같은 물체).
- 작은 것: `canOffscreen` — 재다가 예외가 나면 기억하지 않고 다음에 다시 잼(안 됨이 분명할 때만 '안 됨' 기억) · probe 시험이 beforeEach/afterEach로 prototype을 원래대로(단언이 실패해도) · e2e 제목을 'MutationObserver가 본 style 변화 기준'으로 실제 검사 범위에 맞춤.
- 시험: 단위 37(arch·responsibility 포함) · `tsc -b` · e2e blend-mat-graph·blend-gn-graph·expr-picture.

### Codex 6차 고침(11-27 · REVIEW_CODEX_W1_VISUAL_6.md — 남은 것 하나)
- [P2] 측정 알림 없이 노드만 지우면 기억한 크기가 남았음(정리가 `dimensions` 알림 때만 돌았음) → `GnGraph`가 **노드 목록(lay)이 바뀔 때마다** 정리(`recordMeasured(dims, lay.boxes, [])` — 바뀐 것이 없으면 같은 물체라 다시 그리지 않음). 시험은 컴포넌트 길: e2e `blend-gn-graph` 'Codex 6차' — 노드를 더해 6개를 다 잰 뒤 ResizeObserver를 멈춰(측정 알림이 앱에 안 닿게) 그 노드를 빼면 기억 수(`data-gn-measured`)가 5. 고치기 전 6으로 실패.
- 그래프 전환: 기억을 통째로 비우는 것은 **그래프 이름이 바뀔 때만**이다. 이름이 같은 다른 그래프는 구별하지 않는다. 다만 위 정리와 '같은 id·같은 모양'일 때만 넘기는 규칙이 그 경우에도 옛 크기를 걸러낸다(모양까지 같으면 넘김).
- `boxShape` 한계: 소켓의 `editable`(값 칸이 그려지나)은 이번에 넣음(시험 더함). 설정·숫자 설정은 **열쇠만** 보고 값·고를 수 있는 목록·범위는 보지 않는다(그 값이 상자 크기를 바꾸지 않는다고 보는 ASSUMPTION) — '모든 모양 바뀜을 잡는다'고 하지 않는다. 크기가 실제로 바뀌면 React Flow가 다시 재어 알린다.

### Codex 7차 고침(11-27 · REVIEW_CODEX_W1_VISUAL_7.md — P2 하나)
- [P2] 그래프 이름과 노드 목록이 같은 렌더에서 함께 바뀌면, 이름 쪽의 `setDims({})`를 노드 목록 정리의 `setDims(kept)`(옛 기억에서 정리)가 덮었음 → `useMeasuredDims`(gn-measured.ts): **그래프 이름·노드 목록·기억을 한 상태**로 묶고, 바뀌면 한 번에 고침(이름이 다르면 빈 기억에서 시작). 잰 크기 적기도 함수형 갱신 하나(옛 이름의 상태면 빈 기억에서). GnGraph는 이 훅만 씀.
- 시험(React 렌더 길 — GnGraph가 쓰는 훅 그대로): `gn-measured-hook.test.tsx` — G1에서 두 노드를 잰 뒤 이름 G2와 노드 목록을 한 rerender에서 바꾸면 기억이 빔(옛 두 번 setState 길을 그대로 옮긴 판에서 'Group Input'이 남아 실패 확인) · 같은 이름에서 노드를 빼면 그 기억이 빠짐 · 바뀐 것 없으면 같은 물체.
- e2e 주석·제목: ResizeObserver를 바꿔 막는 것은 **그 뒤 새로 만든 관찰자**의 알림뿐이라고 실제 범위대로 고침.
- 시험: `tsc -b` · 단위 21(arch·responsibility 포함) · e2e blend-gn-graph·blend-mat-graph 6 · `check:changed` — 부하 11~12에서 남의 단위 시험(ai-loop-panel·pick-structure-trace, 이 가지가 안 건드림)이 5 s 시간 초과로 한 번씩 실패 → 혼자 다시 돌려 통과.

### Codex 8차 고침(12-02 · REVIEW_CODEX_W1_VISUAL_8.md — P2 하나)
- [P2] 옛 렌더의 `record`(그 렌더의 그래프·노드 목록을 쥔 함수)가 늦게 불리면 상태를 옛 그래프로 되돌려, 다음 렌더가 이름이 다르다며 비워 지금 그래프의 기억을 잃었음(같은 그래프의 옛 목록으로 정리하면 새로 잰 노드 기억도 지워짐).
- 고침(`useMeasuredDims` record): 늘 **지금 상태에** 적음. 다른 그래프의 record = 무시. 같은 그래프의 옛 목록 record = 지금 목록에 있고 그 측정 때와 지금 모양(boxShape)이 같은 노드 것만 적음(모양이 바뀐 노드에 옛 크기를 안 붙임 · 새로 잰 기억은 그대로). 고른 이유: 같은 그래프·같은 모양의 늦은 측정까지 다 버리면 그 노드가 기억에 없어져, 다음에 다시 만들 때 '안 잼'으로 숨는 7단계 길이 다시 열릴 수 있음.
- 시험(renderHook — 옛 콜백을 붙잡아 두었다가 늦게 부름): `gn-measured-hook.test.tsx` 새 2 — G1의 record를 G2에서 잰 뒤 부르면 G2 기억 그대로 · 같은 그래프에서 노드 목록이 바뀐 뒤 옛 record → 새 노드(C) 기억 그대로, 같은 모양(A)만 붙고 모양이 바뀐(B)는 안 붙음. 둘 다 고치기 전 실패.
- 실제 React Flow가 옛 콜백을 부르는지는 확인하지 않음(훅 수준 재현).
- 시험: `tsc -b` · 단위 23(arch·responsibility 포함) · e2e blend-gn-graph·blend-mat-graph 6 · `check:changed` 통과(46 단위 · 17 화면).

## SIDECAR-LANE-01 실행기 줄 차례 (12-02 · P59 PC 실측 뒤 · FINAL 결함 '코드로')
- 재현([PC] P59 d50e035 · GTX 1660 SUPER · TD·Max 켜짐 · 조수정 재생, 25 s 창 · 4번): 잇기 왕복 가운데 **5006 · 4827 · 4596 · 4324 ms**(기준 < 4000, ART-TIDEWELL-01과 같은 길·같은 단언) · 화면 긴 일 최대 0~67 ms(화면 스레드 문제 아님).
- 원인(주 프로세스 `cw:blend-*` 처리기를 감싸 잰 기록): 실행기는 하나이고 줄은 온 차례. 재생 중 실시간 화면(`blend-rt-run.ts`)의 tracks 조각(사이드카 ≈ 0.66 s · 2.6 s마다)과 지오메트리 프레임(≈ 0.17 s · 2.6 s에 3장)이 잇기 edit·evaluate 앞에 서서, 잇기 edit가 0.8~1.0 s · evaluate가 1.2~2.0 s 줄을 섬.
- 고침(`desktop/blender-sidecar.cjs` `nextJob`): 기다리는 요청 중 **gen.work가 '…:rt'가 아닌 것**을 먼저(그 요청들은 읽기 — 위 머리말) · 저절로 그리는 그림(render out `view-…` = keep:false · FX-13 TD용 한 장 포함)은 :rt 읽기보다도 뒤. 같은 줄 안은 온 차례 · 도는 요청은 끊지 않음 · 사람이 누른 최종 렌더·애니메이션 렌더는 앞 줄 그대로.
- 결과([PC] 같은 기계 · 설치본의 이 파일만 바꿔 잼 — 잰 뒤 P59 원본으로 되돌림): 잇기 왕복 가운데 **3368 · 3439 · 3604 ms**(최대 4836 · 4704 · 5058 — 셋째는 맨 뒤 줄까지 넣은 마지막 판) — 기준 안. 바퀴 수는 25 s에 7(변화 없음 — evaluate 자체 0.41~0.44 s · 메시 4개).
- 시험: `desktop/blender-sidecar.test.cjs` SIDECAR-LANE-01 둘(고치기 전 파일에서 2 실패 확인) · 데스크톱 전체.
- ASSUMPTION(SIDECAR-LANE-01): 앞에 선 :rt 읽기가 뒤에 온 편집 뒤에 돌면 그 답은 조금 더 새 값으로 계산됨(열쇠는 보낼 때 것) — 재생 중엔 열쇠가 바퀴마다 바뀌어 다시 쓰이지 않음.
- 남은 한계(정직 · 질문 거리): TD가 붙은 PC에서 멈출 때마다 FX-13 TD용 EEVEE 한 장이 **9~20 s** 실행기를 잡음(도는 그림은 끊지 못함) → 그동안 장을 건너 끌면 트랙 표본이 늦음([PC] RT3 같은 길: 표본 최대 35.3 · 10.6 · 15.3 · 19.0 · 19.6 s — 기준 30 s를 한 번 넘음). 줄 차례로는 못 풂 — 그림을 작게/빠르게, 멈춘 뒤 더 기다림, 도는 그림 끊기(사이드카 쪽 새 기능) 중 고름이 필요.
- 읽은 원문: 이 문서 RT3·RT-PLAYGEO·FX-13 절 · `blend-rt-run.ts` 머리말 · `artwork-tidewell-real.spec.ts`·`blend-rt-time-real.spec.ts` 단언 · W1_COMMON · AGENTS.md·CLAUDE.md.
- Philosophy fit: 소리 ↔ 3D 실제 고리(정직한 실측)가 빨라짐 · 편집·실행 취소·원본 그대로 · 줄인 것 없음(실시간 화면 읽기는 늦어질 수 있으나 빠지지 않음).

## RT-TD-STILL-02 TD용 한 장이 실행기를 오래 잡지 않게 (12-02 · SIDECAR-LANE-01의 남은 한계 · FINAL 결함 '코드로' · 총괄 지시: 끊기 기능은 만들지 않음)
- 재현([PC] P59 · TD 붙음): 멈출 때마다 FX-13 TD용 EEVEE(1280 · 32표본 · 스튜디오 빛)가 실행기를 9~20 s 잡아 RT3 끌기 트랙 표본 최대 35.3 s(기준 < 30 s).
- 잰 것([PC] 설치본에 그림 요청만 직접 — 줄에 다른 일 없음): EEVEE 1280×720 32표본 5.9·5.4 s · 16표본(960×540) 1.7 s · 8표본 1.75 s · 640×360 32표본 1.6 s · 1표본 0.8 s · Workbench 0.25 s. 실제 흐름(RT 화면이 같은 GPU로 그리는 중)에서는 2~3배.
- 고침(`blend-to-td.ts` `stillPlan`·`rtSettled` · `blend-stage.tsx`): TD용 한 장 = 장면·시점이 **2.5 s**(전 0.7 s) 멈춘 뒤 · 실시간 화면이 지금 자리를 다 받은 뒤(트랙 표본 · 지오메트리 프레임 — 같은 장면에서 8번 ≈ 20 s까지만 기다림) · EEVEE **16표본**(전 32). 크기·엔진·빛은 그대로.
- 품질 차이(정직): TD로 가는 그 한 장만 16표본 — 부드러운 그림자·AO·반투명 알갱이가 32표본보다 조금 더 남음. 결과 화면(RT)·사람이 누른 최종 렌더(Cycles 128)·RT가 아닌 장면의 저절로 그림(0.7 s · 32표본)은 그대로. 멈춘 뒤 TD 그림이 오기까지 1.8 s 더 늦음.
- 시험: 단위 `blend-to-td.test.ts` +2 · e2e `w1-visual.spec.ts` 5 통과(FX-13 가짜 TD).

## RT-GEO-SPIN-01 GN 값을 고친 뒤 화면 스레드 멈춤 (12-02 · TIDE-ANIM-01 20분 초과의 원인 · FINAL 결함 '코드로')
- 재현([PC] P59 · 작품 사본 · 애니메이션 렌더 없이도): 구조 보기 GN `TW_PrimaryCount` 72 → 24 Enter 약 1 s 뒤부터 화면 응답 없음 90 s 넘게(page.evaluate 5 s마다 시간 초과 · RT `studio` 길로 강제해도 같음). Debugger.pause 스택: `GeoScheduler.next ← pump ← evaluate.then`.
- 원인(`blend-rt-time.ts` GeoScheduler.pump): 편집으로 열쇠가 바뀌면 새 트랙(지오메트리 물체 목록)이 오기 전까지 `evalGeo`가 곧바로 null → pump가 같은 일을 다시 → 마이크로태스크만 끝없이 돌아 트랙 요청 답(작업)도 못 받음.
- 고침: null·실패 뒤에는 곧바로 다시 묻지 않고 250 ms 뒤(`GEO_RETRY_MS` · 한 번에 하나). 장면이 바뀐 늦은 답(메시는 있음)은 예전처럼 바로 다음 일.
- 결과([PC] 설치본 resources/app만 바꿔 잼 → P59 원본으로 되돌림): 같은 편집 뒤 응답 2~44 ms · 화면 맥박 틈 최대 0.8 s. TIDE-ANIM-01과 같은 길 전체(재생 측정 → 렌더 5장 6.2 s → 자리·재생 따라감 → 편집 → 무효 10 s → 실행 취소 → 1761 다시) 통과.
- [VM] 진짜 종단 `tide-anim-real`(진짜 Electron + bpy · 고치기 전 20분 초과 두 번) **통과**(같은 판의 `blend-rt-time-real`은 여전히 화면 프레임 14.9 s로 실패 — VM 화면 스레드·소프트웨어 GL, PC 0.1~0.3 s).
- 시험: 단위 `blend-rt-time.test.ts` RT-GEO-SPIN-01 둘(고치기 전 200 마이크로태스크에 201번 다시 물음) · RT 단위 255. 진짜 종단 `tide-anim-real`·`artwork-tidewell-real` 편집 단계: 칸이 풀릴 때까지 기다린 뒤(사람과 같음) · 입력에 60 s 한도(멈추면 20분이 아니라 거기서 실패) — 단언·기준은 그대로.
- 관찰(결함 아님으로 판단): GN 칸은 장면을 계산하는 동안(busy) 잠겨(disabled) 탭을 연 뒤 2~7 s 입력을 받지 않음 — 잠긴 칸은 글쇠 입력 자체를 받지 않음(받은 값을 조용히 버리는 길은 찾지 못함). 잠긴 칸이 눈에 띄게 보이는지·쓰는 도중 잠기면 어떻게 되는지는 확인하지 않음(남은 확인).
