"""Loopback-only experiment store. Run desktop.py to connect the offline UI."""
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import secrets
import sqlite3
from contextlib import closing
from urllib.parse import urlsplit

DB = Path.home() / "LoopFork" / "experiments.sqlite3"


class Store:
    def __init__(self, path=DB):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with closing(sqlite3.connect(self.path)) as db:
            db.executescript("""
            CREATE TABLE IF NOT EXISTS experiments(
              id INTEGER PRIMARY KEY, saved_at TEXT NOT NULL, plan_name TEXT NOT NULL,
              fleet INTEGER NOT NULL, clearance_dm INTEGER NOT NULL, pallets INTEGER NOT NULL,
              capacity INTEGER NOT NULL, distance_m REAL NOT NULL,
              shipped_s REAL NOT NULL, finish_s REAL NOT NULL, snapshot TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS orders(
              experiment_id INTEGER REFERENCES experiments(id), order_id TEXT NOT NULL,
              sku TEXT NOT NULL, pallets INTEGER NOT NULL, release_s INTEGER NOT NULL,
              PRIMARY KEY(experiment_id,order_id));
            """)

    def save(self, s):
        rows = s["orders"]
        if not isinstance(rows, list) or not 1 <= len(rows) <= 300:
            raise ValueError("Invalid order count")
        if not all(isinstance(r["id"], str) and isinstance(r["sku"], str)
                   and type(r["qty"]) is int and r["qty"] > 0
                   and type(r["release"]) is int and 0 <= r["release"] <= 86400 for r in rows):
            raise ValueError("Invalid order data")
        qty = sum(r["qty"] for r in rows)
        if qty > 300 or type(s["fleet"]) is not int or not 1 <= s["fleet"] <= 12 or s["width"] not in (8, 10, 12, 16):
            raise ValueError("Invalid parameters")
        with closing(sqlite3.connect(self.path)) as db, db:
            key = db.execute("""INSERT INTO experiments
                (saved_at,plan_name,fleet,clearance_dm,pallets,capacity,distance_m,shipped_s,finish_s,snapshot)
                VALUES (?,?,?,?,?,?,?,?,?,?)""",
                (s["date"],s["plan"]["name"],s["fleet"],s["width"],qty,s["capacity"],
                 s["metres"],s["shipped"],s["finish"],json.dumps(s,ensure_ascii=False))).lastrowid
            db.executemany("INSERT INTO orders VALUES (?,?,?,?,?)",
                           [(key,r["id"],r["sku"],r["qty"],r["release"]) for r in rows])
            return key

    def recent(self):
        with closing(sqlite3.connect(self.path)) as db:
            return [dict(json.loads(row), key=key) for key,row in db.execute(
                "SELECT id,snapshot FROM experiments ORDER BY id DESC LIMIT 100")]


def make_server(path=DB):
    store = Store(path)
    token = secrets.token_urlsafe(32)
    html = Path(__file__).with_name("LoopFork.html").read_bytes()

    class Handler(BaseHTTPRequestHandler):
        def reply(self, code, data=b"", content_type="application/json"):
            self.send_response(code)
            self.send_header("Content-Type", content_type)
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Frame-Options", "DENY")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def allowed(self):
            return (self.headers.get("Host") == host
                    and self.headers.get("Origin", origin) == origin
                    and self.headers.get("X-LoopFork") == token
                    and self.path == "/experiments")

        def do_GET(self):
            if self.headers.get("Host") == host and urlsplit(self.path).path == "/":
                return self.reply(200, html, "text/html; charset=utf-8")
            if not self.allowed():
                return self.reply(403)
            self.reply(200, json.dumps(store.recent(), ensure_ascii=False).encode())

        def do_POST(self):
            if not self.allowed():
                return self.reply(403)
            try:
                size = int(self.headers.get("Content-Length", "0"))
                if not 1 <= size <= 500000:
                    return self.reply(413)
                key = store.save(json.loads(self.rfile.read(size)))
            except (ValueError, KeyError, TypeError, sqlite3.Error, OverflowError):
                return self.reply(400)
            self.reply(201, json.dumps({"key":key}).encode())

        def log_message(self, *args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    host = f"127.0.0.1:{server.server_port}"
    origin = "http://" + host
    server.page = origin + "/#store=" + token
    return server
