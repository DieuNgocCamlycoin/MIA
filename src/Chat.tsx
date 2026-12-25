import { sensitive } from "./privacy";
import { connect } from "./Account";
import { validateKey } from "./backend";
import { Sources } from "./Foundation";
import { cloud, published, memories, watchUser } from "./Cloud";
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
type Thread = { id: string; name: string; turns: Turn[] };
const prefix = "mia:chat:1:";
const blank = (): Thread => ({ id: "", name: "", turns: [] });
const model = "Qwen2.5-1.5B-Instruct-q4f32_1-MLC";

function guide(text: string, en: boolean): Turn | undefined {
	const { t, about, vision, missions, values, pillars } = content(en);
	const q = text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
	const answer = (a: string, source?: string) => ({ q: text, a, source });
	const list = (items: string[]) => items.map((x) => `- ${x}`).join("\n");
	if (/^(chao|xin chao|chao mia|xin chao mia|hello|hi|hey|hello mia|hi mia)[ !?.]*$/.test(q))
		return answer(t("Chào bạn! MIA rất vui được gặp bạn. ❤️ Hôm nay bạn muốn tìm hiểu hay sáng tạo điều gì cùng MIA? MIA đang ở chế độ hướng dẫn; hãy bật AI trên thiết bị để trò chuyện tự do.", "Hello! MIA is happy to meet you. ❤️ What would you like to explore or create today? MIA is in guide mode; enable on-device AI for open conversation."));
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
	const [draft, write] = useState("");
	const [notice, say] = useState("");
	const [progress, loading] = useState<number | null>(null);
	const [engine, enable] = useState<MLCEngine>();
	const [serverReady, setServerReady] = useState(false);
	const [server, setServer] = useState(false);
	const requestAbort = useRef<AbortController | null>(null);
	useEffect(() => {
		let live = true;
		fetch("/api/mia-chat", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(x => { if (live) setServerReady(x?.available === true); }).catch(() => {});
		return () => { live = false; requestAbort.current?.abort(); };
	}, []);
	const [task, job] = useState(0);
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
					(x) => x && typeof x.name === "string" && Array.isArray(x.turns),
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
		if (busy) return;
		if (
			turns.length &&
			!saved.includes(thread) &&
			!confirm(t("Bỏ nội dung chưa lưu?", "Discard unsaved messages?"))
		)
			return;
		set(x);
		write("");
		say("");
		toggle(false);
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
			!server &&
			!useCloud &&
			!task &&
			preset &&
			!urantia &&
			/^(chao|xin chao|chao mia|xin chao mia|hello|hi|hey|hello mia|hi mia|8 nguyen tac|8 gia tri lovehub|8 lovehub values|8 principles|mia la ai|who is mia|su menh cua mia|mia s mission|thuc hanh biet on|practice gratitude)$/.test(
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
			if (server && !exact) {
				if (turns.some(x => x.personal) || memo || useMemory) throw new Error("private_context");
				const key = validateKey(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);
				if (!key) throw new Error("login_required");
				const client = await connect(key);
				const { data } = await client.auth.getSession();
				if (!data.session) throw new Error("login_required");
				const controller = new AbortController();
				requestAbort.current = controller;
				const response = await fetch("/api/mia-chat", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session.access_token}` }, signal: AbortSignal.any([controller.signal, AbortSignal.timeout(60000)]), body: JSON.stringify({ en, question: q, history: previous.filter(x => !x.personal).slice(-3).map(x => ({q:x.q.slice(0,500),a:x.a.slice(0,1000)})), references: refs.slice(0,2).map(x => ({title:x.title.slice(0,120),excerpt:x.excerpt.slice(0,1200)})) }) });
				const payload = await response.json();
				if (stop.current) return;
				if (!response.ok || typeof payload.answer !== "string") throw new Error(payload.error || "unavailable");
				show({ q, a: payload.answer, refs: refs.slice(0,2), result:"done", ...(task ? {deliverable:task} : {}) });
				return;
			}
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
						"MIA đang ở chế độ tra cứu và chưa tìm thấy nguồn phù hợp. Để trò chuyện tự do, hãy chọn Bật AI trên thiết bị.",
						"Guide mode found no matching source. Enable on-device AI for open conversation.",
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
		} catch (error) {
			if (!stop.current && server) {
				const reason = error instanceof Error ? error.message : "";
				show({q, result:"failed", a: reason === "daily_limit" ? t("Đã hết hạn mức AI hôm nay.", "Daily AI quota exhausted.") : reason === "login_required" || reason === "pilot_access_only" ? t("AI máy chủ yêu cầu tài khoản thử nghiệm được cấp quyền. Vui lòng đăng nhập.", "Server AI requires an authorized pilot account. Please sign in.") : t("AI máy chủ chưa phản hồi. Hãy thử lại hoặc chuyển sang tra cứu.", "Server AI unavailable. Retry or switch to guide mode.")});
			} else if (!stop.current && task)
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
			if (stop.current && task)
				set((old) => ({
					...old,
					turns: old.turns.map((x) =>
						x.started === started ? { ...x, result: "stopped" as const } : x,
					),
				}));
			requestAbort.current = null;
			if (stop.current) say(t("Đã dừng.", "Stopped."));
			working(false);
		}
	}
	const retry = t("Thử lại", "Retry");
	return (
		<section className="talk">
			<div className="talkBar">
				<button type="button" disabled={busy} onClick={() => switchTo(blank())}>
					<Plus />
					{t("Trò chuyện mới", "New chat")}
				</button>
				<button
					type="button"
					aria-expanded={open}
					onClick={() => toggle(!open)}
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
			{open && (
				<div className="archive">
					{!saved.length &&
						t("Chưa có cuộc trò chuyện nào được lưu.", "No saved chats yet.")}
					{saved.map((x) => (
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
				</div>
			)}
			<div className="scrollTalk" ref={box}>
				{!turns.length ? (
					<div className="welcome">
						<img src="/brand/mia-hero.webp" alt="" width="106" height="106" />
						<h1>{t("Chào bạn, MIA đây!", "Hello, I’m MIA!")}</h1>
						<p>
							{engine
								? t(
										"Hôm nay bạn muốn cùng MIA khám phá điều gì?",
										"What shall we explore today?",
									)
								: t(
										"Chào mừng bạn! Bật AI trên thiết bị để trò chuyện tự do, hoặc tìm hiểu thư viện MIA.",
										"Search the MIA library or enable AI for open conversation.",
									)}
						</p>
						<div className="ideas">
							{ideas.slice(0, 3).map(([Icon, title]) => (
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
										{x.refs && x.refs.length > 0 && (
											<details className="chatSources">
												<summary>{t("Nguồn tham khảo", "References")} ({x.refs.length})</summary>
												<Sources refs={x.refs} />
											</details>
										)}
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
				<details className="chatOptions">
					<summary>{t("Tùy chọn trò chuyện", "Chat options")}</summary>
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
								if (memo && memo !== text.trim())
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
								onChange={(e) => remember(e.target.checked)}
							/>{" "}
							{t(
								"Dùng ghi nhớ cá nhân (không lưu hội thoại trên máy)",
								"Use personal notes (local save disabled)",
							)}
						</label>
					)}
					</div>
				</details>
				<div className="modelBar">
					{serverReady && <button type="button" disabled={busy || !!engine || !!memo || useMemory || turns.some(x => x.personal)} onClick={() => { if (server) setServer(false); else if (confirm(t("Gửi câu hỏi, tối đa 3 lượt gần nhất và đoạn nguồn tới AI máy chủ Cloudflare? Không gửi thông tin bí mật.", "Send your question, up to 3 recent turns and source excerpts to Cloudflare AI? Do not send secrets."))) setServer(true); }}><Sparkles />{server ? t("AI máy chủ: Bật", "Server AI: On") : t("Bật AI máy chủ", "Enable server AI")}</button>}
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
						disabled={busy || server || progress !== null}
						onClick={() => {
							if (engine) {
								enable(undefined);
								note("");
								remember(false);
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
							engine || server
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
								engine?.interruptGenerate();
								requestAbort.current?.abort();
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
		</section>
	);
}
