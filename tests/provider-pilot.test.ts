import { test, expect } from "vitest";
import { readFileSync } from "node:fs";
import { infer } from "../server/intelligence/provider.mjs";
import {
	PROVIDER_CANDIDATES,
	createPriceBound,
	maxTurnsWithinCaps,
	worstCaseReservationMicros,
} from "../server/intelligence/pricing.mjs";
import { runEmergencyStopDrill } from "../server/intelligence/emergency-drill.mjs";
import { evaluateActivationReadiness } from "../server/intelligence/activation.mjs";
import { PGlite } from "@electric-sql/pglite";

const env = {
	MIA_EMERGENCY_STOP: "false",
	MIA_CLOUD_AI_ENABLED: "true",
	MIA_AI_CONTRACT: "openai-compatible-v1",
	MIA_AI_API_KEY: "test-only",
	MIA_AI_ENDPOINT: "https://example.invalid/chat",
	MIA_AI_APPROVED_ORIGIN: "https://example.invalid",
	MIA_AI_MODEL: "mock",
};
const messages = [{ role: "user", content: "Xin chào MIA" }];
const ok = (usage: unknown) =>
	Response.json({ choices: [{ message: { content: "Chào bạn" } }], usage });

test("provider makes exactly one attempt on 401/403/429/5xx, no blind retry", async () => {
	for (const status of [401, 403, 429, 500, 503]) {
		let calls = 0;
		const fetcher = async () => {
			calls++;
			return new Response("upstream detail must not leak", { status });
		};
		await expect(
			infer({ env, provider: "independent", messages, authorize: async () => true, fetcher }),
		).rejects.toThrow("upstream_" + status);
		expect(calls).toBe(1);
	}
});

test("provider timeout and caller abort surface without retry", async () => {
	let calls = 0;
	const hanging = (_url: unknown, init: { signal: AbortSignal }) =>
		new Promise((_resolve, reject) => {
			calls++;
			init.signal.addEventListener("abort", () =>
				reject(Object.assign(Error("aborted"), { name: "AbortError" })),
			);
		});
	await expect(
		infer({ env, provider: "independent", messages, authorize: async () => true, fetcher: hanging as typeof fetch, timeoutMs: 20 }),
	).rejects.toThrow("upstream_timeout");
	expect(calls).toBe(1);

	const controller = new AbortController();
	controller.abort();
	let authorizeCalls = 0;
	await expect(
		infer({
			env, provider: "independent", messages, signal: controller.signal,
			authorize: async () => { authorizeCalls++; return true; },
			fetcher: async () => { calls++; return ok(null); },
		}),
	).rejects.toThrow("aborted");
	expect(authorizeCalls).toBe(0);
	expect(calls).toBe(1);
});

test("provider parses usage strictly and rejects over-cap output", async () => {
	const good = await infer({
		env, provider: "independent", messages, authorize: async () => true,
		fetcher: async () => ok({ prompt_tokens: 100, completion_tokens: 40, total_tokens: 140, completion_tokens_details: { reasoning_tokens: 10 } }),
	});
	expect(good.usage).toEqual({ promptTokens: 100, completionTokens: 40, totalTokens: 140, reasoningTokens: 10, overOutputBound: false });

	for (const usage of [
		{ prompt_tokens: 100, completion_tokens: 513, total_tokens: 613 },
		{ prompt_tokens: 100, completion_tokens: 40, total_tokens: 999 },
		{ prompt_tokens: -1, completion_tokens: 40 },
		{ prompt_tokens: 100.5, completion_tokens: 40 },
		{ total_tokens: 9 },
		"lots",
	]) {
		await expect(
			infer({ env, provider: "independent", messages, authorize: async () => true, fetcher: async () => ok(usage) }),
		).rejects.toThrow("response");
	}
	const none = await infer({
		env, provider: "independent", messages, authorize: async () => true,
		fetcher: async () => ok(undefined),
	});
	expect(none.usage).toBeNull();
});

test("pricing bound: worst case per turn fits approved caps with real headroom", () => {
	const byId = Object.fromEntries(PROVIDER_CANDIDATES.map((c) => [c.id, c]));
	// 12,000 input tokens + 512 output tokens, conservative bound rates.
	expect(worstCaseReservationMicros(byId["openai-gpt-6-luna"])).toBe(1756);
	expect(worstCaseReservationMicros(byId["anthropic-claude-haiku-5-5"])).toBe(1456);
	expect(worstCaseReservationMicros(byId["deepseek-flash"])).toBe(4215);
	expect(worstCaseReservationMicros(byId["google-gemini-3-5-flash-lite"])).toBe(4880);
	expect(maxTurnsWithinCaps(byId["openai-gpt-6-luna"])).toEqual({
		perTurnMicros: 1756, perDay: 569, perMonth: 2847,
	});
	expect(maxTurnsWithinCaps(byId["deepseek-flash"])).toEqual({
		perTurnMicros: 4215, perDay: 237, perMonth: 1186,
	});
	for (const c of PROVIDER_CANDIDATES) {
		expect(c.verifiedAt).toBe("2026-12-28");
		expect(c.source.startsWith("https://")).toBe(true);
	}
});

test("price bound refuses oversized prompts before reservation", async () => {
	const bound = createPriceBound({
		MIA_PRICING_INPUT_MICROS_PER_MILLION: "125000",
		MIA_PRICING_OUTPUT_MICROS_PER_MILLION: "500000",
		MIA_PRICING_MAX_INPUT_TOKENS: "12000",
	});
	const small = await bound({ messages, maxOutputTokens: 512 });
	expect(small?.inputTokenUpperBound).toBeGreaterThan(0);
	expect(small?.inputTokenUpperBound).toBeLessThanOrEqual(12000);
	const big = [{ role: "user", content: "ữ".repeat(6000) }]; // 18,000 UTF-8 bytes
	expect(await bound({ messages: big, maxOutputTokens: 512 })).toBeNull();
	expect(await bound({ messages, maxOutputTokens: 1024 })).toBeNull();
});

test("emergency stop drill refuses before authorize and provider", async () => {
	const result = await runEmergencyStopDrill();
	expect(result).toMatchObject({ ok: true, refused: true, providerCalls: 0, authorizeCalls: 0, ready: false });
});

test("activation validator blocks daily cap above approved 1 USD frame", () => {
	const report = evaluateActivationReadiness({
		MIA_PILOT_GLOBAL_DAILY_MICROS: "2000000",
		MIA_PILOT_GLOBAL_MONTHLY_MICROS: "5000000",
		MIA_PILOT_USER_DAILY_MICROS: "1000000",
		MIA_PILOT_USER_MONTHLY_MICROS: "5000000",
	}, {});
	const gate = report.gates.find((g) => g.id === "budget_caps");
	expect(gate).toMatchObject({ status: "BLOCKED", reason: "above_daily_ceiling" });
});

test("pilot infra SQL: revocation defaults to revoked, role is execute-only", async () => {
	const db = new PGlite();
	try {
		await db.exec(readFileSync("server/intelligence/sql/pilot-budget.sql", "utf8"));
		await db.exec(readFileSync("server/intelligence/sql/pilot-infra.sql", "utf8"));
		const pilotId = "12345678-1234-1234-1234-123456789abc";
		const unknown = (await db.query<{ r: boolean }>(
			"select mia_ai_private.is_revoked($1::uuid) as r", [pilotId])).rows[0].r;
		expect(unknown).toBe(true);
		await db.query(
			"insert into mia_ai_private.revocation(user_id, revoked) values ($1, false)", [pilotId]);
		const allowed = (await db.query<{ r: boolean }>(
			"select mia_ai_private.is_revoked($1::uuid) as r", [pilotId])).rows[0].r;
		expect(allowed).toBe(false);
		const role = (await db.query<{ rolcanlogin: boolean; rolsuper: boolean }>(
			"select rolcanlogin, rolsuper from pg_roles where rolname='mia_pilot_server'")).rows[0];
		expect(role).toEqual({ rolcanlogin: false, rolsuper: false });
		const tableGrant = (await db.query<{ ok: boolean }>(
			"select has_table_privilege('mia_pilot_server','mia_ai_private.budget','select') as ok")).rows[0].ok;
		expect(tableGrant).toBe(false);
		const fnGrant = (await db.query<{ ok: boolean }>(
			"select has_function_privilege('mia_pilot_server','mia_ai_private.reserve(uuid,uuid,text,bigint)','execute') as ok")).rows[0].ok;
		expect(fnGrant).toBe(true);
	} finally {
		await db.close();
	}
}, 30000);
