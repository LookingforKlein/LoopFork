function mountDiagnosis({el,current,orders,active,stop,compute,rackLabel,fleet}){
 const dialog=el('diagnosis'),svg=el('floor'),selector=el('heatMode')
 const m=v=>+(v/10).toFixed(2),area=v=>+(v/100).toFixed(2)
 const title=['入库口','出库口']
 let data,traffic,alternatives
 function reset(){
   svg.querySelector('#diagnosticLayer')?.remove()
   data=traffic=alternatives=null
   selector.value='off';el('heatLegend').hidden=true
   for(const opt of selector.options)if(['moves','conflicts'].includes(opt.value))opt.disabled=!!active()?.error
 }
 function read(){
   if(!data){data=diagnosis.report(current(),active());traffic=data.traffic}
   return data
 }
 function show(){
   stop()
   const p=current(),r=active(),{dead,lost,reserved,space}=read()
   const {ports,waiting,delayed}=traffic
   el('diagName').textContent='规划诊断 · '+p.name
   el('diagContext').textContent=fleet()+' 辆 AGV　·　净宽 '+m(r.width)+' 米　·　'+area(p.w*p.d)+' m²　·　'+(r.error?'作业未完成':'整批 '+r.total+' 托')
   const tiles=el('diagTiles');tiles.replaceChildren()
   for(const [label,value] of [['可达 / 名义货位',r.connected?r.capacity+' / '+r.nominal:'待验证'],['不可达货位',lost==null?'—':lost+' 位'],['起始可用',r.connected?(r.free||0)+' 位':'—'],['冲突推迟合计',r.error?'—':waiting/4+' 车秒']]){
     const cell=document.createElement('div'),small=document.createElement('small'),b=document.createElement('b')
     small.textContent=label;b.textContent=value;cell.append(small,b);tiles.append(cell)
   }
   el('tryUnload').disabled=!!r.error;el('trial').textContent=''
   const narrow=dead.filter(d=>Math.max(...d.gaps)<r.width)
   const advice=[]
   if(!r.nominal)advice.push('先放置货架，并在货架长边留出连续通道。')
   if(r.error)advice.push(r.error)
   if(narrow.length){
     const d=narrow[0],delta=m(r.width-Math.max(...d.gaps))
     advice.push(narrow.length+' 组货架两侧均偏窄。'+rackLabel(d.id)+' 较宽一侧仍差 '+delta+' 米，试移动相邻设备后重算。')
   }
   if(dead.length>narrow.length)advice.push('部分货架中点有空间，仍需检查交接点、立柱和通往出入库口的连续路线。')
   if(reserved)advice.push('不可达货架上有 '+reserved+' 托期初库存。')
   if(!advice.length)advice.push('全部货架可达。'+(waiting?'可复制方案调整出入口，保持同批订单和车数，比较冲突推迟与回站时间。':'本批未发现发车冲突。'))
   el('diagAdvice').textContent=advice.join(' ')
   const gap=geometry.closestRows(p)
   el('gapInfo').textContent=(gap?'最窄平行排间距 '+m(gap.gap)+' 米。':'无可比较的平行排。')+(dead.length?'竖架按左 / 右，横架按上 / 下。':'')
   el('rackIssues').hidden=!dead.length
   const rows=el('deadRows');rows.replaceChildren()
   for(const d of dead){
     const row=rows.insertRow()
     for(const v of [rackLabel(d.id),d.gaps.map(m).join(' / '),d.lost,d.reserved])row.insertCell().textContent=v
   }
   const free=p.w*p.d-p.items.reduce((s,o)=>s+o.w*o.d,0)
   el('emptyArea').textContent='未占地 '+area(free)+' m²（扣除设备与出入口）。最大连续空矩形 '+m(space.w)+' × '+m(space.d)+' 米，面积 '+area(space.area)+' m²。可能包含通道，请保留车辆通行空间。'
   el('gateInfo').textContent=ports.map((v,i)=>title[i]+(v.count?' '+v.count+' 个，首个'+(v.usable?'有接入点':'无可用接入点')+(r.error?'':'，区内冲突 '+v.ticks/4+' 车秒'):'缺失')).join('。')+'。'
   el('delayInfo').textContent=r.error?'修正方案并重算后可查看冲突。':delayed+' / '+r.trips.length+' 趟推迟发车。每次推迟 0.25 秒，按首个检测到的冲突位置归因。车辆在入口外等待，图中位置并非停车点。'
   for(const b of dialog.querySelectorAll('[data-layer]'))b.disabled=b.dataset.layer!=='space'&&!!r.error
   if(!alternatives)alternatives=[8,10,12,16].map(width=>{
     const v=width===r.width?r:metricFlow.analyse(p,width)
     return {width,capacity:v.connected?v.capacity:null}
   })
   const choices=el('widthChoices');choices.replaceChildren()
   for(const {width,capacity} of alternatives){
     const b=document.createElement('button')
     b.textContent=m(width)+' m · '+(capacity==null?'未连通':capacity+' 位')
     b.className=width===r.width?'on':''
     b.disabled=width===r.width
     b.onclick=()=>{el('widthAGV').value=width;compute();show()}
     choices.append(b)
   }
   el('widthHint').textContent='点选会更改本次车辆净宽并从零重算。'
   if(!dialog.open)dialog.showModal()
 }
 function layer(){
   svg.querySelector('#diagnosticLayer')?.remove()
   const type=selector.value,r=active()
   el('heatLegend').hidden=type==='off'||!r
   if(!r||type==='off')return
   const {space}=read()
   const isSpace=type==='space',hot=type==='conflicts'
   el('heatKey').hidden=isSpace
   const node=document.createElementNS(svg.namespaceURI,isSpace?'rect':'image')
   node.id='diagnosticLayer';node.style.pointerEvents='none'
   function attr(values){for(const [k,v] of Object.entries(values))node.setAttribute(k,v)}
   if(isSpace){
     attr({x:space.x,y:space.y,width:space.w,height:space.d,fill:'#0ba89433',stroke:'#05877c','stroke-width':.7})
     el('heatText').textContent='最大空矩形 '+area(space.area)+' m²，可能含通道。'
   }else{
     const counts=traffic[type],canvas=document.createElement('canvas')
     canvas.width=r.nx;canvas.height=r.ny
     const c=canvas.getContext('2d')
     let max=0
     for(const n of counts.values())max=Math.max(max,n)
     for(const [i,n] of counts){
       const t=Math.sqrt(n/max)
       c.fillStyle=t>.8?'#db3e27':t>.55?'#f98533':t>.32?'#ffc34e':'#34b9b0'
       c.fillRect(i%r.nx,Math.floor(i/r.nx),1,1)
     }
     attr({x:-1.25,y:-1.25,width:r.nx*2.5,height:r.ny*2.5,href:canvas.toDataURL(),opacity:.85})
     node.style.imageRendering='pixelated'
     el('heatText').textContent=hot?'整批 · 单点最高 '+max/4+' 车秒，表示发车推迟归因。':'整批 · 单点最高 '+max+' 次移动，不计停留。'
   }
   svg.insertBefore(node,svg.querySelector('[data-i]')||svg.querySelector('#motion'))
 }
 function apply(type){
   if(el('floor').hidden)el('top').click()
   if(type!=='off'){el('net').checked=false;svg.querySelector('#metricNet')?.remove()}
   selector.value=type;layer()
 }
 selector.onchange=()=>apply(selector.value)
 for(const b of dialog.querySelectorAll('[data-layer]'))b.onclick=()=>{
   dialog.close();apply(b.dataset.layer);el('fit').click()
 }
 el('tryUnload').onclick=()=>{
   const r=active()
   const trial=metricFlow.schedule(r,fleet(),30,orders(),16)
   const delta=(r.ticks-trial.ticks)/4
   el('trial').textContent='仅改变卸货时长，全车回站从 '+r.ticks/4+' 秒变为 '+trial.ticks/4+' 秒，'+
     (delta===0?'用时不变。':(delta>0?'缩短 ':'增加 ')+Math.abs(delta)+' 秒。')+'原回放保持 8 秒。'
 }
 el('diagClose').onclick=()=>dialog.close()
 el('diagCSV').onclick=()=>{
   const r=active(),p=current(),{dead,lost,space}=data
   const rows=[['项目','数值','说明'],['方案',p.name,''],['车辆净宽',m(r.width),'米'],['车数',fleet(),'辆'],['名义货位',r.nominal,'位'],['不可达货位',lost??'待验证','位'],['最大空矩形',area(space.area),'平方米'],['发车冲突推迟',r.error?'—':traffic.waiting/4,'车秒'],['建议',el('diagAdvice').textContent,'']]
   if(el('trial').textContent)rows.push(['卸货试算',el('trial').textContent,'同批订单'])
   for(const [i,v] of traffic.ports.entries())rows.push([title[i],r.error?'—':v.ticks/4,'首个口区内冲突车秒'])
   for(const d of dead)rows.push([rackLabel(d.id),d.lost,'不可达货位，两侧净距 '+d.gaps.map(m).join(' / ')+' 米'])
   for(const v of alternatives)rows.push([m(v.width)+' 米净宽',v.capacity??'未连通','可达货位'])
   downloadCsv('LoopFork-diagnosis.csv',rows.map(row=>row.map(csvText).join(',')))
 }
 return {show,reset,layer,clear:()=>apply('off')}
}
