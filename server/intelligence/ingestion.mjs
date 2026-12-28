// Daily knowledge ingestion frame for MIA's unified brain.
// Sources: the 196 Urantia papers, writings/meditations of Father and
// Bé Ly, and knowledge Angel AI learns each day. Nothing enters the index
// without an approved source and a human review decision; this module is
// pure validation/normalization (code + mock), it fetches nothing itself.
import { createHash } from "node:crypto";

export const KNOWLEDGE_KINDS = [
	"urantia-paper",
	"father-writing",
	"father-meditation",
	"be-ly-writing",
	"be-ly-meditation",
	"angel-ai-daily",
	"cha-be-ly-guidance",
	"foundation",
];
const LANGS = ["vi", "en"];
const clean = (s, max) =>
	typeof s === "string" ? s.trim().replace(/\s+/g, " ").slice(0, max) : "";

// Validate one incoming item. Returns {ok, errors, item} where item is the
// normalized, labeled record ready for review. Fail-closed: any missing
// provenance, approval, or rights note rejects the item.
export function validateKnowledgeItem(raw, { approvedSources = [] } = {}) {
	const errors = [];
	if (!raw || typeof raw !== "object") return { ok: false, errors: ["item"], item: null };
	const item = {
		kind: clean(raw.kind, 40),
		title: clean(raw.title, 200),
		lang: clean(raw.lang, 4).toLowerCase(),
		source: clean(raw.source, 300),
		author: clean(raw.author, 120),
		publishedAt: clean(raw.publishedAt, 40),
		rights: clean(raw.rights, 200),
		body: typeof raw.body === "string" ? raw.body.trim() : "",
	};
	if (!KNOWLEDGE_KINDS.includes(item.kind)) errors.push("kind");
	if (!item.title) errors.push("title");
	if (!LANGS.includes(item.lang)) errors.push("lang");
	if (!item.source || !approvedSources.includes(item.source)) errors.push("source-not-approved");
	if (!item.author) errors.push("author");
	if (!/^\d{4}-\d{2}-\d{2}/.test(item.publishedAt)) errors.push("publishedAt");
	if (!item.rights) errors.push("rights");
	if (item.body.length < 40) errors.push("body-too-short");
	if (item.body.length > 200_000) errors.push("body-too-large");
	if (/api[_-]?key|secret|password|private[_-]?key/i.test(item.body)) errors.push("possible-secret");
	if (errors.length) return { ok: false, errors, item: null };
	item.hash = createHash("sha256").update(item.body).digest("hex");
	item.labels = [item.kind, item.lang, item.author.toLowerCase()];
	item.version = `${item.publishedAt.slice(0, 10)}.${item.hash.slice(0, 12)}`;
	item.status = "pending-review";
	return { ok: true, errors: [], item };
}

// Review gate: only an explicit approved decision moves an item into the
// index; rejected/pending items never reach retrieval.
export function reviewKnowledgeItem(item, decision, reviewer) {
	if (!item || item.status !== "pending-review") throw Error("not pending review");
	if (!["approved", "rejected"].includes(decision)) throw Error("decision");
	if (!clean(reviewer, 120)) throw Error("reviewer");
	return { ...item, status: decision, reviewer: clean(reviewer, 120) };
}

// Build the daily batch manifest: dedupe by content hash against the
// existing index and within the batch, keep only approved items, and
// stamp the batch version so every index build is traceable.
export function buildDailyBatch(items, { existingHashes = [], date } = {}) {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? "")) throw Error("date");
	const seen = new Set(existingHashes);
	const accepted = [];
	const skipped = [];
	for (const item of items) {
		if (item.status !== "approved") { skipped.push({ hash: item.hash, reason: item.status }); continue; }
		if (seen.has(item.hash)) { skipped.push({ hash: item.hash, reason: "duplicate" }); continue; }
		seen.add(item.hash);
		accepted.push(item);
	}
	return {
		date,
		version: `brain-${date}.${accepted.length}`,
		accepted,
		skipped,
		byKind: Object.fromEntries(
			KNOWLEDGE_KINDS.map((k) => [k, accepted.filter((i) => i.kind === k).length]),
		),
	};
}
