function experimentUI({el,stop,current,restore,compute,width,fleet,active}){
 const token=location.hostname==='127.0.0.1'?new URLSearchParams(location.hash.slice(1)).get('store'):null
 const storageKey='LoopFork.v010.experiments'
 const standard=[{id:'DEMO',sku:'MIX',qty:30,release:0}]
 let orders=standard,source='默认批次',preview=null,history=[],seq=0
 const storeLabel=token?'本机 SQLite':'当前浏览器'
 const qty=rows=>rows.reduce((s,r)=>s+r.qty,0)
 const set=(rows,title)=>{
   orders=rows;source=title
   el('batch').textContent=title+' · '+rows.length+' 单 / '+qty(rows)+' 托'
 }
 set(standard,source)
 el('storage').textContent=storeLabel
 function status(msg,bad=false){
   el('expNote').textContent=msg;el('expNote').style.color=bad?'#a03a21':'#126c60'
 }
 function addCells(row,values){
   for(const value of values)row.insertCell().textContent=value
 }
 function show(rows){
   el('orderRows').replaceChildren()
   for(const r of rows)addCells(el('orderRows').insertRow(),[r.id,r.sku,r.qty,r.release])
   el('orderInfo').textContent=rows.length+' 个订单 · '+qty(rows)+' 托 · '+qty(rows)*2+' 趟搬运'
 }
 el('ordersOpen').onclick=()=>{
   stop();preview=null;el('useOrders').disabled=true;show(orders)
   el('orderInfo').textContent='当前批次　'+el('orderInfo').textContent
   el('orderBox').showModal()
 }
 el('ordersClose').onclick=()=>{seq++;el('orderBox').close()}
 el('orderBox').oncancel=()=>seq++
 el('pickOrder').onclick=()=>el('orderFile').click()
 el('orderFile').onchange=async()=>{
   const file=el('orderFile').files[0];el('orderFile').value=''
   if(!file)return
   const id=++seq
   preview=null;el('useOrders').disabled=true
   el('orderRows').replaceChildren();el('orderInfo').textContent='读取中…'
   try{
     if(file.size>5000000||!/\.xlsx$/i.test(file.name))throw Error('请选择 5 MB 以内的 .xlsx 文件。')
     const rows=await workbookRows(file)
     if(id!==seq)return
     preview={rows,title:file.name.slice(0,80)}
     show(rows);el('useOrders').disabled=false
   }catch(e){if(id===seq)el('orderInfo').textContent='未导入 · '+e.message}
 }
 el('orderTemplate').onclick=()=>{
   const a=document.createElement('a')
   a.href='data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,/*TEMPLATE64*/'
   a.download='orders.xlsx';a.click()
 }
 function apply(rows,title){
   seq++;set(rows,title);el('orderBox').close();compute()
   status('已按新批次重算，订单对所有自由布局方案生效。')
 }
 el('useOrders').onclick=()=>{if(preview)apply(preview.rows,preview.title)}
 el('defaultOrder').onclick=()=>apply(standard,'默认批次')
 async function store(snapshot){
   if(token){
     const r=await fetch('/experiments',{method:snapshot?'POST':'GET',
       headers:{'X-LoopFork':token,'Content-Type':'application/json'},
       body:snapshot?JSON.stringify(snapshot):undefined})
     if(!r.ok)throw Error('SQLite 请求失败，请确认 desktop.py 正在运行。')
     return r.json()
   }
   const rows=JSON.parse(localStorage.getItem(storageKey)||'[]')
   if(!snapshot)return rows
   rows.unshift(snapshot)
   localStorage.setItem(storageKey,JSON.stringify(rows))
 }
 el('record').onclick=async()=>{
   const r=active();if(!r||r.error)return
   el('record').disabled=true
   const snapshot={version:'0.17',date:new Date().toISOString(),plan:current(),orders,source,
     width:width(),fleet:fleet(),metres:r.metres,finish:r.ticks/4,shipped:r.shipped/4,capacity:r.capacity}
   try{await store(snapshot);status('已保存到'+storeLabel+' · '+snapshot.plan.name+' · '+snapshot.finish+' 秒')}
   catch(e){status('保存失败，请检查存储空间或本地服务。'+e.message,true)}
   finally{el('record').disabled=!!active()?.error}
 }
 const selected=()=>Array.from(el('records').querySelectorAll('input:checked'),v=>history[+v.value])
 function delta(){
   const rows=selected()
   if(rows.length!==2){el('delta').textContent='选择两条记录比较 · 已选 '+rows.length+' 条';return}
   const [a,b]=rows
   const sign=n=>n>0?'+'+n:String(n)
   const same=JSON.stringify(a.orders)===JSON.stringify(b.orders)
   el('delta').textContent=(same?'相同订单':'订单不同，请谨慎比较')+' · 上行减下行　回站 '+sign(a.finish-b.finish)+' 秒　里程 '+sign(a.metres-b.metres)+' 米　可达货位 '+sign(a.capacity-b.capacity)
 }
 function replay(s){
   try{
     const rows=checkOrders(s.orders)
     if(geometry.check(s.plan)||!Number.isInteger(s.fleet)||s.fleet<1||s.fleet>fleetSearch.max||![8,10,12,16].includes(s.width))throw Error('快照参数不完整。')
     const activate=()=>{
       el('widthAGV').value=s.width;el('fleetAGV').value=s.fleet;set(rows,s.source)
     }
     if(!restore(s.plan,activate))throw Error('方案数已达上限，请先移除一个方案。')
     el('historyBox').close()
     const r=active()
     status(r.ticks/4===s.finish&&r.metres===s.metres?'已恢复布局与订单，重算用时和里程一致。':'重算结果与原记录有差异。',r.ticks/4!==s.finish||r.metres!==s.metres)
   }catch(e){el('delta').textContent=e.message}
 }
 const fields=s=>[new Date(s.date).toLocaleString('zh-CN',{hour12:false}),s.plan.name,s.source,qty(s.orders),s.fleet,s.width/10,s.capacity,s.metres,s.shipped,s.finish]
 el('historyOpen').onclick=async()=>{
   stop()
   try{
     history=(await store()).slice(0,100)
     el('records').replaceChildren()
     history.forEach((s,i)=>{
       const row=el('records').insertRow(),box=document.createElement('input')
       box.type='checkbox';box.value=i;box.onchange=delta
       box.setAttribute('aria-label','选择记录 '+(i+1));row.insertCell().append(box)
       addCells(row,fields(s))
       const b=document.createElement('button');b.textContent='恢复';b.onclick=()=>replay(s);row.insertCell().append(b)
     })
     delta()
     if(!history.length)el('delta').textContent='暂无记录。点击“保存实验”可保存当前方案、参数、订单和结果。'
     el('historyExport').disabled=!history.length;el('historyBox').showModal()
   }catch(e){status('读取失败 · '+e.message,true)}
 }
 el('historyClose').onclick=()=>el('historyBox').close()
 el('historyExport').onclick=()=>{
   const subset=selected()
   downloadCsv('LoopFork-history.csv',['保存时间,方案,批次,托数,车辆,净宽米,可达货位,里程米,末托发运秒,回站秒',
     ...(subset.length?subset:history).map(s=>fields(s).map(v=>typeof v==='string'?csvText(v):v).join(','))])
 }
 return ()=>orders
}
