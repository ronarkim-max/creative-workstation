# V1-SETUP-01(사용자 2026-12-04 "예시작품 5개 그것도 같이 들어가게"): 설치 프로그램에 넣을 renat-examples.zip을 만든다.
# 작품마다 폴더 하나 — integrations/artworks/demo-0N의 작품 파일(.blend·.cw.json·Pd) 그대로(.cw.json은 폴더 맨 위로) + 열기 방법(docs/working/demos/DEMO_0N.md)과 그 그림.
# 작품 파일은 고치지 않고 복사만 한다(PROGRAM-FIRST-01). 쓰기: python3 make-examples.py <저장소> <출력 zip>
import os, sys, zipfile

REPO, OUT = sys.argv[1], sys.argv[2]
NAMES = {
    1: '1 결과에서 실제 노드로 고치기',
    2: '2 소리와 3D 서로 잇기',
    3: '3 AI 후보 골라 채택하기',
    4: '4 규칙과 시뮬레이션 타임라인',
    5: '5 입력 하나에 소리와 그림',
}
GUIDE = """Renat Table 예시 작품 5개

여는 법
- Renat Table 위쪽 "열기"에서 작품 폴더 맨 위의 .cw.json을 고르면 끝입니다. Blender 장면이 있는 작품(1·2·5)도 장면까지 한 번에 열립니다.
- 무엇을 해 볼지는 각 폴더의 "열기 방법.md"에 1분 순서로 적혀 있습니다(그림 포함).

이 폴더의 작품은 마음대로 고쳐도 됩니다. Renat Table을 다시 설치해도 이미 있는 작품 폴더는 덮어쓰지 않습니다.
"""

with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('처음 읽기.txt', GUIDE.replace('\n', '\r\n').encode('utf-8-sig'))
    demos = os.path.join(REPO, 'docs/working/demos')
    for n, name in NAMES.items():
        src = os.path.join(REPO, f'integrations/artworks/demo-0{n}')
        files = 0
        for root, _, fs in os.walk(src):
            for f in sorted(fs):
                if f.startswith('build_') or f.endswith(('.py', '.ts', '.pyc')):
                    continue  # 작품을 짓던 글은 넣지 않음 — 작품 파일만
                p = os.path.join(root, f)
                rel = os.path.relpath(p, src).replace(os.sep, '/')
                if rel.startswith('project/'): rel = rel[len('project/'):]  # 작품 파일은 폴더 맨 위 — 열면 한 단계 아래 blender/의 .blend를 지문으로 찾아 함께 엶(OPEN-BLEND-NEAR-01)
                z.write(p, f'{name}/{rel}'); files += 1
        note = '> 이 폴더의 `.cw.json`을 Renat Table "열기"로 열면 Blender 장면까지 한 번에 열립니다. 아래 순서의 "가져오기" 걸음은 하지 않아도 됩니다.\n\n'
        z.writestr(f'{name}/열기 방법.md', (note + open(os.path.join(demos, f'DEMO_0{n}.md'), encoding='utf-8').read()).encode('utf-8'))
        for f in sorted(os.listdir(demos)):
            if f.startswith(f'demo-0{n}-') and f.endswith('.png'):
                z.write(os.path.join(demos, f), f'{name}/{f}')
        assert files, f'작품 파일 없음: {src}'
print('OK', OUT, os.path.getsize(OUT))
