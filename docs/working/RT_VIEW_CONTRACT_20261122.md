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

## 계약 변경 (RT3 · 11-22 밤)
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

## 측정 (RT1 · 11-22 23:00~23:30 · VM 2코어 · GPU 없음(EEVEE = 소프트웨어 GL) · 다른 팀원 작업과 함께 돌아 부하 2~6 — 숫자는 ±30% 흔들림)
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
