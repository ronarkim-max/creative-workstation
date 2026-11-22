"""ART-TIDEWELL-01 「조수정(潮水晶) — Tidewell」 TouchDesigner 네트워크 빌드 글.

어떻게 돌리나(둘 다 같은 글 하나):
  - TD Textport:  exec(open(r'<저장소>/integrations/artworks/tidewell/td/build_tidewell_td.py', encoding='utf-8').read())
  - 앱의 TD MCP(execute_code): 이 파일 전체를 코드로 보냄(__file__ 없이도 돎 — 셰이더 글은 이 파일 안에 있음).
먼저 integrations/touchdesigner_setup.py로 /cw_probe가 있어야 한다(앱 신호·월드 시계·Blender 그림 받기·앱으로 그림 보내기).
/cw_probe가 없으면 그 입력 없이 짓고(검은 그림·0 값) Textport에 무엇이 빠졌는지 적는다.

짓는 것: /tidewell (COMP 하나 — 그 밖은 /cw_probe/out_picture의 입력 하나만 바꾸고, 바꾸기 전 입력은 /tidewell에 적어 둠)
  picture_in   Select TOP  ← /cw_probe/from_blender (앱에서 오는 Blender 그림 · 없으면 from_app = 앱 결과 그림)
  audio_in     Audio Device In CHOP (기본 장치 — PC에서 앱·Max·Pd 소리가 들어오는 루프백 장치를 고름)
  spectrum     Audio Spectrum CHOP ← audio_in
  band_low/mid/high  Constant CHOP 셋: 매 프레임 spectrum을 세 대역 에너지로(파이썬 — 아래 frame 글). 장치가 없으면 앱 신호 sound로 대신(그렇다고 적음)
  chapter      Constant CHOP: 월드 박(/cw_probe/world_beat)에서 장 번호 0..3과 장 안 위치 0..1
  look         Constant CHOP 넷: caustic(세기) trail(잔상 길이) refract(굴절) sparkle(반짝임) — 사람이 직접 돌리는 값
  shader       Text DAT: GLSL 글(아래 TIDEWELL_GLSL — 이 파일이 정본)
  trail_fb     Feedback TOP (top = tidewell_glsl) — 결정 잔상·피드백 고리
  tidewell_glsl GLSL TOP: 입력 0 = picture_in, 1 = trail_fb. 수면 커스틱(굴절 빛 모임) · 박마다 물방울 파문 · 분산(색 갈라짐) · 결정 가장자리 잔상 · 장별 색
  out          Null TOP — /cw_probe/out_picture로 감(앱 결과 화면에 그대로)
  probe_small  Resolution TOP 32x18 ← out · TD → 앱 되돌림 값 계산용
  frame        Execute DAT(onFrameEnd): 대역 에너지·장 갱신 + TD가 계산한 값을 앱으로 /cw/td/<이름>(OSC, 127.0.0.1:7414)
  back_values  Table DAT: 지금 보낸 값(이름·값) — TD 안에서 보임

TD → 앱 되돌림(TD-BACK-01): brightness(화면 밝기 0..1) · motion(앞 장과의 차이 = 움직임 에너지 0..1) · caustic(밝은 화소 비율 0..1) ·
  low/mid/high(TD가 들은 대역 에너지 0..1) · chapter(0..3). 앱에서 '외부 연결 → TD가 보내는 값'에 이름이 뜨고, '받기 노드로'를 누르면
  작품 구조에 받기 노드(TouchDesigner에서 받기)가 생겨 법칙 → Max/Blender/Live 보내기로 이을 수 있다. 앱 안 Pd 트랙에는 [r cw_td_<이름>]으로 바로 간다.

정직성(2026-11-22): 이 글은 진짜 TouchDesigner에서 아직 돌려 보지 않았다(TD 미검증 · PC). 가짜 TD(integrations/tests/fake_td.py) 위에서
돌린 시험과, 같은 GLSL 본문을 브라우저 WebGL2(GLSL ES 3.00)로 컴파일·렌더한 시험(verify_glsl.cjs)만 있다(GLSL VM 검증).
TD 파라미터 이름 중 이 TD에 없는 것은 건너뛰고 Textport에 목록을 찍는다(멈추지 않음). ASSUMPTION 목록은 파일 끝 ASSUMPTIONS.
"""
import math
import socket
import struct

TIDEWELL_PORT = 7414  # 앱(데스크톱)이 TD 되돌림 값을 받는 자리(desktop/td-back.cjs와 같은 값)
TIDEWELL_REPLACE = globals().get('TIDEWELL_REPLACE', False)  # True면 있던 /tidewell을 지우고 다시 지음(사람이 정할 때만)

# ---- GLSL 본문(TD와 검증 틀이 같은 글을 씀) -------------------------------------------------------------------
# 들어오는 것: TW_IN0(uv) = Blender/앱 그림, TW_IN1(uv) = 앞 장(피드백), uClock = (월드 초, 월드 박, bpm, 재생 0/1),
#             uSound = (앱 소리 지수 0..1, 낮은·중간·높은 대역 0..1), uLook = (커스틱 세기, 잔상 길이, 굴절, 반짝임), uRes = 출력 크기
TIDEWELL_GLSL = r"""
const float TW_TAU = 6.28318530718;
float tw_hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 tw_hash2(float n) { return fract(sin(vec2(n * 127.1, n * 311.7)) * 43758.5453); }

// 장 무게(72 BPM 4/4 · I 1-12 · II 13-32 · III 33-48 · IV 49-64마디) — 경계 앞뒤 한 마디씩 부드럽게 넘어감
vec4 tw_chapters(float beat) {
  float bar = beat / 4.0;
  float a = smoothstep(11.0, 13.0, bar), b = smoothstep(31.0, 33.0, bar), c = smoothstep(47.0, 49.0, bar);
  return vec4(1.0 - a, a * (1.0 - b), b * (1.0 - c), c);
}

// 염수 수면 높이: 깊은 물 분산(w = sqrt(g k))을 따르는 일곱 물결 + 박마다 떨어지는 물방울 파문(지금 것과 앞의 둘)
float tw_height(vec2 p, float t, float beat, float bpm, float amp, float flow, float dropGain) {
  float h = 0.0;
  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    float ang = fi * 2.39996 + 0.35 * sin(t * 0.031 + fi * 1.3);
    float kk = 1.3 + fi * 0.9;
    vec2 k = vec2(cos(ang), sin(ang)) * kk;
    float w = sqrt(9.81 * kk) * 0.22 * flow;
    h += amp * 0.16 / (1.0 + fi * fi * 0.45) * sin(dot(k, p) - w * t + fi * 1.7);
  }
  for (int j = 0; j < 3; j++) {
    float n = floor(beat) - float(j);
    float age = max(0.0, (beat - n) * 60.0 / max(bpm, 1.0));
    vec2 c = (tw_hash2(n + 17.0) - 0.5) * vec2(10.0, 5.6);
    float r = length(p - c);
    float front = r - 0.9 * age;
    h += dropGain * 0.04 * exp(-age * 1.6) * exp(-front * front * 5.0) * cos(front * 6.0) / (1.0 + 0.8 * r);
  }
  return h;
}

// 빛 모임(커스틱): 수면을 지난 빛의 펼침 사상 J = I + D·Hess(h). 접히는 곳(det → 0)에 빛이 모인다. 세 색은 D를 조금씩 달리(분산)
vec3 tw_caustic(vec2 p, float t, float beat, float bpm, float amp, float flow, float dropGain, float focus, float spread, out vec2 grad) {
  float e = 0.012;
  float h0 = tw_height(p, t, beat, bpm, amp, flow, dropGain);
  float hx1 = tw_height(p + vec2(e, 0.0), t, beat, bpm, amp, flow, dropGain);
  float hx0 = tw_height(p - vec2(e, 0.0), t, beat, bpm, amp, flow, dropGain);
  float hy1 = tw_height(p + vec2(0.0, e), t, beat, bpm, amp, flow, dropGain);
  float hy0 = tw_height(p - vec2(0.0, e), t, beat, bpm, amp, flow, dropGain);
  float hpp = tw_height(p + vec2(e, e), t, beat, bpm, amp, flow, dropGain);
  float hpm = tw_height(p + vec2(e, -e), t, beat, bpm, amp, flow, dropGain);
  float hmp = tw_height(p + vec2(-e, e), t, beat, bpm, amp, flow, dropGain);
  float hmm = tw_height(p + vec2(-e, -e), t, beat, bpm, amp, flow, dropGain);
  grad = vec2(hx1 - hx0, hy1 - hy0) / (2.0 * e);
  float hxx = (hx1 - 2.0 * h0 + hx0) / (e * e), hyy = (hy1 - 2.0 * h0 + hy0) / (e * e);
  float hxy = (hpp - hpm - hmp + hmm) / (4.0 * e * e);
  vec3 D = focus * vec3(1.0 - spread, 1.0, 1.0 + spread);
  vec3 det = (1.0 + D * hxx) * (1.0 + D * hyy) - (D * hxy) * (D * hxy);
  vec3 c = 1.0 / (abs(det) + 0.06);
  return max(c - 0.9, 0.0);
}

vec3 tw_aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
float tw_luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

vec4 tidewell(vec2 uv) {
  float t = uClock.x, beat = uClock.y, bpm = uClock.z;
  vec4 ch = tw_chapters(beat);
  float bar = beat / 4.0;
  float tail = 1.0 - smoothstep(58.0, 64.0, bar);                  // IV 끝: 빛이 꺼짐
  float sound = clamp(uSound.x, 0.0, 1.0), low = uSound.y, mid = uSound.z, high = uSound.w;
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0) * 6.0;

  // 장마다 다른 물: I 고요 · II 결정이 자람(물결 커짐) · III 범람(거셈·빠름) · IV 가라앉음
  float amp = dot(ch, vec4(0.6, 1.15, 1.45, 0.6)) * (0.75 + 0.6 * low);
  float flow = dot(ch, vec4(0.55, 0.9, 1.6, 0.4)) * (0.8 + 0.5 * mid);
  float drop = dot(ch, vec4(1.0, 0.75, 0.35, 0.6)) * uClock.w + 0.25;
  float focus = (0.9 + 0.8 * sound) * dot(ch, vec4(0.85, 1.15, 1.3, 0.95));
  float spread = 0.03 + 0.09 * dot(ch, vec4(0.3, 1.0, 0.8, 0.4));
  vec2 g;
  vec3 caus = tw_caustic(p, t, beat, bpm, amp, flow, drop, focus, spread, g);

  // 굴절: Blender 그림을 수면 기울기만큼 비틀어 읽음(III에서 카메라가 물 아래로 → 가장 셈)
  float refr = uLook.z * (0.012 + 0.05 * ch.z + 0.02 * high);
  vec2 ruv = uv + g * refr;
  vec3 scene = TW_IN0(ruv).rgb;
  vec3 sceneR = TW_IN0(ruv + g * refr * spread * 0.6).rgb;
  scene.r = mix(scene.r, sceneR.r, 0.6);

  // 장별 빛 색(광물성·차가운): I 청록 어둠 · II 얼음빛 청백 · III 탁한 비취 + 소금 호박 · IV 회보라
  vec3 tint = ch.x * vec3(0.10, 0.36, 0.42) + ch.y * vec3(0.62, 0.88, 1.00) + ch.z * vec3(0.30, 0.80, 0.62) + ch.w * vec3(0.46, 0.42, 0.58);
  float gain = uLook.x * dot(ch, vec4(0.5, 0.85, 1.15, 0.55)) * tail;
  // 빛은 표면을 비춤(그림의 밝기에 곱함) + 물속에 아주 조금 떠 있음
  vec3 cc = caus / (1.0 + 0.3 * caus);                              // 빛 모임 압축: 줄기는 남기고 그림을 덮지 않게
  vec3 light = cc * tint * gain * (scene * 2.0 + 0.03);

  // 반짝임: 빛이 가장 세게 모인 곳에서 높은 대역이 셀 때만 틱틱 — 화소 무작위 문턱(박마다 바뀜)
  float peak = max(caus.r, max(caus.g, caus.b));
  float glint = step(0.994 - 0.012 * high * uLook.w, tw_hash(floor(uv * uRes / 2.0) + floor(beat * 4.0))) * smoothstep(6.0, 12.0, peak);
  light += glint * vec3(0.9, 0.97, 1.0) * (0.4 + 1.6 * high) * uLook.w * tail;

  // 결정 가장자리(그림의 밝기 기울기) — 잔상에 쌓여 '맺힌' 자국이 됨
  vec2 px = 1.0 / uRes;
  float lx = tw_luma(TW_IN0(uv + vec2(px.x, 0.0)).rgb) - tw_luma(TW_IN0(uv - vec2(px.x, 0.0)).rgb);
  float ly = tw_luma(TW_IN0(uv + vec2(0.0, px.y)).rgb) - tw_luma(TW_IN0(uv - vec2(0.0, px.y)).rgb);
  float edge = smoothstep(0.04, 0.35, length(vec2(lx, ly)));

  vec3 now = scene * (0.5 + 0.35 * tail) * mix(vec3(1.0), tint * 1.4 + 0.2, 0.45) + light + edge * tint * 0.18 * (0.3 + sound);
  // III 물 아래: 깊이 안개
  now = mix(now, vec3(0.02, 0.07, 0.07), ch.z * 0.25 * (1.0 - uv.y));

  // 잔상·피드백: 앞 장을 조금 안으로 끌고 돌려(결정이 자라는 방향) 서서히 지움 — 장마다 길이가 다름, uLook.y가 곱함
  vec2 c = uv - 0.5;
  float rot = 0.0025 * (ch.y + 2.0 * ch.z) * (0.5 + sound);
  c = mat2(cos(rot), -sin(rot), sin(rot), cos(rot)) * c * (1.0 - 0.0035 * (ch.y + ch.z));
  vec2 fuv = c + 0.5 + g * refr * 0.3 * ch.z;
  vec3 prev = TW_IN1(fuv).rgb;
  float decay = clamp(uLook.y * dot(ch, vec4(0.86, 0.94, 0.968, 0.90)), 0.0, 0.995);
  vec3 trail = prev * decay * mix(vec3(1.0), min(tint + 0.35, vec3(1.0)), 0.08);
  vec3 col = max(now, trail * (0.55 + 0.4 * edge)) + 0.06 * trail * ch.z * (1.0 - decay);

  // 마무리: 톤 사상 · 가장자리 어둡게 · 아주 약한 입자
  col = tw_aces(col * 1.15);
  col *= mix(1.0, smoothstep(1.25, 0.25, length((uv - 0.5) * vec2(aspect, 1.0))), 0.6);
  col += (tw_hash(uv * uRes + fract(t) * 91.0) - 0.5) * 0.012;
  return vec4(max(col, 0.0), 1.0);
}
"""

# TD GLSL TOP 겉(TD가 #version·sTD2DInputs·vUV·uTDOutputInfo·TDOutputSwizzle을 줌)
TD_GLSL_WRAPPER = r"""// ART-TIDEWELL-01 — 이 글은 build_tidewell_td.py가 넣음(정본은 그 파일의 TIDEWELL_GLSL). 여기서 고치면 TD 안에서 바로 바뀜.
uniform vec4 uClock;
uniform vec4 uSound;
uniform vec4 uLook;
uniform vec2 uRes;
#define TW_IN0(uv) texture(sTD2DInputs[0], (uv))
#define TW_IN1(uv) texture(sTD2DInputs[1], (uv))
out vec4 fragColor;
%s
void main() {
  fragColor = TDOutputSwizzle(tidewell(vUV.st));
}
""" % TIDEWELL_GLSL

ASSUMPTIONS = [
    'GLSL TOP 파라미터 이름 pixeldat · uniname0/value0x..w(Vectors 페이지) · outputresolution/resolutionw/resolutionh · format',
    'Feedback TOP par.top · Select TOP par.top · Resolution TOP 32x18',
    'Audio Device In CHOP 기본 장치 · Audio Spectrum CHOP 기본값: 출력 채널의 샘플 = 주파수 칸(낮은→높은), 앞 1/8 = 낮은 · 다음 3/8 = 중간 · 뒤 1/2 = 높은',
    'TOP.numpyArray(delayed=True)는 앞 프레임 그림(H×W×4 float) · CHOP.numpyArray()는 (채널, 샘플)',
    'Execute DAT 글의 onFrameEnd(frame) · par.frameend',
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
setp(picture_in, 'resolutionw', 1280)
setp(picture_in, 'resolutionh', 720)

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

# ---- 사람이 직접 돌리는 값(작품의 손잡이) ----
LOOK = (('caustic', 1.0), ('trail', 1.0), ('refract', 1.0), ('sparkle', 1.0))
look = {}
for i, (name, start) in enumerate(LOOK):
    c = place(tw.create(constantCHOP, 'look_' + name), -400, -420 - i * 80)
    c.par.name0 = name
    c.par.value0 = start
    look[name] = c

# ---- GLSL + 피드백 고리 ----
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
setp(glsl, 'resolutionw', 1280)
setp(glsl, 'resolutionh', 720)
setp(glsl, 'format', 'rgba16float')
UNIFORMS = (
    ('uClock', (probe_chan('world_seconds', 0), probe_chan('world_beat', 0), probe_chan('world_bpm', 72), probe_chan('world_playing', 0))),
    ('uSound', ("min(1, %s / 20)" % probe_chan('sound', 0), "op('band_low')['low']", "op('band_mid')['mid']", "op('band_high')['high']")),
    ('uLook', tuple("op('look_%s')['%s']" % (n, n) for n, _ in LOOK)),
    ('uRes', ('me.width', 'me.height')),
)
for i, (uname, exprs) in enumerate(UNIFORMS):
    setp(glsl, 'uniname%d' % i, uname)
    for axis, e in zip('xyzw', exprs):
        setp(glsl, 'value%d%s' % (i, axis), expr=e)

out = place(tw.create(nullTOP, 'out'), 200, 200)
out.inputConnectors[0].connect(glsl)
probe_small = place(tw.create(resolutionTOP, 'probe_small'), 400, 60)
probe_small.inputConnectors[0].connect(out)
setp(probe_small, 'outputresolution', 'custom')
setp(probe_small, 'resolutionw', 32)
setp(probe_small, 'resolutionh', 18)
back_values = place(tw.create(tableDAT, 'back_values'), 400, -100)

# ---- 매 프레임: 대역·장 갱신 + TD → 앱 되돌림 값 ----
frame = place(tw.create(executeDAT, 'frame'), 600, 60)
frame.text = '''# ART-TIDEWELL-01 · TD-BACK-01: 대역 에너지·장을 갱신하고, TD가 계산한 값을 앱으로 보낸다(/cw/td/<이름>, OSC 한 수, 127.0.0.1:%d).
# 보내는 이름 규칙(앱과 같음): 소문자로 시작, 소문자·숫자·_ 32자까지. 값은 유한한 수. 30번/초까지, 바뀌었거나 0.5초 지났을 때만.
import math, socket, struct, time
PORT = %d
NAME_OK = set("abcdefghijklmnopqrstuvwxyz0123456789_")
_sock = None
_prev = None
_last = {}
_next = 0.0

def osc_float(address, value):
    def pad(s):
        b = s.encode("ascii") + b"\\0"
        return b + b"\\0" * ((4 - len(b) %% 4) %% 4)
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
    bar = beat / 4.0
    return 0 if bar < 12 else 1 if bar < 32 else 2 if bar < 48 else 3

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

def onFrameEnd(frame):
    global _next
    here = parent()
    beat = 0.0
    wb = op("/cw_probe/world_beat")
    wc = wb.chan("world_beat") if wb is not None else None
    if wc is not None:
        beat = float(wc.eval())
    ch = chapter_of(beat)
    here.op("chapter").par.value0 = ch
    e = band_energy(here.op("spectrum"))
    if e is None:  # 들을 장치가 없음: 앱 소리 지수(sound 0..20)로 대신(그렇다고 표시)
        snd = op("/cw_probe/sound")
        sc = snd.chan("sound") if snd is not None else None
        s = float(sc.eval()) / 20.0 if sc is not None else 0.0
        e = [min(1.0, s), min(1.0, s * 0.7), min(1.0, s * 0.4)]
        here.store("bands_from", "app sound (no audio device)")
    else:
        here.store("bands_from", "audio_in")
    for name, v in zip(("low", "mid", "high"), e):
        c = here.op("band_" + name)
        c.par.value0 = c.par.value0.eval() * 0.7 + v * 0.3  # 짧은 평활(깜빡임 줄임)
    now = time.monotonic()
    if now < _next:
        return
    _next = now + 1.0 / 30.0
    values = picture_values(here.op("probe_small"))
    for name in ("low", "mid", "high"):
        values[name] = float(here.op("band_" + name).par.value0.eval())
    values["chapter"] = float(ch)
    due = {k: v for k, v in values.items() if k not in _last or abs(_last[k][0] - v) > 1e-4 or now - _last[k][1] > 0.5}
    for k in send_back(due):
        _last[k] = (due[k], now)
    table = here.op("back_values")
    table.clear()
    table.appendRow(["name", "value"])
    for k in sorted(values):
        table.appendRow([k, round(values[k], 4)])
''' % (TIDEWELL_PORT, TIDEWELL_PORT)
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

restore = place(tw.create(textDAT, 'unwire'), 600, -300)
restore.text = '''# /cw_probe/out_picture를 Tidewell 앞의 입력으로 되돌림: op('/tidewell/unwire').run()
before = op('/tidewell').fetch('out_picture_before', [])
dst = op('/cw_probe/out_picture')
if dst is not None and before and op(before[0]) is not None:
    dst.inputConnectors[0].connect(op(before[0]))
'''

tw.store('missing', missing)
tw.store('skipped', skipped)
if skipped:
    print('Tidewell: skipped parameters this TouchDesigner does not have: ' + ', '.join(skipped))
if missing:
    print('Tidewell: built without: ' + '; '.join(missing))
print('Tidewell: /tidewell ready · GLSL caustics + feedback · TD -> app values on 127.0.0.1:%d (/cw/td/<name>)' % TIDEWELL_PORT)
