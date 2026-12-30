import { useRef, useState } from "react";
import { ArrowLeft, BookOpen, Search, Target, ShieldCheck } from "lucide-react";
import { missionGroups } from "./missionRegistry";
import "./mission-center.css";
export function MissionCenter({en}:{en:boolean}) {
 const t=(vi:string,eng:string)=>en?eng:vi;
 const [query,setQuery]=useState("");
 const [group,setGroup]=useState(0);
 const [selected,setSelected]=useState<number|null>(null);
 const [showGroups,setShowGroups]=useState(false);
 const mainRef=useRef<HTMLDivElement>(null);
 const activeGroup=missionGroups.find(g=>g.id===group);
 function chooseGroup(id:number){setGroup(id);setQuery("");setSelected(null);setShowGroups(false);if(mainRef.current)mainRef.current.scrollTop=0;}
 const normalize=(s:string)=>s.normalize("NFD").replace(/\p{M}/gu,"").replace(/đ/g,"d").toLowerCase();
 const q=normalize(query.trim());
 const total=missionGroups.reduce((n,g)=>n+g.missions.length,0);
 const rows=missionGroups.flatMap(g=>g.missions.map(m=>({...m,group:g}))).filter(m=>(!group||m.group.id===group)&&normalize([String(m.id),m.name,m.goal,m.output,m.goalEn,m.outputEn,m.group.name,m.group.vi].join(" ")).includes(q));
 return <section className="missionCenter">
 <aside className="missionNav" aria-label={t("Nhóm chiến lược","Strategic groups")}>
 <a className="missionBrand" href={en?"/en/":"/"}><img src="/brand/mia-logo.webp" alt="" width="46" height="46"/><strong>MIA</strong></a>
 <a className="missionBack" href={en?"/en/":"/"}><ArrowLeft size={18}/>{t("Về Workspace","Back to workspace")}</a>
 <button type="button" className="missionGroupToggle" aria-expanded={showGroups} onClick={()=>setShowGroups(!showGroups)}>{t("Nhóm chiến lược","Strategic groups")} {showGroups?"−":"+"}</button><div className={"missionGroupList"+(showGroups?" isOpen":"")}><p>{t("NHÓM CHIẾN LƯỢC","STRATEGIC GROUPS")}</p>
 <button type="button" aria-pressed={group===0} onClick={()=>chooseGroup(0)}>{t("Tất cả nhiệm vụ","All missions")} <span>{total}</span></button>
 {missionGroups.map(g=><button type="button" key={g.id} aria-pressed={group===g.id} onClick={()=>chooseGroup(g.id)}>{String(g.id).padStart(2,"0")} · {en?g.name:g.vi}<span>{g.missions.length}</span></button>)}
 </div><a className="missionBack" href={en?"/missions/":"/en/missions/"}>{en?"Tiếng Việt":"English"}</a>
 </aside>
 <div className="missionPane" ref={mainRef} tabIndex={0} role="region" aria-label={t("Danh sách nhiệm vụ","Mission list")}><div className="missionMain">
 <div className="missionEyebrow">FUN GLOBAL LIGHT AGENTS NETWORK · FUNDING 2027</div>
 <h1>{activeGroup?(en?activeGroup.name:activeGroup.vi):t("Danh mục nhiệm vụ","Mission Registry")}</h1>
 <p>{activeGroup?t(`${activeGroup.missions.length} nhiệm vụ trong nhóm`,` ${activeGroup.missions.length} missions in this group`):t(`Một MIA Central · ${missionGroups.length} nhóm chiến lược · ${total} loại nhiệm vụ`,`One MIA Central · ${missionGroups.length} strategic groups · ${total} mission types`)}</p>
 {!group&&<><div className="missionRole"><Target size={21}/><div><strong>GLOBAL USER CONNECTOR</strong><p>{t("Vai trò chính của MIA · Kết nối, chăm sóc và phụng sự","MIA’s primary role · Connection, care and service")}</p></div></div>
 <div className="missionRole"><Target size={21}/><div><strong>RESOURCE DEVELOPMENT 2027</strong><p>{t("Nghiên cứu nguồn lực và đối tác · Nhiệm vụ bổ sung, chưa kích hoạt thực thi","Resource and partnership research · Additional planning missions, execution not enabled")}</p><a href="/funding-mission-2027.vi.md" download>{t("Tải tài liệu gốc tiếng Việt","Download original Vietnamese document")}</a></div></div></>}{group===9&&<a className="missionBack" href="/funding-mission-2027.vi.md" download>{t("Tải tài liệu gốc tiếng Việt","Download original Vietnamese document")}</a>}<div className="missionNotice"><ShieldCheck size={20}/>{t("Danh mục định hướng chỉ đọc. Chưa cấp quyền thực thi, liên hệ người dùng, kết nối API hoặc chuyển quà.","Read-only planning catalogue. No execution, outreach, API access or gift transfer is enabled.")}</div>
 <label className="missionSearch"><Search size={18}/><input value={query} onChange={e=>{setQuery(e.target.value);setSelected(null)}} placeholder={t("Tìm theo tên, mã, mục tiêu…","Search by name, ID or goal…")} aria-label={t("Tìm nhiệm vụ","Search missions")}/></label>
 <p role="status" className="missionCount">{rows.length} / {activeGroup?.missions.length??total} {t("nhiệm vụ","missions")}</p>
 <div className="missionRows">{rows.map(m=><article key={m.id} className="missionRow"><button type="button" aria-expanded={selected===m.id} onClick={()=>setSelected(selected===m.id?null:m.id)}><span className="missionNumber">{String(m.id).padStart(2,"0")}</span><span><strong>{m.name}</strong><small>{en?m.group.name:m.group.vi}</small></span><span className="missionState">{t("Định hướng","Planned")}</span></button>{selected===m.id&&<div className="missionDetails"><p><strong>{t("Mục tiêu","Goal")}</strong> {en?m.goalEn:m.goal}</p><p><strong>{t("Đầu ra dự kiến","Expected output")}</strong> {en?m.outputEn:m.output}</p><p>{t("Điều kiện: cần công cụ, quyền hạn và tiêu chí nghiệm thu trước khi thực thi.","Requires tools, authorization and acceptance criteria before execution.")}</p><a className="missionBack" href={(en?"/en/tasks/":"/tasks/")+"?mission="+m.id}>{t("Chuẩn bị phiếu nhiệm vụ","Prepare task brief")} →</a></div>}</article>)}</div>
 {!rows.length&&<p>{t("Không tìm thấy nhiệm vụ phù hợp.","No matching missions.")}</p>}
 <a className="missionBack" href={en?"/en/master-plan/":"/master-plan/"}><BookOpen size={18}/>MIA Master Plan</a>
 </div></div></section>
}
