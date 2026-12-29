// Geometry uses decimetres. Each batch shares its geometry and material.
function makePlanner3D(canvas,el,track,pickRack){
 const T=THREE,scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,1,18000)
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true})
 const sun=new T.DirectionalLight(0xfff3dc,1.85)
 sun.position.set(-6,12,7)
 scene.add(sun,new T.HemisphereLight(0xf2f8ff,0x91a6bc,1.8))
 const cube=new T.BoxGeometry(),wheel=new T.CylinderGeometry(.5,.5,1,12)
 const mat=new T.MeshLambertMaterial(),tmp=new T.Object3D(),tint=new T.Color()
 let p,selected,run,play,light=false,stockKey=null,products
 let angle=-.46,tilt=.67,zoom=1,panX=0,panY=0,scale=1,topView=false
 function batch(geo=cube){
   let mesh,count=0
   function add(x,y,z,w,d,h,color,rx=0,ry=0,rz=0){
     if(!mesh||count===mesh.instanceMatrix.count){
       const old=mesh
       mesh=new T.InstancedMesh(geo,mat,Math.max(32,count*2))
       mesh.frustumCulled=false
       if(old){
         mesh.instanceMatrix.array.set(old.instanceMatrix.array)
         mesh.setColorAt(0,tint)
         mesh.instanceColor.array.set(old.instanceColor.array)
         scene.remove(old);old.dispose()
       }
       scene.add(mesh)
     }
     tmp.position.set(x-p.w/2,z,y-p.d/2)
     tmp.rotation.set(rx,ry,rz,'YXZ')
     tmp.scale.set(w,h,d);tmp.updateMatrix()
     mesh.setMatrixAt(count,tmp.matrix)
     mesh.setColorAt(count++,tint.set(color))
   }
   add.start=()=>{count=0}
   add.end=()=>{
     if(!mesh)return
     mesh.count=count;mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true
   }
   add.show=on=>{if(mesh)mesh.visible=on}
   return add
 }
 const fixed=batch(),freight=batch(),cars=batch(),tires=batch(wheel),walls=Array.from({length:4},()=>batch())
 const deck=new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial())
 deck.rotation.x=-Math.PI/2;scene.add(deck)
 const rackBounds=[],ray=new T.Raycaster(),hit=new T.Vector3()
 const steel=0x254562,beam=0xef8523,wood=0xc59256
 function floor(){
   const sheet=document.createElement('canvas'),k=(light?768:1536)/Math.max(p.w,p.d)
   sheet.width=Math.ceil(p.w*k);sheet.height=Math.ceil(p.d*k)
   const c=sheet.getContext('2d')
   c.scale(sheet.width/p.w,sheet.height/p.d)
   c.fillStyle='#e0e7eb';c.fillRect(0,0,p.w,p.d)
   c.fillStyle='#c2cfd6'
   for(let x=10;x<p.w;x+=10)c.fillRect(x,0,.15,p.d)
   for(let y=10;y<p.d;y+=10)c.fillRect(0,y,p.w,.15)
   for(const [i,o] of p.items.entries()){
     const {x,y,w,d}=o
     const gate=geometry.isGate(o)
     c.save()
     if(!light&&!gate){
       c.shadowBlur=3*k;c.shadowOffsetX=1.5*k;c.shadowOffsetY=-1.5*k
       c.shadowColor='#17334b66';c.fillStyle='#859bad';c.fillRect(x,y,w,d)
     }
     c.restore()
     c.fillStyle=gate?(o.type==='inlet'?'#57b8aa':'#f8b681'):'#acbbc3'
     c.fillRect(x,y,w,d)
     const mark=selected instanceof Set&&selected.has(i)
     c.lineWidth=mark?1.1:.45
     c.strokeStyle=mark?'#00a38f':gate?'#ffffff':'#edac36'
     if(!mark)c.setLineDash([3,1])
     c.strokeRect(x-.7,y-.7,w+1.4,d+1.4);c.setLineDash([])
   }
   deck.material.map?.dispose()
   const map=new T.CanvasTexture(sheet);map.colorSpace=T.SRGBColorSpace
   deck.material.map=map;deck.material.needsUpdate=true;deck.scale.set(p.w,p.d,1)
 }
 // Cut every gate opening out of its wall. Near walls are hidden while orbiting.
 function shell(){
   walls.forEach((add,i)=>{
     add.start()
     const vertical=i>=2,far=i%2===1,length=vertical?p.d:p.w
     const extent=vertical?p.w:p.d,edge=far?extent+.6:-.6
     const panel=(a,z,w,h,col,depth=1)=>vertical?add(edge,a,z,depth,w,h,col):add(a,edge,z,w,depth,h,col)
     const holes=p.items.filter(o=>geometry.isGate(o)&&(far?
       (vertical?o.x+o.w:o.y+o.d)===extent:(vertical?o.x:o.y)===0))
       .map(o=>vertical?[o.y,o.y+o.d]:[o.x,o.x+o.w]).sort((a,b)=>a[0]-b[0])
     let start=0
     for(const [end,next] of [...holes,[length,length]]){
       const width=end-start,mid=(end+start)/2,h=p.h
       if(width>0){
         panel(mid,h/2,width,h,0xe3ebf0)
         panel(mid,h*.13,width,h*.26,0x62809a,1.15)
         panel(mid,h*.27,width,h*.025,0x00a698,1.25)
         panel(mid,h*.985,width,h*.03,steel,1.5)
         if(!light){
           const n=Math.ceil(width/48)
           for(let j=0;j<n;j++){
             panel(start+(j+.5)*width/n,h*.76,width/n*.84,h*.19,0x97c7da,1.1)
             panel(start+j*width/n,h/2,.85,h,0x8fa7b8,1.3)
           }
         }
       }
       start=next
     }
     add.end()
   })
 }
 function rack(o,id){
   const {x,y,w,d,h,levels}=o,X=x+w/2,Y=y+d/2,v=d>w,a=Math.max(w,d),b=Math.min(w,d)
   const part=(u,z,l,du,dz,dl,c,rot=0)=>fixed(X+(v?z:u),Y+(v?u:z),l,v?dz:du,v?du:dz,dl,c,v?0:rot,0,v?-rot:0)
   const upright=Math.min(1,b*.07,a*.05),pitch=h/levels
   const color=run?.racks.some(r=>r.id===id&&r.stop<0)?0xc3372d:beam
   for(const side of [-1,1]){
     const end=side*(a-upright)/2
     for(const face of [-1,1])part(end,face*b*.445,h/2,upright,upright,h,steel)
     if(!light)for(let l=0;l<levels;l++){
       const rise=pitch*.8,span=b*.87
       part(end,0,(l+.5)*pitch,upright*.45,Math.hypot(span,rise),upright*.45,0x52768c,(l%2?1:-1)*Math.atan2(rise,span))
     }
   }
   for(let l=0;l<levels;l++){
     const z=pitch*(l+.09)
     if(light)for(const face of [-1,1])part(0,face*b*.42,z,a,b*.15,pitch*.1,color)
     else{
       // Open crossbars keep lower levels visible from above.
       for(const u of [-.35,0,.35])part(u*a,0,z+pitch*.045,a*.028,b*.9,pitch*.035,0x7994a4)
       for(const face of [-1,1])part(0,face*b*.45,z,a,.09*b,pitch*.095,color)
     }
   }
 }
 // A deck, three runners with fork openings, and strapped cartons.
 function pallet(add,x,y,z,w,d,h,color){
   if(light){add(x,y,z+h/2,w,d,h,color);return}
   const base=h*.16
   for(const side of [-1,0,1])add(x+side*w*.43,y,z+base*.35,w*.13,d,base*.7,wood)
   add(x,y,z+base*.85,w,d,base*.3,0xe1b478)
   for(const side of [-1,1]){
     add(x+side*w*.238,y,z+h*.58,w*.464,d*.94,h*.84,color)
     add(x+side*w*.238,y,z+h*.582,w*.039,d*.95,h*.85,0xf3e4c8)
   }
 }
 function build(){
   products=new Map((p.products||[]).map(v=>[v.sku,v.color]))
   stockKey=null;rackBounds.length=0
   fixed.start();fixed(p.w/2,p.d/2,-1.05,p.w+2,p.d+2,2,0x879da9)
   floor();shell()
   p.items.forEach((o,i)=>{
     const {x,y,w,d,h,type}=o,X=x+w/2,Y=y+d/2
     if(type==='rack'){
       rack(o,i)
       rackBounds.push({i,box:new T.Box3(new T.Vector3(x-p.w/2,0,y-p.d/2),new T.Vector3(x+w-p.w/2,h,y+d-p.d/2))})
     }
     else if(geometry.isGate(o)){
       const c=type==='inlet'?0x008d7a:0xe37431,v=d>w
       const part=(u,z,a,b,l,col)=>fixed(X+(v?0:u),Y+(v?u:0),z,v?b:a,v?a:b,l,col)
       const length=Math.max(w,d),depth=Math.min(w,d)
       for(const side of [-1,1]){
         part(side*length*.46,h/2,length*.08,depth*.24,h,c)
         if(!light)for(let j=0;j<4;j++)part(side*length*.46,h*(.04+j*.07),length*.09,depth*.26,h*.065,j%2?steel:0xfab933)
       }
       part(0,h*.93,length,depth*.25,h*.14,c)
       part(0,h*.93,length*.42,depth*.27,h*.045,0xe7ffff)
     }else if(type==='pallet')pallet(fixed,X,Y,0,w,d,h,0xc08e58)
     else{
       fixed(X,Y,h/2,w,d,h,0x879cab)
       if(!light)for(let j=0;j<4;j++)fixed(X,Y,h*(.04+j*.06),w*1.02,d*1.02,h*.06,j%2?steel:0xffbb30)
     }
   })
   fixed.end()
 }
 function inventory(){
   const jobs=play?[...play.frame.slots.values()]:p.items.flatMap((o,rack)=>(o.initial||[]).map(v=>({rack,slot:v.slot,order:v})))
   const key=play?jobs.map(j=>j.pallet).join(','):'initial'
   if(stockKey===key)return
   stockKey=key;freight.start()
   for(const {rack,slot,order} of jobs){
     const o=p.items[rack],{x,y,w,d}=o,n=o.perLevel??2,pitch=o.h/o.levels
     const u=.05+.9*(slot%n+.5)/n,v=d>w
     pallet(freight,x+w*(v?.5:u),y+d*(v?u:.5),pitch*(Math.floor(slot/n)+.155),
       w*(v?.8:.8/n),d*(v?.8/n:.8),pitch*.72,products.get(order.sku)||0xd9a367)
   }
   freight.end()
 }
 const badges=[],point=new T.Vector3()
 function fleet(){
   cars.start();tires.start()
   for(const b of badges)if(b)b.hidden=true
   for(const v of play?.frame.vehicles||[]){
     const {x,y,j,k,loaded}=v,id=j.car,s=run.width*.84,focus=id===play.focus
     const main=focus?0x7535ca:loaded?0xeb7819:0x1265b9
     let a=k,b=k+1
     while(b<j.path.length-1&&j.path[b]===j.path[a])b++
     while(a>0&&j.path[b]===j.path[a])a--
     const dx=run.x(j.path[b])-run.x(j.path[a]),dy=run.y(j.path[b])-run.y(j.path[a])
     const yaw=Math.atan2(-dy,dx),co=Math.cos(yaw),si=Math.sin(yaw)
     function piece(u,v,z,w,d,h,c,tire=false){
       const X=x+s*(u*co+v*si),Y=y+s*(-u*si+v*co)
       if(tire)tires(X,Y,z*s,w*s,w*s,d*s,c,Math.PI/2,yaw)
       else cars(X,Y,z*s,w*s,d*s,h*s,c,0,yaw)
     }
     piece(0,0,.225,1,.83,.25,main)
     if(!light){
       piece(0,0,.105,.97,.74,.14,0x21364a)
       piece(0,0,.37,.78,.73,.06,0x51687a)
       for(const side of [-1,1]){
         for(const end of [-1,1])piece(end*.29,side*.402,.124,.24,.12,0,0x192833,true)
         piece(.503,side*.27,.244,.024,.13,.071,0xe1fffd)
         piece(-.43,side*.34,.39,.09,.09,.09,loaded?0xffcd32:0x4efac9)
       }
     }
     if(loaded)pallet(cars,x,y,s*.4,s*.69,s*.69,s*.6,products.get(j.order.sku)||0xecac46)
     if(!badges[id]){
       const b=document.createElement('button')
       b.textContent=String(id+1).padStart(2,'0');b.title='查看 AGV '+b.textContent+' 路线'
       b.onclick=()=>track(id);el('vehicleTags').append(b);badges[id]=b
     }
     const tag=badges[id];tag.hidden=false
     tag.style.backgroundColor=focus?'#6936b9':loaded?'#ac500e':'#105caa'
   }
   cars.end();tires.end()
 }
 function draw(){
   const w=canvas.clientWidth,h=canvas.clientHeight
   if(!w||!h||!p)return
   if(canvas.width!==w||canvas.height!==h)renderer.setSize(w,h,false)
   const A=Math.cos(angle),B=Math.sin(angle),C=Math.sin(tilt),D=Math.cos(tilt)
   const height=p.h
   const fit=topView?Math.min(w/(p.w+2),h/(p.d+2)):
     Math.min(w/(.897*p.w+.445*p.d+2),h/((.445*p.w+.897*p.d+2)*.622+(height+2)*.784))
   scale=zoom*.91*fit
   cam.left=(-w/2-panX)/scale;cam.right=(w/2-panX)/scale
   cam.top=(h/2+panY)/scale;cam.bottom=(-h/2+panY)/scale
   cam.position.set(8000*B*D,8000*C+height/2,8000*A*D)
   cam.lookAt(0,height/2,0);cam.updateProjectionMatrix()
   walls.forEach((wall,i)=>wall.show(el('wallToggle').checked&&[A,-A,B,-B][i]>.01&&D>.01))
   renderer.render(scene,cam)
   for(const v of play?.frame.vehicles||[]){
     const tag=badges[v.j.car]
     point.set(v.x-p.w/2,run.width*(v.loaded?.85:.4),v.y-p.d/2).project(cam)
     tag.style.left=(point.x+1)*w/2+'px';tag.style.top=(1-point.y)*h/2+'px'
   }
 }
 function reset(top=false){
   topView=top;zoom=1;panX=panY=0;angle=top?0:-.46;tilt=top?Math.PI/2-.00001:.67
   el('overhead').classList.toggle('on',top)
   draw()
 }
 let origin
 canvas.oncontextmenu=e=>e.preventDefault()
 canvas.onpointerdown=e=>{
   origin={moved:false,x:e.clientX,y:e.clientY,angle,tilt,panX,panY,pan:e.button!==0||e.shiftKey}
   canvas.setPointerCapture(e.pointerId)
 }
 canvas.onpointermove=e=>{
   if(!canvas.hasPointerCapture(e.pointerId))return
   const dx=e.clientX-origin.x,dy=e.clientY-origin.y
   if(!origin.moved&&Math.hypot(dx,dy)<4)return
   origin.moved=true
   if(origin.pan){panX=origin.panX+dx;panY=origin.panY+dy}
   else{
     angle=origin.angle-dx*.006;tilt=Math.max(.12,Math.min(Math.PI/2-.00001,origin.tilt+dy*.006))
     el('overhead').classList.remove('on')
   }
   draw()
 }
 canvas.onpointerup=e=>{
   if(!origin||origin.pan||origin.moved||e.button!==0)return
   const rect=canvas.getBoundingClientRect()
   ray.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},cam)
   let closest=Infinity,index=-1
   for(const {i,box} of rackBounds){
     if(!ray.ray.intersectBox(box,hit))continue
     const distance=hit.distanceToSquared(ray.ray.origin)
     if(distance<closest){closest=distance;index=i}
   }
   if(index>=0)pickRack(index)
 }
 canvas.onpointercancel=()=>{origin=null}
 function magnify(factor,x=0,y=0){
   if(!factor){reset();return}
   const old=zoom
   zoom=Math.max(.16,Math.min(30,zoom*factor))
   panX=x+(panX-x)*zoom/old;panY=y+(panY-y)*zoom/old;draw()
 }
 canvas.onwheel=e=>{
   e.preventDefault();magnify(Math.exp(-e.deltaY*.0014),e.offsetX-canvas.clientWidth/2,e.offsetY-canvas.clientHeight/2)
 }
 canvas.ondblclick=()=>reset()
 el('overhead').onclick=()=>reset(true)
 el('wallToggle').onchange=draw
 el('lite3D').onchange=()=>{
   light=el('lite3D').checked;build();inventory();fleet();draw()
 }
 const line=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0x742cbe,depthTest:false}))
 line.renderOrder=10;scene.add(line)
 function render(plan,pick,frame=null){
   const next=frame?.run||null
   const resized=p&&(p.w!==plan.w||p.d!==plan.d)
   play=frame
   if(p!==plan||selected!==pick||run!==next){
     p=plan;selected=pick;run=next;build()
   }
   inventory();fleet()
   line.visible=!!play?.route.length
   if(line.visible){
     const {run,route}=play
     let points=line.geometry.getAttribute('position')
     if(!points||points.count<route.length){
       line.geometry.dispose();line.geometry=new T.BufferGeometry()
       points=new T.BufferAttribute(new Float32Array(3*route.length),3)
       line.geometry.setAttribute('position',points)
     }
     route.forEach((node,i)=>points.setXYZ(i,run.x(node)-plan.w/2,1,run.y(node)-plan.d/2))
     points.needsUpdate=true;line.geometry.setDrawRange(0,route.length);line.frustumCulled=false
   }
   if(resized)reset()
   else draw()
 }
 render.zoom=magnify
 return render
}
