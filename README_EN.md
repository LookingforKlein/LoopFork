# LoopFork · Warehouse simulation and AGV routing

![LoopFork](docs/brand.svg)

[中文](README.md) · [Download ZIP](https://github.com/LookingforKlein/LoopFork/archive/refs/heads/main.zip)

Extract the archive and open LoopFork.html offline. On Windows, run desktop.py in PyCharm for an Edge or Chrome app window. The interface is in Chinese. Use 切换轻量模式 for the Canvas fallback.

![Warehouse replay](docs/preview.png)

## Try the experiment

With 8 vehicles and 60 orders (seed 42), switch between A* and 固定环线 (outer loop). At 8 seconds per unload, the default shortcuts save 2 seconds (659 to 657). At 4 seconds, they save 44 seconds (541 to 497). Export both strategies using 导出 CSV.

Select 俯视编辑, then 规划通道. Paint a path from the top row to the bottom, moving down or right. Only painted cells are drivable. Click 三维预览 and 播放 to replay. Export your grid with 导出布局 before closing. Import examples/shortcuts.json via 导入布局.

## Model and verification

Python builds the fixed-loop baseline. The browser uses A* on a directed graph with one-second edges of at most one metre. Vehicles use a shortest path to pickup and return along the perimeter. Merging vehicles reserve vacant nodes with rotating priority. The model checks discrete node occupancy, not physical clearances. No real-time rerouting or inventory is simulated.

Run `python -m unittest`, `python build.py`, then optionally `node test_routing.js` for 56 routing scenarios. Run `python experiment.py` to regenerate the separate loop-only results.csv. Three.js is bundled under its MIT license in vendor. The project itself has no license selected yet.
