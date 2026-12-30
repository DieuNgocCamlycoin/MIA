import { test, expect } from "vitest";
import {
	infer,
	ANGEL_AI_ENDPOINT,
	ANGEL_AI_BASE_PROMPT_TOKENS,
} from "../server/intelligence/provider.mjs";
import { evaluateActivationReadiness } from "../server/intelligence/activation.mjs";
import { createPriceBound } from "../server/intelligence/pricing.mjs";

// Angel AI contract verified 2026-12-29 (one real probe: HTTP 200,
// prompt_tokens 8512, completion_tokens 87). Mock only here: no real call,
// fixture key only. POST angel-chat, x-api-key header, {messages} body,
// SSE delta chunks, model gemini-2.5-flash, usage, [DONE].
const base = {
	MIA_EMERGENCY_STOP: "false",
	MIA_CLOUD_AI_ENABLED: "true",
	ANGEL_AI_ACCESS_CONFIRMED: "true",
	ANGEL_AI_CONTRACT: "angel-chat-sse-v1",
	ANGEL_AI_API_KEY: "fixture-secret-value",
};
const messages = [{ role: "user", content: "Cha Vũ Trụ là ai?" }];

function sse(chunks: string[], init: ResponseInit = {}) {
	return new Response(chunks.join(""), {
		headers: { "Content-Type": "text/event-stream" },
		...init,
	});
}
const chunk = (content: string, extra: object = {}) =>
	`data: ${JSON.stringify({
		choices: [{ delta: { content } }],
		model: "gemini-2.5-flash",
		...extra,
	})}\n\n`;
const usageChunk = (prompt = 8512, completion = 87) =>
	chunk("", {
		usage: {
			prompt_tokens: prompt,
			completion_tokens: completion,
			total_tokens: prompt + completion,
		},
	});

test("angel SSE: verified endpoint/header/body, deltas joined, usage parsed", async () => {
	let seen: { url: string; init: RequestInit } | undefined;
	// Split one event across network chunks, including mid-line.
	const wire = chunk("Cha là ") + chunk("Nguồn Gốc Đầu Tiên.") + usageChunk() + "data: [DONE]\n\n";
	const fetcher = async (url: string, init: RequestInit) => {
		seen = { url: String(url), init };
		const stream = new ReadableStream({
			start(controller) {
				const bytes = new TextEncoder().encode(wire);
				controller.enqueue(bytes.slice(0, 17));
				controller.enqueue(bytes.slice(17, 90));
				controller.enqueue(bytes.slice(90));
				controller.close();
			},
		});
		return new Response(stream, {
			headers: { "Content-Type": "text/event-stream" },
		});
	};
	const out = await infer({
		env: base, provider: "angel", messages,
		authorize: async () => true, fetcher: fetcher as typeof fetch,
	});
	expect(out.answer).toBe("Cha là Nguồn Gốc Đầu Tiên.");
	expect(out.model).toBe("gemini-2.5-flash");
	expect(out.usage).toMatchObject({
		promptTokens: 8512, completionTokens: 87, totalTokens: 8599,
		overOutputBound: false,
	});
	expect(seen?.url).toBe(ANGEL_AI_ENDPOINT);
	const headers = seen?.init.headers as Record<string, string>;
	expect(headers["x-api-key"]).toBe("fixture-secret-value");
	expect(headers.Authorization).toBeUndefined();
	// Verified body is messages only: no model/max-tokens/stream fields.
	expect(JSON.parse(String(seen?.init.body))).toEqual({ messages });
});

test("angel key normalization: pasted whitespace/quotes/newlines send clean header", async () => {
	for (const dirty of [
		'  "fixture-secret-value"\n',
		"'fixture-secret-value'",
		"fixture-secret-\nvalue",
		"x-api-key: fixture-secret-value",
		"\uFEFF fixture-secret-value \r\n",
	]) {
		let seenKey: string | undefined;
		const fetcher = async (_url: string, init: RequestInit) => {
			seenKey = (init.headers as Record<string, string>)["x-api-key"];
			// Simulate Workers rejecting an invalid header value.
			new Headers(init.headers as Record<string, string>);
			return sse([chunk("sạch"), usageChunk(), "data: [DONE]\n\n"]);
		};
		const out = await infer({
			env: { ...base, ANGEL_AI_API_KEY: dirty }, provider: "angel", messages,
			authorize: async () => true, fetcher: fetcher as typeof fetch,
		});
		expect(out.answer).toBe("sạch");
		expect(seenKey).toBe("fixture-secret-value");
	}
});

test("angel key format: non-header-safe key fails before authorize/fetch", async () => {
	let calls = 0;
	let authorizeCalls = 0;
	await expect(
		infer({
			env: { ...base, ANGEL_AI_API_KEY: "khóa-tiếng-việt-không-hợp-lệ" },
			provider: "angel", messages,
			authorize: async () => { authorizeCalls++; return true; },
			fetcher: (async () => { calls++; return sse([]); }) as typeof fetch,
		}),
	).rejects.toThrow("upstream_key_format");
	expect(calls).toBe(0);
	expect(authorizeCalls).toBe(0);
});

test("angel fetch TypeError: safe diagnostic slug, no raw message leak", async () => {
	const headerError = async () => {
		throw new TypeError("Invalid character in header content [x-api-key] fixture-secret-value");
	};
	const error = await infer({
		env: base, provider: "angel", messages,
		authorize: async () => true, fetcher: headerError as typeof fetch,
	}).catch((e: Error) => e);
	expect((error as Error).message).toBe("upstream_key_format");
	expect((error as Error).message).not.toContain("fixture-secret-value");
	const dnsError = async () => { throw new TypeError("fetch failed: getaddrinfo ENOTFOUND"); };
	await expect(
		infer({ env: base, provider: "angel", messages, authorize: async () => true, fetcher: dnsError as typeof fetch }),
	).rejects.toThrow("upstream_network_dns");
});

test("angel SSE: tolerant of late error, missing usage/DONE, model variant", async () => {
	const tolerant = [
		sse([chunk("một phần"), `data: ${JSON.stringify({ error: { message: "boom fixture-secret-value" } })}\n\n`]),
		sse([chunk("không usage"), "data: [DONE]\n\n"]),
		sse([chunk("thiếu DONE"), usageChunk()]),
		sse([chunk("sai model").replace("gemini-2.5-flash", "other-model"), usageChunk(), "data: [DONE]\n\n"]),
	];
	for (const response of tolerant) {
		const out = await infer({
			env: base, provider: "angel", messages,
			authorize: async () => true,
			fetcher: (async () => response) as typeof fetch,
		});
		expect(out.answer.length).toBeGreaterThan(0);
		expect(JSON.stringify(out)).not.toContain("fixture-secret-value");
	}
	const fatal = [
		sse(["data: {not json}\n\n"]),
		sse([chunk(""), usageChunk(), "data: [DONE]\n\n"]),
		new Response(JSON.stringify({ choices: [] }), {
			headers: { "Content-Type": "application/json" },
		}),
	];
	for (const response of fatal) {
		const error = await infer({
			env: base, provider: "angel", messages,
			authorize: async () => true,
			fetcher: (async () => response) as typeof fetch,
		}).catch((e: Error) => e);
		expect((error as Error).message).toBe("response");
	}
});

test("angel SSE: completion above 512 bound is flagged, not discarded", async () => {
	const out = await infer({
		env: base, provider: "angel", messages,
		authorize: async () => true,
		fetcher: (async () =>
			sse([chunk("dài"), usageChunk(8600, 900), "data: [DONE]\n\n"])) as typeof fetch,
	});
	expect(out.answer).toBe("dài");
	expect(out.usage).toMatchObject({ completionTokens: 900, overOutputBound: true });
});

test("angel SSE: oversized stream refused", async () => {
	const big = chunk("x".repeat(200_000)) + usageChunk() + "data: [DONE]\n\n";
	await expect(
		infer({
			env: base, provider: "angel", messages,
			authorize: async () => true,
			fetcher: (async () => sse([big])) as typeof fetch,
		}),
	).rejects.toThrow("response");
});

test("angel fails closed: access, contract, endpoint, model, shape, key", async () => {
	let calls = 0;
	const fetcher = async () => { calls++; return sse([]); };
	for (const env of [
		{ ...base, ANGEL_AI_ACCESS_CONFIRMED: undefined },
		{ ...base, ANGEL_AI_CONTRACT: "angel-configurable-v1" },
		{ ...base, ANGEL_AI_CONTRACT: "openai-compatible-v1" },
		{ ...base, ANGEL_AI_ENDPOINT: "https://angel.fun.rich/chat" },
		{ ...base, ANGEL_AI_APPROVED_ORIGIN: "https://angel.fun.rich" },
		{ ...base, ANGEL_AI_MODEL: "other-model" },
		{ ...base, ANGEL_AI_AUTH_HEADER: "Authorization" },
		{ ...base, ANGEL_AI_MAX_TOKENS_FIELD: "max_tokens" },
		{ ...base, ANGEL_AI_API_KEY: undefined },
	]) {
		await expect(
			infer({ env, provider: "angel", messages, authorize: async () => true, fetcher: fetcher as typeof fetch }),
		).rejects.toThrow();
	}
	expect(calls).toBe(0);
});

test("angel: 401/403/429/5xx once, no leak; timeout/abort no retry", async () => {
	for (const status of [401, 403, 429, 500]) {
		let calls = 0;
		const fetcher = async () => {
			calls++;
			return new Response("secret detail fixture-secret-value", { status });
		};
		const error = await infer({
			env: base, provider: "angel", messages,
			authorize: async () => true, fetcher: fetcher as typeof fetch,
		}).catch((e: Error) => e);
		expect((error as Error).message).toBe("upstream_" + status);
		expect((error as Error).message).not.toContain("fixture-secret-value");
		expect(calls).toBe(1);
	}
	let calls = 0;
	const hanging = (_url: string, init: { signal: AbortSignal }) =>
		new Promise((_r, reject) => {
			calls++;
			init.signal.addEventListener("abort", () =>
				reject(Object.assign(Error("aborted"), { name: "AbortError" })));
		});
	await expect(
		infer({ env: base, provider: "angel", messages, authorize: async () => true, fetcher: hanging as typeof fetch, timeoutMs: 20 }),
	).rejects.toThrow("upstream_timeout");
	expect(calls).toBe(1);
	const controller = new AbortController();
	controller.abort();
	let authorizeCalls = 0;
	await expect(
		infer({
			env: base, provider: "angel", messages, signal: controller.signal,
			authorize: async () => { authorizeCalls++; return true; },
			fetcher: async () => { calls++; return sse([]); },
		}),
	).rejects.toThrow("aborted");
	expect(authorizeCalls).toBe(0);
	expect(calls).toBe(1);
});

test("pricing bound: angel reservation includes ~8512-token base prompt", async () => {
	const bound = createPriceBound({
		MIA_PRICING_INPUT_MICROS_PER_MILLION: "100000",
		MIA_PRICING_OUTPUT_MICROS_PER_MILLION: "500000",
		MIA_PRICING_MAX_INPUT_TOKENS: "12000",
	});
	const angel = await bound({ provider: "angel", messages, maxOutputTokens: 512 });
	const bytes = new TextEncoder().encode(JSON.stringify(messages)).length;
	expect(angel?.inputTokenUpperBound).toBe(bytes + ANGEL_AI_BASE_PROMPT_TOKENS);
	const independent = await bound({ provider: "independent", messages, maxOutputTokens: 512 });
	expect(independent?.inputTokenUpperBound).toBe(bytes);
	// A ceiling below base prompt + messages refuses before reservation.
	const tight = createPriceBound({
		MIA_PRICING_INPUT_MICROS_PER_MILLION: "100000",
		MIA_PRICING_OUTPUT_MICROS_PER_MILLION: "500000",
		MIA_PRICING_MAX_INPUT_TOKENS: "8512",
	});
	expect(await tight({ provider: "angel", messages, maxOutputTokens: 512 })).toBeNull();
});

test("activation: verified angel contract passes its gates; pricing still locked", () => {
	const env = { ...base, MIA_SELECTED_PROVIDER: "angel" };
	const report = evaluateActivationReadiness(env, {});
	const gate = (id: string) => report.gates.find((g) => g.id === id);
	expect(gate("angel_access")).toMatchObject({ status: "PASS" });
	expect(gate("provider_contract")).toMatchObject({ status: "PASS" });
	expect(gate("provider_auth_shape")).toMatchObject({ status: "PASS" });
	expect(gate("provider_endpoint")).toMatchObject({ status: "PASS" });
	expect(gate("provider_model")).toMatchObject({ status: "PASS" });
	// No verified Angel AI price list yet: pricing stays MISSING, pilot locked.
	expect(gate("pricing_bound")).toMatchObject({ status: "MISSING" });
	expect(report.ready).toBe(false);
	const oldContract = evaluateActivationReadiness(
		{ ...env, ANGEL_AI_CONTRACT: "angel-configurable-v1" }, {});
	expect(oldContract.gates.find((g) => g.id === "provider_contract")?.status).toBe("BLOCKED");
	const wrongEndpoint = evaluateActivationReadiness(
		{ ...env, ANGEL_AI_ENDPOINT: "https://angel.fun.rich/chat" }, {});
	expect(wrongEndpoint.gates.find((g) => g.id === "provider_endpoint")?.status).toBe("BLOCKED");
	const staleOriginVar = evaluateActivationReadiness(
		{ ...env, ANGEL_AI_VERIFIED_ORIGIN: "https://angel.fun.rich" }, {});
	expect(staleOriginVar.gates.find((g) => g.id === "unknown_config")?.status).toBe("BLOCKED");
});

import { createPreviewCounter } from "../server/intelligence/preview-counter.mjs";

test("preview counter: caps, replay refusal, uncertain stays committed", async () => {
	const counter = createPreviewCounter({
		globalDailyMicros: 1000, globalMonthlyMicros: 5000,
		userDailyMicros: 1000, userMonthlyMicros: 5000,
		now: () => new Date("2026-12-29T10:00:00Z"),
	});
	expect(await counter.reserveAtomic({ userId: "u1", requestId: "r1", reservation: 700 }))
		.toMatchObject({ approved: true });
	// Replay of the same request id never double-spends.
	expect(await counter.reserveAtomic({ userId: "u1", requestId: "r1", reservation: 1 }))
		.toMatchObject({ approved: false });
	// Daily cap brake.
	expect(await counter.reserveAtomic({ userId: "u1", requestId: "r2", reservation: 400 }))
		.toMatchObject({ approved: false });
	expect(await counter.markUncertain("r1")).toBe(true);
	// Uncertain stays committed, so the cap still binds.
	expect(await counter.reserveAtomic({ userId: "u1", requestId: "r3", reservation: 400 }))
		.toMatchObject({ approved: false });
	const rec = await counter.reconcile("r1", 800);
	expect(rec).toMatchObject({ reconciled: true, overageMicros: 100, blockNewReservations: true });
});
