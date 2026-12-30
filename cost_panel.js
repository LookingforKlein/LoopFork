function mountCosts({el,current,plans,settings,save,prepare,fleet,width,orders}){
 const E=economics,dialog=el('costDialog'),choice=el('costChoice')
 const keys=Object.keys(E.fields)
 const number=(x,n=2)=>x.toLocaleString('zh-CN',{maximumFractionDigits:n})
 const money=x=>number(x/10000,3)
 let inputs,results,a,qty
 const groups={batches:'工作安排',rack:'设备购置',rent:'年度运营',contract:'外包基准'}
 let grid
 for(const key of keys){
   const [label,,min,max,integer]=E.fields[key]
   if(groups[key]){
     const h=document.createElement('h3');h.textContent=groups[key]
     grid=document.createElement('div');grid.className='fields'
     el('costSettings').append(h,grid)
   }
   const field=document.createElement('label'),input=document.createElement('input')
   field.textContent=label;input.id='cost_'+key;input.type='number'
   input.min=min;input.max=max;input.step=integer?'1':'any'
   field.append(input);grid.append(field)
 }
 function load(values){
   for(const key of keys)el('cost_'+key).value=values[key]
   refresh()
 }
 function chart(v){
   const svg=el('costChart')
   const end=Math.max(1,v.limit,v.volume)
   const peak=Math.max(1,v.fixed+v.variable*end,a.contract+a.rate*end)
   const x=n=>70+560*n/end,y=n=>139-102*n/peak
   const line=(x1,y1,x2,y2,color,stroke=1,dash='none')=>
     '<line x1="'+x1+'" x2="'+x2+'" y1="'+y1+'" y2="'+y2+'" stroke="'+color+'" stroke-width="'+stroke+'" stroke-dasharray="'+dash+'"/>'
   const label=(x,y,s,color='#52687b',anchor='middle')=>
     '<text x="'+x+'" y="'+y+'" font-size="11" fill="'+color+'" text-anchor="'+anchor+'">'+s+'</text>'
   const green='#007d72',blue='#446ab9'
   let out=label(6,17,'万元 / 年','#52687b','start')+label(630,172,'托 / 年','#52687b','end')
   for(const [cx,col,s] of [[398,green,'自营'],[478,blue,'外包'],[555,'#ad571a','目标量']])
     out+=line(cx,13,cx+20,13,col,2)+label(cx+25,17,s,col,'start')
   for(let i=0;i<=4;i++){
     const price=i*peak/4,n=i*end/4
     out+=line(70,y(price),630,y(price),'#e0e9ef')+label(63,y(price)+4,number(price/10000,2),'#52687b','end')
     out+=label(x(n),155,number(n,0))
   }
   if(v.volume>v.limit)out+='<rect x="'+x(v.limit)+'" y="32" width="'+(630-x(v.limit))+'" height="107" fill="#e89c3026"/>'
   out+=line(70,y(a.contract),630,y(a.contract+end*a.rate),blue,2.5)
   out+=line(70,y(v.fixed),x(v.limit),y(v.fixed+v.limit*v.variable),green,2.5)
   out+=line(x(v.volume),29,x(v.volume),139,'#ad571a',1.6,'5 3')
   if(v.threshold!==null&&v.threshold<=v.limit)out+='<circle cx="'+x(v.threshold)+'" cy="'+y(v.fixed+v.threshold*v.variable)+'" r="4" fill="#263f53" />'
   svg.innerHTML=out
 }
 function row(table,values){
   const tr=el(table).insertRow()
   for(const v of values)tr.insertCell().textContent=v
   return tr
 }
 function parts(v){
   return [['货架购置',v.rackCost,v.racks+' 组'],['车辆购置',v.vehicleCost,fleet()+' 辆'],['托盘购置',v.palletCost,v.pallets+' 个'],
     ['房租 / 年',v.rent,v.area+' m²'],['人工 / 年',v.labor,a.people*a.shifts+' 人'],['维护 / 年',v.maintenance,a.maintenance+'%'],
     ['电费 / 年',v.energy,number(v.kwh)+' kWh'],['设备分摊 / 年',v.amortization,a.life+' 年'],
     ['现金支出 / 年',v.cash,'不含设备购置与分摊'],['外包费用 / 年',v.baseline,'同一目标业务量'],['现金节省 / 年',v.savings,'外包费用减自营现金支出']]
 }
 function payback(v){
   if(!v.feasible)return '超产能'
   if(v.payback===null)return '无正节省'
   if(v.capital===0)return '无需投资'
   return v.payback>a.life?'超分摊期':number(v.payback)+' 年'
 }
 function refresh(){
   a=Object.fromEntries(keys.map(k=>[k,el('cost_'+k).valueAsNumber]))
   const issue=E.error(a)
   el('costError').textContent=issue
   el('costValid').hidden=el('costSave').disabled=el('costCSV').disabled=!!issue
   if(issue)return
   results=inputs.map(({plan,run})=>E.evaluate(plan,run,a))
   const v=results[+choice.value]
   el('costDetail').hidden=!!v.invalid
   const cards=el('costCards');cards.replaceChildren()
   const alert=el('costAlert')
   if(v.invalid)alert.textContent='此方案未能完成仿真，请先在规划诊断中检查布局和库存。'
   else{
     for(const [s,value] of [['初始投资 · 万元',money(v.capital)],['年总成本 · 万元',v.feasible?money(v.annual):'—'],['单托成本 · 元',v.feasible?number(v.unit):'—'],['静态回收期',payback(v)]]){
       const box=document.createElement('div'),name=document.createElement('small'),b=document.createElement('b')
       name.textContent=s;b.textContent=value;box.append(name,b);cards.append(box)
     }
     alert.textContent=!v.feasible?'每天最多完成 '+v.dailyMax+' 批，目标 '+a.batches+' 批超出产能。请减少目标量或调整班次后重算。':
       '相对外包，年现金'+(v.savings>=0?'节省 ':'增加 ')+number(Math.abs(v.savings))+' 元。计入设备分摊后，自营每年'+(v.annual<=v.baseline?'少支出 ':'多支出 ')+number(Math.abs(v.annual-v.baseline))+' 元。'
     el('costFacts').textContent='目标 '+number(v.volume)+' 托 / 年　·　产能上限 '+number(v.limit)+' 托 / 年　·　每批 '+number(v.metres)+' 米，'+number(v.seconds)+' 秒回站'
     el('costCross').textContent='成本平衡点　'+E.crossing(v)
     el('costParts').replaceChildren()
     for(const [label,value,note] of parts(v))if(v.feasible||!['电费 / 年','现金支出 / 年','现金节省 / 年'].includes(label))row('costParts',[label,number(value)+' 元',note])
     chart(v)
   }
   el('costRows').replaceChildren()
   results.forEach((r,i)=>{
     const tr=row('costRows',r.invalid?[r.name,'未完成','—','—','—','—']:[r.name,r.seconds,r.dailyMax,money(r.capital),r.feasible?money(r.annual):'超产能',r.feasible?number(r.unit):'—'])
     if(i===+choice.value)tr.className='active'
   })
   const valid=results.filter(r=>r.feasible),best=Math.min(...valid.map(r=>r.annual))
   el('costBest').textContent=valid.length?'满足目标 '+valid.length+' / '+results.length+' 个方案，年成本最低为 '+valid.filter(r=>Math.abs(r.annual-best)<.005).map(r=>r.name).join('、')+'。':'当前没有可满足目标的方案。'
 }
 el('costSettings').oninput=choice.onchange=refresh
 el('costReset').onclick=()=>load(E.defaults())
 el('costClose').onclick=()=>dialog.close()
 el('costSave').onclick=()=>{save(a);dialog.close()}
 el('costCSV').onclick=()=>{
   const rows=[['参数','数值'],['每批托数',qty],['车数',fleet()],['净宽米',width()/10],...keys.map(k=>[E.fields[k][0],a[k]]),[],
     ['方案','状态','面积m²','每批米','回站秒','日产能批','年目标托','年产能托','初始投资元','年现金支出元','年总成本元','单托元','外包年费元','年现金节省元','回收年','成本交点托/年','交点解释']]
   for(const v of results){
     if(v.invalid){rows.push([v.name,'仿真未完成']);continue}
     const ok=n=>v.feasible?n:''
     rows.push([v.name,v.feasible?'满足':'超产能',v.area,v.metres,v.seconds,v.dailyMax,v.volume,v.limit,v.capital,ok(v.cash),ok(v.annual),ok(v.unit),v.baseline,ok(v.savings),v.payback??payback(v),v.threshold??'',E.crossing(v)])
   }
   rows.push([],['方案','明细','金额元','备注'])
   for(const v of results)if(v.feasible)for(const entry of parts(v))rows.push([v.name,...entry])
   downloadCsv('LoopFork-economics.csv',rows.map(r=>r.map(v=>typeof v==='number'?String(+v.toFixed(6)):csvText(v)).join(',')))
 }
 return ()=>{
   qty=orders().reduce((sum,o)=>sum+o.qty,0)
   inputs=prepare().map(([plan,values])=>({plan,run:{fleet:fleet(),qty,metres:values[1],seconds:values[3]}}))
   choice.replaceChildren(...plans().map((p,i)=>new Option(p.name,i)))
   choice.value=String(plans().indexOf(current()))
   el('costContext').textContent=qty+' 托 / 批 · '+fleet()+' 辆 AGV · 净宽 '+width()/10+' 米 · 各方案共用下列参数，金额为人民币。'
   load(settings()||E.defaults());dialog.showModal();dialog.scrollTop=0
 }
}
