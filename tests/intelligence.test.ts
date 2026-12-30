import { test, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { committedMicros, markUncertain, reconcile } from "../server/intelligence/reconciliation.mjs";
import { createRateLimiter, denyRateLimit } from "../server/intelligence/rate-limit.mjs";
import { createPilotPermissionChecker, denyPermission } from "../server/intelligence/permission.mjs";
import { createFailClosedBudgetStore, createSqlBudgetStore } from "../server/intelligence/budget-store.mjs";
import { infer } from "../server/intelligence/provider.mjs";
import { authenticate } from "../server/intelligence/access.mjs";
import { assetReader } from "../server/intelligence/grounding";
import { runPilotChat } from "../server/intelligence/pilot";
import { bucket } from "../src/knowledge";
import { readIntelligenceStatus } from "../src/intelligence-status";
import { requestCloudAnswer } from "../src/cloud-chat";
import { validateProjectUrl } from "../src/backend";
import { PGlite } from "@electric-sql/pglite";

const pilotId = "12345678-1234-1234-1234-123456789abc";
const requestId = "22345678-1234-1234-1234-123456789abc";

test("reconciliation never releases unknown cost and flags overage", () => {
	const reserved = { reservedMicros: 100, state: "reserved", actualMicros: null };
	expect(committedMicros(reserved)).toBe(100);
	const uncertain = markUncertain(reserved);
	expect(uncertain.state).toBe("uncertain");
	expect(committedMicros(uncertain)).toBe(100);
	const under = reconcile(uncertain, 40);
	expect(under.blockNewReservations).toBe(false);
	expect(committedMicros(under.reservation)).toBe(100);
	const over = reconcile(reserved, 150);
	expect(over.overageMicros).toBe(50);
	expect(over.blockNewReservations).toBe(true);
	expect(committedMicros(over.reservation)).toBe(150);
	expect(() => reconcile(over.reservation, 1)).toThrow();
	expect(() => reconcile(reserved, -1)).toThrow();
});

test("rate limiter is a per-key brake and fails closed", () => {
	let now = 1000;
	const limiter = createRateLimiter({ limit: 2, windowMs: 60000, now: () => now });
	expect(limiter.check("user-a")).toBe(true);
	expect(limiter.check("user-a")).toBe(true);
	expect(limiter.check("user-a")).toBe(false);
	expect(limiter.check("user-b")).toBe(true);
	expect(limiter.check("")).toBe(false);
	now += 60001;
	expect(limiter.check("user-a")).toBe(true);
	expect(denyRateLimit.check("user-a")).toBe(false);
	expect(() => createRateLimiter({ limit: 0, windowMs: 1 })).toThrow();
});

test("permission checker denies by default and on revocation", async () => {
	expect(await denyPermission()).toBe(false);
	const noLookup = createPilotPermissionChecker({ pilotUserId: pilotId });
	expect(await noLookup({ userId: pilotId, provider: "angel" })).toBe(false);
	const ok = createPilotPermissionChecker({ pilotUserId: pilotId, isRevoked: async () => false });
	expect(await ok({ userId: pilotId, provider: "independent" })).toBe(true);
	expect(await ok({ userId: requestId, provider: "independent" })).toBe(false);
	expect(await ok({ userId: pilotId, provider: "other" })).toBe(false);
	const revoked = createPilotPermissionChecker({ pilotUserId: pilotId, isRevoked: async () => true });
	expect(await revoked({ userId: pilotId, provider: "angel" })).toBe(false);
	const broken = createPilotPermissionChecker({
		pilotUserId: pilotId,
		isRevoked: async () => { throw Error("down"); },
	});
	expect(await broken({ userId: pilotId, provider: "angel" })).toBe(false);
});

test("budget store defaults to denial; SQL adapter validates receipts", async () => {
	const denied = createFailClosedBudgetStore();
	expect((await denied.reserveAtomic({ userId: pilotId, requestId, provider: "angel", reservation: 10 })).approved).toBe(false);
	expect(await denied.markUncertain(requestId)).toBe(false);
	expect((await denied.reconcile(requestId, 1)).blockNewReservations).toBe(true);

	const calls: unknown[][] = [];
	const store = createSqlBudgetStore(async (text: string, params: unknown[]) => {
		calls.push([text, params]);
		if (text.includes("reserve(")) return [{ ok: true }];
		if (text.includes("mark_uncertain")) return [{ ok: true }];
		return [{ ok: true, overage_micros: 25 }];
	});
	expect(await store.reserveAtomic({ userId: pilotId, requestId, provider: "angel", reservation: 10 }))
		.toEqual({ approved: true, requestId, reservedMicros: 10 });
	expect(await store.markUncertain(requestId)).toBe(true);
	expect(await store.reconcile(requestId, 35))
		.toEqual({ reconciled: true, overageMicros: 25, blockNewReservations: true });
	expect((await store.reserveAtomic({ userId: "nope", requestId, provider: "angel", reservation: 10 })).approved).toBe(false);
	expect(calls).toHaveLength(3);
});

test("provider rejects oversized or malformed responses without retry", async () => {
	const env = {
		MIA_EMERGENCY_STOP: "false", MIA_CLOUD_AI_ENABLED: "true", MIA_PILOT_MODE: "preview-simple",
		MIA_AI_CONTRACT: "openai-compatible-v1", MIA_AI_API_KEY: "test-only",
		MIA_AI_ENDPOINT: "https://example.invalid/chat",
		MIA_AI_APPROVED_ORIGIN: "https://example.invalid", MIA_AI_MODEL: "mock",
	};
	let calls = 0;
	const big = async () => { calls++; return new Response("x".repeat(200000)); };
	await expect(infer({ env, provider: "independent", messages: [{ role: "user", content: "hi" }], authorize: async () => true, fetcher: big })).rejects.toThrow("response");
	const bad = async () => { calls++; return new Response("not json"); };
	await expect(infer({ env, provider: "independent", messages: [{ role: "user", content: "hi" }], authorize: async () => true, fetcher: bad })).rejects.toThrow("response");
	expect(calls).toBe(2);
});

test("auth rejects malformed pilot configuration before network", async () => {
	let calls = 0;
	const fetcher = async () => { calls++; return Response.json({ id: pilotId, role: "authenticated" }); };
	const request = new Request("https://preview.example/api/intelligence/chat", {
		headers: { Authorization: "Bearer " + "x".repeat(32) },
	});
	const base = {
		MIA_PILOT_MODE: "preview-simple",
		MIA_AUTH_PROJECT_URL: "https://abcdefghijklmnopqrst.supabase.co",
		MIA_AUTH_PUBLISHABLE_KEY: "sb_publishable_" + "x".repeat(32),
	};
	expect(await authenticate(request, { ...base, MIA_PILOT_USER_ID: "not-a-uuid" }, fetcher)).toBeNull();
	expect(calls).toBe(0);
	expect(await authenticate(request, { ...base, MIA_PILOT_USER_ID: pilotId }, fetcher)).toEqual({ id: pilotId });
	// Without the approved simple mode, identity check refuses entirely.
	expect(await authenticate(request, { ...base, MIA_PILOT_MODE: undefined, MIA_PILOT_USER_ID: pilotId }, fetcher)).toBeNull();
});

test("grounding rejects oversized index by declared length", async () => {
	const assets = {
		fetch: async () => new Response("{}", { headers: { "content-length": "99999999" } }),
	};
	await expect(assetReader(assets)("catalog")).rejects.toThrow("index too large");
});

function pilotDeps(overrides: Record<string, unknown> = {}) {
	const hash = "a".repeat(64), part = "terms-" + "b".repeat(64);
	const fixtures: Record<string, unknown> = {
		catalog: { documents: [{ id: "funding", title: "Funding", lang: "vi", hash, offset: 0, count: 1 }], parts: { [bucket("funding")]: part } },
		[part]: { funding: [0] },
		[hash]: ["Funding: nguồn lực được xác minh."],
	};
	const events: string[] = [];
	const env = {
		MIA_EMERGENCY_STOP: "false", MIA_CLOUD_AI_ENABLED: "true", MIA_PILOT_MODE: "preview-simple", MIA_SELECTED_PROVIDER: "independent",
		MIA_AI_CONTRACT: "openai-compatible-v1", MIA_AI_API_KEY: "test-only",
		MIA_AI_ENDPOINT: "https://example.invalid/chat", MIA_AI_APPROVED_ORIGIN: "https://example.invalid",
		MIA_AI_MODEL: "mock",
		MIA_AUTH_PROJECT_URL: "https://abcdefghijklmnopqrst.supabase.co",
		MIA_AUTH_PUBLISHABLE_KEY: "sb_publishable_" + "x".repeat(32),
		MIA_PILOT_USER_ID: pilotId,
		MIA_PILOT_GLOBAL_DAILY_MICROS: "1000000", MIA_PILOT_GLOBAL_MONTHLY_MICROS: "5000000",
		MIA_PILOT_USER_DAILY_MICROS: "1000000", MIA_PILOT_USER_MONTHLY_MICROS: "5000000",
		MIA_PRICING_INPUT_MICROS_PER_MILLION: "1000000", MIA_PRICING_OUTPUT_MICROS_PER_MILLION: "2000000",
		MIA_PRICING_MAX_INPUT_TOKENS: "10000", MIA_PRICING_SOURCE: "mock-fixture", MIA_PRICING_VERIFIED_AT: "2026-12-28",
	};
	const deps = {
		authFetch: async () => Response.json({ id: pilotId, role: "authenticated" }),
		assets: { fetch: async (r: Request) => {
			const file = new URL(r.url).pathname.split("/").at(-1)!.replace(/\.json$/, "");
			return file in fixtures ? Response.json(fixtures[file]) : new Response(null, { status: 404 });
		} },
		checkPermission: async () => true,
		priceBound: async () => ({ inputTokenUpperBound: 10000, maxOutputTokens: 512, inputMicrosPerMillion: 1000000, outputMicrosPerMillion: 2000000 }),
		store: {
			reserveAtomic: async (r: { requestId: string; reservation: number }) => {
				events.push("reserve");
				return { approved: true, requestId: r.requestId, reservedMicros: r.reservation };
			},
			markUncertain: async () => { events.push("uncertain"); return true; },
			reconcile: async () => ({ reconciled: true, overageMicros: 0, blockNewReservations: false }),
		},
		attestations: { revocationAuthoritative: true, previewCounterLimitsAcknowledged: true, budgetCapsProvisioned: true, assetsVerifiedOnline: true, retrievalQualityMeasured: true, secretManager: true, allowlistVerified: true, providerKeyLimitSet: true, reconciliationEvidence: true, emergencyStopDrill: true },
		modelFetch: async () => { events.push("model"); return Response.json({ choices: [{ message: { content: "Kết quả [1]" } }], usage: { prompt_tokens: 5, completion_tokens: 4, total_tokens: 9 } }); },
		...overrides,
	};
	const request = () => new Request("https://preview.example/api/intelligence/chat", {
		method: "POST",
		headers: { "Content-Type": "application/json", Origin: "https://preview.example", Authorization: "Bearer " + "x".repeat(32) },
		body: JSON.stringify({ question: "funding", language: "vi", task: 1 }),
	});
	return { env, deps, events, request };
}

test("pilot marks reservation uncertain on ambiguous model failure", async () => {
	const f = pilotDeps({ modelFetch: async () => { f.events.push("model"); throw Error("timeout"); } });
	await expect(runPilotChat(f.request(), f.env, f.deps)).rejects.toThrow("upstream_network_fetch");
	expect(f.events).toEqual(["reserve", "model", "uncertain"]);
});

test("pilot rate limit denies before grounding and reservation", async () => {
	const f = pilotDeps({ rateLimit: denyRateLimit });
	await expect(runPilotChat(f.request(), f.env, f.deps)).rejects.toThrow("quota_rate");
	expect(f.events).toEqual([]);
});

test("gateway status accepts only exact locked or enabled shapes", async () => {
	const stub = (body: unknown) => vi.stubGlobal("fetch", async () => Response.json(body));
	stub({ cloud: "locked", angel: "locked", reason: "activation_pending" });
	expect(await readIntelligenceStatus()).toBe("locked");
	stub({ cloud: "enabled", angel: "locked", reason: "ready" });
	expect(await readIntelligenceStatus()).toBe("enabled");
	stub({ cloud: "enabled", angel: "enabled", reason: "activation_pending" });
	expect(await readIntelligenceStatus()).toBe("unavailable");
	stub({ cloud: "enabled" });
	expect(await readIntelligenceStatus()).toBe("unavailable");
	vi.unstubAllGlobals();
});

test("cloud transport maps authorization and quota without retry", async () => {
	const token = "x".repeat(32);
	for (const [status, code] of [[401, "authentication"], [403, "authorization"], [429, "quota"], [503, "activation_pending"]] as const) {
		let calls = 0;
		await expect(requestCloudAnswer("Hello", "en", 0, token, new AbortController().signal,
			async () => { calls++; return new Response(null, { status }); })).rejects.toThrow(code);
		expect(calls).toBe(1);
	}
});

test("account backend URL override accepts only https Supabase projects", () => {
	expect(validateProjectUrl("")).toContain(".supabase.co");
	expect(validateProjectUrl("https://abcdefghijklmnopqrst.supabase.co"))
		.toBe("https://abcdefghijklmnopqrst.supabase.co");
	expect(() => validateProjectUrl("http://abcdefghijklmnopqrst.supabase.co")).toThrow();
	expect(() => validateProjectUrl("https://evil.example")).toThrow();
});

test("budget SQL uncertain and reconcile lifecycle with overage", async () => {
	const db = new PGlite();
	try {
		await db.exec(readFileSync("server/intelligence/sql/pilot-budget.sql", "utf8"));
		await db.exec("update mia_ai_private.budget set enabled=true,daily_micros=1000,monthly_micros=1000 where scope='global'");
		await db.query("insert into mia_ai_private.budget(scope,enabled,daily_micros,monthly_micros) values ($1,true,1000,1000)", ["user:" + pilotId]);
		const reserve = async (amount: number) =>
			(await db.query<{ ok: boolean }>("select mia_ai_private.reserve($1::uuid,$2::uuid,'independent',$3::bigint) as ok", [requestId, pilotId, amount])).rows[0].ok;
		expect(await reserve(100)).toBe(true);
		expect((await db.query<{ ok: boolean }>("select mia_ai_private.mark_uncertain($1::uuid) as ok", [requestId])).rows[0].ok).toBe(true);
		const rec = (await db.query<{ ok: boolean; overage_micros: string }>(
			"select ok, overage_micros from mia_ai_private.reconcile($1::uuid,$2::bigint)", [requestId, 130])).rows[0];
		expect(rec.ok).toBe(true);
		expect(Number(rec.overage_micros)).toBe(30);
		const again = (await db.query<{ ok: boolean }>(
			"select ok from mia_ai_private.reconcile($1::uuid,$2::bigint)", [requestId, 1])).rows[0];
		expect(again.ok).toBe(false);
	} finally {
		await db.close();
	}
}, 30000);
