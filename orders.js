// Read a bounded subset of XLSX locally. Formulas and macros are never run.
async function workbookRows(file,inventory=false){
 const bytes=new Uint8Array(await file.arrayBuffer())
 const view=new DataView(bytes.buffer), decoder=new TextDecoder()
 const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true)
 let end=bytes.length-22
 while(end>=0&&u32(end)!==0x06054b50)end--
 if(end<0||u16(end+10)>1000)throw Error('请使用未加密的 .xlsx 工作簿。')
 const files=new Map()
 let i=u32(end+16)
 for(let n=0;n<u16(end+10);n++){
   if(u32(i)!==0x02014b50)throw Error('工作簿目录损坏。')
   const name=decoder.decode(bytes.slice(i+46,i+46+u16(i+28)))
   files.set(name,{type:u16(i+10),size:u32(i+20),length:u32(i+24),offset:u32(i+42)})
   i+=46+u16(i+28)+u16(i+30)+u16(i+32)
 }
 async function xml(path){
   const entry=files.get(path)
   if(!entry)throw Error('找不到工作表，请使用订单模板。')
   const {type,size,length,offset}=entry
   if(length>4e6||![0,8].includes(type))throw Error('工作表过大或压缩格式不支持。')
   const start=offset+30+u16(offset+26)+u16(offset+28)
   let stream=new Blob([bytes.slice(start,start+size)]).stream()
   if(type===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'))
   const reader=stream.getReader(),out=new Uint8Array(length)
   let used=0
   while(true){
     const {value,done}=await reader.read()
     if(done)break
     if(used+value.length>length){await reader.cancel();throw Error('工作表大小异常。')}
     out.set(value,used);used+=value.length
   }
   const text=decoder.decode(out)
   if(used!==length||/<!DOCTYPE/i.test(text))throw Error('无法读取工作表 XML。')
   const doc=new DOMParser().parseFromString(text,'application/xml')
   if(doc.querySelector('parsererror'))throw Error('Excel 内容解析失败。')
   return doc
 }
 const all=(node,tag)=>Array.from(node.getElementsByTagNameNS('*',tag))
 const rich=node=>all(node,'t').map(t=>t.textContent).join('')
 const book=await xml('xl/workbook.xml'),rels=await xml('xl/_rels/workbook.xml.rels')
 const sheet=all(book,'sheet')[0]
 const id=sheet?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')
 const link=all(rels,'Relationship').find(r=>r.getAttribute('Id')===id)?.getAttribute('Target')
 if(!link)throw Error('没有可用的首张工作表。')
 const doc=await xml(link.startsWith('/')?link.slice(1):'xl/'+link)
 const shared=files.has('xl/sharedStrings.xml')?all(await xml('xl/sharedStrings.xml'),'si').map(rich):[]
 const rows=[]
 for(const row of all(doc,'row')){
   const values=[]
   for(const cell of all(row,'c')){
     const ref=cell.getAttribute('r'),type=cell.getAttribute('t')
     if(!/^[A-D]\d+$/.test(ref))continue
     if(all(cell,'f').length||type==='e')throw Error(ref+' 含公式或错误，请粘贴为值。')
     const v=all(cell,'v')[0]?.textContent||''
     values[ref.charCodeAt(0)-65]=String(type==='s'?shared[Number(v)]??'':type==='inlineStr'?rich(cell):v).trim()
   }
   if(values.some(Boolean))rows.push({values,line:row.getAttribute('r')})
 }
 if(inventory){
   if(rows.shift()?.values.join('|')!=='货架|层|位置|SKU'||!rows.length)throw Error('请使用库存模板，至少填写一行。')
   return rows
 }
 if(rows.shift()?.values.join('|')!=='订单号|SKU|托数|到达秒')throw Error('首张表前四列应为 订单号、SKU、托数、到达秒。')
 return checkOrders(rows.map(({values:[id,sku,qty,release],line})=>({id,sku,qty:Number(qty),release:release?Number(release):NaN,line})))
}
function checkOrders(rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>300)throw Error('订单行数须为 1–300。')
 const ids=new Set();let total=0
 const result=rows.map(({id,sku,qty,release,line},index)=>{
   const at='第 '+(line||index+2)+' 行'
   for(const s of [id,sku])if(typeof s!=='string'||!s.trim()||s.length>64||/[\r\n\t]/.test(s))throw Error(at+'的订单号或 SKU 缺失或过长。')
   if(ids.has(id))throw Error(at+'订单号重复。')
   ids.add(id)
   if(!Number.isInteger(qty)||qty<1)throw Error(at+'托数应为正整数。')
   if(!Number.isInteger(release)||release<0||release>86400)throw Error(at+'到达秒应为 0–86400 的整数。')
   total+=qty
   return {id,sku,qty,release}
 })
 if(total>300)throw Error('每次最多仿真 300 托。')
 return result.sort((a,b)=>a.release-b.release)
}
function csvText(value){return '"'+String(value).replace(/^\s*[=+@-]/,"'$&").replaceAll('"','""')+'"'}
if(typeof module!=='undefined')module.exports={checkOrders}
