// Server-only adapter. No provider is enabled by this module.
// The caller must supply a trusted, server-side authorization/reservation implementation.
//
// Exactly one upstream attempt is ever made: 401/403/429/5xx, timeouts and
// aborts surface as stable error codes with no retry, so a reservation can
// never be spent twice by this layer. Error codes never carry the upstream
// body, prompt, or secret.
export async function infer({env, provider, messages, authorize, fetcher=fetch, signal, timeoutMs=25000}) {
  if (env.MIA_EMERGENCY_STOP !== "false" || env.MIA_CLOUD_AI_ENABLED !== "true") throw new Error("disabled");
  if (!["angel","independent"].includes(provider)) throw new Error("provider");
  const angel=provider==="angel";
  // Owner confirmed 28/12/2026: no P2 gate; she holds Angel AI API access.
  // Access must still be explicitly confirmed in server config, and the
  // contract below must match the official docs before any real call.
  if (angel && env.ANGEL_AI_ACCESS_CONFIRMED !== "true") throw new Error("disabled");
  const prefix=angel?"ANGEL_AI":"MIA_AI";
  const contract=env[prefix+"_CONTRACT"];
  if(contract!=="openai-compatible-v1" && !(angel && contract==="angel-configurable-v1")) throw new Error("contract");
  // Configurable auth/shape, allowlisted only, to match the official Angel
  // AI docs once the Owner shares them. Defaults are the common shape;
  // anything unrecognized fails closed instead of guessing.
  const authHeader=env[prefix+"_AUTH_HEADER"]??"Authorization";
  const authScheme=env[prefix+"_AUTH_SCHEME"]??(authHeader==="Authorization"?"Bearer":"none");
  const maxTokensField=env[prefix+"_MAX_TOKENS_FIELD"]??"max_tokens";
  const answerField=env[prefix+"_ANSWER_FIELD"]??"choices";
  if(!["Authorization","x-api-key","api-key"].includes(authHeader)) throw new Error("contract");
  if(authHeader==="Authorization" ? authScheme!=="Bearer" : authScheme!=="none") throw new Error("contract");
  if(!["max_tokens","max_completion_tokens"].includes(maxTokensField)) throw new Error("contract");
  if(!["choices","output_text"].includes(answerField)) throw new Error("contract");
  const key=env[prefix+"_API_KEY"], endpoint=env[prefix+"_ENDPOINT"], model=env[prefix+"_MODEL"];
  if(!key||!endpoint||!model) throw new Error("unconfigured");
  const url=new URL(endpoint);
  if(url.protocol!=="https:"||url.username||url.password||url.search||url.hash||url.origin!==env[prefix+"_APPROVED_ORIGIN"]) throw new Error("endpoint");
  if(angel && url.origin!=="https://angel.fun.rich" && env.ANGEL_AI_VERIFIED_ORIGIN!==url.origin) throw new Error("endpoint");
  if(!Array.isArray(messages)||messages.length>9||JSON.stringify(messages).length>40000) throw new Error("input");
  if(signal?.aborted) throw new Error("aborted");
  if(typeof authorize!=="function"||!await authorize({provider,maxOutputTokens:512})) throw new Error("authorization");
  if(signal?.aborted) throw new Error("aborted");
  const timeout=AbortSignal.timeout(timeoutMs);
  const combined=signal?AbortSignal.any([signal,timeout]):timeout;
  let res;
  try{
    res=await fetcher(url,{method:"POST",redirect:"error",signal:combined,headers:{[authHeader]:authScheme==="Bearer"?"Bearer "+key:key,"Content-Type":"application/json"},body:JSON.stringify({model,messages,[maxTokensField]:512,stream:false})});
  }catch(error){
    if(signal?.aborted) throw new Error("aborted");
    if(timeout.aborted||error?.name==="TimeoutError") throw new Error("upstream_timeout");
    throw new Error("upstream_network");
  }
  if(!res.ok) throw new Error("upstream_"+res.status);
  // Bound the provider response before parsing; never log the body.
  const declared=Number(res.headers?.get?.("content-length"));
  if(Number.isFinite(declared)&&declared>131072) throw new Error("response");
  const raw=await res.text();
  if(raw.length>131072) throw new Error("response");
  let data; try{data=JSON.parse(raw);}catch{throw new Error("response");}
  const answer=answerField==="output_text"?data?.output_text:data?.choices?.[0]?.message?.content;
  if(typeof answer!=="string"||!answer.trim()||answer.length>20000) throw new Error("response");
  return {answer,usage:parseUsage(data.usage)};
}

// Provider-reported usage is evidence for reconciliation, never authoritative
// billing. Token counts must be non-negative integers, output may not exceed
// the 512-token cap we requested (reasoning tokens count as output upstream),
// and a reported total must agree with its parts. Anything else is treated
// as an ambiguous outcome so the reservation stays committed as uncertain.
function parseUsage(usage){
  if(usage===undefined||usage===null) return null;
  if(typeof usage!=="object"||Array.isArray(usage)) throw new Error("response");
  const count=(v)=>Number.isSafeInteger(v)&&v>=0?v:null;
  const prompt=count(usage.prompt_tokens??usage.input_tokens), completion=count(usage.completion_tokens??usage.output_tokens), total=count(usage.total_tokens);
  if(prompt===null||completion===null) throw new Error("response");
  if(completion>512) throw new Error("response");
  if(total!==null&&total!==prompt+completion) throw new Error("response");
  const reasoning=count(usage.completion_tokens_details?.reasoning_tokens);
  if(usage.completion_tokens_details!==undefined&&reasoning===null) throw new Error("response");
  if(reasoning!==null&&reasoning>completion) throw new Error("response");
  return {promptTokens:prompt,completionTokens:completion,totalTokens:total??prompt+completion,reasoningTokens:reasoning};
}
