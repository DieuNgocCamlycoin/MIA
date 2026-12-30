import { test, expect } from "vitest";
import { evaluateActivationReadiness } from "../server/intelligence/activation.mjs";
import { createPreviewCounter } from "../server/intelligence/preview-counter.mjs";
import {
	ANGEL_AI_FREE_TURNS_PER_DAY,
	PILOT_DAILY_TURN_CAP,
} from "../server/intelligence/pricing.mjs";

const pilotId = "12345678-1234-1234-1234-123456789abc";
function angelEnv(overrides: Record<string, string | undefined> = {}) {
	return {
		MIA_EMERGENCY_STOP: "false",
		MIA_CLOUD_AI_ENABLED: "true",
		MIA_PILOT_MODE: "preview-simple",
		MIA_SELECTED_PROVIDER: "angel",
		ANGEL_AI_ACCESS_CONFIRMED: "true",
		ANGEL_AI_CONTRACT: "angel-chat-sse-v1",
		ANGEL_AI_API_KEY: "test-only",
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
		...overrides,
	};
}
const gate = (env: Record<string, string | undefined>) =>
	evaluateActivationReadiness(env, {}).gates.find((g: any) => g.id === "pricing_bound");

test("free tier constants: 1000 free, pilot brake 100", () => {
	expect(ANGEL_AI_FREE_TURNS_PER_DAY).toBe(1000);
	expect(PILOT_DAILY_TURN_CAP).toBe(100);
});

test("pricing gate passes on owner-reported free tier with brake", () => {
	expect(gate(angelEnv())).toMatchObject({ status: "PASS" });
});

test("turn cap above pilot brake is blocked", () => {
	expect(gate(angelEnv({ MIA_PILOT_DAILY_TURN_CAP: "101" }))).toMatchObject({
		status: "BLOCKED",
	});
	expect(gate(angelEnv({ MIA_PILOT_DAILY_TURN_CAP: "1000" }))).toMatchObject({
		status: "BLOCKED",
	});
});

test("free tier without declared source stays missing", () => {
	expect(gate(angelEnv({ MIA_PRICING_SOURCE: undefined }))).toMatchObject({
		status: "MISSING",
	});
});

test("preview counter enforces daily turn cap", async () => {
	const counter = createPreviewCounter({
		globalDailyMicros: 1_000_000,
		globalMonthlyMicros: 5_000_000,
		userDailyMicros: 1_000_000,
		userMonthlyMicros: 5_000_000,
		dailyTurnCap: 2,
	});
	const a = await counter.reserveAtomic({ userId: pilotId, requestId: "r1", reservation: 1 });
	const b = await counter.reserveAtomic({ userId: pilotId, requestId: "r2", reservation: 1 });
	const c = await counter.reserveAtomic({ userId: pilotId, requestId: "r3", reservation: 1 });
	expect(a.approved).toBe(true);
	expect(b.approved).toBe(true);
	expect(c.approved).toBe(false);
});
