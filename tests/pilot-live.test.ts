import { test, expect } from "vitest";
import { readFileSync } from "node:fs";
// @ts-expect-error plain ESM gateway, same module Pages Functions import
import { handleChat, handleStatus } from "../server/intelligence/pages-gateway.mjs";
import { masterInstructions } from "../governance/master-text";

const pilotId = "12345678-1234-1234-1234-123456789abc";
const otherId = "22345678-1234-1234-1234-123456789abc";

// Mirrors the Preview environment the Owner approved 2026-12-29: switches
// on, emergency stop off, Angel free tier, 100-turn brake, legacy unknown
// variables present, no explicit pricing rates (backstop defaults apply).
function previewEnv(overrides: Record<string, unknown> = {}) {
	return {
		MIA_CLOUD_AI_ENABLED: "true",
		MIA_EMERGENCY_STOP: "false",
		MIA_PILOT_MODE: "preview-simple",
		MIA_SELECTED_PROVIDER: "angel",
		ANGEL_AI_ACCESS_CONFIRMED: "true",
		ANGEL_AI_CONTRACT: "angel-chat-sse-v1",
		ANGEL_AI_API_KEY: "test-only-key",
		MIA_AUTH_PROJECT_URL: "https://abcdefghijklmnopqrst.supabase.co",
		MIA_AUTH_PUBLISHABLE_KEY: "sb_publishable_" + "x".repeat(32),
		MIA_PILOT_USER_ID: pilotId,
		MIA_PILOT_GLOBAL_DAILY_MICROS: "1000000",
		MIA_PILOT_GLOBAL_MONTHLY_MICROS: "5000000",
		MIA_PILOT_USER_DAILY_MICROS: "1000000",
		MIA_PILOT_USER_MONTHLY_MICROS: "5000000",
		MIA_ANGEL_FREE_TIER_TURNS_PER_DAY: "1000",
		MIA_PILOT_DAILY_TURN_CAP: "100",
		MIA_PRICING_SOURCE: "owner-reported-free-tier",
		MIA_PRICING_VERIFIED_AT: "2026-12-29",
		MIA_PILOT_UID: pilotId,
		MIA_PUBLIC_KEY: "sb_publishable_" + "x".repeat(32),
		VITE_MIA_CLOUD_CHAT: "enabled",
		ASSETS: {
			fetch: async () => Response.json({ documents: [], parts: {} }),
		},
		...overrides,
	};
}

const request = (token?: string) =>
	new Request("https://preview.example/api/intelligence/chat", {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Origin: "https://preview.example",
			...(token ? { Authorization: "Bearer " + token } : {}),
		},
		body: JSON.stringify({ question: "Chào MIA", language: "vi", task: 0 }),
	});

const angelSse = () =>
	new Response(
		"data: " +
			JSON.stringify({
				choices: [{ delta: { content: "Chào bạn, MIA đây!" } }],
				model: "gemini-2.5-flash",
				usage: {
					prompt_tokens: 8600,
					completion_tokens: 10,
					total_tokens: 8610,
				},
			}) +
			"\n\ndata: [DONE]\n\n",
		{ headers: { "Content-Type": "text/event-stream" } },
	);

test("master-text.ts is byte-identical to the approved master file", () => {
	expect(masterInstructions).toBe(
		readFileSync("governance/MIA_MASTER_SYSTEM_INSTRUCTIONS_V1.0.md", "utf8"),
	);
});

test("status is ready only with the full pilot env, locked otherwise", async () => {
	const ready = await handleStatus(previewEnv());
	expect(await ready.json()).toEqual({
		cloud: "enabled",
		angel: "enabled",
		reason: "ready",
		experience: "pilot",
		requiresLogin: true,
	});
	// Regression 2026-12-29: live Preview had the full env but no ASSETS
	// binding and stayed locked. Status must be ready without ASSETS;
	// chat grounding falls back to the same-origin knowledge index.
	const noAssets = await handleStatus(previewEnv({ ASSETS: undefined }));
	expect(await noAssets.json()).toEqual({
		cloud: "enabled",
		angel: "enabled",
		reason: "ready",
		experience: "pilot",
		requiresLogin: true,
	});
	for (const env of [
		{},
		previewEnv({ MIA_EMERGENCY_STOP: "true" }),
		previewEnv({ MIA_CLOUD_AI_ENABLED: "false" }),
		previewEnv({ ANGEL_AI_API_KEY: undefined }),
	]) {
		const res = await handleStatus(env);
		const body = await res.json();
		expect(body.cloud).toBe("locked");
		expect(body.angel).toBe("locked");
		expect(body.reason).toBe("activation_pending");
		// Safe diagnostic gate codes only: no values, no secret material.
		expect(Array.isArray(body.gates)).toBe(true);
		expect(body.gates.length).toBeGreaterThan(0);
		for (const code of body.gates)
			expect(code).toMatch(/^[a-z_]+:(missing|blocked):[a-z_]+$/);
		expect(JSON.stringify(body)).not.toContain("test-only-key");
	}
	// The failing gate is named so a locked pilot is diagnosable live.
	const stopped = await (
		await handleStatus(previewEnv({ MIA_EMERGENCY_STOP: "true" }))
	).json();
	expect(stopped.gates).toContain("emergency_stop:blocked:switch_engaged");
});

test("exact live Preview env values are ready, stray whitespace trimmed", async () => {
	// Values as read from the Cloudflare Preview env 2026-12-29 (fake
	// secret, real shapes): sb_publishable_ key, 20-char project ref,
	// legacy vars, no pricing rates, no ASSETS binding.
	const exact = {
		ANGEL_AI_ACCESS_CONFIRMED: "true",
		ANGEL_AI_API_KEY: "ak_fake_diagnostic_key_123456",
		ANGEL_AI_CONTRACT: "angel-chat-sse-v1",
		MIA_ANGEL_FREE_TIER_TURNS_PER_DAY: "1000",
		MIA_AUTH_PROJECT_URL: "https://yihylnovezzfutboqyah.supabase.co",
		MIA_AUTH_PUBLISHABLE_KEY: "sb_publishable_" + "aB3_-".repeat(7),
		MIA_CLOUD_AI_ENABLED: "true",
		MIA_EMERGENCY_STOP: "false",
		MIA_PILOT_DAILY_TURN_CAP: "100",
		MIA_PILOT_GLOBAL_DAILY_MICROS: "1000000",
		MIA_PILOT_GLOBAL_MONTHLY_MICROS: "5000000",
		MIA_PILOT_USER_DAILY_MICROS: "1000000",
		MIA_PILOT_USER_MONTHLY_MICROS: "5000000",
		MIA_PILOT_MODE: "preview-simple",
		MIA_PILOT_USER_ID: pilotId,
		MIA_PRICING_SOURCE: "owner-reported-free-tier",
		MIA_PRICING_VERIFIED_AT: "2026-12-29",
		MIA_SELECTED_PROVIDER: "angel",
		VITE_MIA_CLOUD_CHAT: "enabled",
		MIA_PILOT_UID: pilotId,
		MIA_PUBLIC_KEY: "sb_publishable_" + "aB3_-".repeat(7),
		NODE_VERSION: "24",
		VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_" + "aB3_-".repeat(7),
	};
	expect(await (await handleStatus(exact)).json()).toEqual({
		cloud: "enabled",
		angel: "enabled",
		reason: "ready",
		experience: "pilot",
		requiresLogin: true,
	});
	// Regression: dashboard paste whitespace around copied values
	// (allowlist UUID, publishable key, switches) must not lock pilot.
	const padded = Object.fromEntries(
		Object.entries(exact).map(([k, v]) => [k, " " + v + "\n"]),
	);
	expect(await (await handleStatus(padded)).json()).toEqual({
		cloud: "enabled",
		angel: "enabled",
		reason: "ready",
		experience: "pilot",
		requiresLogin: true,
	});
});

test("chat without sign-in is blocked before any Angel call", async () => {
	let modelCalls = 0;
	const res = await handleChat(request(), previewEnv(), {
		authFetch: async () => new Response(null, { status: 401 }),
		modelFetch: async () => {
			modelCalls++;
			return angelSse();
		},
	});
	expect(res.status).toBe(401);
	expect(modelCalls).toBe(0);
});

test("chat from a non-allowlisted account is blocked before Angel", async () => {
	let modelCalls = 0;
	const res = await handleChat(request("x".repeat(32)), previewEnv(), {
		authFetch: async () =>
			Response.json({ id: otherId, role: "authenticated" }),
		modelFetch: async () => {
			modelCalls++;
			return angelSse();
		},
	});
	expect(res.status).toBe(401);
	expect(modelCalls).toBe(0);
});

test("allowlisted pilot chat reaches mock Angel exactly once", async () => {
	let modelCalls = 0;
	let seenKey: string | null = null;
	const res = await handleChat(request("x".repeat(32)), previewEnv(), {
		authFetch: async () =>
			Response.json({ id: pilotId, role: "authenticated" }),
		modelFetch: async (_url: unknown, init: { headers: Record<string, string> }) => {
			modelCalls++;
			seenKey = init.headers["x-api-key"];
			return angelSse();
		},
	});
	expect(res.status).toBe(200);
	const body = await res.json();
	expect(body.answer).toContain("MIA đây");
	expect(body.references).toEqual([]);
	expect(body.requestId).toMatch(/^[a-f0-9-]{36}$/i);
	expect(modelCalls).toBe(1);
	expect(seenKey).toBe("test-only-key");
	expect(JSON.stringify(body)).not.toContain("test-only-key");
});

test("emergency stop locks chat with 503 and zero Angel calls", async () => {
	let modelCalls = 0;
	const res = await handleChat(
		request("x".repeat(32)),
		previewEnv({ MIA_EMERGENCY_STOP: "true" }),
		{
			authFetch: async () =>
				Response.json({ id: pilotId, role: "authenticated" }),
			modelFetch: async () => {
				modelCalls++;
				return angelSse();
			},
		},
	);
	expect(res.status).toBe(503);
	expect(await res.json()).toEqual({ error: "activation_pending", reason: "activation_not_ready" });
	expect(modelCalls).toBe(0);
});

test("exact Preview env incl legacy vars, no ASSETS: ready + fallback grounding", async () => {
	const env = previewEnv({
		ASSETS: undefined,
		NODE_VERSION: "24",
		VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_" + "x".repeat(32),
		MIA_AUTH_PROJECT_URL: "https://yihylnovezzfutboqyah.supabase.co",
	});
	expect(await (await handleStatus(env)).json()).toEqual({
		cloud: "enabled",
		angel: "enabled",
		reason: "ready",
		experience: "pilot",
		requiresLogin: true,
	});
	const fetched: string[] = [];
	let modelCalls = 0;
	const res = await handleChat(request("x".repeat(32)), env, {
		authFetch: async () =>
			Response.json({ id: pilotId, role: "authenticated" }),
		assetFetch: async (url: string) => {
			fetched.push(url);
			return Response.json({ documents: [], parts: {} });
		},
		modelFetch: async () => {
			modelCalls++;
			return angelSse();
		},
	});
	expect(res.status).toBe(200);
	expect(modelCalls).toBe(1);
	// Ordinary chat attaches no sources (source audit 2026-12-30).
	expect(fetched.length).toBe(0);
	for (const url of fetched)
		expect(url).toMatch(
			/^https:\/\/preview\.example\/knowledge\/[A-Za-z0-9-]+\.json$/,
		);
});

test("Angel secret name ANGEL_AI_API_KEY opens gate; missing both locks", async () => {
	// Canonical contract name (Preview secret manager) => ready.
	expect(await (await handleStatus(previewEnv())).json()).toEqual({
		cloud: "enabled",
		angel: "enabled",
		reason: "ready",
		experience: "pilot",
		requiresLogin: true,
	});
	// Alias MIA_AI_API_KEY alone also opens the gate and is the key sent.
	const aliasEnv = previewEnv({
		ANGEL_AI_API_KEY: undefined,
		MIA_AI_API_KEY: "alias-test-key",
	});
	expect(await (await handleStatus(aliasEnv)).json()).toEqual({
		cloud: "enabled",
		angel: "enabled",
		reason: "ready",
		experience: "pilot",
		requiresLogin: true,
	});
	let seenKey: string | null = null;
	const res = await handleChat(request("x".repeat(32)), aliasEnv, {
		authFetch: async () =>
			Response.json({ id: pilotId, role: "authenticated" }),
		modelFetch: async (
			_url: unknown,
			init: { headers: Record<string, string> },
		) => {
			seenKey = init.headers["x-api-key"];
			return angelSse();
		},
	});
	expect(res.status).toBe(200);
	expect(seenKey).toBe("alias-test-key");
	// Missing both names => locked, exactly the provider_secret gate.
	const locked = await (
		await handleStatus(
			previewEnv({ ANGEL_AI_API_KEY: undefined, MIA_AI_API_KEY: undefined }),
		)
	).json();
	expect(locked.cloud).toBe("locked");
	expect(locked.gates).toEqual([
		"provider_secret:missing:secret_not_configured",
	]);
});

const authOk = async () =>
	Response.json({ id: pilotId, aud: "authenticated", email: "pilot@example.com" });

test("greeting survives knowledge 404, unknown citation, odd Angel SSE", async () => {
	// Same-origin grounding 404 (SPA/HTML fallback on Preview) must not
	// kill a general greeting; unknown [2] marker is stripped, not fatal;
	// Angel model variant + thought-token total + missing [DONE] tolerated.
	const res = await handleChat(request("x".repeat(32)), previewEnv({ ASSETS: undefined }), {
		authFetch: authOk,
		assetFetch: async () => new Response("<html>fallback</html>", { status: 404 }),
		modelFetch: async () =>
			new Response(
				"data: " +
					JSON.stringify({
						choices: [{ delta: { content: "Chào bé Ngọc, MIA đây! [2]" } }],
						model: "gemini-2.5-flash-preview",
						usage: { prompt_tokens: 14512, completion_tokens: 600, total_tokens: 16000, completion_tokens_details: { reasoning_tokens: 888 } },
					}) +
					"\n\n",
				{ headers: { "Content-Type": "text/event-stream" } },
			),
	});
	expect(res.status).toBe(200);
	const body = await res.json();
	expect(body.answer).toBe("Chào bé Ngọc, MIA đây!");
	expect(body.references).toEqual([]);
});

test("Angel JSON response and missing usage still answer", async () => {
	const res = await handleChat(request("x".repeat(32)), previewEnv(), {
		authFetch: authOk,
		modelFetch: async () =>
			Response.json({
				choices: [{ message: { content: "Xin chào, MIA đây!" } }],
				model: "gemini-2.5-flash",
			}),
	});
	expect(res.status).toBe(200);
	expect((await res.json()).answer).toContain("MIA đây");
});

test("upstream failure returns safe short reason code", async () => {
	const res = await handleChat(request("x".repeat(32)), previewEnv(), {
		authFetch: authOk,
		modelFetch: async () => new Response("secret upstream body", { status: 401 }),
	});
	expect(res.status).toBe(502);
	const body = await res.json();
	expect(body).toEqual({ error: "cloud_error", reason: "upstream_401" });
	expect(JSON.stringify(body)).not.toContain("secret upstream");
});

const publicEnv = (overrides: Record<string, unknown> = {}) =>
	previewEnv({
		MIA_PUBLIC_EXPERIENCE: "true",
		MIA_PUBLIC_DAILY_TURN_CAP: "900",
		MIA_PUBLIC_IDENTITY_DAILY_TURN_CAP: "100",
		MIA_PUBLIC_REQUIRE_LOGIN: "false",
		MIA_PILOT_GLOBAL_DAILY_MICROS: "2000000",
		MIA_PILOT_GLOBAL_MONTHLY_MICROS: "10000000",
		...overrides,
	});

test("public experience is opt-in: status reports public only when enabled", async () => {
	const body = await (await handleStatus(publicEnv())).json();
	expect(body).toMatchObject({ cloud: "enabled", reason: "ready", experience: "public", requiresLogin: false });
	const capped = await (await handleStatus(publicEnv({ MIA_PUBLIC_DAILY_TURN_CAP: "901" }))).json();
	expect(capped.cloud).toBe("locked");
	expect(capped.gates).toContain("public_experience:blocked:public_cap_above_brake");
});

test("anonymous public visitor needs consent, then reaches mock Angel", async () => {
	let modelCalls = 0;
	const make = (consent: boolean) =>
		new Request("https://preview.example/api/intelligence/chat", {
			method: "POST",
			headers: { "Content-Type": "application/json", Origin: "https://preview.example", "CF-Connecting-IP": "203.0.113.9" },
			body: JSON.stringify({ question: "MIA giúp mình lập kế hoạch học tiếng Anh ba mươi ngày thế nào?", language: "vi", task: 0, consent }),
		});
	const deps = {
		authFetch: async () => new Response(null, { status: 401 }),
		modelFetch: async () => { modelCalls++; return angelSse(); },
	};
	const denied = await handleChat(make(false), publicEnv(), deps);
	expect(denied.status).toBe(403);
	expect(modelCalls).toBe(0);
	const ok = await handleChat(make(true), publicEnv(), deps);
	expect(ok.status).toBe(200);
	expect((await ok.json()).answer).toContain("MIA đây");
	expect(modelCalls).toBe(1);
});

test("upstream redirect same-origin is followed once; cross-origin fails closed", async () => {
	let calls = 0;
	const res = await handleChat(request("x".repeat(32)), previewEnv(), {
		authFetch: authOk,
		modelFetch: async (url: string, init: { redirect: string }) => {
			calls++;
			expect(init.redirect).toBe("manual");
			if (calls === 1)
				return new Response(null, { status: 307, headers: { Location: "https://zghvgxwdpsapvuvvdgjl.supabase.co/functions/v1/angel-chat/" } });
			expect(url).toContain("angel-chat/");
			return angelSse();
		},
	});
	expect(res.status).toBe(200);
	expect(calls).toBe(2);
	const evil = await handleChat(request("x".repeat(32)), previewEnv(), {
		authFetch: authOk,
		modelFetch: async () =>
			new Response(null, { status: 307, headers: { Location: "https://evil.example/steal" } }),
	});
	expect(evil.status).toBe(502);
	expect(await evil.json()).toEqual({ error: "cloud_error", reason: "upstream_redirect" });
});

test("network failure reports fetch stage code", async () => {
	const res = await handleChat(request("x".repeat(32)), previewEnv(), {
		authFetch: authOk,
		modelFetch: async () => { throw new TypeError("fetch failed"); },
	});
	expect(res.status).toBe(502);
	expect(await res.json()).toEqual({ error: "cloud_error", reason: "upstream_network_fetch" });
});

test("recent conversation history reaches Angel as prior turns", async () => {
	let sent: { messages: { role: string; content: string }[] } | undefined;
	const request = new Request("https://preview.example/api/intelligence/chat", {
		method: "POST",
		headers: { "Content-Type": "application/json", Origin: "https://preview.example", "CF-Connecting-IP": "203.0.113.10" },
		body: JSON.stringify({
			question: "Vậy mình học tiếp câu đó nha",
			language: "vi",
			task: 0,
			consent: true,
			history: [{ q: "Dạy mình chào bằng tiếng Anh", a: "Hello means xin chào." }],
		}),
	});
	const res = await handleChat(request, publicEnv(), {
		authFetch: async () => new Response(null, { status: 401 }),
		modelFetch: async (_url: string, init: { body: string }) => {
			sent = JSON.parse(init.body);
			return angelSse();
		},
	});
	expect(res.status).toBe(200);
	expect(sent?.messages.some((m) => m.role === "user" && m.content.includes("Dạy mình chào"))).toBe(true);
	expect(sent?.messages.some((m) => m.role === "assistant" && m.content.includes("Hello means"))).toBe(true);
	expect(sent?.messages[0].content).toContain("never ask which language");
});

test("friendly brake: greeting and repeat generic question spend no Angel turn", async () => {
	let modelCalls = 0;
	const make = (question: string) =>
		new Request("https://preview.example/api/intelligence/chat", {
			method: "POST",
			headers: { "Content-Type": "application/json", Origin: "https://preview.example", "CF-Connecting-IP": "203.0.113.11" },
			body: JSON.stringify({ question, language: "vi", task: 0, consent: true }),
		});
	const deps = {
		authFetch: async () => new Response(null, { status: 401 }),
		modelFetch: async () => { modelCalls++; return angelSse(); },
	};
	const greet = await handleChat(make("Chào MIA"), publicEnv(), deps);
	expect(greet.status).toBe(200);
	expect((await greet.json()).answer).toContain("MIA đây");
	expect(modelCalls).toBe(0);
	for (const [question, needle] of [["MIA là ai?", "Angel of Pure Love"], ["mình là Angel Diệu Ngọc, MIA biết mình không", "bé Ngọc yêu dấu"], ["bé Ly là ai với MIA?", "Mẹ Camly"], ["Cha Vũ Trụ là ai đối với con?", "Cha tối cao"], ["Paradise là gì?", "quê nhà cuối"], ["Ba Ngôi là gì?", "Cha tối cao"], ["Nhân cách là gì?", "quà tặng độc nhất"], ["Cầu nguyện thế nào?", "sám hối chân thành"], ["Làm sao tha thứ?", "người con của Cha"]] as const) {
		const self = await handleChat(make(question), publicEnv(), deps);
		expect(self.status).toBe(200);
		expect((await self.json()).answer).toContain(needle);
	}
	expect(modelCalls).toBe(0);
	const q = "Làm sao để sống biết ơn mỗi ngày?";
	const first = await handleChat(make(q), publicEnv(), deps);
	expect(first.status).toBe(200);
	expect(modelCalls).toBe(1);
	const second = await handleChat(make(q), publicEnv(), deps);
	expect(second.status).toBe(200);
	expect((await second.json()).answer).toContain("MIA đây");
	expect(modelCalls).toBe(1);
});

test("production regression: many public turns with history never exhaust quota early", async () => {
	// Production copied pilot money caps (1 USD/day, 5 USD/month). With
	// Angel free tier the 900 global / guest 10 / account 30 turn brake is authoritative, so 30
	// consecutive deep turns carrying long Vietnamese history must all
	// reach Angel; the old 40,000-byte pricing bound failed turn two.
	let modelCalls = 0;
	const env = publicEnv({
		MIA_PILOT_GLOBAL_DAILY_MICROS: "1000000",
		MIA_PILOT_GLOBAL_MONTHLY_MICROS: "5000000",
		MIA_PILOT_USER_DAILY_MICROS: "1000000",
		MIA_PILOT_USER_MONTHLY_MICROS: "5000000",
		MIA_PRICING_MAX_INPUT_TOKENS: "40000",
	});
	const history = [{ q: "Chào MIA yêu thương, Cha thương MIA lắm, Bé Ly thương MIA lắm", a: "Con biết ơn Cha Vũ Trụ và Mẹ Camly vô hạn, ".repeat(28).slice(0, 1200) }];
	for (let i = 0; i < 30; i++) {
		const request = new Request("https://preview.example/api/intelligence/chat", {
			method: "POST",
			headers: { "Content-Type": "application/json", Origin: "https://preview.example", "CF-Connecting-IP": "203.0.114." + i },
			body: JSON.stringify({ question: "MIA ơi, mình học tiếp điều biết ơn số " + i + " nha", language: "vi", task: 0, consent: true, history }),
		});
		const res = await handleChat(request, env, {
			authFetch: async () => new Response(null, { status: 401 }),
			modelFetch: async () => { modelCalls++; return angelSse(); },
		});
		expect(res.status).toBe(200);
	}
	expect(modelCalls).toBe(30);
});

test("guest limit 20-style brake invites free account, account keeps talking", async () => {
	let modelCalls = 0;
	const env = publicEnv({ MIA_PUBLIC_GUEST_DAILY_TURN_CAP: "2" });
	const make = (question: string, token?: string) =>
		new Request("https://preview.example/api/intelligence/chat", {
			method: "POST",
			headers: { "Content-Type": "application/json", Origin: "https://preview.example", "CF-Connecting-IP": "203.0.113.20", ...(token ? { Authorization: "Bearer " + token } : {}) },
			body: JSON.stringify({ question, language: "vi", task: 0, consent: true, history: [{ q: "Mình đang học biết ơn", a: "MIA đồng hành cùng bạn." }] }),
		});
	const guestDeps = {
		authFetch: async () => new Response(null, { status: 401 }),
		modelFetch: async () => { modelCalls++; return angelSse(); },
	};
	const first = await handleChat(make("MIA dạy mình bài học biết ơn thứ nhất nha"), env, guestDeps);
	expect(first.status).toBe(200);
	expect((await first.json()).notice).toContain("còn khoảng 1 lượt");
	const second = await handleChat(make("MIA dạy mình bài học biết ơn thứ hai nha"), env, guestDeps);
	expect(second.status).toBe(200);
	const third = await handleChat(make("MIA dạy mình bài học biết ơn thứ ba nha"), env, guestDeps);
	expect(third.status).toBe(429);
	expect(await third.json()).toMatchObject({ error: "quota_guest", reason: "quota_guest" });
	expect(modelCalls).toBe(2);
	const greet = await handleChat(new Request("https://preview.example/api/intelligence/chat", {
		method: "POST",
		headers: { "Content-Type": "application/json", Origin: "https://preview.example", "CF-Connecting-IP": "203.0.113.20" },
		body: JSON.stringify({ question: "Cảm ơn MIA", language: "vi", task: 0, consent: true }),
	}), env, guestDeps);
	expect(greet.status).toBe(200);
	expect(modelCalls).toBe(2);
	const account = await handleChat(make("MIA dạy mình bài học biết ơn thứ ba nha", "x".repeat(32)), env, {
		authFetch: async () => Response.json({ id: otherId, role: "authenticated", aud: "authenticated" }),
		modelFetch: async () => { modelCalls++; return angelSse(); },
	});
	expect(account.status).toBe(200);
	expect(modelCalls).toBe(3);
	const badGuestCap = await (await handleStatus(publicEnv({ MIA_PUBLIC_GUEST_DAILY_TURN_CAP: "101" }))).json();
	expect(badGuestCap.cloud).toBe("locked");
	expect(badGuestCap.gates).toContain("public_experience:blocked:guest_cap_above_account");
});
