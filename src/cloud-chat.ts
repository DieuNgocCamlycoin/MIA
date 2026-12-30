import type {Citation} from "./knowledge";
import {sensitive} from "./privacy";
export type CloudAnswer={answer:string;references:Citation[];requestId:string;notice?:string};
export type CloudHistoryTurn={q:string;a:string};
export async function requestCloudAnswer(question:string,language:"vi"|"en",task:number,token:string,signal:AbortSignal,fetcher:typeof fetch=fetch,history:CloudHistoryTurn[]=[]):Promise<CloudAnswer>{
 if(!question.trim()||question.length>1200||sensitive(question)||!["vi","en"].includes(language)||!Number.isInteger(task)||task<0||task>4||(token!==""&&!/^[-A-Za-z0-9._]{20,8192}$/.test(token)))throw Error("invalid_request");
 const response=await fetcher("/api/intelligence/chat",{method:"POST",cache:"no-store",credentials:"same-origin",redirect:"error",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify({question,language,task,consent:true,history:history.slice(-6).map(x=>({q:x.q.slice(0,600),a:x.a.slice(0,1200)}))}),signal:AbortSignal.any([signal,AbortSignal.timeout(70000)])});
 if(!response.ok){
  let reason="cloud_error",retryAfterSeconds=0;
  try{const body=await response.json();if(typeof body?.reason==="string"&&/^[a-z_]+(_\d+)?$/.test(body.reason))reason=body.reason;if(Number.isSafeInteger(body?.retryAfterSeconds)&&body.retryAfterSeconds>0)retryAfterSeconds=body.retryAfterSeconds;}catch{}
  const code=response.status===503?"activation_pending":response.status===429?(reason.startsWith("quota")?reason:"quota"):response.status===401?"authentication":response.status===403?(reason==="consent_required"?"consent_required":"authorization"):reason;
  throw Object.assign(Error(code),{retryAfterSeconds});
 }
 if(!response.headers.get("content-type")?.includes("application/json"))throw Error("cloud_error");
 const data=await response.json();
 if(typeof data.answer!=="string"||!data.answer.trim()||data.answer.length>20000||typeof data.requestId!=="string"||!/^[a-f0-9-]{36}$/i.test(data.requestId)||!Array.isArray(data.references)||data.references.length>2)throw Error("cloud_error");
 const references:Citation[]=data.references.map((r:unknown)=>{
 if(!r||typeof r!=="object")throw Error("cloud_error");
 const c=r as Citation;
 if(typeof c.title!=="string"||c.title.length>500||typeof c.excerpt!=="string"||c.excerpt.length>10000||!["vi","en"].includes(c.lang)||typeof c.url!=="string"||!/^\/knowledge\/[a-f0-9]{64}\/#p[1-9]\d*$/.test(c.url))throw Error("cloud_error");
 return {title:c.title,excerpt:c.excerpt,lang:c.lang,url:c.url};
 });
 return {answer:data.answer,references,requestId:data.requestId,...(typeof data.notice==="string"&&data.notice.length<=300?{notice:data.notice}:{})};
}
