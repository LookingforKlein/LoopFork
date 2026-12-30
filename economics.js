// Teaching assumptions, not quotes. All currency values are in CNY.
const economics=(()=>{
 // label, default, min, max, whole numbers only
 const fields={
   batches:['每日批次',10,1,100000,true],days:['工作日 / 年',300,1,366,true],
   shifts:['班次 / 日',1,1,3,true],hours:['小时 / 班',8,0.1,24],
   rack:['货架元 / 组',1800,0,1e7],agv:['AGV 元 / 辆',80000,0,1e8],
   pallet:['托盘元 / 个',100,0,1e5],life:['分摊年限',5,1,100,true],
   rent:['租金元 / m²·月',25,0,1e5],maintenance:['年维护率 %',4,0,100],
   people:['每班人数',2,0,10000,true],salary:['月薪元 / 人',5500,0,1e6],
   consumption:['行驶 kWh / km',0.45,0,1000],tariff:['电价元 / kWh',0.85,0,1000],
   contract:['外包固定元 / 年',0,0,1e10],rate:['外包元 / 托',6,0,1e6]
 }
 const defaults=()=>Object.fromEntries(Object.entries(fields).map(([key,f])=>[key,f[1]]))
 function error(a){
   for(const [key,[label,,min,max,integer]] of Object.entries(fields)){
     const n=a?.[key]
     if(!Number.isFinite(n)||n<min||n>max||(integer&&!Number.isInteger(n)))
       return label+' 请填 '+min+' 至 '+max+(integer?' 的整数':' 之间的数')
   }
   return a.shifts*a.hours>24?'每天各班次的总时长不能超过 24 小时。':''
 }
 function evaluate(p,run,a){
   const issue=error(a)
   if(issue)throw Error(issue)
   const {metres,seconds,qty,fleet}=run
   if(![metres,seconds,qty,fleet].every(Number.isFinite)||seconds<=0||metres<0||qty<=0||fleet<=0)
     return {name:p.name,invalid:true}
   const area=p.w*p.d/100
   const racks=p.items.filter(o=>o.type==='rack').length
   const initial=p.items.reduce((n,o)=>n+(o.initial?.length||0),0)
   // One reusable pool for a full batch, plus stock and fixed floor pallets.
   const pallets=qty+initial+p.items.filter(o=>o.type==='pallet').length
   const rackCost=racks*a.rack,vehicleCost=fleet*a.agv,palletCost=pallets*a.pallet
   const capital=rackCost+vehicleCost+palletCost
   const rent=area*a.rent*12,labor=a.shifts*a.people*a.salary*12,maintenance=capital*a.maintenance/100
   const amortization=capital/a.life,fixed=rent+labor+maintenance+amortization
   const dailyMax=Math.floor(a.shifts*a.hours*3600/seconds)
   const limit=dailyMax*qty*a.days,volume=a.batches*qty*a.days
   const feasible=a.batches<=dailyMax
   const km=metres/1000*a.batches*a.days,kwh=km*a.consumption,energy=kwh*a.tariff
   const variable=metres/1000*a.consumption*a.tariff/qty
   const cash=rent+labor+maintenance+energy,annual=cash+amortization
   const baseline=a.contract+volume*a.rate,savings=baseline-cash
   const payback=feasible&&savings>0?capital/savings:null
   const difference=fixed-a.contract,margin=a.rate-variable
   // Continuous cost intersection. Feasibility uses complete daily batches.
   const parallel=Math.abs(margin)<1e-10
   const cross=parallel?null:difference/margin
   const threshold=cross!==null&&cross>=0?cross:null
   const firstBatch=margin>0&&!parallel?Math.max(1,Math.ceil(difference/(margin*qty*a.days)-1e-10)):null
   return {name:p.name,area,racks,pallets,initial,rackCost,vehicleCost,palletCost,capital,rent,labor,
     maintenance,amortization,fixed,km,kwh,energy,variable,cash,annual,unit:annual/volume,
     limit,dailyMax,volume,feasible,seconds,metres,baseline,savings,payback,threshold,parallel,
     margin,difference,firstBatch}
 }
 function crossing(v){
   if(v.parallel)return v.difference===0?'两条成本线重合':v.difference<0?'成本线平行，自营成本较低':'成本线平行，外包成本较低'
   if(v.threshold===null)return v.difference<0?'正业务量下自营成本较低':'正业务量下外包成本较低'
   const prefix='约 '+Math.round(v.threshold).toLocaleString('zh-CN')+' 托 / 年'
   if(v.threshold>v.limit)return prefix+'，超出年产能'
   if(v.margin<0)return prefix+'，超过交点后外包成本较低'
   if(v.firstBatch>v.dailyMax)return prefix+'，整批排班无法达到'
   return prefix+'，每天至少 '+v.firstBatch+' 批时自营成本不高于外包'
 }
 return {fields,defaults,error,evaluate,crossing}
})()
if(typeof module!=='undefined')module.exports=economics
