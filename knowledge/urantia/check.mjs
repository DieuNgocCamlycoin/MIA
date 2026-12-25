import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { papers } from "./build.mjs";
import { lookup } from "../../src/knowledge.ts";
const read = (path) => readFile("dist/knowledge/" + path, "utf8");
globalThis.fetch = async (path) => new Response(await readFile("dist" + path));
const all = await papers();
for (const lang of ["en", "vi"]) {
	const name = "urantia-" + lang;
	const { documents } = JSON.parse(await read(name + ".json"));
	const expected = {};
	assert.equal(documents.length, 197);
	for (const [i, row] of all.filter((x) => x.lang === lang).entries()) {
		const doc = documents[i];
		assert.equal(doc.id, row.id);
		assert.equal(doc.lang, lang);
		assert.equal(doc.source, row.source);
		const hash = createHash("sha256").update(row.content).digest("hex");
		assert.equal(hash, doc.hash);
		assert.ok((await read(hash + ".txt")) === row.content);
		const chunks = JSON.parse(await read(hash + ".json"));
		assert.ok(chunks.join("") === row.content);
		const html = await read(hash + "/index.html");
		assert.ok(html.includes(row.source));
		const paras = [
			...html.matchAll(/<p id="p(\d+)"><a [^>]+>[^<]+<\/a> · ([\s\S]*?)<\/p>/g),
		];
		assert.equal(paras.length, chunks.length);
		for (const [j, c] of chunks.entries()) {
			assert.equal(+paras[j][1], j + 1);
			assert.equal(
				paras[j][2]
					.replaceAll("&lt;", "<")
					.replaceAll("&gt;", ">")
					.replaceAll("&amp;", "&"),
				c,
			);
			const ref = c.match(/^\s*(\d+:\d+\.\d+)\b/)?.[1];
			if (ref) (expected[ref] ??= []).push([i, j]);
		}
	}
	assert.ok(JSON.stringify(expected) === (await read(name + "-refs.json")));
	const duplicates = Object.keys(expected).filter(
		(k) => expected[k].length > 1,
	);
	for (const k of duplicates)
		assert.equal((await lookup(k, lang === "en")).length, expected[k].length);
	console.log(lang, documents.length, Object.keys(expected).length, duplicates);
}
assert.equal((await lookup("10:0.1", false))[0].lang, "en");
assert.equal((await lookup("999:0.1", true)).length, 0);
assert.ok((await lookup("Universal Father", true, true)).length);
