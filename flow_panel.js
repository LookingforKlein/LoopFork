// Mounted in the metric planner's shadow root.
function mountFlow({el,plans,current,restore,three,settings,saveCosts}){
 let run=null,t=0,playing=false,last=0,request=0
 const svg=el('floor')
 const metrics=new Map()
 const width=()=>+el('widthAGV').value
 const fleet=()=>+el('fleetAGV').value
 const vehicleLabel=i=>String(i+1).padStart(2,'0')
 const rackLabel=id=>'R'+String(id+1).padStart(2,'0')
 const fmt=tick=>+(tick/4).toFixed(2)
 const per=j=>current().items[j.rack].perLevel??2
 const level=j=>1+Math.floor(j.slot/per(j))
 const position=j=>1+j.slot%per(j)
 const strategies={spread:'轮流分配',near:'靠近入库口',random:'随机分配（固定种子）'}
 const orders=experimentUI({el,stop,current,restore,compute,width,fleet,active:()=>run})
 const diagnostics=mountDiagnosis({el,current,orders,active:()=>run,stop,compute,rackLabel,fleet})
 const key=p=>JSON.stringify([width(),fleet(),p,orders()])
 function stop(){
   playing=false;cancelAnimationFrame(request);el('go').textContent='▶ 播放'
 }
 function summary(r){
   return r.error?[r.capacity,'—','—','—']:[r.capacity,r.metres,fmt(r.shipped),fmt(r.ticks)]
 }
 function compare(){
   el('simRows').replaceChildren()
   const first=plans()[0],baseline=metrics.get(key(first))
   const impact=[]
   for(const p of plans()){
     const row=el('simRows').insertRow()
     if(p===current())row.className='active'
     const vals=metrics.get(key(p))||['未计算','—','—','—']
     for(const v of [p.name,strategies[p.strategy||'spread'],p.items.reduce((s,o)=>s+(o.initial?.length||0),0),geometry.metrics(p).slots,...vals])row.insertCell().textContent=v
     if(p!==first&&baseline&&baseline[1]!=='—'&&vals[1]!=='—'){
       const delta=n=>n===0?'不变':(n>0?'增加 ':'减少 ')+Math.abs(n)+' 个'
       impact.push(p.name+' 相比 '+first.name+'，名义货位'+delta(geometry.metrics(p).slots-geometry.metrics(first).slots)+'，可达货位'+delta(vals[0]-baseline[0])+'。')
     }
   }
   const entries=plans().map(p=>({name:p.name,result:metrics.get(key(p))}))
   const winners=diagnosis.winners(entries)
   const valid=entries.filter(e=>e.result&&e.result[1]!=='—').length
   const titles=['可达货位最多','总里程最短','全车回站最快'],units=[' 位',' m',' s']
   el('bestPlans').textContent=entries.some(e=>!e.result)?'点击「计算全部方案」比较可达货位、总里程和回站时间。':
     valid<2?'至少需要两个能完成作业的方案才能评比。':
     '完成作业 '+valid+' / '+entries.length+' 个方案。'+winners.map(({names,value},i)=>titles[i]+'为 '+names.join('、')+'（'+value+units[i]+'）').join('。')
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
     rows.push([csvText(current().name),fmt(Math.floor(t)),rackLabel(j.rack),level(j),position(j),csvText(j.order.id),csvText(j.order.sku),j.pallet].join(','))
   }
   downloadCsv('LoopFork-on-rack.csv',rows)
 }
 el('liveRack').onchange=()=>{inventoryKey='';update()}
 el('ledger').onclick=()=>{
   stop()
   const rows=['方案,时间秒,作业,货架,层,位置,订单号,SKU,托盘号,结存在架托数']
   let balance=0
   const events=[...run.initial,...run.trips].sort((a,b)=>(a.transfer??0)-(b.transfer??0))
   for(const j of events){
     balance+=j.incoming===false?-1:1
     rows.push([csvText(current().name),fmt(j.transfer??0),j.transfer==null?'期初':j.incoming?'上架':'下架',rackLabel(j.rack),level(j),position(j),csvText(j.order.id),csvText(j.order.sku),j.pallet,balance].join(','))
   }
   downloadCsv('LoopFork-ledger.csv',rows)
 }
 function inventory(frame){
   if(el('inventoryPanel').hidden)return
   const jobs=[...frame.slots.values()].sort((a,b)=>a.rack-b.rack||a.slot-b.slot)
   const key='stock:'+jobs.map(j=>j.pallet).join()
   if(key===inventoryKey)return
   inventoryKey=key
   el('quantity').textContent='在架 '+jobs.length+' / '+run.nominal+' 位 · '+(run.nominal?100*jobs.length/run.nominal:0).toFixed(1)+'%'
   el('usage').textContent='期初 '+run.initial.length+' 托 · 全仓空位 '+(run.nominal-jobs.length)
   const id=+el('liveRack').value,bins=el('liveBins')
   bins.replaceChildren()
   if(id>=0){
     const o=current().items[id],n=o.perLevel??2
     for(let l=o.levels-1;l>=0;l--){
       const line=document.createElement('p')
       line.textContent=(l+1)+' 层 '
       for(let j=0;j<n;j++){
         const sku=frame.slots.get(id+'-'+(l*n+j))?.order.sku
         const b=document.createElement('span')
         b.textContent=(j+1)+'·'+(sku||'空')+' '
         b.style.background=sku?(current().products?.find(v=>v.sku===sku)?.color||'#cf7614')+'36':'#edf2f6'
         line.append(b)
       }
       bins.append(line)
     }
   }
   const items=el('contents')
   items.textContent=jobs.length?'':run.error||'暂无在架货物。拖动进度条查看入库或出库过程。'
   if(id>=0&&!jobs.some(j=>j.rack===id))items.textContent='此架为空。'
   for(const j of jobs){
     if(id>=0&&id!==j.rack)continue
     const row=document.createElement('div')
     row.textContent=rackLabel(j.rack)+' · '+level(j)+' 层 '+position(j)+' 位'+' · '+j.order.sku+'（'+j.order.id+' / 托 '+j.pallet+'）'
     items.append(row)
   }
 }
 function compute(){
   stop();t=0
   svg.querySelector('#metricNet')?.remove()
   run=solve(current())
   diagnostics.reset()
   el('allocation').textContent=strategies[run.strategy]+' · 起始可用 '+(run.free||0)+' 位'
   el('liveRack').replaceChildren(new Option('全部货架',-1),...run.racks.map(r=>new Option(rackLabel(r.id)+(r.stop<0?' · 不可达':''),r.id)))
   inventoryKey=''
   if(focus>=fleet())focus=-1
   el('follow').replaceChildren(new Option('全部车辆',-1))
   el('carList').replaceChildren()
   for(let i=0;i<fleet();i++){
     el('follow').add(new Option('AGV '+vehicleLabel(i),i))
     const b=document.createElement('button')
     b.onclick=()=>track(i);el('carList').append(b)
   }
   el('follow').value=String(focus)
   el('seek').max=run.ticks
   for(const id of ['go','seek','restart','trips','record'])el(id).disabled=!!run.error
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
   el('stocks').textContent=(run.initial.length?'期初 '+run.initial.length+' · ':'')+'已收 '+frame.receipts+' · 在架 '+frame.stock.size+' · 在途 '+(run.initial.length+frame.receipts-frame.stock.size-frame.dispatches)+' · 发运 '+frame.dispatches
   inventory(frame)
   const selected=frame.vehicles.find(v=>v.j.car===focus)
   const next=focus<0||selected?null:run.trips.find(j=>j.car===focus&&j.begin>t)
   const job=selected?.j||next
   const route=job?job.path.slice(selected?.k||0):[]
   el('tracking').textContent=run.error|| (focus<0?'选车查看路线，点货架查看库存。':next?'待命 · 下一趟 '+fmt(next.begin)+' 秒出发':job?'当前任务剩余路线':'任务结束，无后续路线')
   for(let i=0;i<fleet();i++){
     const v=frame.vehicles.find(v=>v.j.car===i)
     let label=t===run.ticks&&!run.error?'已归队':'入口外待命'
     if(v){
       const j=v.j
       const phase=t<j.transfer-20?(j.incoming?'入库搬运':'前往拣选'):t<j.transfer?(j.incoming?'上架':'拣选'):j.incoming||t>=j.delivery?'空车返回':t>=j.delivery-run.unload?'卸货':'出库搬运'
       label=phase+' · '+rackLabel(j.rack)+' / 托 '+j.pallet
     }
     const button=el('carList').children[i]
     button.classList.toggle('on',focus===i)
     const detail=v?v.j.order.id+' · '+v.j.order.sku:''
     if(button.dataset.label!==label||button.dataset.detail!==detail){
       button.dataset.label=label;button.dataset.detail=detail
       button.textContent=vehicleLabel(i)+'　'+label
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
 el('net').onchange=()=>{if(el('net').checked)diagnostics.clear();roadLayer()}
 function overlay(frame,route){
   if(el('heatMode').value!=='off'&&!svg.querySelector('#diagnosticLayer'))diagnostics.layer()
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
     out+='<g data-car="'+v.j.car+'" style="pointer-events:all;cursor:pointer" opacity="'+(focus<0||focus===v.j.car?1:.45)+'" transform="translate('+v.x+' '+v.y+')"><rect x="'+(-r)+'" y="'+(-r)+'" width="'+width()+'" height="'+width()+'" rx="1.5" fill="'+(v.loaded?'#b85b0a':'#1667b2')+'" stroke="white" stroke-width=".65"/><text fill="white" text-anchor="middle" dominant-baseline="central" font-size="'+r+'" font-weight="bold">'+vehicleLabel(v.j.car)+'</text></g>'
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
   const rows=['任务,托盘号,作业,车辆,货架,层,位置,发车秒,货架交接秒,交付秒,回站秒,里程米,净宽米,车数,订单号,SKU,到达秒,冲突推迟秒']
   run.trips.forEach((j,i)=>rows.push([i+1,j.pallet,j.incoming?'入库':'出库',j.car+1,rackLabel(j.rack),level(j),position(j),fmt(j.begin),fmt(j.transfer),fmt(j.incoming?j.transfer:j.delivery),fmt(j.finish),j.distance,width()/10,fleet(),csvText(j.order.id),csvText(j.order.sku),j.order.release,fmt(j.begin-j.ready)].join(',')))
   downloadCsv('LoopFork-metric-trips.csv',rows)
 }
 el('simCSV').onclick=()=>{
   el('allPlans').click()
   const rows=['方案,车数,净宽米,名义货位,可达货位,总里程米,末托发运秒,全车回站秒,订单数,托数,期初托数,上架策略']
   for(const p of plans())rows.push(['"'+p.name.replace(/^\s*[=+@-]/,"'$&").replaceAll('"','""')+'"',fleet(),width()/10,geometry.metrics(p).slots,...metrics.get(key(p)),orders().length,orders().reduce((s,r)=>s+r.qty,0),p.items.reduce((s,o)=>s+(o.initial?.length||0),0),strategies[p.strategy||'spread']].join(','))
   downloadCsv('LoopFork-metric-comparison.csv',rows)
 }
 function inspect(id){
   el('liveRack').value=String(id);inventoryKey=''
   el('inventoryTab').click()
   el('flowRight').scrollTop=0
 }
 mountFleetSearch({el,current,orders,width,fleet,settings,saveCosts,compute,stop,active:()=>run})
 const costs=mountCosts({el,current,plans,settings,save:saveCosts,fleet,width,orders,prepare(){
   el('allPlans').click()
   return plans().map(p=>[p,metrics.get(key(p))])
 }})
 return {costs,compute,stop,update,track,inspect,diagnose:diagnostics.show,close(){stop();diagnostics.reset();run=null}}
}
