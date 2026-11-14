"""TREE-01 TouchDesigner 쪽: 씨앗 → 나무의 **움직임**(TD가 계산)과 이펙트.

TD Textport에서 실행: exec(open(r'...tree_td.py', encoding='utf-8').read())
- 우리 /cw_probe(앱 다리가 있는 곳) 안에 tree_* 연산자만 새로 만든다(다시 실행하면 tree_*만 새로 지음). 사용자 네트워크는 안 건드림.
- 움직임: tree_base(자람 주기·바람 세기 — 사람이 고침) → tree_motion 채널 growth·sway·flutter·orbit·glow·wind.
  앱이 이 채널을 읽어 Blender(CW_Tree 값)와 Max(소리 상자)로 넣는다. Max 소리 크기는 tree_ctrl boost로 돌아와 빛을 키운다.
- 이펙트: Blender 그림(from_blender) → 잔상(feedback) → 빛 번짐 → 색 → 꽃가루 → out_picture.
- 되돌리기: tree_td_off.py(out_picture를 원래 입력으로 다시 잇고 tree_*를 지움).
"""
base = op('/cw_probe')
assert base is not None, '/cw_probe가 없어요 — touchdesigner_setup.py를 먼저'
skipped = []


def setp(node, name, value=None, expr=None):
    par = getattr(node.par, name, None)
    if par is None:
        skipped.append(node.name + '.' + name)
        return
    try:
        if expr is not None:
            par.expr = expr
        else:
            par.val = value
    except Exception as e:  # 이 TD에 없는 메뉴 값 등 — 나머지는 계속
        skipped.append('%s.%s (%s)' % (node.name, name, str(e)[:60]))


def make(kind, name, x, y):
    old = base.op(name)
    if old is not None:
        old.destroy()
    o = base.create(kind, name)
    o.nodeX, o.nodeY = x, y
    return o


def wire(target, sources):
    for i, s in enumerate(sources):
        try:
            target.inputConnectors[i].connect(s)
        except IndexError:
            s.outputConnectors[0].connect(target)


def consts(node, rows):
    for i, (name, value, expr) in enumerate(rows):
        setp(node, 'const%dname' % i, name)
        if expr is None:
            setp(node, 'const%dvalue' % i, value)
        else:
            setp(node, 'const%dvalue' % i, expr=expr)


T = 'absTime.seconds'
X0, Y0 = 0, -1400

# ---- 움직임(사람이 고치는 값: tree_ctrl / 식: tree_base·tree_motion) ----
ctrl = make(constantCHOP, 'tree_ctrl', X0, Y0)
# RESULT-TIMELINE-01(사용자 2026-11-08 "결과 창에 타임라인" · "평소엔 숨김, 필요할 때 나타남"): 작품 시간은 TD가 센다(tree_clock).
# 앱 타임라인은 값만 바꾼다: playing(1 재생/0 멈춤) · rate(빠르기) · seek(가고 싶은 초) + seekid(바뀔 때마다 1씩 — 그때 seek로 옮김).
consts(ctrl, [('cycle', 120.0, None), ('windamt', 1.0, None), ('boost', 0.0, None),
              ('playing', 1.0, None), ('rate', 1.0, None), ('seek', 0.0, None), ('seekid', 0.0, None)])
# 프레임마다 다시 계산하게 하는 박자(값 = 지금 프레임) → tree_clock(Script CHOP)이 재생 중이면 지난 시간 × rate만큼 더함.
tick = make(constantCHOP, 'tree_tick', X0 - 200, Y0 - 160)
consts(tick, [('frame', 0, 'absTime.frame')])
clock_cb = make(textDAT, 'tree_clock_callbacks', X0 - 200, Y0 - 320)
clock_cb.text = '''# tree_clock: 작품 시간(초, 0..cycle). 재생/멈춤·빠르기·옮기기는 tree_ctrl 값 — 이 글을 고쳐도 된다.
def onSetupParameters(scriptOp):
    return

def onPulse(par):
    return

def onCook(scriptOp):
    c = op('tree_ctrl')
    st = scriptOp.storage
    now = absTime.seconds
    dt = max(0.0, min(0.25, now - st.get('last', now)))
    st['last'] = now
    t = st.get('t', 0.0)
    sid = int(c['seekid'])
    if st.get('sid') != sid:
        st['sid'] = sid
        t = float(c['seek'])
    if float(c['playing']) >= 0.5:
        t += dt * float(c['rate'])
    cyc = max(1.0, float(c['cycle']))
    t = t % cyc
    st['t'] = t
    scriptOp.clear()
    scriptOp.numSamples = 1
    scriptOp.appendChan('t')[0] = t
'''
clock = make(scriptCHOP, 'tree_clock', X0, Y0 - 160)
setp(clock, 'callbacks', clock_cb)
wire(clock, [tick])
WT = "float(op('tree_clock')['t'])"  # 작품 시간(자람은 이것으로 — 바람·반딧불 같은 흔들림은 실제 시간 그대로)
tb = make(constantCHOP, 'tree_base', X0 + 200, Y0)
consts(tb, [
    # 씨앗 → 나무: 주기의 78%까지 부드럽게 자라고, 90%부터 다시 씨앗으로(다음 바퀴)
    # 씨앗 → 새싹(천천히 오래) → 세계수: 주기의 80%까지 자람(처음이 느림: 부드러운 곡선의 1.6제곱) · 92%까지 머묾 · 끝 8%에 다시 씨앗으로
    ('growth', 0, "(lambda p: ((lambda u: u*u*(3-2*u))(min(1.0, p/0.8)))**1.6 if p < 0.92 else max(0.0, 1-(p-0.92)/0.08)**2)((%s %% float(op('tree_ctrl')['cycle'])) / float(op('tree_ctrl')['cycle']))" % WT),
    # 돌풍: 느린 두 물결의 곱
    ('wind', 0, "float(op('tree_ctrl')['windamt']) * (0.25 + 0.75*(0.5+0.5*math.sin(%s*0.21))*(0.5+0.5*math.sin(%s*0.077+1.3)))" % (T, T)),
])
tm = make(constantCHOP, 'tree_motion', X0 + 400, Y0)
g, w = "float(op('tree_base')['growth'])", "float(op('tree_base')['wind'])"
consts(tm, [
    ('growth', 0, g),
    ('sway', 0, "%s * (0.7*math.sin(%s*0.83) + 0.3*math.sin(%s*1.91+0.7))" % (w, T, T)),
    ('flutter', 0, "%s * (0.6*math.sin(%s*7.3) + 0.4*math.sin(%s*11.1+2.0))" % (w, T, T)),
    ('orbit', 0, "0.55*math.sin(%s*0.045) + 0.25*%s" % (T, g)),
    ('glow', 0, "min(1.5, min(1.0, max(0.0, (%s-0.6)/0.3)) * (0.75+0.25*math.sin(%s*2.2)) + 0.8*float(op('tree_ctrl')['boost']))" % (g, T)),
    ('wind', 0, w),
])
out = make(nullCHOP, 'tree_out', X0 + 600, Y0)
wire(out, [tm])
M = "op('tree_out')"  # 이펙트가 tree_out을 읽음 → 앱 구조(out_picture 위쪽)에 tree_out·tree_motion·tree_base·tree_ctrl이 보임

# ---- 이펙트: Blender 그림 → 잔상 → 빛 번짐 → 색 → 꽃가루 ----
src = make(levelTOP, 'tree_in', X0, Y0 - 300)
wire(src, [base.op('from_blender')])
setp(src, 'brightness1', 1.1)
# 이펙트 전체를 1280×720으로(첫 입력 크기를 따르면 256×256까지 작아짐 — real-app 2026-11-08 저장 그림)
setp(src, 'outputresolution', 'custom')
setp(src, 'resolutionw', 1280)
setp(src, 'resolutionh', 720)
fb = make(feedbackTOP, 'tree_fb', X0 + 200, Y0 - 300)
wire(fb, [src])
move = make(transformTOP, 'tree_fb_move', X0 + 400, Y0 - 300)
wire(move, [fb])
setp(move, 'sx', expr="1.003 + 0.004*float(%s['growth'])" % M)
setp(move, 'sy', expr="1.003 + 0.004*float(%s['growth'])" % M)
setp(move, 'ty', 0.0015)
setp(move, 'rotate', expr="0.25*float(%s['sway'])" % M)
fade = make(levelTOP, 'tree_fb_fade', X0 + 600, Y0 - 300)
wire(fade, [move])
setp(fade, 'opacity', expr="0.55 + 0.2*float(%s['wind'])" % M)
trail = make(compositeTOP, 'tree_trail', X0 + 800, Y0 - 300)
wire(trail, [src, fade])
setp(trail, 'operand', 'maximum')
setp(fb, 'top', trail.path)

blur = make(blurTOP, 'tree_blur', X0 + 800, Y0 - 500)
wire(blur, [trail])
setp(blur, 'size', 28)
blv = make(levelTOP, 'tree_bloom_level', X0 + 1000, Y0 - 500)
wire(blv, [blur])
setp(blv, 'brightness1', expr="0.15 + 0.45*min(1.0, float(%s['glow']))" % M)
bloom = make(compositeTOP, 'tree_bloom', X0 + 1000, Y0 - 300)
wire(bloom, [trail, blv])
setp(bloom, 'operand', 'add')
grade = make(hsvadjustTOP, 'tree_grade', X0 + 1200, Y0 - 300)
wire(grade, [bloom])
setp(grade, 'hueoffset', 0.0)
setp(grade, 'saturationmult', expr="0.95 + 0.15*float(%s['glow'])" % M)

noise = make(noiseTOP, 'tree_pollen_noise', X0 + 800, Y0 - 700)
setp(noise, 'outputresolution', 'custom')
setp(noise, 'resolutionw', 1280)
setp(noise, 'resolutionh', 720)
setp(noise, 'mono', True)
setp(noise, 'period', 0.09)
setp(noise, 'tz', expr="%s*0.35" % T)
setp(noise, 'ty', expr="-%s*0.04" % T)
setp(noise, 'tx', expr="0.08*float(%s['sway'])" % M)
thr = make(thresholdTOP, 'tree_pollen', X0 + 1000, Y0 - 700)
wire(thr, [noise])
setp(thr, 'threshold', 1.3)  # 잡음 값은 0..1을 넘음(진폭 1 + 0.5) — 1.3 위만 반딧불
gold = make(constantTOP, 'tree_gold', X0 + 1000, Y0 - 900)
setp(gold, 'colorr', 1.0)
setp(gold, 'colorg', 0.78)
setp(gold, 'colorb', 0.4)
soft = make(blurTOP, 'tree_firefly_soft', X0 + 1100, Y0 - 800)
wire(soft, [thr])
setp(soft, 'size', 7)
plv = make(levelTOP, 'tree_pollen_level', X0 + 1200, Y0 - 700)
wire(plv, [soft])
setp(plv, 'brightness1', expr="3.5 * min(1.0, max(0.0, (float(%s['growth'])-0.6)/0.3)) * (0.6 + 0.4*float(%s['wind']))" % (M, M))  # 반딧불은 나무가 다 자랄 무렵부터
tint = make(compositeTOP, 'tree_pollen_tint', X0 + 1400, Y0 - 700)
wire(tint, [plv, gold])
setp(tint, 'operand', 'multiply')
setp(tint, 'prefit', 'fill')
# 안개: 아주 느린 큰 무늬가 바람에 흘러감(푸른 빛)
mist = make(noiseTOP, 'tree_mist_noise', X0 + 800, Y0 - 1100)
setp(mist, 'outputresolution', 'custom')
setp(mist, 'resolutionw', 640)
setp(mist, 'resolutionh', 360)
setp(mist, 'mono', True)
setp(mist, 'period', 1.6)
setp(mist, 'tx', expr="%s*0.03*(0.3+float(%s['wind']))" % (T, M))
setp(mist, 'tz', expr="%s*0.02" % T)
mlv = make(levelTOP, 'tree_mist_level', X0 + 1000, Y0 - 1100)
wire(mlv, [mist])
setp(mlv, 'brightness1', expr="0.07 + 0.06*float(%s['glow'])" % M)
blue = make(constantTOP, 'tree_mist_color', X0 + 1000, Y0 - 1300)
setp(blue, 'colorr', 0.45)
setp(blue, 'colorg', 0.7)
setp(blue, 'colorb', 1.0)
mtint = make(compositeTOP, 'tree_mist', X0 + 1200, Y0 - 1100)
wire(mtint, [mlv, blue])
setp(mtint, 'operand', 'multiply')
setp(mtint, 'prefit', 'fill')
rays = []
for i, k in enumerate((1.05, 1.11, 1.18, 1.27)):
    r = make(transformTOP, 'tree_rays_%d' % i, X0 + 1200 + i * 150, Y0 - 500)
    wire(r, [blv])
    setp(r, 'sx', k)
    setp(r, 'sy', k)
    setp(r, 'px', 0.5)
    setp(r, 'py', 0.82)
    rays.append(r)
rsum = make(compositeTOP, 'tree_rays', X0 + 1800, Y0 - 500)
wire(rsum, rays)
setp(rsum, 'operand', 'add')
rlv = make(levelTOP, 'tree_rays_level', X0 + 2000, Y0 - 500)
wire(rlv, [rsum])
setp(rlv, 'brightness1', expr="0.06 + 0.16*min(1.0, float(%s['glow']))" % M)
final = make(compositeTOP, 'tree_final', X0 + 1400, Y0 - 300)
wire(final, [grade, tint, mtint, rlv])
setp(final, 'operand', 'add')
setp(final, 'prefit', 'fill')
setp(final, 'outputresolution', 'custom')  # 여러 입력 Composite는 256×256이 됨(real-app 확인) — 결과 크기를 정함
setp(final, 'resolutionw', 1280)
setp(final, 'resolutionh', 720)

# out_picture ← tree_final (원래 입력은 기억해 두고 tree_td_off.py로 되돌림)
picture = base.op('out_picture')
prev = picture.inputs[0].path if picture.inputs else ''
if prev and not prev.split('/')[-1].startswith('tree_') and not base.fetch('cw_tree_prev', ''):  # 처음 한 번만(다시 실행해도 원래 입력을 잊지 않게)
    base.store('cw_tree_prev', prev)
picture.inputConnectors[0].connect(final)
print('CW tree TD: built %d operators; out_picture <- tree_final (before: %s)' % (len([o for o in base.children if o.name.startswith('tree_')]), base.fetch('cw_tree_prev', '?')))
if skipped:
    print('CW tree TD: skipped (this TD has no such parameter/value): ' + ', '.join(skipped))
