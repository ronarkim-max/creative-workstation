// CARDINAL-LITE-01: Rack 엔진 헤더 위에서 Fundamental 모듈의 DSP(구조체)만 돌리는 최소 호스트용 머리.
// Rack/Cardinal 코드는 GPL-3.0-or-later — 이 폴더도 같은 조건(앱 LICENSE 변경은 main 병합 전 사용자·변호사 확인 게이트).
#pragma once
#include <engine/Module.hpp>
#include <dsp/common.hpp>
#include <dsp/digital.hpp>
#include <dsp/filter.hpp>
#include <dsp/minblep.hpp>
#include <dsp/approx.hpp>
#include <dsp/ode.hpp>
#include <random.hpp>
#include <string.hpp>
#include <math.hpp>
#include <simd/functions.hpp>
using namespace rack;
using namespace rack::engine;
using namespace rack::math;
