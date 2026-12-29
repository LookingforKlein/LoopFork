function mountStockEditor({el,current,clone,commitDraft,selected}){
 const dialog=el('stockDialog'),list=el('rackList'),catalog=el('skuList')
 const defaults={length:120,width:100,height:100,kg:500,color:'#218d86'}
 const field=k=>el('prod'+k[0].toUpperCase()+k.slice(1))
 let plan,epoch=0,busy=false
 const rack=()=>plan.items[+list.value]
 function msg(s,bad=false){el('stockMsg').textContent=s;el('stockMsg').className=bad?'warn':''}
 function accept(p){
   const error=geometry.check(p)
   if(error){msg(error,true);return false}
   plan=p;return true
 }
 function fillForm(){
   const product=plan.products.find(v=>v.sku===catalog.value)||defaults
   el('skuCode').value=catalog.value
   for(const k in defaults)field(k).value=product[k]
 }
 function populate(sku){
   catalog.replaceChildren(new Option('＋ 新建货物',''),...plan.products.map(p=>new Option(p.sku,p.sku)))
   catalog.value=sku||'';fillForm()
 }
 function show(){
   const o=rack(),n=o.perLevel??2,stored=o.initial||[]
   el('rackLevels').value=o.levels;el('perLevel').value=n
   const count=plan.items.reduce((sum,v)=>sum+(v.initial?.length||0),0)
   el('stockCount').textContent=count+' / '+geometry.metrics(plan).slots+' 位'
   el('binHeading').textContent='在架 '+stored.length+' 托 · 空位 '+(n*o.levels-stored.length)
   const bins=el('bins');bins.replaceChildren()
   for(let l=o.levels-1;l>=0;l--){
     const row=document.createElement('div')
     row.className='binRow';row.style.gridTemplateColumns='44px repeat('+n+',90px)'
     row.textContent=(l+1)+' 层'
     for(let j=0;j<n;j++){
       const slot=l*n+j,entry=stored.find(v=>v.slot===slot)
       const b=document.createElement('button');b.dataset.slot=slot
       b.textContent=(j+1)+' · '+(entry?.sku||'空')
       b.title=b.textContent
       if(entry){
         b.className='filled';b.style.borderLeftColor=plan.products.find(p=>p.sku===entry.sku).color
       }
       b.onclick=()=>{
         if(!entry&&!catalog.value)return msg('请先保存一项货物资料或选择已有 SKU。',true)
         const p=clone(plan)
         p.items[+list.value].initial=entry?stored.filter(v=>v.slot!==slot):[...stored,{slot,sku:catalog.value}]
         if(accept(p)){show();msg('货位已更新，点击「应用到方案」生效。')}
       }
       row.append(b)
     }
     bins.append(row)
   }
 }
 function open(){
   epoch++;plan=clone(current());plan.products??=[]
   list.replaceChildren()
   plan.items.forEach((o,i)=>{if(o.type==='rack')list.add(new Option('R'+String(i+1).padStart(2,'0'),i))})
   if(plan.items[selected()]?.type==='rack')list.value=String(selected())
   el('strategy').value=plan.strategy||'spread'
   populate(plan.products[0]?.sku);show();msg('Excel 将批量添加到空位，遇到冲突整批取消。')
   dialog.showModal()
 }
 el('openStock').onclick=el('rackStock').onclick=open
 list.onchange=show;catalog.onchange=fillForm
 el('skuSave').onclick=()=>{
   const p=clone(plan),sku=el('skuCode').value.trim(),v={sku}
   for(const k in defaults)v[k]=k==='color'?field(k).value:field(k).valueAsNumber
   const i=p.products.findIndex(v=>v.sku===sku)
   if(i<0)p.products.push(v);else p.products[i]=v
   if(accept(p)){populate(sku);show();msg('已保存到当前草稿。点空位即可放入。')}
 }
 el('resizeRack').onclick=()=>{
   const p=clone(plan),o=p.items[+list.value],n=el('perLevel').valueAsNumber,h=el('rackLevels').valueAsNumber
   const old=o.perLevel??2
   for(const v of o.initial||[]){
     const level=Math.floor(v.slot/old),pos=v.slot%old
     if(level>=h||pos>=n)return msg('请先移走待删除位置的库存。',true)
     v.slot=level*n+pos
   }
   o.levels=h;o.perLevel=n
   if(accept(p)){show();msg('规格已更新，原货物的层和位置保持不变。')}
 }
 el('clearRack').onclick=()=>{rack().initial=[];show();msg('已清空当前货架。取消可放弃本次编辑。')}
 el('stockCancel').onclick=()=>dialog.close()
 el('stockApply').onclick=()=>{
   plan.strategy=el('strategy').value
   if(!busy&&commitDraft(plan))dialog.close()
 }
 el('stockTemplate').onclick=()=>{
   const a=document.createElement('a')
   a.href='data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,/*STOCK64*/'
   a.download='LoopFork-inventory.xlsx';a.click()
 }
 el('stockImport').onclick=()=>el('stockFile').click()
 el('stockFile').onchange=async()=>{
   const input=el('stockFile'),file=input.files[0],id=epoch;input.value=''
   if(!file||busy)return
   busy=true;el('stockApply').disabled=true
   try{
     if(file.size>5000000)throw Error('库存文件不能超过 5 MB。')
     const rows=await workbookRows(file,true)
     if(id!==epoch||!dialog.open)return
     if(rows.length>1000)throw Error('一次最多 1000 行。')
     const p=clone(plan)
     for(const {values:[label,level,pos,sku],line} of rows){
       const index=/^R\d+$/i.test(label)?Number(label.slice(1))-1:-1
       const o=p.items[index],n=o?.perLevel??2
       if(o?.type!=='rack'||!Number.isInteger(+level)||!Number.isInteger(+pos)||+level<1||+pos<1||+level>o.levels||+pos>n)
         throw Error('第 '+line+' 行货架、层或位置无效。')
       const slot=(+level-1)*n+(+pos-1)
       o.initial??=[]
       if(o.initial.some(v=>v.slot===slot))throw Error('第 '+line+' 行货位已占用，未导入任何行。')
       if(!p.products.some(v=>v.sku===sku))p.products.push({...defaults,sku})
       o.initial.push({slot,sku})
     }
     if(accept(p)){
       populate(rows[0].values[3]);list.value=String(+rows[0].values[0].slice(1)-1)
       show();msg('已添加 '+rows.length+' 托。新 SKU 默认 120 × 100 × 100 cm、500 kg，可在左侧修改。')
     }
   }catch(e){if(id===epoch)msg(e.message,true)}
   finally{busy=false;el('stockApply').disabled=false}
 }
}
