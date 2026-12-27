import { useEffect,useState } from "react";
import { ArrowLeft,FileText,Search,Copy,Download,Trash2 } from "lucide-react";
import { readArtifacts,removeArtifact,type Artifact } from "./artifacts";
import "./artifact-center.css";
export function ArtifactCenter({en}:{en:boolean}){
 const t=(vi:string,english:string)=>en?english:vi;
 const [items,setItems]=useState<Artifact[]>([]);
 const [selected,setSelected]=useState("");
 const [query,setQuery]=useState("");
 const [notice,setNotice]=useState("");
 const [ready,setReady]=useState(false);
 useEffect(()=>{try{setItems(readArtifacts());setReady(true)}catch{setNotice(t("Không đọc được thư viện trong tab.","Could not read the tab library."))}},[en]);
 const filtered=items.filter(x=>(x.title+" "+x.body).toLowerCase().includes(query.toLowerCase()));
 const active=filtered.find(x=>x.id===selected);
 async function copy(x:Artifact){try{await navigator.clipboard.writeText(x.body);setNotice(t("Đã sao chép.","Copied."))}catch{setNotice(t("Hãy chọn và sao chép văn bản.","Select the text and copy manually."))}}
 function download(x:Artifact){const u=URL.createObjectURL(new Blob([x.body],{type:"text/plain;charset=utf-8"}));const a=document.createElement("a");a.href=u;a.download="MIA-"+x.id.replace(/[^a-zA-Z0-9-]/g,"").slice(0,50)+".txt";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
 function remove(x:Artifact){if(!confirm(t("Xóa sản phẩm này trong tab?","Delete this artifact from the tab?")))return;try{setItems(removeArtifact(x.id));setSelected("");setNotice(t("Đã xóa.","Deleted."))}catch{setNotice(t("Không thể xóa.","Could not delete."))}}
 return <section className="artifactCenter"><aside className="artifactNav"><a href={en?"/en/":"/"} className="artifactBrand"><img src="/brand/mia-logo.webp" width="46" height="46" alt=""/><strong>MIA</strong></a><a href={en?"/en/chat/":"/chat/"}><ArrowLeft size={18}/>{t("Về Chat","Back to Chat")}</a><a href={en?"/en/tasks/":"/tasks/"}>Task Center</a><a href={en?"/en/missions/":"/missions/"}>Mission Registry</a><a href={en?"/artifacts/":"/en/artifacts/"}>{en?"Tiếng Việt":"English"}</a></aside><div className="artifactMain"><small>MIA CREATION WORKSPACE</small><h1>{t("Thư viện sản phẩm","Artifacts")}</h1><p>{t("Lưu bản nháp từ Chat bằng thao tác chủ động. Dữ liệu chỉ ở tab này, không đồng bộ cloud. Không lưu nội dung riêng tư hoặc bí mật.","Explicitly save drafts from Chat. Data stays in this tab, with no cloud sync. Avoid private or secret content.")}</p><label className="artifactSearch"><Search size={18}/><input aria-label={t("Tìm sản phẩm","Search artifacts")} placeholder={t("Tìm sản phẩm…","Search artifacts…")} value={query} onChange={e=>setQuery(e.target.value)}/></label><div role="status">{notice}</div><div className="artifactSplit"><div className="artifactList"><p>{ready?filtered.length+" / "+items.length:t("Chưa đọc được dữ liệu","Data unavailable")}</p>{filtered.map(x=><button key={x.id} type="button" aria-pressed={x.id===selected} onClick={()=>setSelected(x.id)}><FileText size={18}/><span>{x.title}</span></button>)}{ready&&!filtered.length&&<p>{t("Chưa có sản phẩm phù hợp.","No matching artifacts.")}</p>}</div><div className="artifactPreview">{active?<><h2>{active.title}</h2><small>{t("Bản nháp · Chưa được nghiệm thu","Draft · Not reviewed")}</small><div className="artifactActions"><button onClick={()=>void copy(active)}><Copy size={16}/>{t("Sao chép","Copy")}</button><button onClick={()=>download(active)}><Download size={16}/>{t("Tải TXT","Download TXT")}</button><button onClick={()=>remove(active)}><Trash2 size={16}/>{t("Xóa","Delete")}</button></div><pre>{active.body}</pre></>:<p>{t("Chọn sản phẩm để xem nội dung.","Select an artifact to preview.")}</p>}</div></div></div></section>
}
