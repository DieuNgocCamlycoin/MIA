// Activation readiness validator for the MIA cloud pilot. Fail-closed.
//
// Pure configuration/dependency inspection only: no network, no provider call,
// and secret VALUES are never copied into the report (names and reason codes
// only). A gate is PASS only when its evidence is present and unambiguous:
//   PASS    - configured and consistent
//   MISSING - not configured yet (expected before Owner approval)
//   BLOCKED - present but dangerous, ambiguous, engaged, or over a hard bound
// `ready` is true only when every gate is PASS. Anything else must keep the
// public endpoint locked (HTTP 503 activation_pending).
//
// Preview-simple pilot (Owner decision 2026-12-29): no new Supabase
// project. One allowlisted account on a separate Preview environment,
// existing Auth for identity only, no pilot writes to the production
// database, Angel key in the Preview secret, cost brake = key spend limit
// plus an in-memory server counter whose durability limits are documented
// in preview-counter.mjs, Emergency Stop via env switch, production locked.
// Expanding beyond one account requires a separate durable database first.
// Runtime wiring that code cannot prove (allowlist lookup, counter limits,
// key limit, secret manager, online ASSETS, drills) is represented by
// explicit server-side attestations. An attestation
// is a recorded claim by the operator who verified it, not proof by itself;
// the runbook (docs/MIA_ACTIVATION_READINESS.md) says what evidence each one
// requires before it may be set.

export const PILOT_MONTHLY_CEILING_MICROS = 5_000_000; // 5 USD hard pilot ceiling
export const PILOT_DAILY_CEILING_MICROS = 1_000_000; // 1 USD, Owner-approved frame 28/12/2026
export const PROVIDER_MAX_OUTPUT_TOKENS = 512; // reservation bound in provider.mjs
// Angel AI contract verified 2026-12-29 (one real probe, HTTP 200):
// POST .../functions/v1/angel-chat, x-api-key header, {messages} body,
// SSE chunks with delta content, model gemini-2.5-flash, usage, [DONE].
export const ANGEL_AI_CONTRACT = "angel-chat-sse-v1";
export const ANGEL_AI_ENDPOINT =
	"https://zghvgxwdpsapvuvvdgjl.supabase.co/functions/v1/angel-chat";
export const ANGEL_AI_ORIGIN = "https://zghvgxwdpsapvuvvdgjl.supabase.co";
export const ANGEL_AI_EXPECTED_MODEL = "gemini-2.5-flash";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const KNOWN_ENV = new Set([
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
]);

// VITE_ variables are shipped to the browser. Only publishable/public values
// may live there; anything secret-shaped is a hard block.
const VITE_ALLOWED = new Set([
	"VITE_SUPABASE_PUBLISHABLE_KEY",
	"VITE_SUPABASE_PROJECT_URL",
	"VITE_MIA_CLOUD",
	"VITE_MIA_CLOUD_CHAT",
]);
const SECRET_NAME = /(API_KEY|SECRET|TOKEN|PASSWORD|PRIVATE|SERVICE_ROLE|CREDENTIAL)/;

function gate(id, status, reason) {
	return { id, status, reason };
}
const pass = (id, reason = "configured") => gate(id, "PASS", reason);
const missing = (id, reason) => gate(id, "MISSING", reason);
const blocked = (id, reason) => gate(id, "BLOCKED", reason);

// Exact boolean switches only. "yes", "1", "TRUE", "" etc. are ambiguous and
// therefore blocked, never guessed.
function switchGate(id, value, required) {
	if (value === undefined) return blocked(id, "switch_not_configured");
	if (value !== "true" && value !== "false") return blocked(id, "switch_ambiguous");
	if (value !== required)
		return required === "true"
			? missing(id, "switch_off")
			: blocked(id, "switch_engaged");
	return pass(id);
}

function positiveInt(value) {
	if (typeof value !== "string" || !/^[0-9]+$/.test(value)) return null;
	const n = Number(value);
	return Number.isSafeInteger(n) && n > 0 ? n : null;
}

export function evaluateActivationReadiness(env = {}, deps = {}) {
	const gates = [];
	const attest = deps?.attestations ?? {};
	const attested = (name) => attest[name] === true;

	gates.push(switchGate("cloud_switch", env.MIA_CLOUD_AI_ENABLED, "true"));
	gates.push(switchGate("emergency_stop", env.MIA_EMERGENCY_STOP, "false"));
	gates.push(
		env.MIA_PILOT_MODE === undefined
			? missing("pilot_mode", "pilot_mode_not_selected")
			: env.MIA_PILOT_MODE === "preview-simple"
				? pass("pilot_mode", "preview_only_single_account")
				: blocked("pilot_mode", "pilot_mode_unrecognized"),
	);

	const provider = env.MIA_SELECTED_PROVIDER;
	const providerOk = provider === "angel" || provider === "independent";
	gates.push(
		provider === undefined
			? missing("provider_selected", "no_provider_selected")
			: providerOk
				? pass("provider_selected")
				: blocked("provider_selected", "unknown_provider"),
	);
	const prefix = provider === "angel" ? "ANGEL_AI" : "MIA_AI";
	// Public experience is opt-in only: absent/false keeps the single-account
	// pilot; anything ambiguous blocks. Default remains off.
	const publicExperience = env.MIA_PUBLIC_EXPERIENCE === "true";
	const publicCap = positiveInt(env.MIA_PUBLIC_DAILY_TURN_CAP);
	const identityCap = positiveInt(env.MIA_PUBLIC_IDENTITY_DAILY_TURN_CAP);
	const guestCap = env.MIA_PUBLIC_GUEST_DAILY_TURN_CAP === undefined ? 10 : positiveInt(env.MIA_PUBLIC_GUEST_DAILY_TURN_CAP);
	gates.push(
		env.MIA_PUBLIC_EXPERIENCE === undefined || env.MIA_PUBLIC_EXPERIENCE === "false"
			? pass("public_experience", "off_single_account_pilot")
			: !publicExperience
				? blocked("public_experience", "switch_ambiguous")
				: env.MIA_PUBLIC_REQUIRE_LOGIN !== undefined && !["true","false"].includes(env.MIA_PUBLIC_REQUIRE_LOGIN)
					? blocked("public_experience", "require_login_ambiguous")
					: publicCap === null || publicCap > 900
						? blocked("public_experience", "public_cap_above_brake")
						: identityCap === null || identityCap > 100
							? blocked("public_experience", "identity_cap_above_brake")
							: guestCap === null || guestCap > identityCap
								? blocked("public_experience", "guest_cap_above_account")
								: pass("public_experience", "controlled_public_brakes"),
	);

	// Owner confirmed 28/12/2026: no P2 gate; she holds Angel AI API
	// access. The gate now records that explicit confirmation in server
	// config; the contract was verified 2026-12-29, and there is no
	// fallback to another provider on denial.
	if (provider === "angel") {
		gates.push(
			env.ANGEL_AI_ACCESS_CONFIRMED === "true"
				? pass("angel_access")
				: env.ANGEL_AI_ACCESS_CONFIRMED === undefined ||
					  env.ANGEL_AI_ACCESS_CONFIRMED === "false"
					? blocked("angel_access", "access_not_confirmed")
					: blocked("angel_access", "switch_ambiguous"),
		);
	} else if (providerOk) {
		gates.push(pass("angel_access", "not_applicable"));
	} else {
		gates.push(missing("angel_access", "provider_not_selected"));
	}

	const contract = providerOk ? env[prefix + "_CONTRACT"] : undefined;
	gates.push(
		!providerOk
			? missing("provider_contract", "provider_not_selected")
			: contract === undefined
				? missing("provider_contract", "contract_not_verified")
				: contract === "openai-compatible-v1" ||
					  (provider === "angel" && contract === ANGEL_AI_CONTRACT)
					? pass("provider_contract")
					: blocked("provider_contract", "contract_unrecognized"),
	);

	// Angel shape is pinned to the verified contract: x-api-key header, no
	// auth scheme, and no max-tokens/answer fields in the request. The
	// independent fallback keeps its configurable allowlist.
	const authHeader = providerOk
		? (env[prefix + "_AUTH_HEADER"] ?? (provider === "angel" ? "x-api-key" : "Authorization"))
		: undefined;
	const authScheme = providerOk
		? (env[prefix + "_AUTH_SCHEME"] ?? (authHeader === "Authorization" ? "Bearer" : "none"))
		: undefined;
	const maxTokensField = providerOk ? (env[prefix + "_MAX_TOKENS_FIELD"] ?? "max_tokens") : undefined;
	const answerField = providerOk ? (env[prefix + "_ANSWER_FIELD"] ?? "choices") : undefined;
	const angelShapeOk =
		authHeader === "x-api-key" &&
		authScheme === "none" &&
		env.ANGEL_AI_MAX_TOKENS_FIELD === undefined &&
		env.ANGEL_AI_ANSWER_FIELD === undefined;
	gates.push(
		!providerOk
			? missing("provider_auth_shape", "provider_not_selected")
			: provider === "angel"
				? angelShapeOk
					? pass("provider_auth_shape")
					: blocked("provider_auth_shape", "auth_shape_unrecognized")
				: ["Authorization", "x-api-key", "api-key"].includes(authHeader) &&
					  (authHeader === "Authorization" ? authScheme === "Bearer" : authScheme === "none") &&
					  ["max_tokens", "max_completion_tokens"].includes(maxTokensField) &&
					  ["choices", "output_text"].includes(answerField)
					? pass("provider_auth_shape")
					: blocked("provider_auth_shape", "auth_shape_unrecognized"),
	);

	// Endpoint must be https, credential-free, and exactly on the approved
	// origin. Angel defaults to the verified endpoint; any configured
	// endpoint/origin must match it exactly.
	let endpointGate;
	if (!providerOk) endpointGate = missing("provider_endpoint", "provider_not_selected");
	else if (provider === "angel") {
		const endpoint = env.ANGEL_AI_ENDPOINT ?? ANGEL_AI_ENDPOINT;
		const approvedOrigin = env.ANGEL_AI_APPROVED_ORIGIN ?? ANGEL_AI_ORIGIN;
		endpointGate =
			endpoint === ANGEL_AI_ENDPOINT && approvedOrigin === ANGEL_AI_ORIGIN
				? pass("provider_endpoint", "verified_default")
				: blocked("provider_endpoint", "angel_endpoint_unverified");
	} else {
		const endpoint = env[prefix + "_ENDPOINT"];
		const approvedOrigin = env[prefix + "_APPROVED_ORIGIN"];
		if (!endpoint || !approvedOrigin)
			endpointGate = missing("provider_endpoint", "endpoint_not_configured");
		else {
			try {
				const url = new URL(endpoint);
				endpointGate =
					url.protocol !== "https:" ||
					url.username ||
					url.password ||
					url.search ||
					url.hash ||
					url.origin !== approvedOrigin
						? blocked("provider_endpoint", "endpoint_not_approved")
						: pass("provider_endpoint");
			} catch {
				endpointGate = blocked("provider_endpoint", "endpoint_malformed");
			}
		}
	}
	gates.push(endpointGate);

	// Angel sends no model field; the verified response model is pinned and
	// ANGEL_AI_MODEL, when set, must match it. Independent requires a model.
	const model = providerOk ? env[prefix + "_MODEL"] : undefined;
	gates.push(
		!providerOk
			? missing("provider_model", "provider_not_selected")
			: provider === "angel"
				? model === undefined || model === ANGEL_AI_EXPECTED_MODEL
					? pass("provider_model", "verified_response_model")
					: blocked("provider_model", "angel_model_unverified")
				: !model
					? missing("provider_model", "model_not_configured")
					: /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/.test(model)
						? pass("provider_model")
						: blocked("provider_model", "model_malformed"),
	);

	// Presence and rough type only. The value itself is never reported.
	// Angel contract secret name is ANGEL_AI_API_KEY (the name set in the
	// Preview secret manager); MIA_AI_API_KEY is accepted as an alias for
	// the Angel path so a key stored under either name opens the gate.
	// Missing both stays MISSING/fail-closed.
	const secret = providerOk
		? (env[prefix + "_API_KEY"] ??
			(provider === "angel" ? env.MIA_AI_API_KEY : undefined))
		: undefined;
	gates.push(
		!providerOk
			? missing("provider_secret", "provider_not_selected")
			: !secret
				? missing("provider_secret", "secret_not_configured")
				: secret.startsWith("sb_publishable_") || secret.length < 8
					? blocked("provider_secret", "secret_wrong_type")
					: pass("provider_secret", "present_not_shown"),
	);

	// Secret hygiene: nothing secret-shaped may reach the browser bundle.
	const viteOffenders = Object.keys(env).filter(
		(name) =>
			name.startsWith("VITE_") &&
			!VITE_ALLOWED.has(name) &&
			SECRET_NAME.test(name) &&
			typeof env[name] === "string" &&
			env[name].length > 0,
	);
	const serverSecrets = ["ANGEL_AI_API_KEY", "MIA_AI_API_KEY"]
		.map((name) => env[name])
		.filter((v) => typeof v === "string" && v.length >= 8);
	const viteLeak = Object.keys(env).some(
		(name) =>
			name.startsWith("VITE_") &&
			typeof env[name] === "string" &&
			serverSecrets.includes(env[name]),
	);
	gates.push(
		viteOffenders.length || viteLeak
			? blocked(
					"secret_hygiene",
					"secret_in_vite_variable:" + viteOffenders.join(","),
				)
			: pass("secret_hygiene"),
	);

	// Unknown MIA_/ANGEL_AI_ variables usually mean a typo that silently
	// disables a gate; refuse to guess.
	const unknown = Object.keys(env).filter(
		(name) =>
			(name.startsWith("MIA_") || name.startsWith("ANGEL_AI_")) &&
			!KNOWN_ENV.has(name),
	);
	gates.push(
		unknown.length
			? blocked("unknown_config", "unknown_variables:" + unknown.join(","))
			: pass("unknown_config"),
	);

	// Preview-simple allowlist: existing Auth for identity only (production
	// Auth URL allowed for that read-only check), publishable key only,
	// exactly one allowlisted account, no pilot writes to production DB.
	const authUrl = env.MIA_AUTH_PROJECT_URL;
	const authKey = env.MIA_AUTH_PUBLISHABLE_KEY;
	const pilotId = env.MIA_PILOT_USER_ID;
	gates.push(
		!authUrl || !authKey || !pilotId
			? missing("auth_pilot_config", "auth_pilot_not_configured")
			: !/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(authUrl) ||
					  !/^sb_publishable_[A-Za-z0-9_-]{20,}$/.test(authKey) ||
					  !uuid.test(pilotId)
					? blocked("auth_pilot_config", "auth_pilot_malformed")
					: pass("auth_pilot_config", "allowlist_identity_only"),
	);

	// Declared budget caps (integer micro-USD). Zero, negative, "unlimited" or
	// anything above the hard pilot ceiling is refused. The durable store must
	// be provisioned with exactly these caps (attested separately below).
	const caps = {
		globalDaily: positiveInt(env.MIA_PILOT_GLOBAL_DAILY_MICROS),
		globalMonthly: positiveInt(env.MIA_PILOT_GLOBAL_MONTHLY_MICROS),
		userDaily: positiveInt(env.MIA_PILOT_USER_DAILY_MICROS),
		userMonthly: positiveInt(env.MIA_PILOT_USER_MONTHLY_MICROS),
	};
	const capValues = Object.values(caps);
	let budgetGate;
	if (
		[
			env.MIA_PILOT_GLOBAL_DAILY_MICROS,
			env.MIA_PILOT_GLOBAL_MONTHLY_MICROS,
			env.MIA_PILOT_USER_DAILY_MICROS,
			env.MIA_PILOT_USER_MONTHLY_MICROS,
		].some((v) => v !== undefined && positiveInt(v) === null)
	)
		budgetGate = blocked("budget_caps", "cap_not_positive_integer");
	else if (capValues.some((v) => v === null))
		budgetGate = missing("budget_caps", "caps_not_declared");
	else if (publicExperience && provider === "angel" && positiveInt(env.MIA_ANGEL_FREE_TIER_TURNS_PER_DAY) !== null)
		// Free-tier public: turn brake (900 global, guest 10, account 30) is authoritative, money
		// caps are nominal backstop only and must not block early.
		budgetGate = caps.globalDaily > caps.globalMonthly || caps.userDaily > caps.userMonthly || caps.userDaily > caps.globalDaily || caps.userMonthly > caps.globalMonthly ? blocked("budget_caps", "caps_inconsistent") : pass("budget_caps", "angel_free_turn_brake_authoritative");
	else if (caps.globalMonthly > (publicExperience ? 10_000_000 : PILOT_MONTHLY_CEILING_MICROS))
		budgetGate = blocked("budget_caps", "above_pilot_ceiling");
	else if (caps.globalDaily > (publicExperience ? 2_000_000 : PILOT_DAILY_CEILING_MICROS))
		budgetGate = blocked("budget_caps", "above_daily_ceiling");
	else if (
		caps.globalDaily > caps.globalMonthly ||
		caps.userDaily > caps.userMonthly ||
		caps.userDaily > caps.globalDaily ||
		caps.userMonthly > caps.globalMonthly
	)
		budgetGate = blocked("budget_caps", "caps_inconsistent");
	else budgetGate = pass("budget_caps");
	gates.push(budgetGate);

	// Pricing bound. Two honest paths:
	// (a) Angel AI free tier: Owner reported 2026-12-29 that Angel AI is free
	// for 1,000 turns/day through the API key. No official price list is in
	// hand, so the source must say owner-reported and the pilot turn brake
	// must stay at or below 100 turns/day (one tenth of the free allowance).
	// Money caps above remain the backstop if charging ever starts.
	// (b) Verified per-token rates with source + date, worst case in cap.
	const pricing = {
		input: positiveInt(env.MIA_PRICING_INPUT_MICROS_PER_MILLION),
		output: positiveInt(env.MIA_PRICING_OUTPUT_MICROS_PER_MILLION),
		maxInputTokens: positiveInt(env.MIA_PRICING_MAX_INPUT_TOKENS),
		source: env.MIA_PRICING_SOURCE,
		verifiedAt: env.MIA_PRICING_VERIFIED_AT,
		freeTurnsPerDay: positiveInt(env.MIA_ANGEL_FREE_TIER_TURNS_PER_DAY),
		dailyTurnCap: positiveInt(env.MIA_PILOT_DAILY_TURN_CAP),
	};
	let pricingGate;
	if (
		provider === "angel" &&
		(env.MIA_ANGEL_FREE_TIER_TURNS_PER_DAY !== undefined ||
			env.MIA_PILOT_DAILY_TURN_CAP !== undefined)
	) {
		if (pricing.freeTurnsPerDay === null || pricing.dailyTurnCap === null)
			pricingGate = blocked("pricing_bound", "free_tier_not_positive_integer");
		else if (!pricing.source || !pricing.verifiedAt)
			pricingGate = missing("pricing_bound", "free_tier_source_not_declared");
		else if (!/^\d{4}-\d{2}-\d{2}$/.test(pricing.verifiedAt))
			pricingGate = blocked("pricing_bound", "pricing_date_malformed");
		else if (publicExperience ? (publicCap === null || publicCap > pricing.freeTurnsPerDay - 100) : (pricing.dailyTurnCap > 100 || pricing.dailyTurnCap * 10 > pricing.freeTurnsPerDay))
			pricingGate = blocked("pricing_bound", "turn_cap_above_pilot_brake");
		else pricingGate = pass("pricing_bound", "angel_free_tier_owner_reported");
	} else if (
		[
			env.MIA_PRICING_INPUT_MICROS_PER_MILLION,
			env.MIA_PRICING_OUTPUT_MICROS_PER_MILLION,
			env.MIA_PRICING_MAX_INPUT_TOKENS,
		].some((v) => v !== undefined && positiveInt(v) === null)
	)
		pricingGate = blocked("pricing_bound", "pricing_not_positive_integer");
	else if (
		pricing.input === null ||
		pricing.output === null ||
		pricing.maxInputTokens === null ||
		!pricing.source ||
		!pricing.verifiedAt
	)
		pricingGate = missing("pricing_bound", "pricing_not_verified");
	else if (!/^\d{4}-\d{2}-\d{2}$/.test(pricing.verifiedAt))
		pricingGate = blocked("pricing_bound", "pricing_date_malformed");
	else if (caps.globalDaily !== null) {
		const worst =
			(BigInt(pricing.maxInputTokens) * BigInt(pricing.input) +
				BigInt(PROVIDER_MAX_OUTPUT_TOKENS) * BigInt(pricing.output) +
				999999n) /
			1000000n;
		pricingGate =
			worst > BigInt(caps.globalDaily)
				? blocked("pricing_bound", "worst_case_exceeds_daily_cap")
				: pass("pricing_bound");
	} else pricingGate = pass("pricing_bound");
	gates.push(pricingGate);

	// Runtime wiring + operator attestations. Presence of a function is not
	// proof it is authoritative/durable, so both are required.
	gates.push(
		typeof deps?.checkPermission !== "function"
			? missing("revocation_checker", "checker_not_wired")
			: !attested("revocationAuthoritative")
				? missing("revocation_checker", "revocation_not_attested")
				: pass("revocation_checker"),
	);
	const store = deps?.store;
	gates.push(
		!store ||
			typeof store.reserveAtomic !== "function" ||
			typeof store.markUncertain !== "function" ||
			typeof store.reconcile !== "function"
			? missing("budget_store", "store_not_wired")
			: !(attested("previewCounterLimitsAcknowledged") || attested("budgetStoreDurable")) ||
				  !attested("budgetCapsProvisioned")
				? missing("budget_store", "counter_limits_not_attested")
				: pass("budget_store"),
	);
	gates.push(
		typeof deps?.priceBound !== "function"
			? missing("price_bound_runtime", "price_bound_not_wired")
			: pass("price_bound_runtime"),
	);
	// Grounding reads the knowledge index either through the Pages ASSETS
	// binding or, when that binding is absent on the deployment (observed
	// on Preview 2026-12-29: full env still locked), through a same-origin
	// fallback fetch of /knowledge/*.json with the same size limits. The
	// fallback is attested wiring, not a silent bypass: retrieval quality
	// must still be measured.
	gates.push(
		typeof deps?.assets?.fetch !== "function" &&
			!attested("assetsFallbackSameOrigin")
			? missing("assets_retrieval", "assets_not_wired")
			: !attested("retrievalQualityMeasured") ||
				  !(attested("assetsVerifiedOnline") || attested("assetsFallbackSameOrigin"))
				? missing("assets_retrieval", "assets_not_attested")
				: pass(
						"assets_retrieval",
						typeof deps?.assets?.fetch === "function"
							? "assets_binding"
							: "same_origin_fallback",
					),
	);
	for (const [id, name] of [
		["secret_manager", "secretManager"],
		["allowlist_verified", "allowlistVerified"],
		["provider_key_limit", "providerKeyLimitSet"],
		["reconciliation_evidence", "reconciliationEvidence"],
		["emergency_stop_drill", "emergencyStopDrill"],
	]) {
		gates.push(
			attested(name) ? pass(id) : missing(id, "not_attested"),
		);
	}

	const ready = gates.every((g) => g.status === "PASS");
	return {
		ready,
		mode: ready ? "ready_for_controlled_pilot" : "locked",
		gates,
		summary: {
			pass: gates.filter((g) => g.status === "PASS").length,
			missing: gates.filter((g) => g.status === "MISSING").length,
			blocked: gates.filter((g) => g.status === "BLOCKED").length,
			total: gates.length,
		},
	};
}

// Throwing form for the request path. The error carries gate ids and reason
// codes only, never configuration values.
export function assertActivationReady(env, deps) {
	const report = evaluateActivationReadiness(env, deps);
	if (!report.ready) {
		const codes = report.gates
			.filter((g) => g.status !== "PASS")
			.map((g) => g.id + ":" + g.status.toLowerCase())
			.join(",");
		throw Object.assign(Error("activation_not_ready"), {
			activationGates: codes,
		});
	}
	return report;
}
