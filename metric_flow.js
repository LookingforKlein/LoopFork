// Distances in decimetres. One tick = 0.25 s. A movement covers 0.25 m.
const metricFlow=(()=>{
 const step=2.5
 function analyse(p,width=12){
   const nx=Math.floor(p.w/step)+1,ny=Math.floor(p.d/step)+1,n=nx*ny
   const half=width/2, block=new Uint8Array(n)
   const x=i=>i%nx*step,y=i=>Math.floor(i/nx)*step
   const racks=[]
   p.items.forEach((o,id)=>{
     if(o.type==='inlet'||o.type==='outlet')return
     if(o.type==='rack')racks.push({id,o,stop:-1})
     const left=Math.max(0,Math.floor((o.x-half)/step)+1)
     const right=Math.min(nx,Math.ceil((o.x+o.w+half)/step))
     for(let j=Math.max(0,Math.floor((o.y-half)/step)+1);j<ny&&j*step<o.y+o.d+half;j++)
       block.fill(1,j*nx+left,j*nx+right)
   })
   for(let i=0;i<n;i++)if(x(i)<half||y(i)<half||x(i)>p.w-half||y(i)>p.d-half)block[i]=1
   const initial=racks.flatMap(({id,o})=>(o.initial||[]).map(({slot,sku})=>({
     rack:id,slot,order:{id:'期初',sku},pallet:'I'+(id+1)+'-'+(slot+1)
   })))
   const base={nx,ny,width,x,y,racks,initial,strategy:p.strategy||'spread',capacity:0,
     nominal:racks.reduce((s,r)=>s+(r.o.perLevel??2)*r.o.levels,0)}
   function gate(type){
     const o=p.items.find(v=>v.type===type)
     if(!o)return -1
     const horizontal=(o.y===0||o.y+o.d===p.d)&&o.w>=width
     const vertical=(o.x===0||o.x+o.w===p.w)&&o.d>=width
     if(!horizontal&&!vertical)return -1
     let best=-1,min=Infinity
     for(let i=0;i<n;i++){
       if(block[i])continue
       const u=x(i)-o.x,v=y(i)-o.y
       if(u<0||u>o.w||v<0||v>o.d)continue
       if(!(horizontal&&u>=half&&u<=o.w-half)&&!(vertical&&v>=half&&v<=o.d-half))continue
       const cost=(u-o.w/2)**2+(v-o.d/2)**2
       if(cost<min){min=cost;best=i}
     }
     return best
   }
   const inlet=gate('inlet'),outlet=gate('outlet')
   base.inlet=inlet;base.outlet=outlet
   if(inlet<0||outlet<0)return {...base,error:'请检查首个入库口和出库口是否存在、足够宽且有可用网格点。'}
   const queue=new Int32Array(n)
   function bfs(source){
     const parent=new Int32Array(n).fill(-1),dist=new Int32Array(n)
     queue[0]=source;parent[source]=source
     let head=0,tail=1
     while(head<tail){
       const i=queue[head++]
       for(const v of [i+1,i-1,i+nx,i-nx]){
         if(block[v]||parent[v]!==-1)continue
         parent[v]=i;dist[v]=dist[i]+1;queue[tail++]=v
       }
     }
     return {parent,dist}
   }
   const start=bfs(inlet)
   if(start.parent[outlet]===-1)return {...base,error:'入库口与出库口不连通，请检查通道宽度或移动障碍物。'}
   const end=bfs(outlet)
   base.connected=true
   let capacity=0
   for(const r of racks){
     const {o}=r,vert=o.d>o.w
     const long=vert?o.d:o.w, across=vert?o.x:o.y,depth=vert?o.w:o.d
     const center=(vert?o.y:o.x)+long/2
     let best=Infinity
     // Only service the two long faces at a grid point near their centre.
     for(const dir of [-1,1]){
       const side=dir<0?Math.floor((across-half)/step):Math.ceil((across+depth+half)/step)
       if(side<0||side>=(vert?nx:ny))continue
       for(const a of [Math.floor(center/step),Math.ceil(center/step)]){
         if(Math.abs(a*step-center)>long/2)continue
         const i=vert?a*nx+side:side*nx+a
         if(start.parent[i]<0)continue
         const score=start.dist[i]+end.dist[i]
         if(score<best){r.stop=i;best=score}
       }
     }
     if(r.stop>=0)capacity+=(o.perLevel??2)*o.levels
   }
   if(!capacity)return {...base,error:'没有可服务的货架，请在货架长边留出连续通道。'}
   return {...base,inlet,outlet,start,end,capacity}
 }
 function trace(tree,i){
   const list=[i]
   while(tree.parent[i]!==i){i=tree.parent[i];list.push(i)}
   return list
 }
 // Reserve an entire round trip before launch. Check swept squares for
 // every quarter-second, including opposite-direction and crossing paths.
 function schedule(map,count=3,total=30,orders=null,unload=32){
   if(![16,32].includes(unload))throw Error("无效卸货时长")
   const loads=orders?.flatMap(row=>Array(row.qty).fill(row))
   if(loads)total=loads.length
   if(map.error)return {...map,trips:[],ticks:0,metres:0}
   const {start,end,x,y,width,inlet,outlet}=map
   const back=trace(start,outlet),available=Array(count).fill(0)
   const racks=map.racks.filter(r=>r.stop>=0)
   const slots=[]
   const reserved=new Set(map.initial.map(j=>j.rack+'-'+j.slot))
   const depth=Math.max(...racks.map(r=>(r.o.perLevel??2)*r.o.levels))
   for(let l=0;l<depth;l++)for(const r of racks)
     if(l<(r.o.perLevel??2)*r.o.levels&&!reserved.has(r.id+'-'+l))slots.push({r,l})
   if(!slots.length)return {...map,free:0,error:'可达货位已满，请腾出期初货位或增加货架。',trips:[],ticks:0,metres:0}
   if(map.strategy==='near')slots.sort((a,b)=>start.dist[a.r.stop]-start.dist[b.r.stop])
   if(map.strategy==='random'){
     // Fixed seed so saved experiments and comparisons are reproducible.
     let seed=1307
     for(let i=slots.length-1;i>0;i--){
       seed=(Math.imul(seed,1664525)+1013904223)>>>0
       const j=Math.floor((seed/4294967296)*(i+1))
       ;[slots[i],slots[j]]=[slots[j],slots[i]]
     }
   }
   const trips=[],conflicts=new Map()
   let ticks=0,metres=0,depart=0,shipped=0
   function conflict(path,t){
     for(let j=trips.length-1;j>=0;j--){
       const a=trips[j]
       if(a.finish<=t)continue
       const until=Math.min(path.length-1,a.finish-t)
       for(let u=0;u<until;u++){
         const v=t+u-a.begin,b=path[u],c=path[u+1],d=a.path[v],e=a.path[v+1]
         if(Math.max(x(b),x(c))+width<=Math.min(x(d),x(e))||
           Math.max(x(d),x(e))+width<=Math.min(x(b),x(c))||
           Math.max(y(b),y(c))+width<=Math.min(y(d),y(e))||
           Math.max(y(d),y(e))+width<=Math.min(y(b),y(c)))continue
         // Attribute each rejected launch tick once, at the first detected
         // conflict on the candidate path. The vehicle still waits off-site.
         conflicts.set(b,(conflicts.get(b)||0)+1)
         return true
       }
     }
     return false
   }
   for(let offset=0;offset<total;offset+=slots.length){
     const wave=slots.slice(0,total-offset)
     for(const incoming of [true,false]){
       depart=ticks
       wave.forEach(({r,l},j)=>{
         const toGate=trace(start,r.stop),route=toGate.slice().reverse()
         const transfer=route.length-1+20
         for(let i=0;i<20;i++)route.push(r.stop)
         const leg=incoming?toGate:trace(end,r.stop)
         for(let k=1;k<leg.length;k++)route.push(leg[k])
         const delivery=route.length-1+(incoming?0:unload)
         if(!incoming){
           for(let i=0;i<unload;i++)route.push(outlet)
           for(let k=1;k<back.length;k++)route.push(back[k])
         }
         const car=available.indexOf(Math.min(...available))
         const order=loads?.[offset+j]
         let begin=Math.max(available[car],depart,(order?.release||0)*4)
         const ready=begin
         while(begin<ticks&&conflict(route,begin))begin++
         const finish=begin+route.length-1
         const distance=(route.length-1-20-(incoming?0:unload))/4
         trips.push({order,car,ready,begin,finish,transfer:begin+transfer,delivery:begin+delivery,
           path:route,incoming,rack:r.id,slot:l,pallet:offset+j+1,distance})
         available[car]=finish;depart=begin+1;ticks=Math.max(ticks,finish)
         if(!incoming)shipped=Math.max(shipped,begin+delivery)
         metres+=distance
       })
     }
   }
   return {...map,unload,free:slots.length,conflicts,trips,ticks,metres,shipped,total,count}
 }
 function at(run,t){
   const vehicles=[],stock=new Set(),slots=new Map()
   for(const j of run.initial||[]){
     const key=j.rack+'-'+j.slot
     stock.add(key);slots.set(key,j)
   }
   let receipts=0,dispatches=0
   for(const j of run.trips){
     const key=j.rack+'-'+j.slot
     if(t>=j.begin&&j.incoming)receipts++
     if(t>=j.transfer){
       if(j.incoming){stock.add(key);slots.set(key,j)}
       else{stock.delete(key);slots.delete(key)}
     }
     if(!j.incoming&&t>=j.delivery)dispatches++
     if(t<j.begin||t>=j.finish)continue
     const k=Math.floor(t-j.begin),f=t-j.begin-k,path=j.path
     const a=path[k],b=path[k+1]
     const loaded=j.incoming?t<j.transfer:t>=j.transfer&&t<j.delivery
     vehicles.push({j,loaded,k,x:run.x(a)*(1-f)+run.x(b)*f,y:run.y(a)*(1-f)+run.y(b)*f})
   }
   return {vehicles,stock,slots,receipts,dispatches}
 }
 return {analyse,schedule,at}
})()
if(typeof module!=='undefined')module.exports=metricFlow
