const assert=require('node:assert/strict')
const M=require('./metric_flow')
const G=require('./geometry')
function item(type,x,y,w,d,levels=3){return {type,x,y,w,d,levels,h:40}}
const plan={name:'A',w:320,d:200,h:70,items:[]}
for(const y of [30,65,115,150])for(const x of [30,85,140,195,250])plan.items.push(item('rack',x,y,40,15))
plan.items.push(item('inlet',30,185,40,15),item('outlet',250,185,40,15),item('pillar',5,95,10,10),item('pillar',305,95,10,10))
const dense=structuredClone(plan); dense.name='B'
for(const x of [30,85,140,195,250])dense.items.push(item('rack',x,90,40,15))
const small={...plan,name:'small',items:[item('rack',120,50,15,40,1),...plan.items.slice(20)]}
assert.match(M.analyse({...plan,items:[]}).error,/入库口/)
assert.match(M.analyse({...small,items:small.items.slice(1)}).error,/货架/)
assert.match(M.analyse({...small,items:small.items.concat(item('pallet',160,0,10,200))}).error,/不连通/)
assert.equal(M.analyse(dense,12).capacity,120)
assert.equal(M.analyse(dense,8).capacity,150)
assert.equal(M.analyse(dense,16).capacity,60)
function verify(p,r){
 assert.ok(!r.error)
 assert.equal(r.trips.length,60)
 const obs=p.items.filter(o=>!G.isGate(o))
 for(const j of r.trips){
   assert.equal(j.path[0],r.inlet)
   assert.equal(j.path.at(-1),r.inlet)
   assert.equal(j.path[j.transfer-j.begin],r.racks.find(o=>o.id===j.rack).stop)
   if(!j.incoming)assert.equal(j.path[j.delivery-j.begin],r.outlet)
   for(let k=1;k<j.path.length;k++){
     const a=j.path[k-1],b=j.path[k],u=r.x(a),v=r.y(a)
     assert.ok(Math.abs(u-r.x(b))+Math.abs(v-r.y(b))<=2.5)
     const body={x:u-r.width/2,y:v-r.width/2,w:r.width,d:r.width}
     assert.ok(body.x>=0&&body.y>=0&&body.x+r.width<=p.w&&body.y+r.width<=p.d)
     assert.ok(!obs.some(o=>G.overlap(body,o)))
   }
 }
 const reserved=new Map()
 for(const j of r.trips){
   const slot=[j.rack,j.slot].join('-')
   if(j.incoming){assert.ok(!reserved.has(slot));reserved.set(slot,j.pallet)}
   else{assert.equal(reserved.get(slot),j.pallet);reserved.delete(slot)}
 }
 assert.equal(reserved.size,0)
 for(let t=0;t<=r.ticks;t++){
   const f=M.at(r,t)
   assert.equal(f.stock.size+f.dispatches+f.vehicles.filter(v=>v.loaded).length,f.receipts)
   assert.ok(f.stock.size<=r.capacity)
   for(const a of f.vehicles)for(const b of f.vehicles)if(a!==b){
     assert.notEqual(a.j.car,b.j.car)
     assert.ok(Math.abs(a.x-b.x)>=r.width||Math.abs(a.y-b.y)>=r.width)
   }
 }
 const last=M.at(r,r.ticks)
 assert.equal(last.dispatches,30)
 assert.equal(last.stock.size,0)
 assert.equal(last.vehicles.length,0)
}
let count=0
for(const p of [plan,dense,small]){
 assert.equal(G.check(p),'')
 for(const width of [8,10,12,16]){
   const map=M.analyse(p,width)
   for(const fleet of Array.from({length:12},(_,i)=>i+1)){
     const result=M.schedule(map,fleet)
     verify(p,result);count++
     if(fleet===3&&width===12)console.log(p.name,result.capacity,result.metres,result.shipped/4,result.ticks/4)
   }
 }
}
console.log(count,'metric layout simulations passed')

// Reserved inventory, variable rack depths, split waves and deterministic replay.
const seeded=structuredClone(small)
seeded.products=[{sku:'OLD',length:100,width:90,height:60,kg:10,color:'#aaccee'}]
const rack=seeded.items[0]
rack.perLevel=3
rack.initial=[{slot:0,sku:'OLD'},{slot:2,sku:'OLD'}]
assert.equal(G.check(seeded),'')
assert.equal(G.metrics(seeded).slots,3)
assert.equal(G.arrayPlan(seeded,[rack],1,2,0,0).copies[0].initial,undefined)
const batches=M.schedule(M.analyse(seeded),3,4)
assert.equal(batches.free,1)
assert.equal(batches.trips.length,8)
assert.ok(batches.trips.every(j=>j.slot===1))
for(let t=batches.ticks;t>=0;t--){
 const f=M.at(batches,t)
 assert.equal(f.slots.get('0-0').order.sku,'OLD')
 assert.equal(f.slots.get('0-2').order.sku,'OLD')
 assert.equal(f.stock.size+f.dispatches+f.vehicles.filter(v=>v.loaded).length,2+f.receipts)
}
rack.initial.push({slot:1,sku:'OLD'})
assert.match(M.schedule(M.analyse(seeded)).error,/已满/)
rack.initial.push({slot:1,sku:'OLD'})
assert.match(G.check(seeded),/重复/)
rack.initial=[]
rack.perLevel=0
assert.match(G.check(seeded),/货位数/)
const nearest=M.schedule(M.analyse({...plan,strategy:'near'}))
const dist=r=>nearest.start.dist[r.stop]
assert.equal(dist(nearest.racks.find(r=>r.id===nearest.trips[0].rack)),Math.min(...nearest.racks.map(dist)))
const shuffled=()=>M.schedule(M.analyse({...plan,strategy:'random'})).trips.map(j=>[j.rack,j.slot])
assert.deepEqual(shuffled(),shuffled())
assert.notDeepEqual(shuffled(),nearest.trips.map(j=>[j.rack,j.slot]))
console.log('Initial stock, occupancy, full capacity and allocation strategies passed')
