// Mounted in the metric planner's shadow root.
function mountFlow({el,plans,current,restore,three}){
 let run=null,t=0,playing=false,last=0,request=0
 const svg=el('floor')
 const metrics=new Map()
 const width=()=>+el('widthAGV').value
 const fleet=()=>+el('fleetAGV').value
 const rackLabel=id=>'R'+String(id+1).padStart(2,'0')
 const fmt=tick=>+(tick/4).toFixed(2)
 const orders=experimentUI({el,stop,current,restore,compute,width,fleet,active:()=>run})
 const key=p=>JSON.stringify([width(),fleet(),p,orders()])
 function stop(){
   playing=false;cancelAnimationFrame(request);el('go').textContent='▶ 播放'
 }
 function summary(r){
   return r.error?[0,'—','—','—']:[r.capacity,r.metres,fmt(r.shipped),fmt(r.ticks)]
 }
 function compare(){
   el('simRows').replaceChildren()
   const first=plans()[0],baseline=metrics.get(key(first))
   const impact=[]
   for(const p of plans()){
     const row=el('simRows').insertRow()
     if(p===current())row.className='active'
     const vals=metrics.get(key(p))||['未计算','—','—','—']
     for(const v of [p.name,geometry.metrics(p).slots,...vals])row.insertCell().textContent=v
     if(p!==first&&baseline&&baseline[1]!=='—'&&vals[1]!=='—'){
       const delta=n=>n===0?'不变':(n>0?'增加 ':'减少 ')+Math.abs(n)+' 个'
       impact.push(p.name+' 相比 '+first.name+'，名义货位'+delta(geometry.metrics(p).slots-geometry.metrics(first).slots)+'，可达货位'+delta(vals[0]-baseline[0])+'。')
     }
   }
   el('impact').textContent=impact.join(' ')

 }
 function solve(p){
   const result=metricFlow.schedule(metricFlow.analyse(p,width()),fleet(),30,orders())
   metrics.set(key(p),summary(result))
   if(metrics.size>100)metrics.delete(metrics.keys().next().value)
   return result
 }
 let inventoryKey='',focus=-1
 function track(id){
   focus=Number(id);el('follow').value=String(focus);update()
 }
 el('follow').onchange=e=>track(e.target.value)
 for(const id of ['results','inventoryTab'])el(id).onclick=()=>{
   const show=id==='inventoryTab'
   el('inventoryPanel').hidden=!show;el('resultsPanel').hidden=show
   el('inventoryTab').classList.toggle('on',show);el('results').classList.toggle('on',!show)
   update()
 }
 el('snapshotCSV').onclick=()=>{
   stop()
   const rows=['方案,时间秒,货架,层,位置,订单号,SKU,托盘号']
   for(const j of metricFlow.at(run,t).slots.values()){
     rows.push([csvText(current().name),fmt(Math.floor(t)),rackLabel(j.rack),1+(j.slot>>1),j.slot%2?'右':'左',csvText(j.order.id),csvText(j.order.sku),j.pallet].join(','))
   }
   downloadCsv('LoopFork-on-rack.csv',rows)
 }
 function inventory(frame){
   if(el('inventoryPanel').hidden)return
   const jobs=[...frame.slots.values()].sort((a,b)=>a.rack-b.rack||a.slot-b.slot)
   const key='stock:'+jobs.map(j=>j.pallet).join()
   if(key===inventoryKey)return
   inventoryKey=key
   el('quantity').textContent='在架 '+jobs.length+' 托 / 可达 '+run.capacity+' 位'
   const items=el('contents')
   items.textContent=jobs.length?'':run.error||'暂无在架货物。拖动进度条查看入库或出库过程。'
   for(const j of jobs){
     const row=document.createElement('div')
     row.textContent=rackLabel(j.rack)+' · '+(1+(j.slot>>1))+' 层'+(j.slot%2?'右':'左')+' · '+j.order.sku+'（'+j.order.id+' / 托 '+j.pallet+'）'
     items.append(row)
   }
 }
 function compute(){
   stop();t=0
   svg.querySelector('#metricNet')?.remove()
   run=solve(current())
   inventoryKey=''
   if(focus>=fleet())focus=-1
   el('follow').replaceChildren(new Option('全部车辆',-1))
   el('carList').replaceChildren()
   for(let i=0;i<fleet();i++){
     el('follow').add(new Option('AGV 0'+(i+1),i))
     const b=document.createElement('button')
     b.onclick=()=>track(i);el('carList').append(b)
   }
   el('follow').value=String(focus)
   el('seek').max=run.ticks
   for(const id of ['go','seek','restart','trips','record','snapshotCSV'])el(id).disabled=!!run.error
   const dead=run.racks.filter(r=>r.stop<0)
   el('reachable').textContent=run.capacity+' / '+run.nominal+' 位'
   el('badRacks').textContent=run.error||(dead.length?'不可达 · '+dead.map(r=>rackLabel(r.id)).join('、'):'全部货架可达')
   el('badRacks').style.color=run.error||dead.length?'#b04526':'#087d73'
   el('finish').textContent=run.error?'—':fmt(run.ticks)+' 秒'
   el('travel').textContent=run.error?'—':run.metres+' 米'
   el('shipment').textContent=run.error?'—':fmt(run.shipped)+' 秒'
   compare()
   update()
 }
 function update(){
   if(!run)return
   const frame=metricFlow.at(run,t)
   el('seek').value=t
   el('timer').textContent=fmt(Math.floor(t))+' / '+fmt(run.ticks)+' s'
   el('stocks').textContent='已收 '+frame.receipts+'　·　在架 '+frame.stock.size+'　·　在途 '+(frame.receipts-frame.stock.size-frame.dispatches)+'　·　发运 '+frame.dispatches
   inventory(frame)
   const selected=frame.vehicles.find(v=>v.j.car===focus)
   const next=focus<0||selected?null:run.trips.find(j=>j.car===focus&&j.begin>t)
   const job=selected?.j||next
   const route=job?job.path.slice(selected?.k||0):[]
   el('tracking').textContent=run.error|| (focus<0?'选择车辆可单独查看行驶路线。':next?'待命 · 下一趟 '+fmt(next.begin)+' 秒出发':job?'当前任务剩余路线':'任务结束，无后续路线')
   for(let i=0;i<fleet();i++){
     const v=frame.vehicles.find(v=>v.j.car===i)
     let label=t===run.ticks&&!run.error?'已归队':'入口外待命'
     if(v){
       const j=v.j
       const phase=t<j.transfer-20?(j.incoming?'入库搬运':'前往拣选'):t<j.transfer?(j.incoming?'上架':'拣选'):j.incoming||t>=j.delivery?'空车返回':t>=j.delivery-32?'卸货':'出库搬运'
       label=phase+' · '+rackLabel(j.rack)+' / 托 '+j.pallet
     }
     const button=el('carList').children[i]
     button.classList.toggle('on',focus===i)
     const detail=v?v.j.order.id+' · '+v.j.order.sku:''
     if(button.dataset.label!==label||button.dataset.detail!==detail){
       button.dataset.label=label;button.dataset.detail=detail
       button.textContent='0'+(i+1)+'　'+label
       const line=document.createElement('small')
       line.textContent=detail||'　';button.append(line)
     }
     if(focus===i&&v)el('tracking').textContent=label+' · '+detail
   }
   const render=three()
   if(render)render(current(),-1,{run,frame,route,focus})
   else overlay(frame,route)
 }
 // Draw reachable components once per map, outside the animated layer.
 function roadLayer(){
   svg.querySelector('#metricNet')?.remove()
   if(!el('net').checked||!run?.start||three())return
   const {nx,ny,start}=run
   const ok=i=>start.parent[i]>=0
   const lines=[]
   for(const [a,b,stride,offset] of [[nx,ny,1,nx],[ny,nx,nx,1]]){
     for(let j=0;j<b;j++){
       let first=-1
       for(let i=0;i<=a;i++){
         const node=j*offset+i*stride
         if(i<a&&ok(node)){if(first<0)first=node;continue}
         if(first>=0&&node-stride>first){
           const end=node-stride
           lines.push('M'+run.x(first)+' '+run.y(first)+'L'+run.x(end)+' '+run.y(end))
         }
         first=-1
       }
     }
   }
   const net=document.createElementNS('http://www.w3.org/2000/svg','path')
   net.id='metricNet';net.setAttribute('d',lines.join(''))
   net.setAttribute('stroke','#29a896');net.setAttribute('opacity','.38')
   net.setAttribute('stroke-width','.32');net.setAttribute('fill','none')
   svg.insertBefore(net,svg.querySelector('#motion'))
 }
 el('net').onchange=roadLayer
 function overlay(frame,route){
   if(el('net').checked&&!svg.querySelector('#metricNet'))roadLayer()

   let out=''
   const dead=run.racks.filter(r=>r.stop<0)
   for(const {o} of dead)out+='<rect x="'+o.x+'" y="'+o.y+'" width="'+o.w+'" height="'+o.d+'" fill="#c23726" fill-opacity=".46" stroke="#9b2c21" stroke-width=".9"/>'
   for(const r of run.racks)if(r.stop>=0)out+='<circle cx="'+run.x(r.stop)+'" cy="'+run.y(r.stop)+'" r="1.5" fill="#008778"/>'
   for(const v of frame.vehicles){
     if(focus>=0)continue
     const {j}=v
     let end=t<j.transfer?j.transfer:t<j.delivery?j.delivery:j.finish
     const path=j.path.slice(v.k,end-j.begin+1).map(i=>run.x(i)+','+run.y(i)).join(' ')
     out+='<polyline points="'+path+'" stroke="'+(v.loaded?'#d58815':'#147eda')+'" stroke-width="1.35" stroke-linejoin="round" opacity=".85" fill="none"/>'
   }
   if(route.length){
     const points=route.map(i=>run.x(i)+','+run.y(i)).join(' ')
     out+='<polyline points="'+points+'" stroke="#742cbe" stroke-width="1.8" stroke-linejoin="round" fill="none"/>'
   }
   for(const v of frame.vehicles){
     const r=width()/2
     out+='<g data-car="'+v.j.car+'" style="pointer-events:all;cursor:pointer" opacity="'+(focus<0||focus===v.j.car?1:.45)+'" transform="translate('+v.x+' '+v.y+')"><rect x="'+(-r)+'" y="'+(-r)+'" width="'+width()+'" height="'+width()+'" rx="1.5" fill="'+(v.loaded?'#b85b0a':'#1667b2')+'" stroke="white" stroke-width=".65"/><text fill="white" text-anchor="middle" dominant-baseline="central" font-size="'+r+'" font-weight="bold">0'+(v.j.car+1)+'</text></g>'
   }
   let layer=svg.querySelector('#motion')
   if(!layer){
     layer=document.createElementNS('http://www.w3.org/2000/svg','g')
     layer.id='motion';layer.style.pointerEvents='none';svg.append(layer)
   }
   layer.innerHTML=out
 }
 function tick(now){
   if(!playing)return
   if(now-last>=32){
     t=Math.min(run.ticks,t+Math.min(now-last,150)*.004*Number(el('pace').value))
     last=now;update()
     if(t===run.ticks){stop();return}
   }
   request=requestAnimationFrame(tick)
 }
 el('go').onclick=()=>{
   if(playing){stop();return}
   if(t>=run.ticks)t=0
   playing=true;last=performance.now();el('go').textContent='Ⅱ 暂停'
   request=requestAnimationFrame(tick)
 }
 el('seek').oninput=()=>{stop();t=+el('seek').value;update()}
 el('restart').onclick=()=>{stop();t=0;update()}
 el('widthAGV').onchange=el('fleetAGV').onchange=compute
 el('allPlans').onclick=()=>{
   stop()
   for(const p of plans())if(!metrics.has(key(p)))solve(p)
   compare()
 }
 el('trips').onclick=()=>{
   const rows=['任务,托盘号,作业,车辆,货架,层,位置,发车秒,货架交接秒,交付秒,回站秒,里程米,净宽米,车数,订单号,SKU,到达秒']
   run.trips.forEach((j,i)=>rows.push([i+1,j.pallet,j.incoming?'入库':'出库',j.car+1,rackLabel(j.rack),1+Math.floor(j.slot/2),j.slot%2?'右':'左',fmt(j.begin),fmt(j.transfer),fmt(j.incoming?j.transfer:j.delivery),fmt(j.finish),j.distance,width()/10,fleet(),csvText(j.order.id),csvText(j.order.sku),j.order.release].join(',')))
   downloadCsv('LoopFork-metric-trips.csv',rows)
 }
 el('simCSV').onclick=()=>{
   el('allPlans').click()
   const rows=['方案,车数,净宽米,名义货位,可达货位,总里程米,末托发运秒,全车回站秒,订单数,托数']
   for(const p of plans())rows.push(['"'+p.name.replace(/^\s*[=+@-]/,"'$&").replaceAll('"','""')+'"',fleet(),width()/10,geometry.metrics(p).slots,...metrics.get(key(p)),orders().length,orders().reduce((s,r)=>s+r.qty,0)].join(','))
   downloadCsv('LoopFork-metric-comparison.csv',rows)
 }
 return {compute,stop,update,track,close(){stop();run=null}}
}
