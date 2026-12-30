import { test, expect } from "vitest";
import {
	evaluateActivationReadiness,
	assertActivationReady,
} from "../server/intelligence/activation.mjs";
import { runPilotChat } from "../server/intelligence/pilot";

const pilotId = "12345678-1234-1234-1234-123456789abc";

// Complete synthetic configuration. Values are fixtures, not real secrets.
function fullEnv(overrides: Record<string, string | undefined> = {}) {
	return {
		MIA_EMERGENCY_STOP: "false",
		MIA_CLOUD_AI_ENABLED: "true",
		MIA_PILOT_MODE: "preview-simple",
		MIA_SELECTED_PROVIDER: "independent",
		MIA_AI_CONTRACT: "openai-compatible-v1",
		MIA_AI_API_KEY: "fixture-secret-value",
		MIA_AI_ENDPOINT: "https://example.invalid/chat",
		MIA_AI_APPROVED_ORIGIN: "https://example.invalid",
		MIA_AI_MODEL: "mock",
		MIA_AUTH_PROJECT_URL: "https://abcdefghijklmnopqrst.supabase.co",
		MIA_AUTH_PUBLISHABLE_KEY: "sb_publishable_" + "x".repeat(32),
		MIA_PILOT_USER_ID: pilotId,
		MIA_PILOT_GLOBAL_DAILY_MICROS: "1000000",
		MIA_PILOT_GLOBAL_MONTHLY_MICROS: "5000000",
		MIA_PILOT_USER_DAILY_MICROS: "1000000",
		MIA_PILOT_USER_MONTHLY_MICROS: "5000000",
		MIA_PRICING_INPUT_MICROS_PER_MILLION: "1000000",
		MIA_PRICING_OUTPUT_MICROS_PER_MILLION: "2000000",
		MIA_PRICING_MAX_INPUT_TOKENS: "10000",
		MIA_PRICING_SOURCE: "fixture",
		MIA_PRICING_VERIFIED_AT: "2026-12-28",
		...overrides,
	};
}
function fullDeps(overrides: Record<string, unknown> = {}) {
	return {
		checkPermission: async () => true,
		priceBound: async () => ({
			inputTokenUpperBound: 10000,
			maxOutputTokens: 512,
			inputMicrosPerMillion: 1000000,
			outputMicrosPerMillion: 2000000,
		}),
		store: {
			reserveAtomic: async () => ({ approved: false }),
			markUncertain: async () => false,
			reconcile: async () => ({
				reconciled: false,
				overageMicros: 0,
				blockNewReservations: true,
			}),
		},
		assets: { fetch: async () => new Response(null, { status: 404 }) },
		attestations: {
			revocationAuthoritative: true,
			previewCounterLimitsAcknowledged: true,
			budgetCapsProvisioned: true,
			assetsVerifiedOnline: true,
			retrievalQualityMeasured: true,
			secretManager: true,
			allowlistVerified: true,
			providerKeyLimitSet: true,
			reconciliationEvidence: true,
			emergencyStopDrill: true,
		},
		...overrides,
	};
}
const gate = (report: ReturnType<typeof evaluateActivationReadiness>, id: string) =>
	report.gates.find((g) => g.id === id);

test("empty configuration is locked and honest, never ready", () => {
	const report = evaluateActivationReadiness({}, {});
	expect(report.ready).toBe(false);
	expect(report.mode).toBe("locked");
	expect(gate(report, "cloud_switch")?.status).toBe("BLOCKED");
	expect(gate(report, "emergency_stop")?.status).toBe("BLOCKED");
	expect(gate(report, "provider_selected")?.status).toBe("MISSING");
	expect(gate(report, "budget_caps")?.status).toBe("MISSING");
	expect(report.summary.pass).toBeLessThan(report.summary.total);
});

test("complete synthetic configuration passes every gate", () => {
	const report = evaluateActivationReadiness(fullEnv(), fullDeps());
	expect(report.gates.filter((g) => g.status !== "PASS")).toEqual([]);
	expect(report.ready).toBe(true);
	expect(() => assertActivationReady(fullEnv(), fullDeps())).not.toThrow();
});

test("secret in a VITE_ variable is blocked and never echoed", () => {
	const report = evaluateActivationReadiness(
		fullEnv({ VITE_MIA_AI_API_KEY: "fixture-secret-value" }),
		fullDeps(),
	);
	expect(report.ready).toBe(false);
	expect(gate(report, "secret_hygiene")?.status).toBe("BLOCKED");
	expect(JSON.stringify(report)).not.toContain("fixture-secret-value");
});

test("ambiguous switches and engaged emergency stop are blocked", () => {
	for (const env of [
		fullEnv({ MIA_CLOUD_AI_ENABLED: "yes" }),
		fullEnv({ MIA_EMERGENCY_STOP: "1" }),
		fullEnv({ MIA_EMERGENCY_STOP: undefined }),
	]) {
		expect(evaluateActivationReadiness(env, fullDeps()).ready).toBe(false);
	}
	const stopped = evaluateActivationReadiness(
		fullEnv({ MIA_EMERGENCY_STOP: "true" }),
		fullDeps(),
	);
	expect(gate(stopped, "emergency_stop")).toMatchObject({
		status: "BLOCKED",
		reason: "switch_engaged",
	});
	const off = evaluateActivationReadiness(
		fullEnv({ MIA_CLOUD_AI_ENABLED: "false" }),
		fullDeps(),
	);
	expect(gate(off, "cloud_switch")?.status).toBe("MISSING");
});

test("budget caps refuse unlimited, zero, inconsistent and over-ceiling values", () => {
	for (const [overrides, status] of [
		[{ MIA_PILOT_GLOBAL_MONTHLY_MICROS: "unlimited" }, "BLOCKED"],
		[{ MIA_PILOT_GLOBAL_DAILY_MICROS: "0" }, "BLOCKED"],
		[{ MIA_PILOT_GLOBAL_DAILY_MICROS: "-5" }, "BLOCKED"],
		[{ MIA_PILOT_GLOBAL_MONTHLY_MICROS: "5000001" }, "BLOCKED"],
		[{ MIA_PILOT_GLOBAL_DAILY_MICROS: "6000000" }, "BLOCKED"],
		[{ MIA_PILOT_USER_MONTHLY_MICROS: "6000000" }, "BLOCKED"],
		[{ MIA_PILOT_USER_DAILY_MICROS: undefined }, "MISSING"],
	] as const) {
		const report = evaluateActivationReadiness(fullEnv(overrides), fullDeps());
		expect(gate(report, "budget_caps")?.status).toBe(status);
		expect(report.ready).toBe(false);
	}
});

test("ANGEL AI requires confirmed access and the verified endpoint; no silent fallback", () => {
	const angel = {
		MIA_SELECTED_PROVIDER: "angel",
		ANGEL_AI_CONTRACT: "angel-chat-sse-v1",
		ANGEL_AI_API_KEY: "fixture-secret-value",
		ANGEL_AI_ENDPOINT:
			"https://zghvgxwdpsapvuvvdgjl.supabase.co/functions/v1/angel-chat",
		ANGEL_AI_APPROVED_ORIGIN: "https://zghvgxwdpsapvuvvdgjl.supabase.co",
		ANGEL_AI_MODEL: "gemini-2.5-flash",
	};
	const noAccess = evaluateActivationReadiness(fullEnv(angel), fullDeps());
	expect(gate(noAccess, "angel_access")?.status).toBe("BLOCKED");
	expect(noAccess.ready).toBe(false);
	const withAccess = evaluateActivationReadiness(
		fullEnv({ ...angel, ANGEL_AI_ACCESS_CONFIRMED: "true" }),
		fullDeps(),
	);
	expect(withAccess.ready).toBe(true);
	const wrongOrigin = evaluateActivationReadiness(
		fullEnv({
			...angel,
			ANGEL_AI_ACCESS_CONFIRMED: "true",
			ANGEL_AI_ENDPOINT: "https://evil.example/chat",
			ANGEL_AI_APPROVED_ORIGIN: "https://evil.example",
		}),
		fullDeps(),
	);
	expect(gate(wrongOrigin, "provider_endpoint")?.status).toBe("BLOCKED");
});

test("existing Auth identity-only allowlist passes; wrong secret and unknown config blocked", () => {
	// Preview-simple: existing Auth only confirms identity; one allowlisted
	// account; no pilot writes to the production database.
	const prod = evaluateActivationReadiness(
		fullEnv({
			MIA_AUTH_PROJECT_URL: "https://yihylnovezzfutboqyah.supabase.co",
		}),
		fullDeps(),
	);
	expect(gate(prod, "auth_pilot_config")?.status).toBe("PASS");
	expect(gate(prod, "pilot_mode")?.status).toBe("PASS");
	const noMode = evaluateActivationReadiness(
		fullEnv({ MIA_PILOT_MODE: undefined }), fullDeps());
	expect(gate(noMode, "pilot_mode")?.status).toBe("MISSING");
	expect(noMode.ready).toBe(false);
	const wrongSecret = evaluateActivationReadiness(
		fullEnv({ MIA_AI_API_KEY: "sb_publishable_" + "x".repeat(32) }),
		fullDeps(),
	);
	expect(gate(wrongSecret, "provider_secret")?.status).toBe("BLOCKED");
	const typo = evaluateActivationReadiness(
		fullEnv({ MIA_CLOUD_AI_ENABLE: "true" }),
		fullDeps(),
	);
	expect(gate(typo, "unknown_config")?.status).toBe("BLOCKED");
	expect(JSON.stringify(typo)).not.toContain("fixture-secret-value");
});

test("pricing bound requires source, date and a reservable worst case", () => {
	const noSource = evaluateActivationReadiness(
		fullEnv({ MIA_PRICING_SOURCE: undefined }),
		fullDeps(),
	);
	expect(gate(noSource, "pricing_bound")?.status).toBe("MISSING");
	const badDate = evaluateActivationReadiness(
		fullEnv({ MIA_PRICING_VERIFIED_AT: "28/12/2026" }),
		fullDeps(),
	);
	expect(gate(badDate, "pricing_bound")?.status).toBe("BLOCKED");
	// Worst case: 10000 input tokens at 1 USD/M + 512 output at 2 USD/M is
	// 11024 micros, above a 10000-micro daily cap.
	const tooSmall = evaluateActivationReadiness(
		fullEnv({
			MIA_PILOT_GLOBAL_DAILY_MICROS: "10000",
			MIA_PILOT_USER_DAILY_MICROS: "10000",
		}),
		fullDeps(),
	);
	expect(gate(tooSmall, "pricing_bound")).toMatchObject({
		status: "BLOCKED",
		reason: "worst_case_exceeds_daily_cap",
	});
});

test("missing wiring or attestation keeps the pilot locked", () => {
	const noAttest = evaluateActivationReadiness(fullEnv(), {
		...fullDeps(),
		attestations: {},
	});
	expect(noAttest.ready).toBe(false);
	expect(gate(noAttest, "revocation_checker")?.status).toBe("MISSING");
	expect(gate(noAttest, "secret_manager")?.status).toBe("MISSING");
	expect(() => assertActivationReady(fullEnv(), {})).toThrow(
		"activation_not_ready",
	);
});

test("pilot refuses incomplete activation before auth, reservation or model", async () => {
	const events: string[] = [];
	const deps = {
		...fullDeps(),
		attestations: {},
		authFetch: async () => {
			events.push("auth");
			return Response.json({ id: pilotId, role: "authenticated" });
		},
		modelFetch: async () => {
			events.push("model");
			return Response.json({ choices: [{ message: { content: "x" } }] });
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
	await expect(runPilotChat(request, fullEnv(), deps)).rejects.toThrow(
		"activation_not_ready",
	);
	expect(events).toEqual([]);
});
