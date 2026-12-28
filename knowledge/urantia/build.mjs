import { gunzipSync } from "node:zlib";
import { readFile } from "node:fs/promises";
export async function papers() {
	const raw = JSON.parse(
		gunzipSync(await readFile(new URL("read.json.gz", import.meta.url))),
	);
	const result = [];
	for (const lang of ["vi", "en"])
		for (let i = 0; i <= 196; i++) {
			const id = i ? "p" + i : "foreword";
			const rows = raw.filter((x) => x.lang === lang && x.paper_id === id);
			if (rows.length !== 1 || !rows[0].content.trim())
				throw Error("Missing " + lang + id);
			const { content, updated_at } = rows[0];
			// Paper titles live in the content header (e.g. "BÀI 1 — CHA VŨ TRỤ"
			// or "PAPER 2 / THE NATURE OF GOD"). Carrying the real title into
			// the catalog lets retrieval rank the paper a question is about
			// above incidental mentions elsewhere in the book.
			let paperTitle = "";
			if (i) {
				const lines = content.split("\n").map((l) => l.trim());
				const head = lines.findIndex((l) =>
					new RegExp(`^(BÀI|BAI|Bài|PAPER)\\s+${i}\\b`).test(l),
				);
				if (head >= 0) {
					const inline = lines[head]
						.replace(new RegExp(`^(BÀI|BAI|Bài|PAPER)\\s+${i}\\s*[—–-]?\\s*`), "")
						.trim();
					paperTitle =
						inline ||
						lines.slice(head + 1).find((l) => l && !/^\d+:\d+\.\d+/.test(l)) ||
						"";
				}
			}
			const title = i
				? (lang === "vi" ? "Bài " : "Paper ") +
					i +
					(paperTitle ? " — " + paperTitle : "")
				: lang === "vi"
					? "Giới thiệu các phần · mục Lời nói đầu"
					: "Parts overview · Foreword entry";
			const chunks = content.split(/(?<=\n)(?=[^\s])/u);
			if (chunks.join("") !== content) throw Error("Lossy split");
			result.push({
				id,
				title,
				lang,
				content,
				chunks,
				updated_at,
				source:
					"https://urantia.fun.rich/" + lang + "/read/" + id + "?version=read",
			});
		}
	return result;
}
