// Local retrieval-quality measurement over the built knowledge index.
// No network, no model. Run `npm run knowledge` first (the npm script
// check:retrieval does). Reports hit@1 / hit@2 honestly for the foundation
// documents and for the 196-paper Urantia book in both languages, and
// verifies that book citations carry a paper/paragraph reference.
// Exits 1 when overall hit@2 falls below 70% so regressions are visible.
import { readFile } from "node:fs/promises";
import { lookup } from "../../src/knowledge.ts";

const reader = async (file) =>
	JSON.parse(await readFile("public/knowledge/" + file + ".json", "utf8"));

// [question, english, expected title substring]
const foundationCases = [
	["sứ mệnh của MIA là gì", false, "MIA Master Plan"],
	["hiến pháp FUN AI Agent", false, "Hiến pháp FUN AI Agent"],
	["kế hoạch tổng thể MIA", false, "MIA Master Plan"],
	["MIA Master Plan", false, "MIA Master Plan"],
	["tài trợ 2027 nguồn lực", false, "FUN Funding Mission"],
	["triết lý sách Urantia", false, "triết lý Sách Urantia"],
	["FUN AI Agent constitution", true, "FUN AI Agent Constitution"],
	["tuyên ngôn vương quốc FUN", false, "FUN Kingdom Manifesto"],
	["ngân sách quà tặng", false, "FUN Funding Mission"],
	["quyền riêng tư dữ liệu cá nhân", false, "Hiến pháp FUN AI Agent"],
];

// [question, english, expected paper numbers] — a question may legitimately
// belong to more than one paper (e.g. Melchizedek: Paper 35 and Paper 93).
const bookCases = [
	["Cha Vũ Trụ là ai bản chất", false, [1]],
	["bản chất của Thượng Đế", false, [2]],
	["thuộc tính của Thượng Đế", false, [3]],
	["mối quan hệ Thượng Đế với vũ trụ", false, [4]],
	["Con Vĩnh Cửu", false, [6]],
	["Thần Linh Vô Hạn", false, [8, 9]],
	["Ba Ngôi Thiên Đường", false, [10]],
	["Đảo Thiên Đường", false, [11]],
	["vũ trụ trung tâm Havona", false, [14]],
	["vũ trụ địa phương Nê-ba-đon", false, [32, 33]],
	["Melchizedek", false, [35, 93]],
	["xê-ra-phim", false, [38, 39]],
	["cuộc sống morontia", false, [48]],
	["cuộc nổi loạn Lucifer", false, [53, 54]],
	["nguồn gốc Urantia", false, [57]],
	["Hoàng Tử Hành Tinh Caligastia", false, [66]],
	["Adam và Eva", false, [74]],
	["sinh vật trung gian", false, [77]],
	["cầu nguyện và thờ phượng", false, [91]],
	["bản chất thật của tôn giáo", false, [101]],
	["Đấng Điều Chỉnh Tư Tưởng nguồn gốc", false, [107]],
	["Đấng Tối Thượng", false, [115, 117]],
	["sự ban tặng của Michael Giê-su", false, [120]],
	["đức tin của Giê-su", false, [196]],
	["Universal Father nature", true, [1]],
	["nature of God", true, [2]],
	["attributes of God", true, [3]],
	["Eternal Son", true, [6]],
	["Infinite Spirit", true, [8]],
	["Paradise Trinity", true, [10]],
	["Isle of Paradise", true, [11]],
	["central universe Havona", true, [14]],
	["local universe Nebadon", true, [32, 33]],
	["Melchizedek", true, [35, 93]],
	["seraphim", true, [38, 39]],
	["morontia life", true, [48]],
	["Lucifer rebellion", true, [53]],
	["origin of Urantia", true, [57]],
	["Planetary Prince Caligastia", true, [66]],
	["Adam and Eve", true, [74]],
	["midway creatures", true, [77]],
	["prayer and worship", true, [91]],
	["true nature of religion", true, [101]],
	["Thought Adjusters origin", true, [107]],
	["Supreme Being", true, [115]],
	["bestowal of Michael Jesus", true, [120]],
	["faith of Jesus", true, [196]],
];

let hit1 = 0;
let hit2 = 0;
let total = 0;
for (const [question, en, expected] of foundationCases) {
	total++;
	const results = await lookup(question, en, false, reader);
	const titles = results.slice(0, 2).map((r) => r.title);
	if (titles[0]?.includes(expected)) hit1++;
	if (titles.some((t) => t.includes(expected))) hit2++;
	else console.log(`MISS foundation "${question}" expected ${expected}, got: ${titles.join(" | ") || "NONE"}`);
}
console.log(`foundation retrieval: hit@1 ${hit1}/${foundationCases.length}, hit@2 ${hit2}/${foundationCases.length}`);

let bookHit1 = 0;
let bookHit2 = 0;
let cited = 0;
let citations = 0;
for (const [question, en, papers] of bookCases) {
	total++;
	const results = await lookup(question, en, true, reader);
	const top = results.slice(0, 2);
	const paperOf = (title) =>
		Number(title.match(/^(?:Bài|Paper) (\d+)\b/)?.[1] ?? -1);
	if (papers.includes(paperOf(top[0]?.title ?? ""))) bookHit1++;
	if (top.some((r) => papers.includes(paperOf(r.title)))) bookHit2++;
	else
		console.log(
			`MISS book "${question}" expected paper ${papers.join("/")}, got: ${top.map((r) => r.title).join(" | ") || "NONE"}`,
		);
	for (const r of top) {
		citations++;
		// Citation must name its paragraph reference, and the excerpt must
		// actually start with that reference (no invented citations).
		const ref = r.title.match(/· (\d+:\d+\.\d+)$/)?.[1];
		if (ref && r.excerpt.trimStart().startsWith(ref)) cited++;
	}
}
console.log(`book retrieval (196 papers, VI+EN): hit@1 ${bookHit1}/${bookCases.length}, hit@2 ${bookHit2}/${bookCases.length}`);
console.log(`book citations with verified paragraph reference: ${cited}/${citations}`);
console.log(
	`retrieval eval: hit@1 ${hit1 + bookHit1}/${total}, hit@2 ${hit2 + bookHit2}/${total}`,
);
if ((hit2 + bookHit2) / total < 0.7) process.exit(1);
