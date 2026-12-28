// Local retrieval-quality measurement over the built knowledge index.
// No network, no model. Run `npm run knowledge` first (the npm script
// check:retrieval does). Reports hit@1 / hit@2 honestly; exits 1 when
// hit@2 falls below 80% so regressions are visible, not hidden.
import { readFile } from "node:fs/promises";
import { lookup } from "../../src/knowledge.ts";

const reader = async (file) =>
	JSON.parse(await readFile("public/knowledge/" + file + ".json", "utf8"));

// [question, english, expected title substring]
const cases = [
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

let hit1 = 0;
let hit2 = 0;
for (const [question, en, expected] of cases) {
	const results = await lookup(question, en, false, reader);
	const titles = results.slice(0, 2).map((r) => r.title);
	if (titles[0]?.includes(expected)) hit1++;
	if (titles.some((t) => t.includes(expected))) hit2++;
	else console.log(`MISS "${question}" expected ${expected}, got: ${titles.join(" | ") || "NONE"}`);
}
console.log(
	`retrieval eval: hit@1 ${hit1}/${cases.length}, hit@2 ${hit2}/${cases.length}`,
);
if (hit2 / cases.length < 0.8) process.exit(1);
