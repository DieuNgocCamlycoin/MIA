export type IntelligenceStatus = "checking" | "locked" | "enabled" | "unavailable";
export async function readIntelligenceStatus(signal?:AbortSignal):Promise<IntelligenceStatus>{
 try{
  const response=await fetch("/api/intelligence/status",{cache:"no-store",signal:signal?AbortSignal.any([signal,AbortSignal.timeout(5000)]):AbortSignal.timeout(5000)});
  if(!response.ok||!response.headers.get("content-type")?.includes("application/json"))return "unavailable";
  const data=await response.json();
  // Exact shapes only. Anything unexpected never enables cloud chat.
  if(data?.cloud==="locked"&&data?.angel==="locked"&&data?.reason==="activation_pending")return "locked";
  if(data?.cloud==="enabled"&&(data?.angel==="locked"||data?.angel==="enabled")&&data?.reason==="ready")return "enabled";
  return "unavailable";
 }catch{return "unavailable";}
}
