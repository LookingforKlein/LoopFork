const assert=require('node:assert/strict')
const fs=require('node:fs')
const {shelfMap,inventoryRun}=require('./inventory')
const data=JSON.parse(fs.readFileSync(__dirname+'/LoopFork.html','utf8').match(/const data=(\{"road":.*?\}), \$=id/)[1])
const example=JSON.parse(fs.readFileSync(__dirname+'/examples/shortcuts.json')).layout
const one=example.map((v,i)=>i===0?1:i%8===1?4:0)
assert.equal(inventoryRun(shelfMap(data.road,Array(40).fill(1)),8,8,0,'fifo'),null)
const broken=one.slice();broken[17]=3
assert.equal(shelfMap(data.road,broken).racks[0].route,null)
let tests=0
const improved=JSON.parse(fs.readFileSync(__dirname+'/examples/all-access.json')).layout
assert.equal(shelfMap(data.road,improved).racks.filter(r=>r.route).length,15)
for(const grid of [example,one,improved]){
 const map=shelfMap(data.road,grid)
 for(const gap of [0,10])for(const policy of ['fifo','balance'])for(const drop of [4,8])for(const {count} of data[8]){
  const r=inventoryRun(map,count,drop,gap,policy)
  const stock=new Map(), locks=new Map()
  let peak=0
  for(const job of [...r.jobs].sort((a,b)=>a.start-b.start)){
   assert.ok(job.start>=job.release && job.start<job.transfer && job.transfer<job.end)
   assert.ok((locks.get(job.slot)??0)<=job.start)
   locks.set(job.slot,job.transfer)
   assert.equal(r.frames[job.transfer-1][2][job.vehicle][0],job.target)
   assert.equal(r.frames[job.end-1][2][job.vehicle][0],0)
   assert.equal(map.racks.find(a=>a.id===Math.floor(job.slot/6)).route.stop,job.target)
  }
  for(const e of r.events){
   const job=r.jobs[e.id-1]
   if(job.inbound){assert.ok(!stock.has(e.slot));stock.set(e.slot,e.sku)}
   else {assert.equal(stock.get(e.slot),job.sku);stock.delete(e.slot)}
   peak=Math.max(peak,stock.size)
  }
  assert.equal(stock.size,0)
  assert.equal(r.events.length,60)
  assert.equal(r.frames.at(-1)[0],60)
  let prev
  for(const [,,cars] of r.frames){
    const pos=cars.map(c=>c[0])
    assert.equal(new Set(pos).size,count)
    if(prev)pos.forEach((p,i)=>{
      if(p===prev[i])return
      assert.ok(!prev.includes(p))
      assert.ok(map.graph.edges[prev[i]].includes(p))
    })
    prev=pos
  }
  if(grid!==one && count===8 && !gap && drop===8)console.log(policy,r.seconds,r.wait,peak,r.racks.filter(s=>s.route).length)
  tests++
 }
}
console.log(tests,'inventory scenarios passed')
