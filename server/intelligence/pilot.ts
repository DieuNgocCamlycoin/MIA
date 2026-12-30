import {authenticate,authenticatePublic,readChatInput} from "./access.mjs";
import {infer} from "./provider.mjs";
import {prepareGroundedChat} from "./grounding";
import {authorizeReservation,reservationAmount} from "./quota.mjs";
import {assertActivationReady} from "./activation.mjs";
import type {Citation} from "../../src/knowledge";

export type PilotEnv = Record<string,string|undefined>;
export type PilotDeps = {
 checkPermission:(input:{userId:string;provider:string})=>Promise<boolean>;
 priceBound:(input:{provider:string;messages:{role:string;content:string}[];maxOutputTokens:number})=>Promise<{inputTokenUpperBound:number;maxOutputTokens:number;inputMicrosPerMillion:number;outputMicrosPerMillion:number}|null>;
 store:{
  reserveAtomic:(request:{userId:string;requestId:string;provider:string;reservation:number})=>Promise<{approved:boolean;requestId?:string;reservedMicros?:number}>;
  markUncertain?:(requestId:string)=>Promise<boolean>;
  reconcile?:(requestId:string,actualMicros:number)=>Promise<unknown>;
 };
 assets:{fetch(request:Request):Promise<Response>};
 authFetch?:typeof fetch;
 modelFetch?:typeof fetch;
 rateLimit?:{check(key:string):boolean;checkDetailed?:(key:string)=>{ok:boolean;retryAfterSeconds:number}};
 // Operator attestations for wiring code cannot prove (see activation.mjs).
 // Every flag must be explicitly true before any pilot request runs.
 attestations?:Record<string,boolean>;
};
export type PilotResult = {answer:string;references:Citation[];requestId:string;correlationId:string;usage:unknown};

// Internal composition only. Public HTTP route remains locked until integration gate.
// Dependencies must be server-owned, never supplied by the browser. Errors carry a
// correlation ID and a stable code only; prompts and secrets are never logged here.
export async function runPilotChat(request:Request,env:PilotEnv,deps:PilotDeps):Promise<PilotResult>{
 const correlationId=crypto.randomUUID();
 const fail=(code:string)=>Object.assign(Error(code),{correlationId});
 try{
  // Fail closed unless every activation gate passes: switches, provider
  // contract/access, secret hygiene, isolated auth, declared budget caps and
  // pricing bound, plus attested revocation/budget/assets wiring.
  try{assertActivationReady(env,deps)}catch{throw fail("activation_not_ready")}
  const provider=env.MIA_SELECTED_PROVIDER as "angel"|"independent";
  if(typeof deps?.checkPermission!=="function"||typeof deps?.priceBound!=="function"||!deps?.store||typeof deps?.store.reserveAtomic!=="function")throw fail("authorization");
  const input=await readChatInput(request);
  const publicExperience=env.MIA_PUBLIC_EXPERIENCE==="true";
  // Server-side consent: public visitors must explicitly consent per
  // question; the pilot client sends the same flag from its checkbox.
  if(publicExperience&&input.consent!==true)throw fail("consent_required");
  const user=publicExperience?await authenticatePublic(request,env,deps.authFetch):await authenticate(request,env,deps.authFetch);
  if(!user)throw fail("authentication");
  if(deps.rateLimit){
   const gate=deps.rateLimit.checkDetailed?deps.rateLimit.checkDetailed(user.id):{ok:deps.rateLimit.check(user.id)===true,retryAfterSeconds:600};
   if(!gate.ok)throw Object.assign(fail("quota_rate"),{retryAfterSeconds:gate.retryAfterSeconds});
  }
  if(await deps.checkPermission({userId:user.id,provider})!==true)throw fail("authorization");
  const grounded=await prepareGroundedChat(deps.assets,input);
  const requestId=crypto.randomUUID();
  let reserved=false;
  let result:{answer:string;usage:unknown};
  try{
   result=await infer({env,provider,messages:grounded.messages,fetcher:deps.modelFetch,authorize:async({maxOutputTokens}:{maxOutputTokens:number})=>{
    if(reserved)return false;
    if(await deps.checkPermission({userId:user.id,provider})!==true)return false;
    const pricing=await deps.priceBound({provider,messages:grounded.messages,maxOutputTokens});
    if(!pricing||pricing.maxOutputTokens!==maxOutputTokens)throw fail("quota_daily");
    // Runtime pricing must stay inside the verified bound declared in config.
    if(pricing.inputMicrosPerMillion>Number(env.MIA_PRICING_INPUT_MICROS_PER_MILLION)||pricing.outputMicrosPerMillion>Number(env.MIA_PRICING_OUTPUT_MICROS_PER_MILLION)||pricing.inputTokenUpperBound>Number(env.MIA_PRICING_MAX_INPUT_TOKENS))throw fail("quota_daily");
    const reservation=reservationAmount(pricing);
    reserved=await authorizeReservation(deps.store,{userId:user.id,requestId,provider,reservation});
    // Public turn/budget brake reached: say so honestly, never blame the account.
    if(!reserved)throw fail("quota_daily");
    // Keep reservation on revocation or ambiguous outcome, reconcile separately.
    return await deps.checkPermission({userId:user.id,provider})===true;
   }});
  }catch(error){
   // Ambiguous outcome after reservation: keep it committed as uncertain.
   // Never release it and never treat unknown cost as zero.
   if(reserved)await deps.store.markUncertain?.(requestId).catch(()=>false);
   throw error;
  }
  // Model text is untrusted; return only server-retrieved references.
  // Reject unknown numeric citation markers rather than invent matching sources.
  // Strip citation markers that do not match a supplied reference instead
  // of discarding a paid answer (a greeting may cite [2] with one ref).
  const answer=result.answer.replace(/\[(\d+)\]/g,(marker,n)=>
   Number(n)>=1&&Number(n)<=grounded.references.length?marker:"").replace(/[ \t]{2,}/g," ").trim();
  if(!answer){
   if(reserved)await deps.store.markUncertain?.(requestId).catch(()=>false);
   throw fail("citation");
  }
  if(await deps.checkPermission({userId:user.id,provider})!==true){
   if(reserved)await deps.store.markUncertain?.(requestId).catch(()=>false);
   throw fail("authorization");
  }
  // Usage is provider-reported and not authoritative billing. No automatic refund.
  // Angel AI takes no max-tokens field in the verified contract, so usage
  // beyond the reserved bound keeps the reservation uncertain for
  // reconciliation instead of pretending the reservation covered it.
  const usage=result.usage as {promptTokens?:number;completionTokens?:number;overOutputBound?:boolean}|null;
  if(reserved&&(!usage||usage.overOutputBound||(usage.promptTokens??0)>Number(env.MIA_PRICING_MAX_INPUT_TOKENS)))
   await deps.store.markUncertain?.(requestId).catch(()=>false);
  return {answer,references:grounded.references,requestId,correlationId,usage:result.usage};
 }catch(error){
  if(error instanceof Error&&"correlationId" in error)throw error;
  throw Object.assign(error instanceof Error?error:Error("cloud_error"),{correlationId});
 }
}
