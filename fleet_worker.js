self.onmessage=({data:{plan,width,orders}})=>{
 try{
   const map=metricFlow.analyse(plan,width)
   for(let n=1;n<=fleetSearch.max;n++){
     self.postMessage({row:fleetSearch.sample(metricFlow,map,orders,n)})
   }
 }catch(e){self.postMessage({error:e.message})}
}
