function launchPlanner(host){
 const root=host.attachShadow({mode:'open'})
 root.innerHTML=/*MARKUP*/
 const el=id=>root.getElementById(id), svg=el('floor'), G=geometry
 const clone=v=>JSON.parse(JSON.stringify(v))
 const palette={rack:'#385875',pillar:'#8895a1',pallet:'#d8a05d',inlet:'#06897d',outlet:'#ca642b'}
 const defaults={rack:[40,15,45,3],pillar:[10,10,50,1],pallet:[12,10,12,1],inlet:[40,15,32,1],outlet:[40,15,32,1]}
 const shape=(type,x,y)=>{
   const [w,d,h,levels]=defaults[type]
   return {type,x,y,w,d,h,levels}
 }
 const demo={name:'A · 横向通道',w:320,d:200,h:70,items:[]}
 for(const y of [30,65,115,150])for(const x of [30,85,140,195,250])demo.items.push(shape('rack',x,y))
 demo.items.push(shape('inlet',30,185),shape('outlet',250,185),shape('pillar',5,95),shape('pillar',305,95))
 const denser=clone(demo);denser.name='B · 增加中排'
 for(const x of [30,85,140,195,250])denser.items.push(shape('rack',x,90))
 let state={plans:[demo,denser],index:0},selected=0,tool='',drag=null,is3D=false
 let running=false
 let past=[],future=[],render=null
 const current=()=>state.plans[state.index]
 const factor=()=>Number(el('unit').value)
 const fields={x:'左侧 X',y:'顶部 Y',w:'沿 X 尺寸',d:'沿 Y 尺寸',h:'高度',levels:'层数'}
 el('inputs').innerHTML=Object.entries(fields).map(([k,n])=>'<label>'+n+'<input type="number" id="o'+k+'"></label>').join('')
 const nameOf=(item,i)=>G.names[item.type]+' '+String(i+1).padStart(2,'0')
 const note=(text,bad=false)=>{el('message').textContent=text;el('message').className=bad?'warn':''}
 let selection=new Set([0]),box=null
 function select(ids){
   selection=new Set(typeof ids==='number'?(ids<0?[]:[ids]):ids)
   selected=selection.values().next().value??-1
 }
 const chosen=()=>[...selection].map(i=>current().items[i])
 function commit(next,pick=selection){
   if(next.plans.length>20){note('单文件最多保存 20 套方案',true);return false}
   for(const p of next.plans){
     const issue=G.check(p)
     if(issue){paint();note(issue+'，本次修改未生效。',true);return false}
   }
   past.push(state);if(past.length>60)past.shift()
   future=[];state=next;select(pick);refresh()
   return true
 }
 function edit(change,pick=selection){
   const next=clone(state)
   change(next.plans[next.index])
   return commit(next,pick)
 }
 function undo(from,to){
   if(!from.length)return
   to.push(state);state=from.pop();select(-1);drag=null;refresh()
 }
 el('undo').onclick=()=>undo(past,future)
 el('redo').onclick=()=>undo(future,past)
 function use(type){
   if(is3D)toggle(false)
   tool=type
   for(const b of el('tools').children)b.classList.toggle('on',b.dataset.kind===type)
   if(type==='box')return note('拖框完整圈住设备，松开后可一起移动、对齐或复制。')
   if(!type&&selection.size>1)return note('已选 '+selection.size+' 件。拖动任意选中设备整体移动，Shift 点选增减，Esc 取消。')
   if(type==='erase')return note('点击要删除的设备，按 Esc 退出。')
   if(type==='pallet'||(!type&&current().items[selected]?.type==='pallet'))
     return note('占位托盘模拟地面堆货，会占地、挡路。搬运任务由默认批次或 Excel 订单生成。')
   if(!type&&!current().items.length)return note('先放货架，再在墙边放入库口和出库口。货架长边请留出通道。')
   note(type?'点击仓库内放置'+G.names[type]+(G.isGate({type})?'，自动吸附到最近的墙边。':'，可连续放置。'):'拖动设备移动。按 Shift 点选多件或拖框，选中后可在右侧阵列复制。')
 }
 for(const type of ['','box',...G.types,'erase']){
   const b=document.createElement('button')
   b.dataset.kind=type
   b.innerHTML=type==='box'?'▧　框选设备':type==='erase'?'×　删除设备':type?'<i style="background:'+palette[type]+'"></i>'+G.names[type]:'↖　选择 / 移动'
   b.onclick=()=>use(type);el('tools').append(b)
 }
 const fmt=n=>Number((n/factor()).toFixed(2))
 function setField(id,value,raw=false){el(id).value=raw?value:fmt(value);el(id).step=raw?1:fmt(1)}
 function value(id,raw=false){
   const v=el(id).valueAsNumber*(raw?1:factor())
   return Math.abs(v-Math.round(v))<1e-7?Math.round(v):NaN
 }
 function restore(plan,activate){
   const idx=state.plans.findIndex(p=>JSON.stringify(p)===JSON.stringify(plan))
   if(idx<0&&state.plans.length>=20)return false
   activate()
   const next=clone(state)
   next.index=idx<0?next.plans.push(plan)-1:idx
   return commit(next,-1)
 }
 mountStockEditor({el,current,clone,commitDraft:p=>{
   tool=''
   return edit(plan=>Object.assign(plan,p))
 },selected:()=>selected})
 const flow=mountFlow({el,restore,settings:()=>state.costs,saveCosts:costs=>{
   past.push(state);if(past.length>60)past.shift()
   future=[];state={...state,costs}
 },plans:()=>state.plans,current,three:()=>is3D?render:null})
 function layoutMode(on){
   running=on;drag=null;tool='';select(-1)
   el('wrap').classList.toggle('running',on)
   document.getElementById('simulate').classList.toggle('on',on)
   document.getElementById('simulate').textContent=on?'返回编辑':'运行仿真'
   for(const id of ['flowLeft','flowRight','timeline','simTable'])el(id).hidden=!on
   if(!on)flow.close()
 }
 document.getElementById('simulate').onclick=()=>{
   layoutMode(!running)
   if(!running&&is3D)toggle(false)
   else refresh()
 }
 document.getElementById('economy').onclick=()=>{
   if(!running)document.getElementById('simulate').click()
   flow.costs()
 }
 document.getElementById('diagnose').onclick=()=>{
   if(!running)document.getElementById('simulate').click()
   flow.diagnose()
 }
 mountCad({el,current,sample:demo,append(plan){
   const next=clone(state)
   next.index=next.plans.push(plan)-1
   tool='';drag=null
   if(is3D)toggle(false)
   return commit(next,-1)
 }})
 host.stopFlow=flow.stop
 function refresh(recalculate=true){
   const p=current(),o=p.items[selected],m=G.metrics(p)
   const occupied=p.items.reduce((n,item)=>n+(item.initial?.length||0),0)
   el('openStock').textContent='库存与货位 · '+occupied+' / '+m.slots
   el('openStock').disabled=!m.racks
   el('deletePlan').disabled=state.plans.length===1
   el('undo').disabled=!past.length;el('redo').disabled=!future.length
   el('planList').replaceChildren(...state.plans.map((p,i)=>new Option(p.name,i)))
   el('planList').value=state.index
   el('name').value=p.name
   for(const k of ['w','d','h'])setField(k,p[k])
   el('title').textContent=o?nameOf(o,selected)+' · '+(factor()===10?'m':'cm'):'设备属性'
   el('rackStock').hidden=selection.size!==1||o?.type!=='rack'
   if(o?.type==='rack')el('rackStock').textContent='查看货位 · '+(o.initial?.length||0)+' / '+o.levels*(o.perLevel??2)
   const multi=selection.size>1
   el('empty').hidden=!!o;el('props').hidden=!o||multi
   el('arrayOpen').hidden=!o||is3D
   el('groupTools').hidden=!multi||is3D
   if(multi){
     const b=G.bounds(chosen())
     el('title').textContent='已选 '+selection.size+' 件设备'
     el('groupSize').textContent='选区 '+fmt(b.w)+' × '+fmt(b.d)+(factor()===10?' m':' cm')+' · 按选区边缘对齐'
   }
   if(o)for(const k in fields){
     setField('o'+k,o[k],k==='levels')
     el('o'+k).parentElement.hidden=k==='levels'&&o.type!=='rack'
   }
   el('stats').innerHTML=[['仓库面积',+m.area.toFixed(2)+' m²'],['设备占地率',m.coverage.toFixed(1)+'%'],['体积占比',m.volume.toFixed(1)+'%'],['名义货位',m.slots]].map(([a,b])=>'<div><small>'+a+'</small><b>'+b+'</b></div>').join('')
   el('rows').replaceChildren()
   state.plans.forEach((v,i)=>{
     const r=el('rows').insertRow()
     if(i===state.index)r.className='active'
     for(const val of stats(v))r.insertCell().textContent=val
   })
   el('top').textContent=running?'平面回放':'平面编辑'
   if(running){
     if(!is3D)paint()
     if(recalculate)flow.compute();else flow.update()
     return
   }
   if(is3D){for(const b of el('tools').children)b.classList.remove('on');render(p,selection);note('点货架查看属性，左键旋转，右键或 Shift 拖动平移，滚轮缩放，双击复位。')}
   else{paint();use(tool)}
 }
 function stats(p){
   const m=G.metrics(p)
   return [p.name,m.area.toFixed(2),m.footprint.toFixed(2),m.coverage.toFixed(2)+'%',m.volume.toFixed(2)+'%',m.racks,m.slots,G.closestRows(p)?(G.closestRows(p).gap/10).toFixed(2):'—',['inlet','outlet'].map(type=>p.items.filter(v=>v.type===type).length).join(' / ')]
 }
 let camera=null,pan=null
 function view(){
   const {w,d}=current(),key=[state.index,w,d].join('/')
   const s=Math.max(w/32,d/19)
   if(camera?.key!==key)camera={key,x:w/2,y:d/2,z:1}
   const a=(w+s*5.2)/camera.z,b=(d+s*4.8)/camera.z
   svg.setAttribute('viewBox',[camera.x-a/2,camera.y-b/2,a,b].join(' '))
   if(!is3D)el('fit').textContent=Math.round(camera.z*100)+'% · 全景'
 }
 function zoom(scale,anchor=camera){
   if(is3D){render.zoom(scale);return}
   if(!scale)camera=null
   else{
     const z=Math.max(.25,Math.min(32,camera.z*scale))
     for(const k of ['x','y'])camera[k]=anchor[k]+(camera[k]-anchor[k])*camera.z/z
     camera.z=z
   }
   view()
 }
 el('larger').onclick=()=>zoom(1.25)
 el('smaller').onclick=()=>zoom(.8)
 el('fit').onclick=()=>zoom(0)
 svg.onwheel=e=>{e.preventDefault();if(!drag&&!box)zoom(Math.exp(-e.deltaY*.0015),xy(e))}
 svg.oncontextmenu=e=>e.preventDefault()
 function paint(){
   const p=current(),s=Math.max(p.w/32,p.d/19),g=+el('step').value
   const u=factor()===10?'m':'cm'
   view()
   let out='<defs><pattern id="lines" width="'+g+'" height="'+g+'" patternUnits="userSpaceOnUse"><path d="M0 '+g+'V0H'+g+'" stroke="#d7e2eb" stroke-width=".35" fill="none"/></pattern></defs>'
   out+='<rect width="'+p.w+'" height="'+p.d+'" fill="#fff"/><rect width="'+p.w+'" height="'+p.d+'" fill="url(#lines)" stroke="#638299" stroke-width=".9"/>'
   out+='<g font-family="Arial" font-size="'+s*.65+'" text-anchor="middle" fill="#48677b"><text x="'+p.w/2+'" y="'+(-.8*s)+'">'+fmt(p.w)+' '+u+'</text><text transform="translate('+(-s*.9)+' '+p.d/2+') rotate(-90)">'+fmt(p.d)+' '+u+'</text></g>'
   p.items.forEach((original,i)=>{
     const moving=drag&&selection.has(i),o=moving?drag.preview[i]:original
     const {x,y,w,d,type}=o, mark=selection.has(i)
     const bad=moving&&drag.invalid
     const col=bad?'#c43a34':palette[type],line=mark?Math.min(s*.18/camera.z,w/4,d/4):0
     out+='<g data-i="'+i+'" transform="translate('+x+' '+y+')" style="cursor:'+(running?(type==='rack'?'pointer':'grab'):'move')+'"><rect width="'+w+'" height="'+d+'" rx=".6" fill="'+col+'" stroke="'+(bad?'#c43a34':'#06b8a4')+'" stroke-width="'+line+'"/>'
     if(type==='rack'){
       const vertical=d>w
       out+='<g transform="'+(vertical?'translate('+w+' 0) rotate(90)':'')+'">'
       const a=Math.max(w,d),b=Math.min(w,d)
       for(const y0 of [0,b*.86])out+='<rect width="'+a+'" height="'+b*.14+'" y="'+y0+'" fill="#f5a54f"/>'
       out+='</g>'
     }
     const label=type==='rack'?'R'+String(i+1).padStart(2,'0'):type==='inlet'?'IN':type==='outlet'?'OUT':''
     out+='<text transform="translate('+w/2+' '+d/2+') rotate('+(d>w?-90:0)+')" text-anchor="middle" dominant-baseline="central" fill="white" font-size="'+Math.min(s*.62,Math.min(w,d)*.52,Math.max(w,d)/3)+'">'+label+'</text></g>'
   })
   const pair=G.closestRows(p)
   if(pair&&!drag&&!running){
     const {start,end,center,vertical,gap}=pair
     const x=vertical?(start+end)/2:center,y=vertical?center:(start+end)/2
     const line=vertical?'M'+start+' '+y+'H'+end:'M'+x+' '+start+'V'+end
     const label=fmt(gap)+' '+u
     out+='<g pointer-events="none"><path d="'+line+'" fill="none" stroke="#be4924" stroke-width=".85"/>'
     out+='<text x="'+(vertical?x:x+s*.4)+'" y="'+(vertical?y-s*.4:y+s*.2)+'" text-anchor="'+(vertical?'middle':'start')+'" font-size="'+s*.55+'" font-weight="bold" stroke="white" stroke-width="2" paint-order="stroke" fill="#bb491e">'+label+'</text></g>'
   }
   if(!running&&selection.size&&el('dimensions').checked&&!box){
     const {x,y,w,d}=G.bounds([...selection].map(i=>(drag?.preview||p.items)[i]))
     const k=s/camera.z
     const top=y>k*1.3?y-k*.48:y+d+k*.48
     const side=x>k*1.3?x-k*.48:x+w+k*.48
     out+='<g pointer-events="none" stroke="#087d73" stroke-width="'+k*.065+'">'
     out+='<path d="M'+x+' '+top+'h'+w+'M'+side+' '+y+'v'+d+'" />'
     for(const [a,b,angle,text] of [[x+w/2,top,0,fmt(w)],[side,y+d/2,-90,fmt(d)]]){
       out+='<text transform="translate('+a+' '+b+') rotate('+angle+')" text-anchor="middle" dominant-baseline="central" font-size="'+k*.59+'" stroke="white" stroke-width="'+k*.25+'" paint-order="stroke" fill="#006456">'+text+' '+u+'</text>'
     }
     out+='</g>'
   }
   if(box)out+='<rect pointer-events="none" x="'+box.x+'" y="'+box.y+'" width="'+box.w+'" height="'+box.d+'" fill="#08ab95" fill-opacity=".15" stroke="#078473" vector-effect="non-scaling-stroke"/>'
   svg.innerHTML=out
 }
 function xy(e){
   const pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY
   return pt.matrixTransform(svg.getScreenCTM().inverse())
 }
 function snap(o,x,y){return G.move(current(),o,x,y,+el('step').value,el('align').checked)}
 svg.onpointerdown=e=>{
   const hit=Number(e.target.closest('[data-i]')?.dataset.i??-1)
   if(!running&&e.button===0&&(tool==='box'||e.shiftKey)){
     if(e.shiftKey&&hit>=0&&tool!=='box'){
       const next=new Set(selection)
       if(!next.delete(hit))next.add(hit)
       select(next);tool='';refresh();return
     }
     const {x,y}=xy(e)
     box={startX:x,startY:y,x,y,w:0,d:0,keep:e.shiftKey?[...selection]:[]}
     svg.setPointerCapture(e.pointerId);return
   }
   if(!running&&!tool&&e.button===0&&!e.target.closest('[data-i]')&&selected>=0){
     select(-1);refresh()
   }
   if(e.button===0&&running&&e.target.closest('[data-car]')){
     flow.track(e.target.closest('[data-car]').dataset.car);return
   }
   if(running&&e.button===0&&current().items[hit]?.type==='rack'){
     flow.inspect(hit);return
   }
   if(e.button!==0||running||(!tool&&!e.target.closest('[data-i]'))){
     e.preventDefault();pan=xy(e);svg.setPointerCapture(e.pointerId);return
   }
   if(tool==='erase'){
     const index=e.target.closest('[data-i]')?.dataset.i
     if(index!=null)edit(p=>p.items.splice(+index,1),-1)
     return
   }
   const {x,y}=xy(e),p=current()
   if(x<0||x>p.w||y<0||y>p.d)return
   if(tool){
     const o=shape(tool,0,0);o.h=Math.min(o.h,p.h)
     const item=snap(o,x-o.w/2,y-o.d/2)
     edit(p=>p.items.push(item),p.items.length);return
   }
   if(hit<0)return
   if(!selection.has(hit))select(hit)
   refresh()
   svg.setPointerCapture(e.pointerId)
   drag={start:xy(e),bounds:G.bounds(chosen()),preview:p.items}
 }
 svg.onpointermove=e=>{
   const {x,y}=xy(e)
   if(box){
     box.x=Math.min(x,box.startX);box.y=Math.min(y,box.startY)
     box.w=Math.abs(x-box.startX);box.d=Math.abs(y-box.startY)
     paint();return
   }
   if(pan){
     camera.x+=pan.x-x;camera.y+=pan.y-y;view();return
   }
   if(!drag)return
   if(!drag.changed&&Math.hypot(x-drag.start.x,y-drag.start.y)*svg.getScreenCTM().a<3)return
   const p=current(),b=drag.bounds
   const group=selection.size>1
   const target=group?{...p,items:p.items.filter((_,i)=>!selection.has(i))}:p
   const dest=G.move(target,group?b:p.items[selected],b.x+x-drag.start.x,b.y+y-drag.start.y,+el('step').value,el('align').checked)
   const dx=dest.x-b.x,dy=dest.y-b.y
   drag.preview=p.items.map((o,i)=>selection.has(i)?{...o,x:o.x+dx,y:o.y+dy}:o)
   drag.invalid=G.check({...p,items:drag.preview})
   drag.changed=dx!==0||dy!==0
   paint();note(drag.invalid||'X '+fmt(dest.x)+'　Y '+fmt(dest.y)+'　·　松开确认移动',!!drag.invalid)
 }
 svg.onpointerup=()=>{
   pan=null
   if(box){
     const {x,y,w,d,keep}=box
     current().items.forEach((o,i)=>{
       if(o.x>=x&&o.y>=y&&o.x+o.w<=x+w&&o.y+o.d<=y+d)keep.push(i)
     })
     box=null;tool='';select(keep);refresh();return
   }
   if(!drag)return
   const {preview,changed}=drag;drag=null
   if(changed)edit(p=>p.items=preview)
   else refresh()
 }
 svg.onpointercancel=()=>{box=null;pan=null;drag=null;refresh(false)}
 el('dimensions').onchange=paint
 for(const button of root.querySelectorAll('[data-side]'))button.onclick=()=>{
   edit(p=>G.alignGroup([...selection].map(i=>p.items[i]),button.dataset.side))
 }
 el('deleteGroup').onclick=()=>edit(p=>p.items=p.items.filter((_,i)=>!selection.has(i)),-1)
 const dialog=el('arrayDialog')
 function previewArray(){
   const p=current()
   const gap=id=>{const v=el(id).valueAsNumber*10;return Math.abs(v-Math.round(v))<1e-7?Math.round(v):NaN}
   const {copies=[],error}=G.arrayPlan(p,chosen(),value('repeatRows',true),value('repeatCols',true),gap('gapX'),gap('gapY'))
   const map=el('arrayMap')
   map.setAttribute('viewBox',[-4,-4,p.w+8,p.d+8].join(' '))
   function rect(o,color){return '<rect x="'+o.x+'" y="'+o.y+'" width="'+o.w+'" height="'+o.d+'" fill="'+color+'" stroke="white"/>'}
   map.innerHTML=rect({...p,x:0,y:0},'#fff')+p.items.map((o,i)=>rect(o,selection.has(i)?'#264b66':'#beccd7')).join('')+
     copies.map(o=>rect(o,error?'#ce593b':'#0b9a84')).join('')
   el('arrayStatus').textContent=error||'绿色为新增 '+copies.length+' 件，完成后共选中 '+(copies.length+selection.size)+' 件。'
   el('arrayStatus').className=error?'warn':''
   el('arrayApply').disabled=!!error
   return error?null:copies
 }
 el('arrayOpen').onclick=()=>{previewArray();dialog.showModal()}
 dialog.oninput=previewArray
 el('arrayCancel').onclick=()=>dialog.close()
 el('arrayApply').onclick=()=>{
   const copies=previewArray()
   if(!copies)return
   const ids=[...selection,...copies.map((_,i)=>current().items.length+i)]
   tool=''
   if(edit(p=>p.items.push(...copies),ids))dialog.close()
 }
  el('unit').onchange=refresh;el('step').onchange=paint
 el('size').onclick=()=>edit(p=>{
   const w=value('w'),d=value('d')
   for(const o of p.items)if(G.isGate(o)){
     if(o.x+o.w===p.w)o.x=w-o.w
     if(o.y+o.d===p.d)o.y=d-o.d
   }
   Object.assign(p,{w,d,h:value('h')})
 })
 el('apply').onclick=()=>edit(p=>{
   for(const k in fields)p.items[selected][k]=value('o'+k,k==='levels')})
 el('rotate').onclick=()=>edit(p=>{
   const o=p.items[selected];[o.w,o.d]=[o.d,o.w]
   if(G.isGate(o))Object.assign(o,G.move(p,o,o.x,o.y,1,false))
 })
 el('remove').onclick=()=>edit(p=>p.items.splice(selected,1),-1)
 el('copy').onclick=()=>{
   const p=current(),o=p.items[selected],xs=new Set([0,p.w-o.w]),ys=new Set([0,p.d-o.d])
   for(const b of p.items){xs.add(b.x);xs.add(b.x+b.w);ys.add(b.y);ys.add(b.y+b.d)}
   const candidates=[]
   for(const x of xs)for(const y of ys)if(x>=0&&y>=0&&x+o.w<=p.w&&y+o.d<=p.d)candidates.push({x,y,dist:Math.abs(x-o.x)+Math.abs(y-o.y)})
   for(const {x,y} of candidates.sort((a,b)=>a.dist-b.dist)){
     const copy={...o,x,y};delete copy.initial
     if(G.isGate(copy)&&x&&y&&x+o.w!==p.w&&y+o.d!==p.d)continue
     if(!p.items.some(b=>G.overlap(b,copy))){edit(v=>v.items.push(copy),p.items.length);return}
   }
   note('未找到空位，请先腾出空间。',true)
 }
 el('deletePlan').onclick=()=>{
   if(state.plans.length<2)return
   const next=clone(state)
   next.plans.splice(next.index,1)
   next.index=Math.min(next.index,next.plans.length-1)
   commit(next,-1);note('方案已移除，可点击撤销恢复。')
 }
 const nameInput=el('name')
 function rename(){
   nameInput.value=current().name
   el('planList').hidden=true;nameInput.hidden=false
   el('rename').textContent='保存名称'
   nameInput.focus();nameInput.select()
 }
 function finishName(cancel=false){
   if(nameInput.hidden)return
   const name=nameInput.value.trim()
   nameInput.hidden=true;el('planList').hidden=false
   el('rename').textContent='重命名'
   if(cancel)return
   if(!name){note('方案名称不能为空，已保留原名。',true);return}
   if(name!==current().name)edit(p=>p.name=name)
 }
 el('rename').onclick=()=>nameInput.hidden?rename():finishName()
 nameInput.onblur=e=>{if(e.relatedTarget!==el('rename'))finishName()}
 nameInput.onkeydown=e=>{
   if(['Enter','Escape'].includes(e.key)&&!e.isComposing){
     e.stopPropagation();finishName(e.key==='Escape')
   }
 }
 el('planList').onchange=()=>{state={...state,index:+el('planList').value};select(-1);refresh()}
 for(const id of ['newPlan','clonePlan'])el(id).onclick=()=>{
   const next=clone(state),p=clone(current())
   if(id==='newPlan')p.items=[]
   p.name=(id==='newPlan'?'新方案 ':p.name.slice(0,26)+' 副本 ')+(next.plans.length+1)
   next.index=next.plans.push(p)-1;if(commit(next,-1))rename()
 }
 el('save').onclick=()=>{
   const a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob([JSON.stringify({format:'LoopFork-metric-1',...state},null,2)],{type:'application/json'}))
   a.download='LoopFork-plans.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
 }
 el('load').onclick=()=>el('upload').click()
 el('upload').onchange=async e=>{
   const file=e.target.files[0];if(!file)return
   try{
     if(file.size>20000000)throw Error()
     const {format,plans,index,costs}=JSON.parse(await file.text())
     if(format!=='LoopFork-metric-1'||!Array.isArray(plans)||!Number.isInteger(index)||index<0||index>=plans.length)throw Error()
     if(costs!==undefined&&economics.error(costs))throw Error()
     if(commit({plans,index,costs},-1))note('已载入 '+plans.length+' 套方案，可撤销恢复原方案。')
   }catch{note('无法导入，请选择自由规划导出的 JSON 文件。',true)}
   el('upload').value=''
 }
 el('report').onclick=()=>{
   const rows=['方案,面积m²,设备占地m²,占地率,体积占比,货架数,名义货位,最窄排间距m,入库口与出库口']
   for(const p of state.plans){
     const cells=stats(p);cells[0]='"'+p.name.replace(/^\s*[=+@-]/,"'$&").replaceAll('"','""')+'"'
     rows.push(cells.join(','))
   }
   downloadCsv('LoopFork-comparison.csv',rows)
 }
 function toggle(on){
   if(on&&!render){
     try{render=makePlanner3D(el('space'),el,flow.track,i=>{
       if(running)flow.inspect(i)
       else{select(i);refresh(false)}
     })}catch{note('WebGL 不可用，仍可使用平面编辑。',true);return}
   }
   is3D=on;tool='';drag=null;pan=null
   if(on)el('fit').textContent='全景'
   svg.hidden=on;svg.style.display=on?'none':'block';el('space').hidden=!on
   el('top').classList.toggle('on',!on);el('orbit').classList.toggle('on',on)
   refresh(false)
 }
 el('top').onclick=()=>toggle(false);el('orbit').onclick=()=>toggle(true)
 window.addEventListener('keydown',e=>{
   if(el("stockDialog").open||dialog.open||document.getElementById("guideDialog").open||running||host.hidden||el("cadDialog").open||['INPUT','SELECT'].includes(root.activeElement?.tagName))return
   if(e.key==='Escape'){drag=null;box=null;pan=null;tool='';select(-1);refresh();return}
   if(drag||box||pan)return
   if(e.ctrlKey||e.metaKey){
     if(e.key.toLowerCase()==='z'){e.preventDefault();el(e.shiftKey?'redo':'undo').click()}
     if(e.key.toLowerCase()==='y'){e.preventDefault();el('redo').click()}
     return
   }
   if(selection.size>1){if(e.key==='Delete')el('deleteGroup').click();return}
   if(selected>=0&&e.key==='Delete')el('remove').click()
   if(selected>=0&&e.key.toLowerCase()==='r')el('rotate').click()
 })
 new ResizeObserver(()=>{if(is3D&&!host.hidden){if(running)flow.update();else render(current(),selection)}}).observe(el('surface'))
 refresh()
}
