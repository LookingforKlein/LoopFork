"""Optional browser smoke test. Requires Python Playwright and Chromium."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.environ.get("CHROMIUM_PATH"),
        args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    )
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.set_default_timeout(60000)
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.goto(Path(__file__).with_name("LoopFork.html").resolve().as_uri())

    def control(name):
        return page.locator("#planner #" + name)

    def seek(tick):
        control("seek").evaluate(
            "(e,t)=>{e.value=t;e.dispatchEvent(new Event('input'))}", tick
        )

    # Count only instanced meshes, excluding the textured ground and route line.
    page.evaluate("""() => {
        const gl = WebGL2RenderingContext.prototype
        const original = gl.drawElementsInstanced
        window.faces = 0
        gl.drawElementsInstanced = function(mode,n,type,offset,count){
            window.faces += count*n/3
            return original.apply(this,arguments)
        }
    }""")
    control("orbit").click()
    assert control("space").is_visible()
    page.click("#simulate")
    control("fleetAGV").select_option("6")
    counts = []
    for lite in [False, True]:
        control("lite3D").set_checked(lite)
        page.evaluate("window.faces=0")
        seek(952)
        counts.append(page.evaluate("window.faces"))
    print("Instanced triangles at 238 s, standard and lightweight", counts)
    assert 0 < counts[1] < counts[0]
    control("lite3D").uncheck()
    badge = control("vehicleTags button:visible").first
    vehicle = int(badge.inner_text()) - 1
    badge.click()
    assert control("follow").input_value() == str(vehicle)
    control("overhead").click()
    rect = control("space").bounding_box()
    # R01 centre on the default 32 x 20 m plan, with 0.1 m margins.
    scale = .91 * min(rect["width"] / 322, rect["height"] / 202)
    x = rect["x"] + rect["width"] / 2
    y = rect["y"] + rect["height"] / 2
    page.mouse.click(x - 110 * scale, y - 62.5 * scale)
    assert control("liveRack").input_value() == "0"
    control("wallToggle").uncheck()
    for button in ("left", "right"):
        page.mouse.move(x, y)
        page.mouse.down(button=button)
        page.mouse.move(x + 100, y + 20)
        page.mouse.up(button=button)
    page.mouse.wheel(0, -300)
    control("fit").click()
    seek(9999999)
    assert control("vehicleTags button:visible").count() == 0
    control("top").click()
    assert control("cameraBar").is_hidden()
    assert not errors, errors
    browser.close()
    print("3D checks passed")
