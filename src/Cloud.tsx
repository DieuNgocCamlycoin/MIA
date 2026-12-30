import { sensitive } from "./privacy";
import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { connect } from "./Account";
import { validateKey } from "./backend";
import type { Citation } from "./knowledge";
import { rowToThread, threadToRow, type StoredThread } from "./chat-history";
const key = validateKey(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);
export const cloud = Boolean(
	key && import.meta.env.VITE_MIA_CLOUD === "enabled",
);
type Revision = {
	id: string;
	document_id: string;
	revision: number;
	title: string;
	body: string;
	topic: string;
	source: string;
	lang: string;
	created_at: string;
};
type EventRow = {
	event: number;
	document_id: string;
	revision_id: string | null;
	created_at: string;
};
export async function published(q: string): Promise<Citation[]> {
	if (!key || !cloud) return [];
	const db = await connect(key);
	const { data, error } = await db
		.rpc("mia_search", { q: q.slice(0, 160) })
		.abortSignal(AbortSignal.timeout(5000));
	if (error) throw error;
	return (data as Revision[]).map((x) => ({
		title: `${x.title} · v${x.revision}`,
		excerpt: x.body,
		lang: x.lang,
		url: `/lesson/?id=${x.id}`,
	}));
}
export async function watchUser(change: (id: string) => void) {
	if ((!cloud && !cloudChat) || !key) return;
	const db = await connect(key);
	return db.auth.onAuthStateChange((_, session) =>
		change(session?.user.id ?? ""),
	).data.subscription;
}
// Cloud chat stays off unless this deployment is explicitly built for it AND
// the gateway reports enabled AND the user consents in the composer. It only
// needs the publishable key for sign-in; it must NOT depend on VITE_MIA_CLOUD
// (the separate cloud-data flag), or a pilot built with only
// VITE_MIA_CLOUD_CHAT=enabled silently falls back to knowledge lookup.
export const cloudChat = Boolean(
	key && import.meta.env.VITE_MIA_CLOUD_CHAT === "enabled",
);
export async function cloudAccessToken(): Promise<string> {
	if (!key || !cloudChat) return "";
	const db = await connect(key);
	const { data, error } = await db.auth.getSession();
	if (error || !data.session?.user.id) return "";
	return data.session.access_token ?? "";
}
export async function memories(owner: string) {
	if (!key || !cloud) return "";
	const db = await connect(key);
	const { data, error } = await db
		.from("mia_memory")
		.select("note")
		.eq("owner_id", owner)
		.order("created_at", { ascending: false })
		.limit(5)
		.abortSignal(AbortSignal.timeout(5000));
	if (error || !data.length) throw Error("Memory unavailable");
	return data
		.map((x) => x.note)
		.join("\n")
		.slice(0, 600);
}
async function extract(file: File) {
	if (file.size > 12 * 1024 * 1024) throw Error("12 MB");
	if (/\.docx$/i.test(file.name)) {
		const mammoth = await import("mammoth");
		return (
			await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })
		).value;
	}
	if (/\.pdf$/i.test(file.name)) {
		const pdf = await import("pdfjs-dist");
		pdf.GlobalWorkerOptions.workerSrc = (
			await import("pdfjs-dist/build/pdf.worker.min.mjs?url")
		).default;
		const task = pdf.getDocument({ data: await file.arrayBuffer() });
		const doc = await task.promise;
		try {
			const pages = [];
			for (let i = 1; i <= doc.numPages; i++) {
				const page = await doc.getPage(i);
				pages.push(
					(await page.getTextContent()).items
						.map((x) => ("str" in x ? x.str : ""))
						.join(" "),
				);
			}
			return pages.join("\n\n");
		} finally {
			await task.destroy();
		}
	}
	if (!/\.(md|txt)$/i.test(file.name)) throw Error("format");
	return file.text();
}
export function CloudPage({ en, id }: { en: boolean; id: string }) {
	const [db, setDB] = useState<SupabaseClient>();
	const [uid, user] = useState("");
	const [lesson, view] = useState<Revision>();
	const t = (vi: string, eng: string) => (en ? eng : vi);
	useEffect(() => {
		if (!cloud || !key) return;
		let live = true,
			off: (() => void) | undefined;
		connect(key).then((client) => {
			if (!live) return;
			setDB(client);
			const { data } = client.auth.onAuthStateChange((_, s) =>
				user(s?.user.id ?? ""),
			);
			off = () => data.subscription.unsubscribe();
			if (id === "lesson")
				client
					.rpc("mia_search", {
						q: "",
						item: new URLSearchParams(location.search).get("id"),
					})
					.then(({ data }) => view(data?.[0]));
		});
		return () => {
			live = false;
			off?.();
		};
	}, [id]);
	if (!cloud)
		return (
			<p>
				{t(
					"Chức năng này đang chờ kích hoạt kết nối dữ liệu bảo mật.",
					"Secure data connection pending activation.",
				)}
			</p>
		);
	if (id === "lesson")
		return lesson ? (
			<div className="desk">
				<h2>{lesson.title}</h2>
				{lesson.source} · v{lesson.revision}
				<div style={{ whiteSpace: "pre-wrap" }}>{lesson.body}</div>
			</div>
		) : (
			<p>{t("Đang tải hoặc bài đã được rút.", "Loading or withdrawn.")}</p>
		);
	if (!db || !uid)
		return (
			<a className="btn primary" href={en ? "/en/login/" : "/login/"}>
				{t("Đăng nhập", "Sign in")}
			</a>
		);
	return (
		<div className="desk" key={uid}>
			{id === "admin" ? (
				<Admin db={db} uid={uid} />
			) : (
				<Memory db={db} en={en} />
			)}
		</div>
	);
}
function Memory({ db, en }: { db: SupabaseClient; en: boolean }) {
	const [rows, list] = useState<{ id: string; note: string }[]>([]);
	const [status, say] = useState("");
	const t = (vi: string, eng: string) => (en ? eng : vi);
	useEffect(() => {
		let live = true;
		db.from("mia_memory")
			.select("id,note")
			.order("created_at", { ascending: false })
			.then(({ data, error }) => {
				if (live) {
					list(data ?? []);
					if (error) say("⚠");
				}
			});
		return () => {
			live = false;
		};
	}, [db]);
	async function update(id?: string, remove = false) {
		const note = remove
			? ""
			: prompt(
					t(
						"Điều bạn đồng ý lưu trong tài khoản (tối đa 600 ký tự)",
						"Note you consent to save (600 characters max)",
					),
					rows.find((r) => r.id === id)?.note ?? "",
				)?.trim();
		if (remove && !confirm(t("Xóa ghi nhớ?", "Delete note?"))) return;
		if (!remove && (!note || note.length > 600)) return;
		if (note && sensitive(note)) {
			say(
				t("Không lưu mật khẩu hoặc khóa bí mật.", "Do not save credentials."),
			);
			return;
		}
		const table = db.from("mia_memory");
		const { error } = await (remove
			? table.delete().eq("id", id)
			: id
				? table.update({ note }).eq("id", id)
				: table.insert({ note }));
		if (error) say(t("Không thể cập nhật.", "Update failed."));
		else location.reload();
	}
	return (
		<>
			<p>
				{t(
					"Chỉ lưu ghi chú bạn tự thêm. AI trên máy chỉ đọc khi bạn bật bộ nhớ trong chat. Không lưu mật khẩu.",
					"Only notes you add are stored. Enable memory in chat to use them on device. Never store passwords.",
				)}
			</p>
			<button className="btn primary" type="button" onClick={() => update()}>
				{t("Đồng ý lưu ghi nhớ mới", "Add and consent to storage")}
			</button>
			{rows.map((x) => (
				<div className="reference" key={x.id}>
					{x.note}
					<div className="row">
						<button type="button" onClick={() => update(x.id)}>
							{t("Sửa", "Edit")}
						</button>
						<button type="button" onClick={() => update(x.id, true)}>
							{t("Xóa", "Delete")}
						</button>
					</div>
				</div>
			))}
			<div role="status">{status}</div>
		</>
	);
}
const empty = { title: "", source: "", topic: "", lang: "vi", body: "" };
function Admin({ db, uid }: { db: SupabaseClient; uid: string }) {
	const [allowed, allow] = useState<boolean>();
	const [rows, list] = useState<Revision[]>([]);
	const [events, log] = useState<EventRow[]>([]);
	const [form, edit] = useState(empty);
	const [selected, pick] = useState<Revision>();
	const [test, query] = useState("");
	const [status, say] = useState("");
	const [busy, work] = useState(false);
	useEffect(() => {
		let live = true;
		db.from("mia_admins")
			.select("user_id")
			.eq("user_id", uid)
			.maybeSingle()
			.then(async ({ data }) => {
				if (!live) return;
				allow(!!data);
				if (!data) return;
				const [r, e] = await Promise.all([
					db
						.from("mia_revisions")
						.select("*")
						.order("revision", { ascending: false }),
					db
						.from("mia_publications")
						.select("*")
						.order("event", { ascending: false }),
				]);
				if (live) {
					if (r.error || e.error) say("Không tải được nhật ký.");
					list(r.data ?? []);
					log(e.data ?? []);
				}
			});
		return () => {
			live = false;
		};
	}, [db, uid]);
	if (!allowed)
		return (
			<p>{allowed === false ? "Tài khoản chưa có quyền quản trị." : "…"}</p>
		);
	function change(x?: Revision) {
		pick(x);
		edit(
			x
				? {
						title: x.title,
						source: x.source,
						lang: x.lang,
						body: x.body,
						topic: x.topic,
					}
				: empty,
		);
		say("");
	}
	async function act(kind: "draft" | "publish" | "withdraw") {
		if (busy) return;
		if (
			kind !== "draft" &&
			(!selected ||
				!confirm(
					kind === "publish"
						? "Phê duyệt và công khai đúng phiên bản đã lưu này?"
						: "Rút tài liệu khỏi kho công khai?",
				))
		)
			return;
		work(true);
		const { error } =
			kind === "draft"
				? await db
						.from("mia_revisions")
						.insert({ ...form, document_id: selected?.document_id })
				: await db.from("mia_publications").insert({
						document_id: selected?.document_id,
						revision_id: kind === "publish" ? selected?.id : null,
					});
		if (error) {
			work(false);
			say("Không thể cập nhật. Kiểm tra quyền và độ dài văn bản.");
		} else location.reload();
	}
	const clean =
		selected &&
		Object.keys(empty).every(
			(k) =>
				form[k as keyof typeof empty] === selected[k as keyof typeof empty],
		);
	return (
		<>
			<div className="row">
				<button type="button" onClick={() => change()}>
					＋ Bài mới
				</button>
				<select
					aria-label="Phiên bản"
					value={selected?.id ?? ""}
					onChange={(e) => change(rows.find((x) => x.id === e.target.value))}
				>
					<option value="">Bản nháp mới</option>
					{rows.map((r) => (
						<option key={r.id} value={r.id}>
							{events.find((e) => e.document_id === r.document_id)
								?.revision_id === r.id
								? "✓ "
								: ""}
							v{r.revision} · {r.title}
						</option>
					))}
				</select>
			</div>
			<form
				onSubmit={(e) => {
					e.preventDefault();
					void act("draft");
				}}
			>
				<label>
					Nhập tệp dưới 12 MB
					<input
						disabled={busy}
						type="file"
						accept=".txt,.md,.docx,.pdf"
						onChange={async (e) => {
							const f = e.target.files?.[0];
							if (!f) return;
							work(true);
							try {
								const body = await extract(f);
								if (!body.trim() || body.length > 200000) throw Error();
								edit({ ...form, body, source: f.name });
								say("Hãy đối chiếu văn bản trước khi lưu.");
							} catch {
								say(
									"Không đọc được tệp. Kiểm tra định dạng, lớp chữ và giới hạn 200.000 ký tự.",
								);
							} finally {
								work(false);
							}
						}}
					/>
				</label>
				{(["title", "topic", "source"] as const).map((k) => (
					<label key={k}>
						{{ title: "Tiêu đề", topic: "Chủ đề", source: "Nguồn" }[k]}
						<input
							required
							value={form[k]}
							onChange={(e) => edit({ ...form, [k]: e.target.value })}
						/>
					</label>
				))}
				<select
					aria-label="Ngôn ngữ bài"
					value={form.lang}
					onChange={(e) => edit({ ...form, lang: e.target.value })}
				>
					<option value="vi">Tiếng Việt</option>
					<option value="en">English</option>
				</select>
				<textarea
					required
					rows={10}
					maxLength={200000}
					placeholder="Nội dung bài học"
					value={form.body}
					onChange={(e) => edit({ ...form, body: e.target.value })}
				/>
				<input
					placeholder="Thử tìm cụm từ trong bài"
					value={test}
					onChange={(e) => query(e.target.value)}
				/>
				{test && (
					<output>
						{form.body.toLowerCase().split(test.toLowerCase()).length - 1} kết
						quả
					</output>
				)}
				<div className="row">
					<button className="btn secondary" type="submit" disabled={busy}>
						Lưu phiên bản mới
					</button>
					{clean && (
						<>
							<button
								className="btn primary"
								type="button"
								disabled={busy}
								onClick={() => act("publish")}
							>
								Duyệt / khôi phục v{selected.revision}
							</button>
							<button
								type="button"
								disabled={busy}
								onClick={() => act("withdraw")}
							>
								Rút bài
							</button>
						</>
					)}
				</div>
			</form>
			<div role="status">{status}</div>
			<details>
				<summary>Nhật ký nhập và xuất bản</summary>
				{rows.map((r) => (
					<div key={r.id}>
						{r.created_at} · Nhập v{r.revision} · {r.title}
					</div>
				))}
				{events.map((e) => (
					<div key={e.event}>
						{e.created_at} ·{" "}
						{e.revision_id
							? `Duyệt v${rows.find((x) => x.id === e.revision_id)?.revision}`
							: "Rút " +
								rows.find((x) => x.document_id === e.document_id)?.title}
					</div>
				))}
			</details>
		</>
	);
}

// Account history sync (free accounts). Returns null when the server table
// is not enabled yet, so the UI reports sync as pending instead of promising
// cross-device history that is not live.
export async function pullAccountHistory<Turn extends { q: string; a: string }>(
	owner: string,
): Promise<StoredThread<Turn>[] | null> {
	if (!key || !owner) return null;
	try {
		const db = await connect(key);
		const { data, error } = await db
			.from("mia_chat_threads")
			.select("id,owner_id,name,turns,created_at,updated_at")
			.eq("owner_id", owner)
			.order("updated_at", { ascending: false })
			.limit(200)
			.abortSignal(AbortSignal.timeout(8000));
		if (error) return null;
		return (data ?? [])
			.map((row) => rowToThread<Turn>(row, owner))
			.filter((x): x is StoredThread<Turn> => !!x && x.turns.length > 0);
	} catch {
		return null;
	}
}
export async function pushAccountHistory<Turn extends { q: string; a: string }>(
	threads: StoredThread<Turn>[],
	owner: string,
): Promise<boolean> {
	if (!key || !owner) return false;
	const rows = threads
		.map((thread) => threadToRow(thread, owner))
		.filter((row) => !!row);
	if (!rows.length) return true;
	try {
		const db = await connect(key);
		const { error } = await db
			.from("mia_chat_threads")
			.upsert(rows, { onConflict: "owner_id,id" })
			.abortSignal(AbortSignal.timeout(8000));
		return !error;
	} catch {
		return false;
	}
}
export async function deleteAccountHistory(id: string, owner: string): Promise<boolean> {
	if (!key || !owner) return false;
	try {
		const db = await connect(key);
		const { error } = await db
			.from("mia_chat_threads")
			.delete()
			.eq("owner_id", owner)
			.eq("id", id)
			.abortSignal(AbortSignal.timeout(8000));
		return !error;
	} catch {
		return false;
	}
}
