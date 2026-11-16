/**
 * AI-MATERIAL-01 — "구조 없는 재료" 모델 자리(AI-STRUCT-CORE 추가 기능: ACE-Step·RAVE·AudioSep·SAM 3·VGGT).
 * 이 모델들은 결과(오디오·마스크·깊이)만 준다 — 앱은 그것을 **재료**로만 받고 "구조를 뜯었다"고 하지 않는다.
 * 이 세션에서는 아무것도 깔거나 내려받지 않았다(새 설치·계정·GPU = 사용자 요청표). 그래서 지금 상태는 모두 'not-installed'.
 * 라우터가 'material'을 고르면 화면은 이 목록과 "설치 전 — 요청표 N"을 보여 주고, 열린 창작이 필요하면 LLM 도구를 그대로 고를 수 있다.
 * 출처·라이선스는 archive 28(2026-10-30) 표에서 옮김 — 배포 전 다시 확인(가중치별 라이선스가 다를 수 있음).
 */
export interface MaterialModel {
  id: 'ace-step' | 'rave' | 'audiosep' | 'sam3' | 'vggt'
  label: string
  /** 무엇을 주는가(결과) */
  gives: string
  /** 구조가 아님 — 무엇을 뜯을 수 없는가 */
  notStructure: string
  medium: 'sound' | 'image' | '3d'
  license: string
  source: string
  status: 'not-installed'
}

export const MATERIAL_MODELS: readonly MaterialModel[] = [
  { id: 'ace-step', label: 'ACE-Step 1.5', medium: 'sound', gives: '음악 오디오 생성·부분 재생성', notStructure: '오디오 파일만 — 원래 노드·DSP 구조는 없음', license: '배포 라이선스 확인 필요', source: 'https://github.com/ace-step/ACE-Step-1.5', status: 'not-installed' },
  { id: 'rave', label: 'IRCAM RAVE', medium: 'sound', gives: '학습한 소리의 잠재 공간을 연속으로 움직이는 신경 악기', notStructure: '잠재 축의 뜻은 보장 안 됨 — 신호 구조가 아님', license: '저장소 라이선스 확인 필요', source: 'https://github.com/acids-ircam/RAVE', status: 'not-installed' },
  { id: 'audiosep', label: 'AudioSep', medium: 'sound', gives: '말로 고른 소리 성분 분리', notStructure: '분리된 오디오 — 원래 소리를 만든 구조 아님, 잡음·인공물 있음', license: '저장소 라이선스 확인 필요', source: 'https://github.com/Audio-AGI/AudioSep', status: 'not-installed' },
  { id: 'sam3', label: 'Meta SAM 3', medium: 'image', gives: '영상 속 물체 마스크·추적', notStructure: '마스크 — 장면을 만든 원래 구조 아님', license: 'SAM License(특수)', source: 'https://ai.meta.com/research/sam3', status: 'not-installed' },
  { id: 'vggt', label: 'VGGT', medium: '3d', gives: '사진에서 깊이·카메라·점 지도', notStructure: '추정한 형상 — 절차적 3D 원본 아님', license: '원본 체크포인트 비상업 · 상업용 1B 따로 확인', source: 'https://github.com/facebookresearch/vggt', status: 'not-installed' },
]

/** 결과에 붙이는 출처 표시 — 재료는 언제나 '추정/결과만' */
export const MATERIAL_PROVENANCE = 'result-only' as const
