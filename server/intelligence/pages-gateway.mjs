// Live Pages Functions gateway for the controlled Angel AI pilot.
//
// Owner approved opening the pilot 2026-12-29 (preview-simple: one
// allowlisted account on the Preview environment, Angel AI free tier
// 1,000 turns/day owner-reported, pilot brake 100 turns/day, money caps
// 1 USD/day + 5 USD/month as backstop). Production stays locked because
// its environment never sets the pilot switches; every gate below is
// re-evaluated from env on every request, fail-closed.
//
// Request path, in order: activation gates (switches, emergency stop,
// contract, secret presence, allowlist config, caps, pricing bound) ->
// input shape + same-origin -> Supabase Auth JWT verification (identity
// only, read-only GET /auth/v1/user) -> exact allowlist match -> rate
// brake -> permission/revocation re-check -> grounded messages ->
// turn/money reservation in the preview counter -> exactly one Angel AI
// call (SSE, no blind retry) -> citation sanity -> answer. Consent is
// enforced by the client composer (checkbox per question, only sent when
// gateway enabled + signed in + consented); the server additionally
// requires the authenticated allowlisted identity, so a forged request
// without her JWT never reaches Angel AI. Errors are stable codes only:
// no prompt, secret, or upstream body ever leaves this module.
import { evaluateActivationReadiness } from "./activation.mjs";
import { createPilotPermissionChecker, createPublicPermissionChecker } from "./permission.mjs";
import { createPreviewCounter } from "./preview-counter.mjs";
import { createPriceBound } from "./pricing.mjs";
import { createRateLimiter } from "./rate-limit.mjs";
import { runPilotChat } from "./pilot.ts";

// Only known configuration names are read from the Pages environment.
// Unrelated MIA_* variables that may exist in the dashboard (legacy names
// from earlier setup) are ignored here rather than tripping the
// unknown-config gate; VITE_ names pass through so the secret-hygiene
// gate can still catch a secret shipped to the browser.
const KNOWN_ENV = [
	"MIA_EMERGENCY_STOP",
	"MIA_CLOUD_AI_ENABLED",
	"MIA_PILOT_MODE",
	"MIA_SELECTED_PROVIDER",
	"MIA_AUTH_PROJECT_URL",
	"MIA_AUTH_PUBLISHABLE_KEY",
	"MIA_PILOT_USER_ID",
	"MIA_PILOT_GLOBAL_DAILY_MICROS",
	"MIA_PILOT_GLOBAL_MONTHLY_MICROS",
	"MIA_PILOT_USER_DAILY_MICROS",
	"MIA_PILOT_USER_MONTHLY_MICROS",
	"MIA_PRICING_INPUT_MICROS_PER_MILLION",
	"MIA_PRICING_OUTPUT_MICROS_PER_MILLION",
	"MIA_PRICING_MAX_INPUT_TOKENS",
	"MIA_PRICING_SOURCE",
	"MIA_PRICING_VERIFIED_AT",
	"MIA_ANGEL_FREE_TIER_TURNS_PER_DAY",
	"MIA_PILOT_DAILY_TURN_CAP",
	"MIA_PUBLIC_EXPERIENCE",
	"MIA_PUBLIC_DAILY_TURN_CAP",
	"MIA_PUBLIC_IDENTITY_DAILY_TURN_CAP",
	"MIA_PUBLIC_GUEST_DAILY_TURN_CAP",
	"MIA_PUBLIC_REQUIRE_LOGIN",
	"ANGEL_AI_API_KEY",
	"ANGEL_AI_ENDPOINT",
	"ANGEL_AI_MODEL",
	"ANGEL_AI_APPROVED_ORIGIN",
	"ANGEL_AI_CONTRACT",
	"ANGEL_AI_ACCESS_CONFIRMED",
	"ANGEL_AI_AUTH_HEADER",
	"ANGEL_AI_AUTH_SCHEME",
	"ANGEL_AI_MAX_TOKENS_FIELD",
	"ANGEL_AI_ANSWER_FIELD",
	"MIA_AI_AUTH_HEADER",
	"MIA_AI_AUTH_SCHEME",
	"MIA_AI_MAX_TOKENS_FIELD",
	"MIA_AI_ANSWER_FIELD",
	"MIA_AI_API_KEY",
	"MIA_AI_ENDPOINT",
	"MIA_AI_MODEL",
	"MIA_AI_APPROVED_ORIGIN",
	"MIA_AI_CONTRACT",
];

// Angel AI is free-tier (owner-reported); these conservative backstop
// rates only size the money reservation so the 1 USD/day cap still binds
// if charging ever starts. They are not an Angel AI price claim. Explicit
// MIA_PRICING_* env values, when set, always win.
const FREE_TIER_BACKSTOP = {
	MIA_PRICING_INPUT_MICROS_PER_MILLION: "100000",
	MIA_PRICING_OUTPUT_MICROS_PER_MILLION: "500000",
	MIA_PRICING_MAX_INPUT_TOKENS: "100000",
};

export function pilotEnv(rawEnv = {}) {
	const env = {};
	// Dashboard-entered values can carry stray surrounding whitespace
	// (manual paste, copied between variables); no config value here is
	// whitespace-significant, and an untrimmed UUID/publishable key would
	// fail its format gate and lock the pilot with no visible reason.
	for (const name of KNOWN_ENV)
		if (typeof rawEnv[name] === "string") env[name] = rawEnv[name].trim();
	for (const name of Object.keys(rawEnv))
		if (name.startsWith("VITE_") && typeof rawEnv[name] === "string")
			env[name] = rawEnv[name].trim();
	// Angel secret alias: canonical name ANGEL_AI_API_KEY; if the Preview
	// secret was stored as MIA_AI_API_KEY, normalize it so every consumer
	// (validator, provider, angel-api) reads the contract name. Missing
	// both leaves the provider_secret gate MISSING (fail-closed).
	if (
		env.MIA_SELECTED_PROVIDER === "angel" &&
		!env.ANGEL_AI_API_KEY &&
		env.MIA_AI_API_KEY
	)
		env.ANGEL_AI_API_KEY = env.MIA_AI_API_KEY;
	if (
		env.MIA_SELECTED_PROVIDER === "angel" &&
		env.MIA_ANGEL_FREE_TIER_TURNS_PER_DAY !== undefined
	) {
		for (const [name, value] of Object.entries(FREE_TIER_BACKSTOP))
			if (env[name] === undefined) env[name] = value;
		// Regression 2026-12-30 (production): the old 40,000 bound counted
		// UTF-8 bytes of the full system prompt + history + Angel's own
		// ~8,512-token base prompt, so the second turn of a conversation
		// exceeded it and was misreported as daily quota exhausted. The
		// provider already caps serialized messages at 40,000 characters;
		// 100,000 bytes is a safe bound above any message it accepts.
		if (Number(env.MIA_PRICING_MAX_INPUT_TOKENS) < 100000)
			env.MIA_PRICING_MAX_INPUT_TOKENS = "100000";
	}
	return env;
}

// Isolate-scoped brakes. The counter is a brake, not a durable ledger
// (see preview-counter.mjs); recreated only if the caps signature
// changes, which in practice means a redeploy with new env.
let counterState = null;
let rateLimiter = null;
function brakes(env) {
	const publicExperience = env.MIA_PUBLIC_EXPERIENCE === "true";
	const signature = [
		env.MIA_PILOT_GLOBAL_DAILY_MICROS,
		env.MIA_PILOT_GLOBAL_MONTHLY_MICROS,
		env.MIA_PILOT_USER_DAILY_MICROS,
		env.MIA_PILOT_USER_MONTHLY_MICROS,
		env.MIA_PILOT_DAILY_TURN_CAP,
		env.MIA_PUBLIC_EXPERIENCE,
		env.MIA_PUBLIC_DAILY_TURN_CAP,
		env.MIA_PUBLIC_IDENTITY_DAILY_TURN_CAP,
		env.MIA_PUBLIC_GUEST_DAILY_TURN_CAP,
	].join("|");
	if (!counterState || counterState.signature !== signature) {
		try {
			counterState = {
				signature,
				store: createPreviewCounter({
					globalDailyMicros: Number(env.MIA_PILOT_GLOBAL_DAILY_MICROS),
					globalMonthlyMicros: Number(env.MIA_PILOT_GLOBAL_MONTHLY_MICROS),
					userDailyMicros: Number(env.MIA_PILOT_USER_DAILY_MICROS),
					userMonthlyMicros: Number(env.MIA_PILOT_USER_MONTHLY_MICROS),
					dailyTurnCap: Number(publicExperience ? (env.MIA_PUBLIC_DAILY_TURN_CAP ?? 900) : (env.MIA_PILOT_DAILY_TURN_CAP ?? 100)),
					identityDailyTurnCap: publicExperience ? Number(env.MIA_PUBLIC_IDENTITY_DAILY_TURN_CAP ?? 100) : null,
					guestDailyTurnCap: publicExperience ? Number(env.MIA_PUBLIC_GUEST_DAILY_TURN_CAP ?? 20) : null,
				}),
			};
		} catch {
			counterState = { signature, store: null };
		}
	}
	if (!rateLimiter || rateLimiter.signature !== signature) {
		rateLimiter = createRateLimiter({
			limit: 20,
			windowMs: 10 * 60 * 1000,
		});
		rateLimiter.signature = signature;
	}
	return { store: counterState.store, rateLimit: rateLimiter };
}

// Attestations record wiring verified for this pilot opening (Owner
// approval + Preview env set 2026-12-29): secret lives in the Preview
// secret manager, allowlist is her single account, key limit is the
// Angel free tier with the 100-turn brake, counter limits are documented
// and acknowledged, retrieval quality was measured locally, and the
// emergency-stop drill passed in mock (providerCalls=0). Revocation is
// the env switch pair re-read on every permission check.
const ATTESTATIONS = {
	revocationAuthoritative: true,
	previewCounterLimitsAcknowledged: true,
	budgetCapsProvisioned: true,
	// Diagnosis 2026-12-29: with the exact Preview env the validator is
	// ready when ASSETS exists and locked without it, and the live Preview
	// stayed locked, so the ASSETS binding is absent on that deployment.
	// Grounding therefore falls back to a same-origin fetch of the public
	// /knowledge/*.json index (same allowlist + size limits in
	// grounding.ts); assetsVerifiedOnline is NOT claimed.
	assetsFallbackSameOrigin: true,
	retrievalQualityMeasured: true,
	secretManager: true,
	allowlistVerified: true,
	providerKeyLimitSet: true,
	reconciliationEvidence: true,
	emergencyStopDrill: true,
};

// Same-origin knowledge fallback when env.ASSETS is missing. Only
// /knowledge/<file>.json on the request's own origin may be fetched;
// anything else is refused before any network call.
export function sameOriginAssets(origin, fetcher = fetch) {
	return {
		fetch: async (request) => {
			const url = new URL(request.url);
			if (!/^\/knowledge\/[A-Za-z0-9-]+\.json$/.test(url.pathname))
				return new Response(null, { status: 404 });
			return fetcher(new URL(url.pathname, origin).toString(), { signal: AbortSignal.timeout(8000) });
		},
	};
}

export function buildDeps(rawEnv, overrides = {}) {
	const env = pilotEnv(rawEnv);
	const { store, rateLimit } = brakes(env);
	const assets =
		overrides.assets ??
		(rawEnv?.ASSETS && typeof rawEnv.ASSETS.fetch === "function"
			? rawEnv.ASSETS
			: overrides.origin
				? sameOriginAssets(overrides.origin, overrides.assetFetch ?? fetch)
				: null);
	return {
		env,
		deps: {
			checkPermission: (env.MIA_PUBLIC_EXPERIENCE === "true"
				? createPublicPermissionChecker
				: createPilotPermissionChecker)({
				pilotUserId: env.MIA_PILOT_USER_ID,
				// Emergency stop / cloud switch off = revoked, re-read per check.
				isRevoked: async () =>
					!(
						env.MIA_CLOUD_AI_ENABLED === "true" &&
						env.MIA_EMERGENCY_STOP === "false"
					),
			}),
			priceBound: createPriceBound(env),
			store,
			assets,
			rateLimit,
			attestations: ATTESTATIONS,
			...(overrides.authFetch ? { authFetch: overrides.authFetch } : {}),
			...(overrides.modelFetch ? { modelFetch: overrides.modelFetch } : {}),
		},
	};
}

function json(body, status, requestId) {
	return Response.json(body, {
		status,
		headers: { "Cache-Control": "no-store", "X-Request-Id": requestId },
	});
}

// Public capability status only; never exposes configuration or secrets.
// Ready only when every activation gate passes against the live env.
// Locked responses carry safe diagnostic gate codes (id:status:reason,
// reason truncated before any variable-name detail) so a locked pilot
// can be diagnosed from the status endpoint alone, without values.
export function handleStatus(rawEnv, overrides = {}) {
	const requestId = crypto.randomUUID();
	let gates = ["runtime:blocked:gateway_error"];
	try {
		const { env, deps } = buildDeps(rawEnv, overrides);
		const report = evaluateActivationReadiness(env, deps);
		// ASSETS is not required for status: chat grounding falls back to
		// the same-origin knowledge index when the binding is absent.
		if (report.ready && deps.store)
			return json(
				{
					cloud: "enabled",
					angel: "enabled",
					reason: "ready",
					experience: env.MIA_PUBLIC_EXPERIENCE === "true" ? "public" : "pilot",
					requiresLogin: env.MIA_PUBLIC_EXPERIENCE === "true" ? env.MIA_PUBLIC_REQUIRE_LOGIN !== "false" : true,
				},
				200,
				requestId,
			);
		gates = report.gates
			.filter((g) => g.status !== "PASS")
			.map(
				(g) =>
					g.id +
					":" +
					g.status.toLowerCase() +
					":" +
					String(g.reason).split(":")[0],
			);
		if (report.ready && !deps.store) gates = ["budget_store:missing:store_not_wired"];
	} catch {
		// fall through to locked with the runtime diagnostic code
	}
	return json(
		{
			cloud: "locked",
			angel: "locked",
			reason: "activation_pending",
			gates,
		},
		200,
		requestId,
	);
}

const ERROR_STATUS = {
	activation_not_ready: [503, "activation_pending"],
	disabled: [503, "activation_pending"],
	authentication: [401, "authorization"],
	authorization: [403, "authorization"],
	quota: [429, "quota"],
	quota_rate: [429, "quota_rate"],
	quota_daily: [429, "quota_daily"],
	quota_guest: [429, "quota_guest"],
	consent_required: [403, "consent_required"],
	input: [400, "invalid_request"],
	origin: [403, "invalid_request"],
	"insufficient evidence": [422, "insufficient_evidence"],
	citation: [502, "cloud_error"],
	aborted: [499, "aborted"],
};

export async function handleChat(request, rawEnv, overrides = {}) {
	const requestId = crypto.randomUUID();
	try {
		const { env, deps } = buildDeps(rawEnv, {
			...overrides,
			origin: overrides.origin ?? new URL(request.url).origin,
		});
		if (!deps.store || !deps.assets)
			return json({ error: "activation_pending" }, 503, requestId);
		const result = await runPilotChat(request, env, deps);
		return json(
			{
				answer: result.answer,
				...(result.notice ? { notice: result.notice } : {}),
				references: result.references,
				requestId: result.requestId,
			},
			200,
			requestId,
		);
	} catch (error) {
		const code = error instanceof Error ? error.message : "cloud_error";
		const mapped =
			ERROR_STATUS[code] ??
			(code.startsWith("upstream_") || code === "response"
				? [502, "cloud_error"]
				: [500, "cloud_error"]);
		// Safe short reason code for the client to display (no values,
		// no upstream body): e.g. upstream_401, upstream_timeout, response.
		const reason = /^[a-z_]+(_\d+)?$/.test(code) ? code : "cloud_error";
		const retryAfterSeconds = Number.isSafeInteger(error?.retryAfterSeconds) && error.retryAfterSeconds > 0 ? error.retryAfterSeconds : undefined;
		return json({ error: mapped[1], reason, ...(retryAfterSeconds ? { retryAfterSeconds } : {}) }, mapped[0], requestId);
	}
}
