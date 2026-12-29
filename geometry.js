// Geometry uses integer decimetres. Touching edges are allowed.
const geometry=(()=>{
  const names={rack:'货架',pillar:'立柱',pallet:'占位托盘',inlet:'入库口',outlet:'出库口'}
  const types=Object.keys(names)
  const isGate=o=>['inlet','outlet'].includes(o.type)
  function overlap(a,b){
    return a.x<b.x+b.w && b.x<a.x+a.w && a.y<b.y+b.d && b.y<a.y+a.d
  }
  function fits(p,o){
    if(!types.includes(o.type)||![o.x,o.y,o.w,o.d,o.h,o.levels].every(Number.isSafeInteger))return '无效类型或精度，最小单位为 0.1 米'
    if(Math.min(o.w,o.d,o.h)<1||o.x<0||o.y<0||o.x+o.w>p.w||o.y+o.d>p.d||o.h>p.h)return '设备超出仓库边界或净高'
    if(o.levels<1||o.levels>20)return '层数范围为 1–20'
    if(isGate(o)&&o.x!==0&&o.y!==0&&o.x+o.w!==p.w&&o.y+o.d!==p.d)return '出入库口必须靠墙'
    return ''
  }
  function check(p){
    if(!p||typeof p.name!=='string'||!p.name.trim()||p.name.length>36||!Array.isArray(p.items))return '方案名称或结构无效'
    if(![p.w,p.d,p.h].every(Number.isSafeInteger)||Math.min(p.w,p.d)<30||Math.max(p.w,p.d)>3000||p.h<10||p.h>500)return '长宽范围 3–300 米，净高 1–50 米'
    if(p.items.length>300)return '单方案最多 300 件设备'
    for(let i=0;i<p.items.length;i++){
      const a=p.items[i]
      if(!a||typeof a!=='object')return '设备无效'
      const error=fits(p,a)
      if(error)return error
      for(let j=0;j<i;j++)if(overlap(a,p.items[j]))return '设备 '+(j+1)+' 与 '+(i+1)+' 重叠'
    }
    return ''
  }
  function closestRows(p){
    let best=null
    const racks=p.items.filter(o=>o.type==='rack')
    for(let i=0;i<racks.length;i++)for(let j=i+1;j<racks.length;j++){
      const a=racks[i],b=racks[j],vertical=a.d>a.w
      if((b.d>b.w)!==vertical)continue
      const [along,across,length,depth]=vertical?['y','x','d','w']:['x','y','w','d']
      const left=Math.max(a[along],b[along])
      const right=Math.min(a[along]+a[length],b[along]+b[length])
      if(right<=left)continue
      const start=Math.min(a[across]+a[depth],b[across]+b[depth])
      const end=Math.max(a[across],b[across])
      const gap=end-start
      if(!best||best.gap>gap)best={gap,start,end,vertical,center:(left+right)/2}
    }
    return best
  }
  function metrics(p){
    const area=p.w*p.d
    let footprint=0,volume=0,slots=0,racks=0
    for(const o of p.items){
      if(isGate(o))continue
      footprint+=o.w*o.d
      volume+=o.w*o.d*o.h
      if(o.type==='rack'){racks++;slots+=2*o.levels}
    }
    return {area:area/100,footprint:footprint/100,coverage:100*footprint/area,
      volume:100*volume/(area*p.h),slots,racks}
  }
  function move(p,o,x,y,step,align=true){
    const snap=(v,n,size,axis,key)=>{
      let result=Math.max(0,Math.min(n-size,Math.round(v/step)*step))
      if(align){
        let best=Math.min(2,step/2)
        for(const b of p.items)if(b!==o){
          for(const edge of [b[axis],b[axis]+b[key],b[axis]-size,b[axis]+b[key]-size]){
            const dist=Math.abs(edge-v)
            if(edge>=0&&edge+size<=n&&dist<best){result=edge;best=dist}
          }
        }
      }
      return result
    }
    const a={...o,x:snap(x,p.w,o.w,'x','w'),y:snap(y,p.d,o.d,'y','d')}
    if(isGate(a)){
      const walls=[a.x,a.y,p.w-a.x-a.w,p.d-a.y-a.d]
      const side=walls.indexOf(Math.min(...walls))
      if(side%2)a.y=side===1?0:p.d-a.d
      else a.x=side===0?0:p.w-a.w
    }
    return a
  }
  function bounds(items){
    const x=Math.min(...items.map(o=>o.x)),y=Math.min(...items.map(o=>o.y))
    return {x,y,w:Math.max(...items.map(o=>o.x+o.w))-x,d:Math.max(...items.map(o=>o.y+o.d))-y}
  }
  function alignGroup(items,side){
    const b=bounds(items)
    for(const o of items){
      if(side==='left')o.x=b.x
      if(side==='right')o.x=b.x+b.w-o.w
      if(side==='top')o.y=b.y
      if(side==='bottom')o.y=b.y+b.d-o.d
    }
  }
  // Counts include the original group. Gaps are measured edge to edge.
  function arrayPlan(p,items,rows,cols,gapX,gapY){
    if(!items.length||![rows,cols].every(Number.isSafeInteger)||Math.min(rows,cols)<1||rows*cols<2)
      return {error:'行、列需要正整数，至少生成两组（含原组）。'}
    if(![gapX,gapY].every(Number.isSafeInteger)||Math.min(gapX,gapY)<0)
      return {error:'净距不能为负，最小精度 0.1 米。'}
    if(p.items.length+(rows*cols-1)*items.length>300)return {error:'单方案最多 300 件设备。'}
    const {w,d}=bounds(items),copies=[]
    for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
      if(!r&&!c)continue
      for(const o of items)copies.push({...o,x:o.x+c*(w+gapX),y:o.y+r*(d+gapY)})
    }
    return {copies,error:check({...p,items:p.items.concat(copies)})}
  }
  return {bounds,alignGroup,arrayPlan,names,types,isGate,overlap,check,metrics,move,closestRows}
})()
if(typeof module!=='undefined')module.exports=geometry
