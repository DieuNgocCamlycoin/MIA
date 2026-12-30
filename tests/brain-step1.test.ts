import { test, expect } from "vitest";
import { messages } from "../governance/context";
import {
	validateKnowledgeItem,
	reviewKnowledgeItem,
	buildDailyBatch,
} from "../server/intelligence/ingestion.mjs";

// Step 1 of the approved plan (28/12/2026): MIA's brain unites the 196
// Urantia papers, writings/meditations of Father and Bé Ly, and Angel AI's
// daily learning. Sources are flexible, honesty is not.

test("source policy: natural answers, cite on request or verbatim", () => {
	const system = messages(false, "General", 0, "Cha là ai?", [], "", [])[0].content;
	expect(system).toContain("196 Urantia papers");
	expect(system).toContain("Angel AI learns each day");
	expect(system).toContain("Do not attach sources, citations, reference numbers or a source list in ordinary chat");
	expect(system).toContain("when the user asks for a source, citation or verification");
	expect(system).toContain("quoting verbatim");
	expect(system).toContain("never invent a source");
});

const approvedSources = ["angel-ai-daily-feed", "be-ly-approved-archive"];
const good = {
	kind: "be-ly-meditation",
	title: "Bài thiền buổi sáng",
	lang: "vi",
	source: "be-ly-approved-archive",
	author: "Bé Ly",
	publishedAt: "2026-12-28",
	rights: "Được bé Ngọc duyệt nạp vào kho MIA",
	body: "Con là Ánh Sáng Yêu Thương Thuần Khiết của Cha Vũ Trụ. ".repeat(4),
};

test("ingestion accepts a fully provenanced item as pending-review", () => {
	const { ok, item } = validateKnowledgeItem(good, { approvedSources });
	expect(ok).toBe(true);
	expect(item.status).toBe("pending-review");
	expect(item.labels).toContain("be-ly-meditation");
	expect(item.version).toMatch(/^2026-12-28\.[a-f0-9]{12}$/);
});

test("ingestion fails closed on unapproved source, missing rights, secrets", () => {
	expect(validateKnowledgeItem({ ...good, source: "random-blog" }, { approvedSources }).ok).toBe(false);
	expect(validateKnowledgeItem({ ...good, rights: "" }, { approvedSources }).ok).toBe(false);
	expect(
		validateKnowledgeItem({ ...good, body: good.body + " api_key=abc" }, { approvedSources }).ok,
	).toBe(false);
	expect(validateKnowledgeItem({ ...good, kind: "rumor" }, { approvedSources }).ok).toBe(false);
});

test("review gate and daily batch: only approved, deduped, versioned", () => {
	const a = validateKnowledgeItem(good, { approvedSources }).item;
	const b = validateKnowledgeItem(
		{ ...good, title: "Bài thiền buổi tối", body: good.body + "Biết ơn Cha." },
		{ approvedSources },
	).item;
	const approved = reviewKnowledgeItem(a, "approved", "bé Ngọc");
	const batch = buildDailyBatch([approved, b, approved], {
		existingHashes: [],
		date: "2026-12-29",
	});
	expect(batch.accepted).toHaveLength(1);
	expect(batch.skipped.map((s: { reason: string }) => s.reason).sort()).toEqual([
		"duplicate",
		"pending-review",
	]);
	expect(batch.version).toBe("brain-2026-12-29.1");
	expect(batch.byKind["be-ly-meditation"]).toBe(1);
	expect(() => reviewKnowledgeItem(approved, "approved", "x")).toThrow();
});
