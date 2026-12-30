// Verify identity only. Preview-simple pilot (Owner decision 2026-12-29):
// existing Auth confirms who the caller is; exactly one allowlisted account
// passes, and nothing is written to the production database (this module
// only reads GET /auth/v1/user). No service-role key, browser-supplied user
// ID or decoded-but-unverified JWT.
//
// Public experience (opt-in env, default off): any verified account passes
// when login is required; when login is optional, an anonymous identity is
// derived from a SHA-256 hash of the connecting IP (raw IP never stored or
// returned) so per-identity brakes still bind.
const uuidRe=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function verifiedUser(request,env,fetcher){
 const token=request.headers.get("Authorization");
 if(!token||!/^Bearer [A-Za-z0-9._-]{20,8192}$/.test(token))return null;
 const key=env.MIA_AUTH_PUBLISHABLE_KEY;
 if(!key||!/^sb_publishable_[A-Za-z0-9_-]{20,}$/.test(key))return null;
 const url=env.MIA_AUTH_PROJECT_URL;
 if(!url||!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url))return null;
 if(env.MIA_PILOT_MODE!=="preview-simple")return null; // simple pilot is the only approved mode
 try{
  const res=await fetcher(url+"/auth/v1/user",{headers:{apikey:key,Authorization:token},redirect:"manual",signal:AbortSignal.timeout(5000)});
  if(!res.ok)return null;
  const raw=await res.text();
  if(raw.length>32768)return null;
  const user=JSON.parse(raw);
  if(typeof user.id!=="string"||!uuidRe.test(user.id)||(user.role!=="authenticated"&&user.aud!=="authenticated"))return null;
  return {id:user.id};
 }catch{return null}
}
export async function authenticate(request,env,fetcher=fetch){
 if(!uuidRe.test(env.MIA_PILOT_USER_ID??""))return null;
 const user=await verifiedUser(request,env,fetcher);
 return user&&user.id===env.MIA_PILOT_USER_ID?user:null;
}
export async function authenticatePublic(request,env,fetcher=fetch){
 const user=await verifiedUser(request,env,fetcher);
 if(user)return {id:user.id,anonymous:false};
 if(env.MIA_PUBLIC_REQUIRE_LOGIN!=="false")return null;
 const ip=(request.headers.get("CF-Connecting-IP")||request.headers.get("X-Forwarded-For")?.split(",")[0]||"").trim();
 if(!ip||ip.length>64)return null;
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode("mia-public:"+ip));
 const hex=[...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,"0")).join("");
 return {id:"anon:"+hex.slice(0,32),anonymous:true};
}
export async function readChatInput(request){
 if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type")||""))throw Error("input");
 if(request.headers.get("Origin")!==new URL(request.url).origin)throw Error("origin");
 const reader=request.body?.getReader();if(!reader)throw Error("input");
 const decoder=new TextDecoder("utf-8",{fatal:true});let size=0,text="";
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>32768)throw Error("input");text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 let data; try{data=JSON.parse(text);}catch{throw Error("input");}
 if(!data||typeof data!=="object"||Array.isArray(data)||Object.keys(data).some(k=>!["question","language","task","consent","history"].includes(k)))throw Error("input");
 if(typeof data.question!=="string"||!data.question.trim()||data.question.length>4000||!["vi","en"].includes(data.language)||!Number.isInteger(data.task)||data.task<0||data.task>4)throw Error("input");
 if(data.consent!==undefined&&typeof data.consent!=="boolean")throw Error("input");
 const history=data.history??[];
 if(!Array.isArray(history)||history.length>6)throw Error("input");
 let historyChars=0;
 for(const turn of history){
  if(!turn||typeof turn!=="object"||Array.isArray(turn)||Object.keys(turn).some(k=>!["q","a"].includes(k)))throw Error("input");
  if(typeof turn.q!=="string"||typeof turn.a!=="string"||!turn.q.trim()||!turn.a.trim()||turn.q.length>600||turn.a.length>1200)throw Error("input");
  historyChars+=turn.q.length+turn.a.length;
 }
 if(historyChars>8000)throw Error("input");
 return {question:data.question.trim(),language:data.language,task:data.task,consent:data.consent===true,history:history.map(x=>({q:x.q.trim(),a:x.a.trim()}))};
}
