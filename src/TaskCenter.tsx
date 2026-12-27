import { useState, type FormEvent } from "react";
import "./task-center.css";
import { sensitive } from "./privacy";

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
	const choices = [
		["research", t("Nghiên cứu", "Research"), "MIA RESEARCH"],
		["writing", t("Viết nội dung", "Writing"), "MIA WRITER"],
		["planning", t("Lập kế hoạch", "Planning"), "MIA PLANNER"],
		["learning", t("Học tập", "Learning"), "MIA TEACHER"],
	];
	function prepare(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!goal.trim() || !output.trim()) return;
		if (sensitive(goal) || sensitive(output)) { setNotice(t("Không nhập mật khẩu hoặc khóa bí mật.", "Do not enter passwords or secret keys.")); return; }
		const role = choices.find((choice) => choice[0] === kind)?.[2] ?? "MIA CENTRAL";
		setPlan([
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
	return (
		<section className="mia-task-workspace">
			<aside className="mia-task-nav" aria-label={t("Không gian làm việc", "Workspace")}>
				<a href={en?"/en/":"/"} className="taskBrand"><img src="/brand/mia-logo.webp" width="44" height="44" alt=""/><strong>MIA</strong></a><h2>MIA WORKSPACE</h2>
				<a href={url("tasks")} aria-current="page">{t("Giao nhiệm vụ", "New task")}</a>
				<a href={url("chat")}>{t("Trò chuyện", "Chat")}</a>
				<a href={url("missions")}>Mission Registry</a>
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
					<label>{t("Mục tiêu nhiệm vụ", "Task goal")}
						<textarea required maxLength={4000} rows={5} value={goal} onChange={(e) => { setGoal(e.target.value); setPlan(""); }} />
					</label>
					<label>{t("Loại nhiệm vụ", "Task type")}
						<select value={kind} onChange={(e) => { setKind(e.target.value); setPlan(""); }}>
							{choices.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
						</select>
					</label>
					<label>{t("Sản phẩm mong muốn", "Expected deliverable")}
						<input required maxLength={500} value={output} onChange={(e) => { setOutput(e.target.value); setPlan(""); }} />
					</label>
					<p role="status">{!plan && notice}</p><button type="submit" className="btn primary">{t("Tạo phiếu nhiệm vụ", "Create task brief")}</button>
				</form>
				{plan && <section aria-label={t("Phiếu nhiệm vụ", "Task brief")}>
					<h3>{t("Kế hoạch mẫu — chưa thực thi", "Template plan — not executed")}</h3>
					<pre>{plan}</pre>
					<button type="button" className="btn secondary" onClick={copy}>{t("Sao chép phiếu", "Copy brief")}</button>
					<a className="btn primary" href={url("chat")}>{t("Mở Chat và dán phiếu", "Open Chat and paste brief")}</a>
					<p role="status">{notice}</p>
				</section>}
				<p>{t("Phiếu chỉ tồn tại trong trang hiện tại; chưa lưu cloud, chưa chạy nền, chưa gọi công cụ ngoài.", "The brief exists only on this page; no cloud storage, background execution or external tools yet.")}</p>
			</div>
			<aside className="mia-task-roles">
				<h2>{t("Bản đồ năng lực", "Capability map")}</h2>
				<p>{t("Vai trò định hướng, chưa phải các agent độc lập.", "Planned roles, not independent running agents.")}</p>
				{roles.map(([name, vi, english]) => <div className="mia-task-role" key={name}><strong>{name}</strong><span>{t(vi, english)}</span></div>)}
			</aside>
		</section>
	);
}
