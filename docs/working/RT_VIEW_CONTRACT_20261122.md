# RT-VIEW-01 실시간 실사 화면 — 팀 계약(2026-11-22 22:55)

## 계약 변경 (RT1 · 11-22 23:40 — 구현과 맞춤 · 더하기만, 위 형식은 그대로 유효)
1. **구운 그림은 물체마다**(재질마다가 아님): 같은 재질이라도 물체마다 UV가 다르므로 `RtMaterial.maps`는 비워 두고, 새 요청 `bake`의 답 `bakes[i].maps`(관리 폴더 안 그림 이름 — `renderImage(이름)`로 받음) + 그 물체의 **UV 메시**(`mesh`: 점·법선 세계 좌표 · `uvs` · `indices` · `faceMaterial`)를 씀. `bakes[i].fp` = 구울 때 그 물체의 평가 메시 지문 — 지금 evaluate의 `fp`와 같을 때만 그 그림이 정확(시간에 따라 모양이 바뀌는 물체는 `geometryChanges`가 붙고 다른 프레임에서는 근사). normal 지도는 **물체 공간**(`xform.matrix`로 돌림), baseColor는 sRGB, roughness·normal은 Non-Color.
2. 메시 재질: `meshes[i].materials: (string|null)[]`(칸 이름) + `faceMaterial`(재질이 둘 이상일 때만 · 삼각형마다 칸 번호). 사이드카 원문은 base64 문자열, **데스크톱이 `Uint8Array`로 풀어 줌**. 옛 `material`(첫 재질 값)도 그대로.
3. evaluate 답의 새 칸: `materials: RtMaterial[]` · `lights: RtLight[]` · `world: RtWorld` · `frame`(이 답의 장면 프레임) · `rtMs`. `rt: false`면 뺌. 카메라에 `lens`·`sensor`·`sensorFit`·`clip` 더함.
4. `RtMaterial` 더한 칸: `volumeOnly`(겉면 없는 안개 상자 — 겉면으로 그리지 않음) · `coat`·`coatRoughness` · `thinFilm{thickness, ior}` · `bump`(범프 노드 이름) · `layers`(Mix로 섞인 BSDF와 무게). `RtLight`: `shape`·`angle`·`shadow`·`approx`(빛 노드 텍스처 — 커스틱 Voronoi 등). `RtWorld`: `fog.source`('world' 또는 'object:Mist') · `fogVolumes[]`(체적 상자마다 세계 상자 `box` + 값).
5. `tracks` 답: `{ type: 'tracks', fps, frames, step, tracks, ms }` · 트랙에 `step`·`size`(한 프레임 값 수). 경로 더함: `spot`(크기·흐림) · `frame`(카메라 네 귀 12 — evaluate `cameras[].frame`과 같은 뜻) · `lens` · `node:<RNA 경로>`(빛·재질·세계 노드의 애니메이션 값 원래 그대로 — 예: `material:TW_BrineMat:node:nodes["Brine Flow"].outputs[0].default_value`, 빛 `CausticSpot`의 `node:nodes["Caustic 1"].inputs[1].default_value` — 실시간 셰이더가 절차 노드를 따라 하면 이 값을 씀). 범위 안에서 **안 바뀌는 값은 트랙을 만들지 않음**(evaluate 값이 그대로). `geometry` 트랙에 `why`(구조에서 읽은 이유). 값 읽기: `blend-rt.ts` `trackAt(트랙, 프레임)`(표본 사이는 지어내지 않고 가까운 아래 표본).
6. evaluate `enc: 'b64'`(데스크톱이 저절로 붙임 — 화면은 지금처럼 형식 배열을 받음): 점·법선 Float32 · 삼각형 Uint32를 base64로. 형식: `app/src/loop/blend-rt.ts`(blend-sidecar.ts가 다시 내보냄).

사용자 원문(11-22 22:53~22:54): "렌더가 된 상태로 왔다 갔다 하면서 구경도 하고 보면서 수정하고 어떻게 개발 디자인도 하고 이런 거를 하려는 거지" · "어떻게 해도 상관없으니까 네가 최선의 방법을 찾아가지고 결과물도 좋으면서 시간도 짧게 걸리면서 실시간으로 편집 가능하게 가장 최선의 방법으로".

## 계약 변경
- RT3(11-22 밤): `evaluate`에 선택 칸 `frame?: number` — 그 프레임으로 평가하고 장면의 지금 프레임은 되돌림 · 답에 `frame`(평가한 프레임). 앱은 geometry 물체를 `{type:'evaluate', frame, objects:[…], measures:[], known}`로 부름. 그리기 칸은 `GlFrame.track`(RtSample — blend-rt-time.ts)으로 그 프레임 표본을 넘김.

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
