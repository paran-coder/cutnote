// Transport-only health check: it must never start AI or inspect subscription accounts.
export function monitorBridgeHealth({probe,onState,doc=document,interval=10000}){
 let disposed=false,inFlight=false;
 const check=async()=>{if(disposed||inFlight||doc.hidden)return;inFlight=true;
  try{const details=await probe();if(!disposed)onState({...details,connected:true});}catch(error){if(!disposed)onState({connected:false,error});}finally{inFlight=false;}
 };
 const visible=()=>{if(!doc.hidden)void check();};
 const timer=setInterval(check,interval);doc.addEventListener('visibilitychange',visible);void check();
 return ()=>{disposed=true;clearInterval(timer);doc.removeEventListener('visibilitychange',visible);};
}
