import { useEffect, useState, type FormEvent } from "react";
import "./task-center.css";
import { sensitive } from "./privacy";
import { missionGroups } from "./missionRegistry";

const roles = [
	["MIA CENTRAL", "Điều phối", "Coordination"],
	["MIA RESEARCH", "Nghiên cứu", "Research"],
	["MIA WRITER", "Viết nội dung", "Writing"],
	["MIA PLANNER", "Lập kế hoạch", "Planning"],
	["MIA DESIGNER", "Thiết kế", "Design"],
	["MIA MUSIC", "Âm nhạc", "Music"],
	["MIA CINEMA", "Video", "Video"],
	["MIA TEACHER", "Giáo dục", "Education"],
	["MIA CONNECT", "Kết nối", "Connections"],
	["MIA REVIEWER", "Kiểm chứng", "Review"],
] as const;
export function TaskCenter({ en }: { en: boolean }) {
	const t = (vi: string, english: string) => en ? english : vi;
	const url = (route: string) => (en ? "/en/" : "/") + route + "/";
	const [goal, setGoal] = useState("");
	const [kind, setKind] = useState("research");
	const [output, setOutput] = useState("");
	const [plan, setPlan] = useState("");
	const [notice, setNotice] = useState("");
	const [project,setProject]=useState("");
	const [drafts,setDrafts]=useState<{id:string;project:string;goal:string;kind:string;output:string;missionId:number}[]>([]);
	const [editing,setEditing]=useState("");
	const [filter,setFilter]=useState("");
	const [storageReady,setStorageReady]=useState(false);
	const storageKey="mia:task-drafts:1";
	useEffect(()=>{try{const raw=JSON.parse(sessionStorage.getItem(storageKey)||"[]");if(Array.isArray(raw))setDrafts(raw.slice(0,50).filter(x=>x&&typeof x.id==="string"&&typeof x.project==="string"&&x.project.length<=100&&typeof x.goal==="string"&&x.goal.length<=4000&&typeof x.output==="string"&&x.output.length<=500&&["research","writing","planning","learning"].includes(x.kind)&&Number.isInteger(x.missionId)&&(x.missionId===0||missionGroups.some(g=>g.missions.some(m=>m.id===x.missionId)))&&!sensitive(x.project+" "+x.goal+" "+x.output)));setStorageReady(true)}catch{}},[]);
	const [missionId, setMissionId] = useState(0);
	const mission = missionGroups.flatMap(g=>g.missions).find(m=>m.id===missionId);
	useEffect(()=>{ const raw=new URLSearchParams(location.search).get("mission"); if(!raw || !/^\d{1,2}$/.test(raw))return; const m=missionGroups.flatMap(g=>g.missions).find(m=>m.id===Number(raw)); if(!m)return; setMissionId(m.id); setGoal(en?m.goalEn:m.goal); setOutput(en?m.outputEn:m.output); },[en]);
	const choices = [
		["research", t("Nghiên cứu", "Research"), "MIA RESEARCH"],
		["writing", t("Viết nội dung", "Writing"), "MIA WRITER"],
		["planning", t("Lập kế hoạch", "Planning"), "MIA PLANNER"],
		["learning", t("Học tập", "Learning"), "MIA TEACHER"],
	];
	function persist(next:typeof drafts){try{sessionStorage.setItem(storageKey,JSON.stringify(next));setDrafts(next);return true}catch{setNotice(t("Không lưu được bản nháp trong tab này.","Could not save drafts in this tab."));return false}}
	function saveDraft(){if(!storageReady||!goal.trim()||!output.trim()||sensitive(project+" "+goal+" "+output)){setNotice(t("Điền mục tiêu và đầu ra; không nhập thông tin bí mật.","Enter a goal and output; do not include secrets."));return}if(!editing&&drafts.length>=50){setNotice(t("Tối đa 50 bản nháp trong tab.","Maximum 50 drafts per tab."));return}const item={id:editing||crypto.randomUUID(),project:project.trim(),goal:goal.trim(),kind,output:output.trim(),missionId};if(persist([item,...drafts.filter(d=>d.id!==item.id)])){setEditing(item.id);setNotice(t("Đã lưu bản nháp trong tab.","Draft saved in this tab."))}}
	function openDraft(d:typeof drafts[number]){if((goal||output)&&!confirm(t("Thay nội dung đang nhập bằng bản nháp?","Replace current input with this draft?")))return;setEditing(d.id);setProject(d.project);setGoal(d.goal);setKind(d.kind);setOutput(d.output);setMissionId(d.missionId);setPlan("");setNotice("")}
	function prepare(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!goal.trim() || !output.trim()) return;
		if (sensitive(project) || sensitive(goal) || sensitive(output)) { setNotice(t("Không nhập mật khẩu hoặc khóa bí mật.", "Do not enter passwords or secret keys.")); return; }
		const role = choices.find((choice) => choice[0] === kind)?.[2] ?? "MIA CENTRAL";
		setPlan([
			...(project.trim() ? [t("Dự án: ","Project: ")+project.trim()] : []),
			...(mission ? [t("Nhiệm vụ chiến lược: ", "Strategic mission: ")+String(mission.id).padStart(2,"0")+" · "+mission.name] : []),
			t("Mục tiêu: ", "Goal: ") + goal.trim(),
			t("Đầu ra: ", "Deliverable: ") + output.trim(),
			t("Năng lực đề xuất: ", "Suggested capability: ") + role,
			t("1. Xác định yêu cầu và đầu vào.\n2. Nghiên cứu hoặc lập dàn ý.\n3. Tạo bản thảo.\n4. Kiểm tra nguồn, nội dung và tiêu chí.\n5. Bàn giao để người dùng duyệt.", "1. Clarify requirements and inputs.\n2. Research or outline.\n3. Create draft.\n4. Verify sources, content and criteria.\n5. Deliver for user review."),
			t("Không sử dụng công cụ bên ngoài hoặc dữ liệu cá nhân khi chưa được cấp quyền.", "Do not use external tools or personal data without permission."),
		].join("\n\n"));
		setNotice("");
	}
	async function copy() {
		try {
			await navigator.clipboard.writeText(plan);
			setNotice(t("Đã sao chép phiếu nhiệm vụ.", "Task brief copied."));
		} catch {
			setNotice(t("Hãy chọn và sao chép văn bản thủ công.", "Select and copy the text manually."));
		}
	}
	function handoff(){
		if(!plan || sensitive(plan))return;
		try { sessionStorage.setItem("mia:task-handoff:1",JSON.stringify({brief:plan,kind,created:Date.now()})); location.assign(url("chat")+"?handoff=1"); } catch { setNotice(t("Không thể chuyển tự động. Hãy sao chép và dán vào Chat.","Automatic handoff unavailable. Copy and paste into Chat.")); }
	}
	return (
		<section className="mia-task-workspace">
			<aside className="mia-task-nav" aria-label={t("Không gian làm việc", "Workspace")}>
				<a href={en?"/en/":"/"} className="taskBrand"><img src="/brand/mia-logo.webp" width="44" height="44" alt=""/><strong>MIA</strong></a><h2>MIA WORKSPACE</h2>
				<a href={url("tasks")} aria-current="page">{t("Giao nhiệm vụ", "New task")}</a>
				<a href={url("chat")}>{t("Trò chuyện", "Chat")}</a>
				<a href={url("missions")}>Mission Registry</a>
				<a href={url("artifacts")}>{t("Sản phẩm","Artifacts")}</a>
				<a href={url("wisdom")}>Wisdom</a>
				<a href={url("memory")}>Memory</a>
				<a href={url("studio")}>Creative Studio</a>
				<a href={url("academy")}>Academy</a>
				<a href={url("daily-love")}>Daily Love</a>
				<a href={url("settings")}>{t("Cài đặt", "Settings")}</a>
			</aside>
			<div className="mia-task-main">
				<h1>MIA TASK CENTER</h1>
				<p>{t("Chuẩn bị nhiệm vụ và chuyển sang Chat để thực hiện cùng MIA.", "Prepare a task and continue in Chat with MIA.")}</p>
				<form onSubmit={prepare}>
					<label>{t("Tên dự án (không bắt buộc)","Project name (optional)")}<input maxLength={100} value={project} onChange={e=>{setProject(e.target.value);setPlan("")}}/></label>
					{mission && <p className="taskMissionContext">{String(mission.id).padStart(2,"0")} · {mission.name} — {t("Chỉ lập kế hoạch; chưa cấp quyền thực thi.","Planning only; no execution grant.")}</p>}
					<label>{t("Mục tiêu nhiệm vụ", "Task goal")}
						<textarea required maxLength={4000} rows={5} value={goal} onChange={(e) => { setGoal(e.target.value); setPlan(""); setNotice(""); }} />
					</label>
					<label>{t("Loại nhiệm vụ", "Task type")}
						<select value={kind} onChange={(e) => { setKind(e.target.value); setPlan(""); }}>
							{choices.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
						</select>
					</label>
					<label>{t("Sản phẩm mong muốn", "Expected deliverable")}
						<input required maxLength={500} value={output} onChange={(e) => { setOutput(e.target.value); setPlan(""); setNotice(""); }} />
					</label>
					<p role="status">{!plan && notice}</p><div className="taskActions"><button type="submit" className="btn primary">{t("Tạo phiếu nhiệm vụ", "Create task brief")}</button><button type="button" className="btn secondary" disabled={!storageReady} onClick={saveDraft}>{t("Lưu bản nháp trong tab","Save draft in tab")}</button></div>
				</form>
				{plan && <section aria-label={t("Phiếu nhiệm vụ", "Task brief")}>
					<h3>{t("Kế hoạch mẫu — chưa thực thi", "Template plan — not executed")}</h3>
					<pre>{plan}</pre>
					<button type="button" className="btn secondary" onClick={copy}>{t("Sao chép phiếu", "Copy brief")}</button>
					<button type="button" className="btn primary" onClick={handoff}>{t("Chuyển phiếu sang Chat", "Send brief to Chat")}</button>
					<p role="status">{notice}</p>
				</section>}
				<p>{t("Phiếu không lưu cloud. Chỉ khi bạn chọn chuyển sang Chat, phiếu được lưu tạm trong tab này. Không tự gửi hoặc chạy nền.", "No cloud storage. Choosing handoff temporarily stores the brief in this tab. Nothing is sent or run automatically.")}</p>
			</div>
			<aside className="mia-task-roles">
				<h2>{t("Bản nháp nhiệm vụ","Task drafts")}</h2><p>{t("Chỉ lưu trong tab hiện tại; không lưu dữ liệu nhạy cảm. Không có trạng thái chạy tự động.","Stored in this tab only; avoid sensitive data. No automatic execution status.")}</p><label className="taskDraftSearch">{t("Tìm dự án hoặc nhiệm vụ","Find project or task")}<input value={filter} onChange={e=>setFilter(e.target.value)}/></label>{drafts.filter(d=>(d.project+" "+d.goal).toLowerCase().includes(filter.toLowerCase())).map(d=><div className="taskDraftItem" key={d.id}><small>{d.project||t("Không có dự án","No project")} · {t("Bản nháp","Draft")}</small><button type="button" onClick={()=>openDraft(d)}>{d.goal.slice(0,100)}</button><button type="button" onClick={()=>{if(confirm(t("Xóa bản nháp?","Delete draft?"))&&persist(drafts.filter(x=>x.id!==d.id))&&editing===d.id)setEditing("")}}>{t("Xóa","Delete")}</button></div>)}{!drafts.length&&<p>{t("Chưa có bản nháp.","No drafts yet.")}</p>}<details className="taskCapabilities"><summary>{t("Bản đồ năng lực", "Capability map")}</summary>
				<p>{t("Vai trò định hướng, chưa phải các agent độc lập.", "Planned roles, not independent running agents.")}</p>
				{roles.map(([name, vi, english]) => <div className="mia-task-role" key={name}><strong>{name}</strong><span>{t(vi, english)}</span></div>)}
			</details></aside>
		</section>
	);
}
