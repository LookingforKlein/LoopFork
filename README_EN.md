# LoopFork 0.3.0
[中文](README.md)

Open LoopFork.html offline, or run desktop.py with Python 3.10+ on Windows to launch an Edge or Chrome app window. No Python packages are required. The interface is in Chinese.

## Try it

- Click 俯视编辑 (plan view). Drag a rack to an empty cell, or select an item from the left and click a cell to replace its contents. The grid has 8 columns and 5 rows. Each cell measures 2 × 1.6 metres.
- Use 导出布局 to save the grid before closing. Use 导入布局 to load examples/aisle.json. 三维预览 switches to 3D. Click 播放 to play.
- Compare 7 and 8 vehicles for 60 jobs with a single unloading bay. For seed 42, both finish in 659 seconds with 8-second unloading. With 4-second unloading they take 609 and 541 seconds respectively.

## Scope and development

The grid is visual only. Vehicles follow a fixed 56 m one-way loop at 1 m/s. Each job uses one of four pickup points and takes 5 seconds to load. Vehicles wait if the next cell is occupied at the start of the second. Replay uses Python-generated frames. The interior layout does not affect routes, inventory or elapsed time.

Run `python -m unittest` to check the model, `python experiment.py` to regenerate results.csv and `python build.py` to rebuild LoopFork.html after editing source files. Three.js is bundled under its MIT license in vendor. No license has been selected for the project itself.
