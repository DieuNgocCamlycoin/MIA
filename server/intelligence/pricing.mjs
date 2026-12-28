// Verified independent-provider pricing bounds for the controlled pilot.
// Rates checked 2026-12-28 on official provider pricing pages (see
// docs/MIA_PROVIDER_RESEARCH.vi.md). No provider is enabled by this module;
// ANGEL AI contract remains unverified (Owner holds API access; docs pending) and is not represented here.
//
// Bound rates are deliberately conservative: for OpenAI the input bound uses
// the cache-write rate (higher than plain input), DeepSeek uses peak rates,
// and no cache discount, batch discount, or free tier is ever assumed.
export const PILOT_DAILY_CAP_MICROS = 1_000_000; // 1 USD, Owner-approved frame
export const PILOT_MONTHLY_CAP_MICROS = 5_000_000; // 5 USD hard ceiling
export const PILOT_MAX_INPUT_TOKENS = 12_000;
export const PILOT_MAX_OUTPUT_TOKENS = 512;

export const PROVIDER_CANDIDATES = [
	{
		id: "openai-gpt-6-luna",
		provider: "OpenAI",
		model: "gpt-6-luna",
		contract: "openai-compatible-v1",
		endpoint: "https://api.openai.com/v1/chat/completions",
		approvedOrigin: "https://api.openai.com",
		listInputMicrosPerMillion: 100_000,
		listOutputMicrosPerMillion: 500_000,
		boundInputMicrosPerMillion: 125_000, // cache-write rate, worst input case
		boundOutputMicrosPerMillion: 500_000,
		source: "https://developers.openai.com/api/docs/pricing",
		verifiedAt: "2026-12-28",
		note: "Short-context standard rates; long-context uplift starts above 272K input tokens, far above the pilot input bound.",
	},
	{
		id: "deepseek-flash",
		provider: "DeepSeek",
		model: "deepseek-flash",
		contract: "openai-compatible-v1",
		endpoint: "https://api.deepseek.com/chat/completions",
		approvedOrigin: "https://api.deepseek.com",
		listInputMicrosPerMillion: 150_000, // off-peak cache miss
		listOutputMicrosPerMillion: 600_000, // off-peak
		boundInputMicrosPerMillion: 300_000, // peak cache miss
		boundOutputMicrosPerMillion: 1_200_000, // peak
		source: "https://api-docs.deepseek.com/quick_start/pricing/",
		verifiedAt: "2026-12-28",
		note: "Peak/off-peak pricing; bound uses peak. Thinking mode is default upstream and must be disabled or bounded before any live use.",
	},
	{
		id: "anthropic-claude-haiku-5-5",
		provider: "Anthropic",
		model: "claude-haiku-5-5",
		contract: "anthropic-messages (adapter change required)",
		endpoint: null,
		approvedOrigin: null,
		listInputMicrosPerMillion: 100_000,
		listOutputMicrosPerMillion: 500_000,
		boundInputMicrosPerMillion: 100_000,
		boundOutputMicrosPerMillion: 500_000,
		source: "https://platform.claude.com/docs/en/about-claude/pricing",
		verifiedAt: "2026-12-28",
		note: "Rates apply to prompts up to 100K tokens (5x above); pilot bound stays far below. Not OpenAI-compatible.",
	},
	{
		id: "google-gemini-3-5-flash-lite",
		provider: "Google",
		model: "gemini-3.5-flash-lite",
		contract: "gemini-native (adapter change required)",
		endpoint: null,
		approvedOrigin: null,
		listInputMicrosPerMillion: 300_000,
		listOutputMicrosPerMillion: 2_500_000,
		boundInputMicrosPerMillion: 300_000,
		boundOutputMicrosPerMillion: 2_500_000,
		source: "https://aistudio.google.com/docs/pricing",
		verifiedAt: "2026-12-28",
		note: "Paid-tier standard rates; output includes thinking tokens. Free tier is not used for the pilot (content may improve products).",
	},
];

const positiveInt = (v) =>
	Number.isSafeInteger(v) && v > 0 ? v : null;

// Worst-case reservation for one chat turn, integer micro-USD, rounded up.
export function worstCaseReservationMicros(candidate, {
	maxInputTokens = PILOT_MAX_INPUT_TOKENS,
	maxOutputTokens = PILOT_MAX_OUTPUT_TOKENS,
} = {}) {
	const input = positiveInt(candidate?.boundInputMicrosPerMillion);
	const output = positiveInt(candidate?.boundOutputMicrosPerMillion);
	if (!input || !output || !positiveInt(maxInputTokens) || !positiveInt(maxOutputTokens))
		throw Error("pricing");
	const cost =
		(BigInt(maxInputTokens) * BigInt(input) +
			BigInt(maxOutputTokens) * BigInt(output) +
			999999n) /
		1000000n;
	return Number(cost);
}

// Maximum whole chat turns whose worst-case reservations fit the approved
// caps. The monthly figure assumes spend spread so the daily cap never binds
// first; five full days at the daily cap exhaust the monthly cap.
export function maxTurnsWithinCaps(candidate, options) {
	const perTurn = worstCaseReservationMicros(candidate, options);
	return {
		perTurnMicros: perTurn,
		perDay: Math.floor(PILOT_DAILY_CAP_MICROS / perTurn),
		perMonth: Math.floor(PILOT_MONTHLY_CAP_MICROS / perTurn),
	};
}

// Runtime price bound for runPilotChat. The input-token upper bound is the
// UTF-8 byte length of the serialized messages: every token encodes at least
// one byte, so byte length can only over-count tokens. Requests whose bound
// exceeds the declared ceiling are refused before reservation.
export function createPriceBound(env) {
	const input = Number(env?.MIA_PRICING_INPUT_MICROS_PER_MILLION);
	const output = Number(env?.MIA_PRICING_OUTPUT_MICROS_PER_MILLION);
	const maxInput = Number(env?.MIA_PRICING_MAX_INPUT_TOKENS);
	return async ({ messages, maxOutputTokens }) => {
		if (!positiveInt(input) || !positiveInt(output) || !positiveInt(maxInput))
			return null;
		if (maxOutputTokens !== PILOT_MAX_OUTPUT_TOKENS) return null;
		if (!Array.isArray(messages) || messages.length > 9) return null;
		const bytes = new TextEncoder().encode(JSON.stringify(messages)).length;
		if (bytes > maxInput) return null;
		return {
			inputTokenUpperBound: bytes,
			maxOutputTokens,
			inputMicrosPerMillion: input,
			outputMicrosPerMillion: output,
		};
	};
}
