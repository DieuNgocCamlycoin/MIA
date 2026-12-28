import { test, expect } from "vitest";
import { infer } from "../server/intelligence/provider.mjs";
import { evaluateActivationReadiness } from "../server/intelligence/activation.mjs";

// Angel AI adapter preparation, mock only. The official contract is still
// pending the Owner's screenshots of the signed-in API docs at
// angel.fun.rich/cto/api-docs, so the adapter is configurable within an
// allowlist and fails closed on anything unrecognized. No real call, no key.
const base = {
	MIA_EMERGENCY_STOP: "false",
	MIA_CLOUD_AI_ENABLED: "true",
	ANGEL_AI_ACCESS_CONFIRMED: "true",
	ANGEL_AI_CONTRACT: "angel-configurable-v1",
	ANGEL_AI_API_KEY: "fixture-secret-value",
	ANGEL_AI_ENDPOINT: "https://angel.fun.rich/chat",
	ANGEL_AI_APPROVED_ORIGIN: "https://angel.fun.rich",
	ANGEL_AI_MODEL: "angel-fixture",
};
const messages = [{ role: "user", content: "Cha Vũ Trụ là ai?" }];

test("angel adapter: default Bearer shape, one call, usage parsed", async () => {
	let seen: { url: string; init: RequestInit } | undefined;
	const fetcher = async (url: string, init: RequestInit) => {
		seen = { url: String(url), init };
		return Response.json({
			choices: [{ message: { content: "Cha là Nguồn Gốc Đầu Tiên." } }],
			usage: { prompt_tokens: 120, completion_tokens: 30, total_tokens: 150 },
		});
	};
	const out = await infer({
		env: base, provider: "angel", messages,
		authorize: async () => true, fetcher: fetcher as typeof fetch,
	});
	expect(out.answer).toContain("Nguồn Gốc");
	expect(out.usage).toMatchObject({ promptTokens: 120, completionTokens: 30 });
	const headers = seen?.init.headers as Record<string, string>;
	expect(headers.Authorization).toBe("Bearer fixture-secret-value");
	expect(JSON.parse(String(seen?.init.body))).toMatchObject({
		model: "angel-fixture", max_tokens: 512, stream: false,
	});
});

test("angel adapter: configurable x-api-key + output_text + input/output usage", async () => {
	let seen: RequestInit | undefined;
	const fetcher = async (_url: string, init: RequestInit) => {
		seen = init;
		return Response.json({
			output_text: "Trả lời mẫu.",
			usage: { input_tokens: 90, output_tokens: 25 },
		});
	};
	const out = await infer({
		env: {
			...base,
			ANGEL_AI_AUTH_HEADER: "x-api-key",
			ANGEL_AI_MAX_TOKENS_FIELD: "max_completion_tokens",
			ANGEL_AI_ANSWER_FIELD: "output_text",
		},
		provider: "angel", messages,
		authorize: async () => true, fetcher: fetcher as typeof fetch,
	});
	expect(out.usage).toMatchObject({ promptTokens: 90, completionTokens: 25, totalTokens: 115 });
	const headers = seen?.headers as Record<string, string>;
	expect(headers["x-api-key"]).toBe("fixture-secret-value");
	expect(headers.Authorization).toBeUndefined();
	expect(JSON.parse(String(seen?.body))).toMatchObject({ max_completion_tokens: 512 });
});

test("angel adapter fails closed: no access confirmation, bad shape, wrong origin", async () => {
	let calls = 0;
	const fetcher = async () => { calls++; return Response.json({}); };
	for (const env of [
		{ ...base, ANGEL_AI_ACCESS_CONFIRMED: undefined },
		{ ...base, ANGEL_AI_ACCESS_CONFIRMED: "false" },
		{ ...base, ANGEL_AI_CONTRACT: "guessed-contract" },
		{ ...base, ANGEL_AI_AUTH_HEADER: "Cookie" },
		{ ...base, ANGEL_AI_AUTH_HEADER: "x-api-key", ANGEL_AI_AUTH_SCHEME: "Bearer" },
		{ ...base, ANGEL_AI_ANSWER_FIELD: "data.text" },
		{ ...base, ANGEL_AI_ENDPOINT: "https://evil.example/chat", ANGEL_AI_APPROVED_ORIGIN: "https://evil.example" },
		{ ...base, ANGEL_AI_API_KEY: undefined },
		{ ...base, ANGEL_AI_MODEL: undefined },
	]) {
		await expect(
			infer({ env, provider: "angel", messages, authorize: async () => true, fetcher: fetcher as typeof fetch }),
		).rejects.toThrow();
	}
	expect(calls).toBe(0);
});

test("angel adapter: 401/403/429/5xx once, no leak of key or upstream body", async () => {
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
});

test("angel adapter: timeout and abort without retry or authorize spend", async () => {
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
			fetcher: async () => { calls++; return Response.json({}); },
		}),
	).rejects.toThrow("aborted");
	expect(authorizeCalls).toBe(0);
	expect(calls).toBe(1);
});

test("activation: angel access gate replaces P2; auth shape allowlisted", () => {
	const env = { ...base, MIA_SELECTED_PROVIDER: "angel" };
	const report = evaluateActivationReadiness(env, {});
	const gate = (id: string) => report.gates.find((g) => g.id === id);
	expect(gate("angel_access")).toMatchObject({ status: "PASS" });
	expect(gate("provider_contract")).toMatchObject({ status: "PASS" });
	expect(gate("provider_auth_shape")).toMatchObject({ status: "PASS" });
	expect(report.ready).toBe(false); // pilot infra/pricing/attestations still missing
	const noAccess = evaluateActivationReadiness(
		{ ...env, ANGEL_AI_ACCESS_CONFIRMED: undefined }, {});
	expect(noAccess.gates.find((g) => g.id === "angel_access")?.status).toBe("BLOCKED");
	const badShape = evaluateActivationReadiness(
		{ ...env, ANGEL_AI_AUTH_HEADER: "Cookie" }, {});
	expect(badShape.gates.find((g) => g.id === "provider_auth_shape")?.status).toBe("BLOCKED");
	const oldP2 = evaluateActivationReadiness(
		{ ...env, ANGEL_AI_P2_APPROVED: "true" }, {});
	expect(oldP2.gates.find((g) => g.id === "unknown_config")?.status).toBe("BLOCKED");
});
