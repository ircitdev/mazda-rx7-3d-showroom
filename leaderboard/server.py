#!/usr/bin/env python3
"""Minimal zero-dependency Top-10 leaderboard API for Mazda RX-7 3D Showroom."""
import json
import os
import re
import sqlite3
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

DB_PATH = os.environ.get("LEADERBOARD_DB", os.path.join(os.path.dirname(__file__), "scores.db"))
HOST = os.environ.get("LEADERBOARD_HOST", "127.0.0.1")
PORT = int(os.environ.get("LEADERBOARD_PORT", "8891"))
VALID_TRIMS = {"street": "Street", "track": "Track Spec", "timeattack": "Time Attack"}

db_lock = threading.Lock()


def init_db():
    with db_lock:
        conn = sqlite3.connect(DB_PATH)
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS scores (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name_key TEXT UNIQUE NOT NULL,
                name TEXT NOT NULL,
                score INTEGER NOT NULL,
                trim TEXT NOT NULL DEFAULT 'Track Spec',
                updated_at INTEGER NOT NULL
            )
            """
        )
        conn.execute("CREATE INDEX IF NOT EXISTS idx_scores_desc ON scores(score DESC, updated_at ASC)")
        conn.commit()
        conn.close()


def get_top10():
    with db_lock:
        conn = sqlite3.connect(DB_PATH)
        rows = conn.execute(
            "SELECT name, score, trim, updated_at FROM scores WHERE score > 0 ORDER BY score DESC, updated_at ASC LIMIT 10"
        ).fetchall()
        conn.close()
    return [
        {"rank": idx + 1, "name": r[0], "score": r[1], "trim": r[2], "updated_at": r[3]}
        for idx, r in enumerate(rows)
    ]


def save_score(raw_name, raw_score, raw_trim):
    name = re.sub(r"[<>\"'\\]", "", str(raw_name or "")).strip()
    name = re.sub(r"\s+", " ", name)[:20] or "Гость"
    name_key = name.lower()

    try:
        score = int(round(float(raw_score)))
    except Exception:
        return None
    if score <= 0 or score > 9999999:
        return None

    trim = VALID_TRIMS.get(str(raw_trim or "").lower(), "Track Spec")
    now = int(time.time())

    with db_lock:
        conn = sqlite3.connect(DB_PATH)
        row = conn.execute("SELECT score FROM scores WHERE name_key = ?", (name_key,)).fetchone()
        if row is None:
            conn.execute(
                "INSERT INTO scores (name_key, name, score, trim, updated_at) VALUES (?, ?, ?, ?, ?)",
                (name_key, name, score, trim, now),
            )
        elif score > row[0]:
            conn.execute(
                "UPDATE scores SET name = ?, score = ?, trim = ?, updated_at = ? WHERE name_key = ?",
                (name, score, trim, now, name_key),
            )
        conn.commit()
        best_score = max(score, row[0]) if row else score
        rank = conn.execute("SELECT COUNT(*) + 1 FROM scores WHERE score > ?", (best_score,)).fetchone()[0]
        conn.close()

    return {"name": name, "best": best_score, "rank": rank, "top": get_top10()}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def _send_json(self, code, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.startswith("/api/leaderboard"):
            self._send_json(200, {"ok": True, "top": get_top10()})
        elif self.path == "/api/health":
            self._send_json(200, {"ok": True})
        else:
            self._send_json(404, {"ok": False, "error": "not_found"})

    def do_POST(self):
        if not self.path.startswith("/api/score"):
            self._send_json(404, {"ok": False, "error": "not_found"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > 4096:
                self._send_json(400, {"ok": False, "error": "bad_length"})
                return
            data = json.loads(self.rfile.read(length).decode("utf-8"))
        except Exception:
            self._send_json(400, {"ok": False, "error": "bad_json"})
            return

        res = save_score(data.get("name"), data.get("score"), data.get("trim"))
        if res is None:
            self._send_json(400, {"ok": False, "error": "invalid_score"})
            return
        self._send_json(200, {"ok": True, **res})


if __name__ == "__main__":
    init_db()
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
