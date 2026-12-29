const assert=require('node:assert/strict')
const g=require('./geometry')
const a={type:'rack',x:0,y:0,w:40,d:15,h:45,levels:3}
const b={...a,y:35}
const p={name:'Test',w:320,d:200,h:70,items:[a,b]}
assert.equal(g.check(p),'')
assert.equal(g.overlap(a,{...a,y:15}),false)
assert.equal(g.overlap(a,{...a,y:14}),true)
assert.equal(g.closestRows(p).gap,20)
assert.equal(g.closestRows({...p,items:[a,{...b,x:40}]}),null)
assert.equal(g.closestRows({...p,items:[a,b].map(o=>({...o,x:o.y,y:0,d:40,w:15}))}).gap,20)
assert.equal(g.metrics(p).area,640)
assert.equal(g.metrics(p).footprint,12)
assert.equal(g.metrics(p).slots,12)
assert.equal(g.metrics(p).volume,100*12*4.5/(640*7))
for(const bad of [{w:0},{x:-1},{y:186},{h:71},{levels:21},{type:'unknown'},{d:1.1}]){
  assert.ok(g.check({...p,items:[{...a,...bad}]}))
}
const gate={...a,type:'outlet',x:40,y:40}
assert.ok(g.check({...p,items:[gate]}))
assert.equal(g.move(p,gate,40,179,5).y,185)
assert.equal(g.move(p,a,47,110,5,false).x,45)
assert.equal(g.move(p,a,41,110,5,true).x,40)
assert.equal(g.move(p,a,330,210,5).x,280)
assert.equal(g.metrics({...p,items:[{...gate,y:0}]}).footprint,0)
const original=structuredClone(p)
assert.deepEqual(g.bounds(p.items),{x:0,y:0,w:40,d:50})
const batch=g.arrayPlan(p,p.items,2,3,15,20)
assert.equal(batch.error,'')
assert.equal(batch.copies.length,10)
assert.deepEqual(batch.copies.at(-1),{...b,x:110,y:105})
assert.equal(g.check({...p,items:[...p.items,...batch.copies]}),'')
assert.match(g.arrayPlan(p,[a],2,1,0,20).error,/重叠/)
assert.match(g.arrayPlan(p,[a],1,10,0,0).error,/边界/)
assert.match(g.arrayPlan(p,[a],1,301,0,0).error,/300/)
assert.match(g.arrayPlan(p,[a],1,1,0,0).error,/正整数/)
assert.match(g.arrayPlan(p,[a],2,1,-1,0).error,/净距/)
assert.match(g.arrayPlan(p,[a],1.5,1,0,0).error,/正整数/)
const wall={...gate,x:30,y:0}
assert.match(g.arrayPlan({...p,items:[wall]},[wall],2,1,0,10).error,/靠墙/)
assert.deepEqual(p,original)
for(const [side,expected] of [['left',[0,0]],['right',[40,60]],['top',[0,0]],['bottom',[30,35]]]){
 const items=[{...a},{...b,x:60,w:20,d:10}]
 g.alignGroup(items,side)
 assert.deepEqual(items.map(o=>['left','right'].includes(side)?o.x:o.y),expected)
}
console.log('Geometry, array and alignment checks passed')
