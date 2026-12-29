export type IntelligenceStatus = "checking" | "locked" | "enabled" | "enabled-public" | "enabled-public-anon" | "unavailable";
export async function readIntelligenceStatus(signal?:AbortSignal):Promise<IntelligenceStatus>{
 try{
  const response=await fetch("/api/intelligence/status",{cache:"no-store",signal:signal?AbortSignal.any([signal,AbortSignal.timeout(5000)]):AbortSignal.timeout(5000)});
  if(!response.ok||!response.headers.get("content-type")?.includes("application/json"))return "unavailable";
  const data=await response.json();
  // Exact shapes only. Anything unexpected never enables cloud chat.
  if(data?.cloud==="locked"&&data?.angel==="locked"&&data?.reason==="activation_pending")return "locked";
  if(data?.cloud==="enabled"&&(data?.angel==="locked"||data?.angel==="enabled")&&data?.reason==="ready"){
   if(data.experience==="public")return data.requiresLogin===false?"enabled-public-anon":"enabled-public";
   return "enabled";
  }
  return "unavailable";
 }catch{return "unavailable";}
}
export const gatewayEnabled=(s:IntelligenceStatus)=>s==="enabled"||s==="enabled-public"||s==="enabled-public-anon";
