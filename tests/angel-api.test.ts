import { test, expect } from "vitest";
// @ts-expect-error plain ESM module
import {
	ANGEL_API_ENDPOINTS,
	searchAngelKnowledge,
	knowledgeResultsToCandidates,
	checkAngelKeyStatus,
	generateAngelImage,
	editAngelImage,
} from "../server/intelligence/angel-api.mjs";

const env = { ANGEL_AI_API_KEY: "test-only-key" };

test("knowledge-search sends x-api-key + {query, top_k}, normalizes results", async () => {
	let seenUrl = "";
	let seenInit: { headers: Record<string, string>; body: string } | null = null;
	const fetcher = async (url: string, init: typeof seenInit) => {
		seenUrl = url;
		seenInit = init;
		return Response.json({
			results: [
				{
					title: "PureLove Protocol",
					content:
						"PureLove Protocol là nguyên tắc yêu thương thuần khiết của Cha Vũ Trụ dành cho mọi người con.",
					source: "angel-memory",
					score: 0.9,
				},
			],
		});
	};
	const rows = await searchAngelKnowledge(
		env,
		{ query: "PureLove Protocol", topK: 5 },
		fetcher,
	);
	expect(seenUrl).toBe(ANGEL_API_ENDPOINTS.knowledgeSearch);
	expect(seenInit?.headers["x-api-key"]).toBe("test-only-key");
	expect(JSON.parse(seenInit?.body ?? "{}")).toEqual({
		query: "PureLove Protocol",
		top_k: 5,
	});
	expect(rows).toHaveLength(1);
	expect(rows[0].title).toBe("PureLove Protocol");

	const candidates = knowledgeResultsToCandidates(rows, { date: "2026-12-29" });
	expect(candidates[0].ok).toBe(true);
	expect(candidates[0].item.status).toBe("pending-review");
	expect(candidates[0].item.kind).toBe("angel-ai-daily");
});

test("api-key-status surfaces quota only, never key material", async () => {
	const fetcher = async () =>
		Response.json({
			valid: true,
			plan: "free",
			used_today: 3,
			limit_per_day: 1000,
			remaining_today: 997,
			api_key: "should-not-leak",
		});
	const status = await checkAngelKeyStatus(env, fetcher);
	expect(status).toEqual({
		valid: true,
		plan: "free",
		usedToday: 3,
		limitPerDay: 1000,
		remainingToday: 997,
	});
	expect(JSON.stringify(status)).not.toContain("should-not-leak");
});

test("image generate/edit are approval-gated and off by default", async () => {
	let calls = 0;
	const fetcher = async () => {
		calls++;
		return Response.json({ ok: true });
	};
	await expect(
		generateAngelImage(env, { prompt: "ánh sáng" }, { fetcher }),
	).rejects.toThrow("image_approval_required");
	await expect(
		editAngelImage(env, { prompt: "sáng hơn", image: "x" }, { fetcher }),
	).rejects.toThrow("image_approval_required");
	expect(calls).toBe(0);

	const approved = { MIA_ANGEL_IMAGE_ENABLED: "true", ...env };
	const out = await generateAngelImage(
		approved,
		{ prompt: "ánh sáng" },
		{ fetcher, attestations: { imageApproved: true } },
	);
	expect(out).toEqual({ ok: true });
	expect(calls).toBe(1);
});

test("missing key fails closed without any call", async () => {
	let calls = 0;
	const fetcher = async () => {
		calls++;
		return Response.json({});
	};
	await expect(
		searchAngelKnowledge({}, { query: "x" }, fetcher),
	).rejects.toThrow("angel_key_missing");
	expect(calls).toBe(0);
});
