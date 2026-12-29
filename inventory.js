// One shelf has three levels, two pallet slots per level.
// A service node must be horizontally adjacent and reachable in both directions.
function shelfMap(road,grid) {
  const api=typeof module==='undefined'?{network,astar}:require('./routing')
  const graph=api.network(road,grid), racks=[]
  grid.forEach((kind,id)=>{
    if(kind!==1)return
    const x=2+2*(id%8),y=1.8+1.6*Math.floor(id/8)
    let route=null
    for(const dx of [-1,1]){
      if(id%8+dx<0 || id%8+dx>7 || grid[id+dx]!==4)continue
      const stop=graph.points.findIndex(([u,v])=>u===x+2*dx && v===y)
      const outward=api.astar(graph,stop,0,true), back=api.astar(graph,0,stop,true)
      if(!outward || !back)continue
      const path=outward.concat(back.slice(1))
      if(!route || path.length<route.path.length)route={stop,path}
    }
    racks.push({id,x,y,route})
  })
  return {graph,racks}
}

function inventoryRun(map,count,drop,gap,policy){
  const racks=map.racks.filter(r=>r.route)
  if(!racks.length)return null
  const slots=racks.flatMap(r=>Array.from({length:6},(_,level)=>({
    rack:r.id,index:r.id*6+level,route:r.route,sku:null,locked:false,stored:-1
  })))
  // 30 receipts and 30 matching shipments, one pallet per job.
  const jobs=Array.from({length:60},(_,i)=>({
    id:i+1,inbound:i<30,sku:'ABC'[i%3],release:i*gap
  }))
  const cars=Array.from({length:count},(_,i)=>({
    pos:(56-Math.ceil(i*56/count))%56,job:null,remaining:0,path:[]
  }))
  const frames=[],events=[]
  let done=0,wait=0
  function dispatch(car,i,time){
    for(const job of jobs){
      if(job.release>time)break
      if(job.start!==undefined)continue
      const candidates=slots.filter(s=>!s.locked && s.sku===(job.inbound?null:job.sku))
      if(!candidates.length)continue
      const busy=s=>cars.filter(c=>c.job && c.job.transfer===undefined && c.job.target===s.route.stop).length
      candidates.sort((a,b)=>(policy==='balance'?busy(a)-busy(b):0) ||
        (job.inbound?a.route.path.length-b.route.path.length:a.stored-b.stored) || a.index-b.index)
      const s=candidates[0]
      s.locked=true
      Object.assign(job,{start:time,vehicle:i,slot:s.index,target:s.route.stop})
      car.job=job
      car.slot=s
      car.path=s.route.path.slice(1)
      return
    }
  }
  for(let time=0;time<100000;time++){
    const used=new Set(cars.map(c=>c.pos)), view=[]
    for(let j=0;j<count;j++){
      const i=(time+j)%count,car=cars[i]
      if(!car.job && car.pos===0)dispatch(car,i,time)
      const job=car.job
      const returning=job && job.transfer!==undefined
      const loaded=job && (job.inbound?!returning:returning)
      if(!car.remaining && job){
        if(!returning && car.pos===job.target)car.remaining=5
        if(returning && car.pos===0)car.remaining=job.inbound?1:drop
      }
      const next=car.path[0]??((car.pos+1)%56)
      let state=loaded?1:0
      if(car.remaining)state+=2
      else if(used.has(next))state+=4
      else used.add(next)
      view[i]=[car.pos,state]
    }
    frames.push([done,wait,view])
    if(done===jobs.length)return {count,seconds:time,wait,frames,jobs,events,racks:map.racks}
    cars.forEach((car,i)=>{
      const {job,slot}=car
      if(view[i][1]>=4){if(job)wait++;return}
      if(!car.remaining){car.pos=car.path.shift()??((car.pos+1)%56);return}
      if(--car.remaining)return
      if(job.transfer===undefined){
        job.transfer=time+1
        slot.sku=job.inbound?job.sku:null
        slot.stored=time+1
        slot.locked=false
        events.push({time:time+1,slot:job.slot,sku:slot.sku,id:job.id})
      }else{
        job.end=time+1
        done++
        car.job=null
      }
    })
  }
  throw Error('库存仿真超时')
}
function inventoryPlans(data,layout,drop,gap,policy){
  const map=shelfMap(data.road,layout)
  if(!map.racks.some(r=>r.route))return null
  return {points:map.graph.points,[drop]:data[drop].map(({count})=>inventoryRun(map,count,drop,gap,policy))}
}
if(typeof module!=='undefined')module.exports={shelfMap,inventoryRun}
