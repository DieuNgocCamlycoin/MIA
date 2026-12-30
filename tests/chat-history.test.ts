import { describe, expect, test } from "vitest";
import {
	exportHistory,
	mergeThreads,
	parseHistoryImport,
	validThread,
} from "../src/chat-history";

const thread = {
	id: "thread-1",
	name: "Chào MIA",
	ownerId: "old-owner",
	createdAt: 1000,
	updatedAt: 2000,
	turns: [{ q: "Chào MIA", a: "Chào bé Ngọc", personal: true, result: "done" as const, started: 1500 }],
};

describe("MIA chat history persistence", () => {
	test("keeps direct Angel answers and converts interrupted turns to retryable", () => {
		const restored = validThread({
			...thread,
			turns: [...thread.turns, { q: "Tiếp nha", a: "", personal: true, result: "working" }],
		});
		expect(restored?.turns).toHaveLength(2);
		expect(restored?.turns[0].personal).toBe(true);
		expect(restored?.turns[1].result).toBe("blocked");
	});

	test("export/import moves history to another origin under current owner", () => {
		const imported = parseHistoryImport(exportHistory([thread], 3000), "new-owner");
		expect(imported).toHaveLength(1);
		expect(imported[0].ownerId).toBe("new-owner");
		expect(imported[0].turns[0].a).toBe("Chào bé Ngọc");
	});

	test("merge keeps newest copy and sorts latest first", () => {
		const older = { ...thread, updatedAt: 1000, name: "Cũ" };
		const newer = { ...thread, updatedAt: 3000, name: "Mới" };
		const other = { ...thread, id: "thread-2", updatedAt: 2500 };
		expect(mergeThreads([older, other], [newer]).map((x) => x.name)).toEqual(["Mới", "Chào MIA"]);
	});

	test("rejects invalid import files", () => {
		expect(() => parseHistoryImport('{"threads":[]}', "")).toThrow("history_empty");
		expect(validThread({ id: "bad id!", name: "x", turns: [] })).toBeNull();
	});
});
