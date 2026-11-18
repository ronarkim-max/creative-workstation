# 2,400박

시퀀서의 박, 직접 연주한 값, 작품 씨앗에서 뽑은 값이 차례로 같은 Blender 입력을 움직인다. 가지의 실제 면적이 FM 베이스의 변조 지수를 바꾼다. 800박과 1,600박에서 자율 변화의 범위와 허용 박을 바꿨다.

## 재현

Node와 Blender가 준비된 작업 환경에서 이 폴더의 `render-score.mjs`를 실행하고 새 출력 파일 경로를 넘긴다. 저장된 작품과 시험용 장면 사본을 읽어 24 kHz 모노 Float32 LE 소리를 출력한다. 표준 출력 파일의 해시는 `measurements.json`에 있다. 실제 장치를 쓰는 측정은 포함하지 않는다.

```sh
node render-score.mjs /tmp/2400-beats.f32
ffmpeg -f f32le -ar 24000 -ac 1 -i /tmp/2400-beats.f32 2400-beats.wav
```

20분 렌더는 박마다 한 번 장면을 평가했다. 재생 중 전환 시험은 별도로 벽시계와 실제 Blender 응답을 사용했다. 과부하 시험은 입력 1,000개를 연달아 넣고 마지막 값이 물체에 도착했는지 확인했다. `three-voice.json`은 주파수 구간별 원인 추적에 사용한 별도 작품이다.

**Implemented by / Reviewed by** Codex 구현·자체 검토. **Verified with** Linux Blender 4.3.2, 실제 앱의 오디오 DSP와 프로젝트 명령 경로. **Remaining risks** Windows 배포본, 장치 출력과 사람의 청취 검증. **Approval pending** 기존 배포·실기기 승인 항목.
