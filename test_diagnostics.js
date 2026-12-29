const assert=require('node:assert/strict')
const M=require('./metric_flow')
const D=require('./diagnostics')
const p={w:320,d:200,items:[]}
for(const y of [30,65,115,150,90])for(const x of [30,85,140,195,250])
 p.items.push({type:'rack',x,y,w:40,d:15,levels:3})
p.items.push({type:'inlet',x:30,y:185,w:40,d:15},{type:'outlet',x:250,y:185,w:40,d:15},
 {type:'pillar',x:5,y:95,w:10,d:10},{type:'pillar',x:305,y:95,w:10,d:10})
const r=M.schedule(M.analyse(p,12)),report=D.report(p,r)
assert.equal(report.lost,30)
assert.equal(report.dead.length,5)
for(const d of report.dead)assert.deepEqual(d.gaps,[10,10])
assert.equal(D.report(p,M.schedule(M.analyse(p,10))).lost,0)
const sum=map=>[...map.values()].reduce((a,b)=>a+b,0)
assert.equal(sum(report.traffic.moves),r.metres*4)
assert.equal(sum(report.traffic.conflicts),report.traffic.waiting)
assert.ok(report.traffic.waiting>0)
assert.equal(D.traffic(p,M.schedule(M.analyse(p),1)).waiting,0)
const finish=r.ticks
const trial=M.schedule(r,3,30,null,16)
assert.equal(trial.metres,r.metres)
assert.equal(trial.unload,16)
assert.equal(r.ticks,finish)
assert.equal(r.unload,32)
assert.equal(report.space.area,9600)
p.items[20].initial=[{sku:'X',slot:0}]
assert.equal(D.report(p,M.schedule(M.analyse(p))).reserved,1)
p.items=p.items.filter(o=>o.type!=='outlet')
const invalid=D.report(p,M.schedule(M.analyse(p)))
assert.equal(invalid.lost,null)
assert.equal(invalid.traffic.ports[1].count,0)
assert.deepEqual(D.winners([{name:'A',result:[2,5,6,7]},{name:'B',result:[2,6,7,6]},
 {name:'X',result:[8,'—','—','—']}]).map(v=>v.names),[['A','B'],['A'],['B']])
// Exhaustively check all occupancy patterns in a small floor with uneven edges.
for(let mask=0;mask<512;mask++){
 const items=[],xs=[0,1,5,7],ys=[0,3,4,8]
 for(let i=0;i<9;i++)if(mask&(1<<i)){
   const x=i%3,y=Math.floor(i/3)
   items.push({x:xs[x],w:xs[x+1]-xs[x],y:ys[y],d:ys[y+1]-ys[y]})
 }
 let max=0
 for(const x of xs)for(const y of ys)for(const right of xs)for(const bottom of ys){
   if(x>=right||y>=bottom)continue
   if(!items.some(o=>x<o.x+o.w&&right>o.x&&y<o.y+o.d&&bottom>o.y))
     max=Math.max(max,(right-x)*(bottom-y))
 }
 assert.equal(D.openSpace({w:7,d:8,items}).area,max)
}
console.log('Diagnostic checks passed, including 512 floor layouts')
