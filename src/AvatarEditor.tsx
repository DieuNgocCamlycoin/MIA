import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
const bucket = "mia-avatars";
export function AvatarEditor({client,uid,en,name}:{client:SupabaseClient;uid:string;en:boolean;name:string}) {
 const [url,setUrl]=useState("");
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const [revision,refresh]=useState(0);
 const path=uid+"/avatar.webp";
 useEffect(()=>{
  let active=true;let objectUrl="";
  setUrl("");
  void client.storage.from(bucket).download(path).then(({data,error})=>{
   if(active && data && !error && ["image/webp","image/jpeg","image/png"].includes(data.type)){
    objectUrl=URL.createObjectURL(data);setUrl(objectUrl);
   }
  }).catch(()=>{});
  return ()=>{active=false;if(objectUrl)URL.revokeObjectURL(objectUrl);};
 },[client,path,revision]);
 const t=(vi:string,english:string)=>en?english:vi;
 async function upload(file:File){
  if(busy)return;
  if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>8*1024*1024){setNotice(t("Chọn ảnh JPG, PNG hoặc WebP dưới 8 MB.","Choose JPG, PNG or WebP under 8 MB."));return;}
  setBusy(true);setNotice("");
  let bitmap:ImageBitmap|undefined;
  try{
   bitmap=await createImageBitmap(file);
   const edge=Math.min(bitmap.width,bitmap.height);
   if(!edge)throw Error();
   const canvas=document.createElement("canvas");canvas.width=512;canvas.height=512;
   const ctx=canvas.getContext("2d");if(!ctx)throw Error();
   ctx.drawImage(bitmap,(bitmap.width-edge)/2,(bitmap.height-edge)/2,edge,edge,0,0,512,512);
   const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/webp",0.85));
   if(!blob||blob.type!=="image/webp")throw Error();
   const {error}=await client.storage.from(bucket).upload(path,blob,{upsert:true,contentType:"image/webp",cacheControl:"0"});
   if(error)throw error;
   refresh(v=>v+1);setNotice(t("Đã lưu ảnh đại diện.","Avatar saved."));
  }catch{setNotice(t("Chưa thể lưu ảnh. Vui lòng thử lại hoặc liên hệ quản trị MIA.","Avatar could not be saved. Retry or contact MIA support."));}
  finally{bitmap?.close();setBusy(false);}
 }
 async function remove(){
  if(busy||!confirm(t("Xóa ảnh đại diện của bạn?","Remove your avatar?")))return;
  setBusy(true);setNotice("");
  try{const {error}=await client.storage.from(bucket).remove([path]);if(error)throw error;refresh(v=>v+1);setNotice(t("Đã xóa ảnh đại diện.","Avatar removed."));}
  catch{setNotice(t("Chưa thể xóa ảnh.","Could not remove avatar."));}finally{setBusy(false);}
 }
 return <section className="memberAvatar" aria-label={t("Ảnh đại diện","Avatar")}>
  <div className="memberAvatarPicture">{url?<img src={url} alt={t("Ảnh đại diện của bạn","Your avatar")}/>:<span aria-hidden="true">{Array.from(name.trim())[0]?.toUpperCase()||"✦"}</span>}</div>
  <label>{t("Chọn ảnh đại diện","Choose avatar")}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value="";if(file)void upload(file);}}/></label>
  {url&&<button type="button" disabled={busy} onClick={()=>void remove()}>{t("Xóa ảnh","Remove photo")}</button>}
  <small>{t("Ảnh riêng tư, chỉ tài khoản của bạn được truy cập.","Private photo, accessible only by your account.")}</small>
  <p aria-live="polite">{notice}</p>
 </section>;
}
