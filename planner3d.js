function makePlanner3D(canvas){
 const T=THREE,scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.1,30000)
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true})
 scene.add(new T.HemisphereLight(0xffffff,0xb4c3dc,1.9))
 const sun=new T.DirectionalLight(0xfff6eb,2)
 sun.position.set(6,14,9);scene.add(sun)
 let flowMode=null,cargo=[],vehicles=[],base,p,last,angle=-.48,tilt=.64,zoom=1
 const geo=new T.BoxGeometry(),mat=new T.MeshLambertMaterial(),tmp=new T.Object3D()
 function build(plan,selected){
   const boxes=[];cargo=[]
   function box(x,y,z,w,d,h,color){boxes.push([x-p.w/2,z,y-p.d/2,w,h,d,color])}
   box(p.w/2,p.d/2,-1,p.w,p.d,2,0xc8d6e0)
   for(let x=10;x<p.w;x+=10)box(x,p.d/2,.01,.16,p.d,.02,0xb2c1cb)
   for(let y=10;y<p.d;y+=10)box(p.w/2,y,.01,p.w,.16,.02,0xb2c1cb)
   plan.items.forEach((o,i)=>{
     const {x,y,w,d,h,type,levels}=o,X=x+w/2,Y=y+d/2
     if(selected instanceof Set?selected.has(i):i===selected)box(X,Y,.05,w+2,d+2,.08,0x00b89b)
     if(type==='rack'){
       const v=d>w,a=v?d:w,b=v?w:d
       const blocked=flowMode?.racks.some(r=>r.id===i&&r.stop<0)
       const part=(u,z,l,du,dz,dl,c)=>box(X+(v?z:u),Y+(v?u:z),l,v?dz:du,v?du:dz,dl,c)
       for(const u of [-1,1])for(const z of [-1,1])part(u*a*.478,z*b*.45,h/2,.042*a,.09*b,h,0x294961)
       const gap=h/levels
       for(let j=0;j<levels;j++){
         part(0,0,gap*(j+.09),a,b,gap*.12,blocked?0xd32c27:0xf39936)
         const n=o.perLevel??2
         for(let u=0;u<n;u++){
           const slot=j*n+u,initial=o.initial?.find(row=>row.slot===slot)
           if(!flowMode&&!initial)continue
           const color=p.products?.find(v=>v.sku===initial?.sku)?.color||'#dfb57f'
           if(flowMode)cargo.push({key:i+'-'+slot,index:boxes.length})
           part(a*.9*((u+.5)/n-.5),0,gap*(j+.48),a*.8/n,b*.82,gap*.62,color)
         }
       }
     }else if(geometry.isGate(o)){
       const c=type==='inlet'?0x008d7a:0xe37431
       box(X,Y,.08,w,d,.15,c)
       for(const side of [-1,1])box(X+(w>d?side*w*.45:0),Y+(w>d?0:side*d*.45),h/2,w>d?w*.1:w,w>d?d:d*.1,h,c)
       box(X,Y,h*.94,w,d,.12*h,c)
     }else box(X,Y,h/2,w,d,h,type==='pillar'?0x7991a5:0xdba565)
   })
   if(base){scene.remove(base);base.dispose()}
   base=new T.InstancedMesh(geo,mat,boxes.length)
   boxes.forEach(([x,y,z,w,h,d,c],i)=>{
     tmp.position.set(x,y,z);tmp.scale.set(w,h,d);tmp.updateMatrix()
     base.setMatrixAt(i,tmp.matrix);base.setColorAt(i,new T.Color(c))
   })
   for(const o of cargo){o.matrix=new T.Matrix4();base.getMatrixAt(o.index,o.matrix)}
   scene.add(base)
 }
 function draw(){
   const w=canvas.clientWidth,h=canvas.clientHeight
   if(!w||!h||!p)return
   if(canvas.width!==w||canvas.height!==h)renderer.setSize(w,h,false)
   const a=Math.cos(angle),b=Math.sin(angle),c=Math.sin(tilt),d=Math.cos(tilt)
   const high=Math.max(1,...p.items.map(o=>o.h))
   // Fit the initial orientation only. Orbit keeps a constant pixels/metre ratio.
   const scale=zoom*.88*Math.min(w/(.887*p.w+.462*p.d),h/((.462*p.w+.887*p.d)*.598+(high+2)*.803))
   cam.left=-w/(2*scale);cam.right=-cam.left;cam.top=h/(2*scale);cam.bottom=-cam.top
   cam.position.set(9000*b*d,9000*c+high/2,9000*a*d);cam.lookAt(0,high/2,0);cam.updateProjectionMatrix()
   renderer.render(scene,cam)
 }
 let origin
 canvas.onpointerdown=e=>{
   origin={x:e.clientX,y:e.clientY,angle,tilt};canvas.setPointerCapture(e.pointerId)
 }
 canvas.onpointermove=e=>{
   if(!canvas.hasPointerCapture(e.pointerId))return
   angle=origin.angle-(e.clientX-origin.x)*.006
   tilt=Math.max(.22,Math.min(1.54,origin.tilt+(e.clientY-origin.y)*.006))
   draw()
 }
 function magnify(factor){
   if(!factor){zoom=1;angle=-.48;tilt=.64}
   else zoom=Math.max(.2,Math.min(10,zoom*factor))
   draw()
 }
 canvas.onwheel=e=>{e.preventDefault();magnify(Math.exp(-e.deltaY*.001))}
 canvas.ondblclick=()=>magnify(0)
 const line=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0x742cbe,depthTest:false}))
 line.renderOrder=10;scene.add(line)
 const hidden=new T.Matrix4().makeScale(0,0,0)
 function render(plan,selected,play=null){
   if(p&&(p.w!==plan.w||p.d!==plan.d))zoom=1
   const next=play?.run||null
   if(p!==plan||last!==selected||flowMode!==next){p=plan;last=selected;flowMode=next;build(p,selected)}
   for(const group of vehicles)group.visible=false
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
   if(play){
     for(const o of cargo){
       const visible=play.frame.stock.has(o.key)
       const sku=play.frame.slots.get(o.key)?.order.sku
       if(visible&&sku!==o.sku){
         const color=p.products?.find(v=>v.sku===sku)?.color||'#dfb57f'
         base.setColorAt(o.index,new T.Color(color));base.instanceColor.needsUpdate=true;o.sku=sku
       }
       if(visible!==o.visible){base.setMatrixAt(o.index,visible?o.matrix:hidden);base.instanceMatrix.needsUpdate=true;o.visible=visible}
     }
     for(const v of play.frame.vehicles){
       const id=v.j.car
       if(!vehicles[id]){
         const group=vehicles[id]=new T.Group()
         scene.add(group)
         for(const color of [0x1b77d6,0xffaa32])group.add(new T.Mesh(geo,new T.MeshLambertMaterial({color})))
       }
       const group=vehicles[id],size=play.run.width*.83
       group.visible=true;group.position.set(v.x-plan.w/2,0,v.y-plan.d/2)
       const [body,load]=group.children
       body.material.color.setHex(id===play.focus?0x742cbe:0x1b77d6)
       body.position.y=2;body.scale.set(size,4,size)
       load.visible=v.loaded;load.position.y=6.5;load.scale.set(size*.85,5,size*.85)
     }
   }
   draw()
 }
 render.zoom=magnify
 return render
}
