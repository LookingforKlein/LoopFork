// Distances are in decimetres, durations in quarter-second ticks.
const diagnosis=(()=>{
 const gate=o=>o.type==='inlet'||o.type==='outlet'
 const slots=o=>o.levels*(o.perLevel??2)
 // Measure from the centre of each long face to the first solid object or wall.
 function clearances(plan,o){
   const vertical=o.d>o.w
   const [u,v,a,b]=vertical?['y','x','d','w']:['x','y','w','d']
   const mid=o[u]+o[a]/2
   let low=o[v],high=plan[b]-o[v]-o[b]
   for(const other of plan.items){
     if(other===o||gate(other)||other[u]>mid||other[u]+other[a]<mid)continue
     const before=o[v]-other[v]-other[b],after=other[v]-o[v]-o[b]
     if(before>=0)low=Math.min(low,before)
     if(after>=0)high=Math.min(high,after)
   }
   return [low,high]
 }
 // Largest axis-aligned empty rectangle on the exact equipment edge grid.
 // The histogram uses physical widths and heights, including unequal cells.
 function openSpace(p){
   const edges=(axis,size)=>[...new Set([0,p[size],...p.items.flatMap(o=>[o[axis],o[axis]+o[size]])])].sort((a,b)=>a-b)
   const xs=edges('x','w'),ys=edges('y','d'),heights=new Int32Array(xs.length)
   const index=new Map(xs.map((x,i)=>[x,i]))
   let best={area:0,x:0,y:0,w:0,d:0}
   for(let j=1;j<ys.length;j++){
     const blocked=new Uint8Array(xs.length)
     for(const o of p.items)if(o.y<ys[j]&&o.y+o.d>ys[j-1])blocked.fill(1,index.get(o.x),index.get(o.x+o.w))
     const stack=[]
     for(let i=0;i<xs.length;i++){
       const h=heights[i]=blocked[i]||i===xs.length-1?0:heights[i]+ys[j]-ys[j-1]
       let start=xs[i]
       while(stack.length&&stack.at(-1).h>h){
         const {x,h:d}=stack.pop(),w=xs[i]-x
         start=x
         if(w*d>best.area)best={area:w*d,x,y:ys[j]-d,w,d}
       }
       if(h&&(!stack.length||h>stack.at(-1).h))stack.push({x:start,h})
     }
   }
   return best
 }
 function traffic(p,r){
   const moves=new Map(),conflicts=r.conflicts||new Map()
   let waiting=0,delayed=0
   for(const job of r.trips){
     const delay=job.begin-job.ready
     waiting+=delay
     if(delay)delayed++
     for(let k=1;k<job.path.length;k++){
       const node=job.path[k-1]
       if(node!==job.path[k])moves.set(node,(moves.get(node)||0)+1)
     }
   }
   const ports=['inlet','outlet'].map(type=>{
     const all=p.items.filter(o=>o.type===type),o=all[0]
     let ticks=0
     if(o)for(const [i,n] of conflicts){
       const x=r.x(i),y=r.y(i)
       if(x>=o.x&&x<=o.x+o.w&&y>=o.y&&y<=o.y+o.d)ticks+=n
     }
     return {ticks,count:all.length,usable:r[type]>=0}
   })
   return {moves,conflicts,ports,waiting,delayed}
 }
 function report(p,r){
   const dead=r.connected?r.racks.filter(v=>v.stop<0).map(({id,o})=>({
     id,lost:slots(o),reserved:o.initial?.length||0,gaps:clearances(p,o),vertical:o.d>o.w
   })):[]
   return {dead,space:openSpace(p),traffic:traffic(p,r),
     lost:r.connected?r.nominal-r.capacity:null,
     reserved:dead.reduce((s,v)=>s+v.reserved,0)}
 }
 function winners(entries){
   const valid=entries.filter(v=>v.result?.[1]!=='—'&&v.result)
   if(!valid.length)return []
   return [[0,Math.max],[1,Math.min],[3,Math.min]].map(([i,fn])=>{
     const value=fn(...valid.map(v=>v.result[i]))
     return {value,names:valid.filter(v=>v.result[i]===value).map(v=>v.name)}
   })
 }
 return {report,traffic,winners,clearances,openSpace}
})()
if(typeof module!=='undefined')module.exports=diagnosis
