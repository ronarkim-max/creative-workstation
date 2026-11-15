/**
 * AI-ROUTER-01 이득 측정용 과제 묶음 — 요청 한 줄과 사람이 붙인 정답 유형.
 * 정직: 규칙 라우터를 쓴 사람(Claude)이 이 묶음도 썼다 → 규칙이 이 묶음에 맞춰졌을 위험이 있다(과적합).
 * 그래서 'held'(규칙을 다 쓴 뒤 새로 쓴 묶음, 규칙은 그 뒤 고치지 않음)를 따로 두고 둘 다 보고한다. 진짜 평가는 사용자 문장으로 해야 함(요청표).
 */
import type { TaskType } from './ai-router.ts'

export interface RouterTask { text: string; want: TaskType; set: 'dev' | 'held' }

export const ROUTER_TASKS: RouterTask[] = [
  // ---- dev(규칙을 쓰며 본 묶음)
  { set: 'dev', want: 'tune', text: '베이스를 조금 더 어둡게 해줘' },
  { set: 'dev', want: 'tune', text: '템포를 128 bpm으로 올려' },
  { set: 'dev', want: 'tune', text: 'make the pad brighter' },
  { set: 'dev', want: 'tune', text: '리버브 양 살짝 줄여줘' },
  { set: 'dev', want: 'tune', text: '컷오프 값을 낮춰' },
  { set: 'dev', want: 'tune', text: 'turn the drive down a bit' },
  { set: 'dev', want: 'structure', text: '킥 트랙에 딜레이 노드 추가해' },
  { set: 'dev', want: 'structure', text: 'add a node between the LFO and the filter' },
  { set: 'dev', want: 'structure', text: '필터 뒤에 새 체인을 넣어 줘' },
  { set: 'dev', want: 'structure', text: '그래프에서 입자를 소리에 연결 구조로 바꿔' },
  { set: 'dev', want: 'route', text: 'TD 채널로 블렌더 큐브 크기를 움직이게 이어줘' },
  { set: 'dev', want: 'route', text: '터치디자이너 값을 블렌더 회전에 연결해 줘' },
  { set: 'dev', want: 'route', text: 'drive the blender light with the TD noise channel' },
  { set: 'dev', want: 'explore', text: '이 소리로 여러 가지 버전 막 해 봐' },
  { set: 'dev', want: 'explore', text: '후보를 잔뜩 만들어서 뭐가 나오는지 보자' },
  { set: 'dev', want: 'explore', text: 'show me many variations of this beat' },
  { set: 'dev', want: 'explore', text: '다양하게 탐색해 줘' },
  { set: 'dev', want: 'resynth', text: '이 소리의 배음 구조를 분석해서 뜯어 줘' },
  { set: 'dev', want: 'resynth', text: '녹음한 샘플을 하모닉이랑 잡음으로 분해해' },
  { set: 'dev', want: 'resynth', text: 'resynthesize this sound with the same timbre' },
  { set: 'dev', want: 'material', text: '보컬 있는 노래를 통째로 생성해 줘' },
  { set: 'dev', want: 'material', text: 'ACE-Step으로 비트 하나 뽑아줘' },
  { set: 'dev', want: 'material', text: '이 곡에서 드럼 stem만 분리해' },
  { set: 'dev', want: 'open', text: '아무도 들어본 적 없는 소리 법칙을 발명해 줘' },
  { set: 'dev', want: 'open', text: '입자 속도에 따라 음정이 바뀌는 식을 써 줘' },
  { set: 'dev', want: 'open', text: 'write a shader that reacts to the kick' },
  { set: 'dev', want: 'open', text: '새로운 계산 방식으로 리듬을 만드는 알고리즘' },
  // ---- held(규칙을 다 쓴 뒤 처음 쓴 문장 — 이 묶음을 보고 규칙을 고치지 않음)
  { set: 'held', want: 'tune', text: '스네어 볼륨 3 dB 줄여' },
  { set: 'held', want: 'tune', text: '하이햇을 덜 날카롭게' },
  { set: 'held', want: 'tune', text: 'slower attack on the strings please' },
  { set: 'held', want: 'tune', text: '레조넌스를 더 높여 줘' },
  { set: 'held', want: 'structure', text: '베이스 트랙 앞에 압축기 모듈 하나 넣어 줘' },
  { set: 'held', want: 'structure', text: 'wire the follower into the pad filter' },
  { set: 'held', want: 'structure', text: '되먹임 루프를 하나 만들어' },
  { set: 'held', want: 'route', text: '블렌더 카메라 움직임을 TD 오디오 세기에 이어 붙여' },
  { set: 'held', want: 'route', text: 'map the TD channel to blender scale' },
  { set: 'held', want: 'explore', text: '목표 없이 이것저것 바꿔 보면서 이상한 것들 모아 줘' },
  { set: 'held', want: 'explore', text: 'give me 30 different versions, surprise me' },
  { set: 'held', want: 'explore', text: '랜덤으로 이 패턴 변형 여러 개' },
  { set: 'held', want: 'resynth', text: '이 wav 음색을 따라 하는 합성기 값을 뽑아 줘' },
  { set: 'held', want: 'resynth', text: 'analyze the audio and give me its pitch curve' },
  { set: 'held', want: 'resynth', text: '그 소리처럼 들리게 다시 합성해' },
  { set: 'held', want: 'material', text: 'generate a full song in the style of lo-fi' },
  { set: 'held', want: 'material', text: '사진에서 깊이 지도 뽑아서 3D로' },
  { set: 'held', want: 'open', text: '리듬이 스스로 진화하는 규칙을 새로 만들어' },
  { set: 'held', want: 'open', text: '처음 보는 시각 현상을 코드로 짜 줘' },
  { set: 'held', want: 'open', text: '음악이랑 빛이 서로 영향을 주는 방식 아무거나 발명' },
]
