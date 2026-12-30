import { test, expect } from "vitest";
import { messages } from "../governance/context";
import { chaBeLyGuidanceVersion } from "../governance/cha-be-ly";
import manifest from "../knowledge/cha-be-ly-manifest.json";
import { validateKnowledgeItem } from "../server/intelligence/ingestion.mjs";

test("guidance layer reaches MIA system prompt", () => {
	const system = messages(false, "General", 0, "Xin chào", [], "", [])[0].content;
	expect(chaBeLyGuidanceVersion).toBe("1.0");
	expect(system).toContain("Father Universe is supreme");
	expect(system).toContain("Never score or rank");
	expect(system).toContain("never promise a gift");
	expect(system).toContain("never contact outside people without approval");
});

test("manifest holds 15 approved guidance items, all ingestion-valid", () => {
	expect(manifest.items).toHaveLength(15);
	for (const item of manifest.items) {
		expect(item.status).toBe("approved");
		expect(item.approvedAt).toBe("2026-12-29");
		expect(item.approvedBy).toBe("bé Ngọc");
		expect(item.author).toBe("Cha Vũ Trụ và Bé Ly");
		expect(item.sourceSha256).toMatch(/^[a-f0-9]{64}$/);
		const { ok, errors } = validateKnowledgeItem(item, {
			approvedSources: manifest.approvedSources,
		});
		expect(errors).toEqual([]);
		expect(ok).toBe(true);
	}
});
