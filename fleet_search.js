// A finite sweep over fleet size. Only scalar summaries leave the worker.
const fleetSearch=(()=>{
 const max=12
 function sample(engine,map,orders,fleet){
   const run=engine.schedule(map,fleet,30,orders)
   if(run.error)throw Error(run.error)
   const delay=run.trips.reduce((sum,j)=>sum+j.begin-j.ready,0)/4
   return {fleet,seconds:run.ticks/4,shipped:run.shipped/4,qty:run.total,metres:run.metres,delay}
 }
 function compare(engine,plan,samples,prices,budget,tolerance){
   const error=engine.error(prices)
   if(error)throw Error(error)
   if(!Number.isFinite(budget)||budget<0)throw Error('预算上限应为非负数，留空表示不限。')
   if(!Number.isFinite(tolerance)||tolerance<0||tolerance>100)throw Error('可接受的时间差为 0 到 100%。')
   const rows=samples.map(s=>{
     const cost=engine.evaluate(plan,s,prices)
     const over=cost.capital-budget>1e-7
     return {...s,...cost,over,ok:cost.feasible&&!over}
   })
   const valid=rows.filter(r=>r.ok)
   const cheap=(a,b)=>a.annual-b.annual||a.seconds-b.seconds||a.fleet-b.fleet
   const quick=(a,b)=>a.seconds-b.seconds||a.annual-b.annual||a.fleet-b.fleet
   const fastest=valid.slice().sort(quick)[0]
   const lowest=valid.slice().sort(cheap)[0]
   const balanced=valid.filter(r=>r.seconds*100<=fastest.seconds*(100+tolerance)+1e-7).sort(cheap)[0]
   for(const r of rows){
     r.frontier=r.ok&&!valid.some(v=>v.annual<=r.annual&&v.seconds<=r.seconds&&
       (v.annual<r.annual||v.seconds<r.seconds))
   }
   return {rows,lowest,fastest,balanced}
 }
 return {max,sample,compare}
})()
if(typeof module!=='undefined')module.exports=fleetSearch
