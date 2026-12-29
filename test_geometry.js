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
console.log('Geometry checks passed')
