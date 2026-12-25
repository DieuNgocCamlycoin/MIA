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
			const title = i
				? (lang === "vi" ? "Bài " : "Paper ") + i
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
