"""ART-TIDEWELL-01 「조수정(潮水晶) — Tidewell」 TouchDesigner 네트워크 빌드 글.

어떻게 돌리나(둘 다 같은 글 하나):
  - TD Textport(다시 지을 때 — 있던 /tidewell을 지우고 새로):
      TIDEWELL_REPLACE = True; exec(open(r'C:\\Users\\User\\AppData\\Local\\Programs\\Renat Table\\integrations\\artworks\\tidewell\\td\\build_tidewell_td.py', encoding='utf-8').read())
  - 앱의 TD MCP(execute_code): 이 파일 전체를 코드로 보냄(__file__ 없이도 돎 — 셰이더 글·장별 모습 표는 이 파일 안에 있음).
먼저 integrations/touchdesigner_setup.py로 /cw_probe가 있어야 한다(앱 신호·월드 시계·Blender 그림 받기·앱으로 그림 보내기).
/cw_probe가 없으면 그 입력 없이 짓고(검은 그림·0 값) Textport에 무엇이 빠졌는지 적는다.

짓는 것: /tidewell (COMP 하나 — 그 밖은 /cw_probe 안 Select TOP 'tidewell_in' 하나와 out_picture 입력 하나만 바꾸고, 바꾸기 전 입력은 /tidewell에 적어 둠)
  picture_in    Select TOP  ← /cw_probe/from_blender (앱에서 오는 Blender 그림 · 없으면 from_app = 앱 결과 그림)
  audio_in → spectrum → band_low/mid/high   오디오 대역 에너지(매 프레임 파이썬 — 장치가 없으면 앱 신호 sound로 대신, 그렇다고 적음)
  chapter       Constant CHOP: 지금 장 번호(0..3 — 장별 모습 표의 'chapter' 칸)
  chapter_looks Table DAT: **장별 모습 표**(TD-LOOK-01) — 한 줄 = 한 장의 시작 마디와 그 장의 물·빛·잔상·굴절·색보정·LUT. 사람이 칸을 바로 고치면
                다음 프레임부터 그대로 바뀜(줄을 더하면 장이 늘어남). 월드 박(/cw_probe/world_beat)을 따라 경계 앞뒤 'blend' 마디 동안 부드럽게 섞임.
  look_now      Table DAT: 지금 프레임의 섞인 값(셰이더 값이 여기서 읽음 — 보기용, 고치는 곳은 chapter_looks)
  look_*        Constant CHOP 다섯: caustic·trail·refract·sparkle(장별 값에 곱하는 사람 손잡이) · idle(월드가 멈췄을 때 물이 흐르는 빠르기)
  water_clock   Constant CHOP: 물결 시계 — 월드가 재생 중이면 실제 시간대로, 멈추면 idle 빠르기로 흐름(멈춘 장면이 되지 않게 · 장의 모습은 월드 박이 쥠)
  shader / tidewell_glsl   GLSL TOP(1280x720 · 16비트 실수 · 선형 HDR): 입력 0 = picture_in, 1 = trail_fb.
                물결(너울 6 + 잔물결 6 — 깊은 물 분산 + 표면 장력) 해석 미분 → 굴절 사상의 야코비안으로 빛 모임(커스틱) · 파장별 굴절률(분산) ·
                깊이 따라 빛 흡수(Beer-Lambert) · 박마다 물방울 파문 · 화소당 4점(계단 줄임) · 결정 가장자리 잔상 · 장별 색
  trail_fb      Feedback TOP (top = tidewell_glsl) — 결정 잔상·피드백 고리
  glare_shader / glare  GLSL TOP(320x180): 밝은 빛만 골라 넓게 번짐(두 반지름) + 가로 빛줄기(아나모픽 글레어)
  grade_shader / grade  GLSL TOP(1280x720): 블룸 · 빛살(물속 체적 빛 — 위 수면에서 내려옴) · 렌즈 먼지 · 색수차 · 노출·화이트 밸런스 ·
                ACES 톤 사상 · 들어올림/이득·채도·대비 · 비네트 · 필름 입자 → sRGB
  post          PoST(사용자 팔레트의 PoST.tox — 레벨·LUT·컬러 밸런스·커브·안티에일리어싱 · GRNCH) ← grade. 장마다 표의 'lut' 칸으로 LUT를 바꿈.
                PoST가 없거나 못 불러오면 grade → out으로 바로 잇고 Textport에 적음(멈추지 않음)
  post_pars     Table DAT: 불러온 PoST의 실제 사용자 파라미터 목록(페이지·이름·라벨·형식·값) — 이름을 짐작하지 않고 TD에서 읽은 그대로
  out           Null TOP — /cw_probe/tidewell_in(Select)을 거쳐 /cw_probe/out_picture로(앱 결과 화면에 그대로)
  probe_small · frame · back_values · unwire   TD → 앱 되돌림 값(TD-BACK-01)과 되돌리기

TD → 앱 되돌림(TD-BACK-01): brightness · motion · caustic · low/mid/high · chapter(0..3). /cw/td/<이름>(OSC, 127.0.0.1:7414).

정직성(2026-11-22 TD-PRO-01): 진짜 TouchDesigner(PC, TD 2025.33230)에서는 그 전 판(커스틱 한 장)만 돌아 봤다. 이 판의 세 GLSL 본문은
브라우저 WebGL2(GLSL ES 3.00)로 컴파일·렌더했고(verify_glsl.cjs — GLSL VM 검증), 네트워크는 가짜 TD(integrations/tests/fake_td.py) 위에서만 돌렸다.
PoST는 이 VM에서 열어 볼 수 없다(.tox는 TD만 품) → 파라미터 이름은 불러온 뒤 TD에서 읽어 post_pars에 적고, LUT 칸은 그 목록에서 찾는다(못 찾으면 적고 건너뜀).
TD 파라미터 이름 중 이 TD에 없는 것은 건너뛰고 Textport에 목록을 찍는다(멈추지 않음). ASSUMPTION 목록은 ASSUMPTIONS.
"""
import math
import os
import socket
import struct

TIDEWELL_PORT = 7414  # 앱(데스크톱)이 TD 되돌림 값을 받는 자리(desktop/td-back.cjs와 같은 값)
TIDEWELL_REPLACE = globals().get('TIDEWELL_REPLACE', False)  # True면 있던 /tidewell을 지우고 다시 지음(사람이 정할 때만)
TIDEWELL_POST = globals().get('TIDEWELL_POST', True)  # False면 PoST를 쓰지 않음(grade → out)
TIDEWELL_POST_TOX = globals().get('TIDEWELL_POST_TOX', None)  # PoST.tox 경로를 직접 줄 때(없으면 아래 후보를 차례로 찾음)
# TIDE-SKILLS-01 RayTK(t3kt 레이마칭 툴킷 · 사용자 팔레트 RayTK-0.46) — 있으면 불러와 시험 망(boxFrameSdf → raymarchRender3D → Null)을 짓고
# 그 파라미터 목록을 raytk_pars에 적음. 합성은 TIDEWELL_RAYTK_MIX > 0일 때만(기본 0 — Blender 카메라·깊이가 TD로 오지 않아 체적이 장면과 안 맞음).
TIDEWELL_RAYTK = globals().get('TIDEWELL_RAYTK', False)  # PC 11-23 진짜 TD: /tidewell 안에 RayTK-0.46.tox를 불러오면 RayTK 안 opDefinition이 오류(AttributeError: 'NoneType' … name)를 냄 → 기본 끔 · 시험할 때만 TIDEWELL_RAYTK = True
TIDEWELL_RAYTK_TOX = globals().get('TIDEWELL_RAYTK_TOX', None)
TIDEWELL_RAYTK_MIX = float(globals().get('TIDEWELL_RAYTK_MIX', 0.0))
SIZE = (1280, 720)
GLARE_SIZE = (320, 180)

# ---- 장별 모습 표(TD-LOOK-01) — TD 안 chapter_looks Table DAT의 처음 값. 정본은 TD 안 표(사람이 고침), 이것은 처음 채우는 값 ----------------
# bar = 그 장이 시작하는 마디(0부터 · 72 BPM 4/4 · 문서 2절: I 1-12 · II 13-32 · III 33-48 · IV 49-64마디) · blend = 경계 앞뒤 섞는 마디 수
# 물: amp(물결 높이) flow(흐름 빠르기) drop(박마다 물방울) focus(빛이 모이는 거리) · 광학: disperse(분산 — 파장별 굴절률 차 배수) depth(물 깊이)
#   absorb(깊이 따라 빨강부터 먹힘) fog(물속 안개) · 빛: tint_r/g/b(빛 색) light(빛 세기) · 잔상: trail(남는 비율) refract(그림 굴절) swirl(돌기) zoom(안으로 끌림)
# 보정: exposure(EV) temp(따뜻함 +/차가움 −) sat contrast · lift_r/g/b(어둠 들어올림) gain_r/g/b(밝음 이득) · 렌즈: bloom streak(가로 빛줄기)
#   shafts(빛살) dirt(렌즈 먼지) aberration(색수차) grain(필름 입자) vignette · PoST: lut(LUT 이름 — PoST LUTs 폴더의 파일 이름, 확장자 없이) lut_mix
CHAPTER_COLUMNS = (
    'name', 'chapter', 'bar', 'blend',
    'amp', 'flow', 'drop', 'focus', 'disperse', 'depth', 'absorb', 'fog',
    'tint_r', 'tint_g', 'tint_b', 'light', 'trail', 'refract', 'swirl', 'zoom',
    'exposure', 'temp', 'sat', 'contrast', 'lift_r', 'lift_g', 'lift_b', 'gain_r', 'gain_g', 'gain_b',
    'bloom', 'streak', 'shafts', 'dirt', 'aberration', 'grain', 'vignette', 'lut', 'lut_mix',
)
CHAPTER_LOOKS = (
    # I 핵: 어둠 · 고요한 물 · 희미한 청록 빛 · 드문 물방울
    ('I nucleation', 0, 0, 1.0,
     0.8, 0.5, 1.0, 1.0, 0.6, 1.1, 1.2, 0.08,
     0.30, 0.78, 0.90, 0.85, 0.86, 0.010, 0.0, 0.0,
     -0.15, -0.35, 0.80, 1.04, 0.000, 0.006, 0.010, 0.92, 1.00, 1.06,
     0.55, 0.10, 0.45, 0.25, 0.35, 0.30, 0.55, 'Azrael 93', 0.45),
    # II 부착: 얼음빛 청백 · 커지는 물결 · 분산 무지개 · 잔상이 길어짐
    ('II accretion', 1, 12, 1.0,
     1.0, 0.85, 0.75, 1.05, 1.4, 1.0, 0.9, 0.06,
     0.70, 0.90, 1.00, 0.90, 0.93, 0.016, 0.0020, 0.0015,
     -0.35, -0.25, 0.92, 1.08, 0.000, 0.004, 0.012, 0.95, 1.00, 1.05,
     0.75, 0.25, 0.55, 0.30, 0.45, 0.25, 0.45, 'ColdChrome', 0.50),
    # III 범람: 거센 물 · 탁한 비취 + 소금 호박 · 굴절·피드백 최대 · 물속 안개
    ('III brine flood', 2, 32, 1.0,
     1.4, 1.55, 0.35, 1.2, 1.1, 1.35, 1.0, 0.30,
     0.45, 0.88, 0.70, 1.25, 0.965, 0.060, 0.0060, 0.0040,
     0.45, -0.05, 1.00, 1.12, 0.004, 0.010, 0.006, 1.00, 0.98, 0.92,
     0.95, 0.35, 0.85, 0.40, 0.60, 0.30, 0.50, 'Rec709_Kodak_2383_D65', 0.55),
    # IV 침전: 가라앉음 · 회보라 · 느려짐
    ('IV sediment', 3, 48, 1.0,
     0.75, 0.4, 0.6, 1.0, 0.6, 1.0, 1.1, 0.10,
     0.62, 0.58, 0.82, 0.90, 0.90, 0.012, 0.0010, 0.0010,
     0.50, 0.05, 0.75, 1.02, 0.008, 0.006, 0.012, 0.98, 0.95, 1.00,
     0.55, 0.15, 0.40, 0.30, 0.35, 0.35, 0.60, 'Korben 214', 0.50),
    # IV 끝(58→64마디): 빛이 꺼짐(같은 장 IV — chapter 3)
    ('IV end', 3, 61, 3.0,
     0.35, 0.3, 0.2, 0.9, 0.4, 1.0, 1.3, 0.12,
     0.62, 0.58, 0.82, 0.05, 0.88, 0.008, 0.0, 0.0,
     -1.6, 0.05, 0.6, 1.0, 0.0, 0.0, 0.004, 0.95, 0.95, 1.00,
     0.3, 0.05, 0.10, 0.20, 0.30, 0.40, 0.75, 'Korben 214', 0.50),
)

# 표 → 지금 값(TD frame DAT와 검증 틀이 같은 글을 씀 — 이 글이 정본)
LOOK_CODE = r'''
def look_rows(dat):
    """chapter_looks Table DAT → [{칸: 값}] (첫 줄 = 칸 이름 · 수가 아닌 칸은 글자 그대로 · bar 순으로)."""
    if dat is None or dat.numRows < 2:
        return []
    cols = [dat[0, c].val for c in range(dat.numCols)]
    rows = []
    for r in range(1, dat.numRows):
        row = {}
        for c, name in enumerate(cols):
            v = dat[r, c].val
            try:
                row[name] = float(v)
            except (TypeError, ValueError):
                row[name] = v
        if isinstance(row.get('bar'), float):
            rows.append(row)
    rows.sort(key=lambda x: x['bar'])
    return rows

def _smooth(a, b, x):
    if b <= a:
        return 1.0 if x >= a else 0.0
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3.0 - 2.0 * t)

def look_at(rows, bar):
    """마디 위치 bar(0부터) → 섞인 값 {칸: 수} + 'lut'(지금 가장 센 줄의 LUT) + 'chapter'(그 줄의 장 번호).
    줄을 bar 순으로 차례로 섞음: 다음 줄의 시작 마디 앞뒤 blend 마디 동안 smoothstep."""
    if not rows:
        return {}
    now = {k: v for k, v in rows[0].items() if isinstance(v, float)}
    top = rows[0]
    for row in rows[1:]:
        half = max(0.0, float(row.get('blend', 1.0)))
        w = _smooth(row['bar'] - half, row['bar'] + half, bar)
        if w <= 0.0:
            continue
        for k, v in row.items():
            if isinstance(v, float):
                now[k] = now.get(k, v) * (1.0 - w) + v * w
        if w >= 0.5:
            top = row
    now['chapter'] = float(top.get('chapter', 0.0)) if isinstance(top.get('chapter'), float) else 0.0
    now['lut'] = top.get('lut', '') if isinstance(top.get('lut'), str) else ''
    return now
'''
exec(LOOK_CODE)

# ---- GLSL 본문(TD와 검증 틀이 같은 글을 씀) -------------------------------------------------------------------
# 들어오는 것: TW_IN0(uv) = Blender/앱 그림(sRGB), TW_IN1(uv) = 앞 장(피드백 · 선형), uClock = (물결 시계 초, 월드 박, bpm, 재생 0/1),
#   uSound = (앱 소리 0..1, 낮은·중간·높은 대역 0..1), uLook = (커스틱·잔상·굴절·반짝임 손잡이), uRes = 출력 크기,
#   uWater = (amp, flow, drop, focus) uOptic = (disperse, depth, absorb, fog) uTint = (빛 색 rgb, light) uFeed = (trail, refract, swirl, zoom) — 장별 모습 표에서
TIDEWELL_GLSL = r"""
uniform vec4 uClock;
uniform vec4 uSound;
uniform vec4 uLook;
uniform vec2 uRes;
uniform vec4 uWater;
uniform vec4 uOptic;
uniform vec4 uTint;
uniform vec4 uFeed;
float tw_hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 tw_hash2(float n) { return fract(sin(vec2(n * 127.1, n * 311.7)) * 43758.5453); }
vec3 tw_lin(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }

// 염수 수면: 너울 6(중력파 w = sqrt(g k)) + 잔물결 6(표면 장력 항 w = sqrt(g k + s k^3)) — 높이·기울기·헤세 행렬을 해석적으로(한 번 계산)
// H = (hxx, hyy, hxy)
void tw_waves(vec2 p, float t, float amp, float flow, inout vec2 g, inout vec3 H) {
  for (int i = 0; i < 12; i++) {
    float fi = float(i);
    float rip = step(5.5, fi);
    float j = fi - 6.0 * rip;
    float ang = fi * 2.39996 + 0.35 * sin(t * 0.031 + fi * 1.3) + rip * 0.9;
    float kk = mix(1.1 + j * 0.62, 5.0 + j * 2.1, rip);
    vec2 k = vec2(cos(ang), sin(ang)) * kk;
    float w = sqrt(9.81 * kk + 0.0029 * kk * kk * kk) * 0.22 * flow;
    float a = amp * mix(0.15 / (1.0 + j * j * 0.22), 0.030 / kk, rip);
    float th = dot(k, p) - w * t + fi * 1.7;
    float s = sin(th), c = cos(th);
    g += a * c * k;
    H -= a * s * vec3(k.x * k.x, k.y * k.y, k.x * k.y);
  }
}

// 박마다 떨어지는 물방울 파문(지금 것과 앞의 둘) — 둥근 함수 f(r)의 1·2차 미분으로 기울기·헤세
float tw_ring(float r, float age, float gain) {
  float front = r - 0.9 * age;
  return gain * 0.035 * exp(-age * 1.6) * exp(-front * front * 5.0) * cos(front * 6.0) / (1.0 + 0.8 * r);
}
void tw_drops(vec2 p, float beat, float bpm, float gain, inout vec2 g, inout vec3 H) {
  if (gain <= 0.0) return;
  for (int j = 0; j < 3; j++) {
    float n = floor(beat) - float(j);
    float age = max(0.0, (beat - n) * 60.0 / max(bpm, 1.0));
    vec2 c = (tw_hash2(n + 17.0) - 0.5) * vec2(10.0, 5.6);
    vec2 d = p - c;
    float r = max(length(d), 1e-3);
    float e = 0.01;
    float f0 = tw_ring(r, age, gain), f1 = tw_ring(r + e, age, gain), fm = tw_ring(max(r - e, 0.0), age, gain);
    float d1 = (f1 - fm) / (2.0 * e), d2 = (f1 - 2.0 * f0 + fm) / (e * e);
    vec2 u = d / r;
    g += d1 * u;
    float tang = d1 / r;
    H += vec3(d2 * u.x * u.x + tang * (1.0 - u.x * u.x), d2 * u.y * u.y + tang * (1.0 - u.y * u.y), (d2 - tang) * u.x * u.y);
  }
}

// 빛 모임(커스틱): 바닥에 닿는 빛의 자리 x' = x + D·grad h, 세기 = 1/|det(I + D·Hess h)| (넓이 비 — 에너지 보존).
// D = 깊이·(1 − 1/n): 파장마다 n이 달라(빨강 1.331 · 초록 1.336 · 파랑 1.343 — disperse 배) 세 색의 접힘 자리가 갈라짐(분산).
// eps = 빛 근원(수면 위 빛)의 크기 — 접힘의 무한대를 부드럽게.
vec3 tw_intensity(vec3 H, vec3 D) {
  vec3 det = (1.0 + D * H.x) * (1.0 + D * H.y) - (D * H.z) * (D * H.z);
  return 1.0 / sqrt(det * det + 0.012);
}

vec4 tidewell(vec2 uv) {
  float t = uClock.x, beat = uClock.y, bpm = uClock.z, playing = uClock.w;
  float sound = clamp(uSound.x, 0.0, 1.0), low = uSound.y, mid = uSound.z, high = uSound.w;
  float aspect = uRes.x / max(uRes.y, 1.0);
  float amp = uWater.x * (0.75 + 0.6 * low), flow = uWater.y * (0.8 + 0.5 * mid);
  float drop = uWater.z * playing;
  float focus = uWater.w * (0.9 + 0.7 * sound);
  float disperse = uOptic.x, depthK = uOptic.y, absorb = uOptic.z, fog = uOptic.w;
  // 바닥까지 깊이: 화면 아래(가까운 바닥)는 얕고 위(먼 벽)는 깊음
  float depth = depthK * (0.65 + 0.7 * (1.0 - uv.y));
  vec3 n = 1.336 + disperse * vec3(-0.005, 0.0, 0.007);
  vec3 D = focus * depth * (1.0 - 1.0 / n) / (1.0 - 1.0 / 1.336);

  // 화소당 4점(회전 격자) — 가는 접힘의 계단을 줄임 · 기울기는 가운데 값
  vec2 p0 = (uv - 0.5) * vec2(aspect, 1.0) * 6.0;
  float pxp = 6.0 / uRes.y;
  vec3 I = vec3(0.0);
  vec2 g = vec2(0.0);
  for (int s = 0; s < 4; s++) {
    float fs = float(s);
    vec2 o = vec2(cos(fs * 1.5708 + 0.4636), sin(fs * 1.5708 + 0.4636)) * 0.35 * pxp;
    vec2 gs = vec2(0.0); vec3 Hs = vec3(0.0);
    tw_waves(p0 + o, t, amp, flow, gs, Hs);
    tw_drops(p0 + o, beat, bpm, drop, gs, Hs);
    I += tw_intensity(Hs, D) * 0.25;
    g += gs * 0.25;
  }
  vec3 Ic = I / (1.0 + 0.08 * I);                                   // 아주 밝은 접힘만 살짝 눌러 줄기는 남김

  // 굴절: 그림을 수면 기울기만큼 비틀어 읽음 — 색마다 조금씩 다르게(굴절 분산)
  float refr = uLook.z * (uFeed.y + 0.02 * high);
  vec2 ruv = uv + g * refr;
  vec2 dsp = g * refr * disperse * 0.05;
  vec3 scene = tw_lin(vec3(TW_IN0(ruv - dsp).r, TW_IN0(ruv).g, TW_IN0(ruv + dsp).b));

  // 빛: 물을 지나며 빨강부터 먹힘(Beer-Lambert) → 바닥·결정 위 커스틱 · 그림 밝기(반사율)에 곱함 + 약한 바탕 빛
  vec3 tr = exp(-absorb * depth * vec3(0.55, 0.12, 0.07));
  vec3 tint = uTint.rgb;
  float light = uTint.a * uLook.x;
  vec3 caus = Ic * tint * tr * light;
  vec3 ambient = mix(vec3(1.0), tint * tr * 1.3 + 0.15, 0.5) * 0.28;
  vec3 now = scene * (ambient + caus);
  // 물속 산란: 빛 줄기가 안개에 비침(깊이·fog에 비례 · 빛 모임 평균만큼)
  now += fog * tint * tr * light * (0.02 + 0.03 * dot(Ic, vec3(0.333))) * (0.5 + 0.5 * (1.0 - uv.y));

  // 반짝임: 빛이 가장 세게 모인 곳에서 높은 대역이 셀 때만 — 화소 무작위 문턱(박마다 바뀜)
  float peak = max(Ic.r, max(Ic.g, Ic.b));
  float glint = step(0.996 - 0.010 * high * uLook.w, tw_hash(floor(uv * uRes) + floor(beat * 4.0))) * smoothstep(4.0, 9.0, peak);
  now += glint * vec3(0.9, 0.97, 1.0) * (0.6 + 2.4 * high) * uLook.w * light;

  // 결정 가장자리(그림의 밝기 기울기) — 잔상에 쌓여 '맺힌' 자국이 됨
  vec2 px = 1.0 / uRes;
  float lx = dot(TW_IN0(uv + vec2(px.x, 0.0)).rgb - TW_IN0(uv - vec2(px.x, 0.0)).rgb, vec3(0.2126, 0.7152, 0.0722));
  float ly = dot(TW_IN0(uv + vec2(0.0, px.y)).rgb - TW_IN0(uv - vec2(0.0, px.y)).rgb, vec3(0.2126, 0.7152, 0.0722));
  float edge = smoothstep(0.04, 0.35, length(vec2(lx, ly)));
  now += edge * tint * tr * 0.05 * (0.3 + sound) * light;

  // 물속 안개(깊이): 멀수록 빛 색의 어둠으로
  now = mix(now, tint * tr * 0.012, clamp(fog * (1.0 - uv.y) * 0.8, 0.0, 0.9));

  // 잔상·피드백: 앞 장을 조금 돌리고(swirl) 안으로 끌어(zoom) 서서히 지움 — 장마다 길이(trail)가 다름, uLook.y가 곱함
  vec2 c = uv - 0.5;
  float rot = uFeed.z * (0.5 + sound);
  c = mat2(cos(rot), -sin(rot), sin(rot), cos(rot)) * c * (1.0 - uFeed.w);
  vec2 fuv = c + 0.5 + g * refr * 0.3;
  vec3 prev = TW_IN1(fuv).rgb;
  float decay = clamp(uLook.y * uFeed.x, 0.0, 0.995);
  vec3 trail = prev * decay;
  vec3 col = max(now, trail * (0.55 + 0.4 * edge)) + 0.05 * trail * (1.0 - decay);
  return vec4(clamp(col, 0.0, 32.0), 1.0);
}
"""

# 글레어(320x180): 밝은 빛만 → 두 반지름의 둥근 번짐 + 가로 빛줄기. 입력 0 = tidewell_glsl(선형 HDR · 밉맵으로 읽음)
TIDEWELL_GLARE_GLSL = r"""
uniform vec4 uGlare;
uniform vec2 uRes;
vec3 tw_bright(vec3 c, float thr) {
  float l = max(c.r, max(c.g, c.b));
  float k = max(l - thr, 0.0);
  k = k * k / (k + 0.5 * thr + 1e-4);
  return c * (k / max(l, 1e-4));
}
vec4 tidewell_glare(vec2 uv) {
  float thr = uGlare.x;
  vec2 px = 1.0 / uRes;
  vec3 a = vec3(0.0), b = vec3(0.0);
  float wa = 0.0, wb = 0.0;
  for (int i = 0; i < 24; i++) {
    float fi = float(i) + 0.5;
    float r = sqrt(fi / 24.0);
    vec2 dir = vec2(cos(fi * 2.39996), sin(fi * 2.39996)) * r;
    vec3 ca = tw_bright(TW_IN0(uv + dir * 3.0 * px).rgb, thr);
    vec3 cb = tw_bright(TW_IN0(uv + dir * 16.0 * px).rgb, thr);
    float w = exp(-r * r * 2.5);
    a += ca * w; b += cb * w; wa += w; wb += w;
  }
  vec3 bloom = a / wa * 0.6 + b / wb * 0.4;
  vec3 st = vec3(0.0);
  float ws = 0.0;
  for (int i = -10; i <= 10; i++) {
    float fi = float(i);
    float w = exp(-abs(fi) / max(uGlare.y, 0.1));
    st += tw_bright(TW_IN0(uv + vec2(fi * 2.5 * px.x, 0.0)).rgb, thr * 1.5) * w;
    ws += w;
  }
  return vec4(bloom, 1.0) + vec4(st / ws * vec3(0.7, 0.85, 1.0), 0.0) * uGlare.z;
}
"""

# 마무리(1280x720): 입력 0 = tidewell_glsl(선형 HDR), 1 = glare. 결과는 sRGB(앱 화면·PoST가 그대로 씀)
TIDEWELL_GRADE_GLSL = r"""
uniform vec4 uTone;
uniform vec4 uLift;
uniform vec4 uGain;
uniform vec4 uFx;
uniform vec4 uMisc;
uniform vec4 uShaft;
uniform vec2 uRes;
float tg_hash(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
// ACES 맞춤(Stephen Hill — RRT+ODT 근사)
vec3 tg_aces(vec3 c) {
  const mat3 A = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 B = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  c = A * c;
  vec3 a = c * (c + 0.0245786) - 0.000090537;
  vec3 b = c * (0.983729 * c + 0.4329510) + 0.238081;
  return clamp(B * (a / b), 0.0, 1.0);
}
vec3 tg_glare(vec2 uv) {
  vec2 q = 1.0 / (uRes * 0.25);
  vec3 s = TW_IN1(uv).rgb * 4.0;
  s += (TW_IN1(uv + vec2(q.x, 0.0)).rgb + TW_IN1(uv - vec2(q.x, 0.0)).rgb + TW_IN1(uv + vec2(0.0, q.y)).rgb + TW_IN1(uv - vec2(0.0, q.y)).rgb) * 2.0;
  s += TW_IN1(uv + q).rgb + TW_IN1(uv - q).rgb + TW_IN1(uv + vec2(q.x, -q.y)).rgb + TW_IN1(uv + vec2(-q.x, q.y)).rgb;
  return s / 16.0;
}
// 렌즈 먼지: 크고 흐린 얼룩 + 작은 티끌(칸마다 무작위) — 빛이 셀 때만 보임
float tg_dirt(vec2 uv, float aspect) {
  float m = 0.0;
  vec2 p = uv * vec2(aspect, 1.0);
  for (int l = 0; l < 2; l++) {
    float sc = l == 0 ? 5.0 : 17.0;
    vec2 q = p * sc;
    vec2 id = floor(q);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 cid = id + vec2(float(x), float(y));
      float h = tg_hash(cid + float(l) * 31.7);
      if (h < (l == 0 ? 0.55 : 0.35)) continue;
      vec2 cpos = cid + vec2(tg_hash(cid + 7.1), tg_hash(cid + 3.3));
      float r = (l == 0 ? 0.45 : 0.18) * (0.4 + 0.6 * tg_hash(cid + 1.9));
      float d = length(q - cpos);
      m += smoothstep(r, r * 0.25, d) * (l == 0 ? 0.35 : 0.6) * (0.5 + 0.5 * h);
    }
  }
  return m;
}
vec4 tidewell_grade(vec2 uv) {
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 d = uv - 0.5;
  // 색수차: 가장자리로 갈수록 빨강은 밖으로, 파랑은 안으로
  float ca = uFx.z * 0.006 * (0.3 + 4.0 * dot(d, d));
  vec3 col = vec3(TW_IN0(uv - d * ca).r, TW_IN0(uv).g, TW_IN0(uv + d * ca).b);
  vec3 gl = tg_glare(uv);
  col += gl * uLift.w;
  // 빛살: 수면(화면 위 바깥)의 빛이 물속 안개를 지나 내려옴 — 글레어를 빛 근원 쪽으로 모아 읽음
  vec2 src = vec2(0.5 + 0.18 * sin(uMisc.x * 0.043), 1.25);
  vec2 step_ = (src - uv) / 18.0;
  vec3 sh = vec3(0.0);
  float wsh = 1.0;
  for (int i = 0; i < 18; i++) {
    sh += TW_IN1(uv + step_ * float(i)).rgb * wsh;
    wsh *= 0.93;
  }
  col += sh / 9.0 * uFx.x * uShaft.rgb;
  // 렌즈 먼지: 빛 번짐에 곱해 보임
  col += gl * tg_dirt(uv, aspect) * uFx.y * 2.0;
  // 노출 · 화이트 밸런스(따뜻함 ±)
  col *= exp2(uTone.x);
  col *= vec3(1.0 + 0.12 * uTone.y, 1.0, 1.0 - 0.12 * uTone.y);
  col = tg_aces(col);
  col = pow(col, vec3(1.0 / 2.2));                                  // sRGB 근사
  // 들어올림·이득 · 채도 · 대비(가운데 0.45 기준)
  col = col * uGain.rgb + uLift.rgb * (1.0 - col);
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, uTone.z);
  col = clamp((col - 0.45) * uTone.w + 0.45, 0.0, 1.0);
  // 비네트(광학 — 가장자리로 갈수록 cos^4처럼)
  float r = length(d * vec2(aspect, 1.0));
  col *= mix(1.0, smoothstep(1.25, 0.15, r), uMisc.y);
  // 필름 입자: 두 무작위 합(가우스에 가까움) · 중간 밝기에서 가장 셈 · 매 장 바뀜 · 1.4화소 알갱이
  vec2 gp = floor(uv * uRes / 1.4);
  float f = floor(uMisc.z);
  float nz = tg_hash(gp + f * 1.618) + tg_hash(gp * 1.37 + f * 2.718) - 1.0;
  l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col += nz * uFx.w * 0.085 * (0.35 + 0.65 * (1.0 - abs(l * 2.0 - 1.0)));
  return vec4(clamp(col, 0.0, 1.0), 1.0);
}
"""

# TD GLSL TOP 겉(TD가 #version·sTD2DInputs·vUV·TDOutputSwizzle을 줌)
def td_wrapper(core, entry, inputs):
    lines = ['// ART-TIDEWELL-01 — 이 글은 build_tidewell_td.py가 넣음(정본은 그 파일). 여기서 고치면 TD 안에서 바로 바뀜.']
    for i in range(inputs):
        lines.append('#define TW_IN%d(uv) texture(sTD2DInputs[%d], (uv))' % (i, i))
    lines.append('out vec4 fragColor;')
    lines.append(core)
    lines.append('void main() {\n  fragColor = TDOutputSwizzle(%s(vUV.st));\n}\n' % entry)
    return '\n'.join(lines)


TD_GLSL_WRAPPER = td_wrapper(TIDEWELL_GLSL, 'tidewell', 2)
TD_GLARE_WRAPPER = td_wrapper(TIDEWELL_GLARE_GLSL, 'tidewell_glare', 1)
TD_GRADE_WRAPPER = td_wrapper(TIDEWELL_GRADE_GLSL, 'tidewell_grade', 2)

ASSUMPTIONS = [
    'GLSL TOP 값 칸: Derivative 문서(2026-11-22 확인)의 Vectors 순서열 seq.vec.numBlocks · vec<i>name · vec<i>valuex..w — 없으면 옛 이름 uniname<i>/value<i>x로(이 TD가 어느 쪽인지는 skipped에 남음)',
    'GLSL TOP pixeldat · outputresolution/resolutionw/resolutionh · format rgba16float · inputfiltertype mipmap(글레어가 큰 그림을 작게 읽을 때) · Feedback TOP par.top · Select TOP par.top',
    'Audio Device In CHOP 기본 장치 · Audio Spectrum CHOP 출력의 샘플 = 주파수 칸(낮은→높은), 앞 1/8 = 낮은 · 다음 3/8 = 중간 · 뒤 1/2 = 높은',
    'TOP.numpyArray(delayed=True)는 앞 프레임 그림(H×W×4 float) · CHOP.numpyArray()는 (채널, 샘플)',
    'Execute DAT 글의 onFrameEnd(frame) · par.frameend',
    'COMP.loadTox(경로)는 이 COMP 안에 불러온 COMP를 돌려줌 · PoST는 입력 1(In TOP)·출력 1(Out TOP)인 TOP 필터 COMP(화면 사진: 페이지 LvL·Lut Controls·Curves·BG·Mono·AAI)',
    'PoST LUT: README "LUTs 폴더를 프로젝트 폴더에 두면 tox가 찾음"(v0.8) → LUT 고르기는 이름에 lut이 든 페이지의 메뉴(파일 이름 목록) 또는 파일 칸으로 보고 그 목록에서 찾음 — 못 찾으면 post_lut에 적고 건너뜀',
    '물결 시계: 월드가 멈추면 idle 빠르기로 흐름(장 모습은 월드 박을 따름 — 되감기·건너뛰기 때 물결 모양 자체는 같은 자리로 돌아가지 않음)',
]

skipped = []


def setp(node, name, value=None, expr=None):
    """파라미터 하나 — 이 TD에 없는 이름은 건너뛰고 적음(멈추지 않음). touchdesigner_setup.py의 setp와 같은 규칙."""
    par = getattr(node.par, name, None) if node is not None else None
    if par is None:
        skipped.append((node.name if node is not None else '?') + '.' + name)
        return False
    if expr is not None:
        par.expr = expr
    else:
        par.val = value
    return True


def set_uniforms(glsl, uniforms):
    """GLSL TOP 값 칸(vec4) 여러 개: 문서의 Vectors 순서열(vec<i>name · vec<i>valuex..w) — 없으면 옛 이름(uniname<i> · value<i>x)."""
    try:
        glsl.seq.vec.numBlocks = max(len(uniforms), 1)
    except Exception:
        pass
    for i, (uname, exprs) in enumerate(uniforms):
        if getattr(glsl.par, 'vec%dname' % i, None) is not None:
            setp(glsl, 'vec%dname' % i, uname)
            fmt = 'vec%dvalue%s'
        else:
            setp(glsl, 'uniname%d' % i, uname)
            fmt = 'value%d%s'
        for axis, e in zip('xyzw', exprs):
            setp(glsl, fmt % (i, axis), expr=e)


def place(node, x, y):
    node.nodeX, node.nodeY = x, y
    return node


old = op('/tidewell')
kept_before = None
if old is not None:
    if not TIDEWELL_REPLACE:
        raise RuntimeError('/tidewell already exists — set TIDEWELL_REPLACE = True first to rebuild it (the old one is destroyed).')
    kept_before = old.fetch('out_picture_before', None)  # 다시 지어도 '조수정 앞의 입력'은 처음 것 그대로(되돌리기용)
    old.destroy()

probe = op('/cw_probe')
missing = []
notes = []
if probe is None:
    missing.append('/cw_probe (touchdesigner_setup.py) — no app signals, world clock, Blender picture or app output')

tw = op('/').create(baseCOMP, 'tidewell')


def probe_chan(name, default):
    """/cw_probe의 앱 신호 CHOP 하나를 읽는 식(없으면 고정값)."""
    if probe is not None and probe.op(name) is not None:
        return "op('/cw_probe/%s')['%s']" % (name, name)
    missing.append('/cw_probe/' + name)
    return repr(float(default))


# ---- 입력: 앱에서 오는 Blender 그림(없으면 앱 결과 그림) ----
picture_in = place(tw.create(selectTOP, 'picture_in'), -800, 200)
source = None
for name in ('from_blender', 'from_app'):
    if probe is not None and probe.op(name) is not None:
        source = probe.op(name)
        break
if source is not None:
    setp(picture_in, 'top', source.path)
else:
    missing.append('/cw_probe/from_blender and /cw_probe/from_app (picture_in stays black)')
setp(picture_in, 'outputresolution', 'custom')
setp(picture_in, 'resolutionw', SIZE[0])
setp(picture_in, 'resolutionh', SIZE[1])

# ---- 오디오 분석: 장치 → 스펙트럼 → 대역 셋(매 프레임 파이썬) ----
audio_in = place(tw.create(audiodeviceinCHOP, 'audio_in'), -800, -100)
spectrum = place(tw.create(audiospectrumCHOP, 'spectrum'), -600, -100)
spectrum.inputConnectors[0].connect(audio_in)
bands = {}
for i, name in enumerate(('low', 'mid', 'high')):
    c = place(tw.create(constantCHOP, 'band_' + name), -400, -60 - i * 80)
    c.par.name0 = name
    c.par.value0 = 0.0
    bands[name] = c
chapter = place(tw.create(constantCHOP, 'chapter'), -400, -320)
chapter.par.name0 = 'chapter'
chapter.par.value0 = 0.0
water_clock = place(tw.create(constantCHOP, 'water_clock'), -400, -380)
water_clock.par.name0 = 'water'
water_clock.par.value0 = 0.0

# ---- 사람이 직접 돌리는 값(작품의 손잡이 — 장별 값에 곱함) ----
LOOK = (('caustic', 1.0), ('trail', 1.0), ('refract', 1.0), ('sparkle', 1.0), ('idle', 0.35))
look = {}
for i, (name, start) in enumerate(LOOK):
    c = place(tw.create(constantCHOP, 'look_' + name), -400, -460 - i * 80)
    c.par.name0 = name
    c.par.value0 = start
    look[name] = c

# ---- 장별 모습 표(사람이 고치는 곳) + 지금 값(셰이더가 읽는 곳) ----
chapter_looks = place(tw.create(tableDAT, 'chapter_looks'), -600, 500)
chapter_looks.clear()
chapter_looks.appendRow(list(CHAPTER_COLUMNS))
for row in CHAPTER_LOOKS:
    chapter_looks.appendRow(list(row))
look_now = place(tw.create(tableDAT, 'look_now'), -400, 500)
look_now.clear()
look_now.appendRow(['name', 'value'])
def look_table():
    """CHAPTER_LOOKS → look_rows와 같은 모양(수는 float)."""
    return [{k: (float(v) if isinstance(v, (int, float)) else v) for k, v in zip(CHAPTER_COLUMNS, r)} for r in CHAPTER_LOOKS]


_start = look_at(look_table(), 0.0)
for k in CHAPTER_COLUMNS:
    if k in ('name', 'bar', 'blend', 'lut'):
        continue
    look_now.appendRow([k, _start.get(k, 0.0)])
look_now.appendRow(['lut', _start.get('lut', '')])


def now_expr(name, scale=None):
    e = "float(op('look_now')['%s', 'value'].val)" % name
    return e if scale is None else '%s * %s' % (e, scale)


def knob(name):
    return "op('look_%s')['%s']" % (name, name)


# ---- 커스틱 GLSL + 피드백 고리 ----
shader = place(tw.create(textDAT, 'shader'), -200, 400)
shader.text = TD_GLSL_WRAPPER
glsl = place(tw.create(glslTOP, 'tidewell_glsl'), 0, 200)
trail_fb = place(tw.create(feedbackTOP, 'trail_fb'), -200, 100)
trail_fb.inputConnectors[0].connect(picture_in)  # 첫 장(되먹임이 아직 없을 때)은 그림 그대로
setp(trail_fb, 'top', glsl.path)
glsl.inputConnectors[0].connect(picture_in)
# 진짜 TD(PC 11-22): outputConnectors[0].connect(glsl)은 '다음 빈 입력'이 아니라 입력 0을 바꿔 끼워 셰이더가 TW_IN1에서
# "array index out of range '1'"로 컴파일 실패 → 입력 0 다음에 입력 1을 이름으로 직접 잇는다(진짜 TD에서 확인한 순서).
glsl.inputConnectors[1].connect(trail_fb)
setp(glsl, 'pixeldat', shader.path)
setp(glsl, 'outputresolution', 'custom')
setp(glsl, 'resolutionw', SIZE[0])
setp(glsl, 'resolutionh', SIZE[1])
setp(glsl, 'format', 'rgba16float')
UNIFORMS = (
    ('uClock', ("op('water_clock')['water']", probe_chan('world_beat', 0), probe_chan('world_bpm', 72), probe_chan('world_playing', 0))),
    ('uSound', ("min(1, %s / 20)" % probe_chan('sound', 0), "op('band_low')['low']", "op('band_mid')['mid']", "op('band_high')['high']")),
    ('uLook', tuple(knob(n) for n in ('caustic', 'trail', 'refract', 'sparkle'))),
    ('uRes', ('me.width', 'me.height')),
    ('uWater', tuple(now_expr(n) for n in ('amp', 'flow', 'drop', 'focus'))),
    ('uOptic', tuple(now_expr(n) for n in ('disperse', 'depth', 'absorb', 'fog'))),
    ('uTint', tuple(now_expr(n) for n in ('tint_r', 'tint_g', 'tint_b', 'light'))),
    ('uFeed', tuple(now_expr(n) for n in ('trail', 'refract', 'swirl', 'zoom'))),
)
set_uniforms(glsl, UNIFORMS)

# ---- 글레어(작은 그림) · 마무리 ----
glare_shader = place(tw.create(textDAT, 'glare_shader'), 0, 400)
glare_shader.text = TD_GLARE_WRAPPER
glare = place(tw.create(glslTOP, 'glare'), 200, 60)
glare.inputConnectors[0].connect(glsl)
setp(glare, 'pixeldat', glare_shader.path)
setp(glare, 'outputresolution', 'custom')
setp(glare, 'resolutionw', GLARE_SIZE[0])
setp(glare, 'resolutionh', GLARE_SIZE[1])
setp(glare, 'format', 'rgba16float')
setp(glare, 'inputfiltertype', 'mipmap')
set_uniforms(glare, (
    ('uGlare', ('0.9', now_expr('streak', '8 + 2'), now_expr('streak'), '0')),
    ('uRes', ('me.width', 'me.height')),
))

grade_shader = place(tw.create(textDAT, 'grade_shader'), 200, 400)
grade_shader.text = TD_GRADE_WRAPPER
grade = place(tw.create(glslTOP, 'grade'), 400, 200)
grade.inputConnectors[0].connect(glsl)
grade.inputConnectors[1].connect(glare)
setp(grade, 'pixeldat', grade_shader.path)
setp(grade, 'outputresolution', 'custom')
setp(grade, 'resolutionw', SIZE[0])
setp(grade, 'resolutionh', SIZE[1])
setp(grade, 'format', 'rgba8fixed')
set_uniforms(grade, (
    ('uTone', tuple(now_expr(n) for n in ('exposure', 'temp', 'sat', 'contrast'))),
    ('uLift', tuple(now_expr(n) for n in ('lift_r', 'lift_g', 'lift_b', 'bloom'))),
    ('uGain', tuple(now_expr(n) for n in ('gain_r', 'gain_g', 'gain_b', 'streak'))),
    ('uFx', tuple(now_expr(n) for n in ('shafts', 'dirt', 'aberration', 'grain'))),
    ('uMisc', ("op('water_clock')['water']", now_expr('vignette'), 'absTime.frame', '0')),
    ('uShaft', (now_expr('tint_r'), now_expr('tint_g'), now_expr('tint_b'), '1')),
    ('uRes', ('me.width', 'me.height')),
))

# ---- PoST(사용자 팔레트 · ART-TOOLS-01) ← grade ----


def post_candidates():
    if TIDEWELL_POST_TOX:
        yield TIDEWELL_POST_TOX
    a = globals().get('app')
    pal = getattr(a, 'userPaletteFolder', None) if a is not None else None
    if pal:
        yield os.path.join(str(pal), 'PoST', 'PoST.tox')
    yield os.path.expanduser(os.path.join('~', 'Documents', 'Derivative', 'Palette', 'PoST', 'PoST.tox'))
    home = os.environ.get('USERPROFILE')
    if home:
        yield os.path.join(home, 'OneDrive', 'Documents', 'Derivative', 'Palette', 'PoST', 'PoST.tox')


post = None
post_path = None
last = grade
if TIDEWELL_POST:
    post_path = next((p for p in post_candidates() if os.path.isfile(p)), None)
    if post_path is None:
        notes.append('PoST palette not found (Documents/Derivative/Palette/PoST/PoST.tox) — grade goes straight to out')
    else:
        try:
            post = tw.loadTox(post_path)
            post.name = 'post'
            place(post, 600, 200)
        except Exception as e:  # 못 불러와도 멈추지 않음
            notes.append('PoST could not be loaded from %s (%s) — grade goes straight to out' % (post_path, e))
            post = None
if post is not None:
    try:
        post.inputConnectors[0].connect(grade)
        last = post
    except Exception as e:
        notes.append('PoST has no input to wire (%s) — grade goes straight to out' % e)
        post = None
post_pars = place(tw.create(tableDAT, 'post_pars'), 600, 400)
post_pars.clear()
post_pars.appendRow(['page', 'name', 'label', 'style', 'value', 'menu'])
post_lut = {}
if post is not None:
    for p in getattr(post, 'customPars', []):
        page = getattr(getattr(p, 'page', None), 'name', '')
        style = str(getattr(p, 'style', ''))
        menu = list(getattr(p, 'menuNames', []) or [])
        try:
            value = p.eval()
        except Exception:
            value = ''
        post_pars.appendRow([page, p.name, getattr(p, 'label', ''), style, value, len(menu)])
        on_lut_page = 'lut' in str(page).lower() or 'lut' in p.name.lower()
        if not on_lut_page:
            continue
        if style in ('Menu', 'StrMenu') and menu and 'pick' not in post_lut and any('cube' in m.lower() or len(menu) > 4 for m in menu):
            post_lut['pick'] = p.name
            post_lut['kind'] = 'menu'
        elif style == 'File' and 'pick' not in post_lut:
            post_lut['pick'] = p.name
            post_lut['kind'] = 'file'
        elif style == 'Float' and 'mix' not in post_lut and any(w in (p.name + ' ' + str(getattr(p, 'label', ''))).lower() for w in ('mix', 'opacity', 'strength', 'amount', 'blend')):
            post_lut['mix'] = p.name
    post_lut['dir'] = os.path.join(os.path.dirname(post_path), 'LUTs')
    if 'pick' not in post_lut:
        notes.append('PoST loaded, but no LUT parameter was recognised — see /tidewell/post_pars; chapter LUTs are skipped')
tw.store('post_lut', post_lut)
tw.store('post_path', post_path)

# ---- RayTK(사용자 팔레트 · TIDE-SKILLS-01 · renat-tools '먼저 확인') — 없으면 그대로 ----
def raytk_candidates():
    if TIDEWELL_RAYTK_TOX:
        yield TIDEWELL_RAYTK_TOX
    roots = []
    a = globals().get('app')
    pal = getattr(a, 'userPaletteFolder', None) if a is not None else None
    if pal:
        roots.append(str(pal))
    roots.append(os.path.expanduser(os.path.join('~', 'Documents', 'Derivative', 'Palette')))
    home = os.environ.get('USERPROFILE')
    if home:
        roots.append(os.path.join(home, 'OneDrive', 'Documents', 'Derivative', 'Palette'))
    for r in roots:
        for sub in ('', 'RayTK', 'raytk'):
            d = os.path.join(r, sub) if sub else r
            try:
                names = sorted(os.listdir(d))
            except Exception:
                continue
            for n in names:  # RayTK-0.46.tox · raytk-0.46.tox · raytk.tox (짐작한 한 이름이 아니라 폴더에서 찾음)
                if n.lower().startswith('raytk') and n.lower().endswith('.tox'):
                    yield os.path.join(d, n)


def out_of(o):
    """TD-COMP-OUT-01(PC 11-23 진짜 TD): COMP(PoST 등)를 다음 TOP 입력에 이을 때는 COMP 자체가 아니라 첫 출력 단자로 —
    inputConnectors[i].connect(baseCOMP)는 진짜 TD에서 'Invalid number or type of arguments'(가짜 TD는 받아 줘서 못 잡음)."""
    try:
        if getattr(o, 'isCOMP', False) and len(o.outputConnectors):
            return o.outputConnectors[0]
    except Exception:
        pass
    return o

RAYTK_ROPS = ('boxFrameSdf', 'raymarchRender3D')  # 이름 근거: t3kt.github.io/raytk Getting Started(예: boxFrameSdf → raymarchRender3D → 첫 출력에 Null TOP)
raytk_info = {'used': False}
raytk_out = None
if TIDEWELL_RAYTK:
    rpath = next((p for p in raytk_candidates() if os.path.isfile(p)), None)
    if rpath is None:
        raytk_info['note'] = 'RayTK palette not found (Palette/RayTK-*.tox) — no RayTK trial (nothing else changes)'  # 없는 것은 문제가 아님: Textport 조용히
    else:
        raytk_info['path'] = rpath
        try:
            kit = tw.loadTox(rpath)
            kit.name = 'raytk'
            place(kit, 600, -300)
        except Exception as e:
            kit = None
            notes.append('RayTK could not be loaded from %s (%s) — no RayTK trial' % (rpath, e))
        masters = {}
        if kit is not None:
            for nm in RAYTK_ROPS:  # 툴킷 안 연산자 원본을 이름으로 찾음(경로를 짐작하지 않음) — COMP.findChildren(name=…)
                try:
                    hits = kit.findChildren(name=nm)
                except Exception:
                    hits = []
                if hits:
                    masters[nm] = hits[0]
            raytk_info['found'] = sorted(masters)
            if len(masters) < len(RAYTK_ROPS):
                notes.append('RayTK loaded, but operators %s were not found inside it — trial skipped (see raytk_info)'
                             % ', '.join(n for n in RAYTK_ROPS if n not in masters))
        if len(masters) == len(RAYTK_ROPS):
            trial = place(tw.create(baseCOMP, 'raytk_trial'), 800, -300)
            try:
                sdf = trial.copy(masters['boxFrameSdf'], name='frame_sdf')  # 공식 COMP.copy(OP, name=…) — 팔레트(alt+r)가 하는 일과 같은 복사
                ren = trial.copy(masters['raymarchRender3D'], name='render')
                ren.inputConnectors[0].connect(out_of(sdf))
                rpars = place(tw.create(tableDAT, 'raytk_pars'), 1000, -300)
                rpars.clear()
                rpars.appendRow(['op', 'page', 'name', 'label', 'style', 'value'])
                for o in (sdf, ren):
                    for q in getattr(o, 'customPars', []):
                        try:
                            v = q.eval()
                        except Exception:
                            v = ''
                        rpars.appendRow([o.name, getattr(getattr(q, 'page', None), 'name', ''), q.name, getattr(q, 'label', ''), str(getattr(q, 'style', '')), v])
                rout = trial.create(nullTOP, 'raytk_out')
                rout.inputConnectors[0].connect(out_of(ren))
                raytk_out = rout
                raytk_info['used'] = True
            except Exception as e:
                notes.append('RayTK trial could not be built (%s) — main picture unchanged' % e)
                raytk_out = None
if raytk_out is not None and TIDEWELL_RAYTK_MIX > 0:
    # 사람이 켤 때만: RayTK 그림을 밝기(Level opacity)만큼 더함 — 같은 망 안(/tidewell)에서 Select TOP으로 받아 이음
    rsel = place(tw.create(selectTOP, 'raytk_in'), 700, 60)
    setp(rsel, 'top', raytk_out.path)
    rlev = place(tw.create(levelTOP, 'raytk_level'), 800, 60)
    rlev.inputConnectors[0].connect(rsel)
    setp(rlev, 'opacity', TIDEWELL_RAYTK_MIX)
    rmix = place(tw.create(compositeTOP, 'raytk_mix'), 900, 200)
    rmix.inputConnectors[0].connect(out_of(last))
    rmix.inputConnectors[1].connect(rlev)
    setp(rmix, 'operand', 'add')
    last = rmix
    raytk_info['mix'] = TIDEWELL_RAYTK_MIX
tw.store('raytk_info', raytk_info)

out = place(tw.create(nullTOP, 'out'), 800, 200)
out.inputConnectors[0].connect(out_of(last))
probe_small = place(tw.create(resolutionTOP, 'probe_small'), 1000, 60)
probe_small.inputConnectors[0].connect(out)
setp(probe_small, 'outputresolution', 'custom')
setp(probe_small, 'resolutionw', 32)
setp(probe_small, 'resolutionh', 18)
back_values = place(tw.create(tableDAT, 'back_values'), 1000, -100)

# ---- 매 프레임: 장별 모습 섞기 · 물결 시계 · 대역·장 갱신 · PoST LUT · TD → 앱 되돌림 값 ----
frame = place(tw.create(executeDAT, 'frame'), 1200, 60)
frame.text = '''# ART-TIDEWELL-01 · TD-LOOK-01 · TD-BACK-01: 매 프레임 월드 박 → 장별 모습 표(chapter_looks)를 섞어 look_now에 · 물결 시계 · 대역 에너지 ·
# 장이 바뀌면 PoST LUT · TD가 계산한 값을 앱으로(/cw/td/<이름>, OSC 한 수, 127.0.0.1:@PORT@).
# 보내는 이름 규칙(앱과 같음): 소문자로 시작, 소문자·숫자·_ 32자까지. 값은 유한한 수. 30번/초까지, 바뀌었거나 0.5초 지났을 때만.
import math, os, socket, struct, time
PORT = @PORT@
NAME_OK = set("abcdefghijklmnopqrstuvwxyz0123456789_")
_sock = None
_prev = None
_last = {}
_next = 0.0
_tick = None
_lut = None
_now = {}
@LOOK_CODE@

def osc_float(address, value):
    def pad(s):
        b = s.encode("ascii") + b"\\0"
        return b + b"\\0" * ((4 - len(b) % 4) % 4)
    return pad(address) + pad(",f") + struct.pack(">f", float(value))

def valid_name(name):
    return isinstance(name, str) and 1 <= len(name) <= 32 and name[0].isalpha() and name[0].islower() and set(name) <= NAME_OK

def send_back(values, port=None):
    """values: {이름: 수} → 이름마다 /cw/td/<이름> 한 통. 보낸 이름 목록을 돌려줌(규칙에 안 맞는 것은 보내지 않음)."""
    global _sock
    if _sock is None:
        _sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sent = []
    for name, value in values.items():
        if not valid_name(name) or isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or abs(value) > 1e6:
            continue
        _sock.sendto(osc_float("/cw/td/" + name, value), ("127.0.0.1", port or PORT))
        sent.append(name)
    return sent

def chapter_of(beat):
    rows = look_rows(parent().op("chapter_looks"))
    return int(look_at(rows, beat / 4.0).get("chapter", 0)) if rows else 0

def band_energy(spec):
    """스펙트럼(채널 × 칸) → 낮은·중간·높은 0..1(ASSUMPTION: 칸은 낮은→높은 주파수)."""
    try:
        import numpy
        a = numpy.abs(spec.numpyArray())
    except Exception:
        return None
    if a.size == 0 or a.shape[-1] < 8:
        return None
    m = a.mean(axis=0)
    n = m.shape[0]
    e = [float(m[: n // 8].mean()), float(m[n // 8 : n // 2].mean()), float(m[n // 2 :].mean())]
    return [min(1.0, math.sqrt(x) * 4.0) for x in e]

def picture_values(top):
    """작은 그림(32x18) → 밝기 · 움직임(앞 장과의 평균 차) · 커스틱(밝은 화소 비율)."""
    global _prev
    try:
        import numpy
        a = top.numpyArray(delayed=True)
    except Exception:
        return {}
    if a is None or a.size == 0:
        return {}
    luma = a[..., 0] * 0.2126 + a[..., 1] * 0.7152 + a[..., 2] * 0.0722
    motion = float(numpy.abs(luma - _prev).mean()) * 8.0 if _prev is not None and _prev.shape == luma.shape else 0.0
    _prev = luma.copy()
    return {"brightness": float(luma.mean()), "motion": min(1.0, motion), "caustic": float((luma > 0.6).mean())}

def chan(path, name, default=0.0):
    o = op(path)
    c = o.chan(name) if o is not None else None
    return float(c.eval()) if c is not None else default

def apply_lut(here, name):
    """PoST의 LUT를 장의 lut 칸으로(이름에서 확장자 빼고, 대소문자 무시). 무엇을 했는지 here.store('lut_applied')에."""
    post = here.op("post")
    info = here.fetch("post_lut", {}) or {}
    if post is None or not info.get("pick") or not name:
        here.store("lut_applied", "skipped (no PoST LUT parameter)" if name else "none")
        return False
    want = name.lower()
    par = getattr(post.par, info["pick"], None)
    if par is None:
        here.store("lut_applied", "skipped (parameter gone)")
        return False
    if info.get("kind") == "menu":
        names = list(par.menuNames or [])
        labels = list(getattr(par, "menuLabels", []) or names)
        for n, l in zip(names, labels):
            if os.path.splitext(str(n))[0].lower() == want or os.path.splitext(str(l))[0].lower() == want:
                par.val = n
                here.store("lut_applied", str(n))
                return True
        here.store("lut_applied", "not in PoST menu: " + name)
        return False
    folder = info.get("dir", "")
    try:
        files = os.listdir(folder)
    except Exception:
        files = []
    for f in files:
        if os.path.splitext(f)[0].lower() == want:
            par.val = os.path.join(folder, f)
            here.store("lut_applied", f)
            return True
    here.store("lut_applied", "not in " + folder + ": " + name)
    return False

def update_look(here, beat):
    """월드 박 → 표 섞기 → look_now(바뀐 것이 있을 때만 다시 씀). 지금 값 dict를 돌려줌."""
    global _now, _lut
    rows = look_rows(here.op("chapter_looks"))
    now = look_at(rows, beat / 4.0)
    if not now:
        return now
    if any(k not in _now or (isinstance(v, float) and abs(_now[k] - v) > 1e-5) or (not isinstance(v, float) and _now[k] != v) for k, v in now.items()):
        t = here.op("look_now")
        t.clear()
        t.appendRow(["name", "value"])
        for k in sorted(now):
            t.appendRow([k, now[k]])
        _now = dict(now)
    if now.get("lut", "") != _lut:
        _lut = now.get("lut", "")
        apply_lut(here, _lut)
        lut_mix = (here.fetch("post_lut", {}) or {}).get("mix")
        post = here.op("post")
        if lut_mix and post is not None and getattr(post.par, lut_mix, None) is not None:
            getattr(post.par, lut_mix).val = float(now.get("lut_mix", 1.0))
    return now

def onFrameEnd(frame):
    global _next, _tick
    here = parent()
    beat = chan("/cw_probe/world_beat", "world_beat")
    playing = chan("/cw_probe/world_playing", "world_playing") > 0.5
    now_t = time.monotonic()
    dt = 0.0 if _tick is None else min(0.25, max(0.0, now_t - _tick))
    _tick = now_t
    idle = here.op("look_idle")
    speed = 1.0 if playing else (float(idle.par.value0.eval()) if idle is not None else 0.0)
    wc = here.op("water_clock")
    wc.par.value0 = float(wc.par.value0.eval()) + dt * speed
    now = update_look(here, beat)
    ch = int(now.get("chapter", 0)) if now else 0
    here.op("chapter").par.value0 = ch
    e = band_energy(here.op("spectrum"))
    if e is None:  # 들을 장치가 없음: 앱 소리 지수(sound 0..20)로 대신(그렇다고 표시)
        s = chan("/cw_probe/sound", "sound") / 20.0
        e = [min(1.0, s), min(1.0, s * 0.7), min(1.0, s * 0.4)]
        here.store("bands_from", "app sound (no audio device)")
    else:
        here.store("bands_from", "audio_in")
    for name, v in zip(("low", "mid", "high"), e):
        c = here.op("band_" + name)
        c.par.value0 = c.par.value0.eval() * 0.7 + v * 0.3  # 짧은 평활(깜빡임 줄임)
    now_t = time.monotonic()
    if now_t < _next:
        return
    _next = now_t + 1.0 / 30.0
    values = picture_values(here.op("probe_small"))
    for name in ("low", "mid", "high"):
        values[name] = float(here.op("band_" + name).par.value0.eval())
    values["chapter"] = float(ch)
    due = {k: v for k, v in values.items() if k not in _last or abs(_last[k][0] - v) > 1e-4 or now_t - _last[k][1] > 0.5}
    for k in send_back(due):
        _last[k] = (due[k], now_t)
    table = here.op("back_values")
    table.clear()
    table.appendRow(["name", "value"])
    for k in sorted(values):
        table.appendRow([k, round(values[k], 4)])
'''.replace('@PORT@', str(TIDEWELL_PORT)).replace('@LOOK_CODE@', LOOK_CODE)
setp(frame, 'frameend', True)
setp(frame, 'active', True)

# ---- 앱 결과 화면으로: /cw_probe/out_picture의 입력을 /tidewell/out으로(앞 입력은 적어 둠 — 되돌리기용) ----
# 진짜 TD(PC 11-22): 다른 망(/tidewell → /cw_probe) 사이에는 선을 이을 수 없어 out_picture가 "Not enough sources"였음 →
# /cw_probe 안에 Select TOP 'tidewell_in'(top = /tidewell/out)을 두고 같은 망 안에서 잇는다.
out_picture = probe.op('out_picture') if probe is not None else None
if out_picture is not None:
    pick = probe.op('tidewell_in') or probe.create(selectTOP, 'tidewell_in')
    pick.par.top = out.path
    before = kept_before if kept_before is not None else [i.path for i in out_picture.inputs if i.path != pick.path]
    tw.store('out_picture_before', before)
    out_picture.inputConnectors[0].connect(pick)
else:
    missing.append('/cw_probe/out_picture (the app will not show Tidewell)')

restore = place(tw.create(textDAT, 'unwire'), 1200, -300)
restore.text = '''# /cw_probe/out_picture를 Tidewell 앞의 입력으로 되돌림: op('/tidewell/unwire').run()
before = op('/tidewell').fetch('out_picture_before', [])
dst = op('/cw_probe/out_picture')
if dst is not None and before and op(before[0]) is not None:
    dst.inputConnectors[0].connect(op(before[0]))
'''

tw.store('missing', missing)
tw.store('skipped', skipped)
tw.store('notes', notes)
if skipped:
    print('Tidewell: skipped parameters this TouchDesigner does not have: ' + ', '.join(skipped))
if missing:
    print('Tidewell: built without: ' + '; '.join(missing))
for n in notes:
    print('Tidewell: ' + n)
print('Tidewell: /tidewell ready · caustics + glare + grade%s%s · chapter looks in /tidewell/chapter_looks · TD -> app values on 127.0.0.1:%d (/cw/td/<name>)'
      % (' + PoST' if post is not None else '', (' + RayTK trial (mix %.2f)' % TIDEWELL_RAYTK_MIX) if raytk_info.get('used') else '', TIDEWELL_PORT))
