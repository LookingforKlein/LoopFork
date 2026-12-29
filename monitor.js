// Build prefix counts once, so backwards scrubbing gives the same totals.
let tracking=0, occupiedJobs, heat, pending, arrivals, lastTick=-1
const trackingId=i=>String(i+1).padStart(2,'0')
function prepareMonitor(){
  tracking=Math.min(tracking,run.count-1)
  $('track').innerHTML=Array.from({length:run.count},(_,i)=>
    '<option value="'+i+'">AGV '+trackingId(i)+'</option>').join('')
  $('track').value=tracking
  occupiedJobs=run.frames.map(()=>Array(run.count))
  for(const job of run.jobs)
    for(let k=job.start;k<job.end;k++) occupiedJobs[k][job.vehicle]=job
  arrivals=run.frames.map((_,k)=>run.jobs.filter(j=>j.release<=k).length)
  pending=run.frames.map((_,k)=>run.jobs.filter(j=>j.release<=k && j.start>k).length)
  heat=[new Uint16Array(points.length)]
  run.frames.slice(0,-1).forEach(([,,cars],k)=>{
    const counts=heat[k].slice()
    cars.forEach(([p,s],i)=>{if(s>=4 && occupiedJobs[k][i])counts[p]++})
    heat.push(counts)
  })
  lastTick=-1
}
function trend(k){
  const plot=$('trend'), ctx=plot.getContext('2d')
  plot.width=plot.clientWidth*2;plot.height=140;ctx.scale(2,2)
  const width=plot.width/2, x=i=>4+i/(run.seconds||1)*(width-8),y=n=>65-n
  for(const n of [0,30,60]){
    ctx.fillStyle='#dee6ec';ctx.fillRect(0,y(n),width,1)
  }
  for(const [color,value] of [['#568bd2',i=>arrivals[i]],['#088676',i=>run.frames[i][0]],['#df8822',i=>pending[i]]]){
    ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=1.8
    for(let i=0;i<=k;i++)ctx.lineTo(x(i),y(value(i)))
    ctx.stroke();ctx.fillStyle=color;ctx.beginPath();ctx.arc(x(k),y(value(k)),3,0,2*Math.PI);ctx.fill()
  }
  $('counts').textContent='到达 '+arrivals[k]+'　已完成 '+run.frames[k][0]+'　待派 '+pending[k]
  $('limit').textContent=run.seconds+' s'
}
function overlay(k,cars,next,f){
  const surface=$('overlay'),pen=surface.getContext('2d')
  surface.width=W*2;surface.height=H*2;pen.scale(2,2)
  if(k!==lastTick){trend(k);lastTick=k}
  if(run.empty){
    $('state').textContent='等待可达货架';$('hotspot').textContent='';return
  }
  stockOverlay(pen,k)
  const job=occupiedJobs[k][tracking], state=cars[tracking][1]
  $('state').textContent=job?'订单 '+trackingId(job.id-1)+' · P0'+(1+data.picks.indexOf(job.target))+' · '+
    ['去取货','回卸货口','装货','卸货','空车受阻','载货受阻'][state]:'空闲巡行'
  if(inventoryMode() && job){
    const phase=k<job.transfer?(job.inbound?'送货上架':'前往拣选'):(job.inbound?'空车返站':'送往出库')
    const action=state>=4?'受阻':state===2||state===3?
      (k<job.transfer?(job.inbound?'上架':'拣选'):(job.inbound?'确认':'卸货')):phase
    $('state').textContent='#'+job.id+' · '+job.sku+' · '+locationName(job.slot)+' · '+action
  }
  const max=Math.max(...heat[k])
  const hotspot=points[heat[k].indexOf(max)]
  $('hotspot').textContent=max?'最堵位置 ('+hotspot.map(v=>+v.toFixed(1)).join(', ')+') m · 累计 '+max+' 车秒':'尚无任务受阻'
  if($('heat').checked && max){
    heat[k].forEach((v,p)=>{
      if(!v)return
      const [x,y]=project(...points[p],.1),r=S*.88
      const g=pen.createRadialGradient(x,y,0,x,y,r)
      g.addColorStop(0,'hsla('+(46-46*v/max)+',98%,50%,.94)')
      g.addColorStop(1,'rgba(255,113,32,0)')
      pen.fillStyle=g;pen.fillRect(x-r,y-r,2*r,2*r)
    })
  }
  if(job && $('path').checked){
    pen.beginPath()
    for(let i=k;i<=job.end;i++)
      pen.lineTo(...project(...points[run.frames[i][2][tracking][0]],.18))
    pen.lineWidth=5;pen.strokeStyle='#153b5a';pen.stroke()
    pen.lineWidth=2.6;pen.strokeStyle='#5efce6';pen.stroke()
  }
  cars.forEach(([p,s],i)=>{
    const [a,b]=points[p],[u,v]=points[next[i][0]]
    const [x,y]=project(a+(u-a)*f,b+(v-b)*f,.68)
    const active=i===tracking
    pen.fillStyle=active?'#0b746a':'#183247e8'
    pen.strokeStyle=active?'#72ffdd':'white'
    pen.lineWidth=active?2:1
    pen.beginPath();pen.roundRect(x-10,y-17,20,15,5);pen.fill();pen.stroke()
    pen.fillStyle='white';pen.textAlign='center';pen.font='bold 10px Arial'
    pen.fillText(trackingId(i),x,y-6)
  })
}
$('track').onchange=()=>{tracking=+$('track').value;draw()}
$('path').onchange=$('heat').onchange=draw
