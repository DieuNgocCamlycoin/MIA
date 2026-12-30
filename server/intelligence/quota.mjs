// Integer micro-USD accounting. Pure calculation only; no in-memory quota store.
// A durable atomic reservation service is mandatory before enabling inference.
const integer=(x)=>Number.isSafeInteger(x)&&x>=0;
export function reservationAmount({inputTokenUpperBound,maxOutputTokens,inputMicrosPerMillion,outputMicrosPerMillion}){
 const values=[inputTokenUpperBound,maxOutputTokens,inputMicrosPerMillion,outputMicrosPerMillion];
 if(!values.every(integer)||!inputTokenUpperBound||!maxOutputTokens||!inputMicrosPerMillion||!outputMicrosPerMillion)throw Error("pricing");
 const cost=(BigInt(inputTokenUpperBound)*BigInt(inputMicrosPerMillion)+BigInt(maxOutputTokens)*BigInt(outputMicrosPerMillion)+999999n)/1000000n;
 if(cost>BigInt(Number.MAX_SAFE_INTEGER))throw Error("pricing");
 return Number(cost);
}
export function canReserve({dayLimit,monthLimit,dayCommitted,monthCommitted,reservation}){
 const a=[dayLimit,monthLimit,dayCommitted,monthCommitted,reservation];
 if(!a.every(integer)||!reservation||!dayLimit||!monthLimit)return false;
 return dayCommitted<=dayLimit&&monthCommitted<=monthLimit&&reservation<=dayLimit-dayCommitted&&reservation<=monthLimit-monthCommitted;
}
// This interface deliberately denies requests until a trusted durable store exists.
// Reservations are not released on ambiguous provider failures; reconciliation needs evidence.
export async function authorizeReservationDetailed(store,request){
 if(!store||typeof store.reserveAtomic!=="function")return null;
 if(!request||typeof request.userId!=="string"||!request.userId||typeof request.requestId!=="string"||!request.requestId||!integer(request.reservation)||request.reservation===0)return null;
 try{const result=await store.reserveAtomic(request);if(result?.approved===false)return result;return result?.approved===true&&result.requestId===request.requestId&&result.reservedMicros===request.reservation?result:null;}catch{return null;}
}
export async function authorizeReservation(store,request){
 return (await authorizeReservationDetailed(store,request))!==null;
}
