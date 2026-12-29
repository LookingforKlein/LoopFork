let stock=Array(240).fill(null), stockKey='', stockVersion=0
const inventoryMode=()=>$('routing').value==='stock'
const rackName=id=>'R'+trackingId(id)
const locationName=slot=>rackName(Math.floor(slot/6))+'-'+(1+Math.floor(slot%6/2))+(slot%2?'右':'左')
const colors={A:'#d8903b',B:'#4185bf',C:'#12a88b'}
function prepareStock(){
  $('inventory').hidden=!inventoryMode()
  $('classic').hidden=inventoryMode()
  $('workTitle').textContent=inventoryMode()?'已完成任务':'已完成订单'
  $('utilTitle').textContent=inventoryMode()?'出库卸货占比':'卸货口利用率'
  $('progressTitle').textContent=inventoryMode()?'任务进度':'订单进度'
  $('jobs').textContent=inventoryMode()?'任务明细':'订单明细'
  $('csv').textContent=inventoryMode()?'库存流水':'↓ 导出 CSV'
  $('policy').options[0].textContent=inventoryMode()?'顺序派单':'先到先服务'
  $('policy').options[1].textContent=inventoryMode()?'通道均衡':'取货站均衡'
  $('invalid').hidden=!run.empty
  for(const id of ['jobs','csv','track','reset','speed','stockFile'])$(id).disabled=!!run.empty
  slider.disabled=!!run.empty
  $('play').disabled=!!run.empty||!$('plan').hidden
  stockKey='';stockVersion++
  stock.fill(null)
  if(!inventoryMode())return
  $('rack').innerHTML=run.racks.map(r=>'<option value="'+r.id+'">'+rackName(r.id)+(r.route?'':' · 不可达')+'</option>').join('')
  $('stockBody').hidden=!!run.empty
}
function stockAt(k){
  if(!inventoryMode()||run.empty)return
  const movements=run.events.filter(e=>e.time<=k)
  if(stockKey!==String(movements.length)){
    stockKey=String(movements.length)
    stock.fill(null)
    for(const e of movements)stock[e.slot]=e.sku
    stockVersion++
  }
  const put=movements.filter(e=>e.sku).length, picked=movements.length-put
  const shipped=run.jobs.filter(j=>!j.inbound && j.end<=k).length
  const receiving=run.jobs.filter(j=>j.inbound && j.start<=k).length
  const capacity=run.racks.filter(r=>r.route).length*6
  $('balance').textContent='已收 '+receiving+'　上架 '+put+'　拣出 '+picked+'　发运 '+shipped
  $('onhand').textContent=(put-picked)+' / '+capacity+' 托'
  $('transit').textContent='在途 '+(receiving-put+picked-shipped)+' 托'
  $('sku').innerHTML=Object.keys(colors).map(s=>'<b style="color:'+colors[s]+'">'+s+'　'+stock.filter(v=>v===s).length+'</b>').join('')
  const id=+$('rack').value
  $('slots').innerHTML=[4,5,2,3,0,1].map(pos=>{
    const idx=id*6+pos,s=stock[idx],job=run.jobs.find(j=>j.slot===idx&&j.start<=k&&j.transfer>k)
    return '<span style="border-left:4px solid '+(colors[s]||'#cbd5df')+'">'+locationName(idx).slice(4)+'　'+(s||'空')+(job?' · 锁定':'')+'</span>'
  }).join('')
  const last=movements.at(-1)
  $('event').textContent=last?last.time+' s · '+locationName(last.slot)+' · '+(last.sku?'上架 ':'拣出 ')+run.jobs[last.id-1].sku:'等待首笔上架'
}
function stockOverlay(pen,k){
  if(!inventoryMode()||run.empty)return
  const j=occupiedJobs[k][tracking],id=j?Math.floor(j.slot/6):null
  for(const rack of run.racks){
    const [x,y]=project(rack.x,rack.y,2.46)
    const active=rack.id===id
    if(rack.route&&!active&&rack.id!==+$('rack').value)continue
    pen.fillStyle=!rack.route?'#9b4939':active?'#087e75':'#263e59'
    pen.fillRect(x-21,y-9,42,17)
    pen.fillStyle='white';pen.textAlign='center';pen.font='bold 11px Arial'
    pen.fillText(rackName(rack.id)+(rack.route?' · '+stock.slice(6*rack.id,6*rack.id+6).filter(Boolean).length:' ×'),x,y+3)
  }
}
$('rack').onchange=()=>{stockAt(Math.floor(t));draw()}
function stockExport(kind){
  const rows=[]
  if(kind==='jobs'){
    rows.push('任务号,类型,SKU,货位,车辆号,到达秒,派单秒,货架交接秒,回站完成秒')
    for(const j of run.jobs)rows.push([j.id,j.inbound?'入库':'出库',j.sku,locationName(j.slot),j.vehicle+1,j.release,j.start,j.transfer,j.end].join(','))
  }else if(kind==='events'){
    rows.push('时刻秒,任务号,SKU,货位,动作,变动托数,在架总托数')
    let total=0
    for(const e of run.events){
      const change=e.sku?1:-1
      total+=change
      rows.push([e.time,e.id,run.jobs[e.id-1].sku,locationName(e.slot),e.sku?'上架':'拣出',change,total].join(','))
    }
  }else{
    const k=Math.floor(t)
    rows.push('时刻秒,货架,货位,可达,SKU,预留任务号')
    for(const r of run.racks)for(let i=6*r.id;i<6*r.id+6;i++){
      const j=run.jobs.find(j=>j.slot===i&&j.start<=k&&j.transfer>k)
      rows.push([k,rackName(r.id),locationName(i),r.route?'是':'否',stock[i]||'',j?.id||''].join(','))
    }
  }
  downloadCsv('LoopFork-'+kind+'.csv',rows)
}
$('stockFile').onclick=()=>stockExport('snapshot')
