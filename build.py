"""Build the offline page, including vendor attribution."""
import json
from pathlib import Path
from model import ROAD, PICKS, FLEETS, simulate

base = Path(__file__).parent


def read(name):
    return (base / name).read_text(encoding="utf8")


data = dict(road=ROAD, picks=PICKS)
for drop in (8, 4):
    data[drop] = [simulate(n, drop=drop) for n in FLEETS]

page = read("viewer.html").replace("/*EDITOR*/", read("editor.js"))
engine = "/*" + read("vendor/THREE-LICENSE.txt") + "*/\n" + read("vendor/three.min.js")
page = page.replace("/*ENGINE*/", engine).replace("/*SCENE*/", read("scene.js"))
page = page.replace("/*DATA*/", json.dumps(data, separators=(",", ":")))
(base / "LoopFork.html").write_text(page, encoding="utf8")
