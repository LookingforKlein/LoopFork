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
    if (grid===empty) { const {jobs,...base}=r; assert.deepEqual(base,data[d][i]) }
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

for(const gap of [0,10]) for(const policy of ['fifo','balance']){
  const model=planRoutes(data, example, gap, policy)
  for(const d of [4,8]) for(const r of model[d]){
    assert.equal(r.jobs.length,60)
    const stationLoad=Array(r.count).fill(0)
    let lag=0,waiting=0
    for(const job of r.jobs){
      assert.equal(job.release,(job.id-1)*gap)
      assert.ok(job.start>=job.release && job.end>job.start && job.end<=r.seconds)
      assert.equal(r.frames[job.start][2][job.vehicle][0],0)
      assert.deepEqual(r.frames[job.end-1][2][job.vehicle],[0,3])
      if(policy==='fifo') assert.ok(job.start>=lag)
      lag=job.start
      let service=0
      for(let i=job.start;i<job.end;i++){
        const [p,s]=r.frames[i][2][job.vehicle]
        if(s>=4)waiting++
        if(s===2){assert.equal(p,job.target);service++}
      }
      assert.equal(service,5)
    }
    assert.equal(waiting,r.wait)
    for(const [,,cars] of r.frames)assert.equal(new Set(cars.map(v=>v[0])).size,r.count)
    for(const j of [...r.jobs].sort((a,b)=>a.start-b.start)){
      assert.ok(stationLoad[j.vehicle]<=j.start)
      stationLoad[j.vehicle]=j.end
    }
    if(r.count===8)console.log(gap,policy,d,r.seconds,r.wait,Math.max(...r.jobs.map(j=>j.start-j.release)),(r.jobs.reduce((s,j)=>s+j.end-j.release,0)/60).toFixed(2))
  }
}
console.log('Passed 56 dispatch checks: release, load, wait, job ownership, completion.')
