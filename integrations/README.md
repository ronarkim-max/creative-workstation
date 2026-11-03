# CONNECT-001 — 실제 연결 시제품

이 연결은 고정된 시험 값의 왕복과 AI 제안 검토를 구현한다. 임의 Max/TD/Blender 작품의 전체 구조 편집·파일 호환·외부 Undo를 구현한 것은 아니다.

## 로컬 AI

기존 Ollama가 `127.0.0.1:11434`에서 실행되고 기존 `qwen3:4b-instruct` 모델이 있어야 한다. 앱은 모델을 다운로드하거나 cloud API를 호출하지 않는다. 모델은 초기 연결 검증용이며 최종 제품 모델로 확정하지 않았다. 요청할 변경을 적고 제안을 받은 다음 변경 검토에서 적용/거부한다. AI는 수치 매개변수만 제안할 수 있고 코드를 실행하지 않는다. 현재 32개 매개변수, 한 번에 8개 변경, 90초 응답 제한이다.

## Max 9

`creative_workstation.maxpat`를 Max에서 열고 **script start**를 누른다. 내장 Node for Max로 `127.0.0.1:7400`에서 `/cw/amount` OSC float를 받는다. 숫자 표시가 실제 Max 수신값이다. npm 설치는 필요 없다. **script stop** 또는 패치 종료로 수신을 중단한다. 현재 사용자 작품이나 오디오 장치로 연결하지 않는다.

## TouchDesigner

새 전용 프로젝트에서 `touchdesigner_setup.py`를 Python Textport로 실행한다. `/cw_probe`만 새로 만들며 같은 이름이 있으면 거부한다. OSC In DAT는 `127.0.0.1:7401`에 바인딩하며 amount CHOP 값과 preview TOP의 빨간색 성분을 바꾼다. `creative_workstation.toe`에 수신 예제를 저장했다. 앱의 전송 완료 표시는 상대 수신 확인이 아니다.

### 꽂은 움직임 실시간 받기 (2026-11-03)

앱에서 라이브러리 움직임을 3D 물체에 꽂은 뒤 "꽂힌 것" 패널의 **TouchDesigner로 계속 보내기**를 켜면, 첫 3D 물체의 속도 배율(1 = 원래 속도, 0 = 멈춤, 상한 16)이 `/cw/motion` float로 초당 약 30번 `127.0.0.1:7401`에 간다. 결과 화면이 보일 때만 보내고, 꽂은 것을 다 빼면 저절로 멈춘다.

`touchdesigner_setup.py`를 새 전용 프로젝트에서 실행하면 `/cw_probe/motion` CHOP에 값이 들어오고, `/cw_probe/spin`(Speed CHOP)이 그 값을 시간에 따라 더해 회전량처럼 쓸 수 있다. 내 네트워크 어디서든 `op('/cw_probe/motion')['motion']`로 가져다 쓰면 된다.

- **주의**: 저장소의 `creative_workstation.toe`는 예전(`/cw/amount`만) 예제다. 움직임 받기는 스크립트로 새로 만든 프로젝트에서 쓴다.
- **검증 범위**: 앱→데스크톱 연결 다리→UDP 127.0.0.1:7401까지 실제 바이트 수신을 자동 시험으로 확인했고, TD 콜백의 값 걸러내기 로직은 가짜 TD로 확인했다. **실제 TouchDesigner 안에서 이 스크립트를 실행해 본 적은 아직 없다**(Speed CHOP 연결 포함).

## Blender 5.2

전용 새 장면에서 `blender_bridge.py`를 실행한다. 별도 실행 예:

```
blender --factory-startup --python integrations/blender_bridge.py
```

`CW_Probe` 시험 큐브를 만들며 기존 같은 이름의 물체가 있으면 중단한다. `127.0.0.1:7402`로 inspect/set만 받는다. Amount 0..1을 큐브 스케일 0.5..2.5에 매핑한다. 임의 코드/파일/물체 이름은 받지 않는다. 앱에서 Blender 상태 확인/전송으로 실제 응답을 확인한다. 장면을 다시 열면 수신을 다시 시작해야 한다. 로컬 문서 Undo는 외부 큐브를 되돌리지 않으므로 복구할 문서 값을 명시적으로 다시 전송한다.

로컬 수신기는 인증된 다중 사용자 서비스가 아니다. 같은 PC에서 실행되는 다른 프로세스도 시험 값에 접근할 수 있다. 인터넷/LAN 수신·방화벽 변경·서비스 등록은 사용하지 않는다.
