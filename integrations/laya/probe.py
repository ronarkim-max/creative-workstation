"""설치 확인: Laya Router로 한국어·영어 요청 두 개를 묻고 답의 모양 전체를 probe.json에 남김(실행기 server.py가 답 열쇠를 맞추려고)."""
import json, os, time
os.environ.setdefault("USE_TF", "0")
from laya import Router
crit = {"value": "change a number or parameter", "structure": "add or rewire nodes", "explore": "try many random variations", "open": "open-ended creative writing or code"}
q = {"task_type": {"type": "choice", "instructions": "Which kind of creative-tool task is this request?", "criteria": crit}}
r = Router()
out = []
for text in ["필터 컷오프를 400으로 낮춰줘", "make a brand new generative piece with code"]:
    t = time.time(); res = r.predict(text, q); ms = (time.time() - t) * 1000
    out.append({"text": text, "ms": round(ms, 1), "result": json.loads(json.dumps(res, default=str))})
json.dump(out, open(os.path.join(os.path.dirname(__file__), "probe.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("probe ok")
