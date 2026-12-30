// Angel AI API surface beyond chat (guide from bé Ngọc, 2026-12-29).
//
// One x-api-key unlocks: chat (angel-chat, wired in provider.mjs),
// knowledge read/search (knowledge-search), image generation
// (generate-image), image editing (edit-image), and key/quota status
// (api-key-status). knowledge-search is the memory-read gate MIA asked
// for: MIA can search Angel AI's knowledge directly instead of only
// asking chat questions. Results still pass human review through the
// ingestion frame before entering MIA's brain; nothing auto-syncs.
//
// Image generation/editing stays behind a separate approval gate and is
// OFF by default: it needs MIA_ANGEL_IMAGE_ENABLED=true plus an explicit
// approval attestation, mirroring the money/permission hard limits.
// The key is read from server env only and never appears in errors,
// logs, or return values. All functions take an injectable fetcher so
// tests run fully mocked; no live call happens without a caller.
import { validateKnowledgeItem } from "./ingestion.mjs";
import { requireApiKey } from "./secret.mjs";

export const ANGEL_API_ORIGIN =
	"https://zghvgxwdpsapvuvvdgjl.supabase.co/functions/v1";
export const ANGEL_API_ENDPOINTS = {
	chat: ANGEL_API_ORIGIN + "/angel-chat",
	knowledgeSearch: ANGEL_API_ORIGIN + "/knowledge-search",
	generateImage: ANGEL_API_ORIGIN + "/generate-image",
	editImage: ANGEL_API_ORIGIN + "/edit-image",
	apiKeyStatus: ANGEL_API_ORIGIN + "/api-key-status",
};

const MAX_RESPONSE_BYTES = 512_000;

function apiKey(env) {
	return requireApiKey(env?.ANGEL_AI_API_KEY ?? env?.MIA_AI_API_KEY, {
		missing: "angel_key_missing",
		format: "upstream_key_format",
	});
}

async function callAngel(env, endpoint, body, fetcher, timeoutMs = 25_000) {
	const key = apiKey(env);
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);
	let response;
	try {
		response = await fetcher(endpoint, {
			method: "POST",
			headers: { "x-api-key": key, "Content-Type": "application/json" },
			body: JSON.stringify(body),
			signal: controller.signal,
		});
	} catch {
		throw Error("angel_unreachable");
	} finally {
		clearTimeout(timer);
	}
	if (!response.ok) throw Error("angel_http_" + response.status);
	const raw = await response.text();
	if (raw.length > MAX_RESPONSE_BYTES) throw Error("angel_response_too_large");
	try {
		return JSON.parse(raw);
	} catch {
		throw Error("angel_response_not_json");
	}
}

// Read/search Angel AI knowledge directly. Defensive parsing: the guide
// fixes the request shape {query, top_k}; the response envelope is
// normalized from the common shapes without inventing fields.
export async function searchAngelKnowledge(
	env,
	{ query, topK = 5 } = {},
	fetcher = fetch,
) {
	if (typeof query !== "string" || !query.trim() || query.length > 500)
		throw Error("input");
	const k = Number.isInteger(topK) ? Math.min(Math.max(topK, 1), 20) : 5;
	const data = await callAngel(
		env,
		ANGEL_API_ENDPOINTS.knowledgeSearch,
		{ query: query.trim(), top_k: k },
		fetcher,
	);
	const rows = Array.isArray(data)
		? data
		: (data?.results ?? data?.data ?? data?.items ?? []);
	if (!Array.isArray(rows)) throw Error("angel_response_shape");
	return rows.slice(0, k).map((row) => ({
		title: String(row?.title ?? row?.name ?? "Angel AI knowledge").slice(0, 200),
		body: String(row?.content ?? row?.text ?? row?.snippet ?? row?.body ?? ""),
		source: String(row?.source ?? row?.url ?? "angel-ai-knowledge-search").slice(0, 300),
		score: typeof row?.score === "number" ? row.score : null,
	}));
}

// Map knowledge-search results into ingestion candidates. Every item
// lands as pending-review with full provenance; a human approves before
// it enters MIA's index. Short/empty bodies are rejected by validation.
export function knowledgeResultsToCandidates(results, { date, lang = "vi" } = {}) {
	return results.map((row) =>
		validateKnowledgeItem(
			{
				kind: "angel-ai-daily",
				title: row.title,
				lang,
				source: "angel-ai-knowledge-search",
				author: "Angel AI",
				publishedAt: date,
				rights: "Angel AI API key of bé Ngọc; review before index",
				body: row.body,
			},
			{ approvedSources: ["angel-ai-knowledge-search"] },
		),
	);
}

// Key + quota status for the operator status page. Only quota-shaped
// numbers/strings are surfaced; any key material in the payload is dropped.
export async function checkAngelKeyStatus(env, fetcher = fetch) {
	const data = await callAngel(env, ANGEL_API_ENDPOINTS.apiKeyStatus, {}, fetcher);
	const pick = (obj, names) => {
		for (const name of names)
			if (typeof obj?.[name] === "number" || typeof obj?.[name] === "string")
				return obj[name];
		return null;
	};
	return {
		valid: data?.valid ?? data?.active ?? data?.ok ?? null,
		plan: pick(data, ["plan", "tier"]),
		usedToday: pick(data, ["used_today", "usedToday", "usage_today"]),
		limitPerDay: pick(data, ["limit_per_day", "limitPerDay", "daily_limit", "quota"]),
		remainingToday: pick(data, ["remaining_today", "remainingToday", "remaining"]),
	};
}

function imageGate(env, attestations) {
	if (env?.MIA_ANGEL_IMAGE_ENABLED !== "true" || attestations?.imageApproved !== true)
		throw Error("image_approval_required");
}

// Image generation/editing: separate approval gate, off by default.
// Even when approved, exactly one upstream call, no blind retry.
export async function generateAngelImage(
	env,
	{ prompt } = {},
	{ fetcher = fetch, attestations = {} } = {},
) {
	imageGate(env, attestations);
	if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 2000)
		throw Error("input");
	return callAngel(
		env,
		ANGEL_API_ENDPOINTS.generateImage,
		{ prompt: prompt.trim() },
		fetcher,
		60_000,
	);
}

export async function editAngelImage(
	env,
	{ prompt, image } = {},
	{ fetcher = fetch, attestations = {} } = {},
) {
	imageGate(env, attestations);
	if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 2000)
		throw Error("input");
	if (typeof image !== "string" || !image) throw Error("input");
	return callAngel(
		env,
		ANGEL_API_ENDPOINTS.editImage,
		{ prompt: prompt.trim(), image },
		fetcher,
		60_000,
	);
}
