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
