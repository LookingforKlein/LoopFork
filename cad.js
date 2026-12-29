// Local ASCII DXF adapter. All planner coordinates are integer decimetres.
const cad=(()=>{
 const geo=typeof module==='undefined'?geometry:require('./geometry')
 const template=typeof module==='undefined'?/*DXF_TEMPLATE*/null:require('node:fs').readFileSync(__dirname+'/cad_template.txt','utf8')
 const scales={4:100,5:10,6:0.1} // drawing units per dm
 const layers={boundary:'LF_BOUNDARY',rack:'LF_RACK',pillar:'LF_PILLAR',pallet:'LF_PALLET',inlet:'LF_INLET',outlet:'LF_OUTLET'}
 function guess(name){
   const s=name.toUpperCase()
   for(const [key,label] of Object.entries(layers))if(s===label)return key
   for(const [key,re] of Object.entries({inlet:/入库口|收货口|INBOUND|INLET/,outlet:/出库口|发货口|OUTBOUND|OUTLET/,rack:/货架|RACK|SHELF/,pillar:/立柱|柱子|PILLAR|COLUMN/,pallet:/托盘|PALLET/,boundary:/仓库边界|外框|BOUNDARY|OUTLINE/}))
     if(re.test(s))return key
   return 'ignore'
 }
 function rectangle(vertices,closed){
   const v=vertices.slice()
   if(v.some(pt=>pt.some(n=>!Number.isFinite(n))))return null
   const same=(a,b)=>a[0]===b[0]&&a[1]===b[1]
   if(v.length>1&&same(v[0],v.at(-1))){v.pop();closed=true}
   if(!closed||v.length!==4)return null
   const xs=[...new Set(v.map(a=>a[0]))],ys=[...new Set(v.map(a=>a[1]))]
   if(xs.length!==2||ys.length!==2||new Set(v.map(p=>p.join(','))).size!==4)return null
   if(v.some(([x,y],i)=>x!==v[(i+1)%4][0]&&y!==v[(i+1)%4][1]))return null
   return {left:Math.min(...xs),right:Math.max(...xs),top:Math.max(...ys),bottom:Math.min(...ys)}
 }
 // Accept only isolated, unambiguous four-edge LINE components.
 function stitch(edges,accept){
   const adjacent=new Map(),seen=new Set()
   for(const edge of edges)for(const p of edge){
     const k=p.join(',')
     if(!adjacent.has(k))adjacent.set(k,[])
     adjacent.get(k).push(edge)
   }
   let accepted=0
   for(const edge of edges){
     if(seen.has(edge))continue
     const stack=[edge],group=[]
     seen.add(edge)
     while(stack.length){
       const e=stack.pop();group.push(e)
       for(const p of e)for(const other of adjacent.get(p.join(','))){
         if(!seen.has(other)){seen.add(other);stack.push(other)}
       }
     }
     if(group.length!==4)continue
     let e=edge,point=edge[1],vertices=[edge[0],point]
     for(let i=0;i<3;i++){
       const options=adjacent.get(point.join(','))
       if(options.length!==2)break
       e=options.find(o=>o!==e)
       if(!e)break
       point=e[0].join(',')===point.join(',')?e[1]:e[0]
       vertices.push(point)
     }
     const box=rectangle(vertices,false)
     if(box){accept(box);accepted+=4}
   }
   return edges.length-accepted
 }
 function parse(text){
   if(text.includes('\0')||text.startsWith('AutoCAD Binary'))throw Error('不支持二进制 DXF 或 DWG，请另存为 ASCII DXF。')
   const lines=text.replace(/^\uFEFF/,'').trimEnd().split(/\r\n?|\n/)
   if(lines.length%2||lines.length>800000)throw Error('DXF 组码不完整，或文件超过 40 万组。')
   const groups=new Map(),shapes=[],records=[]
   let section='',record=null,unit=0,found=false,eof=false
   for(let i=0;i<lines.length;i+=2){
     const k=lines[i].trim(),v=lines[i+1].trim()
     if(!/^\d+$/.test(k))throw Error('第 '+(i+1)+' 行组码无效，请检查 DXF 格式。')
     const code=Number(k)
     if(code===0){
       record=null
       if(v==='SECTION'){section=lines[i+3]?.trim();if(section==='ENTITIES')found=true}
       else if(v==='ENDSEC')section=''
       else if(v==='EOF')eof=true
       else if(section==='ENTITIES'){record={type:v,tags:[]};records.push(record)}
     }else if(section==='HEADER'&&code===9&&v==='$INSUNITS')unit=Number(lines[i+3])
     else if(record)record.tags.push([code,v])
   }
   if(!found||!eof)throw Error('缺少 ENTITIES 或 EOF，无法读取完整图纸。')
   const tag=(r,c)=>r.tags.find(t=>t[0]===c)?.[1]
   const num=(r,c)=>Number(tag(r,c)||NaN)
   const point=r=>[num(r,10),num(r,20)]
   for(let i=0;i<records.length;i++){
     const r=records[i],type=r.type,layer=(tag(r,8)||'0').replace(/\\U\+([0-9a-f]{4})/gi,(_,hex)=>String.fromCharCode(parseInt(hex,16))),vertices=[]
     let curved=false
     if(type==='POLYLINE'){
       while(records[i+1]?.type==='VERTEX'){
         const a=records[++i];vertices.push(point(a));if(num(a,42))curved=true
       }
       if(records[i+1]?.type==='SEQEND')i++
       if(num(r,70)&126)curved=true
     }
     if(num(r,67)===1)continue
     if(!groups.has(layer))groups.set(layer,{name:layer,count:0,lines:[],skipped:0,types:new Set()})
     if(groups.size>300)throw Error('模型空间超过 300 个图层，请仅导出仓库相关图层。')
     const g=groups.get(layer)
     function skip(){g.skipped++;g.types.add(type)}
     if(num(r,210)||num(r,220)||(tag(r,230)!==undefined&&num(r,230)!==1)){skip();continue}
     if(type==='LINE'){
       const edge=[point(r),[num(r,11),num(r,21)]]
       if(edge.flat().every(Number.isFinite))g.lines.push(edge);else skip()
       continue
     }
     if(type==='LWPOLYLINE'){
       for(const [c,v] of r.tags){
         if(c===10)vertices.push([Number(v||NaN),NaN])
         if(c===20&&vertices.length)vertices.at(-1)[1]=Number(v||NaN)
         if(c===42&&Number(v)!==0)curved=true
       }
       if(vertices.length!==num(r,90))curved=true
     }
     const box=!curved&&rectangle(vertices,!!(num(r,70)&1))
     if(!box){skip();continue}
     const ix=r.tags.findIndex(([c,v])=>c===1001&&v==='LOOPFORK')
     if(ix>=0&&r.tags[ix+1]?.[0]===1070&&r.tags[ix+2]?.[0]===1070){
       box.h=Number(r.tags[ix+1][1]);box.levels=Number(r.tags[ix+2][1])
     }
     g.count++;shapes.push({...box,layer})
   }
   for(const g of groups.values()){
     const rejected=stitch(g.lines,box=>{g.count++;shapes.push({...box,layer:g.name})})
     g.skipped+=rejected;if(rejected)g.types.add('LINE')
     delete g.lines
   }
   return {unit,shapes,groups:[...groups.values()]}
 }
 function convert(doc,mapping,unit,name,settings={}){
   const scale=scales[unit]
   if(!scale)throw Error('请指定图纸单位。')
   const boundary=doc.shapes.filter(s=>mapping.get(s.layer)==='boundary')
   if(boundary.length!==1)throw Error('请为仓库边界指定恰好一个矩形。当前识别 '+boundary.length+' 个。')
   const b=boundary[0]
   let rounded=0
   function dm(v){
     if(Math.abs(v/scale-Math.round(v/scale))>1e-6)rounded++
     return Math.round(v/scale)
   }
   const plan={name:name.slice(0,36),w:dm(b.right-b.left),d:dm(b.top-b.bottom),h:settings.height??b.h??70,items:[]}
   for(const s of doc.shapes){
     const type=mapping.get(s.layer)
     if(!geo.types.includes(type))continue
     if(s.left<b.left-1e-6||s.right>b.right+1e-6||s.bottom<b.bottom-1e-6||s.top>b.top+1e-6)throw Error('图层 '+s.layer+' 有设备超出边界。')
     const x=dm(s.left-b.left),y=dm(b.top-s.top)
     const h=s.h??({rack:settings.rackHeight??45,pillar:plan.h,pallet:12,inlet:32,outlet:32})[type]
     const levels=s.levels??(type==='rack'?(settings.levels??3):1)
     plan.items.push({type,x,y,w:dm(s.right-b.left)-x,d:dm(b.top-s.bottom)-y,h,levels})
   }
   const issue=geo.check(plan)
   if(issue)throw Error(issue+'。请核对单位、图层与设备尺寸。')
   return {plan,rounded}
 }
 function write(plan,unit=4){
   const scale=scales[unit],issue=geo.check(plan)
   if(issue||!scale)throw Error(issue||'无效单位')
   const n=v=>Number((v*scale).toFixed(4))
   const boxes=[{type:'boundary',x:0,y:0,w:plan.w,d:plan.d,h:plan.h,levels:1},...plan.items]
   const shapes=boxes.map((o,i)=>{
     const tags=[0,'LWPOLYLINE',5,(4096+i).toString(16).toUpperCase(),330,'17',100,'AcDbEntity',8,layers[o.type],100,'AcDbPolyline',90,4,70,1]
     const x=o.x,y=plan.d-o.y
     for(const [u,v] of [[x,y-o.d],[x+o.w,y-o.d],[x+o.w,y],[x,y]])tags.push(10,n(u),20,n(v))
     tags.push(1001,'LOOPFORK',1070,o.h,1070,o.levels)
     return tags.map((a,j)=>j%2?String(a):String(a).padStart(3)).join('\n')
   })
   const values={UNIT:unit,W:n(plan.w),D:n(plan.d),CX:n(plan.w/2),CY:n(plan.d/2),VIEW:n(Math.max(plan.w,plan.d)*1.2),SHAPES:shapes.join('\n')}
   return template.replace(/@([A-Z]+)@/g,(_,k)=>values[k]).replace(/\r?\n/g,'\r\n')
 }
 return {parse,convert,write,guess,layers,scales}
})()
if(typeof module!=='undefined')module.exports=cad
