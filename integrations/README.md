# CONNECT-001 — 실제 연결 시제품

이 연결은 고정된 시험 값의 왕복과 AI 제안 검토를 구현한다. 임의 Max/TD/Blender 작품의 전체 구조 편집·파일 호환·외부 Undo를 구현한 것은 아니다.

## 로컬 AI

기존 Ollama가 `127.0.0.1:11434`에서 실행되고 기존 `qwen3:4b-instruct` 모델이 있어야 한다. 앱은 모델을 다운로드하거나 cloud API를 호출하지 않는다. 모델은 초기 연결 검증용이며 최종 제품 모델로 확정하지 않았다. 요청할 변경을 적고 제안을 받은 다음 변경 검토에서 적용/거부한다. AI는 수치 매개변수만 제안할 수 있고 코드를 실행하지 않는다. 현재 32개 매개변수, 한 번에 8개 변경, 90초 응답 제한이다.

## Max 9

`creative_workstation.maxpat`를 Max에서 열고 **script start**를 누른다. 내장 Node for Max로 `127.0.0.1:7400`에서 `/cw/amount` OSC float를 받는다. 숫자 표시가 실제 Max 수신값이다. npm 설치는 필요 없다. **script stop** 또는 패치 종료로 수신을 중단한다. 현재 사용자 작품이나 오디오 장치로 연결하지 않는다.

## TouchDesigner

새 전용 프로젝트에서 `touchdesigner_setup.py`를 Python Textport로 실행한다. `/cw_probe`만 새로 만들며 같은 이름이 있으면 거부한다. OSC In DAT는 `127.0.0.1:7401`에 바인딩하며 amount CHOP 값과 preview TOP의 빨간색 성분을 바꾼다. `creative_workstation.toe`에 수신 예제를 저장했다. 앱의 전송 완료 표시는 상대 수신 확인이 아니다.

## Blender 5.2

전용 새 장면에서 `blender_bridge.py`를 실행한다. 별도 실행 예:

```
blender --factory-startup --python integrations/blender_bridge.py
```

`CW_Probe` 시험 큐브를 만들며 기존 같은 이름의 물체가 있으면 중단한다. `127.0.0.1:7402`로 inspect/set만 받는다. Amount 0..1을 큐브 스케일 0.5..2.5에 매핑한다. 임의 코드/파일/물체 이름은 받지 않는다. 앱에서 Blender 상태 확인/전송으로 실제 응답을 확인한다. 장면을 다시 열면 수신을 다시 시작해야 한다. 로컬 문서 Undo는 외부 큐브를 되돌리지 않으므로 복구할 문서 값을 명시적으로 다시 전송한다.

로컬 수신기는 인증된 다중 사용자 서비스가 아니다. 같은 PC에서 실행되는 다른 프로세스도 시험 값에 접근할 수 있다. 인터넷/LAN 수신·방화벽 변경·서비스 등록은 사용하지 않는다.
