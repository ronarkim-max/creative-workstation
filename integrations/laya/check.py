"""실행기 확인: /health와 /classify를 실제로 불러 check.json에 남김(앱 다리와 같은 요청 모양)."""
import json, os, time, urllib.request
port = int(os.environ.get("CW_LAYA_PORT", "8765"))
base = "http://127.0.0.1:%d" % port
out = {}
for _ in range(120):
    try:
        out["health"] = json.loads(urllib.request.urlopen(base + "/health", timeout=3).read()); break
    except Exception as e:  # noqa: BLE001
        out["health_err"] = str(e); time.sleep(2)
labels = [{"id": "value", "description": "change one number or parameter of an existing thing"},
          {"id": "structure", "description": "add, remove or rewire nodes and connections"},
          {"id": "explore", "description": "try many varied versions without a target"},
          {"id": "open", "description": "open-ended new creation or writing code"}]
out["cases"] = []
for text in ["리버브를 좀 더 길게", "드럼 트랙에 딜레이를 연결해 줘", "아무렇게나 열 가지 버전 만들어 봐", "새 생성 음악 코드를 짜 줘"]:
    req = urllib.request.Request(base + "/classify", data=json.dumps({"text": text, "labels": labels}).encode(), headers={"Content-Type": "application/json"})
    t = time.time()
    try:
        r = json.loads(urllib.request.urlopen(req, timeout=120).read())
    except Exception as e:  # noqa: BLE001
        r = {"error": str(e)}
    r["wall_ms"] = round((time.time() - t) * 1000, 1); r["text"] = text
    out["cases"].append(r)
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "check.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
