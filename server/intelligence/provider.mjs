// Server-only adapter. No provider is enabled by this module.
// The caller must supply a trusted, server-side authorization/reservation implementation.
export async function infer({env, provider, messages, authorize, fetcher=fetch}) {
  if (env.MIA_EMERGENCY_STOP !== "false" || env.MIA_CLOUD_AI_ENABLED !== "true") throw new Error("disabled");
  if (!["angel","independent"].includes(provider)) throw new Error("provider");
  const angel=provider==="angel";
  if (angel && env.ANGEL_AI_P2_APPROVED !== "true") throw new Error("disabled");
  const prefix=angel?"ANGEL_AI":"MIA_AI";
  if(env[prefix+"_CONTRACT"]!=="openai-compatible-v1") throw new Error("contract");
  const key=env[prefix+"_API_KEY"], endpoint=env[prefix+"_ENDPOINT"], model=env[prefix+"_MODEL"];
  if(!key||!endpoint||!model) throw new Error("unconfigured");
  const url=new URL(endpoint);
  if(url.protocol!=="https:"||url.username||url.password||url.search||url.hash||url.origin!==env[prefix+"_APPROVED_ORIGIN"]) throw new Error("endpoint");
  if(angel && url.origin!=="https://angel.fun.rich" && env.ANGEL_AI_VERIFIED_ORIGIN!==url.origin) throw new Error("endpoint");
  if(!Array.isArray(messages)||messages.length>9||JSON.stringify(messages).length>40000) throw new Error("input");
  if(typeof authorize!=="function"||!await authorize({provider,maxOutputTokens:512})) throw new Error("authorization");
  const res=await fetcher(url,{method:"POST",redirect:"error",signal:AbortSignal.timeout(25000),headers:{"Authorization":"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({model,messages,max_tokens:512,stream:false})});
  if(!res.ok) throw new Error("upstream");
  // Bound the provider response before parsing; never log the body.
  const declared=Number(res.headers?.get?.("content-length"));
  if(Number.isFinite(declared)&&declared>131072) throw new Error("response");
  const raw=await res.text();
  if(raw.length>131072) throw new Error("response");
  let data; try{data=JSON.parse(raw);}catch{throw new Error("response");}
  const answer=data?.choices?.[0]?.message?.content;
  if(typeof answer!=="string"||!answer.trim()||answer.length>20000) throw new Error("response");
  const usage=data.usage??null;
  if(usage!==null&&(!usage||typeof usage!=="object"||Array.isArray(usage)||Object.values(usage).some(v=>v!==null&&typeof v!=="number"&&typeof v!=="object"))) throw new Error("response");
  return {answer,usage};
}
