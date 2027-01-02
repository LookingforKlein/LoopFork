"""Build the offline page, including vendor attribution."""
import json
import base64
from random import Random
from pathlib import Path
from model import ROAD, PICKS, FLEETS, simulate

base = Path(__file__).parent


def read(name):
    return (base / name).read_text(encoding="utf8")


rng = Random(42)
data = dict(road=ROAD, picks=PICKS, orders=[rng.choice(PICKS) for _ in range(60)])
for drop in (8, 4):
    data[drop] = [simulate(n, drop=drop) for n in FLEETS]

page = read("viewer.html").replace("/*EDITOR*/", read("editor.js"))
page = page.replace("/*ROUTING*/", read("routing.js"))
page = page.replace("/*MONITOR*/", read("monitor.js"))
page = page.replace("/*STOCK*/", read("inventory.js")+"\n"+read("stock_panel.js"))
page = page.replace("/*ACCESS*/", json.dumps(json.loads(read("examples/all-access.json"))["layout"]))
cad = read("cad.js").replace("/*DXF_TEMPLATE*/null", json.dumps(read("cad_template.txt")))
history = read("history.js").replace("/*TEMPLATE64*/",base64.b64encode((base/"examples/orders.xlsx").read_bytes()).decode())
stock_editor = read("stock_editor.js").replace("/*STOCK64*/", base64.b64encode((base/"examples/inventory.xlsx").read_bytes()).decode())
fleet_worker = "\n".join(read(name) for name in ("metric_flow.js", "fleet_search.js", "fleet_worker.js"))
fleet_panel = read("fleet_panel.js").replace("/*FLEET_SOURCE*/''", json.dumps(fleet_worker, ensure_ascii=False))
planner = read("planner.js").replace("/*MARKUP*/", json.dumps(read("planner.html").replace("<!--FLEET-->",read("fleet_panel.html")).replace("<!--COST-->",read("cost_panel.html")).replace("<!--DIAG-->",read("diagnostic_panel.html")).replace("<!--STOCK_EDITOR-->", read("stock_editor.html")).replace("<!--HISTORY-->",read("history.html")).replace("<!--CAD-->", read("cad_dialog.html")), ensure_ascii=False))
page = page.replace("/*PLANNER*/", read("geometry.js")+"\n"+cad+"\n"+read("cad_panel.js")+"\n"+read("metric_flow.js")+"\n"+read("orders.js")+"\n"+history+"\n"+stock_editor+"\n"+read("diagnostics.js")+"\n"+read("diagnostic_panel.js")+"\n"+read("economics.js")+"\n"+read("cost_panel.js")+"\n"+read("fleet_search.js")+"\n"+fleet_panel+"\n"+read("flow_panel.js")+"\n"+read("planner3d.js")+"\n"+planner)
engine = "/*" + read("vendor/THREE-LICENSE.txt") + "*/\n" + read("vendor/three.min.js")
page = page.replace("/*ENGINE*/", engine).replace("/*SCENE*/", read("scene.js"))
page = page.replace("/*DATA*/", json.dumps(data, separators=(",", ":")))
(base / "LoopFork.html").write_text(page, encoding="utf8")
