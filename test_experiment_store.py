"""Run with python -m unittest. Uses a disposable local database."""
import json
import sqlite3
import tempfile
import threading
import unittest
import urllib.request
from pathlib import Path
from contextlib import closing
from urllib.error import HTTPError

from experiment_store import Store, make_server


class ExperimentTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name) / "test.sqlite3"
        self.store = Store(self.path)
        self.record = dict(plan={"name": "A", "items": []}, fleet=3, width=12,
                           orders=[dict(id="LF-001", sku="SKU-A", qty=2, release=0)],
                           date="2026-12-29T10:00:00Z", metres=51.25, finish=98,
                           shipped=76, capacity=120)

    def test_fleet_range(self):
        for count in (5, 10, 12):
            self.store.save(dict(self.record, fleet=count))
        self.assertEqual({s["fleet"] for s in self.store.recent()}, {5, 10, 12})
        for count in (0, 13, 2.5, True):
            with self.assertRaises(ValueError):
                self.store.save(dict(self.record, fleet=count))

    def test_reopen(self):
        self.store.save(self.record)
        self.assertEqual(Store(self.path).recent(), [dict(self.record, key=1)])

    def test_duplicate_rolls_back(self):
        self.record["orders"] *= 2
        with self.assertRaises(sqlite3.IntegrityError):
            self.store.save(self.record)
        self.assertEqual(self.store.recent(), [])
        with closing(sqlite3.connect(self.path)) as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM orders").fetchone()[0], 0)

    def test_api(self):
        with make_server(self.path) as server:
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                page, token = server.page.split("#store=")
                url = page + "experiments"
                with self.assertRaises(HTTPError) as failure:
                    urllib.request.urlopen(url, timeout=3)
                self.assertEqual(failure.exception.code, 403)
                req = urllib.request.Request(url, json.dumps(self.record).encode(),
                                             {"X-LoopFork": token})
                with urllib.request.urlopen(req, timeout=3) as response:
                    self.assertEqual(response.status, 201)
                self.assertEqual(self.store.recent()[0]["orders"], self.record["orders"])
            finally:
                server.shutdown()
                thread.join()
