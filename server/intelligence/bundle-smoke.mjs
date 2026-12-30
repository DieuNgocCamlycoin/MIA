// Mock-inference smoke test for the bundled server pilot. Uses only local
// fixtures: fake auth, fake model, in-memory reservation receipt, and the
// built knowledge assets in dist/. No network, no real provider, no secrets.
// Attestations below are synthetic mock claims for the smoke test only; they
// are not evidence about any real environment.
import { readFile } from "node:fs/promises";
import { runPilotChat } from "../../node_modules/.cache/mia-server-bundle/pilot.js";

const id = "12345678-1234-1234-1234-123456789abc";
const env = {
	MIA_EMERGENCY_STOP: "false",
	MIA_CLOUD_AI_ENABLED: "true",
	MIA_PILOT_MODE: "preview-simple",
	MIA_SELECTED_PROVIDER: "independent",
	MIA_AI_CONTRACT: "openai-compatible-v1",
	MIA_AI_API_KEY: "test-only",
	MIA_AI_ENDPOINT: "https://example.invalid/chat",
	MIA_AI_APPROVED_ORIGIN: "https://example.invalid",
	MIA_AI_MODEL: "mock",
	MIA_AUTH_PROJECT_URL: "https://abcdefghijklmnopqrst.supabase.co",
	MIA_AUTH_PUBLISHABLE_KEY: "sb_publishable_" + "x".repeat(32),
	MIA_PILOT_USER_ID: id,
	MIA_PILOT_GLOBAL_DAILY_MICROS: "1000000", MIA_PILOT_GLOBAL_MONTHLY_MICROS: "5000000",
	MIA_PILOT_USER_DAILY_MICROS: "1000000", MIA_PILOT_USER_MONTHLY_MICROS: "5000000",
	MIA_PRICING_INPUT_MICROS_PER_MILLION: "1000000", MIA_PRICING_OUTPUT_MICROS_PER_MILLION: "2000000",
	MIA_PRICING_MAX_INPUT_TOKENS: "10000", MIA_PRICING_SOURCE: "mock-fixture", MIA_PRICING_VERIFIED_AT: "2026-12-28",
};
const events = [];
const deps = {
	authFetch: async () => Response.json({ id, role: "authenticated" }),
	assets: {
		fetch: async (request) => {
			const file = new URL(request.url).pathname.split("/").at(-1);
			try {
				return new Response(await readFile("dist/knowledge/" + file), {
					headers: { "Content-Type": "application/json" },
				});
			} catch {
				return new Response(null, { status: 404 });
			}
		},
	},
	checkPermission: async () => true,
	priceBound: async () => ({
		inputTokenUpperBound: 10000,
		maxOutputTokens: 512,
		inputMicrosPerMillion: 1000000,
		outputMicrosPerMillion: 2000000,
	}),
	store: {
		reserveAtomic: async (r) => {
			events.push("reserve");
			return { approved: true, requestId: r.requestId, reservedMicros: r.reservation };
		},
		markUncertain: async () => true,
		reconcile: async () => ({ reconciled: true, overageMicros: 0, blockNewReservations: false }),
	},
	attestations: { revocationAuthoritative: true, previewCounterLimitsAcknowledged: true, budgetCapsProvisioned: true, assetsVerifiedOnline: true, retrievalQualityMeasured: true, secretManager: true, allowlistVerified: true, providerKeyLimitSet: true, reconciliationEvidence: true, emergencyStopDrill: true },
	modelFetch: async () => {
		events.push("model");
		return Response.json({
			choices: [{ message: { content: "Câu trả lời mô phỏng [1]" } }],
			usage: { prompt_tokens: 30, completion_tokens: 12, total_tokens: 42 },
		});
	},
};
const request = new Request("https://preview.example/api/intelligence/chat", {
	method: "POST",
	headers: {
		"Content-Type": "application/json",
		Origin: "https://preview.example",
		Authorization: "Bearer " + "x".repeat(32),
	},
	body: JSON.stringify({ question: "funding", language: "vi", task: 1 }),
});
const result = await runPilotChat(request, env, deps);
if (!result.answer.includes("[1]") || !result.references.length)
	throw Error("bundle smoke: unexpected result");
if (events.join(",") !== "reserve,model") throw Error("bundle smoke: order " + events);
console.log(
	"server bundle smoke PASS: mock inference with",
	result.references.length,
	"reference(s), correlation",
	result.correlationId.slice(0, 8),
);
