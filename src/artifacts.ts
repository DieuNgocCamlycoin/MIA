import { sensitive } from "./privacy";
export type Artifact={id:string;title:string;body:string;created:number};
const key="mia:artifacts:1";
export function readArtifacts():Artifact[]{
 const raw:unknown=JSON.parse(sessionStorage.getItem(key)||"[]");
 if(!Array.isArray(raw))throw Error("Invalid storage");
 return raw.slice(0,50).filter((x):x is Artifact=>!!x&&typeof x.id==="string"&&typeof x.title==="string"&&x.title.length<=120&&typeof x.body==="string"&&x.body.length<=20000&&typeof x.created==="number"&&Number.isFinite(x.created)&&!sensitive(x.title+" "+x.body));
}
export function saveArtifact(title:string,body:string){
 if(!body.trim()||body.length>20000||sensitive(title+" "+body))throw Error("Invalid artifact");
 const items=readArtifacts(); const name=title.trim().slice(0,120)||"MIA draft";
 if(items.some(x=>x.title===name&&x.body===body))return false;
 if(items.length>=50)throw Error("Library full");
 sessionStorage.setItem(key,JSON.stringify([{id:crypto.randomUUID(),title:name,body,created:Date.now()},...items]));return true;
}
export function removeArtifact(id:string){const items=readArtifacts().filter(x=>x.id!==id);sessionStorage.setItem(key,JSON.stringify(items));return items}
