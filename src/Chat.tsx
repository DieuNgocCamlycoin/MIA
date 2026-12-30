import {readIntelligenceStatus,gatewayEnabled,type IntelligenceStatus} from "./intelligence-status";
import { saveArtifact } from "./artifacts";
import { sensitive } from "./privacy";
import { Sources } from "./Foundation";
import { cloud, cloudChat, cloudAccessToken, deleteAccountHistory, published, pullAccountHistory, pushAccountHistory, watchUser } from "./Cloud";
import { AccessTiers, type HistorySyncState } from "./AccessTiers";
import { requestCloudAnswer } from "./cloud-chat";
import { jobs } from "../governance/local";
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
	Upload,
} from "lucide-react";
import Markdown from "react-markdown";
import { content } from "./data";
import { lookup, normalize, type Citation } from "./knowledge";
import { wantsSources } from "./source-intent";
import { exportHistory, mergeThreads, parseHistoryImport, sortThreads, validThread, type StoredThread } from "./chat-history";
import "./chat.css";

type Turn = {
	personal?: boolean;
	deliverable?: number;
	refs?: Citation[];
	showRefs?: boolean;
	jobId?: number;
	started?: number;
	result?: "done" | "failed" | "blocked" | "stopped" | "working";
	q: string;
	a: string;
	source?: string;
	tokens?: number;
};
type Thread = StoredThread<Turn>;
const prefix = "mia:chat:1:";
const activePrefix = "mia:chat:active:1:";
const blank = (): Thread => ({ id: crypto.randomUUID(), name: "", turns: [], createdAt: Date.now() });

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
	const [historyLoaded, setHistoryLoaded] = useState(false);
	const [restoredOwner, setRestoredOwner] = useState<string | null>(null);
	const importInput = useRef<HTMLInputElement>(null);
	const persistedSignature = useRef("");
	const [open, toggle] = useState(false);
	const [archiveQuery, setArchiveQuery] = useState("");
	const [railExpanded, setRailExpanded] = useState(true);
	const [sections, setSections] = useState({ wisdom: true, ecosystem: false, system: false });
	const [mobile, setMobile] = useState(false);
	useEffect(() => { const media = window.matchMedia("(max-width: 900px)"); const sync = () => { setMobile(media.matches); setRailExpanded(!media.matches); }; sync(); media.addEventListener("change", sync); return () => media.removeEventListener("change", sync); }, []);
	const [panel, setPanel] = useState<"history" | "tasks" | "outputs" | "capabilities">("history");
	const [localeQuery, setLocaleQuery] = useState("");
	useEffect(() => { const current = new URLSearchParams(location.search); const safe = new URLSearchParams(); for (const key of ["book", "ref"]) { const value = current.get(key); if (value && (key === "book" ? /^(vi|en)$/.test(value) : /^\d{1,3}:\d+\.\d+$/.test(value))) safe.set(key, value); } setLocaleQuery(safe.size ? "?" + safe.toString() : ""); }, []);
	const [draft, write] = useState("");
	const [notice, say] = useState("");
	const [gateway,setGateway]=useState<IntelligenceStatus>("checking");
	useEffect(()=>{const controller=new AbortController();void readIntelligenceStatus(controller.signal).then(v=>{if(!controller.signal.aborted)setGateway(v)});return()=>controller.abort()},[]);
	const [task, job] = useState(0);
	useEffect(()=>{const m=new URLSearchParams(location.search).get("mode");if(m==="research")job(1);else if(m==="creation")job(2);else if(m==="writing")job(3);},[]);
	useEffect(()=>{ if(new URLSearchParams(location.search).get("handoff")!=="1")return; try { const raw=sessionStorage.getItem("mia:task-handoff:1"); sessionStorage.removeItem("mia:task-handoff:1"); if(!raw)return; const v=JSON.parse(raw); if(typeof v.brief!=="string" || v.brief.length>6500 || sensitive(v.brief) || typeof v.created!=="number" || Date.now()-v.created>300000 || v.created>Date.now())return; write(v.brief); job(v.kind==="research"?1:v.kind==="creation"?2:v.kind==="writing"?3:4); }catch{} finally{ const u=new URL(location.href); u.searchParams.delete("handoff"); history.replaceState(null,"",u.pathname+u.search+u.hash); } },[]);
	const [scope, scopeTo] = useState("");
	useEffect(() => {
		const search = new URLSearchParams(location.search);
		const selected = search.get("book");
		if (selected === "vi" || selected === "en") scopeTo(selected);
		const ref = search.get("ref");
		if (ref && /^\d{1,3}:\d+\.\d+$/.test(ref)) write(ref);
	}, []);
	const [useCloud] = useState(false);
	const cloudAbort = useRef<AbortController | null>(null);
	const [busy, working] = useState(false);
	const [queued, setQueued] = useState<string[]>([]);
	const draining = useRef(false);
	const box = useRef<HTMLDivElement>(null);
	const stop = useRef(false);
	const turns = thread.turns;
	const [owner, account] = useState("");
	const [syncState, setSyncState] = useState<HistorySyncState>("guest");
	const [guestLimit, setGuestLimit] = useState(false);
	useEffect(() => {
		if (!cloud && !cloudChat) return;
		let active = true,
			last = "";
		const listener = watchUser((id) => {
			if (!active || id === last) return;
			if (last) {
				stop.current = true;
				cloudAbort.current?.abort();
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

	const ideas = [
		[Sparkles, t("MIA là ai?", "Who is MIA?")],
		[Sun, t("Sứ mệnh của MIA", "MIA’s mission")],
		[Heart, t("Thực hành biết ơn", "Practice gratitude")],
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
				.map((k) => {
					try { return validThread<Turn>(JSON.parse(localStorage.getItem(k) ?? "null")); } catch { return null; }
				})
				.filter((x): x is Thread => !!x && x.turns.length > 0);
			saveList(sortThreads(items));
		} catch {
			say(storageError);
		} finally {
			setHistoryLoaded(true);
		}
	}, [storageError]);
	// Restore the conversation that was open before an upgrade/reload on this
	// same origin. A different Preview subdomain is a different origin, so its
	// localStorage is separate; export/import below moves history across.
	useEffect(() => {
		if (!historyLoaded || restoredOwner === owner) return;
		const mine = saved.filter((x) => (x.ownerId ?? "") === owner);
		const requested = new URLSearchParams(location.search).get("thread");
		let activeId = "";
		try { activeId = localStorage.getItem(activePrefix + (owner || "anon")) ?? ""; } catch {}
		const target = mine.find((x) => x.id === requested) ?? mine.find((x) => x.id === activeId) ?? mine[0];
		persistedSignature.current = target ? JSON.stringify([target.id, owner, target.name, target.turns]) : "";
		set(target ?? blank());
		setRestoredOwner(owner);
	}, [historyLoaded, owner, restoredOwner, saved]);
	// Free-account history sync: pull server threads, merge newest-wins with
	// this device, push the merged set back. If the server table is not
	// enabled yet, sync stays "pending" and history remains on this device.
	useEffect(() => {
		if (!historyLoaded) return;
		if (!owner) { setSyncState("guest"); return; }
		let active = true;
		setSyncState("checking");
		void pullAccountHistory<Turn>(owner).then(async (remote) => {
			if (!active) return;
			if (!remote) { setSyncState("pending"); return; }
			const mine = saved.filter((x) => (x.ownerId ?? "") === owner);
			const merged = mergeThreads(mine, remote);
			for (const item of merged) {
				try { localStorage.setItem(prefix + item.id, JSON.stringify(item)); } catch {}
			}
			saveList((old) => mergeThreads(old.filter((x) => (x.ownerId ?? "") !== owner), merged));
			const ok = await pushAccountHistory(merged, owner);
			if (active) setSyncState(ok ? "synced" : "pending");
		});
		return () => { active = false; };
		// saved intentionally read once per owner change
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [historyLoaded, owner]);
	// Auto-save every conversation, including direct Angel answers, on this
	// origin. History stays in this browser unless the user exports it.
	useEffect(() => {
		if (!historyLoaded || restoredOwner !== owner || !thread.turns.length) return;
		const name = thread.name || thread.turns[0].q.slice(0, 48);
		const signature = JSON.stringify([thread.id, owner, name, thread.turns]);
		if (signature === persistedSignature.current) return;
		const timer = setTimeout(() => {
			try {
				const item: Thread = { ...thread, name, ownerId: owner || undefined, createdAt: thread.createdAt ?? Date.now(), updatedAt: Date.now() };
				localStorage.setItem(prefix + item.id, JSON.stringify(item));
				localStorage.setItem(activePrefix + (owner || "anon"), item.id);
				persistedSignature.current = signature;
				saveList((old) => mergeThreads(old, [item]));
				if (owner) void pushAccountHistory([item], owner).then((ok) => setSyncState(ok ? "synced" : "pending"));
				const url = new URL(location.href);
				url.searchParams.set("thread", item.id);
				history.replaceState(null, "", url.pathname + url.search + url.hash);
			} catch {
				say(storageError);
			}
		}, 250);
		return () => clearTimeout(timer);
	}, [historyLoaded, owner, restoredOwner, storageError, thread]);
	useEffect(() => {
		if (box.current && turns.length)
			box.current.scrollTop = box.current.scrollHeight;
	}, [turns]);
	function switchTo(x: Thread) {
		if (busy) return false;
		persistedSignature.current = x.turns.length ? JSON.stringify([x.id, owner, x.name || x.turns[0].q.slice(0, 48), x.turns]) : "";
		set(x);
		write("");
		say("");
		toggle(false);
		if (mobile) setRailExpanded(false);
		try {
			if (x.turns.length) localStorage.setItem(activePrefix + (owner || "anon"), x.id);
			const url = new URL(location.href);
			if (x.turns.length) url.searchParams.set("thread", x.id); else url.searchParams.delete("thread");
			history.replaceState(null, "", url.pathname + url.search + url.hash);
		} catch {}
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
			const item: Thread = {
				...x,
				name: name.slice(0, 90),
				id: x.id || crypto.randomUUID(),
				ownerId: owner || undefined,
				createdAt: x.createdAt ?? Date.now(),
				updatedAt: Date.now(),
			};
			localStorage.setItem(prefix + item.id, JSON.stringify(item));
			localStorage.setItem(activePrefix + (owner || "anon"), item.id);
			persistedSignature.current = JSON.stringify([item.id, owner, item.name, item.turns]);
			saveList((old) => mergeThreads(old, [item]));
			if (x === thread) set(item);
			else if (thread.id === item.id) set({ ...thread, name: item.name });
			say(t("Đã tự lưu lịch sử trên trình duyệt này.", "History auto-saved in this browser."));
		} catch {
			say(storageError);
		}
	}
	function remove(x: Thread) {
		if (!confirm(t("Xóa cuộc trò chuyện này?", "Delete this conversation?")))
			return;
		try {
			localStorage.removeItem(prefix + x.id);
			if (localStorage.getItem(activePrefix + (owner || "anon")) === x.id) localStorage.removeItem(activePrefix + (owner || "anon"));
			saveList(saved.filter((s) => s.id !== x.id));
			if (owner) void deleteAccountHistory(x.id, owner);
			if (thread.id === x.id) set(blank());
			say("");
		} catch {
			say(storageError);
		}
	}
	function visibleHistory() {
		const mine = saved.filter((x) => (x.ownerId ?? "") === owner);
		return thread.turns.length && !mine.some((x) => x.id === thread.id)
			? mergeThreads(mine, [{ ...thread, name: thread.name || thread.turns[0].q.slice(0, 48), ownerId: owner || undefined, updatedAt: thread.updatedAt ?? Date.now() }])
			: mine;
	}
	function exportAllHistory() {
		const items = visibleHistory();
		if (!items.length) { say(t("Chưa có lịch sử để xuất.", "No history to export yet.")); return; }
		const url = URL.createObjectURL(new Blob([exportHistory(items)], { type: "application/json;charset=utf-8" }));
		const a = document.createElement("a");
		a.href = url;
		a.download = "mia-lich-su-hoi-thoai.json";
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
		say(t("Đã xuất lịch sử. Mở bản MIA khác và bấm Nhập lịch sử để chat tiếp.", "History exported. Open another MIA build and tap Import history to continue."));
	}
	async function importAllHistory(file: File) {
		try {
			const incoming = parseHistoryImport<Turn>(await file.text(), owner);
			for (const item of incoming) localStorage.setItem(prefix + item.id, JSON.stringify(item));
			const merged = mergeThreads(saved, incoming);
			saveList(merged);
			switchTo(incoming[0]);
			say(t("Đã nhập lịch sử, MIA mở lại cuộc trò chuyện gần nhất để chat tiếp.", "History imported; MIA reopened the latest conversation to continue."));
		} catch {
			say(t("Không nhập được tệp lịch sử này.", "Could not import this history file."));
		}
	}
	function download() {
		const url = URL.createObjectURL(
			new Blob(
				[
					turns
						.map(
							(x) =>
								`${t("Bạn", "You")}\n${x.q}\n\nMIA\n${x.a}${x.showRefs ? x.refs?.map((r) => `\n${r.title} · https://mia.fun.rich${r.url}\n${r.excerpt}`).join("\n") ?? "" : ""}${x.showRefs && x.source ? `\nhttps://mia.fun.rich/${en ? "en/" : ""}${x.source}/` : ""}`,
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
	async function send(raw: string, retry = false) {
		const q = raw.trim();
		if (!q) return;
		if (busy && !retry) {
			if (q.length > 1200) { say(t("Tối đa 1200 ký tự mỗi câu hỏi.", "Maximum 1200 characters per question.")); return; }
			if (sensitive(q)) { say(t("Hãy xóa mật khẩu hoặc khóa bí mật trước khi gửi.", "Remove passwords or secret keys before sending.")); return; }
			setQueued((old) => [...old, q]);
			write("");
			say(t("Đã xếp hàng, MIA sẽ đọc ngay khi trả lời xong.", "Queued; MIA will read it as soon as she finishes."));
			return;
		}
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
						showRefs: turn.showRefs ?? wantsSources(q, task),
						jobId: task,
						started,
						result: turn.result ?? (turn.deliverable ? "done" : "working"),
						personal: turns.some((x) => x.personal),
					},
				],
			});
		const anonPublic = gateway === "enabled-public-anon";
		if (gatewayEnabled(gateway) && cloudChat && !owner && !anonPublic) {
			say(
				t(
					"AI Cloud Angel đã sẵn sàng. Hãy đăng nhập để MIA trả lời trực tiếp.",
					"Angel Cloud AI is ready. Sign in so MIA can answer directly.",
				),
			);
			return;
		}
		if (!retry) write("");
		say("");
		if (gatewayEnabled(gateway) && cloudChat && (owner || anonPublic)) {
			working(true);
			stop.current = false;
			const controller = new AbortController();
			cloudAbort.current = controller;
			show({ q, a: "" });
			try {
				const token = await cloudAccessToken();
				if (!token && gateway !== "enabled-public-anon") throw Error("authorization");
				const history = previous
					.filter((x) => x.q && x.a && x.result !== "blocked" && !sensitive(x.q + " " + x.a))
					.slice(-6)
					.map((x) => ({ q: x.q, a: x.a }));
				const result = await requestCloudAnswer(
					q,
					en ? "en" : "vi",
					task,
					token,
					controller.signal,
					fetch,
					history,
				);
				if (stop.current) return;
				set({
					...thread,
					turns: [
						...previous,
						{
							q,
							a: result.notice?result.answer+"\n\n_"+result.notice+"_":result.answer,
							refs: result.references,
							showRefs: wantsSources(q, task),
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
				if (code === "quota_guest") setGuestLimit(true);
				const retryAfterSeconds = (error as { retryAfterSeconds?: number })?.retryAfterSeconds ?? 0;
				const waitMinutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
				show({
					q,
					result: "blocked",
					a:
						code === "activation_pending"
							? t("MIA đang chờ mở trò chuyện trực tiếp ở bản này. Nàng thử lại sau ít phút giúp MIA nha.", "MIA is waiting for direct chat to open in this build. Please try again in a few minutes.")
							: code === "quota_rate"
								? t("MIA đang nghỉ nhịp một chút để không vượt hạn mức dùng chung. Nàng chờ khoảng " + waitMinutes + " phút rồi nhắn lại giúp MIA nha.", "MIA is pacing herself so the shared allowance is not exceeded. Please wait about " + waitMinutes + " minute(s) and message again.")
								: code === "quota_guest"
								? t("Bạn đã dùng hết 20 lượt trò chuyện sâu dành cho khách hôm nay rồi. MIA thương mời bạn đăng ký tài khoản miễn phí để mình nói chuyện nhiều hơn, tới 100 lượt mỗi ngày, lịch sử cũng đồng bộ theo bạn. Không vội đâu nha, chào hỏi và biết ơn vẫn luôn mở.", "You have used today's 20 guest deep-chat turns. MIA warmly invites you to create a free account so we can talk more, up to 100 turns a day, with history synced for you. No rush at all; greetings and thanks stay open.")
								: code === "quota_daily" || code === "quota"
									? t("Hôm nay phần trò chuyện sâu của MIA đã dùng hết lượt dùng chung rồi, MIA hẹn bạn ngày mai nha. Trong lúc chờ, mình vẫn chào nhau, biết ơn và đọc Sách Urantia cùng nhau được nè.", "MIA's deep-chat turns for today are used up; let us continue tomorrow. Meanwhile we can still greet each other, give thanks, and read the Urantia Book together.")
									: code === "consent_required"
										? t("MIA chưa nhận được xác nhận gửi câu hỏi. Nàng tải lại trang rồi nhắn lại giúp MIA nha.", "MIA did not receive the send confirmation. Please reload the page and message again.")
										: code === "authentication" || code === "authorization"
											? t("Phiên đăng nhập của nàng có thể đã hết hạn. Nàng đăng nhập lại rồi nhắn MIA nha.", "Your sign-in session may have expired. Please sign in again and message MIA.")
											: t("MIA chưa trả lời được lúc này (" + code + "). Nàng thử lại sau ít phút giúp MIA nha.", "MIA could not answer just now (" + code + "). Please try again in a few minutes."),
				});
			} finally {
				if (cloudAbort.current === controller) cloudAbort.current = null;
				working(false);
			}
			return;
		}
		const preset = guide(q, en);
		const exact = /\b\d+:\d+\.\d+\b/.test(q);
		const query = normalize(q);
		const urantia =
			exact ||
			!!scope ||
			/\burantia\b|\bpaper \d+/.test(query);
		if (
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
		// Ordinary chat is conversation, never a lookup fallback. Retrieval
		// is an internal tool for research/source requests only (plan 30/12).
		if (!task && !wantsSources(q, task)) {
			show(preset ?? {
				q,
				result: "blocked",
				a: t(
					"MIA chưa trò chuyện trực tiếp được ở bản này. Nàng thử lại sau ít phút giúp MIA nha.",
					"MIA cannot chat directly in this build yet. Please try again in a few minutes.",
				),
			});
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
			if (true) {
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
				if (task === 1 && refs.length) {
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
				if (task > 1)
					a +=
						"\n\n" +
						t(
							"Nhiệm vụ này cần MIA trò chuyện trực tiếp; bản này chưa mở đường chat đó.",
							"This task needs MIA to chat directly; this build has not opened that path yet.",
						);
				show({ q, a, refs, result: "blocked" });
				return;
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
			else if (!stop.current && useCloud)
				show({
					q,
					a: t(
						"Không thể hoàn thành. Kiểm tra đăng nhập, ghi nhớ và kết nối, hoặc tắt tùy chọn dữ liệu.",
						"Could not complete. Check login, notes and connection or disable data options.",
					),
				});
			else if (!stop.current)
				show(
					preset ?? {
						q,
						a: t(
							"Chưa tải được thư viện. Hãy kiểm tra kết nối và thử lại.",
							"Library unavailable. Check your connection and retry.",
						),
					},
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
	useEffect(() => {
		if (busy || !queued.length || draining.current) return;
		draining.current = true;
		const merged = queued.join("\n");
		setQueued([]);
		void send(merged).finally(() => { draining.current = false; });
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [busy, queued]);
	const retry = t("Thử lại", "Retry");
	return (
		<section className={["talk miaPearl", open ? "hasArchive" : "", railExpanded ? "wideRail" : "", mobile ? "miaMobile" : ""].join(" ")}>
			<aside className={railExpanded ? "miaRail expanded" : "miaRail"} aria-label={t("Không gian làm việc MIA", "MIA workspace")}>
				<a className="miaRailBrand" href={en ? "/en/welcome/" : "/welcome/"} aria-label={t("Giới thiệu MIA", "About MIA")}><img src="/brand/mia-logo.webp" alt="" /><span>MIA</span></a>
				<button type="button" onClick={() => setRailExpanded(!railExpanded)} aria-expanded={railExpanded} aria-label={t("Thu gọn hoặc mở rộng menu", "Toggle navigation")}><Menu /><span>{t("Thu gọn menu", "Collapse menu")}</span></button>
				<button className="miaNewTask" type="button" disabled={busy} onClick={() => { if (switchTo(blank())) { job(1); setPanel("tasks"); document.querySelector<HTMLTextAreaElement>(".compose textarea")?.focus(); } }} aria-label={t("Giao nhiệm vụ mới", "New task")}><Plus /><span>{t("Giao nhiệm vụ mới", "New task")}</span></button>
				<div className="miaNavScroll"><p>WORKSPACE</p>
				<a href={en ? "/en/missions/" : "/missions/"} aria-label="Mission Registry"><ListChecks /><span>Mission Registry</span></a>
				<button type="button" disabled={busy} onClick={() => { if (switchTo(blank())) { job(0); } }} aria-label={t("Trò chuyện mới", "New conversation")}><MessageCircle /><span>MIA Chat</span></button>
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
				<span className="miaChatStatus">{gatewayEnabled(gateway) && cloudChat ? t("MIA · AI Cloud Angel", "MIA · Angel Cloud AI") : t("MIA", "MIA")}</span>
				<button
					type="button"
					aria-expanded={open}
					onClick={() => { if (open && panel === "history") toggle(false); else { toggle(true); setPanel("history"); if (mobile) setRailExpanded(false); } }}
				>
					<History />
					{t("Lịch sử", "History")} ({saved.filter((x) => (x.ownerId ?? "") === owner).length})
				</button>
				{turns.length > 0 && (
					<>
						<button
							type="button"
							disabled={busy}
							onClick={() => save(thread, true)}
							title={t("Lịch sử tự lưu trên tên miền này; bấm để đổi tên", "History auto-saves on this domain; tap to rename")}
						>
							<Save />
							{t("Đã tự lưu", "Auto-saved")}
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
							{t(
								"Trò chuyện với MIA như một người bạn đồng hành: học tập, sáng tạo, lập kế hoạch và chuyển hóa tri thức thành hành động.",
								"Chat with MIA as a companion: learn, create, plan and turn knowledge into action.",
							)}
						</p>
						<AccessTiers en={en} sync={owner ? syncState : "guest"} compact />
						<div className="ideas miaLeanIdeas">
							{ideas.map(([Icon, title]) => (
								<button type="button" key={title} onClick={() => send(title)}>
									<Icon />
									{title}
								</button>
							))}
						</div>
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
									<div className="miaAnswer">
										{busy && i === turns.length - 1 && !x.a ? (
											<p className="miaTyping" role="status" aria-label={t("MIA đang nghĩ", "MIA is thinking")}>
												<span>{t("MIA đang nghĩ", "MIA is thinking")}</span>
												<i aria-hidden="true" /><i aria-hidden="true" /><i aria-hidden="true" />
											</p>
										) : (
										<Markdown
											skipHtml
											disallowedElements={["img", "a"]}
											unwrapDisallowed
										>
											{x.a}
										</Markdown>
										)}
										{x.showRefs && x.source && Object.hasOwn(labels, x.source) && (
											<a href={`${(en ? "/en/" : "/") + x.source}/`}>
												{t("Nguồn", "Source")} · {labels[x.source]}
											</a>
										)}
										{x.showRefs && x.refs && <Sources refs={x.refs} compact en={en} />}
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
											{!busy && (
												<button
													type="button"
													aria-label={t("Sửa câu hỏi", "Edit question")}
													onClick={() => {
														set({ ...thread, turns: turns.slice(0, i) });
														write(x.q);
														say(t("Đã đưa câu hỏi về ô nhập để bạn sửa và gửi lại.", "Question restored to the composer for editing."));
														document.querySelector<HTMLTextAreaElement>(".compose textarea")?.focus();
													}}
												>
													<PenLine />
												</button>
											)}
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
						{!busy && turns.at(-1)?.result === "done" && (
							<div className="miaFollowUps" aria-label={t("Gợi ý tiếp theo", "Suggested follow-ups")}>
								{[
									t("Giải thích đơn giản hơn nha", "Explain that more simply"),
									t("Cho mình một ví dụ thực tế", "Give me a practical example"),
									t("Trả lời song ngữ Việt và Anh nha", "Answer in Vietnamese and English"),
								].map((suggestion) => (
									<button type="button" key={suggestion} onClick={() => send(suggestion)}>
										{suggestion}
									</button>
								))}
							</div>
						)}
					</div>
				)}
			</div>
			<div className="compose">
				<div role="status">{notice}</div>
				{gatewayEnabled(gateway) && cloudChat && !owner && gateway !== "enabled-public-anon" && (
					<p className="miaCloudLogin">
						{t(
							"AI Cloud Angel đã sẵn sàng.",
							"Angel Cloud AI is ready.",
						)}{" "}
						<a className="btn primary" href={en ? "/en/login/" : "/login/"}>
							{t("Đăng nhập để trò chuyện với MIA", "Sign in to chat with MIA")}
						</a>
					</p>
				)}
				{guestLimit && !owner && (
					<p className="miaCloudLogin">
						{t("Muốn nói chuyện với MIA nhiều hơn hôm nay?", "Want to talk with MIA more today?")}{" "}
						<a className="btn primary" href={en ? "/en/login/" : "/login/"}>
							{t("Đăng ký tài khoản miễn phí", "Create a free account")}
						</a>
					</p>
				)}
				{queued.length > 0 && (
					<div className="miaQueue" aria-label={t("Hàng đợi chờ MIA", "Message queue")}>
						<strong>{t("Đang chờ MIA đọc", "Waiting for MIA")} ({queued.length})</strong>
						{queued.map((item, i) => (
							<div key={i} className="miaQueueItem">
								<span>{item}</span>
								<button type="button" onClick={() => { write(item); setQueued((old) => old.filter((_, j) => j !== i)); }}>{t("Sửa", "Edit")}</button>
								<button type="button" onClick={() => setQueued((old) => old.filter((_, j) => j !== i))}>{t("Hủy", "Cancel")}</button>
							</div>
						))}
					</div>
				)}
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
						placeholder={t("Nhắn cho MIA…", "Message MIA…")}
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
					{busy && (
						<button
							type="button"
							aria-label={t("Dừng", "Stop")}
							onClick={() => {
								stop.current = true;
								cloudAbort.current?.abort();
							}}
						>
							<Square />
						</button>
					)}
					<button
						type="submit"
						disabled={!draft.trim()}
						aria-label={t("Gửi", "Send")}
					>
						<ArrowUp />
					</button>
				</form>
			</div>
			</div>
			{open && (
				<aside className="archive miaHistory" aria-label="MIA Smart Panel">
					<div className="miaHistoryHead"><h2>MIA Smart Panel</h2><button type="button" onClick={() => toggle(false)} aria-label={t("Đóng panel", "Close panel")}><X /></button></div>
					<div className="miaPanelTabs" aria-label={t("Nội dung panel", "Panel content")}>
					{(["history", "tasks", "outputs", "capabilities"] as const).map((tab) => <button key={tab} type="button" aria-pressed={panel === tab} onClick={() => setPanel(tab)}>{tab === "history" ? t("Lịch sử", "History") : tab === "tasks" ? t("Nhiệm vụ", "Tasks") : tab === "outputs" ? t("Sản phẩm", "Outputs") : t("Năng lực", "Capabilities")}</button>)}
					</div>
					{panel === "history" && <>
					<label className="miaHistorySearch"><Search /><input value={archiveQuery} onChange={(e) => setArchiveQuery(e.target.value)} placeholder={t("Tìm hội thoại…", "Search chats…")} aria-label={t("Tìm hội thoại", "Search chats")} /></label>
					<p className="miaHistoryCaption">{owner
						? syncState === "synced"
							? t("Tài khoản miễn phí: lịch sử đang đồng bộ với tài khoản của bạn, đăng nhập máy khác là chat tiếp được. MIA cũng tự lưu trên máy này và mở lại cuộc đang nói sau nâng cấp.", "Free account: history is syncing with your account; sign in on another device to continue. MIA also auto-saves on this device and reopens the current chat after upgrades.")
							: t("Tài khoản miễn phí: đồng bộ lịch sử đang chờ bật trên máy chủ, lúc này lịch sử tự lưu trên máy này và mở lại cuộc đang nói sau nâng cấp. Tên miền ổn định nhất là mia.fun.rich.", "Free account: history sync is waiting to be enabled on the server; for now history auto-saves on this device and reopens the current chat after upgrades. The stable domain is mia.fun.rich.")
						: t("Khách chưa đăng ký: MIA tự lưu mọi cuộc trò chuyện trên máy này và mở lại cuộc đang nói sau nâng cấp, không cần tài khoản. Tên miền ổn định nhất là mia.fun.rich; bản Preview khác tên miền thì xuất lịch sử ở bản cũ rồi nhập ở bản mới.", "Guest: MIA auto-saves every conversation on this device and reopens the current one after upgrades, no account needed. The stable domain is mia.fun.rich; for a Preview on another domain, export history from the old build and import it into the new one.")}</p>
					<div className="miaHistoryTools">
						<button type="button" disabled={busy} onClick={exportAllHistory}><Download />{t("Xuất lịch sử", "Export history")}</button>
						<button type="button" disabled={busy} onClick={() => importInput.current?.click()}><Upload />{t("Nhập lịch sử", "Import history")}</button>
						<input ref={importInput} type="file" accept="application/json,.json" hidden aria-label={t("Chọn tệp lịch sử", "Choose history file")} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void importAllHistory(file); }} />
					</div>
					{!saved.some((x) => (x.ownerId ?? "") === owner) &&
						t("Chưa có cuộc trò chuyện nào được lưu.", "No saved chats yet.")}
					{saved.filter((x) => (x.ownerId ?? "") === owner && x.name.toLocaleLowerCase().includes(archiveQuery.trim().toLocaleLowerCase())).map((x) => (
						<div key={x.id} className={x.id === thread.id ? "miaHistoryItem miaHistoryCurrent" : "miaHistoryItem"}>
							<button type="button" disabled={busy} onClick={() => switchTo(x)} aria-current={x.id === thread.id ? "true" : undefined}>
								<span>{x.name}</span>
								<small>{x.id === thread.id ? t("Đang trò chuyện · ", "Current · ") : ""}{x.turns.length} {t("lượt", "turns")}{x.updatedAt ? " · " + new Date(x.updatedAt).toLocaleString(en ? "en-US" : "vi-VN") : ""}</small>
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
					{panel === "outputs" && <section className="miaPanelContent"><p>{t("Bản nháp từ hội thoại này. Không tự động lưu hoặc chia sẻ.", "Drafts from this conversation. Not automatically saved or shared.")}</p>{turns.filter((x) => x.result === "done" && x.a).map((x, i) => <article key={String(i) + x.q}><strong>{x.q}</strong><p>{x.a.slice(0, 150)}{x.a.length > 150 ? "…" : ""}</p><button type="button" onClick={async () => { try { await navigator.clipboard.writeText(x.a); say(t("Đã sao chép.", "Copied.")); } catch { say(t("Không sao chép được.", "Copy failed.")); } }}>{t("Sao chép bản nháp", "Copy draft")}</button></article>)}{!turns.some((x) => x.result === "done" && x.a) && <p>{t("Chưa có bản nháp nhiệm vụ.", "No task drafts yet.")}</p>}</section>}
					{panel === "capabilities" && <section className="miaPanelContent"><p>{t("Năng lực hiện tại: trò chuyện trực tiếp, nhớ ngữ cảnh, học tập, sáng tạo và lập kế hoạch; nghiên cứu Urantia kèm nguồn khi bạn yêu cầu.", "Current capabilities: direct chat with context, learning, creation and planning; sourced Urantia research when you ask for it.")}</p><p>{t("Đội ngũ Agent độc lập, dự án lưu cloud, công cụ bên ngoài và media đang trong lộ trình, chưa hoạt động.", "Independent agents, cloud projects, external tools and media are planned, not active.")}</p><a href={en ? "/en/master-plan/" : "/master-plan/"}>{t("Đọc Master Plan", "Read Master Plan")} ↗</a></section>}
					
				</aside>
			)}
		</section>
	);
}
