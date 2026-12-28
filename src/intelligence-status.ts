export type IntelligenceStatus = "checking" | "locked" | "unavailable";
export async function readIntelligenceStatus(signal?:AbortSignal):Promise<IntelligenceStatus>{
 try{
  const response=await fetch("/api/intelligence/status",{cache:"no-store",signal:signal?AbortSignal.any([signal,AbortSignal.timeout(5000)]):AbortSignal.timeout(5000)});
  if(!response.ok||!response.headers.get("content-type")?.includes("application/json"))return "unavailable";
  const data=await response.json();
  // The current release supports only a locked backend. Unexpected responses never enable it.
  return data?.cloud==="locked"&&data?.angel==="locked"&&data?.reason==="activation_pending"?"locked":"unavailable";
 }catch{return "unavailable";}
}
