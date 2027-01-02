function mountFleetSearch({el,current,orders,width,fleet,settings,saveCosts,compute,stop,active}){
 const dialog=el('fleetDialog'),workerSource=/*FLEET_SOURCE*/''
 const status=el('fleetStatus'),progress=el('fleetProgress')
 const demand=el('fleetDemand'),budget=el('fleetBudget'),tolerance=el('fleetTolerance')
 const labels={lowest:'年成本最低',fastest:'回站最快',balanced:'折中推荐'}
 const fmt=(n,d=2)=>n.toLocaleString('zh-CN',{maximumFractionDigits:d})
 let worker,source,samples,result,selected,prices,epoch=0
 function dispose(){
   epoch++
   worker?.terminate();worker=null
   if(source)URL.revokeObjectURL(source)
   source=null
 }
 function reason(r){
   return [!r.feasible?'产能不足':'',r.over?'超预算':''].filter(Boolean).join('、')||'达标'
 }
 function select(row){
   selected=row
   for(const b of el('fleetOptions').children)b.classList.toggle('on',Number(b.dataset.n)===row.fleet)
   for(const tr of el('fleetRows').children)tr.classList.toggle('active',Number(tr.dataset.n)===row.fleet)
   const base=result.rows[fleet()-1],delta=base.seconds-row.seconds
   let note='相较当前 '+base.fleet+' 辆，选 '+row.fleet+' 辆每批'+(delta===0?'回站时间不变':(delta>0?'节省 ':'增加 ')+fmt(Math.abs(delta))+' 秒')
   if(base.feasible&&row.feasible){
     const diff=base.annual-row.annual
     note+=diff===0?'，年成本不变':'，年成本'+(diff>0?'减少 ':'增加 ')+fmt(Math.abs(diff))+' 元'
   }
   if(row.fleet>1){
     const prev=result.rows[row.fleet-2]
     note+='。从 '+prev.fleet+' 辆加到 '+row.fleet+' 辆，购置费增加 '+fmt(row.capital-prev.capital)+' 元，每批'+
       (prev.seconds===row.seconds?'用时不变':(prev.seconds>row.seconds?'缩短 ':'增加 ')+fmt(Math.abs(prev.seconds-row.seconds))+' 秒')
   }
   el('fleetNotice').textContent=note+'。'
   el('fleetSelected').textContent='已选 '+row.fleet+' 辆 · '+fmt(row.seconds)+' 秒 / 批 · '+row.dailyMax+' 批 / 日'
   el('fleetApply').disabled=false
 }
 function render(){
   if(samples.length!==fleetSearch.max)return
   prices={...(settings()||economics.defaults()),batches:demand.valueAsNumber}
   result=null;selected=null
   try{
     const limit=budget.value===''&&!budget.validity.badInput?Number.MAX_VALUE:budget.valueAsNumber*10000
     result=fleetSearch.compare(economics,current(),samples,prices,limit,tolerance.valueAsNumber)
   }catch(e){
     status.textContent=e.message;el('fleetExport').disabled=true;el('fleetReport').hidden=true;return
   }
   status.textContent='';el('fleetReport').hidden=false;el('fleetExport').disabled=false
   const options=el('fleetOptions'),table=el('fleetRows')
   options.replaceChildren();table.replaceChildren()
   for(const [key,label] of Object.entries(labels)){
     const r=result[key]
     if(!r)continue
     const b=document.createElement('button')
     b.dataset.n=r.fleet
     b.innerHTML=label+'<b>'+r.fleet+' 辆</b><span>'+fmt(r.seconds)+' 秒 / 批　'+fmt(r.annual/10000,3)+' 万元 / 年</span>'
     b.onclick=()=>select(r);options.append(b)
   }
   result.rows.forEach((r,i)=>{
     const tr=table.insertRow();tr.dataset.n=r.fleet
     if(!r.ok)tr.className='muted'
     const vals=[r.fleet+' 辆'+(r.fleet===fleet()?' · 当前':''),fmt(r.seconds),i?fmt(result.rows[i-1].seconds-r.seconds):'—',fmt(r.delay),r.dailyMax,fmt(r.capital/10000,3),r.feasible?fmt(r.annual/10000,3):'—',r.feasible?fmt(r.unit):'—',(r.frontier?'★ ':'')+reason(r)]
     for(const v of vals)tr.insertCell().textContent=v
     if(r.frontier)tr.lastChild.className='front'
     const b=document.createElement('button');b.textContent='选择';b.disabled=!r.ok
     b.onclick=()=>select(r);tr.insertCell().append(b)
   })
   if(result.balanced)select(result.balanced)
   else{
     const enough=result.rows.filter(r=>r.feasible)
     const max=Math.max(...result.rows.map(r=>r.dailyMax))
     el('fleetNotice').textContent=enough.length?'达到目标至少需要设备投资 '+fmt(Math.min(...enough.map(r=>r.capital))/10000,4)+' 万元，请调整预算。':
       '在当前排班下，1–12 辆车最多完成 '+max+' 批 / 日。可试着调整班次、布局或日目标。'
     el('fleetSelected').textContent='没有满足条件的车数'
     el('fleetApply').disabled=true
   }
 }
 function accept(row){
   samples.push(row);progress.value=samples.length
   status.textContent='正在计算 '+samples.length+' / '+fleetSearch.max+' 组车数…'
   if(samples.length===fleetSearch.max){dispose();progress.hidden=true;render()}
 }
 function fail(text){
   dispose();progress.hidden=true;status.textContent=text
 }
 function open(){
   stop();dispose();samples=[];result=null;selected=null
   const p=current(),a=settings()||economics.defaults(),batch=orders(),netWidth=width()
   demand.value=a.batches;budget.value='';tolerance.value=5
   el('fleetPrices').textContent=a.shifts+' 班 × '+a.hours+' 小时 · '+a.days+' 天 / 年 · '+fmt(a.agv/10000,4)+' 万元 / 辆'
   el('fleetContext').textContent=p.name+' · 每批 '+batch.reduce((s,o)=>s+o.qty,0)+' 托 · 净宽 '+netWidth/10+' 米 · 同批订单逐一试跑 1–12 辆 · '+(settings()?'已保存的经济参数':'教学示例价格')
   el('fleetExport').disabled=true;el('fleetReport').hidden=true;progress.hidden=false;progress.value=0
   status.textContent='正在计算车数方案…';dialog.showModal();dialog.scrollTop=0
   if(active().error)return fail(active().error)
   const token=epoch
   function fallback(){
     if(token!==epoch)return
     worker?.terminate();worker=null
     const map=metricFlow.analyse(p,netWidth)
     function step(){
       if(token!==epoch||!dialog.open)return
       try{accept(fleetSearch.sample(metricFlow,map,batch,samples.length+1))}
       catch(e){fail(e.message);return}
       if(token===epoch)setTimeout(step,0)
     }
     setTimeout(step,0)
   }
   try{
     source=URL.createObjectURL(new Blob([workerSource],{type:'text/javascript'}))
     worker=new Worker(source)
     worker.onmessage=({data})=>{
       if(token!==epoch||!dialog.open)return
       if(data.error)fail(data.error);else accept(data.row)
     }
     worker.onerror=e=>{e.preventDefault();fallback()}
     worker.postMessage({plan:p,width:netWidth,orders:batch})
   }catch{fallback()}
 }
 dialog.onclose=dispose
 el('fleetClose').onclick=()=>dialog.close()
 el('fleetInputs').oninput=render
 el('fleetApply').onclick=()=>{
   if(!selected?.ok)return
   if(prices.batches!==(settings()||economics.defaults()).batches)saveCosts(prices)
   el('fleetAGV').value=String(selected.fleet)
   dialog.close();compute()
 }
 el('fleetExport').onclick=()=>{
   const rows=[['方案',current().name],['净宽米',width()/10],['每批托数',samples[0].qty],['原车数',fleet()],['设备预算万元',budget.value||'不限'],['时间容差%',tolerance.valueAsNumber],
     ...Object.entries(economics.fields).map(([k,v])=>[v[0],prices[k]]),[],
     ['车数','回站秒','较少一辆节省秒','末托发运秒','冲突车秒','总里程米','批/日上限','设备投资元','年成本元','单托成本元','条件','非支配','推荐']]
   result.rows.forEach((r,i)=>rows.push([r.fleet,r.seconds,i?result.rows[i-1].seconds-r.seconds:'',r.shipped,r.delay,r.metres,r.dailyMax,r.capital,r.feasible?r.annual:'',r.feasible?r.unit:'',reason(r),r.frontier?'是':'否',Object.keys(labels).filter(k=>result[k]===r).map(k=>labels[k]).join('、')]))
   downloadCsv('LoopFork-fleet.csv',rows.map(row=>row.map(v=>typeof v==='number'?String(+v.toFixed(6)):csvText(v)).join(',')))
 }
 el('optimizeFleet').onclick=open
}
