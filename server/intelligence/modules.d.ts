// Typed contracts for the server .mjs modules (kept as plain ESM for Pages Functions).
declare module "*/access.mjs" {
	export function authenticate(
		request: Request,
		env: Record<string, string | undefined>,
		fetcher?: typeof fetch,
	): Promise<{ id: string } | null>;
	export function authenticatePublic(
		request: Request,
		env: Record<string, string | undefined>,
		fetcher?: typeof fetch,
	): Promise<{ id: string; anonymous: boolean } | null>;
	export function readChatInput(
		request: Request,
	): Promise<{ question: string; language: "vi" | "en"; task: number; consent: boolean; history: { q: string; a: string }[] }>;
}
declare module "*/provider.mjs" {
	export function infer(input: {
		env: Record<string, string | undefined>;
		provider: string;
		messages: { role: string; content: string }[];
		authorize: (input: { provider: string; maxOutputTokens: number }) => Promise<boolean>;
		fetcher?: typeof fetch;
	}): Promise<{ answer: string; usage: unknown }>;
}
declare module "*/quota.mjs" {
	export function reservationAmount(input: {
		inputTokenUpperBound: number;
		maxOutputTokens: number;
		inputMicrosPerMillion: number;
		outputMicrosPerMillion: number;
	}): number;
	export function canReserve(input: Record<string, number>): boolean;
	export function authorizeReservation(
		store: unknown,
		request: { userId: string; requestId: string; provider: string; reservation: number },
	): Promise<boolean>;
	export function authorizeReservationDetailed(
		store: unknown,
		request: { userId: string; requestId: string; provider: string; reservation: number },
	): Promise<{ approved: boolean; remainingGlobalTurns?: number; remainingIdentityTurns?: number | null } | null>;
}
declare module "*.md?raw" {
	const content: string;
	export default content;
}
declare module "*/activation.mjs" {
	export function evaluateActivationReadiness(
		env?: Record<string, string | undefined>,
		deps?: Record<string, unknown>,
	): {
		ready: boolean;
		mode: string;
		gates: { id: string; status: string; reason: string }[];
		summary: { pass: number; missing: number; blocked: number; total: number };
	};
	export function assertActivationReady(
		env: Record<string, string | undefined>,
		deps: Record<string, unknown>,
	): unknown;
}
declare module "*/pricing.mjs" {
	export const PROVIDER_CANDIDATES: Record<string, unknown>[];
	export function createPriceBound(
		env: Record<string, string | undefined>,
	): (input: {
		messages: { role: string; content: string }[];
		maxOutputTokens: number;
	}) => Promise<{
		inputTokenUpperBound: number;
		maxOutputTokens: number;
		inputMicrosPerMillion: number;
		outputMicrosPerMillion: number;
	} | null>;
}
