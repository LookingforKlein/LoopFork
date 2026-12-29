function mountCad({el,current,append,sample}){
 const modal=el('cadDialog'),input=el('cadFile')
 const labels={ignore:'忽略',boundary:'仓库边界',...geometry.names}
 const palette={rack:'#385875',pillar:'#8895a1',pallet:'#d8a05d',inlet:'#06897d',outlet:'#ca642b'}
 let doc=null,mapping=null,result=null,name='',ticket=0
 function message(s,bad=false){
   el('cadMessage').textContent=s
   el('cadMessage').style.color=bad?'#ab421e':'#0a7068'
 }
 function reset(){
   doc=null;result=null;el('cadAdd').disabled=true
   el('cadPreview').replaceChildren();el('cadLayers').replaceChildren()
   el('cadCount').textContent='';el('cadWarn').textContent=''
   el('cadUnit').value='';el('cadHeight').value='7'
   el('cadLevel').value='3';el('cadRack').value='4.5'
 }
 function preview(){
   if(!doc)return
   result=null;el('cadAdd').disabled=true
   el('cadPreview').replaceChildren();el('cadCount').textContent=''
   const skipped=doc.groups.reduce((n,g)=>n+g.skipped,0)
   const omitted=doc.groups.filter(g=>mapping.get(g.name)==='ignore').reduce((n,g)=>n+g.count,0)
   el('cadWarn').textContent='未识别实体 '+skipped+' 个 · 忽略矩形 '+omitted+' 个。'+(skipped+omitted?'请确认未漏掉障碍物。':'')
   try{
     const height=el('cadHeight').valueAsNumber*10
     const settings={height,rackHeight:el('cadRack').valueAsNumber*10,levels:el('cadLevel').valueAsNumber}
     const {plan,rounded}=cad.convert(doc,mapping,el('cadUnit').value,name,settings)
     const svg=el('cadPreview')
     svg.setAttribute('viewBox',[-5,-5,plan.w+10,plan.d+10].join(' '))
     for(const o of [{x:0,y:0,w:plan.w,d:plan.d},...plan.items]){
       const rect=document.createElementNS('http://www.w3.org/2000/svg','rect')
       for(const [k,v] of Object.entries({x:o.x,y:o.y,width:o.w,height:o.d,fill:palette[o.type]||'white',stroke:'#728c9f','stroke-width':.5}))rect.setAttribute(k,v)
       svg.append(rect)
     }
     const m=geometry.metrics(plan)
     el('cadCount').textContent=plan.w/10+' × '+plan.d/10+' m　·　'+m.area+' m²　·　'+m.racks+' 组货架　·　'+m.slots+' 位'
     const missing=['inlet','outlet'].filter(t=>!plan.items.some(o=>o.type===t)).map(t=>labels[t])
     message('将新增方案「'+plan.name+'」，共 '+plan.items.length+' 件设备。'+(rounded?rounded+' 处坐标已舍入到 0.1 m。':'')+(missing.length?'仿真前需补充'+missing.join('、')+'。':''))
     result=plan;el('cadAdd').disabled=false
   }catch(e){message(e.message,true)}
 }
 function read(text,title){
   reset()
   try{
     doc=cad.parse(text);name=title.trim().slice(0,36)||'CAD 方案'
     mapping=new Map(doc.groups.map(g=>[g.name,cad.guess(g.name)]))
     el('cadUnit').value=cad.scales[doc.unit]?String(doc.unit):''
     for(const g of doc.groups){
       const row=el('cadLayers').insertRow()
       row.insertCell().textContent=g.name
       row.insertCell().textContent=g.count
       row.insertCell().textContent=g.skipped?g.skipped+' · '+[...g.types].join(', '):'0'
       const select=document.createElement('select')
       select.setAttribute('aria-label',g.name+' 图层映射')
       for(const [key,label] of Object.entries(labels))select.add(new Option(label,key))
       select.value=mapping.get(g.name)
       select.onchange=()=>{mapping.set(g.name,select.value);preview()}
       row.insertCell().append(select)
     }
     const b=doc.shapes.find(s=>mapping.get(s.layer)==='boundary')
     if(b?.h)el('cadHeight').value=b.h/10
     preview()
   }catch(e){message(e.message,true)}
 }
 el('cadOpen').onclick=()=>{reset();ticket++;message('选择本地 DXF 文件或读取内置示例。');modal.showModal()}
 el('cadClose').onclick=()=>modal.close()
 el('cadChoose').onclick=()=>input.click()
 input.onchange=async()=>{
   const file=input.files[0];if(!file)return
   input.value='';const id=++ticket;reset()
   try{
     if(!/\.dxf$/i.test(file.name)||file.size>8*1024*1024)throw Error('请选择不超过 8 MB 的 ASCII DXF 文件。')
     const bytes=await file.arrayBuffer()
     if(ticket!==id)return
     let text
     try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
     catch{text=new TextDecoder('gb18030').decode(bytes)}
     read(text,file.name.slice(0,-4))
   }catch(e){message(e.message,true)}
 }
 el('cadDemo').onclick=()=>{ticket++;read(cad.write(sample),'DXF · 示例仓库')}
 for(const key of ['cadUnit','cadHeight','cadLevel','cadRack'])el(key).oninput=preview
 el('cadAdd').onclick=()=>{
   if(!result)return
   if(append(result))modal.close()
   else message('未添加，请检查方案数量是否达到 20 套。',true)
 }
 el('cadOut').onclick=()=>{
   const a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob([cad.write(current(),el('outUnit').value)],{type:'application/dxf'}))
   a.download='LoopFork-'+current().name.replace(/[^\p{L}\p{N}_-]/gu,'_')+'.dxf'
   a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
 }
}
