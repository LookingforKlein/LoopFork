function makePlanner3D(canvas){
 const T=THREE,scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.1,30000)
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true})
 scene.add(new T.HemisphereLight(0xffffff,0xb4c3dc,1.9))
 const sun=new T.DirectionalLight(0xfff6eb,2)
 sun.position.set(6,14,9);scene.add(sun)
 let base,p,last,angle=-.48,tilt=.64,zoom=1
 const geo=new T.BoxGeometry(),mat=new T.MeshLambertMaterial(),tmp=new T.Object3D()
 function build(plan,selected){
   const boxes=[]
   function box(x,y,z,w,d,h,color){boxes.push([x-p.w/2,z,y-p.d/2,w,h,d,color])}
   box(p.w/2,p.d/2,-1,p.w,p.d,2,0xc8d6e0)
   for(let x=10;x<p.w;x+=10)box(x,p.d/2,.01,.16,p.d,.02,0xb2c1cb)
   for(let y=10;y<p.d;y+=10)box(p.w/2,y,.01,p.w,.16,.02,0xb2c1cb)
   plan.items.forEach((o,i)=>{
     const {x,y,w,d,h,type,levels}=o,X=x+w/2,Y=y+d/2
     if(i===selected)box(X,Y,.05,w+2,d+2,.08,0x00b89b)
     if(type==='rack'){
       const v=d>w,a=v?d:w,b=v?w:d
       const part=(u,z,l,du,dz,dl,c)=>box(X+(v?z:u),Y+(v?u:z),l,v?dz:du,v?du:dz,dl,c)
       for(const u of [-1,1])for(const z of [-1,1])part(u*a*.478,z*b*.45,h/2,.042*a,.09*b,h,0x294961)
       const gap=h/levels
       for(let j=0;j<levels;j++){
         part(0,0,gap*(j+.09),a,b,gap*.12,0xf39936)
         for(const u of [-1,1])part(a*.22*u,0,gap*(j+.48),a*.4,b*.82,gap*.62,(i+j)%3?0xdfb57f:0x7fb0cb)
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
   scene.add(base)
 }
 function draw(){
   const w=canvas.clientWidth,h=canvas.clientHeight
   if(!w||!h||!p)return
   renderer.setSize(w,h,false)
   const a=Math.cos(angle),b=Math.sin(angle),c=Math.sin(tilt),d=Math.cos(tilt)
   const high=Math.max(1,...p.items.map(o=>o.h))
   const scale=zoom*.88*Math.min(w/(Math.abs(a)*p.w+Math.abs(b)*p.d),h/((Math.abs(b)*p.w+Math.abs(a)*p.d)*c+(high+2)*d))
   cam.left=-w/(2*scale);cam.right=-cam.left;cam.top=h/(2*scale);cam.bottom=-cam.top
   cam.position.set(9000*b*d,9000*c+high/2,9000*a*d);cam.lookAt(0,high/2,0);cam.updateProjectionMatrix()
   renderer.render(scene,cam)
 }
 canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId)
 canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId)){angle+=e.movementX*.008;tilt=Math.max(.18,Math.min(1.52,tilt+e.movementY*.008));draw()}}
 canvas.onwheel=e=>{e.preventDefault();zoom=Math.max(.5,Math.min(5,zoom*Math.exp(-e.deltaY*.001)));draw()}
 canvas.ondblclick=()=>{zoom=1;angle=-.48;tilt=.64;draw()}
 return (plan,selected)=>{if(p!==plan||last!==selected){p=plan;last=selected;build(p,selected)}draw()}
}
