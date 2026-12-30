import {lookup,normalize,type KnowledgeReader} from "../../src/knowledge";
import {wantsSources} from "../../src/source-intent";
import {messages} from "../../governance/context";
type AssetBinding={fetch(request:Request):Promise<Response>};
export function assetReader(assets:AssetBinding):KnowledgeReader {
 return async <T>(file:string):Promise<T>=>{
  if(!/^(?:catalog|urantia-(?:vi|en)(?:-refs)?|(?:terms-)?[a-f0-9]{64})$/.test(file))throw Error("invalid index path");
  const response=await assets.fetch(new Request("https://mia.invalid/knowledge/"+file+".json"));
  if(!response.ok)throw Error("knowledge unavailable");
  const declared=Number(response.headers.get("content-length"));
  if(Number.isFinite(declared)&&declared>16000000)throw Error("index too large");
  const raw=await response.text();
  if(raw.length>16000000)throw Error("index too large");
  const parsed:unknown=JSON.parse(raw);
  if(!parsed||typeof parsed!=="object")throw Error("knowledge unavailable");
  return parsed as T;
 };
}
export async function prepareGroundedChat(assets:AssetBinding,input:{question:string;language:"vi"|"en";task:number;history?:{q:string;a:string}[]}){
 if(!input.question.trim()||input.question.length>4000||!["vi","en"].includes(input.language)||!Number.isInteger(input.task)||input.task<0||input.task>4)throw Error("input");
 const en=input.language==="en";
 const book=/\burantia\b|\bpaper \d+|\b\d{1,3}:\d+\.\d+\b/.test(normalize(input.question))||/\b\d{1,3}:\d+\.\d+\b/.test(input.question);
 // Source audit 2026-12-30: Master Điều 11 requires verifiable citations
 // for Urantia research, not ordinary chat. Bé Ngọc chốt sources only on
 // request, so ordinary chat neither retrieves nor attaches references.
 const needsSources=wantsSources(input.question,input.task);
 let refs:Awaited<ReturnType<typeof lookup>>=[];
 try{if(needsSources)refs=(await lookup(input.question,en,book,assetReader(assets))).slice(0,2)}
 catch(error){
  // A same-origin knowledge fetch hiccup (404/HTML fallback/timeout on the
  // Preview origin) must not kill an ordinary greeting: general chat
  // answers from MIA/Angel knowledge with no references. Book/research
  // questions still fail closed as insufficient evidence.
  if(book||input.task===1)throw Error("insufficient evidence");
  refs=[];
 }
 if((book||input.task===1)&&!refs.length)throw Error("insufficient evidence");
 return {messages:messages(en,book?"Urantia":"General",input.task,input.question,refs,"",input.history??[]),references:refs};
}
