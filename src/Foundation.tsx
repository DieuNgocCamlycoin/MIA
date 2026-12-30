import { useState, useEffect } from "react";
import Markdown from "react-markdown";
import { BookOpen, Heart, Scale, Sun, Download } from "lucide-react";
import { content } from "./data";
import { lookup, exact, type Citation, type Catalog } from "./knowledge";
import "./foundation.css";
const docs = [
	[
		"constitution",
		"fun-ai-agent-constitution-vi.md",
		Scale,
		"Hiến pháp",
		"Constitution",
	],
	[
		"mission",
		"lovehub-vision-mission.txt",
		Heart,
		"Tầm nhìn & Sứ mệnh",
		"Vision & Mission",
	],
	["manifesto", "fun-kingdom-manifesto.txt", Sun, "Tuyên ngôn", "Manifesto"],
	[
		"wisdom",
		"urantia-philosophy.txt",
		BookOpen,
		"Trí tuệ Urantia",
		"Urantia Wisdom",
	],
] as const;
export const isDoc = (key: string) =>
	key === "master-plan" || docs.some((d) => d[0] === key);
export function Foundations({ en }: { en: boolean }) {
	return (
		<section className="fpanel" id="foundation">
			<h2>MIA FOUNDATION</h2>
			<p>{en ? "Four founding texts" : "Bốn nền tảng của MIA"}</p>
			<div>
				{docs.map(([id, , Icon, vi, eng], i) => (
					<a key={id} href={`${(en ? "/en/" : "/") + id}/`}>
						<Icon size={30} strokeWidth={1.5} />
						<small>
							{
								[
									"FUN AI Agent",
									"LoveHub AI Agent",
									"FUN Kingdom",
									"196 Papers",
								][i]
							}
						</small>
						{en ? eng : vi}
					</a>
				))}
			</div>
			<a href={en ? "/en/master-plan/" : "/master-plan/"}>MIA Master Plan →</a>
			{" · "}
			<a href="/knowledge/">{en ? "Knowledge library" : "Kho tri thức"} →</a>
		</section>
	);
}
export function Sources({
	refs,
	compact = false,
	en = false,
}: {
	refs: Citation[];
	compact?: boolean;
	en?: boolean;
}) {
	if (!refs.length) return null;
	const links = (r: Citation) => (
		<>
			{/^\/knowledge\/[0-9a-f]{64}\/#p\d+$/.test(r.url) && (
				<a href={r.url} target="_blank" rel="noreferrer">
					{en ? "View source ↗" : "Xem đoạn nguồn ↗"}
				</a>
			)}
			{/^\/lesson\/\?id=[a-f0-9-]{36}$/.test(r.url) && (
				<a href={r.url} target="_blank" rel="noreferrer">
					{en ? "Lesson ↗" : "Bài học ↗"}
				</a>
			)}
			{r.origin?.startsWith("https://urantia.fun.rich/") && (
				<a href={r.origin} target="_blank" rel="noreferrer">
					Urantia.fun.rich ↗
				</a>
			)}
		</>
	);
	if (compact) {
		return (
			<details className="reference referenceCompact">
				<summary>
					{en ? "References" : "Nguồn tham khảo"} · {refs.length}
				</summary>
				<div className="referenceList">
					{refs.map((r, i) => (
						<article className="referenceItem" key={r.url}>
							<strong>
								[{i + 1}] {r.title} · {r.lang.toUpperCase()}
							</strong>
							<blockquote lang={r.lang}>{r.excerpt}</blockquote>
							<div className="referenceLinks">{links(r)}</div>
						</article>
					))}
				</div>
			</details>
		);
	}
	return (
		<>
			{refs.map((r, i) => (
				<details className="reference" key={r.url} open={i === 0}>
					<summary>
						[{i + 1}] {r.title} · {r.lang.toUpperCase()}
					</summary>
					<blockquote lang={r.lang}>{r.excerpt}</blockquote>
					{links(r)}
				</details>
			))}
		</>
	);
}
export function Wisdom({ en }: { en: boolean }) {
	const { t } = content(en);
	const [english, choose] = useState(en);
	const [catalog, load] = useState<Catalog>();
	const [refs, show] = useState<Citation[]>([]);
	const [note, say] = useState("");
	const [busy, work] = useState(false);
	const [comparison, setComparison] = useState<{vi:Citation[];en:Citation[]}|null>(null);
	const [compareRef,setCompareRef]=useState("");
	const [compareBusy,setCompareBusy]=useState(false);
	const [compareNote,setCompareNote]=useState("");
	const ref = refs[0]?.title.match(/\d+:\d+\.\d+/)?.[0];
	const error = t(
		"Chưa tải được dữ liệu. Hãy thử lại.",
		"Could not load data. Retry.",
	);
	useEffect(() => {
		let active = true;
		load(undefined);
		show([]);
		say("");
		fetch(`/knowledge/urantia-${english ? "en" : "vi"}.json`)
			.then((r) => {if(!r.ok)throw Error("Catalog unavailable");return r.json()})
			.then((x) => {
				if (active) load(x);
			})
			.catch(() => {
				if (active) say(error);
			});
		return () => {
			active = false;
		};
	}, [english, error]);
	return (
		<section className="wisdom">
			<h2>{t("Đọc và đối chiếu", "Read and compare")}</h2>
			<p>
				{t(
					"Bản Việt dịch độc lập bằng AI, chỉ để nghiên cứu và chia sẻ phi thương mại. Mục Lời nói đầu trên nguồn chỉ có giới thiệu các phần. § là vị trí nội bộ. Nếu bản Việt thiếu mã, tra cứu theo mã sẽ trả về bản Anh có ghi rõ ngôn ngữ.",
					"The independent Vietnamese AI translation is for noncommercial study and sharing. The source Foreword entry only lists the parts. § marks a local position. Missing Vietnamese references fall back to labelled English text.",
				)}{" "}
				<a href="https://urantia.fun.rich/gioi-thieu">Urantia.fun.rich ↗</a>
			</p>
			<select
				disabled={busy}
				aria-label="Edition"
				value={english ? "en" : "vi"}
				onChange={(e) => choose(e.target.value === "en")}
			>
				<option value="vi">Tiếng Việt</option>
				<option value="en">English</option>
			</select>
			<select
				aria-label="Paper"
				value=""
				onChange={(e) => {
					if (e.target.value) location.assign(`/knowledge/${e.target.value}/`);
				}}
			>
				<option value="">{t("Chọn bài", "Select paper")} · 1–196</option>
				{catalog?.documents.map((d) => (
					<option key={d.id} value={d.hash}>
						{d.title}
					</option>
				))}
			</select>
			<form
				onSubmit={async (e) => {
					e.preventDefault();
					if (busy) return;
					const q = String(new FormData(e.currentTarget).get("q")).trim();
					work(true);
					show([]);
					say("…");
					try {
						const r = await lookup(q, english, true);
						show(r);
						say(
							!r.length
								? t("Chưa tìm thấy đoạn khớp.", "No matching passage.")
								: r.length > 1 && /\d+:\d+\.\d+/.test(q)
									? t(
											"Mã lặp trong nguồn. Hãy đối chiếu cả hai đoạn.",
											"Duplicate source reference. Compare both passages.",
										)
									: "",
						);
					} catch {
						say(error);
					} finally {
						work(false);
					}
				}}
			>
				<input
					name="q"
					required
					maxLength={160}
					aria-label="Urantia"
					placeholder={t("Từ khóa hoặc 1:0.1", "Keywords or 1:0.1")}
				/>
				<button type="submit" disabled={busy} className="btn primary">
					{t("Tra cứu", "Search")}
				</button>
			</form>
			<div role="status">{note}</div>
			<a
				href={`${en ? "/en" : ""}/chat/?mode=research&book=${english ? "en" : "vi"}${ref ? `&ref=${ref}` : ""}`}
			>
				{t("Nghiên cứu cùng MIA", "Research with MIA")} →
			</a>
			<Sources refs={refs} />
			<section className="wisdomCompare"><h3>{t("Đối chiếu cùng mã tham chiếu","Compare exact references")}</h3><p>{t("Tra cứu độc lập hai bản. Không thay thế bản Việt thiếu bằng bản Anh khi đối chiếu.","Look up both editions independently. Missing Vietnamese text is not replaced by English in this comparison.")}</p><form onSubmit={async e=>{e.preventDefault();if(compareBusy)return;const code=compareRef.trim();setComparison(null);if(!/^\d{1,3}:\d+\.\d+$/.test(code)){setCompareNote(t("Nhập mã như 1:0.1","Enter a reference such as 1:0.1"));return}setCompareBusy(true);setCompareNote("");try{const [vi,en]=await Promise.all([exact(code,false),exact(code,true)]);setComparison({vi,en});setCompareNote(code)}catch{setCompareNote(error)}finally{setCompareBusy(false)}}}><input required maxLength={32} value={compareRef} onChange={e=>{setCompareRef(e.target.value);setComparison(null);setCompareNote("")}} disabled={compareBusy} aria-label={t("Mã đối chiếu","Comparison reference")} placeholder="1:0.1"/><button className="btn primary" disabled={compareBusy}>{t("Đối chiếu","Compare")}</button></form><p role="status">{compareBusy?t("Đang tra cứu…","Looking up…"):compareNote}</p>{comparison&&<div className="wisdomColumns">{(["vi","en"] as const).map(lang=><div key={lang}><h4>{lang==="vi"?"Tiếng Việt":"English"}</h4>{comparison[lang].length?<Sources refs={comparison[lang]}/>:<p>{t("Không có mã này trong bản nguồn.","This reference is missing from this edition.")}</p>}</div>)}</div>}</section>
		</section>
	);
}
export function Reader({ en, id }: { en: boolean; id: string }) {
	const { t } = content(en);
	const file =
		en && id === "constitution"
			? "fun-ai-agent-constitution-en.md"
			: id === "master-plan"
				? "mia-master-plan-v2.txt"
				: docs.find((x) => x[0] === id)?.[1];
	const path = `/foundation/${file}`;
	const [body, set] = useState<string>();
	useEffect(() => {
		fetch(path)
			.then((r) => {
				if (!r.ok) throw Error();
				return r.text();
			})
			.then(set)
			.catch(() => set(""));
	}, [path]);
	const lines =
		body
			?.split(/\r?\n/)
			.map((x) => x.trim())
			.filter(Boolean) ?? [];
	const rows = lines.map((s, index) => ({ s, id: `s${index}` }));
	const title = (s: string) =>
		/^(ĐIỀU |ARTICLE |LỜI MỞ ĐẦU|PREAMBLE|[IVX]+\. |\d+\. [A-ZĐÀ-Ỹ]{2})/.test(
			s.replaceAll("**", ""),
		);
	return (
		<>
			<div className="docTools">
				<a href={path} download>
					<Download size={18} />
					{t("Tải tài liệu", "Download source")} ·{" "}
					{file?.endsWith("en.md") ? "EN" : "VI"}
				</a>
				<a href={`${en ? "/en/" : "/"}#foundation`}>MIA Foundation</a>
			</div>
			{id === "wisdom" && <Wisdom en={en} />}
			{en && id !== "constitution" && (
				<p>
					Original Vietnamese text. An approved English translation is pending.
				</p>
			)}
			{body === undefined ? (
				"…"
			) : !body ? (
				t("Không tải được văn bản.", "Document unavailable.")
			) : (
				<div className="reading" lang={file?.endsWith("en.md") ? "en" : "vi"}>
					<aside>
						<b>{t("Mục lục", "Contents")}</b>
						{rows.map(
							({ s, id }) =>
								title(s) && (
									<a key={id} href={`#${id}`}>
										{s.replaceAll("**", "")}
									</a>
								),
						)}
					</aside>
					<div>
						{id === "constitution" && (
							<ul className="principleList">
								{content(en).values.map((v) => (
									<li key={v}>{v}</li>
								))}
							</ul>
						)}
						{rows.map(({ s, id }) =>
							title(s) ? (
								<h3 id={id} key={id}>
									{s.replaceAll("**", "")}
								</h3>
							) : (
								<Markdown
									key={id}
									skipHtml
									disallowedElements={["img", "a"]}
									unwrapDisallowed
								>
									{s}
								</Markdown>
							),
						)}
					</div>
				</div>
			)}
		</>
	);
}
