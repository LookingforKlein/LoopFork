// World units are metres. Each static box shares one geometry and material.
function warehouse(surface) {
 const T=THREE, scene=new T.Scene(), cam=new T.OrthographicCamera(-1,1,1,-1,.1,100)
 const renderer=new T.WebGLRenderer({canvas:surface,alpha:true,antialias:true})
 scene.add(new T.HemisphereLight(0xffffff,0xb4c3dc,1.86))
 const sun=new T.DirectionalLight(0xfff6eb,2.05)
 sun.position.set(6,14,9);scene.add(sun)
 const geo=new T.BoxGeometry(), mat=new T.MeshLambertMaterial()
 const fixed=[],steel=0x304964,orange=0xff8e38,white=0xf9fbff
 function box(x,z,y,w,d,h,color){fixed.push([x-9,y,z-5,w,h,d,color])}
 box(9,5,-.24,22,14,.43,0x728aa0)
 box(9,5,-.03,22,14,.06,0xdce5ec)
 for(let x=-1;x<=19;x++)box(x,5,.003,.021,14,.004,0xbac7d6)
 for(let z=-1;z<=11;z++)box(9,z,.003,22,.021,.004,0xbac7d6)
 for(const [i,[x,z]] of data.road.entries()){
  const station=data.picks.includes(i)
  box(x,z,.02,1.01,1.01,.025,i===0?orange:station?0x00ac99:0x52667a)
  if(!station&&i%2===1)box(x,z,.04,.13,.13,.01,white)
  if(station||!i){
   const sign=station?1:-1
   box(x,z+sign*1.12,.1,1.45,.9,.2,steel)
   for(let j=-3;j<=3;j++)box(x+j*.19,z+sign*1.12,.22,.11,.78,.08,0xadbdce)
   box(x,z+sign*1.64,.48,1.42,.13,.96,station?0x038d80:orange)
   const label=document.createElement('canvas');label.width=256;label.height=80
   const pen=label.getContext('2d');pen.font='bold 58px Arial';pen.textAlign='center'
   pen.fillStyle='#203446';pen.fillText(i?'P0'+(1+data.picks.indexOf(i)):'I/O',128,61)
   const tag=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(label),transparent:true}))
   tag.scale.set(2,.625,1);tag.position.set(x-9,1.8,z+sign*1.64-5);tag.userData.station=i;scene.add(tag)
  }
 }
 const offset=fixed.length
 let cached=-1,base
 function rebuild(){
 scene.children.forEach(obj=>{if(obj.userData.station)obj.visible=!inventoryMode()})
 fixed.length=offset
 for(let {x,y:z,kind,id} of structures()){
  if(kind===2){
   box(x,z,.09,1.5,1.12,.18,0xac784d)
   for(let j of [-.34,.34])box(x+j,z,.46,.64,1,.56,0xf1bf81)
   continue
  }
  if(kind===3){box(x,z,1.28,.52,.52,2.56,0x7d95aa);box(x,z,.22,.59,.59,.44,orange);continue}
  if(kind===4){box(x,z,.018,1.96,1.56,.02,0x6fc7bb);box(x,z,.04,.07,.85,.02,white);continue}
  box(x-.1,z-.1,.01,2,1.51,.01,0xa6b6c7)
  for(let dx of [-.94,.94])for(let dz of [-.58,.58]){
   box(x+dx,z+dz,1.13,.09,.1,2.26,steel)
   box(x+dx,z+dz,.14,.135,.14,.28,0xffbb38)
  }
  for(let l=0;l<3;l++){
   let y=.19+.72*l
   box(x,z,y,1.9,1.18,.09,0x536d84)
   for(let dz of [-.59,.59])box(x,z+dz,y,1.85,.055,.105,orange)
   for(let side of [-1,1]) {
    box(x,z+side*.623,y,.39,.02,.076,white)
    box(x+.11,z+side*.635,y,.095,.01,.048,steel)
   }
   for(let j of [-1,1]){
    const n=x*3+Math.round(z*6)+l*7+j
    const sku=stock[id*6+2*l+(j>0?1:0)]
    if(inventoryMode()?!sku:(n%6===0||n%13===0))continue
    const h=.4+.06*(n%3),a=x+j*.439
    box(a,z,y+.07+h/2,.803,1,h,sku?colors[sku]:[0xe4ae74,0x7cb6cd,0xeec48d,0xd39a64,0x8daac7][n%5])
    box(a,z,y+.08+h,.1,1,.015,0xffe2b3)
    for(let side of [-.504,.504])box(a+.16,z+side,y+.26,.22,.016,.14,white)
   }
  }
 }
 if(base){scene.remove(base);base.dispose()}
 base=new T.InstancedMesh(geo,mat,fixed.length)
 const tmp=new T.Object3D()
 fixed.forEach(([x,y,z,w,h,d,color],i)=>{
  tmp.position.set(x,y,z);tmp.scale.set(w,h,d);tmp.updateMatrix()
  base.setMatrixAt(i,tmp.matrix);base.setColorAt(i,new T.Color(color))
 })
 scene.add(base);cached=version+stockVersion
 }
 const fleet=Array.from({length:Math.max(...data[8].map(r=>r.count))},()=>{
  const group=new T.Group();scene.add(group)
  function part(y,w,h,d,col){
   let obj=new T.Mesh(geo,new T.MeshLambertMaterial({color:col}))
   obj.scale.set(w,h,d);obj.position.y=y;group.add(obj);return obj
  }
  part(.16,.77,.18,.72,0x1e3047)
  for(const side of [-1,1]){
   for(const end of [-1,1]){
    const wheel=part(.14,.19,.2,.12,0x162838)
    wheel.position.set(.23*end,.14,.36*side)
    const lamp=part(.36,.04,.08,.14,end>0?0xeaffff:0xff6852)
    lamp.position.set(.45*end,.36,.22*side)
   }
   const bumper=part(.23,.93,.06,.11,0x354f66)
   bumper.position.z=side*.33
  }
  const body=part(.35,.89,.26,.82,white)
  part(.49,.72,.05,.68,steel)
  for(const side of [-1,1]){
   const fork=part(.535,.72,.055,.09,0xb3c6d5)
   fork.position.z=.22*side
  }
  const load=part(.8,.58,.48,.58,0xe6ad6c)
  return {group,body,load}
 })
 return (cars,next,f,W,H,S,A,B,C,D)=>{
  if(cached!==version+stockVersion)rebuild()
  if(surface.width!==W||surface.height!==H)renderer.setSize(W,H,false)
  cam.left=-W/(2*S);cam.right=-cam.left;cam.top=H*.53/S;cam.bottom=-H*.47/S
  cam.position.set(40*B*D,40*C,40*A*D);cam.lookAt(0,0,0);cam.updateProjectionMatrix()
  fleet.forEach(({group,body,load},i)=>{
   group.visible=i<cars.length;if(!group.visible)return
   const [p,s]=cars[i],[x,z]=points[p],[a,b]=points[next[i][0]]
   group.position.set(x+(a-x)*f-9,0,z+(b-z)*f-5)
   if(a!==x||b!==z) group.rotation.y=Math.atan2(z-b,a-x)
   body.material.color.set([0x3095e3,0xffaf24,0x00a688,0x00a688,0xe45855,0xe45855][s])
   load.visible=Boolean(s%2)
  })
  renderer.render(scene,cam)
 }
}
