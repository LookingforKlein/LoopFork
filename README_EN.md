# LoopFork · Warehouse simulation and AGV routing

![LoopFork](docs/brand.svg)

[中文](README.md) · [Download ZIP](https://github.com/LookingforKlein/LoopFork/archive/refs/heads/main.zip)

Extract the archive and open LoopFork.html offline. On Windows, run desktop.py in PyCharm for an Edge or Chrome app window. The interface is in Chinese. Use 切换轻量模式 for the Canvas fallback.

## v0.17 · Fleet sizing

Start a free-layout simulation and click 优化 AGV 数量. LoopFork simulates 1–12 vehicles on identical orders and screens for daily capacity and total equipment budget. Compare minimum annual cost, fastest return and minimum cost within a time tolerance of the fastest feasible return. Stars mark non-dominated cost/time pairs. Negative time savings mean an extra vehicle slowed the batch.

For default A at 10 batches/day, 2 vehicles minimize cost, 8 are fastest and 7 minimize cost within 5% of the fastest. Applying a selection reruns playback and saves the daily target. Budget and tolerance are temporary filters. Export the CSV for all candidates. Run `node test_fleet_search.js` for the regression cases.

![Fleet sizing](docs/fleet.png)

## v0.16 · Cost and capacity comparison

Open 经济性分析 to compare layouts against an outsourced service using editable illustrative CNY prices. The model repeats the current order batch, using total fleet distance and return time. Batches may span consecutive shifts but not days. Infeasible plans are excluded from ranking. Capacity excludes charging and downtime.

Annual cost includes rent, staffing, maintenance, distance-based electricity and straight-line equipment allocation. Simple payback instead uses annual cash savings against outsourcing. The chart compares annual costs and flags crossover volumes beyond capacity. These are teaching assumptions without discounting, taxes or replacement.

Save the shared inputs and export plan JSON. Restore fleet, clearance and orders separately. CSV includes calculation inputs, results and breakdowns. Run `node test_economics.js` for arithmetic and edge cases.

## v0.15 · Layout diagnostics

Select B and open 规划诊断. With three vehicles and a 1.2 m clearance, five racks lose 30 slots. The unloading trial reschedules the batch at four seconds instead of eight while preserving playback. Changing clearance explicitly restarts the simulation.

The floor layers show movement counts, launch-conflict attribution and the largest unoccupied axis-aligned rectangle. Each rejected launch adds 0.25 vehicle-seconds to the first detected conflict on the candidate route. Vehicles wait off-site. Heatmaps cover the whole batch and scale independently. Free space may be a working aisle. The comparison reports ties for capacity, distance and return time among completed runs. Run `node test_diagnostics.js` to verify the calculations.

## v0.14 · Interactive warehouse cutaway

Run plan A with six vehicles and open 三维预览. Seek to 238 seconds, click a vehicle number to show its remaining route or click a rack to inspect its slots. Drag to orbit, right-drag or Shift-drag to pan and scroll to zoom around the pointer. Use 俯视 for an overhead view and double-click to reset. Near walls hide automatically. 轻量 reduces geometric detail without changing the simulation.

![3D warehouse replay](docs/warehouse-3d.png)

The free planner uses schematic loads, painted floor shadows and instanced models. The separate dispatch lab retains its own renderer. The optional `python check_3d.py` test requires Playwright and Chromium and compares instanced triangle counts, not frame rates.

## v0.13 · Opening inventory and storage policies

Select A, open 库存与货位, import [the opening inventory workbook](examples/inventory.xlsx), and apply the draft. Each row assigns one pallet to a rack, level and position (1-based). Use JSON to retain inventory. Cloning a plan preserves stock while copying a rack only copies its specification.

Opening stock stays reserved. The batch cycles through reachable empty slots using round-robin, shortest inbound distance or seeded random allocation. Click a rack in the floor replay for live occupancy. The snapshot covers the current time and the ledger covers the full run. Occupancy uses all nominal slots. Dimensions and mass are descriptive only. Unknown SKUs default to 120 × 100 × 100 cm and 500 kg.

## v0.12 · Batch layout editing

Start a blank plan and place a rack near the upper left. Choose 阵列复制 to preview a rectangular array. Counts include the source group. Gaps are in metres between group edges. Shift-click to toggle items or drag with 框选设备 to enclose a row. Move, align or delete the selection as a unit. Ctrl+Z undoes a batch and Ctrl+Y redoes it. Green dimensions show the width and depth of the selection.

Use 运行仿真 for your own plan. AGV 调度实验 uses a separate layout for fleet and dispatch comparisons.

## v0.11 · Follow an order in your layout

Use 重命名 to rename a plan. Zoom with the wheel, drag empty space to pan, and use 全景 to reset. Click 运行仿真 in the header, then 播放. Pick an AGV to trace its remaining route or preview its next trip. Open 在架库存 and scrub the timeline to inspect or export the order and SKU at each occupied slot. Floor pallets are fixed obstacles. Transported loads come from the batch or Excel orders.

Compare A and B at 1.2 m and 1.0 m clearance with 计算全部方案. Check whether the 30 extra slots are reachable.

![Route and on-rack inventory](docs/workbench.png)

## v0.10 · Order import and experiment history

Use 自由规划 → 运行仿真 → Excel 订单. Select [orders.xlsx](examples/orders.xlsx), preview the batch and click 应用并重算. Use the first sheet with four columns in order: 订单号 (unique order ID), SKU, 托数 (positive pallet count), 到达秒 (integer release time, 0–86400 s). Use text IDs. Only plain values in unencrypted XLSX files up to 5 MB, 4 MB per parsed XML part and 300 pallets per batch are supported. Use a recent Edge or Chrome browser.

Orders are sequenced by release time, then sheet order. Each pallet makes one storage trip and one retrieval trip. SKU is tracked, not used for slot prioritization. In the sample, six orders total twelve pallets. With three vehicles and 1.2 m clearance, A returns in 928.5 s over 1353.5 m and B returns in 897.5 s over 1413.5 m.

Click 保存实验 to save a run. In 实验历史 select two records for a difference report, export a summary CSV or restore and recompute a run. The list shows the latest 100 records. Saving retains plain-text orders and layouts. The offline HTML file uses browser-local storage. Running desktop.py starts a loopback-only service and uses ~/LoopFork/experiments.sqlite3 instead. Keep the process running during use. The two histories are separate. See [sample SQL](examples/analysis.sql). Run `python -m unittest` and `node test_orders.js` to check persistence and scheduling.

![Experiment comparison](docs/history.png)

## v0.9 · CAD exchange

![DXF layer mapping](docs/cad.png)

In 自由规划, choose 导入 DXF → 选择 DXF 文件 and load [warehouse-24x16.dxf](examples/warehouse-24x16.dxf). Check the units, default heights, levels, layer roles, ignored entities and preview. Click 新增为方案 to append a plan, then 运行仿真. With 3 vehicles and a 1.2 m envelope the example has 72 accessible slots, 2088.5 m total travel and a final return at 1403.75 s. One annotation is intentionally skipped.

Use one rectangular LF_BOUNDARY and separate LF_RACK, LF_PILLAR, LF_PALLET, LF_INLET and LF_OUTLET layers. Gates sit inside the perimeter and touch a wall. Layer roles can be reassigned. Only model-space, axis-aligned rectangular closed LWPOLYLINE, 2D POLYLINE or isolated four-LINE loops are recognized. No DWG, binary DXF, blocks, arcs or rotated shapes. Check skipped geometry before relying on the model. Coordinates are normalized and rounded to 0.1 m. Limits are 8 MB, 400,000 group pairs, 300 layers and 300 devices.

Export the current plan with 导出 DXF. The output is a fresh R2010 drawing in mm, cm or m, with a local bottom-left origin and LOOPFORK XDATA for heights and level counts. It does not retain source annotations, coordinates or unrecognized objects. Files stay local. Run `node test_cad.js` to check the adapter. The template and independent sample were generated using ezdxf 1.4.5. Outputs in all three units passed an ezdxf audit. Desktop AutoCAD was not tested.

## v0.8 · Run AGVs directly on the metric plan

Select B and click 运行仿真. Enable 平面显示可达路网 to display the reachable grid. Click 计算全部方案 to compare plans with the same fleet and width, then use 导出对比 CSV for summary data or 导出任务 CSV for all 60 trips. Switch between the plan and 3D while replaying.

![Metric simulation](docs/flow.png)

With three AGVs requiring 1.2 m of clearance, A and B both have 120 accessible slots. The extra five racks in B face 1 m gaps. B reaches 150 usable slots at 0.8 m. At 1.2 m the last delivery takes 1953.5 s in A and 1920.5 s in B, with total travel of 3220 m and 3340 m respectively.

The first inbound and outbound gates anchor two breadth-first searches on a 0.25 m orthogonal grid. A square vehicle must reach a service point near the middle of a long rack face. The model assigns 30 pallets round-robin, stores then retrieves them in capacity-limited batches, and returns each vehicle to the inbound gate after each trip. Dispatch delays avoid conflicts between swept squares on reserved routes. Speed is 1 m/s, rack service takes 5 s and unloading 8 s. No turning radius, acceleration, lifts or physical safety certification are modeled. Run `node test_metric_flow.js` to check 144 scenarios and blocked layouts.

## v0.7 · Metric layout planner (default)

![Metric planner](docs/planner.png)

Switch between A and B to compare two 32 × 20 m layouts with 7 m clear height. The extra row increases nominal storage from 120 to 150 slots but reduces the narrowest spacing between facing parallel rack rows from 2 m to 1 m. Clearance ignores other obstacles and does not establish vehicle access or safety. Footprint and volume fractions use equipment bounding boxes, excluding gates. Each rack level represents two slots.

Click a tool then click the plan to place equipment. Press Esc to exit placement, R to rotate, or Delete to remove. The origin is the upper left. Enter dimensions in metres or centimetres at 10 cm resolution. Gates snap to the perimeter. Overlaps and out-of-bounds edits are rejected. In 3D, drag to orbit, scroll to zoom and double-click to reset.

Export all plans as JSON before closing. Import replaces the set and can be undone. Export the comparison as CSV. Run `node test_geometry.js` for geometry checks. The free layout is independent of the 8 × 5 simulation grid. Click AGV 调度实验 in the header for the experiments below.

## v0.6 · Inventory operations

![Inventory replay](docs/inventory.png)

Start with an empty warehouse, 30 inbound pallets and 30 matching outbound jobs across three SKUs. At dispatch, reserve one of six slots on a rack accessible from an adjacent aisle. Each rack transfer takes five seconds. Receipt is counted at inbound dispatch, shipment at unloading completion. Received = on rack + in transit + shipped. Layout files store the grid only.

With 8 vehicles, batch arrivals and 8-second unloading, switch to 通道均衡 (balance by service node). Click 全可达布局 and 三维预览 to move three racks and restore all 90 slots from 72 accessible slots. Makespan drops from 499 to 485 seconds, but cumulative blocking rises from 983 to 1031 vehicle-seconds. With sequential assignment both layouts take 539 seconds. This is a deterministic teaching example.

任务明细 exports all jobs, 库存流水 exports rack transfers, and 货位快照 exports the current state of each slot. Run `node test_inventory.js` after building for 168 inventory scenarios. Switch the top-right mode selector to A* or the outer loop for the following experiments.

## v0.5 · Dispatch and monitoring

Choose an AGV to track its current job and remaining route. The optional heatmap sums blocked vehicle-seconds per node up to the replay cursor, normalized to the current peak. The timeline plots arrivals, completions and orders still awaiting dispatch. The simulation is computed before replay.

Set arrivals to 每 10 秒一单 (one order every 10 seconds), 8 vehicles, A* and 4-second unloading. For seed 42, balancing pickup queues instead of FIFO cuts makespan from 658 to 654 seconds, but increases maximum dispatch delay from 13 to 17 seconds. The heuristic selects the station with the fewest vehicles en route or loading, breaking ties by arrival order. Use 订单明细 to download all 60 jobs, or 导出 CSV to compare 28 fleet, path and unloading combinations. Run the Node test script for 56 routing and 56 dispatch checks.

## Try the path experiment with batch arrivals and FIFO

With 8 vehicles and 60 orders (seed 42), switch between A* and 固定环线 (outer loop). At 8 seconds per unload, the default shortcuts save 2 seconds (659 to 657). At 4 seconds, they save 44 seconds (541 to 497). Export both strategies using 导出 CSV.

Select 俯视编辑, then 规划通道. Paint a path from the top row to the bottom, moving down or right. Only painted cells are drivable. Click 三维预览 and 播放 to replay. Export your grid with 导出布局 before closing. Import examples/shortcuts.json via 导入布局.

## Model and verification

Python builds the fixed-loop baseline. The browser uses A* on a directed graph with one-second edges of at most one metre. Vehicles use a shortest path to pickup and return along the perimeter. Merging vehicles reserve vacant nodes with rotating priority. The model checks discrete node occupancy, not physical clearances. No real-time rerouting or inventory is simulated.

Run `python -m unittest`, `python build.py`, then optionally `node test_routing.js` for 56 routing scenarios. Run `python experiment.py` to regenerate the separate loop-only results.csv. Three.js is bundled under its MIT license in vendor. The project itself has no license selected yet.
