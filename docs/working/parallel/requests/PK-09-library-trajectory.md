# PK-09-library-trajectory — 라이브러리 조각 항목에 경계 궤적 칸 추가(저장 모양 — 총괄 승인 ADR-09)

작성: 작업자 D2(PK-09) · 2026-11-09 · `library.ts`는 D2 소유가 됐지만 저장 모양 변경은 총괄 승인 대상이라 모양만 여기서 승인받는다.
**PK-08-library-audio 요청에 대한 D2의 결정도 여기**(아래 3절).

## 1. 모양(추가형 — 옛 파일 그대로 열림)
```ts
// app/src/loop/library.ts  ObjectPart (선택 칸 두 개)
trajectory?: FragmentTrajectory   // app/src/loop/trajectory.ts — kind 'cw-fragment-trajectory', version 1, hash(FNV-1a, 무결성 확인용·암호 아님)
trajectoryBroken?: string         // 궤적이 있었는데 읽지 못함(깨짐·해시 다름·새/옛 판) — 이유(≤300자). 조용히 버리지 않음
// app/src/loop/closure.ts  (Closure·Socket — 같은 항목 안 closure에 이미 JSON 그대로 저장됨)
Socket.record?: { status: 'recorded'|'reconstructed'|'not-available'; why: string; from: number; to: number; trajectory: string /* hash */ }
Closure.trajectories?: { id: string; hash: string; from: number; to: number }[]   // 참조만(CUT-01: 궤적은 Closure 밖 독립 객체)
```
- `LibraryState.version`은 1 그대로, `LIBRARY_KEY` 그대로. 작품 저장 형식 v3(`model/**`)은 **안 바뀜**(궤적은 작업공간/라이브러리 쪽).
- 읽기: `cleanObject`가 `cleanTrajectory`(모양·바퀴 수·숫자·상한·해시)로 검사 → 통과하면 복사본, 아니면 `trajectoryBroken`에 이유. 항목은 살림.
- 상한: 궤적 하나 숫자 60000개(넘으면 상태 배열을 빼고 hidden에 적고, 그래도 넘으면 구간 앞부분을 빼고 unknown에 적음). 소리 PCM은 담지 않음.

## 2. 왜
스펙 §12.1 CreativeFragment의 `captureState`·`sourceTrajectories`·`fidelityByOutput`, §12.2 3단계("socket에 sampled/recorded/not available 상태와 포착 시간 범위를 담고 해시 연결"),
§22 Storage invariant("fragment state/trajectory checksums · malformed reject"). 사용자 결정 CUT-01 정밀화("Capture·Trace·Evidence는 Closure 밖 독립 객체, 0..n 참조") 때문에 Closure 안이 아니라 옆 칸.

## 3. PK-08-library-audio에 대한 결정(D2)
- 제안된 `ObjectPart.audio` 칸은 **만들지 않고**, 같은 내용을 궤적의 `audio[]`(AudioTrack: `window: AudioWindow`(샘플 시계)·covered·gaps·disconnected·그때 넣은 규칙 값·처리기 출발 상태·같은 샘플 대조 결과)로 담는다 —
  조각 하나에 기록 체계가 둘(audio 칸·궤적)이 되지 않게(OPEN-CREATIVE/SIMPLE "중복 시스템 금지"). `audioTearItem`이 이미 이렇게 저장(이 PR).
- 구운 PCM(`baked.pcm16`)은 **이번에 안 넣음**(ASSUMPTION): localStorage 5MB에 항목 200개 — 1초 48kHz 16비트 base64 ≈ 128KB라 몇 개만 넣어도 저장이 실패한다.
  넣으려면 라이브러리 저장소를 파일/IndexedDB로 옮기는 결정(총괄·사용자)이 먼저. 그 전까지 "원래 소리와 다시 그린 소리의 같은 샘플 대조"는 **뜯을 때(탭이 아직 있을 때)** 하고 결과만 저장.

## 4. 바꾸지 않으면(승인 보류 시)
`trajectory` 칸을 빼면 저장·다시 읽기 뒤 작업대가 "기록 없음 — 미검증"만 말한다(뜯은 그 세션 안에서도 라이브러리 항목을 다시 읽으므로). 되돌리기: `cleanObject`의 두 줄과 ObjectPart 두 칸 삭제.

## 5. 시험
`trajectory.test.ts` "라이브러리에 저장 → 다시 읽기"(EXACT 유지 · 깨진 궤적은 항목 살리고 이유 · 두 번 저장해도 이유 유지) · "깨진 파일" 6종 · `library.test.ts` 기존 그대로 통과.

승인(총괄 2026-11-09): 추가형 모양 그대로 승인 — 옛 라이브러리 그대로 열림, 작품 형식 v3 불변. PK-08 audio 칸을 따로 두지 않는 결정도 승인(중복 기록 체계 금지). 구운 PCM·라이브러리 저장소 옮기기는 별도 결정(LIB-STORE-Q 후보, 사용자에게 아직 묻지 않음).
