// Run after python build.py with node test_routing.js (no packages needed).
const assert = require('node:assert/strict')
const fs = require('node:fs')
const {network, planRoutes} = require('./routing')
const html = fs.readFileSync(__dirname+'/LoopFork.html','utf8')
const data = JSON.parse(html.match(/const data=(\{"road":.*?\}), \$=id/)[1])
const empty = Array(40).fill(0)
const example = JSON.parse(fs.readFileSync(__dirname+'/examples/shortcuts.json')).layout
for (const grid of [empty, example, Array(40).fill(4), example.map((v,i)=>i===17?3:v)]) {
  const model = planRoutes(data, grid), {edges} = network(data.road, grid)
  // Independent breadth-first distances for the unit-cost directed graph.
  const queue = [0], dist = [0]
  for (const i of queue) for (const j of edges[i]) {
    if (dist[j] !== undefined) continue
    dist[j] = dist[i]+1
    queue.push(j)
  }
  for (const p of data.picks) assert.equal(model.paths[p].length-1,dist[p])
  for (const d of [4,8]) model[d].forEach((r,i)=>{
    if (grid===empty) assert.deepEqual(r,data[d][i])
    if (grid===example && r.count===8) assert.equal(r.seconds,d===4?497:657)
    assert.equal(r.frames.at(-1)[0],60)
    let previous
    for (const [,,cars] of r.frames) {
      const positions = cars.map(c=>c[0])
      assert.equal(new Set(positions).size,r.count)
      if (previous) positions.forEach((p,j)=>{
        if (p===previous[j]) return
        assert.ok(edges[previous[j]].includes(p))
        assert.ok(!previous.includes(p))
      })
      previous = positions
    }
  })
}
console.log('Passed 56 scenarios: shortest paths, baseline parity, completion and node occupancy.')
