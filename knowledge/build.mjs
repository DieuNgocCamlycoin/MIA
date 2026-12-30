import { papers } from "./urantia/build.mjs";
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile, rm } from "node:fs/promises";
import { bucket, terms } from "../src/knowledge.ts";
const names = new Map(
	Object.entries({
		"fun-funding-mission-2027-vi.md": "FUN Funding Mission & Operation System 2027",
		"fun-ai-agent-constitution-en.md": "FUN AI Agent Constitution",
		"fun-ai-agent-constitution-vi.md": "Hiến pháp FUN AI Agent",
		"fun-kingdom-manifesto.txt": "FUN Kingdom Manifesto",
		"lovehub-vision-mission.txt": "LoveHub AI Agent",
		"mia-master-plan-v2.txt": "MIA Master Plan V2.0",
		"urantia-philosophy.txt": "Nền tảng triết lý Sách Urantia",
	}),
);
const digest = (s) => createHash("sha256").update(s).digest("hex");
const esc = (s) =>
	s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
if (process.env.MIA_TEST_FIXTURE !== "1") {
	const { constitution, angelMaster } = JSON.parse(
		await readFile("governance/manifest.json", "utf8"),
	);
	if (
		angelMaster.state !== "approved" ||
		angelMaster.file !== "MIA_MASTER_SYSTEM_INSTRUCTIONS_V1.0.md" ||
		digest(await readFile("governance/" + angelMaster.file)) !==
			angelMaster.sha256
	)
		throw Error("Unapproved master or checksum mismatch");
	for (const lang of ["vi", "en"])
		if (
			digest(await readFile(constitution[lang])) !== constitution.sha256[lang]
		)
			throw Error(
				"Constitution changed. Review and version the governing document first.",
			);
}
const out = "public/knowledge";
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
async function build(scope, rows) {
	const documents = [],
		parts = {},
		index = new Map(),
		refs = Object.create(null);
	let offset = 0;
	for (const { id, title, lang, content, source, chunks, updated_at } of rows) {
		const hash = digest(content);
		const evidence = source ? { source, updated_at } : {};
		const doc = {
			id,
			title,
			lang,
			hash,
			offset,
			count: chunks.length,
			...evidence,
		};
		documents.push(doc);
		if (source) {
			await writeFile(out + "/" + hash + ".txt", content);
			for (const [line, c] of chunks.entries()) {
				const ref = c.match(/^\s*(\d+:\d+\.\d+)\b/)?.[1];
				if (ref) (refs[ref] ??= []).push([documents.length - 1, line]);
			}
		}
		for (const passage of chunks) {
			for (const w of terms(passage)) {
				const b = bucket(w);
				if (!index.has(b)) index.set(b, Object.create(null));
				(index.get(b)[w] ??= []).push(offset);
			}
			offset++;
		}
		await writeFile(out + "/" + hash + ".json", JSON.stringify(chunks));
		await mkdir(out + "/" + hash);
		await writeFile(
			out + "/" + hash + "/index.html",
			`<!doctype html><html lang="${lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · MIA</title><style>body{background:#fffaf0;color:#482e1a;font:18px/1.7 system-ui;margin:3rem auto;padding:0 6%;max-width:750px;overflow-wrap:anywhere}a{color:#844b07}h1{font:700 2rem Georgia}p{white-space:pre-wrap;padding:14px;border-radius:12px;scroll-margin-top:3rem}p:target{background:#ffedab}small{color:#855400}</style><a href="/${lang === "en" ? "en/" : ""}chat/">← MIA Chat</a> · <a href="/knowledge/">MIA Library</a><h1>${esc(title)}</h1>${source ? `<p><a href="${source}">Urantia.fun.rich</a> · <a download="${lang}-${id}.txt" href="/knowledge/${hash}.txt">TXT</a> · <a href="/${lang === "en" ? "en/" : ""}wisdom/">MIA Wisdom</a></p><small>Independent translation (VI) · Nghiên cứu và chia sẻ phi thương mại · § = vị trí nội bộ / local position · ${updated_at}</small><br>` : ""}<small>${esc(id)} · ${hash.slice(0, 12)}</small>${chunks.map((c, i) => `<p id="p${i + 1}"><a href="#p${i + 1}">§ ${i + 1}</a> · ${esc(c)}</p>`).join("")}</html>`,
		);
	}
	for (const [key, data] of index) {
		const json = JSON.stringify(data);
		parts[key] = "terms-" + digest(json);
		await writeFile(out + "/" + parts[key] + ".json", json);
	}
	await writeFile(
		out + "/" + scope + ".json",
		JSON.stringify({ documents, parts }),
	);
	console.log(documents.length, "documents", offset, "passages");
	if (scope !== "catalog")
		await writeFile(out + "/" + scope + "-refs.json", JSON.stringify(refs));
	return documents;
}
const rows = [],
	seen = new Set();
for (const dir of ["public/foundation", "knowledge/approved"]) {
	for (const file of (await readdir(dir, { withFileTypes: true })).sort(
		(a, b) => a.name.localeCompare(b.name),
	)) {
		const id = file.name;
		if (!file.isFile() || !/\.(md|txt)$/i.test(id)) continue;
		const raw = new TextDecoder("utf-8", { fatal: true }).decode(
			await readFile(dir + "/" + id),
		);
		const hash = digest(raw);
		if (seen.has(hash)) continue;
		seen.add(hash);
		const lang = /[.-]en\./i.test(id) ? "en" : "vi";
		const lines = raw
			.split(/\r?\n/)
			.map((x) =>
				x
					.trim()
					.replace(/^#+\s+|\*\*|\\(?=\*)/g, "")
					.replace(/&#x([a-f\d]+);/gi, (_, n) =>
						String.fromCodePoint(parseInt(n, 16)),
					),
			)
			.filter((x) => /[\p{L}\p{N}]/u.test(x));
		if (!lines.length) throw Error("Empty document " + id);
		const title = names.get(id) || lines[0].slice(0, 120);
		const chunks = [];
		let chunk = "";
		for (const line of lines) {
			if (
				chunk &&
				(chunk.length + line.length > 580 ||
					/^(?:[IVX]+|\d+)\. [A-ZĐÀ-Ỹ ]{4}/u.test(line))
			) {
				chunks.push(chunk);
				chunk = "";
			}
			const pieces = line.match(/.{1,580}(?:\s|$)|.{1,580}/gu) ?? [];
			for (const piece of pieces) {
				if (chunk && chunk.length + piece.length > 580) {
					chunks.push(chunk);
					chunk = "";
				}
				chunk += (chunk ? "\n" : "") + piece.trim();
			}
		}
		if (chunk) chunks.push(chunk);
		rows.push({ id, title, lang, content: raw, chunks });
	}
}
const documents = await build("catalog", rows);
const offset = documents.reduce((n, x) => n + x.count, 0);
if (process.env.MIA_TEST_FIXTURE !== "1") {
	const book = await papers();
	for (const lang of ["en", "vi"])
		await build(
			"urantia-" + lang,
			book.filter((d) => d.lang === lang),
		);
}
const cards = documents
	.map(
		(d) =>
			`<li><a href="/knowledge/${d.hash}/">${esc(d.title)}</a> <small>${d.lang.toUpperCase()} · ${d.count} đoạn</small></li>`,
	)
	.join("");
await writeFile(
	out + "/index.html",
	`<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kho tri thức MIA</title><style>body{background:linear-gradient(145deg,#fffefb,#fff5d9);color:#482e1a;font:17px/1.6 system-ui;margin:3rem auto;padding:0 6%;max-width:740px;min-height:100vh;overflow-wrap:anywhere}a{color:#804703}h1{font:700 clamp(2rem,6vw,3rem) Georgia}ul{list-style:none;padding:0}li{display:flex;flex-wrap:wrap;justify-content:space-between;background:#fffefa;border:1px solid #edd298;padding:16px;border-radius:16px;margin:10px 0}small{color:#785416}img{border-radius:50%;vertical-align:middle}</style><img src="/brand/mia-logo.webp" width="72" alt="MIA"> · <a href="/chat/">Tra cứu trong MIA Chat</a> · <a href="/en/chat/">Search in English</a><h1>Kho tri thức MIA</h1><p>${documents.length} tài liệu · ${offset} đoạn đã lập chỉ mục. Số § dùng để tìm đoạn trong thư viện. Đây là số do MIA tạo, không phải số tham chiếu của Sách Urantia.</p><a href="/wisdom/">Urantia · 196 Papers</a><ul>${cards}</ul><a href="/foundation/">Tài liệu nền tảng</a> · <a href="https://urantia.fun.rich">Urantia.fun.rich</a></html>`,
);
