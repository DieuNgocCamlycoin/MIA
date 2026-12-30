import { test, expect } from "vitest";
import { lookup, bucket } from "../src/knowledge";

// Synthetic index: a document whose title matches the query must outrank a
// document that merely mentions the words in its body.
test("retrieval ranks title matches above incidental body mentions", async () => {
	const documents = [
		{ id: "plan.txt", title: "MIA Master Plan", lang: "vi", hash: "a".repeat(64), offset: 0, count: 1 },
		{ id: "other.txt", title: "Tài liệu khác", lang: "vi", hash: "b".repeat(64), offset: 1, count: 1 },
	];
	const parts: Record<string, string> = {};
	const partData: Record<string, Record<string, number[]>> = {};
	for (const word of ["master", "plan"]) {
		parts[bucket(word)] = "part-" + bucket(word);
		partData[parts[bucket(word)]] = {
			...(partData[parts[bucket(word)]] ?? {}),
			[word]: [0, 1],
		};
	}
	const reader = async <T>(file: string): Promise<T> => {
		if (file === "catalog") return { documents, parts } as T;
		if (file.startsWith("part-")) return partData[file] as T;
		if (file === "a".repeat(64)) return ["Nội dung kế hoạch."] as T;
		if (file === "b".repeat(64)) return ["Nhắc tới master plan một lần."] as T;
		throw Error("unknown fixture " + file);
	};
	const results = await lookup("master plan", false, false, reader);
	expect(results[0]?.title).toBe("MIA Master Plan");
});

// Book retrieval: the paper whose real title matches the question must
// outrank incidental mentions, and citations keep the paragraph reference.
test("book lookup ranks the titled paper first with its reference", async () => {
	const documents = [
		{ id: "p1", title: "Bài 1 — CHA VŨ TRỤ", lang: "vi", hash: "c".repeat(64), offset: 0, count: 2, source: "https://example.invalid/p1" },
		{ id: "p5", title: "Bài 5 — MỐI QUAN HỆ CỦA THƯỢNG ĐẾ VỚI CÁ NHÂN", lang: "vi", hash: "d".repeat(64), offset: 2, count: 2, source: "https://example.invalid/p5" },
	];
	const parts: Record<string, string> = {};
	const partData: Record<string, Record<string, number[]>> = {};
	for (const word of ["cha", "vu", "tru"]) {
		parts[bucket(word)] = "part-" + bucket(word);
		partData[parts[bucket(word)]] = {
			...(partData[parts[bucket(word)]] ?? {}),
			[word]: [0, 1, 2, 3],
		};
	}
	const reader = async <T>(file: string): Promise<T> => {
		if (file === "urantia-vi") return { documents, parts } as T;
		if (file.startsWith("part-")) return partData[file] as T;
		if (file === "c".repeat(64))
			return ["BÀI 1 — CHA VŨ TRỤ", "1:0.1 Cha Vũ Trụ là Thượng Đế của toàn thể sáng tạo."] as T;
		if (file === "d".repeat(64))
			return ["Nhắc Cha Vũ Trụ.", "5:1.1 Cha Vũ Trụ được nhắc tới."] as T;
		throw Error("unknown fixture " + file);
	};
	const results = await lookup("Cha Vũ Trụ", false, true, reader);
	expect(results[0]?.title).toBe("Bài 1 — CHA VŨ TRỤ · 1:0.1");
	expect(results[0]?.excerpt.startsWith("1:0.1")).toBe(true);
});
