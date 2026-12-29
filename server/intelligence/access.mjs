// Verify identity only. Preview-simple pilot (Owner decision 2026-12-29):
// existing Auth confirms who the caller is; exactly one allowlisted account
// passes, and nothing is written to the production database (this module
// only reads GET /auth/v1/user). No service-role key, browser-supplied user
// ID or decoded-but-unverified JWT.
export async function authenticate(request,env,fetcher=fetch){
 const token=request.headers.get("Authorization");
 if(!token||!/^Bearer [A-Za-z0-9._-]{20,8192}$/.test(token))return null;
 const key=env.MIA_AUTH_PUBLISHABLE_KEY;
 if(!key||!/^sb_publishable_[A-Za-z0-9_-]{20,}$/.test(key))return null;
 const url=env.MIA_AUTH_PROJECT_URL;
 if(!url||!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url))return null;
 if(env.MIA_PILOT_MODE!=="preview-simple")return null; // simple pilot is the only approved mode
 try{
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(env.MIA_PILOT_USER_ID??""))return null;
  const res=await fetcher(url+"/auth/v1/user",{headers:{apikey:key,Authorization:token},redirect:"error",signal:AbortSignal.timeout(5000)});
  if(!res.ok)return null;
  const raw=await res.text();
  if(raw.length>32768)return null;
  const user=JSON.parse(raw);
  if(typeof user.id!=="string"||!(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(user.id))||(user.role!=="authenticated"&&user.aud!=="authenticated"))return null;
  if(user.id!==env.MIA_PILOT_USER_ID)return null;
  return {id:user.id};
 }catch{return null}
}
export async function readChatInput(request){
 if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type")||""))throw Error("input");
 if(request.headers.get("Origin")!==new URL(request.url).origin)throw Error("origin");
 const reader=request.body?.getReader();if(!reader)throw Error("input");
 const decoder=new TextDecoder("utf-8",{fatal:true});let size=0,text="";
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>16384)throw Error("input");text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 let data; try{data=JSON.parse(text);}catch{throw Error("input");}
 if(!data||typeof data!=="object"||Array.isArray(data)||Object.keys(data).some(k=>!["question","language","task"].includes(k)))throw Error("input");
 if(typeof data.question!=="string"||!data.question.trim()||data.question.length>4000||!["vi","en"].includes(data.language)||!Number.isInteger(data.task)||data.task<0||data.task>4)throw Error("input");
 return {question:data.question.trim(),language:data.language,task:data.task};
}
