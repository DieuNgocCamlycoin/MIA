import {authenticate,readChatInput} from "./access.mjs";
import {infer} from "./provider.mjs";
import {prepareGroundedChat} from "./grounding";
import {authorizeReservation,reservationAmount} from "./quota.mjs";

// Internal composition only. Public HTTP route remains locked until integration gate.
// Dependencies must be server-owned, never supplied by the browser.
export async function runPilotChat(request,env,deps){
 if(env.MIA_EMERGENCY_STOP!=="false"||env.MIA_CLOUD_AI_ENABLED!=="true")throw Error("disabled");
 const provider=env.MIA_SELECTED_PROVIDER;
 if(!["angel","independent"].includes(provider))throw Error("provider");
 if(provider==="angel"&&env.ANGEL_AI_P2_APPROVED!=="true")throw Error("disabled");
 if(typeof deps?.checkPermission!=="function"||typeof deps?.priceBound!=="function"||!deps?.store||typeof deps?.store.reserveAtomic!=="function")throw Error("authorization");
 const input=await readChatInput(request);
 const user=await authenticate(request,env,deps.authFetch);
 if(!user)throw Error("authentication");
 if(await deps.checkPermission({userId:user.id,provider})!==true)throw Error("authorization");
 const grounded=await prepareGroundedChat(deps.assets,input);
 const requestId=crypto.randomUUID();
 let reserved=false;
 const result=await infer({env,provider,messages:grounded.messages,fetcher:deps.modelFetch,authorize:async({maxOutputTokens})=>{
  if(reserved)return false;
  if(await deps.checkPermission({userId:user.id,provider})!==true)return false;
  const pricing=await deps.priceBound({provider,messages:grounded.messages,maxOutputTokens});
  if(!pricing||pricing.maxOutputTokens!==maxOutputTokens)return false;
  const reservation=reservationAmount(pricing);
  reserved=await authorizeReservation(deps.store,{userId:user.id,requestId,provider,reservation});
  if(!reserved)return false;
  // Keep reservation on revocation or ambiguous outcome, reconcile separately.
  return await deps.checkPermission({userId:user.id,provider})===true;
 }});
 // Model text is untrusted; return only server-retrieved references.
 // Reject unknown numeric citation markers rather than invent matching sources.
 for(const match of result.answer.matchAll(/\[(\d+)\]/g))if(Number(match[1])<1||Number(match[1])>grounded.references.length)throw Error("citation");
 if(await deps.checkPermission({userId:user.id,provider})!==true)throw Error("authorization");
 // Usage is provider-reported and not authoritative billing. No automatic refund.
 return {answer:result.answer,references:grounded.references,requestId,usage:result.usage};
}
