"""Renat Table — Laya 실행기 (LAYA-01, 2026-11-16)

같은 컴퓨터(127.0.0.1)에서만 듣는 작은 HTTP 실행기. 앱(desktop/connections-laya.cjs)이 부른다.
  GET  /health   → {"ok": true, "model": "laya", "loaded": [...]}
  POST /classify {"text": "...", "labels": [{"id": "...", "description": "..."}], "instructions"?: "..."}
               → {"id": "<고른 id>", "score": 0..1, "model": "laya/<checkpoint>", "scores": {id: p}?, "ms": n}

- Laya(convaiinnovations/laya, Apache-2.0)의 choice 질문 하나로 바꿔 묻는다: criteria = {id: description}.
- 한국어 등 비라틴 글은 Laya Router가 multilingual 체크포인트로 보낸다(모델 카드: 영어 체크포인트는 비라틴 글에서 무너짐).
- 공식 `laya-serve`는 0.0.0.0에 인증 없이 열리므로 쓰지 않는다 — 이 실행기는 127.0.0.1만 연다.
- 바깥에서 받은 글을 실행하지 않는다. 모델 가중치는 처음 한 번 Hugging Face에서 받아 캐시에 둔다.

실행: (venv) python server.py [--port 8765] [--preload]
"""
import argparse
import json
import os
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

os.environ.setdefault("USE_TF", "0")  # 모델 카드: transformers가 TensorFlow를 찾다 멈추는 일을 막음

ROUTER = None
LOADED = []
MAX_BODY = 64 * 1024
MAX_LABELS = 32


def router():
    global ROUTER
    if ROUTER is None:
        from laya import Router  # 늦게 가져옴: /health는 모델 없이도 답함

        ROUTER = Router()
    return ROUTER


def pick_score(ans, chosen, criteria):
    """답 모양이 판마다 조금 다를 수 있어 아는 열쇠를 차례로 본다. 확신을 못 찾으면 None(앱이 문턱 판단에 안 씀)."""
    scores = None
    for k in ("probs", "probabilities", "scores", "distribution"):
        v = ans.get(k) if isinstance(ans, dict) else None
        if isinstance(v, dict):
            scores = {str(a): float(b) for a, b in v.items() if a in criteria}
            break
        if isinstance(v, list) and len(v) == len(criteria):
            scores = {k2: float(p) for k2, p in zip(criteria.keys(), v)}
            break
    conf = None
    # laya 0.4.34 실측(probe.json): answer_confidence = 고른 답의 확률, confidence = 보정된 결정 확신(더 낮게 나옴) — score는 앞의 것
    for k in ("answer_confidence", "confidence", "prob", "probability", "p"):
        v = ans.get(k) if isinstance(ans, dict) else None
        if isinstance(v, (int, float)):
            conf = float(v)
            break
    if conf is None and scores and chosen in scores:
        conf = scores[chosen]
    return conf, scores


class Handler(BaseHTTPRequestHandler):
    server_version = "RenatLaya/1"

    def log_message(self, fmt, *args):  # 요청 글은 남기지 않음(개인 정보) · pythonw(창 없음)면 stderr가 없음
        if sys.stderr:
            sys.stderr.write("[laya] %s %s\n" % (self.command, self.path))

    def send(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            return self.send(200, {"ok": True, "model": "laya", "loaded": LOADED})
        return self.send(404, {"error": "not found"})

    def do_POST(self):
        if self.path != "/classify":
            return self.send(404, {"error": "not found"})
        n = int(self.headers.get("Content-Length") or 0)
        if n <= 0 or n > MAX_BODY:
            return self.send(413, {"error": "body size"})
        try:
            req = json.loads(self.rfile.read(n).decode("utf-8"))
            text = str(req["text"])[:4000]
            labels = req["labels"][:MAX_LABELS]
            criteria = {str(l["id"]): str(l.get("description") or l["id"])[:300] for l in labels}
            if len(criteria) < 2:
                raise ValueError("labels: 2개 이상")
        except Exception as e:  # noqa: BLE001
            return self.send(422, {"error": "bad request: %s" % e})
        instructions = str(req.get("instructions") or "Which kind of creative-tool task is this request?")[:500]
        q = {"task_type": {"type": "choice", "instructions": instructions, "criteria": criteria}}
        t0 = time.time()
        try:
            res = router().predict(text, q)
        except Exception as e:  # noqa: BLE001
            return self.send(500, {"error": "laya: %s" % e})
        ans = (res.get("answers") or {}).get("task_type") or {}
        chosen = ans.get("choice") if isinstance(ans, dict) else None
        if chosen not in criteria:
            return self.send(500, {"error": "laya: no choice", "raw": str(ans)[:300]})
        conf, scores = pick_score(ans, chosen, criteria)
        rt = (res.get("routing") or {}).get("model") or "auto"
        if rt not in LOADED:
            LOADED.append(rt)
        if conf is None:
            return self.send(500, {"error": "laya: no confidence in answer", "raw": str(ans)[:300]})
        out = {"id": chosen, "score": max(0.0, min(1.0, conf)), "model": "laya/%s" % rt, "ms": round((time.time() - t0) * 1000, 1)}
        if isinstance(ans.get("confidence"), (int, float)):
            out["decision_confidence"] = float(ans["confidence"])
        if scores:
            out["scores"] = scores
        return self.send(200, out)


def main():
    if sys.stderr is None or sys.stdout is None:  # pythonw(창 없음): 오류·시작 기록을 이 폴더 server.log로(요청 글은 안 남김)
        f = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "server.log"), "a", encoding="utf-8", buffering=1)
        sys.stderr = sys.stderr or f
        sys.stdout = sys.stdout or f
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=int(os.environ.get("CW_LAYA_PORT", "8765")))
    ap.add_argument("--preload", action="store_true", help="시작할 때 모델을 미리 올림(첫 답이 빨라짐)")
    a = ap.parse_args()
    if a.preload:
        router().predict("warm up", {"t": {"type": "choice", "instructions": "x", "criteria": {"a": "a", "b": "b"}}})
        router().predict("준비", {"t": {"type": "choice", "instructions": "x", "criteria": {"a": "a", "b": "b"}}})
    srv = ThreadingHTTPServer(("127.0.0.1", a.port), Handler)  # 같은 컴퓨터만
    print("Laya 실행기: http://127.0.0.1:%d (Ctrl+C로 멈춤)" % a.port, flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
