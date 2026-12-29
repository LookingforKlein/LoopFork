const assert=require('node:assert/strict')
const {checkOrders}=require('./orders')
const flow=require('./metric_flow')
const rows=[{id:'B',sku:'02',qty:2,release:300},{id:'A',sku:'01',qty:1,release:0}]
const orders=checkOrders(rows)
assert.deepEqual(orders.map(o=>o.id),['A','B'])
assert.throws(()=>checkOrders([rows[0],rows[0]]))
for(const invalid of [{qty:1.2},{qty:0},{release:-1},{qty:301},{sku:''},{release:86401}])
 assert.throws(()=>checkOrders([{...rows[0],...invalid}]))
const p={w:200,d:120,items:[
 {type:'inlet',x:20,y:105,w:40,d:15},
 {type:'outlet',x:140,y:105,w:40,d:15},
 {type:'rack',x:80,y:50,w:40,d:15,levels:1}
]}
const result=flow.schedule(flow.analyse(p,12),3,30,orders)
assert.equal(result.trips.length,6)
for(const job of result.trips){
 assert.ok(job.begin>=job.order.release*4)
 assert.equal(job.order.id,job.pallet===1?'A':'B')
}
// A reused slot must show the right SKU, even when scrubbing backwards.
for(const job of result.trips.slice().reverse()){
 const key=job.rack+'-'+job.slot
 const before=flow.at(result,job.transfer-1).slots.get(key)
 const after=flow.at(result,job.transfer).slots.get(key)
 assert.equal((job.incoming?after:before).order.sku,job.order.sku)
 assert.equal(job.incoming?before:after,undefined)
}
assert.equal(flow.at(result,result.ticks).dispatches,3)
assert.equal(flow.at(result,result.ticks).stock.size,0)
console.log('Arrival times, multi-pallet orders, validation and split waves passed')
