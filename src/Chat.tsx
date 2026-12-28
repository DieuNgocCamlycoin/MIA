import {readIntelligenceStatus,type IntelligenceStatus} from "./intelligence-status";
import { saveArtifact } from "./artifacts";
import { sensitive } from "./privacy";
import { Sources } from "./Foundation";
import { cloud, cloudChat, cloudAccessToken, published, memories, watchUser } from "./Cloud";
import { requestCloudAnswer } from "./cloud-chat";
import { messages } from "../governance/context";
import { jobs, contextWindow } from "../governance/local";
import { useEffect, useRef, useState } from "react";
import {
	ArrowUp,
	BookOpen,
	Copy,
	Download,
	Heart,
	History,
	Search,
	Menu,
	MessageCircle,
	ListChecks,
	Brain,
	Palette,
	GraduationCap,
	ShieldCheck,
	Globe,
	UserRound,
	FolderOpen,
	Network,
	Settings,
	X,
	Plus,
	Save,
	Square,
	Sun,
	Trash2,
	PenLine,
	Sparkles,
	RotateCcw,
} from "lucide-react";
import Markdown from "react-markdown";
import type { MLCEngine } from "@mlc-ai/web-llm";
import { content } from "./data";
import { lookup, normalize, type Citation } from "./knowledge";
import "./chat.css";

type Turn = {
	personal?: boolean;
	deliverable?: number;
	refs?: Citation[];
	jobId?: number;
	started?: number;
	result?: "done" | "failed" | "blocked" | "stopped" | "working";
	q: string;
	a: string;
	source?: string;
	tokens?: number;
};
type Thread = { id: string; name: string; turns: Turn[]; ownerId?: string };
const prefix = "mia:chat:1:";
const blank = (): Thread => ({ id: "", name: "", turns: [] });
const model = "Qwen2.5-1.5B-Instruct-q4f32_1-MLC";

function guide(text: string, en: boolean): Turn | undefined {
	const { t, about, vision, missions, values, pillars } = content(en);
	const q = text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
	const answer = (a: string, source?: string) => ({ q: text, a, source });
	const list = (items: string[]) => items.map((x) => `- ${x}`).join("\n");
	if (/nguyen tac|gia tri|principles|values/.test(q))
		return answer(
			`${t("Tám giá trị LOVEHUB", "Eight LOVEHUB values")}\n\n${list(values)}`,
			"constitution",
		);
	if (/su menh|tam nhin|mission|vision/.test(q))
		return answer(`${vision}\n\n${list(missions)}`, "mission");
	if (/tru cot|tuyen ngon|manifesto|pillars/.test(q))
		return answer(list(pillars), "manifesto");
	if (/biet on|gratitude|grateful/.test(q))
		return answer(
			t(
				"**Một phút biết ơn**\n\nNhớ lại một việc nhỏ hôm nay đã giúp bạn thấy dễ chịu hơn. Ai đã góp phần vào khoảnh khắc đó?\n\nThử viết một câu theo mẫu “Cảm ơn … vì … Điều đó đã giúp mình …”",
				"**One minute of gratitude**\n\nRecall a small moment that made today easier. Who helped make it happen?\n\nTry writing “Thank you for … It helped me …”",
			),
		);
	if (
		/mia la ai|who is mia|what is mia|gioi thieu|xin chao|^hello|^mia\??$/.test(
			q,
		)
	)
		return answer(about, "about");
	return undefined;
}

export function Chat({ en }: { en: boolean }) {
	const { t, labels } = content(en);
	const [thread, set] = useState<Thread>(blank);
	const [saved, saveList] = useState<Thread[]>([]);
	const [open, toggle] = useState(false);
	const [archiveQuery, setArchiveQuery] = useState("");
	const [railExpanded, setRailExpanded] = useState(true);
	const [sections, setSections] = useState({ wisdom: true, ecosystem: false, system: false });
	const [mobile, setMobile] = useState(false);
	useEffect(() => { const media = window.matchMedia("(max-width: 900px)"); const sync = () => { setMobile(media.matches); setRailExpanded(!media.matches); }; sync(); media.addEventListener("change", sync); return () => media.removeEventListener("change", sync); }, []);
	const [panel, setPanel] = useState<"history" | "tasks" | "sources" | "outputs" | "capabilities">("history");
	const [toolsOpen, setToolsOpen] = useState(false);
	const [localeQuery, setLocaleQuery] = useState("");
	useEffect(() => { const current = new URLSearchParams(location.search); const safe = new URLSearchParams(); for (const key of ["book", "ref"]) { const value = current.get(key); if (value && (key === "book" ? /^(vi|en)$/.test(value) : /^\d{1,3}:\d+\.\d+$/.test(value))) safe.set(key, value); } setLocaleQuery(safe.size ? "?" + safe.toString() : ""); }, []);
	const [draft, write] = useState("");
	const [notice, say] = useState("");
	const [progress, loading] = useState<number | null>(null);
	const [engine, enable] = useState<MLCEngine>();
	const [gateway,setGateway]=useState<IntelligenceStatus>("checking");
	useEffect(()=>{const controller=new AbortController();void readIntelligenceStatus(controller.signal).then(v=>{if(!controller.signal.aborted)setGateway(v)});return()=>controller.abort()},[]);
	const [task, job] = useState(0);
	useEffect(()=>{const m=new URLSearchParams(location.search).get("mode");if(m==="research")job(1);else if(m==="creation")job(2);else if(m==="writing")job(3);},[]);
	useEffect(()=>{ if(new URLSearchParams(location.search).get("handoff")!=="1")return; try { const raw=sessionStorage.getItem("mia:task-handoff:1"); sessionStorage.removeItem("mia:task-handoff:1"); if(!raw)return; const v=JSON.parse(raw); if(typeof v.brief!=="string" || v.brief.length>6500 || sensitive(v.brief) || typeof v.created!=="number" || Date.now()-v.created>300000 || v.created>Date.now())return; write(v.brief); job(v.kind==="research"?1:v.kind==="creation"?2:v.kind==="writing"?3:4); }catch{} finally{ const u=new URL(location.href); u.searchParams.delete("handoff"); history.replaceState(null,"",u.pathname+u.search+u.hash); } },[]);
	const [memo, note] = useState("");
	const [scope, scopeTo] = useState("");
	useEffect(() => {
		const search = new URLSearchParams(location.search);
		const selected = search.get("book");
		if (selected === "vi" || selected === "en") scopeTo(selected);
		const ref = search.get("ref");
		if (ref && /^\d{1,3}:\d+\.\d+$/.test(ref)) write(ref);
	}, []);
	const [useMemory, remember] = useState(false);
	const [useCloud, searchCloud] = useState(false);
	const [cloudConsent, consentCloud] = useState(false);
	const cloudAbort = useRef<AbortController | null>(null);
	const [busy, working] = useState(false);
	const [mode, choose] = useState(0);
	const box = useRef<HTMLDivElement>(null);
	const stop = useRef(false);
	const turns = thread.turns;
	const [owner, account] = useState("");
	useEffect(() => {
		if (!cloud) return;
		let active = true,
			last = "";
		const listener = watchUser((id) => {
			if (!active || id === last) return;
			if (last) {
				stop.current = true;
				cloudAbort.current?.abort();
				consentCloud(false);
				remember(false);
				note("");
				set((old) => (old.turns.some((x) => x.personal) ? blank() : old));
			}
			last = id;
			account(id);
		});
		return () => {
			active = false;
			void listener.then((sub) => sub?.unsubscribe());
		};
	}, []);

	const modes = t(
		"Tổng hợp|Yêu thương|Urantia|Sáng tạo|Học tập|Phát triển bản thân",
		"General|Pure love|Urantia|Creative|Learning|Personal growth",
	).split("|");
	const ideas = [
		[Sparkles, t("MIA là ai?", "Who is MIA?")],
		[Sun, t("Sứ mệnh của MIA", "MIA’s mission")],
		[BookOpen, t("8 giá trị LOVEHUB", "8 LOVEHUB values")],
		[Heart, t("Thực hành biết ơn", "Practice gratitude")],
		[BookOpen, t("MIA học từ đâu?", "Where does MIA learn?")],
		[Sparkles, t("Hiến pháp FUN AI", "FUN AI Constitution")],
	] as const;
	const storageError = t(
		"Không thể truy cập bộ nhớ trình duyệt.",
		"Browser storage unavailable.",
	);
	useEffect(() => {
		try {
			const items = Object.keys(localStorage)
				.filter((k) => k.startsWith(prefix))
				.map((k) => JSON.parse(localStorage.getItem(k) ?? "null"))
				.filter(
					(x) =>
						x &&
						typeof x.id === "string" &&
						typeof x.name === "string" &&
						Array.isArray(x.turns) &&
						(x.ownerId === undefined || typeof x.ownerId === "string") &&
						!x.turns.some((y: Turn) => y?.personal),
				);
			saveList(items);
		} catch {
			say(storageError);
		}
	}, [storageError]);
	useEffect(() => {
		if (box.current && turns.length)
			box.current.scrollTop = box.current.scrollHeight;
	}, [turns]);
	function switchTo(x: Thread) {
		if (busy) return false;
		if (
			turns.length &&
			!saved.includes(thread) &&
			!confirm(t("Bỏ nội dung chưa lưu?", "Discard unsaved messages?"))
		)
			return false;
		set(x);
		write("");
		say("");
		toggle(false);
		if (mobile) setRailExpanded(false);
		return true;
	}
	function save(x: Thread, rename = false) {
		const name =
			rename || !x.name
				? prompt(
						t("Tên cuộc trò chuyện", "Conversation name"),
						x.name || x.turns[0].q.slice(0, 48),
					)?.trim()
				: x.name;
		if (!name) return;
		try {
			const item = {
				...x,
				name: name.slice(0, 90),
				id: x.id || crypto.randomUUID(),
				ownerId: owner || undefined,
			};
			localStorage.setItem(prefix + item.id, JSON.stringify(item));
			saveList([item, ...saved.filter((s) => s.id !== item.id)]);
			if (x === thread) set(item);
			else if (thread.id === item.id) set({ ...thread, name: item.name });
			say(t("Đã lưu trên trình duyệt này.", "Saved in this browser."));
		} catch {
			say(storageError);
		}
	}
	function remove(x: Thread) {
		if (!confirm(t("Xóa cuộc trò chuyện này?", "Delete this conversation?")))
			return;
		try {
			localStorage.removeItem(prefix + x.id);
			saveList(saved.filter((s) => s.id !== x.id));
			if (thread.id === x.id) set(blank());
			say("");
		} catch {
			say(storageError);
		}
	}
	function download() {
		const url = URL.createObjectURL(
			new Blob(
				[
					turns
						.map(
							(x) =>
								`${t("Bạn", "You")}\n${x.q}\n\nMIA\n${x.a}${x.refs?.map((r) => `\n${r.title} · https://mia.fun.rich${r.url}\n${r.excerpt}`).join("\n") ?? ""}${x.source ? `\nhttps://mia.fun.rich/${en ? "en/" : ""}${x.source}/` : ""}`,
						)
						.join("\n\n"),
				],
				{ type: "text/plain;charset=utf-8" },
			),
		);
		const a = document.createElement("a");
		a.href = url;
		a.download = "MIA.txt";
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	}
	async function start() {
		if (!("gpu" in navigator)) {
			say(
				t(
					"Trình duyệt này chưa hỗ trợ WebGPU. Bạn vẫn có thể tra cứu về MIA.",
					"WebGPU unavailable. The MIA guide still works.",
				),
			);
			return;
		}
		if (
			!confirm(
				t(
					"Tải khoảng 1,2 GB từ Hugging Face và MLC để chạy AI trên máy? Cần WebGPU và khoảng 3 GB bộ nhớ GPU. Mô hình được lưu trong trình duyệt. Nội dung trò chuyện ở trên máy bạn.",
					"Download about 1.2 GB from Hugging Face and MLC? Requires WebGPU and about 3 GB GPU memory. The browser caches the model. Chats stay on your device.",
				),
			)
		)
			return;
		loading(0);
		say("");
		try {
			const { CreateMLCEngine } = await import("@mlc-ai/web-llm");
			enable(
				await CreateMLCEngine(
					model,
					{
						initProgressCallback: (r) => loading(Math.round(r.progress * 100)),
						logLevel: "ERROR",
					},
					{ context_window_size: contextWindow },
				),
			);
		} catch {
			say(
				t(
					"Không thể tải AI. Kiểm tra WebGPU, dung lượng và kết nối. Chế độ tra cứu vẫn hoạt động.",
					"AI failed to load. Check WebGPU, storage and network. The guide is still available.",
				),
			);
		} finally {
			loading(null);
		}
	}
	async function send(raw: string, retry = false) {
		const q = raw.trim();
		if (!q || busy) return;
		if(q.length>1200){say(t("Tối đa 1200 ký tự mỗi câu hỏi.","Maximum 1200 characters per question."));return;}
		if (sensitive(q)) {
			say(
				t(
					"Hãy xóa mật khẩu hoặc khóa bí mật trước khi gửi.",
					"Remove passwords or secret keys before sending.",
				),
			);
			return;
		}
		const previous = retry ? turns.slice(0, -1) : turns;
		const started = Date.now();
		const show = (turn: Turn) =>
			set({
				...thread,
				turns: [
					...previous,
					{
						...turn,
						jobId: task,
						started,
						result: turn.result ?? (turn.deliverable ? "done" : "working"),
						personal: !!memo || useMemory || turns.some((x) => x.personal),
					},
				],
			});
		if (!retry) write("");
		say("");
		if (gateway === "enabled" && cloudChat && owner && cloudConsent) {
			working(true);
			stop.current = false;
			const controller = new AbortController();
			cloudAbort.current = controller;
			show({ q, a: "" });
			try {
				const token = await cloudAccessToken();
				if (!token) throw Error("authorization");
				const result = await requestCloudAnswer(
					q,
					en ? "en" : "vi",
					task,
					token,
					controller.signal,
				);
				if (stop.current) return;
				set({
					...thread,
					turns: [
						...previous,
						{
							q,
							a: result.answer,
							refs: result.references,
							jobId: task,
							started,
							result: "done" as const,
							personal: true,
							source: "cloud",
						},
					],
				});
			} catch (error) {
				if (stop.current || controller.signal.aborted) {
					say(
						t(
							"Đã dừng chờ. Máy chủ có thể vẫn xử lý và tính chi phí cho yêu cầu đã gửi.",
							"Stopped waiting. The server may still process and charge for the sent request.",
						),
					);
					return;
				}
				const code = error instanceof Error ? error.message : "cloud_error";
				show({
					q,
					result: "blocked",
					a:
						code === "activation_pending"
							? t("AI Cloud đang chờ cấp quyền, câu hỏi chưa được xử lý trên máy chủ.", "Cloud AI is pending activation; the server did not process this question.")
							: code === "authorization"
								? t("Tài khoản chưa được phép dùng AI Cloud. Hãy đăng nhập lại hoặc liên hệ người quản trị.", "This account is not authorized for Cloud AI. Sign in again or contact the administrator.")
								: code === "quota"
									? t("Đã chạm giới hạn sử dụng AI Cloud. MIA không tự gửi lại yêu cầu.", "Cloud AI usage limit reached. MIA does not retry automatically.")
									: t("AI Cloud chưa trả lời được. MIA không tự gửi lại để tránh tính phí trùng.", "Cloud AI could not answer. MIA does not retry automatically, to avoid duplicate charges."),
				});
			} finally {
				if (cloudAbort.current === controller) cloudAbort.current = null;
				working(false);
			}
			return;
		}
		if (gateway === "enabled" && cloudChat && (!owner || !cloudConsent))
			say(
				t(
					"AI Cloud cần đăng nhập và đồng ý xử lý dữ liệu; MIA trả lời bằng tra cứu trên máy.",
					"Cloud AI needs sign-in and data-processing consent; MIA answers with on-device lookup.",
				),
			);
		const preset = guide(q, en);
		const exact = /\b\d+:\d+\.\d+\b/.test(q);
		const query = normalize(q);
		const urantia =
			exact ||
			!!scope ||
			(!!engine && mode === 2) ||
			/\burantia\b|\bpaper \d+/.test(query);
		if (
			!engine &&
			!useCloud &&
			!task &&
			preset &&
			!urantia &&
			/^(8 nguyen tac|8 gia tri lovehub|8 lovehub values|8 principles|mia la ai|who is mia|su menh cua mia|mia s mission|thuc hanh biet on|practice gratitude)$/.test(
				query,
			)
		) {
			show(preset);
			return;
		}
		working(true);
		stop.current = false;
		let a = "",
			tokens = 0;
		show({ q, a });
		try {
			let refs = await lookup(q, scope ? scope === "en" : en, urantia);
			if (useCloud && !urantia)
				refs = [...(await published(q)), ...refs].slice(0, 3);
			if (stop.current) return;
			if (!engine || (exact && (!task || refs.length !== 1))) {
				if (exact && refs.length > 1)
					a = t(
						"Mã lặp trong nguồn. Hãy đối chiếu cả hai đoạn.",
						"Duplicate reference. Compare both passages.",
					);
				else if (refs.length)
					a = t(
						"Các đoạn liên quan trong thư viện MIA",
						"Related passages in the MIA library",
					);
				else if (preset && !urantia && !task) {
					show(preset);
					return;
				} else
					a = t(
						"MIA chưa tìm thấy đoạn phù hợp. Thử cụm từ ngắn hơn hoặc tra cứu trong Trí tuệ Urantia.",
						"No matching passage. Try a shorter phrase or open Urantia Wisdom.",
					);
				if (task === 1 && refs.length && !engine) {
					a = [
						t("**Phiếu tra cứu**", "**Research notes**"),
						...refs.map(
							(r, i) =>
								"[" +
								(i + 1) +
								"] " +
								r.title +
								" · " +
								r.lang.toUpperCase() +
								"\n\n> " +
								r.excerpt.replaceAll("\n", "\n> "),
						),
						t(
							"Trích nguyên văn. Mở từng nguồn bên dưới để xem ngữ cảnh.",
							"Direct extracts. Open each source below for context.",
						),
					].join("\n\n");
					show({ q, a, refs, deliverable: 1 });
					return;
				}
				if (task && !engine)
					a +=
						"\n\n" +
						t(
							"Bật AI trên thiết bị rồi chọn Thử lại để tạo sản phẩm.",
							"Enable on-device AI and retry to generate the deliverable.",
						);
				show({ q, a, refs, result: "blocked" });
				return;
			}
			if ((task === 1 || urantia) && !refs.length) {
				show({
					q,
					result: "blocked",
					a: t(
						"Chưa có đủ nguồn để tổng hợp. Hãy thử từ khóa khác.",
						"Insufficient evidence. Try other keywords.",
					),
				});
				return;
			}
			const notes = [memo, useMemory ? await memories(owner) : ""]
				.filter(Boolean)
				.join("\n");
			if (stop.current) return;
			const stream = await engine.chat.completions.create({
				stream: true,
				stream_options: { include_usage: true },
				max_tokens: 512,
				messages: messages(en, modes[mode], task, q, refs, notes, previous),
			});
			for await (const part of stream) {
				if (stop.current) break;
				a += part.choices[0]?.delta.content ?? "";
				tokens = part.usage?.total_tokens ?? tokens;
				show({ q, a, tokens, refs: refs.slice(0, 2) });
			}
			if(!stop.current&&a&&!task)show({q,a,tokens,refs:refs.slice(0,2),result:"done"});
			if (!a && !stop.current) throw Error();
			if (!stop.current && task) {
				show({ q, a, tokens, refs: refs.slice(0, 2), deliverable: task });
				say(
					jobs[task][en ? 1 : 0] +
						" · " +
						t(
							"Đã tạo bản nháp. Chưa gửi ra ngoài.",
							"Draft ready. Nothing sent externally.",
						),
				);
			}
		} catch {
			if (!stop.current && task)
				show({
					q,
					a: t(
						"Không hoàn thành được nhiệm vụ. Kiểm tra kết nối và thử lại.",
						"Task failed. Check the connection and retry.",
					),
					result: "failed",
				});
			else if (!stop.current && (useMemory || useCloud))
				show({
					q,
					a: t(
						"Không thể hoàn thành. Kiểm tra đăng nhập, ghi nhớ và kết nối, hoặc tắt tùy chọn dữ liệu.",
						"Could not complete. Check login, notes and connection or disable data options.",
					),
				});
			else if (!stop.current && !engine)
				show(
					preset ?? {
						q,
						a: t(
							"Chưa tải được thư viện. Hãy kiểm tra kết nối và thử lại.",
							"Library unavailable. Check your connection and retry.",
						),
					},
				);
			else if (!stop.current)
				say(
					t(
						"Không tạo được câu trả lời. Thử rút ngắn câu hỏi hoặc tải lại trang.",
						"Generation failed. Shorten the question or reload.",
					),
				);
		} finally {
			if (stop.current)
				set((old) => ({
					...old,
					turns: old.turns.map((x) =>
						x.started === started ? { ...x, result: "stopped" as const } : x,
					),
				}));
			if (stop.current) say(t("Đã dừng.", "Stopped."));
			working(false);
		}
	}
	const retry = t("Thử lại", "Retry");
	return (
		<section className={["talk miaPearl", open ? "hasArchive" : "", railExpanded ? "wideRail" : "", mobile ? "miaMobile" : ""].join(" ")}>
			<aside className={railExpanded ? "miaRail expanded" : "miaRail"} aria-label={t("Không gian làm việc MIA", "MIA workspace")}>
				<a className="miaRailBrand" href={en ? "/en/welcome/" : "/welcome/"} aria-label={t("Giới thiệu MIA", "About MIA")}><img src="/brand/mia-logo.webp" alt="" /><span>MIA</span></a>
				<button type="button" onClick={() => setRailExpanded(!railExpanded)} aria-expanded={railExpanded} aria-label={t("Thu gọn hoặc mở rộng menu", "Toggle navigation")}><Menu /><span>{t("Thu gọn menu", "Collapse menu")}</span></button>
				<button className="miaNewTask" type="button" disabled={busy} onClick={() => { if (switchTo(blank())) { job(1); setPanel("tasks"); setToolsOpen(true); document.querySelector<HTMLTextAreaElement>(".compose textarea")?.focus(); } }} aria-label={t("Giao nhiệm vụ mới", "New task")}><Plus /><span>{t("Giao nhiệm vụ mới", "New task")}</span></button>
				<div className="miaNavScroll"><p>WORKSPACE</p>
				<a href={en ? "/en/missions/" : "/missions/"} aria-label="Mission Registry"><ListChecks /><span>Mission Registry</span></a>
				<button type="button" disabled={busy} onClick={() => { if (switchTo(blank())) { job(0); setToolsOpen(false); } }} aria-label={t("Trò chuyện mới", "New conversation")}><MessageCircle /><span>MIA Chat</span></button>
				<a href={en ? "/en/tasks/" : "/tasks/"} aria-label="MIA Task Center"><ListChecks /><span>MIA Tasks</span></a>
				<a href={en?"/en/artifacts/":"/artifacts/"} aria-label="MIA Artifacts"><FolderOpen/><span>{t("Sản phẩm","Artifacts")}</span></a>
				<button type="button" onClick={() => { toggle(true); setPanel("history"); if (mobile) setRailExpanded(false); }} aria-label={t("Lịch sử hội thoại", "Conversation history")}><History /><span>{t("Lịch sử", "History")}</span></button>
				<button type="button" className="miaGroup" aria-expanded={sections.wisdom} onClick={() => setSections(old => ({...old, wisdom: !old.wisdom}))}><span>INTELLIGENCE & CREATION</span><span aria-hidden="true">{sections.wisdom ? "−" : "+"}</span></button><div className="miaNavGroup" hidden={railExpanded && !sections.wisdom}>
				<a href={en?"/en/intelligence/":"/intelligence/"} aria-label="MIA Intelligence Center"><Brain/><span>Intelligence Center</span></a>
				<a href={en ? "/en/wisdom/" : "/wisdom/"} aria-label="MIA Wisdom"><BookOpen /><span>MIA Wisdom</span></a>
				<a href={en ? "/en/memory/" : "/memory/"} aria-label="MIA Memory"><Brain /><span>MIA Memory</span></a>
				<a href={en ? "/en/studio/" : "/studio/"} aria-label="Creative Studio"><Palette /><span>Creative Studio</span></a>
				<a href={en ? "/en/academy/" : "/academy/"} aria-label="MIA Academy"><GraduationCap /><span>MIA Academy</span></a>
				<a href={en ? "/en/daily-love/" : "/daily-love/"} aria-label="Daily Love"><Heart /><span>Daily Love</span></a>
				</div><button type="button" className="miaGroup" aria-expanded={sections.ecosystem} onClick={() => setSections(old => ({...old, ecosystem: !old.ecosystem}))}><span>ECOSYSTEM</span><span aria-hidden="true">{sections.ecosystem ? "−" : "+"}</span></button><div className="miaNavGroup" hidden={railExpanded && !sections.ecosystem}>
				<button type="button" onClick={() => { toggle(true); setPanel("capabilities"); if (mobile) setRailExpanded(false); }} aria-label={t("Đội ngũ và kết nối", "Team and integrations")}><Network /><span>{t("Đội ngũ & kết nối", "Team & integrations")}</span></button>
				<button type="button" onClick={() => { toggle(true); setPanel("outputs"); if (mobile) setRailExpanded(false); }} aria-label={t("Sản phẩm phiên này", "Session outputs")}><FolderOpen /><span>{t("Sản phẩm", "Outputs")}</span></button>
				</div><button type="button" className="miaGroup" aria-expanded={sections.system} onClick={() => setSections(old => ({...old, system: !old.system}))}><span>SYSTEM</span><span aria-hidden="true">{sections.system ? "−" : "+"}</span></button><div className="miaNavGroup" hidden={railExpanded && !sections.system}>
				<a href={en ? "/en/welcome/" : "/welcome/"} aria-label={t("Giới thiệu và sứ mệnh", "Welcome and mission")}><Sun /><span>{t("Giới thiệu MIA", "Welcome to MIA")}</span></a>
				<a href={en ? "/en/constitution/" : "/constitution/"} aria-label="MIA Foundation"><ShieldCheck /><span>MIA Foundation</span></a>
				<a href="/foundation/" aria-label={t("Tài liệu nền tảng", "Foundation library")}><BookOpen /><span>{t("Tài liệu nền tảng", "Foundation library")}</span></a>
				</div></div><div className="miaRailFooter"><a href={(en ? "/chat/" : "/en/chat/") + localeQuery} aria-label={t("Chuyển sang tiếng Anh", "Switch to Vietnamese")}><Globe /><span>{en ? "Tiếng Việt" : "English"}</span></a>
				<a href={en ? "/en/login/" : "/login/"} aria-label={t("Tài khoản", "Account")}><UserRound /><span>{t("Tài khoản", "Account")}</span></a>
				<a className="miaRailSettings" href={en ? "/en/settings/" : "/settings/"} aria-label={t("Cài đặt", "Settings")}><Settings /><span>{t("Cài đặt", "Settings")}</span></a>
			</div></aside>
			<div className="miaChatCanvas">
			<div className="talkBar">
				<span className="miaChatStatus">{engine ? t("AI trên thiết bị", "On-device AI") : t("Tra cứu tri thức", "Knowledge lookup")}</span>
				<button
					type="button"
					aria-expanded={open}
					onClick={() => { if (open && panel === "history") toggle(false); else { toggle(true); setPanel("history"); if (mobile) setRailExpanded(false); } }}
				>
					<History />
					{t("Đã lưu", "Saved")} ({saved.length})
				</button>
				{turns.length > 0 && (
					<>
						<button
							type="button"
							disabled={busy || turns.some((x) => x.personal)}
							onClick={() => save(thread)}
						>
							<Save />
							{t("Lưu trên máy", "Save locally")}
						</button>
						<button
							type="button"
							disabled={busy}
							aria-label={t("Tải xuống", "Download")}
							onClick={download}
						>
							<Download />
						</button>
					</>
				)}
			</div>
			<div className="scrollTalk" ref={box}>
				{!turns.length ? (
					<div className="welcome">
						<img className="miaWelcomePortrait" src="/brand/mia-hero.webp" width={1254} height={1254} alt={t("MIA mỉm cười, hai tay tạo hình trái tim","MIA smiling and making a heart with her hands")} />
						<h1>{t("Chào bạn, MIA đây!", "Hello, I’m MIA!")}</h1>
						<p>
							{engine
								? t(
										"Hôm nay bạn muốn cùng MIA khám phá điều gì?",
										"What shall we explore today?",
									)
								: t(
										"Tra cứu tài liệu nền tảng hoặc bật AI để trò chuyện tự do.",
										"Search the MIA library or enable AI for open conversation.",
									)}
						</p>
						<div className="miaQuickActions">{[ [1, t("Nghiên cứu", "Research")], [2,t("Sáng tạo","Create")], [3,t("Viết nội dung","Write")], [4,t("Lập kế hoạch","Plan")] ].map(([id,label]) => <button type="button" key={id} disabled={busy} onClick={() => { job(Number(id)); setToolsOpen(false); document.querySelector<HTMLTextAreaElement>(".compose textarea")?.focus(); }}>{label}</button>)}</div><details className="miaFoundationIdeas"><summary>{t("Khám phá MIA", "Explore MIA")}</summary><div className="ideas">
							{ideas.map(([Icon, title]) => (
								<button type="button" key={title} onClick={() => send(title)}>
									<Icon />
									{title}
								</button>
							))}
						</div></details>
					</div>
				) : (
					<div role="log">
						{turns.map((x, i) => (
							<div key={String(i) + x.q.slice(0, 20)} className="exchange">
								<div className="question">{x.q}</div>
								{!!x.jobId && jobs[x.jobId] && x.result && x.started && (
									<div className="jobState" role="status">
										{jobs[x.jobId][en ? 1 : 0]} ·{" "}
										{new Date(x.started).toLocaleTimeString(
											en ? "en-US" : "vi-VN",
										)}{" "}
										·{" "}
										{
											{
												working: t("Đang thực hiện", "Working"),
												done: t("Hoàn thành bản nháp", "Draft complete"),
												failed: t("Thất bại", "Failed"),
												stopped: t("Đã dừng", "Stopped"),
												blocked: t("Bị chặn", "Blocked"),
											}[x.result]
										}
									</div>
								)}
								<div className="reply">
									<img src="/brand/mia-hero.webp" alt="MIA" />
									<div>
										<Markdown
											skipHtml
											disallowedElements={["img", "a"]}
											unwrapDisallowed
										>
											{x.a || (busy ? "…" : "")}
										</Markdown>
										{x.source && Object.hasOwn(labels, x.source) && (
											<a href={`${(en ? "/en/" : "/") + x.source}/`}>
												{t("Nguồn", "Source")} · {labels[x.source]}
											</a>
										)}
										{x.refs && <Sources refs={x.refs} />}
										{x.deliverable && jobs[x.deliverable] && (
											<div>
												<strong>
													{jobs[x.deliverable][en ? 1 : 0]} ·{" "}
													{t(
														"Cần phê duyệt trước khi chia sẻ",
														"Approval required before sharing",
													)}
												</strong>
												{!x.personal &&
													typeof navigator.share === "function" && (
														<button
															type="button"
															disabled={busy}
															onClick={async () => {
																if (
																	!confirm(
																		t(
																			"Cho phép mở bảng chia sẻ bản nháp này? Bạn sẽ chọn nơi nhận ở bước tiếp theo.",
																			"Open the share sheet for this draft? You choose the destination next.",
																		),
																	)
																)
																	return;
																try {
																	await navigator.share({ text: x.a });
																	say(
																		t(
																			"Đã chuyển sang ứng dụng chia sẻ.",
																			"Passed to share target.",
																		),
																	);
																} catch {
																	say(
																		t(
																			"Chưa xác nhận chia sẻ.",
																			"Sharing not confirmed.",
																		),
																	);
																}
															}}
														>
															{t("Duyệt và chia sẻ", "Approve and share")}
														</button>
													)}
											</div>
										)}
										<div className="replyActions">
											{!busy && !x.personal && !turns.some(y=>y.personal) && x.result === "done" && !!x.deliverable && x.a && !sensitive(x.q+" "+x.a) && <button type="button" onClick={()=>{if(!confirm(t("Lưu bản nháp vào thư viện trong tab này? Không lưu nội dung riêng tư.","Save this draft in the tab library? Do not store private content.")))return;try{const added=saveArtifact(x.q,x.a);say(added?t("Đã lưu sản phẩm.","Artifact saved."):t("Sản phẩm đã có trong thư viện.","Artifact already saved."))}catch{say(t("Không lưu được sản phẩm.","Could not save artifact."))}}}><Save/>{t("Lưu sản phẩm","Save artifact")}</button>}
											<button
												type="button"
												aria-label={t("Sao chép", "Copy")}
												onClick={async () => {
													try {
														await navigator.clipboard.writeText(x.a);
														say(t("Đã sao chép.", "Copied."));
													} catch {
														say(
															t(
																"Hãy chọn văn bản để sao chép.",
																"Select the text to copy.",
															),
														);
													}
												}}
											>
												<Copy />
											</button>
											{i === turns.length - 1 && !busy && (
												<button type="button" onClick={() => send(x.q, true)}>
													<RotateCcw />
													{retry}
												</button>
											)}
											{!!x.tokens && <small>{x.tokens} tokens</small>}
										</div>
									</div>
								</div>
							</div>
						))}
					</div>
				)}
			</div>
			<div className="compose">
				<div role="status">{notice}</div>
				<div className="miaComposerToolbar"><button type="button" className="miaToolsToggle" aria-expanded={toolsOpen} onClick={() => setToolsOpen(!toolsOpen)}><Settings />{t("Công cụ & chế độ", "Tools & modes")}</button><select className="miaModeSelect" aria-label={t("Chọn loại công việc", "Choose work type")} value={task} disabled={busy} onChange={(e) => job(Number(e.target.value))}>{jobs.map((j,i) => <option key={j[0]} value={i}>{j[en ? 1 : 0]}</option>)}</select><button type="button" className="miaAIShortcut" disabled={busy || progress !== null} onClick={() => { if (engine) setToolsOpen(true); else void start(); }}><Sparkles />{engine ? t("AI đã bật", "AI enabled") : progress !== null ? `${progress}%` : t("Bật AI trên thiết bị", "Enable on-device AI")}</button></div>
				<div className="miaToolSettings" hidden={!toolsOpen}>
				<div className="jobBar">
					<select
						aria-label={t("Nhiệm vụ", "Task")}
						value={task}
						disabled={busy}
						onChange={(e) => job(Number(e.target.value))}
					>
						{jobs.map((j, i) => (
							<option key={j[0]} value={i}>
								{j[en ? 1 : 0]}
							</option>
						))}
					</select>
					<select
						aria-label={t("Kho tra cứu", "Search collection")}
						disabled={busy}
						value={scope}
						onChange={(e) => scopeTo(e.target.value)}
					>
						<option value="">{t("Tự động", "Automatic")}</option>
						<option value="vi">Urantia · VI</option>
						<option value="en">Urantia · EN</option>
					</select>
					<a href={en ? "/en/wisdom/" : "/wisdom/"}>
						{t("Đọc sách", "Reader")} ↗
					</a>
					{engine && (
						<button
							type="button"
							disabled={busy}
							onClick={() => {
								const text = prompt(
									t(
										"Ghi chú dùng cho AI trong phiên này, tối đa 600 ký tự. Xóa hết để quên. Không nhập thông tin bí mật.",
										"AI note for this session, up to 600 characters. Clear to forget. Never enter secrets.",
									),
									memo,
								);
								if (text === null) return;
								if (sensitive(text)) {
									say(
										t(
											"Không ghi nhớ thông tin xác thực.",
											"Do not store credentials.",
										),
									);
									return;
								}
								if (text.length > 600) {
									say(t("Tối đa 600 ký tự.", "600 characters maximum."));
									return;
								}
								note(text.trim());
								if (memo !== text.trim())
									set((old) =>
										old.turns.some((x) => x.personal) ? blank() : old,
									);
								say(
									t(
										"Ghi chú chỉ ở trong bộ nhớ tạm và mất khi tải lại trang.",
										"Session notes clear on reload.",
									),
								);
							}}
						>
							{memo
								? t("Sửa / quên ghi chú", "Edit / forget note")
								: t("Ghi chú phiên", "Session note")}
						</button>
					)}
					{cloud && (
						<label>
							<input
								type="checkbox"
								checked={useCloud}
								disabled={busy || !!scope}
								onChange={(e) => searchCloud(e.target.checked)}
							/>{" "}
							{t(
								"Gửi tối đa 160 ký tự đầu đến Supabase",
								"Send first 160 characters to Supabase",
							)}
						</label>
					)}
					{cloud && engine && owner && (
						<label>
							<input
								type="checkbox"
								checked={useMemory}
								disabled={busy}
								onChange={(e) => { remember(e.target.checked); if (!e.target.checked) set((old) => old.turns.some((x) => x.personal) ? blank() : old); }}
							/>{" "}
							{t(
								"Dùng ghi nhớ cá nhân (không lưu hội thoại trên máy)",
								"Use personal notes (local save disabled)",
							)}
						</label>
					)}
				</div>
				<div className="modelBar">
					{gateway === "enabled" && cloudChat && owner && (
						<label>
							<input
								type="checkbox"
								checked={cloudConsent}
								disabled={busy}
								onChange={(e) => consentCloud(e.target.checked)}
							/>{" "}
							{t(
								"Đồng ý gửi câu hỏi hiện tại lên máy chủ AI Cloud để MIA trả lời (không gửi ghi chú hay lịch sử cũ)",
								"Consent to send the current question to the Cloud AI server (notes and old history are not sent)",
							)}
						</label>
					)}
					<span role="status" className="miaGatewayStatus">{gateway==="checking"?t("Đang kiểm tra AI Cloud","Checking Cloud AI"):gateway==="locked"?t("AI Cloud: chờ cấp quyền","Cloud AI: activation pending"):gateway==="enabled"?t("AI Cloud: đã sẵn sàng","Cloud AI: ready"):t("AI Cloud: chưa xác minh","Cloud AI: unverified")}</span>
					<a href={en?"/en/intelligence/":"/intelligence/"}>{t("Kết nối ANGEL AI","ANGEL AI connection")} ↗</a>
					{engine ? (
						<select
							aria-label={t("Chế độ AI", "AI mode")}
							disabled={busy}
							value={mode}
							onChange={(e) => choose(Number(e.target.value))}
						>
							{modes.map((m, i) => (
								<option key={m} value={i}>
									{m}
								</option>
							))}
						</select>
					) : (
						<a href="/knowledge/" target="_blank" rel="noreferrer">
							{t("Kho tri thức", "Library")} ↗
						</a>
					)}
					<button
						type="button"
						disabled={busy || progress !== null}
						onClick={() => {
							if (engine) {
								enable(undefined);
								note("");
								remember(false);
								set((old) => old.turns.some((x) => x.personal) ? blank() : old);
								void engine.unload();
								say("");
							} else void start();
						}}
					>
						<Sparkles />
						{engine
							? t("Tắt AI", "Disable AI")
							: progress !== null
								? `${progress}%`
								: t("Bật AI trên thiết bị", "Enable on-device AI")}
					</button>
				</div>
				</div>
				<form
					onSubmit={(e) => {
						e.preventDefault();
						void send(draft);
					}}
				>
					<textarea
						rows={2}
						maxLength={1200}
						aria-label={t("Tin nhắn", "Message")}
						placeholder={
							engine
								? t("Nhắn cho MIA…", "Message MIA…")
								: t(
										"Nhập câu hỏi hoặc từ khóa…",
										"Enter a question or keyword…",
									)
						}
						value={draft}
						onChange={(e) => write(e.target.value)}
						onKeyDown={(e) => {
							if (
								e.key === "Enter" &&
								!e.shiftKey &&
								!e.nativeEvent.isComposing
							) {
								e.preventDefault();
								void send(draft);
							}
						}}
					/>
					{busy ? (
						<button
							type="button"
							aria-label={t("Dừng", "Stop")}
							onClick={() => {
								stop.current = true;
								cloudAbort.current?.abort();
								engine?.interruptGenerate();
							}}
						>
							<Square />
						</button>
					) : (
						<button
							type="submit"
							disabled={!draft.trim()}
							aria-label={t("Gửi", "Send")}
						>
							<ArrowUp />
						</button>
					)}
				</form>
				<small>
					{t(
						"MIA V1.0 · AI có thể mắc lỗi. Kiểm tra nguồn trước khi sử dụng.",
						"MIA V1.0 · AI can make mistakes. Check sources before use.",
					)}
				</small>
			</div>
			</div>
			{open && (
				<aside className="archive miaHistory" aria-label="MIA Smart Panel">
					<div className="miaHistoryHead"><h2>MIA Smart Panel</h2><button type="button" onClick={() => toggle(false)} aria-label={t("Đóng panel", "Close panel")}><X /></button></div>
					<div className="miaPanelTabs" aria-label={t("Nội dung panel", "Panel content")}>
					{(["history", "tasks", "sources", "outputs", "capabilities"] as const).map((tab) => <button key={tab} type="button" aria-pressed={panel === tab} onClick={() => setPanel(tab)}>{tab === "history" ? t("Lịch sử", "History") : tab === "tasks" ? t("Nhiệm vụ", "Tasks") : tab === "sources" ? t("Nguồn", "Sources") : tab === "outputs" ? t("Sản phẩm", "Outputs") : t("Năng lực", "Capabilities")}</button>)}
					</div>
					{panel === "history" && <>
					<label className="miaHistorySearch"><Search /><input value={archiveQuery} onChange={(e) => setArchiveQuery(e.target.value)} placeholder={t("Tìm hội thoại…", "Search chats…")} aria-label={t("Tìm hội thoại", "Search chats")} /></label>
					<p className="miaHistoryCaption">{t("Hội thoại đã lưu trên thiết bị", "Chats saved on this device")}</p>
					{!saved.length &&
						t("Chưa có cuộc trò chuyện nào được lưu.", "No saved chats yet.")}
					{saved.filter((x) => (x.ownerId ?? "") === owner && x.name.toLocaleLowerCase().includes(archiveQuery.trim().toLocaleLowerCase())).map((x) => (
						<div key={x.id}>
							<button type="button" disabled={busy} onClick={() => switchTo(x)}>
								{x.name}
							</button>
							<button
								type="button"
								disabled={busy}
								aria-label={t("Đổi tên", "Rename")}
								onClick={() => save(x, true)}
							>
								<PenLine />
							</button>
							<button
								type="button"
								disabled={busy}
								aria-label={t("Xóa", "Delete")}
								onClick={() => remove(x)}
							>
								<Trash2 />
							</button>
						</div>
					))}
					</>}
					{panel === "tasks" && <section className="miaPanelContent"><p>{t("Nhiệm vụ trong hội thoại hiện tại", "Tasks in this conversation")}</p>{turns.filter((x) => !!x.jobId && x.result).length ? turns.filter((x) => !!x.jobId && x.result).map((x, i) => <article key={String(i) + x.q}><strong>{x.q}</strong><p>{x.result === "done" ? t("Bản nháp hoàn thành", "Draft complete") : x.result === "working" ? t("Đang thực hiện", "Working") : x.result === "stopped" ? t("Đã dừng", "Stopped") : x.result === "blocked" ? t("Bị chặn", "Blocked") : t("Thất bại", "Failed")}</p></article>) : <p>{t("Chưa có nhiệm vụ trong phiên này.", "No tasks in this session.")}</p>}<p>{t("Chưa hỗ trợ chạy nền.", "Background execution is not available.")}</p></section>}
					{panel === "sources" && <section className="miaPanelContent"><p>{t("Nguồn trong câu trả lời mới nhất", "Sources in latest answer")}</p>{turns.at(-1)?.refs?.length ? <Sources refs={turns.at(-1)?.refs ?? []} /> : <p>{t("Chưa có trích dẫn.", "No citations yet.")}</p>}</section>}
					{panel === "outputs" && <section className="miaPanelContent"><p>{t("Bản nháp từ hội thoại này. Không tự động lưu hoặc chia sẻ.", "Drafts from this conversation. Not automatically saved or shared.")}</p>{turns.filter((x) => x.result === "done" && x.a).map((x, i) => <article key={String(i) + x.q}><strong>{x.q}</strong><p>{x.a.slice(0, 150)}{x.a.length > 150 ? "…" : ""}</p><button type="button" onClick={async () => { try { await navigator.clipboard.writeText(x.a); say(t("Đã sao chép.", "Copied.")); } catch { say(t("Không sao chép được.", "Copy failed.")); } }}>{t("Sao chép bản nháp", "Copy draft")}</button></article>)}{!turns.some((x) => x.result === "done" && x.a) && <p>{t("Chưa có bản nháp nhiệm vụ.", "No task drafts yet.")}</p>}</section>}
					{panel === "capabilities" && <section className="miaPanelContent"><p>{t("Năng lực hiện tại: tra cứu tài liệu, AI trên thiết bị (khi bật), nghiên cứu, viết, sáng tác và lập kế hoạch dạng bản nháp.", "Current capabilities: document lookup, on-device AI when enabled, research, writing, creation and planning drafts.")}</p><p>{t("Đội ngũ Agent độc lập, dự án lưu cloud, công cụ bên ngoài và media đang trong lộ trình, chưa hoạt động.", "Independent agents, cloud projects, external tools and media are planned, not active.")}</p><a href={en ? "/en/master-plan/" : "/master-plan/"}>{t("Đọc Master Plan", "Read Master Plan")} ↗</a></section>}
					
				</aside>
			)}
		</section>
	);
}
