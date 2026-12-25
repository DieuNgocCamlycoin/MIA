process.env.MIA_TEST_FIXTURE = "1";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { lookup } from "../src/knowledge.ts";
const dir = await mkdtemp(join(tmpdir(), "mia-test-"));
const build = () =>
	execFileSync(
		process.execPath,
		[fileURLToPath(new URL("build.mjs", import.meta.url))],
		{ cwd: dir },
	);
const originalFetch = globalThis.fetch;
try {
	await mkdir(join(dir, "public/foundation"), { recursive: true });
	await mkdir(join(dir, "knowledge/approved"), { recursive: true });
	const file = join(dir, "knowledge/approved/sample.md");
	const sample = "# Bài thử\nĐồi hoa hướng dương <script>alert(1)</script>";
	await writeFile(file, sample);
	await writeFile(join(dir, "knowledge/approved/copy.txt"), sample);
	await writeFile(join(dir, "knowledge/draft.md"), "PrivateDraftMarker");
	build();
	globalThis.fetch = async (path) => {
		assert.match(path, /^\/knowledge\/[\w-]+\.json$/);
		return new Response(await readFile(join(dir, "public", path)));
	};
	const result = await lookup("doi hoa huong duong", false);
	assert.equal(result.length, 1);
	const html = await readFile(
		join(dir, "public", result[0].url.split("#")[0], "index.html"),
		"utf8",
	);
	assert(!html.includes("<script>"));
	assert(html.includes("Đồi hoa hướng dương"));
	assert.equal((await lookup("PrivateDraftMarker", false)).length, 0);
	await rm(join(dir, "knowledge/approved/copy.txt"));
	await writeFile(file, "# Bài thử\nOrchidUpdate");
	build();
	assert.equal((await lookup("doi hoa huong duong", false)).length, 0);
	assert.equal((await lookup("OrchidUpdate", false)).length, 1);
	console.log(
		"Verified new and replaced sources, deduplication, draft exclusion and HTML escaping.",
	);
} finally {
	globalThis.fetch = originalFetch;
	await rm(dir, { recursive: true, force: true });
}
