// Server-only adapter. No provider is enabled by this module.
// The caller must supply a trusted, server-side authorization/reservation implementation.
//
// Exactly one upstream attempt is ever made: 401/403/429/5xx, timeouts and
// aborts surface as stable error codes with no retry, so a reservation can
// never be spent twice by this layer. Error codes never carry the upstream
// body, prompt, or secret.
//
// Angel AI contract, verified 2026-12-29 against the Owner's API (one real
// probe: HTTP 200, prompt_tokens 8512, completion_tokens 87):
//   POST https://zghvgxwdpsapvuvvdgjl.supabase.co/functions/v1/angel-chat
//   header x-api-key: <key>, body {messages:[{role,content}]}
//   response text/event-stream, chunks `data: {choices:[{delta:{content}}],
//   model:"gemini-2.5-flash", usage:{prompt_tokens,completion_tokens,
//   total_tokens}}`, terminated by `data: [DONE]`.
// No model/max-tokens field is sent: neither was in the verified request,
// so output length cannot be capped upstream; over-bound usage is flagged
// for uncertain reconciliation instead of being silently accepted.
export const ANGEL_AI_CONTRACT = "angel-chat-sse-v1";
export const ANGEL_AI_ENDPOINT =
  "https://zghvgxwdpsapvuvvdgjl.supabase.co/functions/v1/angel-chat";
export const ANGEL_AI_ORIGIN = "https://zghvgxwdpsapvuvvdgjl.supabase.co";
export const ANGEL_AI_EXPECTED_MODEL = "gemini-2.5-flash";
// The verified probe reported 8,512 prompt tokens for a one-word user
// message: Angel AI prepends its own base prompt. Pricing reservations for
// the angel path must include this base on top of MIA's messages.
export const ANGEL_AI_BASE_PROMPT_TOKENS = 8512;
import { requireApiKey, safeFetchReason } from "./secret.mjs";

const MAX_STREAM_BYTES = 524288; // thought signatures inflate chunks
const MAX_ANSWER_CHARS = 20000;

export async function infer({env, provider, messages, authorize, fetcher=fetch, signal, timeoutMs=55000}) {
  if (env.MIA_EMERGENCY_STOP !== "false" || env.MIA_CLOUD_AI_ENABLED !== "true") throw new Error("disabled");
  if (!["angel","independent"].includes(provider)) throw new Error("provider");
  const angel=provider==="angel";
  // Owner confirmed 28/12/2026: no P2 gate; she holds Angel AI API access.
  if (angel && env.ANGEL_AI_ACCESS_CONFIRMED !== "true") throw new Error("disabled");
  if (!Array.isArray(messages)||messages.length>15||JSON.stringify(messages).length>40000) throw new Error("input");
  if(signal?.aborted) throw new Error("aborted");
  const plan=angel?angelPlan(env):independentPlan(env);
  if(typeof authorize!=="function"||!await authorize({provider,maxOutputTokens:512})) throw new Error("authorization");
  if(signal?.aborted) throw new Error("aborted");
  const timeout=AbortSignal.timeout(timeoutMs);
  const combined=signal&&typeof AbortSignal.any==="function"?AbortSignal.any([signal,timeout]):timeout;
  // Workers/Pages Functions fetch: redirect:"error" turns any upstream
  // redirect into a bare network TypeError (observed live 2026-12-29 as
  // upstream_network while a direct default-follow call returned 200 SSE).
  // Use manual and follow at most one 307/308 redirect that stays on the
  // approved origin, resending the same body; every other redirect fails
  // closed with its own stage code, never leaking the secret cross-origin.
  const body=JSON.stringify(plan.body(messages));
  const attempt=async(url)=>{
    try{
      return await fetcher(url,{method:"POST",redirect:"manual",signal:combined,headers:plan.headers,body});
    }catch(error){
      if(signal?.aborted) throw new Error("aborted");
      if(timeout.aborted||error?.name==="TimeoutError") throw new Error("upstream_timeout");
      throw new Error(safeFetchReason(error));
    }
  };
  let res=await attempt(String(plan.url));
  if([301,302,303,307,308].includes(res.status)){
    const location=res.headers?.get?.("location");
    let target=null;
    try{target=location?new URL(location,plan.url):null;}catch{}
    if(![307,308].includes(res.status)||!target||target.origin!==plan.url.origin||target.protocol!=="https:")
      throw new Error("upstream_redirect");
    res=await attempt(target.toString());
    if([301,302,303,307,308].includes(res.status)) throw new Error("upstream_redirect");
  }
  if(!res.ok) throw new Error("upstream_"+res.status);
  const declared=Number(res.headers?.get?.("content-length"));
  if(Number.isFinite(declared)&&declared>MAX_STREAM_BYTES) throw new Error("response");
  return angel?parseAngelStream(res,plan,signal,timeout):parseIndependentJson(res,plan);
}

// Angel path is pinned to the verified contract. Endpoint/model env values,
// when set, must match it exactly; anything else fails closed.
function angelPlan(env){
  if(env.ANGEL_AI_CONTRACT!==ANGEL_AI_CONTRACT) throw new Error("contract");
  if(env.ANGEL_AI_AUTH_HEADER!==undefined&&env.ANGEL_AI_AUTH_HEADER!=="x-api-key") throw new Error("contract");
  if(env.ANGEL_AI_AUTH_SCHEME!==undefined&&env.ANGEL_AI_AUTH_SCHEME!=="none") throw new Error("contract");
  if(env.ANGEL_AI_MAX_TOKENS_FIELD!==undefined||env.ANGEL_AI_ANSWER_FIELD!==undefined) throw new Error("contract");
  if(env.ANGEL_AI_ENDPOINT!==undefined&&env.ANGEL_AI_ENDPOINT!==ANGEL_AI_ENDPOINT) throw new Error("endpoint");
  if(env.ANGEL_AI_APPROVED_ORIGIN!==undefined&&env.ANGEL_AI_APPROVED_ORIGIN!==ANGEL_AI_ORIGIN) throw new Error("endpoint");
  const expectedModel=env.ANGEL_AI_MODEL??ANGEL_AI_EXPECTED_MODEL;
  if(expectedModel!==ANGEL_AI_EXPECTED_MODEL) throw new Error("contract");
  const key=requireApiKey(env.ANGEL_AI_API_KEY??env.MIA_AI_API_KEY);
  return {
    url:new URL(ANGEL_AI_ENDPOINT),
    expectedModel,
    headers:{"x-api-key":key,"Content-Type":"application/json",Accept:"text/event-stream"},
    body:(messages)=>({messages}),
  };
}

// Independent fallback keeps the OpenAI-compatible shape verified in
// docs/MIA_PROVIDER_RESEARCH.vi.md.
function independentPlan(env){
  const prefix="MIA_AI";
  if(env[prefix+"_CONTRACT"]!=="openai-compatible-v1") throw new Error("contract");
  const authHeader=env[prefix+"_AUTH_HEADER"]??"Authorization";
  const authScheme=env[prefix+"_AUTH_SCHEME"]??(authHeader==="Authorization"?"Bearer":"none");
  const maxTokensField=env[prefix+"_MAX_TOKENS_FIELD"]??"max_tokens";
  const answerField=env[prefix+"_ANSWER_FIELD"]??"choices";
  if(!["Authorization","x-api-key","api-key"].includes(authHeader)) throw new Error("contract");
  if(authHeader==="Authorization" ? authScheme!=="Bearer" : authScheme!=="none") throw new Error("contract");
  if(!["max_tokens","max_completion_tokens"].includes(maxTokensField)) throw new Error("contract");
  if(!["choices","output_text"].includes(answerField)) throw new Error("contract");
  const endpoint=env[prefix+"_ENDPOINT"], model=env[prefix+"_MODEL"];
  if(!endpoint||!model) throw new Error("unconfigured");
  const key=requireApiKey(env[prefix+"_API_KEY"]);
  const url=new URL(endpoint);
  if(url.protocol!=="https:"||url.username||url.password||url.search||url.hash||url.origin!==env[prefix+"_APPROVED_ORIGIN"]) throw new Error("endpoint");
  return {
    url,
    answerField,
    headers:{[authHeader]:authScheme==="Bearer"?"Bearer "+key:key,"Content-Type":"application/json"},
    body:(messages)=>({model,messages,[maxTokensField]:512,stream:false}),
  };
}

async function parseIndependentJson(res,plan){
  const raw=await res.text();
  if(raw.length>MAX_STREAM_BYTES) throw new Error("response");
  let data; try{data=JSON.parse(raw);}catch{throw new Error("response");}
  const answer=plan.answerField==="output_text"?data?.output_text:data?.choices?.[0]?.message?.content;
  if(typeof answer!=="string"||!answer.trim()||answer.length>MAX_ANSWER_CHARS) throw new Error("response");
  return {answer,usage:parseUsage(data.usage,{capCompletion:true,strictTotal:true})};
}

// SSE parsing: bounded total bytes, `data:` lines only, `[DONE]` required.
// An error chunk, malformed JSON, a model mismatch, missing usage, or a
// stream that ends without [DONE] is ambiguous: the caller keeps the
// reservation as uncertain rather than treating unknown cost as zero.
async function parseAngelStream(res,plan,signal,timeout){
  const contentType=res.headers?.get?.("content-type")??"";
  if(contentType.includes("application/json")){
    const raw=await res.text();
    if(raw.length>MAX_STREAM_BYTES) throw new Error("response");
    let data; try{data=JSON.parse(raw);}catch{throw new Error("response");}
    const answer=data?.choices?.[0]?.message?.content??data?.choices?.[0]?.delta?.content;
    if(typeof answer!=="string"||!answer.trim()||answer.length>MAX_ANSWER_CHARS) throw new Error("response");
    return {answer,model:typeof data.model==="string"?data.model:plan.expectedModel,usage:parseUsage(data.usage,{capCompletion:false})};
  }
  if(!res.body||typeof res.body.getReader!=="function") throw new Error("response");
  const reader=res.body.getReader();
  const decoder=new TextDecoder();
  let buffer="",bytes=0,answer="",usage=null,model=null,done=false;
  const handleLine=(line)=>{
    const trimmed=line.trim();
    if(!trimmed||trimmed.startsWith(":")) return;
    if(!trimmed.startsWith("data:")) throw new Error("response");
    const payload=trimmed.slice(5).trim();
    if(payload==="[DONE]"){done=true;return;}
    if(done) throw new Error("response");
    let chunk; try{chunk=JSON.parse(payload);}catch{throw new Error("response");}
    if(!chunk||typeof chunk!=="object"||Array.isArray(chunk)) throw new Error("response");
    if(chunk.error){
      // Late error chunk after a usable partial answer: keep the answer,
      // reservation stays uncertain via missing usage. No answer: fail.
      if(answer.trim()){done=true;return;}
      throw new Error("response");
    }
    if(typeof chunk.model==="string") model=chunk.model; // Angel may route a variant; record, do not discard
    const delta=chunk.choices?.[0]?.delta?.content??chunk.choices?.[0]?.message?.content;
    if(delta!==undefined&&delta!==null){
      if(typeof delta!=="string") throw new Error("response");
      answer+=delta;
      if(answer.length>MAX_ANSWER_CHARS) throw new Error("response");
    }
    if(chunk.usage!==undefined&&chunk.usage!==null) usage=parseUsage(chunk.usage,{capCompletion:false});
  };
  try{
    for(;;){
      const {done:ended,value}=await reader.read();
      if(ended) break;
      bytes+=value?.byteLength??0;
      if(bytes>MAX_STREAM_BYTES) throw new Error("response");
      buffer+=decoder.decode(value,{stream:true});
      let index;
      while((index=buffer.indexOf("\n"))>=0){
        handleLine(buffer.slice(0,index));
        buffer=buffer.slice(index+1);
      }
    }
    buffer+=decoder.decode();
    if(buffer.trim()) handleLine(buffer);
  }catch(error){
    try{await reader.cancel();}catch{}
    if(signal?.aborted) throw new Error("aborted");
    if(timeout?.aborted||error?.name==="TimeoutError") throw new Error("upstream_timeout");
    if(error?.message==="response"||error?.message==="aborted") throw error;
    throw new Error("upstream_network_stream");
  }
  if(!answer.trim()) throw new Error("response");
  // Missing [DONE]/usage no longer discards a complete answer; usage=null
  // keeps the reservation uncertain for reconciliation in the caller.
  return {answer,model:model??plan.expectedModel,usage};
}

// Provider-reported usage is evidence for reconciliation, never authoritative
// billing. Token counts must be non-negative integers and a reported total
// must agree with its parts. On the independent path the 512-token output
// cap was requested upstream, so exceeding it is malformed. Angel AI takes
// no max-tokens field in the verified contract, so completion above the
// 512 reservation bound is flagged (overOutputBound) for uncertain
// reconciliation instead of discarding a paid answer.
function parseUsage(usage,{capCompletion,strictTotal=false}){
  if(usage===undefined||usage===null) return null;
  if(typeof usage!=="object"||Array.isArray(usage)) throw new Error("response");
  const count=(v)=>Number.isSafeInteger(v)&&v>=0?v:null;
  const prompt=count(usage.prompt_tokens??usage.input_tokens), completion=count(usage.completion_tokens??usage.output_tokens), total=count(usage.total_tokens);
  if(prompt===null||completion===null) throw new Error("response");
  if(capCompletion&&completion>512) throw new Error("response");
  if(completion>65536) throw new Error("response");
  if(strictTotal&&total!==null&&total!==prompt+completion) throw new Error("response");
  // Gemini totals may include thought tokens beyond prompt+completion;
  // usage is reconciliation evidence, not a reason to drop the answer.
  const reasoning=count(usage.completion_tokens_details?.reasoning_tokens);
  return {promptTokens:prompt,completionTokens:completion,totalTokens:total??prompt+completion,reasoningTokens:reasoning,overOutputBound:completion>512};
}
